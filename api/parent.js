'use strict';

const { withAuth, sendJson, sendError, readJsonBody } = require('../lib/http');
const {
  touchSyncPulse,
  getConfiguredPdfSlots,
  getPdfDbBySlot,
  getAllPdfDbs,
  isMongoQuotaError,
  extractPdfChunkBuffer
} = require('../lib/db');
const {
  isR2Configured,
  putR2Object,
  deleteR2Object,
  r2ChapterChunkKey,
  r2PyqChunkKey
} = require('../lib/r2');
const { hashPassword, generateOpaqueToken } = require('../lib/security');
const { validatePasswordStrength, validateChapterVideosInput, validateCoverImageDataUrl, validateQuestionInput } = require('../lib/validation');
const {
  parseApiKeysInput,
  buildPublicGeminiKeySummary,
  testParentGeminiKeys,
  isAuthOrKeyError,
  generateChapterNotes,
  generateChapterVocabulary,
  extractRawTextFromPdfWithGemini,
  classifyAndFormatDocQuestionsBatch
} = require('../lib/gemini');
const { extractTextFromDocxBuffer, splitQuestionsTextIntoBatches, parseParentDocJsonQuestions, parseParentAiNotesJson, parseParentVocabJson, parseParentPyqJson, parseMathConceptGuideJson } = require('../lib/docParser');
const { findBestChapterVideos, fetchYouTubePlaylistVideos } = require('../lib/youtubeSearch');
const { getOptionalEnv } = require('../lib/env');
const { getIstDateParts, sanitizeTimetableConfig } = require('../lib/timetable');
const { getOrCreateVapidKeys, sendWebPushNotification } = require('../lib/webPush');

function todayKey(date = new Date()) {
  return getIstDateParts(new Date(date)).dateKey;
}

function tomorrowKey(date = new Date()) {
  return getIstDateParts(new Date(new Date(date).getTime() + 86400000)).dateKey;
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
    const tKey = todayKey();
    const tmKey = tomorrowKey();
    const [sessions, studyPlan, tomorrowPlan, aiLogs, parentDoc, settingsDoc, recentWakeupsDocs, heartbeatDoc, todayStudyLogDoc, pushLogDoc, assignedTestDocs, doubtDocs, syncPulseDoc] = await Promise.all([
      db.collection('sessions').find({
        userId: student.userId,
        revoked: false,
        $or: [
          { expiresAt: { $exists: false } },
          { expiresAt: { $gt: new Date() } }
        ]
      }, { projection: { tokenHash: 0, csrfToken: 0 } }).sort({ lastSeenAt: -1 }).toArray(),
      db.collection('studyPlans').findOne({ userId: student.userId, dateKey: tKey }),
      db.collection('studyPlans').findOne({ userId: student.userId, dateKey: tmKey }),
      db.collection('aiUsageLogs').find({ userId: student.userId }).sort({ createdAt: -1 }).limit(30).toArray(),
      db.collection('users').findOne({ userId: req.auth.user.userId }, { projection: { geminiApiKeys: 1 } }),
      db.collection('studentProgress').findOne({ userId: student.userId, recordKey: 'settings' }),
      db.collection('studentProgress').find({ userId: student.userId, recordType: 'wakeup_ack' }).sort({ updatedAt: -1 }).limit(7).toArray(),
      db.collection('studentProgress').findOne({ userId: student.userId, recordKey: 'studyHeartbeat' }),
      db.collection('studentProgress').findOne({ userId: student.userId, recordKey: `study_log:${tKey}` }),
      db.collection('studentProgress').findOne({ userId: student.userId, recordKey: `pushReminderLog:${tKey}` }),
      db.collection('studentProgress').find({ userId: student.userId, recordType: 'parent_assigned_test' }).sort({ updatedAt: -1 }).limit(20).toArray(),
      db.collection('studentProgress').find({ userId: student.userId, recordType: 'student_doubt' }).sort({ updatedAt: -1 }).limit(30).toArray(),
      db.collection('studentProgress').findOne({ userId: student.userId, recordKey: 'syncPulse' })
    ]);

    const recentWakeups = recentWakeupsDocs.map((d) => d.value).filter(Boolean);
    const todayWakeup = recentWakeups.find((w) => w.dateKey === tKey) || null;
    const assignedTests = assignedTestDocs.map((d) => d.value).filter(Boolean).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    const studentDoubts = doubtDocs.map((d) => d.value).filter(Boolean).sort((a, b) => {
      const ar = a.resolvedAt ? 1 : 0;
      const br = b.resolvedAt ? 1 : 0;
      if (ar !== br) return ar - br;
      return (b.createdAt || 0) - (a.createdAt || 0);
    });

    return sendJson(res, 200, {
      ok: true,
      student: {
        userId: student.userId,
        username: student.username,
        displayName: student.displayName,
        lastLoginAt: student.lastLoginAt || null
      },
      todayDateKey: tKey,
      tomorrowDateKey: tmKey,
      sessions,
      studyPlan,
      tomorrowPlan,
      studentSettings: settingsDoc?.value ? { ...settingsDoc.value, negativeMarking: false, negativeMarkValue: 0 } : null,
      disciplineLog: {
        todayWakeup,
        recentWakeups,
        heartbeat: heartbeatDoc?.value || null,
        todayStudyLog: todayStudyLogDoc?.value || null,
        pushLog: pushLogDoc?.value || {}
      },
      assignedTests,
      studentDoubts,
      recentAiLogs: aiLogs,
      syncPulse: syncPulseDoc?.value || null,
      geminiKeys: buildPublicGeminiKeySummary(parentDoc?.geminiApiKeys || []),
      envGeminiKeyConfigured: Boolean(getOptionalEnv('GEMINI_API_KEY') || getOptionalEnv('GEMINI_API_KEYS'))
    });
  }

  if (req.method !== 'POST') {
    return sendError(res, 405, 'Method not allowed', 'METHOD_NOT_ALLOWED');
  }

  const action = String((req.query && req.query.action) || '');
  const body = await readJsonBody(req, 4.2 * 1024 * 1024);
  const now = new Date();
  let capturedReply = null;
  const captureRes = {
    statusCode: 200,
    setHeader(k, v) { res.setHeader(k, v); },
    end(payload) { capturedReply = { statusCode: this.statusCode, payload }; }
  };

  await (async function handleParentPost(res) {

  async function syncChapterParentDocMeta(chapterId, preferredBatchId = null) {
    const activeDocQs = await db.collection('questions')
      .find(
        { chapterId, isParentDoc: true, disabledByParent: { $ne: true } },
        { projection: { difficulty: 1, docBatchId: 1 } }
      )
      .toArray();
    if (activeDocQs.length === 0) {
      await db.collection('chapters').updateOne(
        { id: chapterId },
        { $set: { parentDocMeta: null, updatedAt: new Date() } }
      );
      return null;
    }
    let easy = 0;
    let moderate = 0;
    let hard = 0;
    for (const q of activeDocQs) {
      const d = String(q.difficulty || 'Moderate').toLowerCase();
      if (d === 'easy') easy += 1;
      else if (d === 'hard' || d === 'difficult') hard += 1;
      else moderate += 1;
    }
    const existingCh = await db.collection('chapters').findOne({ id: chapterId }, { projection: { parentDocMeta: 1 } });
    const batchId = preferredBatchId || existingCh?.parentDocMeta?.docBatchId || activeDocQs[0]?.docBatchId || `doc_${Date.now().toString(36)}`;
    const meta = {
      docBatchId: batchId,
      count: activeDocQs.length,
      easy,
      moderate,
      hard,
      updatedAt: Date.now()
    };
    await db.collection('chapters').updateOne(
      { id: chapterId },
      { $set: { parentDocMeta: meta, updatedAt: new Date() } }
    );
    return meta;
  }

  if (action === 'set_targets') {
    const dailyQuestionGoal = Math.min(300, Math.max(5, Number(body.dailyQuestionGoal) || 20));
    const dailyMinutesGoal = Math.min(480, Math.max(10, Number(body.dailyMinutesGoal) || 45));
    const focusNote = String(body.focusNote || '').trim().slice(0, 300);
    const targetChapterIds = Array.isArray(body.targetChapterIds)
      ? [...new Set(body.targetChapterIds.map((id) => String(id || '').trim()).filter(Boolean))].slice(0, 25)
      : [];
    const targetDateMode = body.targetDate === 'tomorrow' ? 'tomorrow' : 'today';

    const settingsDoc = await db.collection('studentProgress').findOne({
      userId: student.userId,
      recordKey: 'settings'
    });
    const prevSettings = (settingsDoc && settingsDoc.value) || {};
    const targetExamDate = (typeof body.targetExamDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.targetExamDate.trim()))
      ? body.targetExamDate.trim()
      : null;

    const nextTimetable = body.timetableConfig ? sanitizeTimetableConfig(body.timetableConfig) : null;
    const nextSettings = {
      ...prevSettings,
      dailyQuestionGoal,
      dailyMinutesGoal,
      ...(targetExamDate ? { targetExamDate } : {}),
      ...(body.examTotalQuestions ? { examTotalQuestions: Math.min(200, Math.max(10, Number(body.examTotalQuestions))) } : {}),
      ...(body.examDurationMinutes ? { examDurationMinutes: Math.min(240, Math.max(10, Number(body.examDurationMinutes))) } : {}),
      negativeMarking: false,
      negativeMarkValue: 0,
      ...(typeof body.strictStudyOrder === 'boolean' ? { strictStudyOrder: body.strictStudyOrder } : {}),
      ...(typeof body.mistakesLockEnabled === 'boolean' ? { mistakesLockEnabled: body.mistakesLockEnabled } : {}),
      ...(body.mistakesLockLimit !== undefined ? { mistakesLockLimit: Math.min(50, Math.max(1, Number(body.mistakesLockLimit) || 5)) } : {}),
      ...(typeof body.autoReassignEnabled === 'boolean' ? { autoReassignEnabled: body.autoReassignEnabled } : {}),
      ...(body.autoReassignThreshold !== undefined ? { autoReassignThreshold: Math.min(90, Math.max(20, Number(body.autoReassignThreshold) || 60)) } : {}),
      ...(body.notesMinMinutes !== undefined ? { notesMinMinutes: Math.min(120, Math.max(0, Number(body.notesMinMinutes))) } : {}),
      ...(body.vocabSecPerWord !== undefined ? { vocabSecPerWord: Math.min(180, Math.max(0, Number(body.vocabSecPerWord))) } : {}),
      ...(body.ncertMinMinutes !== undefined ? { ncertMinMinutes: Math.min(120, Math.max(0, Number(body.ncertMinMinutes))) } : {}),
      ...(typeof body.priorityChapterId === 'string' ? { priorityChapterId: body.priorityChapterId.trim().slice(0, 80) } : {}),
      ...(body.subjectGuideControls && typeof body.subjectGuideControls === 'object' ? {
        subjectGuideControls: {
          historyTimeline: body.subjectGuideControls.historyTimeline !== false,
          geoMapCards: body.subjectGuideControls.geoMapCards !== false,
          civicsArticles: body.subjectGuideControls.civicsArticles !== false,
          englishGrammarLab: body.subjectGuideControls.englishGrammarLab !== false
        }
      } : {}),
      ...(nextTimetable ? { timetableConfig: nextTimetable } : {})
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

    const dateKey = targetDateMode === 'tomorrow' ? tomorrowKey() : todayKey();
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

    return sendJson(res, 200, {
      ok: true,
      settings: nextSettings,
      targetDate: targetDateMode,
      ...(targetDateMode === 'tomorrow' ? { tomorrowPlan: planDoc } : { studyPlan: planDoc })
    });
  }

  if (action === 'assign_tomorrow') {
    const incomingIds = [...new Set((Array.isArray(body.chapterIds) ? body.chapterIds : (body.chapterId ? [body.chapterId] : []))
      .map((id) => String(id || '').trim())
      .filter(Boolean))];
    const mode = ['append', 'remove', 'replace'].includes(body.mode) ? body.mode : 'append';
    const dateKey = body.targetDate === 'today' ? todayKey() : tomorrowKey();
    const [existingPlan, settingsDoc] = await Promise.all([
      db.collection('studyPlans').findOne({ userId: student.userId, dateKey }),
      db.collection('studentProgress').findOne({ userId: student.userId, recordKey: 'settings' })
    ]);
    const stVal = (settingsDoc && settingsDoc.value) || {};
    const currentIds = Array.isArray(existingPlan?.targetChapterIds) ? existingPlan.targetChapterIds : [];
    let nextIds;
    if (mode === 'replace') {
      nextIds = incomingIds.slice(0, 25);
    } else if (mode === 'remove') {
      const remSet = new Set(incomingIds);
      nextIds = currentIds.filter((id) => !remSet.has(id));
    } else {
      nextIds = [...new Set([...currentIds, ...incomingIds])].slice(0, 25);
    }
    const focusNote = typeof body.focusNote === 'string' && body.focusNote.trim()
      ? body.focusNote.trim().slice(0, 300)
      : (existingPlan?.focusNote || (nextIds.length > 0 ? 'Kal in weak chapters ka Notes + Test dubara complete karein!' : ''));

    const planDoc = {
      planId: `plan_${student.userId}_${dateKey}`,
      userId: student.userId,
      dateKey,
      dailyQuestionTarget: Number(existingPlan?.dailyQuestionTarget || stVal.dailyQuestionGoal || 20),
      dailyMinutesTarget: Number(existingPlan?.dailyMinutesTarget || stVal.dailyMinutesGoal || 45),
      focusNote,
      targetChapterIds: nextIds,
      assignedBy: req.auth.user.username,
      updatedAt: now
    };
    await db.collection('studyPlans').updateOne(
      { userId: student.userId, dateKey },
      { $set: planDoc },
      { upsert: true }
    );
    return sendJson(res, 200, {
      ok: true,
      targetDate: body.targetDate === 'today' ? 'today' : 'tomorrow',
      ...(body.targetDate === 'today' ? { studyPlan: planDoc } : { tomorrowPlan: planDoc })
    });
  }

  if (action === 'parent_manage_today_chapter') {
    const mode = ['add', 'remove', 'restore', 'clear_excluded', 'set_track'].includes(body.mode) ? body.mode : 'remove';
    const chapterId = String(body.chapterId || '').trim();
    const trackKey = ['social', 'science', 'english', 'math'].includes(body.trackKey) ? body.trackKey : '';
    const dateKey = todayKey();
    const [existingPlan, settingsDoc] = await Promise.all([
      db.collection('studyPlans').findOne({ userId: student.userId, dateKey }),
      db.collection('studentProgress').findOne({ userId: student.userId, recordKey: 'settings' })
    ]);
    const prevSettings = (settingsDoc && settingsDoc.value) || {};
    const prevExcluded = prevSettings.parentExcludedToday && prevSettings.parentExcludedToday.dateKey === dateKey && Array.isArray(prevSettings.parentExcludedToday.chapterIds)
      ? prevSettings.parentExcludedToday.chapterIds
      : [];
    const prevOverrides = (prevSettings.parentTrackOverrides && prevSettings.parentTrackOverrides.dateKey === dateKey && prevSettings.parentTrackOverrides.tracks)
      ? { ...prevSettings.parentTrackOverrides.tracks }
      : {};
    const currentPlanIds = Array.isArray(existingPlan?.targetChapterIds) ? existingPlan.targetChapterIds : [];

    let nextExcluded = [...prevExcluded];
    let nextPlanIds = [...currentPlanIds];
    let nextPriority = prevSettings.priorityChapterId || '';
    let nextOverrides = { ...prevOverrides };

    if (mode === 'set_track' && trackKey && chapterId) {
      nextOverrides[trackKey] = chapterId;
      nextExcluded = nextExcluded.filter((id) => id !== chapterId);
      if (nextPriority === prevOverrides[trackKey] && prevOverrides[trackKey] !== chapterId) nextPriority = '';
    } else if (mode === 'remove' && chapterId) {
      nextExcluded = [...new Set([...nextExcluded, chapterId])];
      nextPlanIds = nextPlanIds.filter((id) => id !== chapterId);
      if (nextPriority === chapterId) nextPriority = '';
      Object.keys(nextOverrides).forEach((tk) => { if (nextOverrides[tk] === chapterId) delete nextOverrides[tk]; });
    } else if (mode === 'add' && chapterId) {
      nextExcluded = nextExcluded.filter((id) => id !== chapterId);
      nextPlanIds = [...new Set([...nextPlanIds, chapterId])].slice(0, 25);
    } else if (mode === 'restore' && chapterId) {
      nextExcluded = nextExcluded.filter((id) => id !== chapterId);
    } else if (mode === 'clear_excluded') {
      nextExcluded = [];
    }

    const nextSettings = {
      ...prevSettings,
      priorityChapterId: nextPriority,
      parentExcludedToday: { dateKey, chapterIds: nextExcluded },
      parentTrackOverrides: { dateKey, tracks: nextOverrides }
    };
    const planDoc = {
      planId: `plan_${student.userId}_${dateKey}`,
      userId: student.userId,
      dateKey,
      dailyQuestionTarget: Number(existingPlan?.dailyQuestionTarget || prevSettings.dailyQuestionGoal || 20),
      dailyMinutesTarget: Number(existingPlan?.dailyMinutesTarget || prevSettings.dailyMinutesGoal || 45),
      focusNote: existingPlan?.focusNote || '',
      targetChapterIds: nextPlanIds,
      assignedBy: req.auth.user.username,
      updatedAt: now
    };
    await Promise.all([
      db.collection('studentProgress').updateOne(
        { userId: student.userId, recordKey: 'settings' },
        { $set: { userId: student.userId, recordKey: 'settings', recordType: 'settings', value: nextSettings, updatedAt: now } },
        { upsert: true }
      ),
      db.collection('studyPlans').updateOne(
        { userId: student.userId, dateKey },
        { $set: planDoc },
        { upsert: true }
      )
    ]);
    return sendJson(res, 200, { ok: true, settings: nextSettings, studyPlan: planDoc });
  }

  if (action === 'unlock_gemini_lock') {
    const scope = String(body.scope || '').trim();
    if (!scope) return sendError(res, 400, 'Lock scope is required.', 'BAD_REQUEST');
    const lockRecKey = `gemini_lock:${scope}`;
    const existingDoc = await db.collection('studentProgress').findOne({ userId: student.userId, recordKey: lockRecKey });
    if (!existingDoc || !existingDoc.value) {
      return sendError(res, 404, 'Gemini lock record not found.', 'NOT_FOUND');
    }
    const nextVal = {
      ...existingDoc.value,
      locked: false,
      unlockedByParent: true,
      unlockedAt: Date.now()
    };
    await db.collection('studentProgress').updateOne(
      { userId: student.userId, recordKey: lockRecKey },
      { $set: { value: nextVal, updatedAt: now } }
    );
    return sendJson(res, 200, { ok: true, lock: nextVal });
  }

  if (action === 'toggle_chapter_lock') {
    const chapterId = String(body.chapterId || '').trim();
    const lockState = ['lock', 'unlock', 'auto'].includes(body.lockState)
      ? body.lockState
      : (body.locked === true ? 'lock' : (body.locked === false ? 'unlock' : 'auto'));
    if (!chapterId) return sendError(res, 400, 'chapterId is required.', 'BAD_REQUEST');

    const settingsDoc = await db.collection('studentProgress').findOne({ userId: student.userId, recordKey: 'settings' });
    const prevSettings = (settingsDoc && settingsDoc.value) || {};
    const lockedSet = new Set(Array.isArray(prevSettings.parentLockedChapters) ? prevSettings.parentLockedChapters : []);
    const unlockedSet = new Set(Array.isArray(prevSettings.parentUnlockedChapters) ? prevSettings.parentUnlockedChapters : []);

    if (lockState === 'lock') {
      lockedSet.add(chapterId);
      unlockedSet.delete(chapterId);
    } else if (lockState === 'unlock') {
      lockedSet.delete(chapterId);
      unlockedSet.add(chapterId);
    } else {
      lockedSet.delete(chapterId);
      unlockedSet.delete(chapterId);
    }

    const nextSettings = {
      ...prevSettings,
      parentLockedChapters: Array.from(lockedSet),
      parentUnlockedChapters: Array.from(unlockedSet)
    };

    const ops = [
      db.collection('studentProgress').updateOne(
        { userId: student.userId, recordKey: 'settings' },
        { $set: { userId: student.userId, recordKey: 'settings', recordType: 'settings', value: nextSettings, updatedAt: now } },
        { upsert: true }
      )
    ];

    // If explicitly unlocking a chapter, also clear any failed Gemini test/daily locks for that chapter
    const unlockedGeminiLocks = [];
    if (lockState === 'unlock') {
      const lockKeys = ['daily_chapter', 'chapter_test', 'chapter_practice'].map((p) => `gemini_lock:${p}:${chapterId}`);
      const lockDocs = await db.collection('studentProgress').find({
        userId: student.userId,
        recordKey: { $in: lockKeys }
      }).toArray();
      for (const doc of lockDocs) {
        if (doc?.value?.locked) {
          const nextVal = { ...doc.value, locked: false, unlockedByParent: true, unlockedAt: Date.now() };
          unlockedGeminiLocks.push(nextVal);
          ops.push(
            db.collection('studentProgress').updateOne(
              { userId: student.userId, recordKey: doc.recordKey },
              { $set: { value: nextVal, updatedAt: now } }
            )
          );
        }
      }
    }

    await Promise.all(ops);
    return sendJson(res, 200, {
      ok: true,
      chapterId,
      lockState,
      settings: nextSettings,
      unlockedGeminiLocks
    });
  }

  if (action === 'assign_custom_test') {
    const chapterIds = [...new Set((Array.isArray(body.chapterIds) ? body.chapterIds : [])
      .map((id) => String(id || '').trim())
      .filter(Boolean))].slice(0, 25);
    if (chapterIds.length === 0) {
      return sendError(res, 400, 'Select at least 1 chapter for the assigned test.', 'BAD_REQUEST');
    }

    const chapterDocs = await db.collection('chapters')
      .find({ id: { $in: chapterIds } }, { projection: { id: 1, name: 1, subjectId: 1 } })
      .toArray();
    const chDocMap = new Map(chapterDocs.map((c) => [c.id, c]));
    const chapterNames = chapterIds.map((cid) => chDocMap.get(cid)?.name || cid);

    const testId = `ptest_${Date.now().toString(36)}_${generateOpaqueToken(4)}`;
    const rawJsonInput = body.questions !== undefined
      ? body.questions
      : (typeof body.rawJson === 'string' && body.rawJson.trim() ? body.rawJson.trim() : null);

    let customQuestions = null;
    let savedToBankCount = 0;
    if (rawJsonInput !== null) {
      const primaryCh = chDocMap.get(chapterIds[0]) || { id: chapterIds[0], subjectId: 'maths' };
      let parsedOut;
      try {
        parsedOut = parseParentDocJsonQuestions(rawJsonInput, {
          chapterId: primaryCh.id,
          subjectId: primaryCh.subjectId,
          docBatchId: `pat_${testId}`,
          createdBy: req.auth.user.userId
        });
      } catch (parseErr) {
        return sendError(res, 400, parseErr.message || 'Invalid JSON format.', 'INVALID_JSON');
      }
      if (!parsedOut.validDocs || parsedOut.validDocs.length === 0) {
        return sendError(
          res,
          400,
          `Koi valid MCQ nahi mila (${(parsedOut.errors || []).join(' | ') || 'check format'}).`,
          'EMPTY_JSON_QUESTIONS'
        );
      }
      customQuestions = parsedOut.validDocs.slice(0, 400).map((doc, idx) => ({
        id: doc.id || `patq_${testId}_${idx}`,
        subjectId: doc.subjectId,
        chapterId: doc.chapterId,
        subject: doc.subjectId,
        chapter: doc.chapterId,
        topic: doc.topic || 'Core Concept',
        difficulty: doc.difficulty || 'Moderate',
        type: doc.type || 'conceptual',
        question: doc.question,
        options: doc.options,
        correctIndex: doc.correctIndex,
        explanation: doc.explanation || '',
        concept: doc.concept || '',
        source: 'Parent Assigned JSON'
      }));

      if (body.saveToChapterBank === true && chDocMap.has(primaryCh.id)) {
        const ops = parsedOut.validDocs.slice(0, 400).map((doc) => ({
          updateOne: {
            filter: { id: doc.id },
            update: { $set: doc },
            upsert: true
          }
        }));
        if (ops.length > 0) {
          await db.collection('questions').bulkWrite(ops, { ordered: false });
          savedToBankCount = ops.length;
          await syncChapterParentDocMeta(primaryCh.id, parsedOut.docBatchId);
        }
      }
    }

    const ALLOWED_COUNTS = [10, 25, 50, 100, 150, 200, 250, 300, 400];
    const requestedCount = ALLOWED_COUNTS.includes(Number(body.questionCount)) ? Number(body.questionCount) : 100;
    const difficultyMode = ['Mixed', 'Easy', 'Moderate', 'Hard'].includes(body.difficultyMode) ? body.difficultyMode : 'Mixed';
    const mistakesOnly = Boolean(body.mistakesOnly);
    const baseTitle = String(body.title || '').trim().slice(0, 110) || 'Parent Assigned Test';
    const dueDateKey = (typeof body.dueDateKey === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.dueDateKey))
      ? body.dueDateKey
      : todayKey();

    // Always split into 100-question batches when assigning to student
    const CHUNK_SIZE = 100;
    const createdTests = [];

    if (customQuestions && customQuestions.length > 0) {
      const totalParts = Math.ceil(customQuestions.length / CHUNK_SIZE);
      for (let p = 0; p < totalParts; p += 1) {
        const slice = customQuestions.slice(p * CHUNK_SIZE, (p + 1) * CHUNK_SIZE);
        const partId = totalParts === 1 ? testId : `${testId}_p${p + 1}`;
        const partTitle = totalParts === 1
          ? `${baseTitle} (${slice.length} Qs)`
          : `${baseTitle} — Part ${p + 1}/${totalParts} (${slice.length} Qs)`;
        const docVal = {
          testId: partId,
          title: partTitle,
          chapterIds,
          chapterNames,
          questionCount: slice.length,
          questionLimitSec: 70,
          durationSec: slice.length * 70,
          lockAnswerOnSelect: true,
          difficultyMode,
          mistakesOnly,
          includeHistory: Boolean(body.includeHistory ?? mistakesOnly),
          hasCustomQuestions: true,
          customQuestionsCount: slice.length,
          customQuestions: slice,
          partIndex: p + 1,
          totalParts,
          savedToBankCount: p === 0 ? savedToBankCount : 0,
          dueDateKey,
          status: 'pending',
          assignedBy: req.auth.user.username,
          createdAt: Date.now() + p,
          completedAt: null,
          lastAttemptId: null,
          lastScore: null,
          lastTotal: null,
          lastPercentage: null
        };
        await db.collection('studentProgress').updateOne(
          { userId: student.userId, recordKey: `assigned_test:${partId}` },
          {
            $set: {
              userId: student.userId,
              recordKey: `assigned_test:${partId}`,
              recordType: 'parent_assigned_test',
              value: docVal,
              updatedAt: now
            },
            $setOnInsert: { createdAt: now }
          },
          { upsert: true }
        );
        createdTests.push(docVal);
      }
    } else {
      const totalParts = Math.ceil(requestedCount / CHUNK_SIZE);
      for (let p = 0; p < totalParts; p += 1) {
        const partCount = Math.min(CHUNK_SIZE, requestedCount - (p * CHUNK_SIZE));
        const partId = totalParts === 1 ? testId : `${testId}_p${p + 1}`;
        const partTitle = totalParts === 1
          ? `${baseTitle} (${partCount} Qs)`
          : `${baseTitle} — Part ${p + 1}/${totalParts} (${partCount} Qs)`;
        const docVal = {
          testId: partId,
          title: partTitle,
          chapterIds,
          chapterNames,
          questionCount: partCount,
          questionLimitSec: 70,
          durationSec: partCount * 70,
          lockAnswerOnSelect: true,
          difficultyMode,
          mistakesOnly,
          includeHistory: Boolean(body.includeHistory ?? mistakesOnly),
          hasCustomQuestions: false,
          customQuestionsCount: 0,
          partIndex: p + 1,
          totalParts,
          savedToBankCount: 0,
          dueDateKey,
          status: 'pending',
          assignedBy: req.auth.user.username,
          createdAt: Date.now() + p,
          completedAt: null,
          lastAttemptId: null,
          lastScore: null,
          lastTotal: null,
          lastPercentage: null
        };
        await db.collection('studentProgress').updateOne(
          { userId: student.userId, recordKey: `assigned_test:${partId}` },
          {
            $set: {
              userId: student.userId,
              recordKey: `assigned_test:${partId}`,
              recordType: 'parent_assigned_test',
              value: docVal,
              updatedAt: now
            },
            $setOnInsert: { createdAt: now }
          },
          { upsert: true }
        );
        createdTests.push(docVal);
      }
    }

    return sendJson(res, 200, {
      ok: true,
      assignedTest: createdTests[0],
      assignedTests: createdTests,
      totalParts: createdTests.length,
      savedToBankCount
    });
  }

  if (action === 'delete_assigned_test') {
    const testId = String(body.testId || '').trim();
    if (!testId) return sendError(res, 400, 'testId is required.', 'BAD_REQUEST');
    await db.collection('studentProgress').deleteOne({
      userId: student.userId,
      recordKey: `assigned_test:${testId}`
    });
    return sendJson(res, 200, { ok: true, testId });
  }

  if (action === 'delete_exam_attempt') {
    const attemptId = String(body.attemptId || '').trim();
    if (!attemptId) return sendError(res, 400, 'attemptId is required.', 'BAD_REQUEST');
    const [delRes1, delRes2, settingsDoc] = await Promise.all([
      db.collection('examAttempts').deleteOne({ userId: student.userId, attemptId }),
      db.collection('examAttempts').deleteOne({ userId: student.userId, id: attemptId }),
      db.collection('studentProgress').findOne({ userId: student.userId, recordKey: 'settings' })
    ]);
    const prevSettings = (settingsDoc && settingsDoc.value) || {};
    const prevDeleted = Array.isArray(prevSettings.deletedExamAttemptIds) ? prevSettings.deletedExamAttemptIds : [];
    const nextDeleted = [...new Set([...prevDeleted, attemptId])].slice(-200);
    const nextSettings = { ...prevSettings, deletedExamAttemptIds: nextDeleted };
    await db.collection('studentProgress').updateOne(
      { userId: student.userId, recordKey: 'settings' },
      { $set: { userId: student.userId, recordKey: 'settings', recordType: 'settings', value: nextSettings, updatedAt: now } },
      { upsert: true }
    );
    return sendJson(res, 200, {
      ok: true,
      deletedAttemptId: attemptId,
      deletedCount: Number(delRes1?.deletedCount || 0) + Number(delRes2?.deletedCount || 0),
      settings: nextSettings
    });
  }

  if (action === 'resolve_doubt') {
    const doubtId = String(body.doubtId || '').trim();
    if (!doubtId) return sendError(res, 400, 'doubtId is required.', 'BAD_REQUEST');
    const resolved = body.resolved !== false;
    const resolvedAt = resolved ? Date.now() : null;
    await db.collection('studentProgress').updateOne(
      { userId: student.userId, recordKey: `doubt:${doubtId}` },
      { $set: { 'value.resolvedAt': resolvedAt, updatedAt: now } }
    );
    return sendJson(res, 200, { ok: true, doubtId, resolvedAt });
  }

  if (action === 'pin_priority_chapter') {
    const priorityChapterId = String(body.chapterId || '').trim().slice(0, 80);
    const settingsDoc = await db.collection('studentProgress').findOne({ userId: student.userId, recordKey: 'settings' });
    const prevSettings = (settingsDoc && settingsDoc.value) || {};
    const nextSettings = { ...prevSettings, priorityChapterId };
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
    return sendJson(res, 200, { ok: true, settings: nextSettings, priorityChapterId });
  }

  if (action === 'send_custom_push') {
    const title = String(body.title || '').trim().slice(0, 100) || 'Parent Reminder — ALI RAJA';
    const msgBody = String(body.body || '').trim().slice(0, 300);
    if (!msgBody) return sendError(res, 400, 'Alert message text is required.', 'BAD_REQUEST');

    const createdAt = Date.now();
    const alertId = `pa_${createdAt}_${Math.random().toString(36).slice(2, 7)}`;
    const alertValue = {
      alertId,
      title,
      body: msgBody,
      createdAt,
      from: (req.auth && req.auth.user && req.auth.user.username) || 'parent',
      acknowledgedAt: null
    };

    await db.collection('studentProgress').updateOne(
      { userId: student.userId, recordKey: 'parent_alert:latest' },
      {
        $set: {
          userId: student.userId,
          recordKey: 'parent_alert:latest',
          recordType: 'parent_alert_latest',
          value: alertValue,
          updatedAt: new Date()
        }
      },
      { upsert: true }
    );

    const fullStudent = await db.collection('users').findOne(
      { userId: student.userId },
      { projection: { userId: 1, pushSubscriptions: 1 } }
    );
    const subs = Array.isArray(fullStudent?.pushSubscriptions) ? fullStudent.pushSubscriptions : [];
    if (subs.length === 0) {
      return sendJson(res, 200, {
        ok: true,
        savedForApp: true,
        sent: 0,
        failed: 0,
        noPushDevice: true,
        alert: alertValue
      });
    }

    const vapid = await getOrCreateVapidKeys(db);
    const results = await Promise.all(
      subs.map(async (sub) => {
        try {
          const resPush = await sendWebPushNotification(sub, {
            title,
            body: msgBody,
            tag: `aliraja-parent-msg-${alertId}`,
            renotify: true,
            isParentAlert: true,
            alertId,
            createdAt,
            url: `./?parentAlert=${encodeURIComponent(alertId)}`
          }, vapid);
          return { endpoint: sub.endpoint, ...resPush };
        } catch (err) {
          return { endpoint: sub.endpoint, ok: false, expired: false, error: err.message };
        }
      })
    );
    const expired = results.filter((r) => r.expired && r.endpoint).map((r) => r.endpoint);
    if (expired.length > 0) {
      await db.collection('users').updateOne(
        { userId: student.userId },
        { $pull: { pushSubscriptions: { endpoint: { $in: expired } } } }
      );
    }
    return sendJson(res, 200, {
      ok: true,
      savedForApp: true,
      sent: results.filter((r) => r.ok).length,
      failed: results.filter((r) => !r.ok).length,
      noPushDevice: false,
      alert: alertValue
    });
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
    if (typeof body.parentNote === 'string') {
      updates.parentNote = body.parentNote.trim().slice(0, 400);
    }
    await db.collection('chapters').updateOne({ id: chapterId }, { $set: updates });
    return sendJson(res, 200, { ok: true });
  }

  if (action === 'import_youtube_playlist') {
    const chapterId = String(body.chapterId || '').trim();
    const playlistUrl = String(body.playlistUrl || '').trim();
    if (!chapterId || !playlistUrl) {
      return sendError(res, 400, 'chapterId and playlistUrl are required.', 'BAD_REQUEST');
    }
    const chapter = await db.collection('chapters').findOne({ id: chapterId }, { projection: { id: 1 } });
    if (!chapter) return sendError(res, 404, 'Chapter not found.', 'NOT_FOUND');

    const extracted = await fetchYouTubePlaylistVideos(playlistUrl, 30);
    if (!extracted || extracted.length === 0) {
      return sendError(res, 400, 'Is playlist link se koi public YouTube videos nahi mile. Check karein ki playlist Public/Unlisted ho.', 'PLAYLIST_EMPTY');
    }
    const check = validateChapterVideosInput(extracted);
    if (!check.valid || check.videos.length === 0) {
      return sendError(res, 400, (check.errors && check.errors.join(' ')) || 'Invalid playlist videos.', 'INVALID_CHAPTER_VIDEOS');
    }
    await db.collection('chapters').updateOne(
      { id: chapterId },
      { $set: { youtubeVideos: check.videos, updatedAt: now } }
    );
    return sendJson(res, 200, { ok: true, chapterId, youtubeVideos: check.videos, count: check.videos.length });
  }

  if (action === 'set_chapter_videos') {
    const chapterId = String(body.chapterId || '').trim();
    if (!chapterId) return sendError(res, 400, 'chapterId is required.', 'BAD_REQUEST');
    const chapter = await db.collection('chapters').findOne({ id: chapterId }, { projection: { id: 1 } });
    if (!chapter) return sendError(res, 404, 'Chapter not found.', 'NOT_FOUND');

    const check = validateChapterVideosInput(body.videos || []);
    if (!check.valid) {
      return sendError(res, 400, check.errors.join(' '), 'INVALID_CHAPTER_VIDEOS');
    }

    await db.collection('chapters').updateOne(
      { id: chapterId },
      { $set: { youtubeVideos: check.videos, updatedAt: now } }
    );
    return sendJson(res, 200, { ok: true, chapterId, youtubeVideos: check.videos });
  }

  if (action === 'autofill_chapter_videos') {
    const chapterId = String(body.chapterId || '').trim();
    if (!chapterId) return sendError(res, 400, 'chapterId is required.', 'BAD_REQUEST');
    const chapter = await db.collection('chapters').findOne({ id: chapterId });
    if (!chapter) return sendError(res, 404, 'Chapter not found.', 'NOT_FOUND');
    const subject = await db.collection('subjects').findOne({ id: chapter.subjectId });

    const candidates = await findBestChapterVideos(chapter.title, subject?.name || '', 4);
    const check = validateChapterVideosInput(candidates);
    if (!check.valid || check.videos.length === 0) {
      return sendError(res, 404, 'Could not find embeddable YouTube One-Shot videos for this chapter right now.', 'YOUTUBE_NOT_FOUND');
    }
    if (body.save) {
      await db.collection('chapters').updateOne(
        { id: chapterId },
        { $set: { youtubeVideos: check.videos, updatedAt: now } }
      );
    }
    return sendJson(res, 200, { ok: true, chapterId, videos: check.videos, details: candidates });
  }

  if (action === 'autofill_batch_videos') {
    const chapterIds = [...new Set((Array.isArray(body.chapterIds) ? body.chapterIds : [])
      .map((id) => String(id || '').trim())
      .filter(Boolean))].slice(0, 4);
    if (chapterIds.length === 0) {
      return sendError(res, 400, 'Provide at least 1 chapterId.', 'BAD_REQUEST');
    }

    const [chapters, subjects] = await Promise.all([
      db.collection('chapters').find({ id: { $in: chapterIds } }).toArray(),
      db.collection('subjects').find({}).toArray()
    ]);
    const subMap = new Map(subjects.map((s) => [s.id, s.name]));

    const results = await Promise.all(chapters.map(async (ch) => {
      try {
        const candidates = await findBestChapterVideos(ch.title, subMap.get(ch.subjectId) || '', 4);
        const check = validateChapterVideosInput(candidates);
        if (!check.valid || check.videos.length === 0) {
          return { chapterId: ch.id, ok: false, count: 0 };
        }
        await db.collection('chapters').updateOne(
          { id: ch.id },
          { $set: { youtubeVideos: check.videos, updatedAt: now } }
        );
        return { chapterId: ch.id, ok: true, count: check.videos.length };
      } catch (_err) {
        return { chapterId: ch.id, ok: false, count: 0 };
      }
    }));

    return sendJson(res, 200, {
      ok: true,
      updatedCount: results.filter((r) => r.ok).length,
      results
    });
  }

  async function upsertPdfChunkAcrossPool(collectionName, filter, setFields, preferredSlot) {
    const dataBinary = Buffer.from(setFields.dataBase64, 'base64');
    const { dataBase64: _dropB64, ...restSet } = setFields;
    const updateDoc = {
      $set: { ...restSet, dataBinary, updatedAt: now },
      $unset: { dataBase64: '' },
      $setOnInsert: { createdAt: now }
    };

    if (preferredSlot) {
      const targetDb = await getPdfDbBySlot(db, preferredSlot);
      await targetDb.collection(collectionName).updateOne(filter, updateDoc, { upsert: true });
      return { targetDb, storageDb: preferredSlot };
    }

    const candidates = await getAllPdfDbs(db);
    let lastQuotaErr = null;
    for (const candidate of candidates) {
      try {
        await candidate.db.collection(collectionName).updateOne(filter, updateDoc, { upsert: true });
        return { targetDb: candidate.db, storageDb: candidate.slot };
      } catch (err) {
        if (isMongoQuotaError(err)) {
          lastQuotaErr = err;
          continue;
        }
        throw err;
      }
    }
    const quotaErr = new Error('Database storage quota full! Vercel Environment Variables me naya free MongoDB URI (MONGODB_PDF_URI ya MONGODB_PDF_URI_2) add karein.');
    quotaErr.statusCode = 507;
    quotaErr.code = 'STORAGE_QUOTA_FULL';
    if (lastQuotaErr) quotaErr.cause = lastQuotaErr;
    throw quotaErr;
  }

  async function deletePdfChunksAcrossPool(collectionName, filter) {
    const allDbs = await getAllPdfDbs(db);
    await Promise.all(
      allDbs.map((entry) => entry.db.collection(collectionName).deleteMany(filter).catch(() => {}))
    );
  }

  if (action === 'upload_chapter_pdf_chunk') {
    const chapterId = String(body.chapterId || '').trim();
    const uploadId = String(body.uploadId || '').trim();
    const fileName = String(body.fileName || '').trim().slice(0, 180);
    const fileSize = Number(body.fileSize || 0);
    const chunkIndex = Number(body.chunkIndex);
    const totalChunks = Number(body.totalChunks);
    const dataBase64 = typeof body.dataBase64 === 'string' ? body.dataBase64.trim() : '';
    const preferredSlot = typeof body.storageDb === 'string' && body.storageDb.trim() ? body.storageDb.trim() : null;

    if (!chapterId || !uploadId || !fileName || !dataBase64) {
      return sendError(res, 400, 'Missing required PDF upload fields.', 'BAD_REQUEST');
    }
    if (!/\.pdf$/i.test(fileName) && body.mimeType !== 'application/pdf') {
      return sendError(res, 400, 'Only PDF (.pdf) files are allowed.', 'INVALID_FILE_TYPE');
    }
    if (!Number.isFinite(fileSize) || fileSize <= 0 || fileSize > 25 * 1024 * 1024) {
      return sendError(res, 400, 'PDF size must be between 1 byte and 25 MB.', 'INVALID_FILE_SIZE');
    }
    if (!Number.isInteger(totalChunks) || totalChunks < 1 || totalChunks > 50) {
      return sendError(res, 400, 'Invalid PDF chunk count.', 'INVALID_CHUNKS');
    }
    if (!Number.isInteger(chunkIndex) || chunkIndex < 0 || chunkIndex >= totalChunks) {
      return sendError(res, 400, 'Invalid PDF chunk index.', 'INVALID_CHUNK_INDEX');
    }
    if (dataBase64.length > 2.6 * 1024 * 1024) {
      return sendError(res, 400, 'PDF chunk exceeds size limit.', 'CHUNK_TOO_LARGE');
    }

    const chapter = await db.collection('chapters').findOne({ id: chapterId }, { projection: { id: 1 } });
    if (!chapter) return sendError(res, 404, 'Chapter not found.', 'NOT_FOUND');

    if (preferredSlot === 'r2' || (!preferredSlot && isR2Configured())) {
      await putR2Object(
        r2ChapterChunkKey(chapterId, uploadId, chunkIndex),
        Buffer.from(dataBase64, 'base64'),
        'application/octet-stream'
      );
      if (chunkIndex + 1 >= totalChunks) {
        const ncertPdf = {
          uploadId,
          fileName,
          fileSize,
          mimeType: 'application/pdf',
          totalChunks,
          storageDb: 'r2',
          uploadedAt: now.getTime(),
          uploadedBy: req.auth.user.username
        };
        const chUpd = await db.collection('chapters').updateOne(
          { id: chapterId },
          { $set: { ncertPdf, updatedAt: now } }
        );
        if (!chUpd || chUpd.matchedCount === 0) {
          return sendError(res, 500, 'Could not update chapter PDF metadata in database.', 'CHAPTER_UPDATE_FAILED');
        }
        await deletePdfChunksAcrossPool('chapterPdfChunks', { chapterId }).catch(() => {});
        return sendJson(res, 200, { ok: true, completed: true, chapterId, storageDb: 'r2', ncertPdf });
      }
      return sendJson(res, 200, { ok: true, completed: false, chunkIndex, uploadedCount: chunkIndex + 1, totalChunks, storageDb: 'r2' });
    }

    const { targetDb, storageDb } = await upsertPdfChunkAcrossPool(
      'chapterPdfChunks',
      { chapterId, uploadId, chunkIndex },
      { chapterId, uploadId, chunkIndex, totalChunks, dataBase64 },
      preferredSlot
    );

    const uploadedCount = await targetDb.collection('chapterPdfChunks').countDocuments({ chapterId, uploadId });
    if (uploadedCount >= totalChunks) {
      const ncertPdf = {
        uploadId,
        fileName,
        fileSize,
        mimeType: 'application/pdf',
        totalChunks,
        storageDb,
        uploadedAt: now.getTime(),
        uploadedBy: req.auth.user.username
      };
      const chUpd = await db.collection('chapters').updateOne(
        { id: chapterId },
        { $set: { ncertPdf, updatedAt: now } }
      );
      if (!chUpd || chUpd.matchedCount === 0) {
        return sendError(res, 500, 'Could not update chapter PDF metadata in database.', 'CHAPTER_UPDATE_FAILED');
      }
      await deletePdfChunksAcrossPool('chapterPdfChunks', { chapterId, uploadId: { $ne: uploadId } });
      return sendJson(res, 200, { ok: true, completed: true, chapterId, storageDb, ncertPdf });
    }

    return sendJson(res, 200, { ok: true, completed: false, chunkIndex, uploadedCount, totalChunks, storageDb });
  }

  if (action === 'migrate_pdfs_to_pool') {
    const useR2 = isR2Configured();
    const slots = getConfiguredPdfSlots();
    if (!useR2 && slots.length === 0) {
      return sendError(res, 400, 'Extra PDF storage (R2 ya MONGODB_PDF_URI / ALIRAJA_MONGODB_URI) configured nahi hai.', 'NO_EXTRA_PDF_DB');
    }
    const targetSlot = useR2 ? 'r2' : slots[0].slot;
    const targetDb = useR2 ? null : await getPdfDbBySlot(db, targetSlot);
    const chunkLimit = Math.min(3, Math.max(1, Number(body.chunkLimit) || 1));

    let migratedChunks = 0;
    let stoppedOnTargetQuota = false;
    let droppedPrimaryCollection = false;
    const touchedChapterIds = new Set();

    const rawChunks = await db.collection('chapterPdfChunks').find({}).limit(chunkLimit).toArray();
    if (rawChunks.length > 0) {
      try {
        if (useR2) {
          await Promise.all(rawChunks.map((c) => {
            if (c.chapterId) touchedChapterIds.add(c.chapterId);
            return putR2Object(
              r2ChapterChunkKey(c.chapterId, c.uploadId, c.chunkIndex),
              extractPdfChunkBuffer(c),
              'application/octet-stream'
            );
          }));
        } else {
          const ops = rawChunks.map((c) => {
            if (c.chapterId) touchedChapterIds.add(c.chapterId);
            return {
              updateOne: {
                filter: { chapterId: c.chapterId, uploadId: c.uploadId, chunkIndex: c.chunkIndex },
                update: {
                  $set: {
                    chapterId: c.chapterId,
                    uploadId: c.uploadId,
                    chunkIndex: c.chunkIndex,
                    totalChunks: c.totalChunks || 1,
                    dataBinary: extractPdfChunkBuffer(c),
                    updatedAt: now
                  },
                  $unset: { dataBase64: '' },
                  $setOnInsert: { createdAt: c.createdAt || now }
                },
                upsert: true
              }
            };
          });
          await targetDb.collection('chapterPdfChunks').bulkWrite(ops, { ordered: false });
        }
        migratedChunks += rawChunks.length;
        const movedIds = rawChunks.map((c) => c._id);
        await db.collection('chapterPdfChunks').deleteMany({ _id: { $in: movedIds } });
        for (const chId of touchedChapterIds) {
          await db.collection('chapters').updateOne(
            { id: chId },
            { $set: { 'ncertPdf.storageDb': targetSlot, updatedAt: now } }
          ).catch(() => {});
        }
      } catch (writeErr) {
        if (isMongoQuotaError(writeErr)) {
          stoppedOnTargetQuota = true;
        } else {
          throw writeErr;
        }
      }
    }

    const remainingPrimaryChunks = await db.collection('chapterPdfChunks').estimatedDocumentCount().catch(() => 0);
    if (remainingPrimaryChunks === 0) {
      await db.collection('chapterPdfChunks').drop().then(() => { droppedPrimaryCollection = true; }).catch(() => {});
      await db.collection('chapters').updateMany(
        {
          'ncertPdf.uploadId': { $exists: true, $ne: null },
          $or: [
            { 'ncertPdf.storageDb': { $exists: false } },
            { 'ncertPdf.storageDb': null },
            { 'ncertPdf.storageDb': 'primary' }
          ]
        },
        { $set: { 'ncertPdf.storageDb': targetSlot, updatedAt: now } }
      ).catch(() => {});
    }

    let remainingPyqChunks = await db.collection('pyqPdfChunks').estimatedDocumentCount().catch(() => 0);
    if (!stoppedOnTargetQuota && remainingPrimaryChunks === 0 && remainingPyqChunks > 0) {
      const pyqChunks = await db.collection('pyqPdfChunks').find({}).limit(chunkLimit).toArray();
      if (pyqChunks.length > 0) {
        const touchedYears = new Set();
        try {
          if (useR2) {
            await Promise.all(pyqChunks.map((c) => {
              if (c.year) touchedYears.add(c.year);
              return putR2Object(
                r2PyqChunkKey(c.year, c.uploadId, c.chunkIndex),
                extractPdfChunkBuffer(c),
                'application/octet-stream'
              );
            }));
          } else {
            const pyqOps = pyqChunks.map((c) => {
              if (c.year) touchedYears.add(c.year);
              return {
                updateOne: {
                  filter: { year: c.year, uploadId: c.uploadId, chunkIndex: c.chunkIndex },
                  update: {
                    $set: {
                      year: c.year,
                      uploadId: c.uploadId,
                      chunkIndex: c.chunkIndex,
                      totalChunks: c.totalChunks || 1,
                      dataBinary: extractPdfChunkBuffer(c),
                      updatedAt: now
                    },
                    $unset: { dataBase64: '' },
                    $setOnInsert: { createdAt: c.createdAt || now }
                  },
                  upsert: true
                }
              };
            });
            await targetDb.collection('pyqPdfChunks').bulkWrite(pyqOps, { ordered: false });
          }
          migratedChunks += pyqChunks.length;
          await db.collection('pyqPdfChunks').deleteMany({ _id: { $in: pyqChunks.map((c) => c._id) } });
          for (const yr of touchedYears) {
            await db.collection('studentProgress').updateOne(
              { userId: student.userId, recordKey: `pyq_paper:${yr}` },
              { $set: { 'value.storageDb': targetSlot, updatedAt: now } }
            ).catch(() => {});
          }
        } catch (writeErr) {
          if (isMongoQuotaError(writeErr)) stoppedOnTargetQuota = true;
          else throw writeErr;
        }
        remainingPyqChunks = await db.collection('pyqPdfChunks').estimatedDocumentCount().catch(() => 0);
      }
    }
    if (remainingPyqChunks === 0) {
      await db.collection('pyqPdfChunks').drop().catch(() => {});
    }

    return sendJson(res, 200, {
      ok: true,
      targetSlot,
      migratedChunks,
      remainingPrimaryChunks,
      remainingPyqChunks,
      droppedPrimaryCollection,
      stoppedOnTargetQuota
    });
  }

  if (action === 'delete_chapter_pdf') {
    const chapterId = String(body.chapterId || '').trim();
    if (!chapterId) return sendError(res, 400, 'chapterId is required.', 'BAD_REQUEST');
    const existingCh = await db.collection('chapters').findOne({ id: chapterId }, { projection: { ncertPdf: 1 } });
    if (existingCh?.ncertPdf?.storageDb === 'r2' && existingCh.ncertPdf.uploadId && isR2Configured()) {
      const nChunks = Math.max(1, Number(existingCh.ncertPdf.totalChunks) || 1);
      await Promise.all(
        Array.from({ length: nChunks }, (_, idx) => deleteR2Object(r2ChapterChunkKey(chapterId, existingCh.ncertPdf.uploadId, idx)).catch(() => {}))
      );
    }
    await Promise.all([
      db.collection('chapters').updateOne({ id: chapterId }, { $set: { ncertPdf: null, updatedAt: now } }),
      deletePdfChunksAcrossPool('chapterPdfChunks', { chapterId })
    ]);
    return sendJson(res, 200, { ok: true, chapterId });
  }

  if (action === 'add_gemini_keys') {
    const parsedKeys = parseApiKeysInput(body.keysText || body.keys || body.apiKey || '');
    if (parsedKeys.length === 0) {
      return sendError(res, 400, 'Enter at least one valid Gemini API key.', 'INVALID_API_KEY');
    }
    const baseLabel = String(body.label || '').trim().slice(0, 60);
    const parentDoc = await db.collection('users').findOne(
      { userId: req.auth.user.userId },
      { projection: { geminiApiKeys: 1 } }
    );
    const existing = Array.isArray(parentDoc?.geminiApiKeys) ? [...parentDoc.geminiApiKeys] : [];
    const existingSet = new Set(existing.map((k) => k.apiKey));

    let addedCount = 0;
    for (const rawKey of parsedKeys) {
      if (existingSet.has(rawKey)) continue;
      if (existing.length >= 25) break;
      existingSet.add(rawKey);
      const nextNum = existing.length + 1;
      existing.push({
        id: `gkey_${generateOpaqueToken(6)}`,
        label: baseLabel ? (parsedKeys.length > 1 ? `${baseLabel} #${addedCount + 1}` : baseLabel) : `Gemini Key ${nextNum}`,
        apiKey: rawKey,
        addedAt: now,
        rateLimitedUntil: null,
        lastError: null,
        lastErrorAt: null,
        lastUsedAt: null
      });
      addedCount++;
    }

    await db.collection('users').updateOne(
      { userId: req.auth.user.userId },
      { $set: { geminiApiKeys: existing, updatedAt: now } }
    );
    return sendJson(res, 200, {
      ok: true,
      addedCount,
      geminiKeys: buildPublicGeminiKeySummary(existing)
    });
  }

  if (action === 'remove_gemini_key') {
    const keyId = String(body.keyId || '').trim();
    if (!keyId) return sendError(res, 400, 'keyId is required.', 'BAD_REQUEST');
    await db.collection('users').updateOne(
      { userId: req.auth.user.userId },
      { $pull: { geminiApiKeys: { id: keyId } }, $set: { updatedAt: now } }
    );
    const updated = await db.collection('users').findOne(
      { userId: req.auth.user.userId },
      { projection: { geminiApiKeys: 1 } }
    );
    return sendJson(res, 200, {
      ok: true,
      geminiKeys: buildPublicGeminiKeySummary(updated?.geminiApiKeys || [])
    });
  }

  if (action === 'reset_gemini_cooldowns') {
    const parentDoc = await db.collection('users').findOne(
      { userId: req.auth.user.userId },
      { projection: { geminiApiKeys: 1 } }
    );
    const nextKeys = (Array.isArray(parentDoc?.geminiApiKeys) ? parentDoc.geminiApiKeys : []).map((k) => ({
      ...k,
      rateLimitedUntil: null,
      lastError: null,
      lastErrorAt: null
    }));
    await db.collection('users').updateOne(
      { userId: req.auth.user.userId },
      { $set: { geminiApiKeys: nextKeys, updatedAt: now } }
    );
    return sendJson(res, 200, {
      ok: true,
      geminiKeys: buildPublicGeminiKeySummary(nextKeys)
    });
  }

  if (action === 'test_gemini_keys') {
    const geminiKeys = await testParentGeminiKeys(db);
    const results = geminiKeys.map((k) => {
      const error = k.transientError
        ? k.transientError
        : (k.status === 'active'
          ? null
          : (k.lastError || (k.status === 'rate_limited' ? 'Cooldown / Rate limited' : 'Error')));
      return {
        ...k,
        ok: k.status === 'active' && !k.transientError,
        error
      };
    });
    const healthyCount = results.filter((r) => r.ok).length;
    return sendJson(res, 200, {
      ok: true,
      geminiKeys,
      results,
      healthyCount,
      totalTested: results.length
    });
  }

  if (action === 'upload_pyq_pdf_chunk') {
    const year = Number(body.year);
    const uploadId = String(body.uploadId || '').trim();
    const fileName = String(body.fileName || '').trim().slice(0, 180);
    const fileSize = Number(body.fileSize || 0);
    const chunkIndex = Number(body.chunkIndex);
    const totalChunks = Number(body.totalChunks);
    const dataBase64 = typeof body.dataBase64 === 'string' ? body.dataBase64.trim() : '';

    if (!Number.isInteger(year) || year < 2016 || year > 2026) {
      return sendError(res, 400, 'PYQ year must be between 2016 and 2026.', 'INVALID_PYQ_YEAR');
    }
    if (!uploadId || !fileName || !dataBase64) {
      return sendError(res, 400, 'Missing required PYQ PDF upload fields.', 'BAD_REQUEST');
    }
    if (!/\.pdf$/i.test(fileName) && body.mimeType !== 'application/pdf') {
      return sendError(res, 400, 'Only PDF (.pdf) files are allowed.', 'INVALID_FILE_TYPE');
    }
    if (!Number.isFinite(fileSize) || fileSize <= 0 || fileSize > 25 * 1024 * 1024) {
      return sendError(res, 400, 'PDF size must be between 1 byte and 25 MB.', 'INVALID_FILE_SIZE');
    }
    if (!Number.isInteger(totalChunks) || totalChunks < 1 || totalChunks > 50) {
      return sendError(res, 400, 'Invalid PDF chunk count.', 'INVALID_CHUNKS');
    }
    if (!Number.isInteger(chunkIndex) || chunkIndex < 0 || chunkIndex >= totalChunks) {
      return sendError(res, 400, 'Invalid PDF chunk index.', 'INVALID_CHUNK_INDEX');
    }
    if (dataBase64.length > 2.6 * 1024 * 1024) {
      return sendError(res, 400, 'PDF chunk exceeds size limit.', 'CHUNK_TOO_LARGE');
    }

    const preferredSlot = typeof body.storageDb === 'string' && body.storageDb.trim() ? body.storageDb.trim() : null;
    const { targetDb, storageDb } = await upsertPdfChunkAcrossPool(
      'pyqPdfChunks',
      { year, uploadId, chunkIndex },
      { year, uploadId, chunkIndex, totalChunks, dataBase64 },
      preferredSlot
    );

    const uploadedCount = await targetDb.collection('pyqPdfChunks').countDocuments({ year, uploadId });
    if (uploadedCount >= totalChunks) {
      let safePreview = null;
      if (body.coverPreviewDataUrl) {
        const previewCheck = validateCoverImageDataUrl(body.coverPreviewDataUrl);
        if (previewCheck.valid && previewCheck.value) {
          safePreview = previewCheck.value;
        }
      }
      const existingPaperDoc = await db.collection('studentProgress').findOne({
        userId: student.userId,
        recordKey: `pyq_paper:${year}`
      });
      const prevPaper = (existingPaperDoc && existingPaperDoc.value) || {};
      const pyqPaper = {
        ...prevPaper,
        year,
        title: `JMI Class 9 Entrance ${year}`,
        uploadId,
        fileName,
        fileSize,
        mimeType: 'application/pdf',
        totalChunks,
        storageDb,
        coverPreviewDataUrl: safePreview,
        uploadedAt: now.getTime(),
        uploadedBy: req.auth.user.username
      };
      await db.collection('studentProgress').updateOne(
        { userId: student.userId, recordKey: `pyq_paper:${year}` },
        {
          $set: {
            userId: student.userId,
            recordKey: `pyq_paper:${year}`,
            recordType: 'pyq_paper',
            pyqYear: year,
            value: pyqPaper,
            updatedAt: now
          },
          $setOnInsert: { createdAt: now }
        },
        { upsert: true }
      );
      await deletePdfChunksAcrossPool('pyqPdfChunks', { year, uploadId: { $ne: uploadId } });
      return sendJson(res, 200, { ok: true, completed: true, year, storageDb, pyqPaper });
    }

    return sendJson(res, 200, { ok: true, completed: false, chunkIndex, uploadedCount, totalChunks, storageDb });
  }

  if (action === 'import_pyq_json') {
    const year = Number(body.year);
    const rawJson = body.rawJson;
    const replaceExisting = body.replaceExisting !== false;
    if (!Number.isInteger(year) || year < 2016 || year > 2026) {
      return sendError(res, 400, 'Select a valid PYQ year between 2016 and 2026.', 'INVALID_PYQ_YEAR');
    }
    if (!rawJson) {
      return sendError(res, 400, 'PYQ JSON content is required.', 'BAD_REQUEST');
    }

    const [subjects, chapters] = await Promise.all([
      db.collection('subjects').find({}).toArray(),
      db.collection('chapters').find({}).toArray()
    ]);

    let parsedOut;
    try {
      parsedOut = parseParentPyqJson(rawJson, {
        year,
        subjects,
        chapters,
        createdBy: req.auth.user.username
      });
    } catch (parseErr) {
      return sendError(res, 400, `Invalid PYQ JSON: ${parseErr.message}`, 'INVALID_JSON');
    }

    const pyqChapterId = `pyq-${year}`;
    if (replaceExisting) {
      await db.collection('questions').deleteMany({ chapterId: pyqChapterId });
    }
    if (parsedOut.validDocs.length > 0) {
      await db.collection('questions').insertMany(parsedOut.validDocs);
    }

    const allYearQs = await db.collection('questions').find({ chapterId: pyqChapterId }).toArray();
    const aggSubMap = new Map();
    const aggChMap = new Map();
    for (const q of allYearQs) {
      const sId = q.syllabusSubjectId || 'general';
      const sName = q.syllabusSubjectName || sId;
      if (!aggSubMap.has(sId)) aggSubMap.set(sId, { subjectId: sId, subjectName: sName, track: q.syllabusTrack || 'general', count: 0 });
      aggSubMap.get(sId).count += 1;

      const cKey = q.syllabusChapterId || `${sId}::${q.syllabusChapterTitle || q.topic || 'General'}`;
      if (!aggChMap.has(cKey)) {
        aggChMap.set(cKey, {
          chapterId: q.syllabusChapterId || null,
          chapterTitle: q.syllabusChapterTitle || q.topic || 'General',
          subjectId: sId,
          subjectName: sName,
          track: q.syllabusTrack || 'general',
          count: 0
        });
      }
      aggChMap.get(cKey).count += 1;
    }

    const existingPaperDoc = await db.collection('studentProgress').findOne({
      userId: student.userId,
      recordKey: `pyq_paper:${year}`
    });
    const prevPaper = (existingPaperDoc && existingPaperDoc.value) || {};
    const pyqPaper = {
      ...prevPaper,
      year,
      title: `JMI Class 9 Entrance ${year}`,
      hasJsonQuestions: true,
      questionCount: allYearQs.length,
      subjectCounts: [...aggSubMap.values()].sort((a, b) => b.count - a.count),
      chapterWeightage: [...aggChMap.values()].sort((a, b) => b.count - a.count),
      bookletMeta: parsedOut.bookletMeta,
      jsonImportedAt: now.getTime(),
      uploadedAt: prevPaper.uploadedAt || now.getTime(),
      uploadedBy: req.auth.user.username
    };

    await db.collection('studentProgress').updateOne(
      { userId: student.userId, recordKey: `pyq_paper:${year}` },
      {
        $set: {
          userId: student.userId,
          recordKey: `pyq_paper:${year}`,
          recordType: 'pyq_paper',
          pyqYear: year,
          value: pyqPaper,
          updatedAt: now
        },
        $setOnInsert: { createdAt: now }
      },
      { upsert: true }
    );

    return sendJson(res, 200, {
      ok: true,
      year,
      savedCount: parsedOut.validDocs.length,
      skippedCount: parsedOut.skippedCount,
      questionCount: allYearQs.length,
      subjectCounts: pyqPaper.subjectCounts,
      chapterWeightage: pyqPaper.chapterWeightage,
      bookletMeta: pyqPaper.bookletMeta,
      pyqPaper
    });
  }

  if (action === 'delete_pyq_pdf') {
    const year = Number(body.year);
    if (!Number.isInteger(year) || year < 2016 || year > 2026) {
      return sendError(res, 400, 'Invalid PYQ year.', 'INVALID_PYQ_YEAR');
    }
    const existingDoc = await db.collection('studentProgress').findOne({ userId: student.userId, recordKey: `pyq_paper:${year}` });
    const prev = existingDoc?.value || {};
    await deletePdfChunksAcrossPool('pyqPdfChunks', { year });
    if (prev.hasJsonQuestions) {
      const { uploadId: _u, fileName: _f, fileSize: _s, mimeType: _m, totalChunks: _t, coverPreviewDataUrl: _c, ...rest } = prev;
      await db.collection('studentProgress').updateOne(
        { userId: student.userId, recordKey: `pyq_paper:${year}` },
        { $set: { value: rest, updatedAt: now } }
      );
    } else {
      await db.collection('studentProgress').deleteOne({ userId: student.userId, recordKey: `pyq_paper:${year}` });
    }
    return sendJson(res, 200, { ok: true, year });
  }

  if (action === 'delete_pyq_paper') {
    const year = Number(body.year);
    if (!Number.isInteger(year) || year < 2016 || year > 2026) {
      return sendError(res, 400, 'Invalid PYQ year.', 'INVALID_PYQ_YEAR');
    }
    const existingDoc = await db.collection('studentProgress').findOne({ userId: student.userId, recordKey: `pyq_paper:${year}` });
    const prev = existingDoc?.value || {};
    await db.collection('questions').deleteMany({ chapterId: `pyq-${year}` });
    if (prev.uploadId) {
      const { hasJsonQuestions: _h, questionCount: _q, subjectCounts: _sc, chapterWeightage: _cw, bookletMeta: _bm, jsonImportedAt: _ji, ...rest } = prev;
      await db.collection('studentProgress').updateOne(
        { userId: student.userId, recordKey: `pyq_paper:${year}` },
        { $set: { value: rest, updatedAt: now } }
      );
    } else {
      await db.collection('studentProgress').deleteOne({ userId: student.userId, recordKey: `pyq_paper:${year}` });
    }
    return sendJson(res, 200, { ok: true, year });
  }

  if (action === 'set_subject_cover') {
    const subjectId = String(body.subjectId || '').trim();
    if (!subjectId) return sendError(res, 400, 'subjectId is required.', 'BAD_REQUEST');
    const subject = await db.collection('subjects').findOne({ id: subjectId }, { projection: { id: 1 } });
    if (!subject) return sendError(res, 404, 'Subject not found.', 'NOT_FOUND');

    const check = validateCoverImageDataUrl(body.coverImage);
    if (!check.valid) {
      return sendError(res, 400, check.error, 'INVALID_COVER_IMAGE');
    }
    await db.collection('subjects').updateOne(
      { id: subjectId },
      { $set: { coverImage: check.value, updatedAt: now } }
    );
    return sendJson(res, 200, { ok: true, subjectId, coverImage: check.value });
  }

  if (action === 'reset_subject_cover') {
    const subjectId = String(body.subjectId || '').trim();
    if (!subjectId) return sendError(res, 400, 'subjectId is required.', 'BAD_REQUEST');
    await db.collection('subjects').updateOne(
      { id: subjectId },
      { $set: { coverImage: null, updatedAt: now } }
    );
    return sendJson(res, 200, { ok: true, subjectId });
  }

  if (action === 'remove_dead_gemini_keys') {
    const parentDoc = await db.collection('users').findOne(
      { userId: req.auth.user.userId },
      { projection: { geminiApiKeys: 1 } }
    );
    const prevKeys = Array.isArray(parentDoc?.geminiApiKeys) ? parentDoc.geminiApiKeys : [];
    const keptKeys = prevKeys.filter((k) => !isAuthOrKeyError({ message: k?.lastError || '' }));
    const removedCount = prevKeys.length - keptKeys.length;
    if (removedCount > 0) {
      await db.collection('users').updateOne(
        { userId: req.auth.user.userId },
        { $set: { geminiApiKeys: keptKeys, updatedAt: now } }
      );
    }
    return sendJson(res, 200, {
      ok: true,
      removedCount,
      geminiKeys: buildPublicGeminiKeySummary(keptKeys)
    });
  }

  if (action === 'system_diagnostics') {
    const tKey = todayKey();
    const [
      subjectsCount,
      chaptersCount,
      ncertUploadedCount,
      pyqCount,
      questionsCount,
      disabledQuestionsCount,
      aiNotesCount,
      vocabCount,
      parentDoc,
      pushLogDoc
    ] = await Promise.all([
      db.collection('subjects').countDocuments(),
      db.collection('chapters').countDocuments(),
      db.collection('chapters').countDocuments({ 'ncertPdf.uploadId': { $exists: true, $ne: null } }),
      db.collection('studentProgress').countDocuments({ userId: student.userId, recordType: 'pyq_paper' }),
      db.collection('questions').countDocuments({ disabledByParent: { $ne: true } }),
      db.collection('questions').countDocuments({ disabledByParent: true }),
      db.collection('aiContent').countDocuments({ type: 'notes' }),
      db.collection('vocabulary').countDocuments(),
      db.collection('users').findOne({ userId: req.auth.user.userId }, { projection: { geminiApiKeys: 1 } }),
      db.collection('studentProgress').findOne({ userId: student.userId, recordKey: `pushReminderLog:${tKey}` })
    ]);
    const keySummary = buildPublicGeminiKeySummary(parentDoc?.geminiApiKeys || []);
    const deadKeysCount = keySummary.filter((k) => isAuthOrKeyError({ message: k.lastError || '' })).length;
    const rateLimitedCount = keySummary.filter((k) => k.status === 'rate_limited').length;
    const healthyKeysCount = keySummary.filter((k) => k.status === 'active' && !isAuthOrKeyError({ message: k.lastError || '' })).length;
    const subs = Array.isArray(student.pushSubscriptions) ? student.pushSubscriptions : [];
    const envGeminiConfigured = Boolean(getOptionalEnv('GEMINI_API_KEY') || getOptionalEnv('GEMINI_API_KEYS'));

    return sendJson(res, 200, {
      ok: true,
      diagnostics: {
        checkedAt: Date.now(),
        dbConnected: true,
        pdfStorageDbs: [...(isR2Configured() ? ['r2'] : []), 'primary', ...getConfiguredPdfSlots().map((s) => s.slot)],
        subjectsCount,
        chaptersCount,
        ncertUploadedCount,
        pyqCount,
        questionsCount,
        disabledQuestionsCount,
        aiNotesCount,
        vocabCount,
        totalGeminiKeys: keySummary.length,
        healthyKeysCount,
        deadKeysCount,
        rateLimitedCount,
        envGeminiConfigured,
        pushSubscribedDevices: subs.length,
        lastPushAt: pushLogDoc?.value?.lastSentAt || null,
        lastPushSlot: pushLogDoc?.value?.lastSlot || null
      }
    });
  }

  if (action === 'pregenerate_chapter_ai') {
    const chapterId = String(body.chapterId || '').trim();
    if (!chapterId) return sendError(res, 400, 'chapterId is required.', 'BAD_REQUEST');
    const chapter = await db.collection('chapters').findOne({ id: chapterId });
    if (!chapter) return sendError(res, 404, 'Chapter not found.', 'NOT_FOUND');
    if (!chapter.ncertPdf || !chapter.ncertPdf.uploadId) {
      return sendError(res, 400, `NCERT Book PDF upload nahi hai ("${chapter.title}"). Pehle NCERT PDF upload karein.`, 'NCERT_PDF_REQUIRED');
    }
    const section = await db.collection('subjects').findOne({ id: chapter.subjectId });
    const [existingNotes, existingVocab] = await Promise.all([
      db.collection('aiContent').findOne({ chapterId: chapter.id, type: 'notes' }),
      db.collection('vocabulary').find({ chapterId: chapter.id }).toArray()
    ]);

    const notesRes = existingNotes
      ? existingNotes
      : await generateChapterNotes({
          db,
          userId: req.auth.user.userId,
          role: 'parent',
          section,
          chapter
        });

    const vocabRes = existingVocab.length >= 25
      ? existingVocab
      : await generateChapterVocabulary({
          db,
          userId: req.auth.user.userId,
          role: 'parent',
          section,
          chapter,
          existingWords: existingVocab.map((w) => w.word)
        });

    return sendJson(res, 200, {
      ok: true,
      chapterId,
      notesReady: Boolean(notesRes),
      vocabCount: Array.isArray(vocabRes) ? vocabRes.length : 0
    });
  }

  if (action === 'toggle_question_disabled') {
    const questionId = String(body.questionId || '').trim();
    if (!questionId) return sendError(res, 400, 'questionId is required.', 'BAD_REQUEST');
    const disabled = Boolean(body.disabled);
    const existing = await db.collection('questions').findOne({ id: questionId }, { projection: { id: 1, chapterId: 1, isParentDoc: 1 } });
    if (!existing) return sendError(res, 404, 'Question not found.', 'NOT_FOUND');
    await db.collection('questions').updateOne(
      { id: questionId },
      { $set: { disabledByParent: disabled, updatedAt: now } }
    );
    if (existing.isParentDoc && existing.chapterId) {
      await syncChapterParentDocMeta(existing.chapterId);
    }
    return sendJson(res, 200, { ok: true, questionId, disabledByParent: disabled });
  }

  if (action === 'delete_custom_question') {
    const questionId = String(body.questionId || '').trim();
    if (!questionId) return sendError(res, 400, 'questionId is required.', 'BAD_REQUEST');
    const existing = await db.collection('questions').findOne({ id: questionId }, { projection: { id: 1, chapterId: 1, isParentDoc: 1, isCustomByParent: 1, isAIGenerated: 1 } });
    if (!existing) return sendError(res, 404, 'Question not found.', 'NOT_FOUND');
    if (!existing.isCustomByParent && !existing.isAIGenerated) {
      return sendError(res, 400, 'Seeded syllabus questions cannot be permanently deleted; use Hide instead.', 'CANNOT_DELETE_SEEDED');
    }
    await db.collection('questions').deleteOne({ id: questionId });
    if (existing.isParentDoc && existing.chapterId) {
      await syncChapterParentDocMeta(existing.chapterId);
    }
    return sendJson(res, 200, { ok: true, questionId });
  }

  if (action === 'extract_doc_text') {
    const kind = String(body.kind || 'txt').trim().toLowerCase();
    const fileName = String(body.fileName || 'questions').trim().slice(0, 140);
    let rawText = '';

    if (kind === 'docx') {
      const b64 = String(body.dataBase64 || '').replace(/^data:[^;]+;base64,/, '');
      if (!b64) return sendError(res, 400, 'Empty .docx file.', 'BAD_REQUEST');
      rawText = extractTextFromDocxBuffer(Buffer.from(b64, 'base64'));
    } else if (kind === 'pdf') {
      const b64 = String(body.dataBase64 || '').replace(/^data:[^;]+;base64,/, '');
      if (!b64) return sendError(res, 400, 'Empty .pdf file.', 'BAD_REQUEST');
      rawText = await extractRawTextFromPdfWithGemini({
        db,
        userId: req.auth.user.userId,
        role: 'parent',
        pdfBase64: b64,
        fileName
      });
    } else {
      rawText = String(body.text || '').trim();
    }

    if (!rawText || rawText.length < 15) {
      return sendError(res, 400, 'Document me koi readable question text nahi mila.', 'EMPTY_DOC');
    }

    const { batches, answerKeyHint } = splitQuestionsTextIntoBatches(rawText, {
      maxCharsPerBatch: 5200,
      maxQuestionsPerBatch: 20
    });
    if (batches.length === 0) {
      return sendError(res, 400, 'Questions split nahi ho paaye.', 'EMPTY_DOC');
    }

    return sendJson(res, 200, {
      ok: true,
      batches,
      answerKeyHint,
      charCount: rawText.length
    });
  }

  if (action === 'import_doc_questions_batch') {
    const chapterId = String(body.chapterId || '').trim();
    const batchText = String(body.batchText || '').trim();
    const answerKeyHint = String(body.answerKeyHint || '').trim();
    const batchIndex = Math.max(0, Number(body.batchIndex) || 0);
    const docBatchId = String(body.docBatchId || `doc_${Date.now().toString(36)}`).trim().slice(0, 60);
    const replaceExisting = Boolean(body.replaceExisting);

    if (!chapterId || !batchText) {
      return sendError(res, 400, 'chapterId and batchText are required.', 'BAD_REQUEST');
    }
    const chapter = await db.collection('chapters').findOne({ id: chapterId });
    if (!chapter) return sendError(res, 404, 'Chapter not found.', 'NOT_FOUND');
    const section = await db.collection('subjects').findOne({ id: chapter.subjectId });

    if (replaceExisting && batchIndex === 0) {
      await db.collection('questions').deleteMany({ chapterId, isParentDoc: true });
    }

    const saved = await classifyAndFormatDocQuestionsBatch({
      db,
      userId: req.auth.user.userId,
      role: 'parent',
      section,
      chapter,
      batchText,
      answerKeyHint,
      batchIndex,
      docBatchId
    });

    const parentDocMeta = await syncChapterParentDocMeta(chapterId, docBatchId);

    return sendJson(res, 200, {
      ok: true,
      batchIndex,
      savedCount: saved.length,
      questions: saved,
      parentDocMeta
    });
  }

  if (action === 'import_math_concept_guide') {
    const chapterId = String(body.chapterId || '').trim();
    const rawJson = body.rawJson !== undefined ? body.rawJson : body.conceptGuide;
    if (!chapterId || !rawJson) {
      return sendError(res, 400, 'chapterId and conceptGuide JSON are required.', 'BAD_REQUEST');
    }
    const chapter = await db.collection('chapters').findOne({ id: chapterId });
    if (!chapter) return sendError(res, 404, 'Chapter not found.', 'NOT_FOUND');

    let guideDoc;
    try {
      guideDoc = parseMathConceptGuideJson(rawJson, {
        chapterId,
        subjectId: chapter.subjectId,
        userId: req.auth.user.userId
      });
    } catch (parseErr) {
      return sendError(res, 400, parseErr.message || 'Invalid Math Concept Guide JSON.', 'INVALID_JSON');
    }

    await db.collection('aiContent').updateOne(
      { id: guideDoc.id },
      { $set: guideDoc },
      { upsert: true }
    );
    await db.collection('chapters').updateOne(
      { id: chapterId },
      { $set: { mathConceptGuideCount: guideDoc.items.length, updatedAt: now } }
    );

    return sendJson(res, 200, {
      ok: true,
      chapterId,
      count: guideDoc.items.length,
      guide: guideDoc
    });
  }

  if (action === 'import_doc_json') {
    const chapterId = String(body.chapterId || '').trim();
    const replaceExisting = body.replaceExisting !== false;
    const rawJsonInput = body.questions !== undefined ? body.questions : body.rawJson;
    if (!chapterId || rawJsonInput === undefined) {
      return sendError(res, 400, 'chapterId and JSON questions are required.', 'BAD_REQUEST');
    }
    const chapter = await db.collection('chapters').findOne({ id: chapterId });
    if (!chapter) return sendError(res, 404, 'Chapter not found.', 'NOT_FOUND');

    let parsedOut;
    try {
      parsedOut = parseParentDocJsonQuestions(rawJsonInput, {
        chapterId,
        subjectId: chapter.subjectId,
        docBatchId: body.docBatchId || `doc_${Date.now().toString(36)}`,
        createdBy: req.auth.user.userId
      });
    } catch (parseErr) {
      return sendError(res, 400, parseErr.message || 'Invalid JSON format.', 'INVALID_JSON');
    }

    if (parsedOut.validDocs.length === 0) {
      return sendError(
        res,
        400,
        `Koi valid MCQ nahi mila (${parsedOut.errors.join(' | ') || 'check format'}).`,
        'EMPTY_JSON_QUESTIONS'
      );
    }

    if (replaceExisting) {
      await db.collection('questions').deleteMany({ chapterId, isParentDoc: true });
    }

    const ops = parsedOut.validDocs.map((doc) => ({
      updateOne: {
        filter: { id: doc.id },
        update: { $set: doc },
        upsert: true
      }
    }));
    await db.collection('questions').bulkWrite(ops, { ordered: false });

    const parentDocMeta = await syncChapterParentDocMeta(chapterId, parsedOut.docBatchId);

    return sendJson(res, 200, {
      ok: true,
      savedCount: parsedOut.validDocs.length,
      skippedCount: parsedOut.skippedCount,
      parentDocMeta
    });
  }

  if (action === 'clear_parent_doc_questions') {
    const chapterId = String(body.chapterId || '').trim();
    if (!chapterId) return sendError(res, 400, 'chapterId is required.', 'BAD_REQUEST');
    const delRes = await db.collection('questions').deleteMany({ chapterId, isParentDoc: true });
    await db.collection('chapters').updateOne(
      { id: chapterId },
      { $set: { parentDocMeta: null, updatedAt: now } }
    );
    return sendJson(res, 200, { ok: true, chapterId, deletedCount: delRes.deletedCount || 0 });
  }

  if (action === 'unlock_parent_doc_ai') {
    const chapterId = String(body.chapterId || '').trim();
    if (!chapterId) return sendError(res, 400, 'chapterId is required.', 'BAD_REQUEST');
    const chapter = await db.collection('chapters').findOne({ id: chapterId }, { projection: { id: 1, subjectId: 1, parentDocMeta: 1 } });
    if (!chapter) return sendError(res, 404, 'Chapter not found.', 'NOT_FOUND');
    const batchId = chapter.parentDocMeta?.docBatchId || 'parent_doc';
    const totalSets = Math.max(1, Math.ceil((Number(chapter.parentDocMeta?.count) || 1) / 100));
    const allSets = Array.from({ length: totalSets }, (_, i) => i);
    const recKey = `chapter:${chapterId}`;
    const existingDoc = await db.collection('studentProgress').findOne({ userId: student.userId, recordKey: recKey });
    const prev = existingDoc?.value || {};
    await db.collection('studentProgress').updateOne(
      { userId: student.userId, recordKey: recKey },
      {
        $set: {
          userId: student.userId,
          recordKey: recKey,
          recordType: 'chapter_state',
          chapterId,
          subjectId: chapter.subjectId,
          value: {
            ...prev,
            parentDocChapterTestDoneFor: batchId,
            parentDocDailySetsBatch: batchId,
            parentDocCompletedSets: allSets,
            parentDocDailyTestDoneFor: batchId,
            updatedAt: Date.now()
          },
          updatedAt: now
        }
      },
      { upsert: true }
    );
    return sendJson(res, 200, { ok: true, chapterId, unlockedBatchId: batchId });
  }

  if (action === 'import_notes_json') {
    const chapterId = String(body.chapterId || '').trim();
    const rawJsonInput = body.notes !== undefined ? body.notes : body.rawJson;
    if (!chapterId || rawJsonInput === undefined) {
      return sendError(res, 400, 'chapterId and AI Notes JSON are required.', 'BAD_REQUEST');
    }
    const chapter = await db.collection('chapters').findOne({ id: chapterId });
    if (!chapter) return sendError(res, 404, 'Chapter not found.', 'NOT_FOUND');

    let parsedOut;
    try {
      parsedOut = parseParentAiNotesJson(rawJsonInput, {
        chapterId,
        subjectId: chapter.subjectId,
        userId: req.auth.user.userId
      });
    } catch (parseErr) {
      return sendError(res, 400, parseErr.message || 'Invalid AI Notes JSON.', 'INVALID_JSON');
    }

    await db.collection('aiContent').updateOne(
      { id: parsedOut.notesDoc.id },
      { $set: parsedOut.notesDoc },
      { upsert: true }
    );

    let savedGlossaryCount = 0;
    if (Array.isArray(parsedOut.glossaryWords) && parsedOut.glossaryWords.length > 0) {
      try {
        const vocabDocs = parseParentVocabJson(parsedOut.glossaryWords, { chapterId, subjectId: chapter.subjectId });
        const ops = vocabDocs.map((doc) => {
          const { savedByUsers, favouriteByUsers, masteredByUsers, createdAt, ...updatable } = doc;
          return {
            updateOne: {
              filter: { wordId: doc.wordId },
              update: { $set: updatable, $setOnInsert: { savedByUsers, favouriteByUsers, masteredByUsers, createdAt } },
              upsert: true
            }
          };
        });
        if (ops.length > 0) {
          await db.collection('vocabulary').bulkWrite(ops, { ordered: false });
          savedGlossaryCount = ops.length;
        }
      } catch (_e) {}
    }

    return sendJson(res, 200, { ok: true, chapterId, notesDoc: parsedOut.notesDoc, savedGlossaryCount });
  }

  if (action === 'clear_chapter_ai_notes') {
    const chapterId = String(body.chapterId || '').trim();
    if (!chapterId) return sendError(res, 400, 'chapterId is required.', 'BAD_REQUEST');
    const delRes = await db.collection('aiContent').deleteMany({ chapterId, type: 'notes' });
    return sendJson(res, 200, { ok: true, chapterId, deletedCount: delRes.deletedCount || 0 });
  }

  if (action === 'clear_math_concept_guide') {
    const chapterId = String(body.chapterId || '').trim();
    if (!chapterId) return sendError(res, 400, 'chapterId is required.', 'BAD_REQUEST');
    const delRes = await db.collection('aiContent').deleteMany({ chapterId, type: 'math_concept_guide' });
    await db.collection('chapters').updateOne(
      { id: chapterId },
      { $set: { mathConceptGuideCount: 0, updatedAt: now } }
    );
    return sendJson(res, 200, { ok: true, chapterId, deletedCount: delRes.deletedCount || 0 });
  }

  if (action === 'import_vocab_json') {
    const chapterId = String(body.chapterId || '').trim();
    const replaceExisting = body.replaceExisting === true;
    const rawJsonInput = body.words !== undefined ? body.words : body.rawJson;
    if (!chapterId || rawJsonInput === undefined) {
      return sendError(res, 400, 'chapterId and Vocabulary JSON are required.', 'BAD_REQUEST');
    }
    const chapter = await db.collection('chapters').findOne({ id: chapterId });
    if (!chapter) return sendError(res, 404, 'Chapter not found.', 'NOT_FOUND');

    let vocabDocs;
    try {
      vocabDocs = parseParentVocabJson(rawJsonInput, { chapterId, subjectId: chapter.subjectId });
    } catch (parseErr) {
      return sendError(res, 400, parseErr.message || 'Invalid Vocabulary JSON.', 'INVALID_JSON');
    }

    if (replaceExisting) {
      await db.collection('vocabulary').deleteMany({ chapterId });
    }

    const ops = vocabDocs.map((doc) => {
      const { savedByUsers, favouriteByUsers, masteredByUsers, createdAt, ...updatable } = doc;
      return {
        updateOne: {
          filter: { wordId: doc.wordId },
          update: {
            $set: updatable,
            $setOnInsert: { savedByUsers, favouriteByUsers, masteredByUsers, createdAt }
          },
          upsert: true
        }
      };
    });
    await db.collection('vocabulary').bulkWrite(ops, { ordered: false });
    const totalChapterVocab = await db.collection('vocabulary').countDocuments({ chapterId });

    return sendJson(res, 200, { ok: true, chapterId, savedCount: vocabDocs.length, totalChapterVocab });
  }

  if (action === 'clear_chapter_vocab') {
    const chapterId = String(body.chapterId || '').trim();
    if (!chapterId) return sendError(res, 400, 'chapterId is required.', 'BAD_REQUEST');
    const delRes = await db.collection('vocabulary').deleteMany({ chapterId });
    return sendJson(res, 200, { ok: true, chapterId, deletedCount: delRes.deletedCount || 0 });
  }

  if (action === 'parent_set_chapter_section') {
    const chapterId = String(body.chapterId || '').trim();
    const field = String(body.field || '').trim();
    const value = Boolean(body.value);
    const ALLOWED_SECTION_FIELDS = new Set(['videoDone', 'aiNotesDone', 'vocabDone', 'ncertDone', 'chapterTestDone', 'dailyMcqDone', 'revisionDone', 'conceptGuideDone']);
    if (!chapterId || !ALLOWED_SECTION_FIELDS.has(field)) {
      return sendError(res, 400, 'Valid chapterId and section field are required.', 'BAD_REQUEST');
    }
    const chapter = await db.collection('chapters').findOne({ id: chapterId }, { projection: { id: 1, subjectId: 1 } });
    if (!chapter) return sendError(res, 404, 'Chapter not found.', 'NOT_FOUND');

    const nowMs = Date.now();
    const recKey = `chapter:${chapterId}`;
    const existingDoc = await db.collection('studentProgress').findOne({ userId: student.userId, recordKey: recKey });
    const prev = existingDoc?.value || {};
    const patch = { [field]: value, parentUpdatedAt: nowMs };
    if (field === 'videoDone') {
      patch.videoDoneByParent = value;
      if (!value) patch.watchedVideos = {};
    } else if (field === 'aiNotesDone') {
      patch.notesRead = value;
    } else if (field === 'conceptGuideDone') {
      patch.conceptQuizPassed = value;
      patch.notesDoneByParent = value;
    } else if (field === 'vocabDone') {
      patch.vocabDoneByParent = value;
    } else if (field === 'ncertDone') {
      patch.ncertDoneByParent = value;
    } else if (field === 'revisionDone') {
      patch.revisionMarked = value;
    } else if (field === 'chapterTestDone') {
      patch.chapterTestResetAt = value ? 0 : nowMs;
    } else if (field === 'dailyMcqDone') {
      patch.dailyMcqResetAt = value ? 0 : nowMs;
    }

    const nextVal = { ...prev, ...patch, updatedAt: nowMs };
    await db.collection('studentProgress').updateOne(
      { userId: student.userId, recordKey: recKey },
      {
        $set: {
          userId: student.userId,
          recordKey: recKey,
          recordType: 'chapter_state',
          chapterId,
          subjectId: chapter.subjectId,
          value: nextVal,
          updatedAt: now
        }
      },
      { upsert: true }
    );
    return sendJson(res, 200, { ok: true, chapterId, chapterState: nextVal });
  }

  if (action === 'restore_backup') {
    const backup = body.backup;
    if (!backup || typeof backup !== 'object') {
      return sendError(res, 400, 'Valid backup JSON object is required.', 'INVALID_BACKUP');
    }
    let restoredSettings = false;
    let restoredQuestionsCount = 0;

    if (backup.settings && typeof backup.settings === 'object') {
      const s = backup.settings;
      const safeSettings = {
        dailyQuestionGoal: Math.min(300, Math.max(5, Number(s.dailyQuestionGoal) || 20)),
        dailyMinutesGoal: Math.min(480, Math.max(10, Number(s.dailyMinutesGoal) || 45)),
        examTotalQuestions: Math.min(200, Math.max(10, Number(s.examTotalQuestions) || 100)),
        examDurationMinutes: Math.min(240, Math.max(10, Number(s.examDurationMinutes) || 120)),
        negativeMarking: false,
        negativeMarkValue: 0,
        strictStudyOrder: Boolean(s.strictStudyOrder),
        mistakesLockEnabled: Boolean(s.mistakesLockEnabled),
        mistakesLockLimit: Math.min(50, Math.max(1, Number(s.mistakesLockLimit) || 5)),
        autoReassignEnabled: Boolean(s.autoReassignEnabled),
        autoReassignThreshold: Math.min(90, Math.max(20, Number(s.autoReassignThreshold) || 60)),
        ...(typeof s.targetExamDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s.targetExamDate) ? { targetExamDate: s.targetExamDate } : {}),
        ...(typeof s.priorityChapterId === 'string' ? { priorityChapterId: s.priorityChapterId.slice(0, 80) } : {}),
        ...(s.timetableConfig ? { timetableConfig: sanitizeTimetableConfig(s.timetableConfig) } : {})
      };
      await db.collection('studentProgress').updateOne(
        { userId: student.userId, recordKey: 'settings' },
        {
          $set: {
            userId: student.userId,
            recordKey: 'settings',
            recordType: 'settings',
            value: safeSettings,
            updatedAt: now
          }
        },
        { upsert: true }
      );
      restoredSettings = true;
    }

    if (Array.isArray(backup.questions) && backup.questions.length > 0) {
      const [subs, chs] = await Promise.all([
        db.collection('subjects').find({}, { projection: { id: 1 } }).toArray(),
        db.collection('chapters').find({}, { projection: { id: 1 } }).toArray()
      ]);
      const validSubs = new Set(subs.map((s) => s.id));
      const validChs = new Set(chs.map((c) => c.id));
      const customCandidates = backup.questions
        .filter((q) => q && (q.isCustomByParent || String(q.id || '').startsWith('par_q_')))
        .slice(0, 300);

      for (const rawQ of customCandidates) {
        const check = validateQuestionInput(rawQ, validSubs, validChs);
        if (check.valid) {
          const doc = {
            ...check.question,
            questionId: check.question.id,
            isCustomByParent: Boolean(rawQ.isCustomByParent),
            verified: true,
            updatedAt: now
          };
          await db.collection('questions').updateOne({ id: doc.id }, { $set: doc }, { upsert: true });
          restoredQuestionsCount += 1;
        }
      }
    }

    return sendJson(res, 200, { ok: true, restoredSettings, restoredQuestionsCount });
  }

  if (action === 'award_star') {
    const delta = Math.max(-5, Math.min(5, Math.round(Number(body.delta ?? 1))));
    const note = String(body.note || '').trim().slice(0, 140);
    const settingsDoc = await db.collection('studentProgress').findOne({
      userId: student.userId,
      recordKey: 'settings'
    });
    const prevSettings = (settingsDoc && settingsDoc.value) || {};
    const nextStars = Math.max(0, Number(prevSettings.rewardStars || 0) + delta);
    const nextSettings = {
      ...prevSettings,
      rewardStars: nextStars,
      ...(note ? { latestRewardNote: note, latestRewardAt: Date.now() } : { latestRewardAt: Date.now() })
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
    return sendJson(res, 200, { ok: true, rewardStars: nextStars, settings: nextSettings });
  }

  return sendError(res, 400, 'Unknown parent action.', 'BAD_ACTION');
  })(captureRes);

  const nonMutatingActions = new Set(['app_doctor', 'test_gemini_keys']);
  if (capturedReply && capturedReply.statusCode >= 200 && capturedReply.statusCode < 300 && !nonMutatingActions.has(action)) {
    await touchSyncPulse(db, student.userId, 'parent', action).catch(() => {});
  }
  if (capturedReply) {
    res.statusCode = capturedReply.statusCode;
    res.end(capturedReply.payload);
  }
}, { roles: ['parent'] });
