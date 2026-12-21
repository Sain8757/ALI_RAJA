'use strict';

const { getDb, getConfiguredPdfSlots, getPdfDbBySlot } = require('./db');
const {
  SESSION_COOKIE_NAME,
  parseCookies,
  hashToken,
  verifyCsrf,
  buildClearSessionCookie
} = require('./security');

function sendJson(res, statusCode, payload, extraHeaders = {}) {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  for (const [k, v] of Object.entries(extraHeaders)) {
    res.setHeader(k, v);
  }
  res.end(JSON.stringify(payload));
}

function sendError(res, statusCode, message, code = 'ERROR', details = null) {
  const payload = { ok: false, error: message, code };
  if (details) payload.details = details;
  return sendJson(res, statusCode, payload);
}

async function readJsonBody(req, maxBytes = 1024 * 1024) {
  if (req.body && typeof req.body === 'object') {
    return req.body;
  }
  return new Promise((resolve, reject) => {
    let total = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(new Error('Request body too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8').trim();
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch (_err) {
        reject(new Error('Invalid JSON payload'));
      }
    });
    req.on('error', reject);
  });
}

async function resolveAuthSession(req, db) {
  const cookies = parseCookies(req);
  const rawToken = cookies[SESSION_COOKIE_NAME];
  if (!rawToken) return null;

  const tokenHash = hashToken(rawToken);
  const now = new Date();
  let sessionDb = db;
  let session = await db.collection('sessions').findOne({
    tokenHash,
    revoked: false,
    $or: [
      { expiresAt: { $exists: false } },
      { expiresAt: { $gt: now } }
    ]
  });
  if (!session) {
    const slots = getConfiguredPdfSlots();
    for (const slotCfg of slots) {
      try {
        const altDb = await getPdfDbBySlot(db, slotCfg.slot);
        const altSession = await altDb.collection('sessions').findOne({
          tokenHash,
          revoked: false,
          $or: [
            { expiresAt: { $exists: false } },
            { expiresAt: { $gt: now } }
          ]
        });
        if (altSession) {
          session = altSession;
          sessionDb = altDb;
          break;
        }
      } catch (_err) {}
    }
  }
  if (!session) return null;

  const user = await db.collection('users').findOne(
    { userId: session.userId },
    { projection: { passwordHash: 0 } }
  );
  if (!user) return null;

  // Refresh lastSeenAt occasionally without blocking response
  if (!session.lastSeenAt || now.getTime() - new Date(session.lastSeenAt).getTime() > 60000) {
    sessionDb.collection('sessions').updateOne(
      { sessionId: session.sessionId },
      { $set: { lastSeenAt: now } }
    ).catch(() => {});
  }

  return { session, user };
}

/**
 * Wrap a serverless handler with DB connection, session authentication, role checks, and CSRF verification.
 */
function withAuth(handler, options = {}) {
  const { roles = null, requireCsrf = true } = options;

  return async function wrapped(req, res) {
    try {
      const db = await getDb();
      const auth = await resolveAuthSession(req, db);
      if (!auth) {
        res.setHeader('Set-Cookie', buildClearSessionCookie(req));
        return sendError(res, 401, 'Authentication required. Please sign in.', 'UNAUTHORIZED');
      }

      if (Array.isArray(roles) && roles.length > 0 && !roles.includes(auth.user.role)) {
        return sendError(res, 403, 'You do not have permission for this action.', 'FORBIDDEN');
      }

      const method = (req.method || 'GET').toUpperCase();
      if (requireCsrf && method !== 'GET' && method !== 'HEAD') {
        if (!verifyCsrf(req, auth.session)) {
          return sendError(res, 403, 'Invalid or missing CSRF token.', 'CSRF_FAILED');
        }
      }

      req.auth = {
        db,
        user: auth.user,
        session: auth.session
      };
      return await handler(req, res);
    } catch (err) {
      if (err && err.message && err.message.startsWith('Missing required environment variable')) {
        return sendError(res, 503, err.message, 'SERVER_CONFIG_ERROR');
      }
      if (err && Number.isInteger(err.statusCode) && err.statusCode >= 400 && err.statusCode < 600) {
        return sendError(res, err.statusCode, err.message || 'Request failed.', err.code || 'API_ERROR');
      }
      console.error('[API Error]', err);
      const safeMessage = err && err.message ? String(err.message).slice(0, 260) : 'An unexpected server error occurred.';
      return sendError(res, 500, safeMessage, (err && err.code) || 'INTERNAL_ERROR');
    }
  };
}

module.exports = {
  sendJson,
  sendError,
  readJsonBody,
  resolveAuthSession,
  withAuth
};
