'use strict';

const crypto = require('crypto');
const { getOptionalEnv } = require('./env');

function padBase64Url(buf) {
  return Buffer.from(buf).toString('base64url');
}

function decodeBase64Flexible(str) {
  const clean = String(str || '').trim().replace(/-/g, '+').replace(/_/g, '/');
  const pad = clean.length % 4 === 0 ? '' : '='.repeat(4 - (clean.length % 4));
  return Buffer.from(clean + pad, 'base64');
}

function generateVapidKeys() {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const jwk = privateKey.export({ format: 'jwk' });
  const xBuf = decodeBase64Flexible(jwk.x);
  const yBuf = decodeBase64Flexible(jwk.y);
  const pubUncompressed = Buffer.concat([Buffer.from([0x04]), xBuf, yBuf]);
  return {
    publicKey: padBase64Url(pubUncompressed),
    privateKey: jwk.d,
    subject: getOptionalEnv('VAPID_SUBJECT', 'mailto:admin@aliraja.app')
  };
}

function createVapidPrivateKeyObject(publicKeyB64Url, privateKeyB64Url) {
  const pubBuf = decodeBase64Flexible(publicKeyB64Url);
  if (pubBuf.length !== 65 || pubBuf[0] !== 0x04) {
    throw new Error('Invalid VAPID public key format (expected 65-byte uncompressed P-256 key).');
  }
  const x = padBase64Url(pubBuf.subarray(1, 33));
  const y = padBase64Url(pubBuf.subarray(33, 65));
  return crypto.createPrivateKey({
    key: {
      kty: 'EC',
      crv: 'P-256',
      x,
      y,
      d: padBase64Url(decodeBase64Flexible(privateKeyB64Url))
    },
    format: 'jwk'
  });
}

function createVapidAuthHeader({ endpoint, subject, publicKey, privateKey }) {
  const origin = new URL(endpoint).origin;
  const exp = Math.floor(Date.now() / 1000) + 12 * 3600;
  const headerB64 = padBase64Url(JSON.stringify({ typ: 'JWT', alg: 'ES256' }));
  const payloadB64 = padBase64Url(JSON.stringify({
    aud: origin,
    exp,
    sub: subject || 'mailto:admin@aliraja.app'
  }));
  const unsigned = `${headerB64}.${payloadB64}`;
  const keyObj = createVapidPrivateKeyObject(publicKey, privateKey);
  const sig = crypto.sign('sha256', Buffer.from(unsigned, 'utf8'), {
    key: keyObj,
    dsaEncoding: 'ieee-p1363'
  });
  return `vapid t=${unsigned}.${padBase64Url(sig)}, k=${publicKey}`;
}

/**
 * Encrypt a Web Push payload according to RFC 8291 (aes128gcm).
 */
function encryptWebPushPayload(subscription, payloadString) {
  const uaPublic = decodeBase64Flexible(subscription?.keys?.p256dh);
  const authSecret = decodeBase64Flexible(subscription?.keys?.auth);
  if (uaPublic.length !== 65 || uaPublic[0] !== 0x04) {
    throw new Error('Invalid push subscription p256dh public key.');
  }
  if (authSecret.length !== 16) {
    throw new Error('Invalid push subscription auth secret.');
  }

  const ecdh = crypto.createECDH('prime256v1');
  ecdh.generateKeys();
  const asPublic = ecdh.getPublicKey();
  const sharedSecret = ecdh.computeSecret(uaPublic);
  const salt = crypto.randomBytes(16);

  const infoPrefix = Buffer.from('WebPush: info\0', 'utf8');
  const keyInfo = Buffer.concat([infoPrefix, uaPublic, asPublic]);
  const ikm = Buffer.from(crypto.hkdfSync('sha256', sharedSecret, authSecret, keyInfo, 32));

  const cek = Buffer.from(crypto.hkdfSync('sha256', ikm, salt, Buffer.from('Content-Encoding: aes128gcm\0', 'utf8'), 16));
  const nonce = Buffer.from(crypto.hkdfSync('sha256', ikm, salt, Buffer.from('Content-Encoding: nonce\0', 'utf8'), 12));

  const plaintext = Buffer.concat([Buffer.from(String(payloadString || ''), 'utf8'), Buffer.from([0x02])]);
  const cipher = crypto.createCipheriv('aes-128-gcm', cek, nonce);
  const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const authTag = cipher.getAuthTag();

  const header = Buffer.alloc(21 + asPublic.length);
  salt.copy(header, 0);
  header.writeUInt32BE(4096, 16);
  header.writeUInt8(asPublic.length, 20);
  asPublic.copy(header, 21);

  return Buffer.concat([header, ciphertext, authTag]);
}

async function sendWebPushNotification(subscription, payloadObj, vapidConfig, ttlSec = 300) {
  const endpoint = String(subscription?.endpoint || '').trim();
  if (!endpoint) {
    return { ok: false, status: 400, expired: true, error: 'Missing push endpoint.' };
  }
  const body = encryptWebPushPayload(subscription, JSON.stringify(payloadObj || {}));
  const authHeader = createVapidAuthHeader({
    endpoint,
    subject: vapidConfig.subject,
    publicKey: vapidConfig.publicKey,
    privateKey: vapidConfig.privateKey
  });

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      Authorization: authHeader,
      'Content-Encoding': 'aes128gcm',
      'Content-Type': 'application/octet-stream',
      TTL: String(ttlSec),
      Urgency: 'high'
    },
    body
  });

  if (res.status >= 200 && res.status < 300) {
    return { ok: true, status: res.status, expired: false };
  }
  const errText = await res.text().catch(() => '');
  return {
    ok: false,
    status: res.status,
    expired: res.status === 404 || res.status === 410,
    error: errText ? errText.slice(0, 180) : `Push service responded ${res.status}`
  };
}

async function getOrCreateVapidKeys(db) {
  const envPublic = getOptionalEnv('VAPID_PUBLIC_KEY', '');
  const envPrivate = getOptionalEnv('VAPID_PRIVATE_KEY', '');
  const envSubject = getOptionalEnv('VAPID_SUBJECT', 'mailto:admin@aliraja.app');
  if (envPublic && envPrivate) {
    return { publicKey: envPublic, privateKey: envPrivate, subject: envSubject };
  }

  const existing = await db.collection('studentProgress').findOne({
    userId: 'system',
    recordKey: 'vapid_keys'
  });
  if (existing && existing.value && existing.value.publicKey && existing.value.privateKey) {
    return {
      publicKey: existing.value.publicKey,
      privateKey: existing.value.privateKey,
      subject: existing.value.subject || envSubject
    };
  }

  const created = generateVapidKeys();
  await db.collection('studentProgress').updateOne(
    { userId: 'system', recordKey: 'vapid_keys' },
    {
      $setOnInsert: {
        userId: 'system',
        recordKey: 'vapid_keys',
        recordType: 'system_config',
        value: created,
        createdAt: new Date()
      }
    },
    { upsert: true }
  );
  const reread = await db.collection('studentProgress').findOne({
    userId: 'system',
    recordKey: 'vapid_keys'
  });
  return (reread && reread.value) || created;
}

module.exports = {
  generateVapidKeys,
  createVapidAuthHeader,
  encryptWebPushPayload,
  sendWebPushNotification,
  getOrCreateVapidKeys
};
