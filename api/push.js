'use strict';

const { getDb } = require('../lib/db');
const { verifyCsrf, buildClearSessionCookie } = require('../lib/security');
const { getOptionalEnv } = require('../lib/env');
const { readJsonBody, resolveAuthSession, sendJson, sendError } = require('../lib/http');
const { getOrCreateVapidKeys, sendWebPushNotification } = require('../lib/webPush');
const {
  getIstDateParts,
  getCurrentScheduleBlock,
  isActionableBlock,
  getChapterForGroupFromLists,
  getAlertStage,
  buildReminderMessage
} = require('../lib/timetable');

function hasValidCronSecret(req) {
  const expected = getOptionalEnv('CRON_SECRET', '');
  if (!expected) return false;
  const provided = String(
    (req.headers && (req.headers['x-cron-secret'] || req.headers.authorization?.replace(/^Bearer\s+/i, ''))) ||
    (req.query && req.query.secret) ||
    ''
  ).trim();
  return Boolean(provided && provided === expected);
}

async function resolveStudentUser(db) {
  return db.collection('users').findOne(
    { role: 'student' },
    { projection: { userId: 1, username: 1, pushSubscriptions: 1 } }
  );
}

async function dispatchToSubscriptions(db, studentUserId, subscriptions, payload, vapid) {
  const list = Array.isArray(subscriptions) ? subscriptions : [];
  if (list.length === 0) return { sent: 0, expiredRemoved: 0 };

  const results = await Promise.all(
    list.map(async (sub) => {
      try {
        const res = await sendWebPushNotification(sub, payload, vapid);
        return { endpoint: sub.endpoint, ...res };
      } catch (err) {
        return { endpoint: sub.endpoint, ok: false, expired: false, error: err.message };
      }
    })
  );

  const expiredEndpoints = results.filter((r) => r.expired && r.endpoint).map((r) => r.endpoint);
  if (expiredEndpoints.length > 0 && studentUserId) {
    await db.collection('users').updateOne(
      { userId: studentUserId },
      { $pull: { pushSubscriptions: { endpoint: { $in: expiredEndpoints } } } }
    );
  }

  return {
    sent: results.filter((r) => r.ok).length,
    failed: results.filter((r) => !r.ok).length,
    expiredRemoved: expiredEndpoints.length
  };
}

async function runTimetablePushCheck(db, now = new Date()) {
  const ist = getIstDateParts(now);
  const block = getCurrentScheduleBlock(ist);
  if (!isActionableBlock(block)) {
    return { ok: true, skipped: 'non_study_slot', slot: block ? block.id : null, istTime: `${ist.hour}:${ist.minute}` };
  }

  const stage = getAlertStage(block, ist.minuteOfDay, 10);
  if (stage < 0) {
    return { ok: true, skipped: 'before_slot', slot: block.id };
  }

  const student = await resolveStudentUser(db);
  if (!student) return { ok: true, skipped: 'no_student' };
  const subs = Array.isArray(student.pushSubscriptions) ? student.pushSubscriptions : [];
  if (subs.length === 0) {
    return { ok: true, skipped: 'no_subscriptions', slot: block.id };
  }

  let targetChapter = null;
  if (block.kind === 'chapter' && block.chapterGroup) {
    const [subjects, chapters] = await Promise.all([
      db.collection('subjects').find({}).toArray(),
      db.collection('chapters').find({}).toArray()
    ]);
    targetChapter = getChapterForGroupFromLists(subjects, chapters, block.chapterGroup, ist.dayNumber);
  }

  const slotStartMs = ist.slotStartUtcMs(block.start);
  if (targetChapter) {
    const progressDoc = await db.collection('studentProgress').findOne({
      userId: student.userId,
      recordKey: `chapter:${targetChapter.id}`
    });
    const lastVisitedMs = Number(progressDoc?.value?.lastVisitedAt) || 0;
    if (lastVisitedMs >= slotStartMs) {
      return { ok: true, skipped: 'chapter_already_opened', slot: block.id, chapterId: targetChapter.id };
    }
  } else {
    const recentAttempt = await db.collection('examAttempts').findOne({
      userId: student.userId,
      submittedAt: { $gte: new Date(slotStartMs) }
    });
    if (recentAttempt) {
      return { ok: true, skipped: 'activity_detected', slot: block.id };
    }
  }

  const logKey = `pushReminderLog:${ist.dateKey}`;
  const logDoc = await db.collection('studentProgress').findOne({
    userId: student.userId,
    recordKey: logKey
  });
  const sentMap = (logDoc && logDoc.value && typeof logDoc.value === 'object') ? { ...logDoc.value } : {};
  const lastStageSent = Number.isInteger(sentMap[block.id]) ? sentMap[block.id] : -1;
  if (lastStageSent >= stage) {
    return { ok: true, skipped: 'stage_already_sent', slot: block.id, stage };
  }

  const vapid = await getOrCreateVapidKeys(db);
  const msg = buildReminderMessage(block, targetChapter, stage);
  const targetUrl = targetChapter
    ? `./?openChapter=${encodeURIComponent(targetChapter.id)}&tab=${encodeURIComponent(block.tab || 'notes')}`
    : (block.route ? `./?openRoute=${encodeURIComponent(block.route)}` : './');

  const delivery = await dispatchToSubscriptions(db, student.userId, subs, {
    title: msg.title,
    body: msg.body,
    tag: `aliraja-slot-${block.id}`,
    renotify: true,
    url: targetUrl,
    chapterId: targetChapter ? targetChapter.id : null,
    slotId: block.id,
    stage
  }, vapid);

  if (delivery.sent > 0) {
    sentMap[block.id] = stage;
    await db.collection('studentProgress').updateOne(
      { userId: student.userId, recordKey: logKey },
      {
        $set: {
          userId: student.userId,
          recordKey: logKey,
          recordType: 'push_log',
          value: sentMap,
          updatedAt: new Date()
        }
      },
      { upsert: true }
    );
  }

  return { ok: true, slot: block.id, stage, chapterId: targetChapter ? targetChapter.id : null, ...delivery };
}

async function requireSession(req, res, db, requiredRole = null) {
  const auth = await resolveAuthSession(req, db);
  if (!auth) {
    res.setHeader('Set-Cookie', buildClearSessionCookie(req));
    sendError(res, 401, 'Authentication required. Please sign in.', 'UNAUTHORIZED');
    return null;
  }
  if (requiredRole && auth.user.role !== requiredRole) {
    sendError(res, 403, 'You do not have permission for this action.', 'FORBIDDEN');
    return null;
  }
  return auth;
}

module.exports = async function handler(req, res) {
  try {
    const db = await getDb();
    const action = String((req.query && req.query.action) || '').trim();

    if (req.method === 'GET' && action === 'vapidPublicKey') {
      const auth = await requireSession(req, res, db);
      if (!auth) return;
      const vapid = await getOrCreateVapidKeys(db);
      return sendJson(res, 200, { ok: true, publicKey: vapid.publicKey });
    }

    if (action === 'tick') {
      if (!hasValidCronSecret(req)) {
        const auth = await requireSession(req, res, db, 'parent');
        if (!auth) return;
        if (req.method !== 'GET' && !verifyCsrf(req, auth.session)) {
          return sendError(res, 403, 'Invalid CSRF token.', 'CSRF_FAILED');
        }
      }
      const result = await runTimetablePushCheck(db, new Date());
      return sendJson(res, 200, result);
    }

    const auth = await requireSession(req, res, db);
    if (!auth) return;

    if (req.method === 'GET' && action === 'status') {
      const student = await resolveStudentUser(db);
      const subs = Array.isArray(student?.pushSubscriptions) ? student.pushSubscriptions : [];
      return sendJson(res, 200, {
        ok: true,
        subscribedDevices: subs.length
      });
    }

    if (req.method !== 'POST') {
      return sendError(res, 405, 'Method not allowed.', 'METHOD_NOT_ALLOWED');
    }
    if (!verifyCsrf(req, auth.session)) {
      return sendError(res, 403, 'Invalid CSRF token.', 'CSRF_FAILED');
    }

    const body = await readJsonBody(req);

    if (action === 'subscribe') {
      const sub = body && body.subscription;
      const endpoint = String(sub?.endpoint || '').trim();
      const p256dh = String(sub?.keys?.p256dh || '').trim();
      const authKey = String(sub?.keys?.auth || '').trim();
      if (!endpoint || !p256dh || !authKey) {
        return sendError(res, 400, 'Valid push subscription object is required.', 'BAD_REQUEST');
      }
      const student = await resolveStudentUser(db);
      if (!student) return sendError(res, 404, 'Student account not found.', 'NOT_FOUND');

      const existing = (Array.isArray(student.pushSubscriptions) ? student.pushSubscriptions : [])
        .filter((s) => s && s.endpoint && s.endpoint !== endpoint)
        .slice(-9);
      existing.push({
        endpoint,
        keys: { p256dh, auth: authKey },
        userAgent: String(req.headers['user-agent'] || '').slice(0, 160),
        addedAt: new Date()
      });

      await db.collection('users').updateOne(
        { userId: student.userId },
        { $set: { pushSubscriptions: existing, updatedAt: new Date() } }
      );
      return sendJson(res, 200, { ok: true, subscribedDevices: existing.length });
    }

    if (action === 'unsubscribe') {
      const endpoint = String(body?.endpoint || '').trim();
      const student = await resolveStudentUser(db);
      if (!student) return sendError(res, 404, 'Student account not found.', 'NOT_FOUND');
      if (endpoint) {
        await db.collection('users').updateOne(
          { userId: student.userId },
          { $pull: { pushSubscriptions: { endpoint } } }
        );
      }
      const refreshed = await resolveStudentUser(db);
      return sendJson(res, 200, {
        ok: true,
        subscribedDevices: Array.isArray(refreshed?.pushSubscriptions) ? refreshed.pushSubscriptions.length : 0
      });
    }

    if (action === 'test') {
      const student = await resolveStudentUser(db);
      const subs = Array.isArray(student?.pushSubscriptions) ? student.pushSubscriptions : [];
      if (subs.length === 0) {
        return sendError(res, 400, 'No iPad/browser is subscribed yet. Enable Study Alerts on Ali\'s iPad first.', 'NO_SUBSCRIPTIONS');
      }
      const vapid = await getOrCreateVapidKeys(db);
      const delivery = await dispatchToSubscriptions(db, student.userId, subs, {
        title: 'ALI RAJA • Test Study Alert ✓',
        body: 'Ali, background study reminders iPad par kaam kar rahe hain! Tap karke app open karo.',
        tag: 'aliraja-test',
        renotify: true,
        url: './'
      }, vapid);
      return sendJson(res, 200, { ok: true, ...delivery });
    }

    return sendError(res, 400, 'Unsupported push action.', 'BAD_ACTION');
  } catch (err) {
    console.error('[Push API Error]', err);
    const safeMsg = err && err.message ? String(err.message).slice(0, 220) : 'Push API failed.';
    return sendError(res, 500, safeMsg, (err && err.code) || 'INTERNAL_ERROR');
  }
};

module.exports._internals = {
  requireSession,
  runTimetablePushCheck
};
