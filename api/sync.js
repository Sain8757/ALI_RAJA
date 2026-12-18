'use strict';

const { withAuth, sendJson, sendError, readJsonBody } = require('../lib/http');
const { touchSyncPulse } = require('../lib/db');
const { gradeFrozenExam, newAttemptId, buildGeminiLockScope, computeNextGeminiLock } = require('../lib/examEngine');
const { sanitizeSectionFlags } = require('../lib/validation');

function todayKey(date = new Date()) {
  const d = new Date(date);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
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
        const dupScope = buildGeminiLockScope(dup.examType, dup.chapterId);
        if (dupScope) {
          const lockKey = `gemini_lock:${dupScope}`;
          const prevLockDoc = await db.collection('studentProgress').findOne({ userId: user.userId, recordKey: lockKey });
          const nextLock = computeNextGeminiLock({
            prevLock: prevLockDoc?.value || null,
            examType: dup.examType,
            chapterId: dup.chapterId,
            attemptId: dup.attemptId,
            title: dup.title,
            questionIds: dup.questionIds || [],
            correctCount: graded.correctCount,
            totalQuestions: graded.totalQuestions,
            usedGemini: Boolean(dup.usedGemini),
            isSubmission: true
          });
          if (nextLock) {
            await db.collection('studentProgress').updateOne(
              { userId: user.userId, recordKey: lockKey },
              { $set: { userId: user.userId, recordKey: lockKey, recordType: 'gemini_lock', chapterId: dup.chapterId, value: nextLock, updatedAt: now } },
              { upsert: true }
            );
          }
        }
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
          const offDateKey = todayKey(graded.submittedAt);
          for (const item of graded.items) {
            if (item.selectedIndex !== null && !item.isCorrect && item.questionSnapshot) {
              const mKey = `mistake:${item.questionId}`;
              const existingM = await db.collection('studentProgress').findOne({ userId: user.userId, recordKey: mKey });
              const prevM = existingM && existingM.value;
              const subId = item.subject || item.questionSnapshot.subject || item.questionSnapshot.subjectId || syntheticFrozen.subjectId || 'general';
              const chId = item.chapter || item.questionSnapshot.chapter || item.questionSnapshot.chapterId || syntheticFrozen.chapterId || 'general';
              const prevHist = Array.isArray(prevM?.revisionHistory) ? prevM.revisionHistory : [];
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
                      sourceMode: syntheticFrozen.examType || 'chapter_test',
                      sourceTitle: syntheticFrozen.title || '',
                      sourceAttemptId: syntheticFrozen.attemptId,
                      revisionHistory: [
                        ...prevHist,
                        { action: 'missed', sourceMode: syntheticFrozen.examType || 'chapter_test', title: syntheticFrozen.title || '', selectedIndex: item.selectedIndex, at: graded.submittedAt.getTime(), dateKey: offDateKey }
                      ].slice(-20)
                    },
                    updatedAt: now
                  }
                },
                { upsert: true }
              );
            }
          }
          if (p.usedParentDoc && syntheticFrozen.chapterId && (syntheticFrozen.examType === 'chapter_test' || syntheticFrozen.examType === 'daily_chapter')) {
            const chKey = `chapter:${syntheticFrozen.chapterId}`;
            const [chMetaDoc, existingChDoc] = await Promise.all([
              db.collection('chapters').findOne({ id: syntheticFrozen.chapterId }, { projection: { parentDocMeta: 1 } }),
              db.collection('studentProgress').findOne({ userId: user.userId, recordKey: chKey })
            ]);
            const expectedCnt = Number(chMetaDoc?.parentDocMeta?.count) || 0;
            const totalSets = Math.max(1, Math.ceil(expectedCnt / 100));
            const batchId = p.parentDocBatchId || chMetaDoc?.parentDocMeta?.docBatchId || 'parent_doc';
            const prevVal = existingChDoc?.value || {};
            const flagPatch = {};
            if (syntheticFrozen.examType === 'chapter_test') {
              flagPatch.chapterTestDone = true;
              flagPatch.parentDocChapterTestDoneFor = batchId;
            } else {
              flagPatch.dailyMcqDone = true;
              if (p.parentDocAllInOne || totalSets === 1) {
                flagPatch.parentDocDailySetsBatch = batchId;
                flagPatch.parentDocCompletedSets = Array.from({ length: totalSets }, (_, i) => i);
                flagPatch.parentDocDailyTestDoneFor = batchId;
              } else if (Number.isInteger(p.parentDocSetIndex)) {
                const prevSets = prevVal.parentDocDailySetsBatch === batchId && Array.isArray(prevVal.parentDocCompletedSets)
                  ? prevVal.parentDocCompletedSets
                  : [];
                const nextSets = [...new Set([...prevSets, p.parentDocSetIndex])].sort((a, b) => a - b);
                flagPatch.parentDocDailySetsBatch = batchId;
                flagPatch.parentDocCompletedSets = nextSets;
                if (Array.from({ length: totalSets }, (_, i) => i).every((idx) => nextSets.includes(idx))) {
                  flagPatch.parentDocDailyTestDoneFor = batchId;
                }
              }
            }
            await db.collection('studentProgress').updateOne(
              { userId: user.userId, recordKey: chKey },
              { $set: { userId: user.userId, recordKey: chKey, recordType: 'chapter_state', chapterId: syntheticFrozen.chapterId, value: { ...prevVal, ...flagPatch, updatedAt: Date.now() }, updatedAt: now } },
              { upsert: true }
            );
          }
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
      const existing = await db.collection('studentProgress').findOne({ userId: user.userId, recordKey: recKey });
      const prev = (existing && existing.value) || {};
      const patch = sanitizeSectionFlags(p);
      await db.collection('studentProgress').updateOne(
        { userId: user.userId, recordKey: recKey },
        {
          $set: {
            userId: user.userId,
            recordKey: recKey,
            recordType: 'chapter_state',
            chapterId: p.chapterId,
            value: { ...prev, ...patch, updatedAt: Date.now() },
            updatedAt: now
          }
        },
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
