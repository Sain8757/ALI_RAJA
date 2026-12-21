'use strict';

const { getDb, seedSyllabusAndQuestionsIfNeeded, isMongoQuotaError, autoRelievePrimaryQuota, getConfiguredPdfSlots, getPdfDbBySlot } = require('../lib/db');
const {
  LOGIN_MAX_ATTEMPTS,
  LOGIN_LOCK_WINDOW_MS,
  SESSION_COOKIE_MAX_AGE_SEC,
  verifyPassword,
  createSession,
  buildSessionCookie,
  buildClearSessionCookie,
  verifyCsrf
} = require('../lib/security');
const { sendJson, sendError, readJsonBody, resolveAuthSession } = require('../lib/http');
const { validateUsername } = require('../lib/validation');

module.exports = async function handler(req, res) {
  try {
    const db = await getDb();
    const action = (req.query && req.query.action) || '';

    if (req.method === 'GET') {
      const auth = await resolveAuthSession(req, db);
      const userCount = await db.collection('users').countDocuments();
      if (!auth) {
        return sendJson(res, 200, {
          ok: true,
          authenticated: false,
          bootstrapped: userCount > 0,
          user: null,
          csrfToken: null
        });
      }
      return sendJson(res, 200, {
        ok: true,
        authenticated: true,
        bootstrapped: true,
        user: {
          userId: auth.user.userId,
          username: auth.user.username,
          role: auth.user.role,
          displayName: auth.user.displayName
        },
        csrfToken: auth.session.csrfToken
      });
    }

    if (req.method !== 'POST') {
      return sendError(res, 405, 'Method not allowed', 'METHOD_NOT_ALLOWED');
    }

    if (action === 'register') {
      return sendError(res, 403, 'Public registration is disabled for ALI RAJA.', 'REGISTRATION_DISABLED');
    }

    if (action === 'logout') {
      const auth = await resolveAuthSession(req, db);
      if (auth) {
        if (!verifyCsrf(req, auth.session)) {
          return sendError(res, 403, 'Invalid CSRF token.', 'CSRF_FAILED');
        }
        await db.collection('sessions').updateOne(
          { sessionId: auth.session.sessionId },
          { $set: { revoked: true, revokedAt: new Date() } }
        );
      }
      res.setHeader('Set-Cookie', buildClearSessionCookie(req));
      return sendJson(res, 200, { ok: true, authenticated: false });
    }

    if (action === 'login') {
      const body = await readJsonBody(req);
      const username = validateUsername(body.username);
      const password = String(body.password || '');

      if (!username || !password) {
        return sendError(res, 400, 'Please enter a valid username (ali.raja or parent) and password.', 'INVALID_CREDENTIALS');
      }

      const user = await db.collection('users').findOne({ username });
      if (!user) {
        return sendError(res, 401, 'Invalid username or password.', 'INVALID_CREDENTIALS');
      }

      const now = new Date();
      if (user.lockUntil && new Date(user.lockUntil) > now) {
        const waitMin = Math.ceil((new Date(user.lockUntil).getTime() - now.getTime()) / 60000);
        return sendError(res, 429, `Too many failed attempts. Try again in ${waitMin} minute(s).`, 'RATE_LIMITED');
      }

      const ok = await verifyPassword(user.passwordHash, password);
      if (!ok) {
        const nextAttempts = (user.failedLoginAttempts || 0) + 1;
        const updates = { failedLoginAttempts: nextAttempts, updatedAt: now };
        if (nextAttempts >= LOGIN_MAX_ATTEMPTS) {
          updates.lockUntil = new Date(now.getTime() + LOGIN_LOCK_WINDOW_MS);
          updates.failedLoginAttempts = 0;
        }
        await db.collection('users').updateOne({ userId: user.userId }, { $set: updates }).catch(() => {});
        return sendError(res, 401, 'Invalid username or password.', 'INVALID_CREDENTIALS');
      }

      try {
        await db.collection('users').updateOne(
          { userId: user.userId },
          { $set: { failedLoginAttempts: 0, lockUntil: null, lastLoginAt: now, updatedAt: now } }
        );
      } catch (uErr) {
        if (isMongoQuotaError(uErr)) {
          await autoRelievePrimaryQuota(db).catch(() => {});
          await db.collection('users').updateOne(
            { userId: user.userId },
            { $set: { failedLoginAttempts: 0, lockUntil: null, lastLoginAt: now, updatedAt: now } }
          ).catch(() => {});
        } else {
          throw uErr;
        }
      }

      // Ensure syllabus & question bank exist safely on login
      try {
        await seedSyllabusAndQuestionsIfNeeded(db);
      } catch (seedErr) {
        if (!isMongoQuotaError(seedErr)) throw seedErr;
      }

      let sessionResult;
      try {
        sessionResult = await createSession(db, user, req);
      } catch (sErr) {
        if (isMongoQuotaError(sErr)) {
          const slots = getConfiguredPdfSlots();
          if (slots.length > 0) {
            const fallbackDb = await getPdfDbBySlot(db, slots[0].slot);
            sessionResult = await createSession(fallbackDb, user, req);
          } else {
            await autoRelievePrimaryQuota(db);
            sessionResult = await createSession(db, user, req);
          }
        } else {
          throw sErr;
        }
      }
      const { rawToken, session } = sessionResult;
      res.setHeader('Set-Cookie', buildSessionCookie(rawToken, SESSION_COOKIE_MAX_AGE_SEC, req));

      return sendJson(res, 200, {
        ok: true,
        authenticated: true,
        user: {
          userId: user.userId,
          username: user.username,
          role: user.role,
          displayName: user.displayName
        },
        csrfToken: session.csrfToken
      });
    }

    return sendError(res, 400, 'Unknown auth action.', 'BAD_ACTION');
  } catch (err) {
    console.error('[Auth Error]', err);
    return sendError(res, 500, err.message || 'Authentication service error.', 'AUTH_ERROR');
  }
};
