'use strict';

const { withAuth, sendJson, sendError, readJsonBody } = require('../lib/http');
const { touchSyncPulse } = require('../lib/db');
const {
  shuffleArray,
  buildProceduralMathVariants,
  buildChapterAutoFillQuestions,
  allocateSelectedChapterQuotas,
  selectQuestionsWithDistribution,
  buildBalancedParentDocSets,
  isParentDocAiUnlocked,
  gradeFrozenExam,
  newAttemptId,
  buildGeminiLockScope,
  computeNextGeminiLock
} = require('../lib/examEngine');
const { generateChapterMcqs, hasAvailableGeminiKey } = require('../lib/gemini');
const { getIstDateParts, evaluateFullSyllabusUnlock } = require('../lib/timetable');

async function verifyAllChaptersCompletedForMock(db, userId) {
  const [chapters, stateDocs, submittedAttempts] = await Promise.all([
    db.collection('chapters').find({}, { projection: { id: 1 } }).toArray(),
    db.collection('studentProgress').find(
      { userId, recordType: 'chapter_state' },
      { projection: { chapterId: 1, recordKey: 1, value: 1 } }
    ).toArray(),
    db.collection('examAttempts').find(
      { userId, status: 'submitted', examType: { $in: ['daily_chapter', 'chapter_test'] } },
      { projection: { examType: 1, chapterId: 1, submittedAt: 1 } }
    ).toArray()
  ]);

  const stateMap = {};
  for (const doc of stateDocs) {
    const chId = doc.chapterId || (String(doc.recordKey || '').startsWith('chapter:') ? String(doc.recordKey).slice(8) : '');
    if (chId && doc.value) stateMap[chId] = doc.value;
  }
  const dailyDoneSet = new Set();
  const chapterTestDoneSet = new Set();
  for (const att of submittedAttempts) {
    if (!att.chapterId) continue;
    const st = stateMap[att.chapterId] || {};
    const subMs = att.submittedAt ? new Date(att.submittedAt).getTime() : 0;
    if (att.examType === 'daily_chapter') {
      const rst = Number(st.dailyMcqResetAt || 0);
      if (subMs > rst || st.dailyMcqDone !== false) dailyDoneSet.add(att.chapterId);
    } else if (att.examType === 'chapter_test') {
      const rst = Number(st.chapterTestResetAt || 0);
      if (subMs > rst || st.chapterTestDone !== false) chapterTestDoneSet.add(att.chapterId);
    }
  }
  return evaluateFullSyllabusUnlock(chapters, stateMap, dailyDoneSet, chapterTestDoneSet);
}

function todayKey(date = new Date()) {
  return getIstDateParts(new Date(date)).dateKey;
}

function tomorrowKey(date = new Date()) {
  return getIstDateParts(new Date(new Date(date).getTime() + 86400000)).dateKey;
}

async function getStudentSettings(db, userId) {
  const doc = await db.collection('studentProgress').findOne({ userId, recordKey: 'settings' });
  return {
    studentName: 'Ali Raja',
    examTitle: 'JMI Class 9 Entrance 2027',
    dailyQuestionGoal: 20,
    dailyMinutesGoal: 45,
    examTotalQuestions: 100,
    examDurationMinutes: 120,
    marksPerQuestion: 1,
    excessiveTimeThresholdSec: 105,
    ...(doc && doc.value ? doc.value : {}),
    negativeMarking: false,
    negativeMarkValue: 0
  };
}

async function applySubmissionEffects(db, userId, examRecord, graded) {
  const now = new Date();
  const dateKey = todayKey(graded.submittedAt);

  // 1. Update daily study log
  const logKey = `study_log:${dateKey}`;
  const existingLog = await db.collection('studentProgress').findOne({ userId, recordKey: logKey });
  const prevLog = (existingLog && existingLog.value) || {
    dateKey,
    seconds: 0,
    questionsPracticed: 0,
    mockTestsCompleted: 0,
    chapterTestsCompleted: 0,
    updatedAt: Date.now()
  };
  const nextLog = {
    ...prevLog,
    seconds: prevLog.seconds + Math.max(0, Math.round(graded.timeUsedSec || 0)),
    questionsPracticed: prevLog.questionsPracticed + (graded.attemptedCount || 0),
    mockTestsCompleted: prevLog.mockTestsCompleted + (examRecord.examType === 'mock_exam' ? 1 : 0),
    chapterTestsCompleted: (prevLog.chapterTestsCompleted || 0) + (examRecord.examType === 'chapter_test' || examRecord.examType === 'daily_chapter' ? 1 : 0),
    updatedAt: Date.now()
  };
  await db.collection('studentProgress').updateOne(
    { userId, recordKey: logKey },
    { $set: { userId, recordKey: logKey, recordType: 'study_log', value: nextLog, updatedAt: now } },
    { upsert: true }
  );

  // 2. Save incorrect questions to Mistake Notebook & auto-mark retried correct ones as revised
  const correctQIds = [];
  for (const item of graded.items) {
    if (item.selectedIndex !== null && item.isCorrect && item.questionId) {
      correctQIds.push(item.questionId);
    }
    if (item.selectedIndex !== null && !item.isCorrect && item.questionSnapshot) {
      const mKey = `mistake:${item.questionId}`;
      const existingM = await db.collection('studentProgress').findOne({ userId, recordKey: mKey });
      const prevM = existingM && existingM.value;
      const subId = item.subject || item.questionSnapshot.subject || item.questionSnapshot.subjectId || examRecord.subjectId || 'general';
      const chId = item.chapter || item.questionSnapshot.chapter || item.questionSnapshot.chapterId || examRecord.chapterId || 'general';
      const prevHist = Array.isArray(prevM?.revisionHistory) ? prevM.revisionHistory : [];
      const histEvent = {
        action: 'missed',
        sourceMode: examRecord.examType || 'chapter_test',
        title: examRecord.title || '',
        selectedIndex: item.selectedIndex,
        at: graded.submittedAt.getTime(),
        dateKey
      };
      const entry = {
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
        lastAttemptDate: dateKey,
        lastAttemptAt: graded.submittedAt.getTime(),
        wrongCount: (prevM ? prevM.wrongCount : 0) + 1,
        revised: false,
        revisedAt: null,
        revisedSuccessCount: prevM ? (prevM.revisedSuccessCount || 0) : 0,
        aiRemediation: prevM ? prevM.aiRemediation : null,
        sourceMode: examRecord.examType || prevM?.sourceMode || 'chapter_test',
        sourceTitle: examRecord.title || prevM?.sourceTitle || '',
        sourceAttemptId: examRecord.attemptId || prevM?.sourceAttemptId || null,
        revisionHistory: [...prevHist, histEvent].slice(-20)
      };
      await db.collection('studentProgress').updateOne(
        { userId, recordKey: mKey },
        {
          $set: {
            userId,
            recordKey: mKey,
            recordType: 'mistake',
            chapterId: chId,
            subjectId: subId,
            value: entry,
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
          'value.lastAttemptDate': dateKey,
          'value.lastAttemptAt': revTs,
          updatedAt: now
        },
        $inc: { 'value.revisedSuccessCount': 1 }
      }
    );
  }

  // 3. Independently update chapter section completion for daily_chapter / chapter_test
  if (examRecord.chapterId && (examRecord.examType === 'daily_chapter' || examRecord.examType === 'chapter_test')) {
    const chKey = `chapter:${examRecord.chapterId}`;
    const existingCh = await db.collection('studentProgress').findOne({ userId, recordKey: chKey });
    const prevCh = (existingCh && existingCh.value) || {};
    const flagUpdate = examRecord.examType === 'daily_chapter'
      ? { dailyMcqDone: true }
      : { chapterTestDone: true };

    if (examRecord.usedParentDoc) {
      const chMetaDoc = await db.collection('chapters').findOne(
        { id: examRecord.chapterId },
        { projection: { parentDocMeta: 1 } }
      );
      const expectedDocCount = Number(chMetaDoc?.parentDocMeta?.count) || 0;
      const totalSets = Math.max(1, Math.ceil(expectedDocCount / 100));
      const batchId = examRecord.parentDocBatchId || chMetaDoc?.parentDocMeta?.docBatchId || 'parent_doc';
      if (examRecord.examType === 'chapter_test') {
        flagUpdate.parentDocChapterTestDoneFor = batchId;
      } else {
        if (examRecord.parentDocAllInOne || totalSets === 1) {
          flagUpdate.parentDocDailySetsBatch = batchId;
          flagUpdate.parentDocCompletedSets = Array.from({ length: totalSets }, (_, i) => i);
          flagUpdate.parentDocDailyTestDoneFor = batchId;
        } else if (Number.isInteger(examRecord.parentDocSetIndex)) {
          const prevSets = prevCh.parentDocDailySetsBatch === batchId && Array.isArray(prevCh.parentDocCompletedSets)
            ? prevCh.parentDocCompletedSets
            : [];
          const nextSets = [...new Set([...prevSets, examRecord.parentDocSetIndex])].sort((a, b) => a - b);
          flagUpdate.parentDocDailySetsBatch = batchId;
          flagUpdate.parentDocCompletedSets = nextSets;
          const allDone = Array.from({ length: totalSets }, (_, i) => i).every((idx) => nextSets.includes(idx));
          if (allDone) flagUpdate.parentDocDailyTestDoneFor = batchId;
        }
      }
    }

    await db.collection('studentProgress').updateOne(
      { userId, recordKey: chKey },
      {
        $set: {
          userId,
          recordKey: chKey,
          recordType: 'chapter_state',
          chapterId: examRecord.chapterId,
          subjectId: examRecord.subjectId || null,
          value: { ...prevCh, ...flagUpdate, updatedAt: Date.now() },
          updatedAt: now
        }
      },
      { upsert: true }
    );
  }

  // 3b. Update Gemini 100%-mastery lock state for daily_chapter / chapter_test (not for Parent Doc papers)
  const lockScope = examRecord.usedParentDoc ? null : buildGeminiLockScope(examRecord.examType, examRecord.chapterId);
  if (lockScope) {
    const lockRecKey = `gemini_lock:${lockScope}`;
    const existingLockDoc = await db.collection('studentProgress').findOne({ userId, recordKey: lockRecKey });
    const nextLock = computeNextGeminiLock({
      prevLock: existingLockDoc?.value || null,
      examType: examRecord.examType,
      chapterId: examRecord.chapterId,
      attemptId: examRecord.attemptId,
      title: examRecord.title,
      questionIds: examRecord.questionIds || (graded.items || []).map((i) => i.questionId),
      correctCount: graded.correctCount,
      totalQuestions: graded.totalQuestions,
      usedGemini: Boolean(examRecord.usedGemini),
      isSubmission: true
    });
    if (nextLock) {
      await db.collection('studentProgress').updateOne(
        { userId, recordKey: lockRecKey },
        {
          $set: {
            userId,
            recordKey: lockRecKey,
            recordType: 'gemini_lock',
            chapterId: examRecord.chapterId,
            value: nextLock,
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
          'value.lastAttemptDate': dateKey,
          'value.lastAttemptAt': revTs,
          updatedAt: now
        },
        $inc: { 'value.revisedSuccessCount': 1 }
      }
    );
  }

  // 3c. Mark Parent Assigned Test complete if linked
  if (examRecord.examType === 'parent_assigned_test' && examRecord.assignedTestId) {
    const tKey = `assigned_test:${examRecord.assignedTestId}`;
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
              lastAttemptId: examRecord.attemptId,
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

  // 3d. Auto-Pilot: Re-assign weak chapters to Tomorrow when Parent enables autoReassignEnabled
  if (examRecord.chapterId && graded.totalQuestions >= 3) {
    const settingsDoc = await db.collection('studentProgress').findOne({ userId, recordKey: 'settings' });
    const cfg = settingsDoc?.value || {};
    const threshold = Math.min(90, Math.max(20, Number(cfg.autoReassignThreshold) || 60));
    if (cfg.autoReassignEnabled && Number(graded.percentage) < threshold) {
      const tKey = tomorrowKey(now);
      const existingPlan = await db.collection('studyPlans').findOne({ userId, dateKey: tKey });
      const prevIds = Array.isArray(existingPlan?.targetChapterIds) ? existingPlan.targetChapterIds : [];
      if (!prevIds.includes(examRecord.chapterId)) {
        const nextIds = [...prevIds, examRecord.chapterId].slice(0, 8);
        await db.collection('studyPlans').updateOne(
          { userId, dateKey: tKey },
          {
            $set: {
              planId: `plan_${userId}_${tKey}`,
              userId,
              dateKey: tKey,
              targetChapterIds: nextIds,
              focusNote: existingPlan?.focusNote || `Auto-Revision added (score < ${threshold}%)`,
              dailyQuestionTarget: existingPlan?.dailyQuestionTarget || cfg.dailyQuestionGoal || 20,
              dailyMinutesTarget: existingPlan?.dailyMinutesTarget || cfg.dailyMinutesGoal || 45,
              assignedBy: 'Auto-Pilot',
              updatedAt: now
            }
          },
          { upsert: true }
        );
      }
    }
  }

  // 4. Award milestone achievements safely
  const totalSubmitted = await db.collection('examAttempts').countDocuments({ userId, status: 'submitted' });
  const unlock = async (key, title, description) => {
    await db.collection('achievements').updateOne(
      { userId, key },
      {
        $setOnInsert: {
          achievementId: `ach_${key}_${userId}`,
          userId,
          key,
          title,
          description,
          unlockedAt: now
        }
      },
      { upsert: true }
    );
  };
  if (totalSubmitted >= 1) await unlock('first_exam', 'First Exam Complete', 'Completed your first scored assessment on ALI RAJA.');
  if (graded.percentage >= 80) await unlock('high_scorer_80', '80%+ Scholar', 'Scored 80% or higher in an examination.');
  if (examRecord.examType === 'mock_exam') await unlock('mock_warrior', 'JMI Mock Contender', 'Completed a full JMI Class 9 Mock Examination.');
}

module.exports = withAuth(async function handler(req, res) {
  const { db, user } = req.auth;
  const action = String((req.query && req.query.action) || '');

  if (req.method === 'GET') {
    const attemptId = String((req.query && req.query.attemptId) || '').trim();
    if (!attemptId) return sendError(res, 400, 'attemptId is required.', 'BAD_REQUEST');
    const exam = await db.collection('examAttempts').findOne({ attemptId, userId: user.userId });
    if (!exam) return sendError(res, 404, 'Examination not found.', 'NOT_FOUND');
    return sendJson(res, 200, { ok: true, exam });
  }

  if (req.method !== 'POST') {
    return sendError(res, 405, 'Method not allowed', 'METHOD_NOT_ALLOWED');
  }

  if (user.role !== 'student') {
    return sendError(res, 403, 'Examinations can only be started and submitted by the student account.', 'FORBIDDEN');
  }

  const body = await readJsonBody(req);

  if (action === 'prepare') {
    const examType = String(body.examType || 'mock_exam').trim();
    const chapterId = body.chapterId ? String(body.chapterId).trim() : null;
    const settings = await getStudentSettings(db, user.userId);
    const hasGemini = await hasAvailableGeminiKey(db);
    const useGemini = Boolean(body.useGemini) && hasGemini;

    const recentAttempts = await db.collection('examAttempts')
      .find({ userId: user.userId, status: 'submitted' })
      .sort({ submittedAt: -1 })
      .limit(10)
      .toArray();
    const recentIds = new Set();
    for (const att of recentAttempts) {
      for (const qId of (att.questionIds || [])) recentIds.add(qId);
    }

    let selectedQuestions = [];
    let durationSec = 120 * 60;
    let title = 'Full JMI Class 9 Mock Examination';
    let subjectId = null;
    let chapterIds = [];
    let questionLimitSec = null;
    let lockAnswerOnSelect = false;
    let usedGeminiPaper = Boolean(useGemini || body.usedGemini);
    let usedParentDocPaper = false;
    let parentDocBatchId = null;
    let parentDocSetIndex = null;
    let parentDocAllInOne = false;
    const retakeFromAttemptId = body.retakeFromAttemptId ? String(body.retakeFromAttemptId).trim() : null;

    if (retakeFromAttemptId) {
      const sourceExam = await db.collection('examAttempts').findOne({
        userId: user.userId,
        $or: [{ attemptId: retakeFromAttemptId }, { clientAttemptId: retakeFromAttemptId }]
      });
      if ((sourceExam?.examType || examType) === 'mock_exam') {
        const mockUnlock = await verifyAllChaptersCompletedForMock(db, user.userId);
        if (mockUnlock.locked) {
          return sendError(
            res,
            403,
            `Full JMI Mock Test is locked until all ${mockUnlock.totalChapters} chapters are completed (${mockUnlock.completedChapters}/${mockUnlock.totalChapters} done).`,
            'SYLLABUS_INCOMPLETE'
          );
        }
      }
      let snap = Array.isArray(sourceExam?.questionsSnapshot) && sourceExam.questionsSnapshot.length > 0
        ? sourceExam.questionsSnapshot
        : (Array.isArray(sourceExam?.items) ? sourceExam.items.map((it) => it.questionSnapshot).filter(Boolean) : []);
      if (snap.length === 0 && Array.isArray(sourceExam?.questionIds) && sourceExam.questionIds.length > 0) {
        snap = await db.collection('questions').find({ id: { $in: sourceExam.questionIds } }).toArray();
      }
      if (snap.length === 0) {
        return sendError(res, 404, 'Original test questions could not be found for retake.', 'RETAKE_NOT_FOUND');
      }
      selectedQuestions = snap;
      subjectId = sourceExam.subjectId || null;
      chapterIds = sourceExam.chapterIds || (sourceExam.chapterId ? [sourceExam.chapterId] : []);
      questionLimitSec = Number(sourceExam.questionLimitSec) || 70;
      durationSec = selectedQuestions.length * questionLimitSec;
      lockAnswerOnSelect = sourceExam.lockAnswerOnSelect !== false;
      const baseTitle = String(sourceExam.title || 'Saved Examination').replace(/\s*\(Retake\)\s*$/i, '').trim();
      title = `${baseTitle} (Retake)`;
      usedGeminiPaper = Boolean(sourceExam.usedGemini);
    } else if (examType === 'selected_chapters') {
      chapterIds = [...new Set((Array.isArray(body.chapterIds) ? body.chapterIds : [])
        .map((id) => String(id || '').trim())
        .filter(Boolean))];
      if (chapterIds.length === 0 || chapterIds.length > 20) {
        return sendError(res, 400, 'Select between 1 and 20 chapters.', 'INVALID_CHAPTER_SELECTION');
      }
      const difficultyMode = String(body.difficultyMode || 'Mixed');
      if (!['Mixed', 'Easy', 'Moderate', 'Hard'].includes(difficultyMode)) {
        return sendError(res, 400, 'Choose Mixed, Easy, Moderate, or Hard mode.', 'INVALID_DIFFICULTY_MODE');
      }
      const questionIds = [...new Set((Array.isArray(body.questionIds) ? body.questionIds : [])
        .map((id) => String(id || '').trim())
        .filter(Boolean))];
      if (questionIds.length !== 25) {
        return sendError(res, 400, 'Generate exactly 25 questions before preparing the exam.', 'INCOMPLETE_AI_PAPER');
      }

      const chaptersById = await db.collection('chapters').find({ id: { $in: chapterIds } }).toArray();
      if (chaptersById.length !== chapterIds.length) {
        return sendError(res, 400, 'One or more selected chapters are invalid.', 'INVALID_CHAPTER_SELECTION');
      }
      const chapterOrder = new Map(chapterIds.map((id, index) => [id, index]));
      const selectedChapters = chaptersById.sort((a, b) => chapterOrder.get(a.id) - chapterOrder.get(b.id));
      const missingPdfChapters = selectedChapters.filter((ch) => !ch.ncertPdf || !ch.ncertPdf.uploadId);
      if (missingPdfChapters.length > 0) {
        return sendError(
          res,
          400,
          `NCERT Book PDF upload nahi hai: ${missingPdfChapters.map((c) => c.title).join(', ')}. Pehle Parent Portal se NCERT Book PDF upload karein.`,
          'NCERT_PDF_REQUIRED'
        );
      }
      const paperQuestions = await db.collection('questions').find({
        id: { $in: questionIds },
        chapterId: { $in: chapterIds },
        createdBy: user.userId,
        isAIGenerated: true,
        verified: true
      }).toArray();
      if (paperQuestions.length !== 25) {
        return sendError(res, 400, 'Some generated questions are missing or do not belong to this student. Generate the paper again.', 'INVALID_AI_PAPER');
      }

      const baseCount = Math.floor(25 / selectedChapters.length);
      const remainder = 25 % selectedChapters.length;
      const targetCounts = selectedChapters.map((_chapter, index) => baseCount + (index < remainder ? 1 : 0));
      const perChapterQuotas = allocateSelectedChapterQuotas(targetCounts, difficultyMode);

      for (const [index, chapter] of selectedChapters.entries()) {
        const chapterQuestions = paperQuestions.filter((question) => question.chapterId === chapter.id);
        const remainingQuotas = { ...perChapterQuotas[index] };
        for (const question of chapterQuestions) {
          const difficulty = question.difficulty === 'Difficult' ? 'Hard' : question.difficulty;
          if (!Object.prototype.hasOwnProperty.call(remainingQuotas, difficulty) || remainingQuotas[difficulty] <= 0) {
            return sendError(res, 400, `The generated paper has an invalid difficulty mix for ${chapter.title}. Generate it again.`, 'INVALID_AI_PAPER');
          }
          remainingQuotas[difficulty]--;
        }
        if (Object.values(remainingQuotas).some((count) => count !== 0)) {
          return sendError(res, 400, `The generated paper is incomplete for ${chapter.title}. Generate it again.`, 'INVALID_AI_PAPER');
        }
      }

      selectedQuestions = shuffleArray(paperQuestions);
      chapterIds = selectedChapters.map((chapter) => chapter.id);
      questionLimitSec = 70;
      durationSec = 25 * 70;
      lockAnswerOnSelect = true;
      title = `Selected Chapters (${difficultyMode}) Exam — ${selectedChapters.length} Chapter${selectedChapters.length === 1 ? '' : 's'}`;
    } else if (examType === 'daily_chapter' || examType === 'chapter_test') {
      if (!chapterId) return sendError(res, 400, 'chapterId is required.', 'BAD_REQUEST');
      const chapter = await db.collection('chapters').findOne({ id: chapterId });
      if (!chapter) return sendError(res, 404, 'Chapter not found.', 'NOT_FOUND');

      const parentDocQuestions = await db.collection('questions').find({
        chapterId,
        isParentDoc: true,
        disabledByParent: { $ne: true }
      }).toArray();
      const hasParentDoc = parentDocQuestions.length > 0;

      if (!hasParentDoc && (!chapter.ncertPdf || !chapter.ncertPdf.uploadId)) {
        return sendError(
          res,
          400,
          `NCERT Book PDF upload nahi hai ("${chapter.title}"). Pehle Parent Portal se NCERT Book PDF upload karein.`,
          'NCERT_PDF_REQUIRED'
        );
      }
      const section = await db.collection('subjects').findOne({ id: chapter.subjectId });
      subjectId = chapter.subjectId;

      if (hasParentDoc) {
        const chStateDoc = await db.collection('studentProgress').findOne({
          userId: user.userId,
          recordKey: `chapter:${chapterId}`
        });
        const stVal = chStateDoc?.value || {};
        const docBatchId = chapter.parentDocMeta?.docBatchId || parentDocQuestions[0]?.docBatchId || 'parent_doc';
        const sets = buildBalancedParentDocSets(parentDocQuestions, 100);
        const totalSets = Math.max(1, sets.length);
        const isParentDocUnlocked = isParentDocAiUnlocked(stVal, docBatchId, totalSets);

        if (!isParentDocUnlocked || body.useParentDoc === true) {
          usedParentDocPaper = true;
          parentDocBatchId = docBatchId;
          usedGeminiPaper = false;
          questionLimitSec = 70;
          lockAnswerOnSelect = true;

          if (examType === 'daily_chapter') {
            if (body.parentDocAllInOne === true || totalSets === 1) {
              selectedQuestions = shuffleArray(parentDocQuestions);
              parentDocAllInOne = true;
              title = `Daily MCQ Exam (${selectedQuestions.length} Qs) — ${chapter.title}`;
            } else {
              const reqSetIdx = Number(body.parentDocSetIndex);
              const doneArr = stVal.parentDocDailySetsBatch === docBatchId && Array.isArray(stVal.parentDocCompletedSets)
                ? stVal.parentDocCompletedSets
                : [];
              const firstPending = sets.find((s) => !doneArr.includes(s.setIndex))?.setIndex || 0;
              const chosenIdx = Number.isInteger(reqSetIdx) && reqSetIdx >= 0 && reqSetIdx < sets.length ? reqSetIdx : firstPending;
              const chosenSet = sets[chosenIdx] || sets[0];
              selectedQuestions = shuffleArray(chosenSet.questions);
              parentDocSetIndex = chosenSet.setIndex;
              title = `Daily MCQ Set ${chosenSet.setIndex + 1}/${sets.length} (Q${chosenSet.startNum}–${chosenSet.endNum}) — ${chapter.title}`;
            }
          } else {
            const reqDiff = String(body.difficulty || '').trim();
            if (['Easy', 'Moderate', 'Hard'].includes(reqDiff)) {
              const diffPool = parentDocQuestions.filter((q) => {
                const d = q.difficulty === 'Difficult' ? 'Hard' : (q.difficulty || 'Moderate');
                return d === reqDiff;
              });
              selectedQuestions = shuffleArray(diffPool.length > 0 ? diffPool : parentDocQuestions);
              title = `Chapter Test • ${reqDiff} (${selectedQuestions.length} Qs) — ${chapter.title}`;
            } else {
              const desired = [25, 50, 100].includes(Number(body.questionCount)) ? Number(body.questionCount) : 25;
              const targetCount = Math.min(parentDocQuestions.length, desired);
              const dist = {
                Easy: Math.round(targetCount * 0.4),
                Moderate: Math.round(targetCount * 0.4),
                Hard: targetCount - Math.round(targetCount * 0.4) - Math.round(targetCount * 0.4)
              };
              selectedQuestions = selectQuestionsWithDistribution(parentDocQuestions, targetCount, dist, recentIds);
              if (selectedQuestions.length === 0) selectedQuestions = shuffleArray(parentDocQuestions).slice(0, targetCount);
              title = `Chapter Test (${selectedQuestions.length} Qs) — ${chapter.title}`;
            }
          }
          durationSec = selectedQuestions.length * 70;
        }
      }

      if (selectedQuestions.length === 0) {
        const targetCount = examType === 'daily_chapter'
          ? 100
          : ([25, 50, 100].includes(Number(body.questionCount)) ? Number(body.questionCount) : 25);

        if (settings.strictStudyOrder) {
          const chDoc = await db.collection('studentProgress').findOne({
            userId: user.userId,
            recordKey: `chapter:${chapterId}`
          });
          const st = chDoc?.value || {};
          const hasVideo = st.watchedVideos && Object.values(st.watchedVideos).some(Boolean);
          const hasNotes = Boolean(st.aiNotesDone || st.notesRead);
          if (!hasVideo && !hasNotes) {
            return sendError(
              res,
              403,
              `Parent Strict Rule Active: "${chapter.title}" ka Test dene se pehle kam se kam Chapter Video dekhein ya AI Notes complete karein.`,
              'STRICT_STUDY_ORDER'
            );
          }
        }

        const scopeKey = buildGeminiLockScope(examType, chapterId);
        const existingLockDoc = scopeKey
          ? await db.collection('studentProgress').findOne({ userId: user.userId, recordKey: `gemini_lock:${scopeKey}` })
          : null;
        const activeLock = existingLockDoc?.value?.locked ? existingLockDoc.value : null;
        const lockedIds = Array.isArray(activeLock?.questionIds) ? activeLock.questionIds : [];

        if (activeLock && lockedIds.length > 0) {
          if (usedGeminiPaper && !body.useLockedPaper) {
            return sendError(
              res,
              409,
              `Mastery Lock Active: Pehle current ${activeLock.totalQuestions} questions ko 100% (${activeLock.totalQuestions}/${activeLock.totalQuestions}) sahi karein (Last score: ${activeLock.lastCorrectCount}/${activeLock.totalQuestions}). Tabhi naye Gemini questions generate honge!`,
              'MASTERY_LOCK_ACTIVE'
            );
          }
          const lockedQuestions = await db.collection('questions').find({ id: { $in: lockedIds } }).toArray();
          const qMap = new Map(lockedQuestions.map((q) => [q.id, q]));
          const orderedLocked = lockedIds.map((id) => qMap.get(id)).filter(Boolean);
          if (orderedLocked.length > 0) {
            selectedQuestions = orderedLocked;
            questionLimitSec = 70;
            durationSec = selectedQuestions.length * 70;
            lockAnswerOnSelect = true;
            title = examType === 'daily_chapter'
              ? `Daily Chapter Exam — ${chapter.title} (Retake)`
              : `Chapter Test (${selectedQuestions.length} Qs) — ${chapter.title} (Retake)`;
            usedGeminiPaper = true;
          }
        }

        if (selectedQuestions.length === 0) {
          // Adaptive distribution for chapter_test based on student history in this chapter
          let distribution = {
            Easy: Math.round(targetCount * 0.4),
            Moderate: Math.round(targetCount * 0.4),
            Hard: targetCount - Math.round(targetCount * 0.4) - Math.round(targetCount * 0.4)
          };
          if (examType === 'chapter_test') {
            const prevChapterTests = recentAttempts.filter((a) => a.chapterId === chapterId);
            const avgPct = prevChapterTests.length > 0
              ? prevChapterTests.reduce((sum, a) => sum + (a.percentage || 0), 0) / prevChapterTests.length
              : 60;
            if (avgPct >= 80) {
              distribution = {
                Easy: Math.round(targetCount * 0.2),
                Moderate: Math.round(targetCount * 0.45),
                Hard: targetCount - Math.round(targetCount * 0.2) - Math.round(targetCount * 0.45)
              };
            } else if (avgPct < 55) {
              distribution = {
                Easy: Math.round(targetCount * 0.5),
                Moderate: Math.round(targetCount * 0.35),
                Hard: targetCount - Math.round(targetCount * 0.5) - Math.round(targetCount * 0.35)
              };
            }
          }

          const providedIds = [...new Set((Array.isArray(body.questionIds) ? body.questionIds : [])
            .map((id) => String(id || '').trim())
            .filter(Boolean))];
          let providedQuestions = [];
          if (providedIds.length > 0) {
            providedQuestions = await db.collection('questions').find({
              id: { $in: providedIds },
              chapterId,
              disabledByParent: { $ne: true }
            }).toArray();
          }

          if (providedQuestions.length >= targetCount) {
            selectedQuestions = shuffleArray(providedQuestions).slice(0, targetCount);
          } else {
            let pool = await db.collection('questions').find({ chapterId, disabledByParent: { $ne: true } }).toArray();
            if (providedQuestions.length > 0) {
              const provSet = new Set(providedQuestions.map((q) => q.id));
              pool = [...providedQuestions, ...pool.filter((q) => !provSet.has(q.id))];
            }

            let geminiErr = null;
            if (useGemini) {
              try {
                const chapterMistakes = await db.collection('studentProgress')
                  .find({ userId: user.userId, recordType: 'mistake', chapterId })
                  .toArray();
                const weakTopics = chapterMistakes.map((m) => m.value && m.value.topic).filter(Boolean);
                const freshNeeded = Math.min(25, Math.max(1, targetCount - providedQuestions.length));
                const fresh = await generateChapterMcqs({
                  db,
                  userId: user.userId,
                  role: user.role,
                  section,
                  chapter,
                  count: freshNeeded,
                  distribution: targetCount <= 25 ? distribution : null,
                  avoidQuestions: pool.slice(0, 50).map((q) => q.question),
                  targetTopics: weakTopics
                });
                pool = [...fresh, ...pool];
                usedGeminiPaper = true;
              } catch (err) {
                geminiErr = err;
              }
            }

            if (pool.length < targetCount) {
              const [aiNotesDoc, glossaryDocs] = await Promise.all([
                db.collection('aiContent').findOne({ chapterId, type: 'notes' }),
                db.collection('vocabulary').find({ chapterId }).toArray()
              ]);
              const existingNorms = new Set(pool.map((q) => String(q.question || '').trim().toLowerCase()));
              const autoFilled = buildChapterAutoFillQuestions({
                chapter,
                aiNotes: aiNotesDoc,
                glossary: glossaryDocs,
                countNeeded: targetCount - pool.length,
                existingNorms
              });
              pool = [...pool, ...autoFilled];
            }

            if (pool.length === 0 && geminiErr) {
              throw geminiErr;
            }

            selectedQuestions = selectQuestionsWithDistribution(pool, targetCount, distribution, recentIds);
          }

          questionLimitSec = 70;
          durationSec = selectedQuestions.length * 70;
          lockAnswerOnSelect = true;
          title = examType === 'daily_chapter'
            ? `Daily Chapter Exam — ${chapter.title}`
            : `Chapter Test (${selectedQuestions.length} Qs) — ${chapter.title}`;
        }
      }
    } else if (examType === 'pyq_paper') {
      const rawYear = body.pyqYear ?? body.year;
      const isAllYears = String(rawYear || '').toLowerCase() === 'all';
      const pyqYear = isAllYears ? null : Number(rawYear);
      if (!isAllYears && (!Number.isInteger(pyqYear) || pyqYear < 2016 || pyqYear > 2026)) {
        return sendError(res, 400, 'Select a valid PYQ year between 2016 and 2026.', 'BAD_REQUEST');
      }
      const syllabusSubjectId = body.syllabusSubjectId ? String(body.syllabusSubjectId).trim() : '';
      const syllabusChapterId = body.syllabusChapterId ? String(body.syllabusChapterId).trim() : '';
      const syllabusTrack = body.syllabusTrack ? String(body.syllabusTrack).trim() : '';
      const pyqChapterId = isAllYears ? 'pyq-all' : `pyq-${pyqYear}`;

      const providedIds = [...new Set((Array.isArray(body.questionIds) ? body.questionIds : [])
        .map((id) => String(id || '').trim())
        .filter(Boolean))];
      const queryFilter = isAllYears ? { isPyq: true } : { chapterId: pyqChapterId };
      if (syllabusSubjectId) queryFilter.syllabusSubjectId = syllabusSubjectId;
      if (syllabusChapterId) queryFilter.syllabusChapterId = syllabusChapterId;
      if (syllabusTrack) queryFilter.syllabusTrack = syllabusTrack;

      let pool = [];
      if (providedIds.length > 0) {
        pool = await db.collection('questions').find({ id: { $in: providedIds }, ...(isAllYears ? { isPyq: true } : { chapterId: pyqChapterId }) }).toArray();
      }
      if (pool.length === 0) {
        pool = await db.collection('questions').find(queryFilter).toArray();
      }
      if (pool.length === 0) {
        return sendError(res, 400, isAllYears ? 'No PYQ JSON questions found for selected syllabus filter.' : `JMI ${pyqYear} Question Paper JSON upload nahi hai. Pehle Parent Portal se PYQ JSON upload karein.`, 'EMPTY_BANK');
      }

      const orderedPool = [...pool].sort((a, b) => (Number(a.pyqYear) || 0) - (Number(b.pyqYear) || 0) || (Number(a.questionNumber) || 999) - (Number(b.questionNumber) || 999));
      const wantAll = body.questionCount === 'all' || Number(body.questionCount) >= orderedPool.length;
      const targetCount = wantAll ? orderedPool.length : Math.min(orderedPool.length, Math.max(1, Number(body.questionCount) || orderedPool.length));
      selectedQuestions = body.preserveOrder === false ? shuffleArray(orderedPool).slice(0, targetCount) : orderedPool.slice(0, targetCount);
      subjectId = syllabusSubjectId || 'pyq';
      chapterIds = syllabusChapterId ? [syllabusChapterId] : [pyqChapterId];
      questionLimitSec = 70;
      durationSec = selectedQuestions.length * 70;
      lockAnswerOnSelect = true;
      const scopeTag = body.filterLabel ? ` • ${String(body.filterLabel).trim().slice(0, 60)}` : '';
      title = isAllYears
        ? `JMI PYQ Practice${scopeTag} (${selectedQuestions.length} Qs)`
        : `JMI Previous Year Paper (${pyqYear})${scopeTag} — ${selectedQuestions.length} Qs`;
    } else if (examType === 'parent_assigned_test') {
      const assignedTestId = body.assignedTestId ? String(body.assignedTestId).trim() : null;
      let testSpec = null;
      if (assignedTestId) {
        const doc = await db.collection('studentProgress').findOne({
          userId: user.userId,
          recordKey: `assigned_test:${assignedTestId}`
        });
        testSpec = doc?.value || null;
      }
      chapterIds = [...new Set((Array.isArray(testSpec?.chapterIds) ? testSpec.chapterIds : (Array.isArray(body.chapterIds) ? body.chapterIds : []))
        .map((id) => String(id || '').trim())
        .filter(Boolean))];
      if (chapterIds.length === 0) {
        return sendError(res, 400, 'No chapters specified for Parent Assigned Test.', 'BAD_REQUEST');
      }
      const customQuestions = Array.isArray(testSpec?.customQuestions) ? testSpec.customQuestions : [];
      if (customQuestions.length > 0) {
        selectedQuestions = customQuestions.slice(0, 400);
        chapterIds = [...new Set([...chapterIds, ...selectedQuestions.map((q) => q.chapterId || q.chapter).filter(Boolean)])];
        questionLimitSec = 70;
        durationSec = selectedQuestions.length * 70;
        lockAnswerOnSelect = true;
        title = testSpec?.title || `Parent Assigned Test — ${selectedQuestions.length} Qs`;
      } else {
        const targetCount = Math.min(100, Math.max(5, Number(testSpec?.questionCount || body.questionCount || 25)));
        const difficultyMode = String(testSpec?.difficultyMode || body.difficultyMode || 'Mixed');
        const mistakesOnly = Boolean(testSpec?.mistakesOnly ?? body.mistakesOnly);

        let pool = [];
        if (mistakesOnly) {
          const mDocs = await db.collection('studentProgress').find({
            userId: user.userId,
            recordType: 'mistake',
            chapterId: { $in: chapterIds }
          }).toArray();
          const mistakeQIds = mDocs.map((d) => d.value?.questionId).filter(Boolean);
          if (mistakeQIds.length > 0) {
            pool = await db.collection('questions').find({ id: { $in: mistakeQIds } }).toArray();
          }
          // Also bundle history questions from selected chapters when requested
          if (testSpec?.includeHistory && pool.length < targetCount) {
            const histAttempts = await db.collection('studentProgress').find({
              userId: user.userId,
              recordType: 'attempt',
              chapterId: { $in: chapterIds }
            }).limit(200).toArray();
            const histIds = [...new Set(histAttempts.map((a) => a.value?.questionId).filter(Boolean))];
            if (histIds.length > 0) {
              const seenH = new Set(pool.map((q) => q.id));
              const histQs = await db.collection('questions').find({ id: { $in: histIds }, disabledByParent: { $ne: true } }).toArray();
              pool = [...pool, ...histQs.filter((q) => !seenH.has(q.id))];
            }
          }
        }
        if (pool.length < targetCount) {
          const chQs = await db.collection('questions').find({ chapterId: { $in: chapterIds }, disabledByParent: { $ne: true } }).toArray();
          const seen = new Set(pool.map((q) => q.id));
          pool = [...pool, ...chQs.filter((q) => !seen.has(q.id))];
        }
        if (pool.length === 0) {
          return sendError(res, 400, 'No questions available yet in selected chapters.', 'EMPTY_BANK');
        }
        const dist = difficultyMode === 'Mixed'
          ? null
          : {
              Easy: difficultyMode === 'Easy' ? targetCount : 0,
              Moderate: difficultyMode === 'Moderate' ? targetCount : 0,
              Hard: difficultyMode === 'Hard' ? targetCount : 0
            };
        selectedQuestions = selectQuestionsWithDistribution(pool, Math.min(targetCount, pool.length), dist, recentIds);
        if (selectedQuestions.length === 0) selectedQuestions = shuffleArray(pool).slice(0, targetCount);
        questionLimitSec = 70;
        durationSec = selectedQuestions.length * 70;
        lockAnswerOnSelect = true;
        title = testSpec?.title || `Parent Assigned Test — ${selectedQuestions.length} Qs`;
      }
    } else if (examType === 'mock_exam') {
      const mockUnlock = await verifyAllChaptersCompletedForMock(db, user.userId);
      if (mockUnlock.locked) {
        return sendError(
          res,
          403,
          `Full JMI Mock Test is locked until all ${mockUnlock.totalChapters} chapters are completed (${mockUnlock.completedChapters}/${mockUnlock.totalChapters} done).`,
          'SYLLABUS_INCOMPLETE'
        );
      }
      const targetCount = Math.min(100, Math.max(10, Number(settings.examTotalQuestions) || 100));
      const [subjects, allQuestions] = await Promise.all([
        db.collection('subjects').find({}).toArray(),
        db.collection('questions').find({ disabledByParent: { $ne: true } }).toArray()
      ]);

      const perSub = Math.max(1, Math.floor(targetCount / Math.max(1, subjects.length)));
      const picked = [];
      const pickedIds = new Set();

      for (const s of subjects) {
        const subPool = shuffleArray(allQuestions.filter((q) => q.subjectId === s.id && !recentIds.has(q.id)));
        const fallbackSub = shuffleArray(allQuestions.filter((q) => q.subjectId === s.id && recentIds.has(q.id)));
        for (const q of [...subPool, ...fallbackSub].slice(0, perSub)) {
          if (picked.length >= targetCount) break;
          if (!pickedIds.has(q.id)) {
            picked.push(q);
            pickedIds.add(q.id);
          }
        }
      }

      const rest = shuffleArray(allQuestions.filter((q) => !pickedIds.has(q.id)));
      for (const q of rest) {
        if (picked.length >= targetCount) break;
        picked.push(q);
        pickedIds.add(q.id);
      }
      selectedQuestions = selectQuestionsWithDistribution(picked, targetCount, null, new Set());
      questionLimitSec = 70;
      durationSec = selectedQuestions.length * 70;
      lockAnswerOnSelect = true;
      title = `${settings.examTitle} — Full Mock Examination`;
    } else {
      return sendError(res, 400, 'Unsupported examType.', 'BAD_REQUEST');
    }

    if (selectedQuestions.length === 0) {
      return sendError(res, 400, 'No questions available to prepare this examination.', 'EMPTY_BANK');
    }

    const now = new Date();
    const deadlineAt = new Date(now.getTime() + durationSec * 1000);
    const attemptPrefix = examType === 'mock_exam'
      ? 'mock'
      : (examType === 'daily_chapter' ? 'daily' : (examType === 'selected_chapters' ? 'selected' : 'ctest'));
    const attemptId = newAttemptId(attemptPrefix);

    const frozenExam = {
      attemptId,
      clientAttemptId: attemptId,
      userId: user.userId,
      examType,
      chapterId,
      chapterIds,
      subjectId,
      title,
      status: 'in_progress',
      questionIds: selectedQuestions.map((q) => q.id),
      questionsSnapshot: selectedQuestions,
      marksPerQuestion: settings.marksPerQuestion || 1,
      negativeMarking: false,
      negativeMarkValue: 0,
      durationSec,
      questionLimitSec,
      lockAnswerOnSelect,
      usedGemini: Boolean(usedGeminiPaper),
      usedParentDoc: Boolean(usedParentDocPaper),
      parentDocBatchId: parentDocBatchId || null,
      parentDocSetIndex: Number.isInteger(parentDocSetIndex) ? parentDocSetIndex : null,
      parentDocAllInOne: Boolean(parentDocAllInOne),
      retakeOfAttemptId: retakeFromAttemptId || null,
      assignedTestId: body.assignedTestId ? String(body.assignedTestId).trim() : null,
      startedAt: now,
      deadlineAt,
      createdAt: now
    };

    await db.collection('examAttempts').insertOne(frozenExam);

    const prepScope = usedParentDocPaper ? null : buildGeminiLockScope(frozenExam.examType, frozenExam.chapterId);
    if (prepScope && usedGeminiPaper && !retakeFromAttemptId) {
      const lockRecKey = `gemini_lock:${prepScope}`;
      const existingLockDoc = await db.collection('studentProgress').findOne({ userId: user.userId, recordKey: lockRecKey });
      const nextLock = computeNextGeminiLock({
        prevLock: existingLockDoc?.value || null,
        examType: frozenExam.examType,
        chapterId: frozenExam.chapterId,
        attemptId: frozenExam.attemptId,
        title: frozenExam.title,
        questionIds: frozenExam.questionIds,
        totalQuestions: selectedQuestions.length,
        usedGemini: true,
        isSubmission: false
      });
      if (nextLock) {
        await db.collection('studentProgress').updateOne(
          { userId: user.userId, recordKey: lockRecKey },
          {
            $set: {
              userId: user.userId,
              recordKey: lockRecKey,
              recordType: 'gemini_lock',
              chapterId: frozenExam.chapterId,
              value: nextLock,
              updatedAt: now
            }
          },
          { upsert: true }
        );
      }
    }

    return sendJson(res, 201, {
      ok: true,
      exam: {
        attemptId: frozenExam.attemptId,
        examType: frozenExam.examType,
        chapterId: frozenExam.chapterId,
        chapterIds: frozenExam.chapterIds,
        subjectId: frozenExam.subjectId,
        title: frozenExam.title,
        marksPerQuestion: frozenExam.marksPerQuestion,
        negativeMarking: frozenExam.negativeMarking,
        negativeMarkValue: frozenExam.negativeMarkValue,
        durationSec: frozenExam.durationSec,
        questionLimitSec: frozenExam.questionLimitSec,
        lockAnswerOnSelect: Boolean(frozenExam.lockAnswerOnSelect),
        usedGemini: Boolean(frozenExam.usedGemini),
        usedParentDoc: Boolean(frozenExam.usedParentDoc),
        parentDocBatchId: frozenExam.parentDocBatchId || null,
        parentDocSetIndex: frozenExam.parentDocSetIndex,
        parentDocAllInOne: Boolean(frozenExam.parentDocAllInOne),
        startedAtMs: now.getTime(),
        deadlineMs: deadlineAt.getTime(),
        questions: selectedQuestions
      }
    });
  }

  if (action === 'submit') {
    const attemptId = String(body.attemptId || '').trim();
    const clientAttemptId = body.clientAttemptId ? String(body.clientAttemptId).trim() : attemptId;
    if (!attemptId) return sendError(res, 400, 'attemptId is required.', 'BAD_REQUEST');

    const existing = await db.collection('examAttempts').findOne({
      userId: user.userId,
      $or: [{ attemptId }, { clientAttemptId }]
    });

    if (!existing) {
      return sendError(res, 404, 'Examination session not found on server.', 'NOT_FOUND');
    }

    if (existing.status === 'submitted') {
      return sendJson(res, 200, { ok: true, duplicate: true, report: existing });
    }

    const graded = gradeFrozenExam({
      frozenExam: existing,
      answersMap: body.answers || {},
      questionTimesMap: body.questionTimes || {},
      markedReviewMap: body.markedReview || {},
      autoSubmitted: Boolean(body.autoSubmitted),
      submittedAt: body.submittedAt || Date.now()
    });

    const updatedDoc = {
      status: 'submitted',
      clientAttemptId,
      ...graded,
      syncedFromOffline: Boolean(body.syncedFromOffline),
      updatedAt: new Date()
    };

    await db.collection('examAttempts').updateOne(
      { attemptId: existing.attemptId, userId: user.userId },
      { $set: updatedDoc }
    );

    const fullReport = { ...existing, ...updatedDoc };
    await applySubmissionEffects(db, user.userId, existing, graded);
    await touchSyncPulse(db, user.userId, 'student', `exam_submit:${existing.examType || 'exam'}`);

    return sendJson(res, 200, { ok: true, duplicate: false, report: fullReport });
  }

  return sendError(res, 400, 'Unknown exam action.', 'BAD_ACTION');
});
