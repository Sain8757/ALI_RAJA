'use strict';

const { withAuth, sendJson, sendError, readJsonBody } = require('../lib/http');
const { touchSyncPulse } = require('../lib/db');
const { gradeFrozenExam, newAttemptId, buildGeminiLockScope, computeNextGeminiLock } = require('../lib/examEngine');
const { sanitizeSectionFlags } = require('../lib/validation');
const { getIstDateParts } = require('../lib/timetable');

function todayKey(date = new Date()) {
  return getIstDateParts(new Date(date)).dateKey;
}

/**
 * Apply study log, mistakes, chapter state, Gemini lock, and assigned-test completion
 * side effects for an offline-synced exam attempt.
 */
async function applyOfflineExamEffects(db, userId, examMeta, graded, now) {
  const offDateKey = todayKey(graded.submittedAt);

  // 1. Update daily study log (IST dateKey)
  const logKey = `study_log:${offDateKey}`;
  const existingLog = await db.collection('studentProgress').findOne({ userId, recordKey: logKey });
  const prevLog = (existingLog && existingLog.value) || {
    dateKey: offDateKey,
    seconds: 0,
    questionsPracticed: 0,
    mockTestsCompleted: 0,
    chapterTestsCompleted: 0,
    updatedAt: Date.now()
  };
  await db.collection('studentProgress').updateOne(
    { userId, recordKey: logKey },
    {
      $set: {
        userId,
        recordKey: logKey,
        recordType: 'study_log',
        value: {
          ...prevLog,
          seconds: (prevLog.seconds || 0) + Math.max(0, Math.round(graded.timeUsedSec || 0)),
          questionsPracticed: (prevLog.questionsPracticed || 0) + (graded.attemptedCount || 0),
          mockTestsCompleted: (prevLog.mockTestsCompleted || 0) + (examMeta.examType === 'mock_exam' ? 1 : 0),
          chapterTestsCompleted: (prevLog.chapterTestsCompleted || 0) + ((examMeta.examType === 'chapter_test' || examMeta.examType === 'daily_chapter') ? 1 : 0),
          updatedAt: Date.now()
        },
        updatedAt: now
      }
    },
    { upsert: true }
  );

  // 2. Upsert incorrect questions into Mistake Notebook & auto-mark retried correct ones as revised
  const correctQIds = [];
  for (const item of graded.items || []) {
    if (item.selectedIndex !== null && item.selectedIndex !== undefined && item.isCorrect && item.questionId) {
      correctQIds.push(item.questionId);
    }
    if (item.selectedIndex !== null && item.selectedIndex !== undefined && !item.isCorrect && item.questionSnapshot) {
      const mKey = `mistake:${item.questionId}`;
      const existingM = await db.collection('studentProgress').findOne({ userId, recordKey: mKey });
      const prevM = existingM && existingM.value;
      const subId = item.subject || item.questionSnapshot.subject || item.questionSnapshot.subjectId || examMeta.subjectId || 'general';
      const chId = item.chapter || item.questionSnapshot.chapter || item.questionSnapshot.chapterId || examMeta.chapterId || 'general';
      const prevHist = Array.isArray(prevM?.revisionHistory) ? prevM.revisionHistory : [];
      await db.collection('studentProgress').updateOne(
        { userId, recordKey: mKey },
        {
          $set: {
            userId,
            recordKey: mKey,
            recordType: 'mistake',
            chapterId: chId,
            subjectId: subId,
            value: {
              questionId: item.questionId,
              subject: subId,
              chapter: chId,
              topic: item.topic || 'Core Concept',
              difficulty: item.difficulty || 'Moderate',
              question: item.questionSnapshot.question,
              options: item.questionSnapshot.options,
              correctIndex: item.correctIndex,
              explanation: item.questionSnapshot.explanation || '',
              concept: item.questionSnapshot.concept || '',
              lastSelectedIndex: item.selectedIndex,
              lastAttemptDate: offDateKey,
              lastAttemptAt: graded.submittedAt.getTime(),
              wrongCount: (prevM ? prevM.wrongCount : 0) + 1,
              revised: false,
              revisedAt: null,
              revisedSuccessCount: prevM ? (prevM.revisedSuccessCount || 0) : 0,
              aiRemediation: prevM ? prevM.aiRemediation : null,
              sourceMode: examMeta.examType || prevM?.sourceMode || 'chapter_test',
              sourceTitle: examMeta.title || prevM?.sourceTitle || '',
              sourceAttemptId: examMeta.attemptId || prevM?.sourceAttemptId || null,
              revisionHistory: [
                ...prevHist,
                { action: 'missed', sourceMode: examMeta.examType || 'chapter_test', title: examMeta.title || '', selectedIndex: item.selectedIndex, at: graded.submittedAt.getTime(), dateKey: offDateKey }
              ].slice(-20)
            },
            updatedAt: now
          }
        },
        { upsert: true }
      );
    }
  }
  if (correctQIds.length > 0) {
    const revTs = graded.submittedAt.getTime();
    await db.collection('studentProgress').updateMany(
      {
        userId,
        recordType: 'mistake',
        'value.questionId': { $in: correctQIds },
        'value.revised': { $ne: true }
      },
      {
        $set: {
          'value.revised': true,
          'value.revisedAt': revTs,
          'value.lastAttemptDate': offDateKey,
          'value.lastAttemptAt': revTs,
          updatedAt: now
        },
        $inc: { 'value.revisedSuccessCount': 1 }
      }
    );
  }

  // 3. Update chapter section completion (and parent doc batch flags if applicable)
  if (examMeta.chapterId && (examMeta.examType === 'chapter_test' || examMeta.examType === 'daily_chapter')) {
    const chKey = `chapter:${examMeta.chapterId}`;
    const existingChDoc = await db.collection('studentProgress').findOne({ userId, recordKey: chKey });
    const prevVal = existingChDoc?.value || {};
    const flagPatch = examMeta.examType === 'chapter_test' ? { chapterTestDone: true } : { dailyMcqDone: true };

    if (examMeta.usedParentDoc) {
      const chMetaDoc = await db.collection('chapters').findOne({ id: examMeta.chapterId }, { projection: { parentDocMeta: 1 } });
      const expectedCnt = Number(chMetaDoc?.parentDocMeta?.count) || 0;
      const totalSets = Math.max(1, Math.ceil(expectedCnt / 100));
      const batchId = examMeta.parentDocBatchId || chMetaDoc?.parentDocMeta?.docBatchId || 'parent_doc';
      if (examMeta.examType === 'chapter_test') {
        flagPatch.parentDocChapterTestDoneFor = batchId;
      } else if (examMeta.parentDocAllInOne || totalSets === 1) {
        flagPatch.parentDocDailySetsBatch = batchId;
        flagPatch.parentDocCompletedSets = Array.from({ length: totalSets }, (_, i) => i);
        flagPatch.parentDocDailyTestDoneFor = batchId;
      } else if (Number.isInteger(examMeta.parentDocSetIndex)) {
        const prevSets = prevVal.parentDocDailySetsBatch === batchId && Array.isArray(prevVal.parentDocCompletedSets)
          ? prevVal.parentDocCompletedSets
          : [];
        const nextSets = [...new Set([...prevSets, examMeta.parentDocSetIndex])].sort((a, b) => a - b);
        flagPatch.parentDocDailySetsBatch = batchId;
        flagPatch.parentDocCompletedSets = nextSets;
        if (Array.from({ length: totalSets }, (_, i) => i).every((idx) => nextSets.includes(idx))) {
          flagPatch.parentDocDailyTestDoneFor = batchId;
        }
      }
    }

    await db.collection('studentProgress').updateOne(
      { userId, recordKey: chKey },
      { $set: { userId, recordKey: chKey, recordType: 'chapter_state', chapterId: examMeta.chapterId, subjectId: examMeta.subjectId || null, value: { ...prevVal, ...flagPatch, updatedAt: Date.now() }, updatedAt: now } },
      { upsert: true }
    );
  }

  // 4. Update Gemini 100%-mastery lock state
  const lockScope = examMeta.usedParentDoc ? null : buildGeminiLockScope(examMeta.examType, examMeta.chapterId);
  if (lockScope) {
    const lockKey = `gemini_lock:${lockScope}`;
    const prevLockDoc = await db.collection('studentProgress').findOne({ userId, recordKey: lockKey });
    const nextLock = computeNextGeminiLock({
      prevLock: prevLockDoc?.value || null,
      examType: examMeta.examType,
      chapterId: examMeta.chapterId,
      attemptId: examMeta.attemptId,
      title: examMeta.title,
      questionIds: examMeta.questionIds || (graded.items || []).map((i) => i.questionId),
      correctCount: graded.correctCount,
      totalQuestions: graded.totalQuestions,
      usedGemini: Boolean(examMeta.usedGemini),
      isSubmission: true
    });
    if (nextLock) {
      await db.collection('studentProgress').updateOne(
        { userId, recordKey: lockKey },
        { $set: { userId, recordKey: lockKey, recordType: 'gemini_lock', chapterId: examMeta.chapterId, value: nextLock, updatedAt: now } },
        { upsert: true }
      );
    }
  }
  if (correctQIds.length > 0) {
    const revTs = graded.submittedAt.getTime();
    await db.collection('studentProgress').updateMany(
      {
        userId,
        recordType: 'mistake',
        'value.questionId': { $in: correctQIds },
        'value.revised': { $ne: true }
      },
      {
        $set: {
          'value.revised': true,
          'value.revisedAt': revTs,
          'value.lastAttemptDate': offDateKey,
          'value.lastAttemptAt': revTs,
          updatedAt: now
        },
        $inc: { 'value.revisedSuccessCount': 1 }
      }
    );
  }

  // 5. Mark Parent Assigned Test completed if linked
  if (examMeta.examType === 'parent_assigned_test' && examMeta.assignedTestId) {
    const tKey = `assigned_test:${examMeta.assignedTestId}`;
    const existingTestDoc = await db.collection('studentProgress').findOne({ userId, recordKey: tKey });
    if (existingTestDoc && existingTestDoc.value) {
      await db.collection('studentProgress').updateOne(
        { userId, recordKey: tKey },
        {
          $set: {
            value: {
              ...existingTestDoc.value,
              status: 'completed',
              completedAt: Date.now(),
              lastAttemptId: examMeta.attemptId,
              lastScore: graded.correctCount,
              lastTotal: graded.totalQuestions,
              lastPercentage: graded.percentage
            },
            updatedAt: now
          }
        }
      );
    }
  }
}

module.exports = withAuth(async function handler(req, res) {
  if (req.method !== 'POST') {
    return sendError(res, 405, 'Method not allowed', 'METHOD_NOT_ALLOWED');
  }

  const { db, user } = req.auth;
  if (user.role !== 'student') {
    return sendError(res, 403, 'Offline sync is reserved for student activity.', 'FORBIDDEN');
  }

  const body = await readJsonBody(req, 2 * 1024 * 1024);
  const events = Array.isArray(body.events) ? body.events : [];
  const syncedIds = [];
  const skippedDuplicateIds = [];
  const now = new Date();

  for (const evt of events) {
    if (!evt || !evt.id || !evt.type) continue;

    if (evt.type === 'exam_attempt') {
      const p = evt.payload || {};
      const clientAttemptId = String(p.clientAttemptId || p.attemptId || evt.id).trim();

      const dup = await db.collection('examAttempts').findOne({
        userId: user.userId,
        $or: [{ clientAttemptId }, ...(p.attemptId ? [{ attemptId: p.attemptId }] : [])]
      });

      if (dup && dup.status === 'submitted') {
        skippedDuplicateIds.push(evt.id);
        continue;
      }

      if (dup && dup.status === 'in_progress') {
        const graded = gradeFrozenExam({
          frozenExam: dup,
          answersMap: p.answers || {},
          questionTimesMap: p.questionTimes || {},
          markedReviewMap: p.markedReview || {},
          autoSubmitted: Boolean(p.autoSubmitted),
          submittedAt: p.submittedAt || Date.now()
        });
        await db.collection('examAttempts').updateOne(
          { attemptId: dup.attemptId },
          {
            $set: {
              status: 'submitted',
              clientAttemptId,
              ...graded,
              syncedFromOffline: true,
              updatedAt: now
            }
          }
        );
        await applyOfflineExamEffects(db, user.userId, {
          attemptId: dup.attemptId,
          examType: dup.examType,
          chapterId: dup.chapterId,
          subjectId: dup.subjectId,
          assignedTestId: dup.assignedTestId || p.assignedTestId || null,
          title: dup.title,
          questionIds: dup.questionIds || [],
          usedGemini: Boolean(dup.usedGemini),
          usedParentDoc: Boolean(dup.usedParentDoc || p.usedParentDoc),
          parentDocBatchId: dup.parentDocBatchId || p.parentDocBatchId || null,
          parentDocSetIndex: Number.isInteger(dup.parentDocSetIndex) ? dup.parentDocSetIndex : p.parentDocSetIndex,
          parentDocAllInOne: Boolean(dup.parentDocAllInOne || p.parentDocAllInOne)
        }, graded, now);
        syncedIds.push(evt.id);
        continue;
      }

      // Offline-created exam attempt (downloaded bank) — reconstruct & verify answers from MongoDB questions if available
      const qSnapshots = Array.isArray(p.questionsSnapshot) ? p.questionsSnapshot : [];
      if (qSnapshots.length > 0) {
        const qIds = qSnapshots.map((q) => q.id);
        const dbQuestions = await db.collection('questions').find({ id: { $in: qIds } }).toArray();
        const dbQMap = new Map(dbQuestions.map((q) => [q.id, q]));

        // Prefer server answer key for bank questions when options match
        const verifiedSnapshots = qSnapshots.map((sq) => {
          const dbQ = dbQMap.get(sq.id);
          if (dbQ && Array.isArray(dbQ.options) && Array.isArray(sq.options)) {
            const correctText = dbQ.options[dbQ.correctIndex];
            const mappedIdx = sq.options.findIndex((o) => o === correctText);
            if (mappedIdx >= 0) {
              return { ...sq, correctIndex: mappedIdx };
            }
          }
          return sq;
        });

        const syntheticFrozen = {
          attemptId: p.attemptId || newAttemptId('offline'),
          userId: user.userId,
          examType: p.examType || 'mock_exam',
          chapterId: p.chapterId || null,
          subjectId: p.subjectId || null,
          assignedTestId: p.assignedTestId || null,
          title: p.title || 'Offline Examination',
          questionsSnapshot: verifiedSnapshots,
          marksPerQuestion: p.marksPerQuestion || 1,
          negativeMarking: Boolean(p.negativeMarking),
          negativeMarkValue: Number(p.negativeMarkValue || 0),
          durationSec: Number(p.durationSec || 7200),
          startedAt: new Date(p.startedAt || Date.now()),
          deadlineAt: new Date(p.deadlineAt || Date.now())
        };

        const graded = gradeFrozenExam({
          frozenExam: syntheticFrozen,
          answersMap: p.answers || {},
          questionTimesMap: p.questionTimes || {},
          markedReviewMap: p.markedReview || {},
          autoSubmitted: Boolean(p.autoSubmitted),
          submittedAt: p.submittedAt || Date.now()
        });

        try {
          await db.collection('examAttempts').insertOne({
            ...syntheticFrozen,
            questionIds: qIds,
            usedGemini: Boolean(p.usedGemini),
            usedParentDoc: Boolean(p.usedParentDoc),
            parentDocBatchId: p.parentDocBatchId || null,
            parentDocSetIndex: Number.isInteger(p.parentDocSetIndex) ? p.parentDocSetIndex : null,
            parentDocAllInOne: Boolean(p.parentDocAllInOne),
            status: 'submitted',
            clientAttemptId,
            ...graded,
            syncedFromOffline: true,
            createdAt: now,
            updatedAt: now
          });
          await applyOfflineExamEffects(db, user.userId, {
            ...syntheticFrozen,
            questionIds: qIds,
            usedGemini: Boolean(p.usedGemini),
            usedParentDoc: Boolean(p.usedParentDoc),
            parentDocBatchId: p.parentDocBatchId || null,
            parentDocSetIndex: Number.isInteger(p.parentDocSetIndex) ? p.parentDocSetIndex : null,
            parentDocAllInOne: Boolean(p.parentDocAllInOne)
          }, graded, now);
          syncedIds.push(evt.id);
        } catch (err) {
          if (err && err.code === 11000) skippedDuplicateIds.push(evt.id);
          else throw err;
        }
      }
      continue;
    }

    if (evt.type === 'practice_attempt') {
      const att = evt.payload || {};
      if (!att.id || !att.questionId) continue;
      const recKey = `practice:${att.id}`;
      await db.collection('studentProgress').updateOne(
        { userId: user.userId, recordKey: recKey },
        {
          $setOnInsert: {
            userId: user.userId,
            recordKey: recKey,
            recordType: 'practice_attempt',
            chapterId: att.chapter || null,
            subjectId: att.subject || null,
            value: att,
            createdAt: now,
            updatedAt: now
          }
        },
        { upsert: true }
      );
      const dateKey = att.dateKey || todayKey(att.timestamp || Date.now());
      const logKey = `study_log:${dateKey}`;
      const existingLog = await db.collection('studentProgress').findOne({ userId: user.userId, recordKey: logKey });
      const prevLog = (existingLog && existingLog.value) || { dateKey, seconds: 0, questionsPracticed: 0, mockTestsCompleted: 0 };
      await db.collection('studentProgress').updateOne(
        { userId: user.userId, recordKey: logKey },
        {
          $set: {
            userId: user.userId,
            recordKey: logKey,
            recordType: 'study_log',
            value: {
              ...prevLog,
              seconds: prevLog.seconds + Math.max(10, Number(att.timeSpentSec) || 20),
              questionsPracticed: prevLog.questionsPracticed + 1,
              updatedAt: Date.now()
            },
            updatedAt: now
          }
        },
        { upsert: true }
      );
      if (!att.isCorrect && att.questionSnapshot) {
        const mKey = `mistake:${att.questionId}`;
        const existingM = await db.collection('studentProgress').findOne({ userId: user.userId, recordKey: mKey });
        const prevM = existingM && existingM.value;
        const subId = att.subject || att.questionSnapshot.subject || att.questionSnapshot.subjectId || 'general';
        const chId = att.chapter || att.questionSnapshot.chapter || att.questionSnapshot.chapterId || 'general';
        const prevHist = Array.isArray(prevM?.revisionHistory) ? prevM.revisionHistory : [];
        const histEvt = {
          action: 'missed',
          sourceMode: att.mode || 'practice',
          title: att.questionSnapshot.sourceTitle || '',
          selectedIndex: att.selectedIndex,
          at: att.timestamp || Date.now(),
          dateKey
        };
        await db.collection('studentProgress').updateOne(
          { userId: user.userId, recordKey: mKey },
          {
            $set: {
              userId: user.userId,
              recordKey: mKey,
              recordType: 'mistake',
              chapterId: chId,
              subjectId: subId,
              value: {
                questionId: att.questionId,
                subject: subId,
                chapter: chId,
                topic: att.topic || 'Core Concept',
                difficulty: att.questionSnapshot.difficulty || 'Moderate',
                question: att.questionSnapshot.question,
                options: att.questionSnapshot.options,
                correctIndex: att.correctIndex,
                explanation: att.questionSnapshot.explanation || '',
                concept: att.questionSnapshot.concept || '',
                lastSelectedIndex: att.selectedIndex,
                lastAttemptDate: dateKey,
                lastAttemptAt: att.timestamp || Date.now(),
                wrongCount: (prevM ? prevM.wrongCount : 0) + 1,
                revised: false,
                revisedAt: null,
                revisedSuccessCount: prevM ? (prevM.revisedSuccessCount || 0) : 0,
                aiRemediation: prevM ? prevM.aiRemediation : null,
                sourceMode: att.mode || prevM?.sourceMode || 'practice',
                sourceTitle: att.questionSnapshot.sourceTitle || prevM?.sourceTitle || '',
                revisionHistory: [...prevHist, histEvt].slice(-20)
              },
              updatedAt: now
            }
          },
          { upsert: true }
        );
      }
      syncedIds.push(evt.id);
      continue;
    }

    if (evt.type === 'chapter_state') {
      const p = evt.payload || {};
      if (!p.chapterId) continue;
      const recKey = `chapter:${p.chapterId}`;
      const patch = sanitizeSectionFlags(p);
      const nowMs = Date.now();
      const setOps = {
        userId: user.userId,
        recordKey: recKey,
        recordType: 'chapter_state',
        chapterId: p.chapterId,
        'value.updatedAt': Number(p.updatedAt) || nowMs,
        updatedAt: now
      };
      for (const [k, v] of Object.entries(patch)) {
        setOps[`value.${k}`] = v;
      }
      await db.collection('studentProgress').updateOne(
        { userId: user.userId, recordKey: recKey },
        { $set: setOps, $setOnInsert: { createdAt: now } },
        { upsert: true }
      );
      syncedIds.push(evt.id);
      continue;
    }

    if (evt.type === 'mistake_update') {
      const p = evt.payload || {};
      if (!p.questionId) continue;
      const recKey = `mistake:${p.questionId}`;
      const existing = await db.collection('studentProgress').findOne({ userId: user.userId, recordKey: recKey });
      if (existing) {
        const prevHist = Array.isArray(existing.value?.revisionHistory) ? existing.value.revisionHistory : [];
        const nextHist = p.historyEntry ? [...prevHist, p.historyEntry].slice(-20) : prevHist;
        await db.collection('studentProgress').updateOne(
          { userId: user.userId, recordKey: recKey },
          {
            $set: {
              'value.revised': Boolean(p.revised),
              'value.revisedAt': p.revised ? Number(p.revisedAt || Date.now()) : null,
              'value.revisedSuccessCount': Math.max(existing.value.revisedSuccessCount || 0, Number(p.revisedSuccessCount || 0)),
              'value.revisionHistory': nextHist,
              ...(p.aiRemediation ? { 'value.aiRemediation': p.aiRemediation } : {}),
              updatedAt: now
            }
          }
        );
      }
      syncedIds.push(evt.id);
      continue;
    }

    if (evt.type === 'vocab_flag') {
      const p = evt.payload || {};
      const wordId = String(p.wordId || '').trim();
      const field = p.field === 'savedByUsers' || p.field === 'favouriteByUsers' || p.field === 'masteredByUsers'
        ? p.field
        : (p.action === 'toggle_save' ? 'savedByUsers' : (p.action === 'toggle_favourite' ? 'favouriteByUsers' : (p.action === 'mark_mastered' ? 'masteredByUsers' : '')));
      if (!wordId || !field) continue;
      const updateOp = p.active
        ? { $addToSet: { [field]: user.userId } }
        : { $pull: { [field]: user.userId } };
      await db.collection('vocabulary').updateOne({ wordId }, updateOp);
      syncedIds.push(evt.id);
    }
  }

  if (syncedIds.length > 0) {
    await touchSyncPulse(db, user.userId, 'student', 'offline_sync');
  }

  return sendJson(res, 200, {
    ok: true,
    syncedIds,
    skippedDuplicateIds,
    syncedAt: Date.now()
  });
});
