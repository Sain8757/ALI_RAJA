'use strict';

const crypto = require('crypto');
const argon2 = require('argon2');
const { getRequiredEnv, isProduction } = require('./env');

const SESSION_COOKIE_NAME = 'ar_session';
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 14; // 14 days
const LOGIN_MAX_ATTEMPTS = 5;
const LOGIN_LOCK_WINDOW_MS = 15 * 60 * 1000; // 15 minutes

/**
 * Hash a plain-text password using Argon2id (OWASP settings).
 */
async function hashPassword(password) {
  if (typeof password !== 'string' || password.length < 8) {
    throw new Error('Password must be at least 8 characters long.');
  }
  return argon2.hash(password, {
    type: argon2.argon2id,
    memoryCost: 19456,
    timeCost: 2,
    parallelism: 1
  });
}

async function verifyPassword(passwordHash, candidate) {
  if (!passwordHash || typeof candidate !== 'string' || candidate.length === 0) {
    return false;
  }
  try {
    return await argon2.verify(passwordHash, candidate);
  } catch (_err) {
    return false;
  }
}

function generateOpaqueToken(bytes = 32) {
  return crypto.randomBytes(bytes).toString('base64url');
}

function hashToken(token) {
  const secret = getRequiredEnv('SESSION_SECRET');
  return crypto.createHmac('sha256', secret).update(String(token)).digest('hex');
}

function safeEqualString(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function parseCookies(req) {
  const header = req.headers && req.headers.cookie ? String(req.headers.cookie) : '';
  const cookies = {};
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) cookies[key] = decodeURIComponent(val);
  }
  return cookies;
}

function isRequestHttps(req) {
  const proto = req.headers && (req.headers['x-forwarded-proto'] || req.headers['x-forwarded-protocol']);
  if (proto) return String(proto).split(',')[0].trim() === 'https';
  return isProduction();
}

function buildSessionCookie(token, maxAgeSec, req) {
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${Math.max(0, Math.floor(maxAgeSec))}`
  ];
  if (isRequestHttps(req)) {
    parts.push('Secure');
  }
  return parts.join('; ');
}

function buildClearSessionCookie(req) {
  const parts = [
    `${SESSION_COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    'Max-Age=0'
  ];
  if (isRequestHttps(req)) {
    parts.push('Secure');
  }
  return parts.join('; ');
}

/**
 * Verify CSRF token header against the session's csrfSecret and validate request Origin/Host.
 */
function verifyCsrf(req, session) {
  const headerToken = req.headers && (req.headers['x-csrf-token'] || req.headers['X-CSRF-Token']);
  if (!session || !session.csrfToken || !headerToken) {
    return false;
  }
  if (!safeEqualString(String(headerToken), String(session.csrfToken))) {
    return false;
  }

  const host = req.headers && (req.headers['x-forwarded-host'] || req.headers.host);
  const origin = req.headers && req.headers.origin;
  if (origin && host) {
    try {
      const originHost = new URL(origin).host;
      if (originHost !== host) return false;
    } catch (_err) {
      return false;
    }
  }
  return true;
}

async function createSession(db, user, req) {
  const rawToken = generateOpaqueToken(32);
  const tokenHash = hashToken(rawToken);
  const sessionId = `sess_${generateOpaqueToken(12)}`;
  const csrfToken = generateOpaqueToken(24);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + SESSION_TTL_MS);

  const sessionDoc = {
    sessionId,
    tokenHash,
    userId: user.userId,
    username: user.username,
    role: user.role,
    csrfToken,
    revoked: false,
    userAgent: String((req.headers && req.headers['user-agent']) || 'Unknown').slice(0, 220),
    createdAt: now,
    lastSeenAt: now,
    expiresAt
  };

  await db.collection('sessions').insertOne(sessionDoc);
  return { rawToken, session: sessionDoc };
}

/**
 * Enforce sliding-window AI generation rate limit per user using aiUsageLogs.
 */
async function checkAiRateLimit(db, userId, maxPerHour = 40) {
  const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);
  const count = await db.collection('aiUsageLogs').countDocuments({
    userId,
    createdAt: { $gte: oneHourAgo },
    status: { $ne: 'rate_limited' }
  });
  return {
    allowed: count < maxPerHour,
    remaining: Math.max(0, maxPerHour - count),
    limit: maxPerHour
  };
}

module.exports = {
  SESSION_COOKIE_NAME,
  SESSION_TTL_MS,
  LOGIN_MAX_ATTEMPTS,
  LOGIN_LOCK_WINDOW_MS,
  hashPassword,
  verifyPassword,
  generateOpaqueToken,
  hashToken,
  safeEqualString,
  parseCookies,
  buildSessionCookie,
  buildClearSessionCookie,
  verifyCsrf,
  createSession,
  checkAiRateLimit
};
