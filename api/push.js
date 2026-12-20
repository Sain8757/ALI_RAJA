'use strict';

const { getDb, touchSyncPulse } = require('../lib/db');
const { verifyCsrf, buildClearSessionCookie } = require('../lib/security');
const { getOptionalEnv } = require('../lib/env');
const { readJsonBody, resolveAuthSession, sendJson, sendError } = require('../lib/http');
const { getOrCreateVapidKeys, sendWebPushNotification } = require('../lib/webPush');
const {
  SYLLABUS_TRACKS,
  getIstDateParts,
  getCurrentScheduleBlock,
  isActionableBlock,
  getChapterSectionProgress,
  getOrderedChaptersForTrack,
  getNextIncompleteTab,
  pickTrackMissionChapter,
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

async function resolveTodayLockedMission(db, studentUserId, ist, settingsVal = null) {
  const [subjects, chapters, progressDocs, studyPlanDoc] = await Promise.all([
    db.collection('subjects').find({}).toArray(),
    db.collection('chapters').find({}).toArray(),
    db.collection('studentProgress').find({ userId: studentUserId, recordType: { $in: ['chapter_state', 'settings', 'daily_mission'] } }).toArray(),
    db.collection('studyPlans').findOne({ userId: studentUserId, dateKey: ist.dateKey })
  ]);

  const stateByChapterId = {};
  let cfgSettings = settingsVal;
  let existingLock = {};
  const lockKey = `dailyMission:${ist.dateKey}`;
  for (const doc of progressDocs) {
    if (doc.recordType === 'chapter_state' && doc.chapterId && doc.value) {
      stateByChapterId[doc.chapterId] = doc.value;
    } else if (!cfgSettings && doc.recordType === 'settings' && doc.value) {
      cfgSettings = doc.value;
    } else if (doc.recordKey === lockKey && doc.value && typeof doc.value === 'object') {
      existingLock = doc.value;
    }
  }

  const pickOpts = {
    priorityChapterId: cfgSettings?.priorityChapterId || null,
    targetChapterIds: Array.isArray(studyPlanDoc?.targetChapterIds) ? studyPlanDoc.targetChapterIds : []
  };

  const mission = {};
  const nextLock = {};
  let lockChanged = false;

  for (const track of SYLLABUS_TRACKS) {
    const ordered = getOrderedChaptersForTrack(subjects, chapters, track.key);
    const ch = pickTrackMissionChapter(ordered, stateByChapterId, existingLock[track.key] || null, pickOpts);
    if (ch) {
      nextLock[track.key] = ch.id;
      if (existingLock[track.key] !== ch.id) lockChanged = true;
      mission[track.key] = {
        track,
        chapter: ch,
        progress: getChapterSectionProgress(stateByChapterId[ch.id]),
        state: stateByChapterId[ch.id] || {}
      };
    }
  }

  if (lockChanged && Object.keys(nextLock).length > 0) {
    await db.collection('studentProgress').updateOne(
      { userId: studentUserId, recordKey: lockKey },
      {
        $set: {
          userId: studentUserId,
          recordKey: lockKey,
          recordType: 'daily_mission',
          value: nextLock,
          updatedAt: new Date()
        }
      },
      { upsert: true }
    );
  }

  return mission;
}

async function runTimetablePushCheck(db, now = new Date()) {
  const ist = getIstDateParts(now);
  const student = await resolveStudentUser(db);
  if (!student) return { ok: true, skipped: 'no_student' };

  const settingsDoc = await db.collection('studentProgress').findOne({
    userId: student.userId,
    recordKey: 'settings'
  });
  const timetableConfig = settingsDoc?.value?.timetableConfig || null;
  if (timetableConfig && (timetableConfig.alertsEnabled === false || timetableConfig.holidayMode === true)) {
    return { ok: true, skipped: timetableConfig.holidayMode ? 'holiday_mode_paused' : 'alerts_paused_by_parent' };
  }

  const block = getCurrentScheduleBlock(ist, timetableConfig);
  if (!isActionableBlock(block)) {
    return { ok: true, skipped: 'non_study_slot', slot: block ? block.id : null, istTime: `${ist.hour}:${ist.minute}` };
  }

  const stage = getAlertStage(block, ist.minuteOfDay, block.kind === 'wakeup' ? 5 : 10);
  if (stage < 0) {
    return { ok: true, skipped: 'before_slot', slot: block.id };
  }

  const subs = Array.isArray(student.pushSubscriptions) ? student.pushSubscriptions : [];
  if (subs.length === 0) {
    return { ok: true, skipped: 'no_subscriptions', slot: block.id };
  }

  if (block.kind === 'wakeup') {
    const ackDoc = await db.collection('studentProgress').findOne({
      userId: student.userId,
      recordKey: `wakeupAck:${ist.dateKey}`
    });
    if (ackDoc && ackDoc.value && ackDoc.value.acknowledgedAt) {
      return { ok: true, skipped: 'already_woke_up', slot: block.id };
    }
  }

  const mission = block.kind === 'wakeup' ? {} : await resolveTodayLockedMission(db, student.userId, ist, settingsDoc?.value || null);
  const slotStartMs = ist.slotStartUtcMs(block.start);

  // Respect active study: if Ali is actively studying (heartbeat or any chapter visit in last 35 min), stay silent!
  if (block.kind !== 'wakeup') {
    const ACTIVE_GRACE_MS = 35 * 60 * 1000;
    const heartbeatDoc = await db.collection('studentProgress').findOne({
      userId: student.userId,
      recordKey: 'studyHeartbeat'
    });
    const lastHeartbeatMs = Number(heartbeatDoc?.value?.activeAt) || 0;
    if (lastHeartbeatMs >= (now.getTime() - ACTIVE_GRACE_MS)) {
      return {
        ok: true,
        skipped: 'student_actively_studying',
        slot: block.id,
        chapterId: heartbeatDoc?.value?.chapterId || null
      };
    }

    const activeIncompleteEntry = Object.values(mission).find((entry) => (
      !entry.progress.isCompleted &&
      (Number(entry.state?.lastVisitedAt) || 0) >= (now.getTime() - ACTIVE_GRACE_MS)
    ));
    if (activeIncompleteEntry) {
      return {
        ok: true,
        skipped: 'student_actively_studying_chapter',
        slot: block.id,
        activeChapterId: activeIncompleteEntry.chapter.id
      };
    }
  }

  let targetChapter = null;
  let sectionsDone = 0;
  let dailyDoneCount = 0;
  let pendingLabels = [];

  if (block.kind === 'wakeup') {
    targetChapter = null;
  } else if (block.kind === 'chapter' && block.chapterGroup) {
    const entry = mission[block.chapterGroup];
    if (entry) {
      targetChapter = entry.chapter;
      sectionsDone = entry.progress.sectionsCompletedCount;
      if (entry.progress.isCompleted) {
        return { ok: true, skipped: 'chapter_completed_5_of_5', slot: block.id, chapterId: targetChapter.id };
      }
      // If student opened this target chapter during this slot and is actively within 20 min, wait before nagging
      const lastVisitedMs = Number(entry.state?.lastVisitedAt) || 0;
      if (lastVisitedMs >= slotStartMs && (now.getTime() - lastVisitedMs) < 20 * 60 * 1000) {
        return { ok: true, skipped: 'chapter_in_progress', slot: block.id, chapterId: targetChapter.id, sectionsDone };
      }
    }
  } else if (block.kind === 'day-review') {
    const entries = Object.values(mission);
    dailyDoneCount = entries.filter((e) => e.progress.isCompleted).length;
    const pending = entries.filter((e) => !e.progress.isCompleted);
    if (pending.length === 0) {
      return { ok: true, skipped: 'all_4_chapters_completed', slot: block.id, dailyDoneCount };
    }
    pendingLabels = pending.map((e) => e.track.label);
    targetChapter = pending[0].chapter;
    sectionsDone = pending[0].progress.sectionsCompletedCount;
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
  const msg = buildReminderMessage(block, targetChapter, stage, {
    sectionsDone,
    dailyDoneCount,
    pendingLabels
  });
  const strictOrderOn = Boolean(settingsDoc?.value?.strictStudyOrder);
  const targetEntry = targetChapter ? Object.values(mission).find((e) => e.chapter?.id === targetChapter.id) : null;
  const resolvedTab = targetChapter
    ? getNextIncompleteTab(targetEntry?.state || {}, { strictStudyOrder: strictOrderOn }).tab
    : (block.tab || 'notes');
  const targetUrl = targetChapter
    ? `./?openChapter=${encodeURIComponent(targetChapter.id)}&tab=${encodeURIComponent(resolvedTab)}`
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

    if (req.method === 'GET' && action === 'latestAlert') {
      const student = await resolveStudentUser(db);
      if (!student) return sendError(res, 404, 'Student account not found.', 'NOT_FOUND');
      const doc = await db.collection('studentProgress').findOne({
        userId: student.userId,
        recordKey: 'parent_alert:latest'
      });
      return sendJson(res, 200, { ok: true, alert: doc?.value || null });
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

    if (action === 'heartbeat') {
      const student = await resolveStudentUser(db);
      if (!student) return sendError(res, 404, 'Student account not found.', 'NOT_FOUND');
      const chapterId = body && body.chapterId ? String(body.chapterId).trim().slice(0, 80) : null;
      const route = body && body.route ? String(body.route).trim().slice(0, 60) : null;
      const activeAt = Date.now();
      await db.collection('studentProgress').updateOne(
        { userId: student.userId, recordKey: 'studyHeartbeat' },
        {
          $set: {
            userId: student.userId,
            recordKey: 'studyHeartbeat',
            recordType: 'study_heartbeat',
            value: { activeAt, chapterId, ...(route ? { route } : {}) },
            updatedAt: new Date()
          }
        },
        { upsert: true }
      );
      await touchSyncPulse(db, student.userId, 'student', route || 'heartbeat');
      return sendJson(res, 200, { ok: true, activeAt });
    }

    if (action === 'wakeupAck') {
      const student = await resolveStudentUser(db);
      if (!student) return sendError(res, 404, 'Student account not found.', 'NOT_FOUND');
      const ist = getIstDateParts(new Date());
      const ackKey = `wakeupAck:${ist.dateKey}`;
      const acknowledgedAt = Date.now();
      await db.collection('studentProgress').updateOne(
        { userId: student.userId, recordKey: ackKey },
        {
          $set: {
            userId: student.userId,
            recordKey: ackKey,
            recordType: 'wakeup_ack',
            value: { acknowledgedAt, dateKey: ist.dateKey },
            updatedAt: new Date()
          }
        },
        { upsert: true }
      );
      await touchSyncPulse(db, student.userId, 'student', 'wakeupAck');
      return sendJson(res, 200, { ok: true, dateKey: ist.dateKey, acknowledgedAt });
    }

    if (action === 'ackParentAlert') {
      const student = await resolveStudentUser(db);
      if (!student) return sendError(res, 404, 'Student account not found.', 'NOT_FOUND');
      const alertId = String(body?.alertId || '').trim();
      const doc = await db.collection('studentProgress').findOne({
        userId: student.userId,
        recordKey: 'parent_alert:latest'
      });
      const acknowledgedAt = Date.now();
      if (doc && doc.value && (!alertId || doc.value.alertId === alertId)) {
        await db.collection('studentProgress').updateOne(
          { userId: student.userId, recordKey: 'parent_alert:latest' },
          {
            $set: {
              'value.acknowledgedAt': acknowledgedAt,
              updatedAt: new Date()
            }
          }
        );
      }
      await touchSyncPulse(db, student.userId, 'student', 'ackParentAlert');
      return sendJson(res, 200, { ok: true, alertId, acknowledgedAt });
    }

    if (action === 'test') {
      const student = await resolveStudentUser(db);
      const subs = Array.isArray(student?.pushSubscriptions) ? student.pushSubscriptions : [];
      if (subs.length === 0) {
        return sendError(res, 400, 'No iPad/browser is subscribed yet. Enable Study Alerts on Ali\'s iPad first.', 'NO_SUBSCRIPTIONS');
      }
      const vapid = await getOrCreateVapidKeys(db);
      const nowMs = Date.now();
      const delivery = await dispatchToSubscriptions(db, student.userId, subs, {
        title: 'ALI RAJA • Test Study Alert ✓',
        body: 'Ali, background study reminders iPad par kaam kar rahe hain! Tap karke app open karo.',
        tag: 'aliraja-test',
        renotify: true,
        isParentAlert: true,
        alertId: `test_${nowMs}`,
        createdAt: nowMs,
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
