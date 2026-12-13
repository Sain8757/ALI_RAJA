'use strict';

const { withAuth, sendJson, sendError, readJsonBody } = require('../lib/http');
const { hashPassword } = require('../lib/security');
const { validatePasswordStrength } = require('../lib/validation');

function todayKey(date = new Date()) {
  const d = new Date(date);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

module.exports = withAuth(async function handler(req, res) {
  const { db } = req.auth;
  const student = await db.collection('users').findOne(
    { username: 'ali.raja', role: 'student' },
    { projection: { passwordHash: 0 } }
  );
  if (!student) {
    return sendError(res, 404, 'Student account (ali.raja) not found.', 'NOT_FOUND');
  }

  if (req.method === 'GET') {
    const [sessions, studyPlan, aiLogs] = await Promise.all([
      db.collection('sessions').find({
        userId: student.userId,
        revoked: false,
        $or: [
          { expiresAt: { $exists: false } },
          { expiresAt: { $gt: new Date() } }
        ]
      }, { projection: { tokenHash: 0, csrfToken: 0 } }).sort({ lastSeenAt: -1 }).toArray(),
      db.collection('studyPlans').findOne({ userId: student.userId, dateKey: todayKey() }),
      db.collection('aiUsageLogs').find({ userId: student.userId }).sort({ createdAt: -1 }).limit(30).toArray()
    ]);

    return sendJson(res, 200, {
      ok: true,
      student: {
        userId: student.userId,
        username: student.username,
        displayName: student.displayName,
        lastLoginAt: student.lastLoginAt || null
      },
      sessions,
      studyPlan,
      recentAiLogs: aiLogs
    });
  }

  if (req.method !== 'POST') {
    return sendError(res, 405, 'Method not allowed', 'METHOD_NOT_ALLOWED');
  }

  const action = String((req.query && req.query.action) || '');
  const body = await readJsonBody(req);
  const now = new Date();

  if (action === 'set_targets') {
    const dailyQuestionGoal = Math.min(300, Math.max(5, Number(body.dailyQuestionGoal) || 20));
    const dailyMinutesGoal = Math.min(480, Math.max(10, Number(body.dailyMinutesGoal) || 45));
    const focusNote = String(body.focusNote || '').trim().slice(0, 300);
    const targetChapterIds = Array.isArray(body.targetChapterIds) ? body.targetChapterIds.slice(0, 6) : [];

    const settingsDoc = await db.collection('studentProgress').findOne({
      userId: student.userId,
      recordKey: 'settings'
    });
    const prevSettings = (settingsDoc && settingsDoc.value) || {};
    const nextSettings = {
      ...prevSettings,
      dailyQuestionGoal,
      dailyMinutesGoal,
      ...(body.examTotalQuestions ? { examTotalQuestions: Math.min(200, Math.max(10, Number(body.examTotalQuestions))) } : {}),
      ...(body.examDurationMinutes ? { examDurationMinutes: Math.min(240, Math.max(10, Number(body.examDurationMinutes))) } : {}),
      ...(typeof body.negativeMarking === 'boolean' ? { negativeMarking: body.negativeMarking } : {}),
      ...(body.negativeMarkValue !== undefined ? { negativeMarkValue: Math.max(0, Number(body.negativeMarkValue)) } : {})
    };

    await db.collection('studentProgress').updateOne(
      { userId: student.userId, recordKey: 'settings' },
      {
        $set: {
          userId: student.userId,
          recordKey: 'settings',
          recordType: 'settings',
          value: nextSettings,
          updatedAt: now
        }
      },
      { upsert: true }
    );

    const dateKey = todayKey();
    const planDoc = {
      planId: `plan_${student.userId}_${dateKey}`,
      userId: student.userId,
      dateKey,
      dailyQuestionTarget: dailyQuestionGoal,
      dailyMinutesTarget: dailyMinutesGoal,
      focusNote,
      targetChapterIds,
      assignedBy: req.auth.user.username,
      updatedAt: now
    };
    await db.collection('studyPlans').updateOne(
      { userId: student.userId, dateKey },
      { $set: planDoc },
      { upsert: true }
    );

    return sendJson(res, 200, { ok: true, settings: nextSettings, studyPlan: planDoc });
  }

  if (action === 'reset_student_password') {
    const newPassword = String(body.newPassword || '');
    const err = validatePasswordStrength(newPassword);
    if (err) return sendError(res, 400, err, 'WEAK_PASSWORD');

    const passwordHash = await hashPassword(newPassword);
    await db.collection('users').updateOne(
      { userId: student.userId },
      {
        $set: {
          passwordHash,
          failedLoginAttempts: 0,
          lockUntil: null,
          passwordResetAt: now,
          updatedAt: now
        }
      }
    );

    if (body.revokeSessions !== false) {
      await db.collection('sessions').updateMany(
        { userId: student.userId, revoked: false },
        { $set: { revoked: true, revokedAt: now, revokedBy: req.auth.user.username } }
      );
    }

    return sendJson(res, 200, { ok: true, message: 'Student password updated securely.' });
  }

  if (action === 'revoke_session') {
    const sessionId = body.sessionId ? String(body.sessionId).trim() : null;
    if (sessionId) {
      await db.collection('sessions').updateOne(
        { sessionId, userId: student.userId },
        { $set: { revoked: true, revokedAt: now, revokedBy: req.auth.user.username } }
      );
    } else {
      await db.collection('sessions').updateMany(
        { userId: student.userId, revoked: false },
        { $set: { revoked: true, revokedAt: now, revokedBy: req.auth.user.username } }
      );
    }
    return sendJson(res, 200, { ok: true });
  }

  if (action === 'update_chapter_meta') {
    const chapterId = String(body.chapterId || '').trim();
    if (!chapterId) return sendError(res, 400, 'chapterId required.', 'BAD_REQUEST');
    const updates = { updatedAt: now };
    if (['reference_book', 'verified_official'].includes(body.syllabusStatus)) {
      updates.syllabusStatus = body.syllabusStatus;
    }
    if (['unverified', 'high', 'moderate', 'low'].includes(body.examImportance)) {
      updates.examImportance = body.examImportance;
    }
    await db.collection('chapters').updateOne({ id: chapterId }, { $set: updates });
    return sendJson(res, 200, { ok: true });
  }

  return sendError(res, 400, 'Unknown parent action.', 'BAD_ACTION');
}, { roles: ['parent'] });
