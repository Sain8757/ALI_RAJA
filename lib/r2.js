'use strict';

const crypto = require('crypto');
const https = require('https');
const { getOptionalEnv } = require('./env');

const EMPTY_SHA256 = 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855';

function getR2Config() {
  let accountId = getOptionalEnv('R2_ACCOUNT_ID');
  const accessKeyId = getOptionalEnv('R2_ACCESS_KEY_ID');
  const secretAccessKey = getOptionalEnv('R2_SECRET_ACCESS_KEY');
  let bucketName = getOptionalEnv('R2_BUCKET_NAME');
  if (!accountId || !accessKeyId || !secretAccessKey || !bucketName) {
    return null;
  }
  accountId = accountId.replace(/^https?:\/\//i, '').replace(/\.r2\.cloudflarestorage\.com.*$/i, '').replace(/\/.*$/, '').trim();
  bucketName = bucketName.replace(/^\/+|\/+$/g, '').trim();
  return { accountId, accessKeyId, secretAccessKey, bucketName };
}

function isR2Configured() {
  return Boolean(getR2Config());
}

function hmacSha256(key, data) {
  return crypto.createHmac('sha256', key).update(data, 'utf8').digest();
}

function sha256Hex(data) {
  return crypto.createHash('sha256').update(data).digest('hex');
}

function encodeR2Path(bucketName, objectKey) {
  const segs = String(objectKey || '')
    .split('/')
    .filter(Boolean)
    .map((s) => encodeURIComponent(s));
  return `/${encodeURIComponent(bucketName)}/${segs.join('/')}`;
}

async function r2Request(method, objectKey, bodyBuffer = null, contentType = 'application/octet-stream') {
  const cfg = getR2Config();
  if (!cfg) {
    throw new Error('Cloudflare R2 is not configured.');
  }
  const host = `${cfg.accountId}.r2.cloudflarestorage.com`;
  const canonicalUri = encodeR2Path(cfg.bucketName, objectKey);
  const url = `https://${host}${canonicalUri}`;

  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const dateStamp = amzDate.slice(0, 8);
  const payloadHash = bodyBuffer ? sha256Hex(bodyBuffer) : EMPTY_SHA256;

  const canonicalHeaders =
    `host:${host}\n` +
    `x-amz-content-sha256:${payloadHash}\n` +
    `x-amz-date:${amzDate}\n`;
  const signedHeaders = 'host;x-amz-content-sha256;x-amz-date';

  const canonicalRequest = [
    method,
    canonicalUri,
    '',
    canonicalHeaders,
    signedHeaders,
    payloadHash
  ].join('\n');

  const credentialScope = `${dateStamp}/auto/s3/aws4_request`;
  const stringToSign = [
    'AWS4-HMAC-SHA256',
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest)
  ].join('\n');

  const kDate = hmacSha256(`AWS4${cfg.secretAccessKey}`, dateStamp);
  const kRegion = hmacSha256(kDate, 'auto');
  const kService = hmacSha256(kRegion, 's3');
  const kSigning = hmacSha256(kService, 'aws4_request');
  const signature = crypto.createHmac('sha256', kSigning).update(stringToSign, 'utf8').digest('hex');

  const headers = {
    Host: host,
    'x-amz-content-sha256': payloadHash,
    'x-amz-date': amzDate,
    Authorization: `AWS4-HMAC-SHA256 Credential=${cfg.accessKeyId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`
  };
  if (bodyBuffer && contentType) {
    headers['Content-Type'] = contentType;
    headers['Content-Length'] = bodyBuffer.length;
  }

  return new Promise((resolve, reject) => {
    const req = https.request(url, { method, headers, timeout: 15000 }, (res) => {
      const chunks = [];
      res.on('data', (d) => chunks.push(d));
      res.on('end', () => {
        const buf = Buffer.concat(chunks);
        resolve({
          ok: res.statusCode >= 200 && res.statusCode < 300,
          status: res.statusCode || 500,
          buffer: buf,
          text: () => buf.toString('utf8')
        });
      });
    });
    req.on('timeout', () => {
      req.destroy(new Error(`R2 ${method} timed out after 15s`));
    });
    req.on('error', reject);
    if (bodyBuffer) req.write(bodyBuffer);
    req.end();
  });
}

async function putR2Object(objectKey, buffer, contentType = 'application/octet-stream') {
  const res = await r2Request('PUT', objectKey, buffer, contentType);
  if (!res.ok) {
    throw new Error(`R2 upload failed (${res.status}): ${res.text().slice(0, 160)}`);
  }
  return true;
}

async function getR2ObjectBuffer(objectKey) {
  const res = await r2Request('GET', objectKey, null, null);
  if (res.status === 404) return null;
  if (!res.ok) {
    throw new Error(`R2 download failed (${res.status}): ${res.text().slice(0, 160)}`);
  }
  return res.buffer;
}

async function deleteR2Object(objectKey) {
  const res = await r2Request('DELETE', objectKey, null, null);
  if (!res.ok && res.status !== 404) {
    throw new Error(`R2 delete failed (${res.status}): ${res.text().slice(0, 160)}`);
  }
  return true;
}

function r2ChapterChunkKey(chapterId, uploadId, chunkIndex) {
  return `chapters/${String(chapterId).replace(/[^a-zA-Z0-9_-]/g, '_')}/${String(uploadId).replace(/[^a-zA-Z0-9_-]/g, '_')}/${Number(chunkIndex)}.bin`;
}

function r2PyqChunkKey(year, uploadId, chunkIndex) {
  return `pyq/${Number(year)}/${String(uploadId).replace(/[^a-zA-Z0-9_-]/g, '_')}/${Number(chunkIndex)}.bin`;
}

module.exports = {
  getR2Config,
  isR2Configured,
  putR2Object,
  getR2ObjectBuffer,
  deleteR2Object,
  r2ChapterChunkKey,
  r2PyqChunkKey
};
