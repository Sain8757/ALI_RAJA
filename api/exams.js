'use strict';

const { withAuth, sendJson, sendError, readJsonBody } = require('../lib/http');
const { getOptionalEnv } = require('../lib/env');
const { checkAiRateLimit } = require('../lib/security');
const {
  shuffleArray,
  buildProceduralMathVariants,
  buildDifficultyBatchQuotas,
  buildDifficultyQuotas,
  selectQuestionsWithDistribution,
  gradeFrozenExam,
  newAttemptId
} = require('../lib/examEngine');
const { generateChapterMcqs } = require('../lib/gemini');

function todayKey(date = new Date()) {
  const d = new Date(date);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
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
    negativeMarking: false,
    negativeMarkValue: 0.25,
    excessiveTimeThresholdSec: 105,
    ...(doc && doc.value ? doc.value : {})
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

  // 2. Save incorrect questions to Mistake Notebook
  for (const item of graded.items) {
    if (item.selectedIndex !== null && !item.isCorrect && item.questionSnapshot) {
      const mKey = `mistake:${item.questionId}`;
      const existingM = await db.collection('studentProgress').findOne({ userId, recordKey: mKey });
      const prevM = existingM && existingM.value;
      const entry = {
        questionId: item.questionId,
        subject: item.subject,
        chapter: item.chapter,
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
        revisedSuccessCount: prevM ? (prevM.revisedSuccessCount || 0) : 0,
        aiRemediation: prevM ? prevM.aiRemediation : null
      };
      await db.collection('studentProgress').updateOne(
        { userId, recordKey: mKey },
        {
          $set: {
            userId,
            recordKey: mKey,
            recordType: 'mistake',
            chapterId: item.chapter,
            subjectId: item.subject,
            value: entry,
            updatedAt: now
          }
        },
        { upsert: true }
      );
    }
  }

  // 3. Independently update chapter section completion for daily_chapter / chapter_test
  if (examRecord.chapterId && (examRecord.examType === 'daily_chapter' || examRecord.examType === 'chapter_test')) {
    const chKey = `chapter:${examRecord.chapterId}`;
    const existingCh = await db.collection('studentProgress').findOne({ userId, recordKey: chKey });
    const prevCh = (existingCh && existingCh.value) || {};
    const flagUpdate = examRecord.examType === 'daily_chapter'
      ? { dailyMcqDone: true }
      : { chapterTestDone: true };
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
    const hasGemini = Boolean(getOptionalEnv('GEMINI_API_KEY'));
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

    if (examType === 'selected_chapters') {
      chapterIds = [...new Set((Array.isArray(body.chapterIds) ? body.chapterIds : [])
        .map((id) => String(id || '').trim())
        .filter(Boolean))];
      if (chapterIds.length === 0 || chapterIds.length > 20) {
        return sendError(res, 400, 'Select between 1 and 20 chapters.', 'INVALID_CHAPTER_SELECTION');
      }
      if (!hasGemini) {
        return sendError(res, 503, 'Gemini AI is not configured for this deployment.', 'AI_UNAVAILABLE');
      }

      const chaptersById = await db.collection('chapters').find({ id: { $in: chapterIds } }).toArray();
      if (chaptersById.length !== chapterIds.length) {
        return sendError(res, 400, 'One or more selected chapters are invalid.', 'INVALID_CHAPTER_SELECTION');
      }
      const chapterOrder = new Map(chapterIds.map((id, index) => [id, index]));
      const selectedChapters = chaptersById.sort((a, b) => chapterOrder.get(a.id) - chapterOrder.get(b.id));
      const sections = await db.collection('subjects')
        .find({ id: { $in: [...new Set(selectedChapters.map((chapter) => chapter.subjectId))] } })
        .toArray();
      const sectionsById = new Map(sections.map((section) => [section.id, section]));
      const limitCheck = await checkAiRateLimit(db, user.userId, 45);
      if (!limitCheck.allowed) {
        return sendError(res, 429, 'Hourly AI generation limit reached. Try this exam later.', 'AI_RATE_LIMITED');
      }

      const generatedQuestions = [];
      const baseCount = Math.floor(100 / selectedChapters.length);
      const remainder = 100 % selectedChapters.length;
      try {
        for (const [index, chapter] of selectedChapters.entries()) {
          const section = sectionsById.get(chapter.subjectId);
          if (!section) return sendError(res, 400, 'A selected chapter has no syllabus section.', 'INVALID_CHAPTER_SELECTION');
          const targetCount = baseCount + (index < remainder ? 1 : 0);
          const existing = await db.collection('questions').find(
            { chapterId: chapter.id },
            { projection: { question: 1 } }
          ).toArray();
          const avoidQuestions = existing.map((question) => question.question).filter(Boolean);
          let chapterQuestions = [];
          const remainingQuotas = buildDifficultyQuotas(targetCount);
          let stalledBatches = 0;

          while (Object.values(remainingQuotas).some((remaining) => remaining > 0)) {
            const batchLimit = await checkAiRateLimit(db, user.userId, 45);
            if (!batchLimit.allowed) {
              return sendError(res, 429, 'Hourly AI generation limit reached before the paper was complete.', 'AI_RATE_LIMITED');
            }
            const remainingCount = Object.values(remainingQuotas).reduce((sum, remaining) => sum + remaining, 0);
            const batchCount = Math.min(25, remainingCount);
            const batchDistribution = buildDifficultyBatchQuotas(remainingQuotas, batchCount);
            const batch = await generateChapterMcqs({
              db,
              userId: user.userId,
              role: user.role,
              section,
              chapter,
              count: batchCount,
              distribution: batchDistribution,
              avoidQuestions
            });

            const questionsBeforeBatch = chapterQuestions.length;
            for (const question of batch) {
              if (question.question) avoidQuestions.push(question.question);
              const difficulty = question.difficulty === 'Difficult' ? 'Hard' : question.difficulty;
              if (remainingQuotas[difficulty] > 0) {
                chapterQuestions.push(question);
                remainingQuotas[difficulty]--;
              }
            }

            if (chapterQuestions.length === questionsBeforeBatch) {
              stalledBatches++;
              if (stalledBatches >= 3) break;
            } else {
              stalledBatches = 0;
            }
          }

          if (chapterQuestions.length < targetCount) {
            const counts = buildDifficultyQuotas(targetCount);
            const missing = Object.entries(remainingQuotas)
              .filter(([, count]) => count > 0)
              .map(([difficulty, count]) => `${count} ${difficulty}`)
              .join(', ');
            console.error('[Selected Chapter Exam] Incomplete Gemini chapter paper', {
              chapterId: chapter.id,
              requested: targetCount,
              generated: chapterQuestions.length,
              targetDifficultyCounts: counts,
              missing
            });
            return sendError(res, 502, `Gemini generated ${chapterQuestions.length} of ${targetCount} questions for ${chapter.title}. Missing: ${missing || 'questions'}. No exam was started; please try again.`, 'INCOMPLETE_AI_PAPER');
          }
          generatedQuestions.push(...chapterQuestions.slice(0, targetCount));
        }
      } catch (err) {
        console.error('[Selected Chapter Exam] Gemini generation failed', err);
        const detail = String(err && err.message ? err.message : 'Gemini request failed').slice(0, 180);
        return sendError(res, 502, `Gemini generation failed: ${detail}. No exam was started; please try again.`, 'AI_GENERATION_FAILED');
      }

      if (generatedQuestions.length < 100) {
        return sendError(res, 502, `Gemini generated ${generatedQuestions.length} of 100 questions. No exam was started; please try again.`, 'INCOMPLETE_AI_PAPER');
      }

      selectedQuestions = selectQuestionsWithDistribution(generatedQuestions, 100, null, new Set());
      chapterIds = selectedChapters.map((chapter) => chapter.id);
      questionLimitSec = 70;
      title = `Gemini AI Chapter Exam — ${selectedChapters.length} Selected`;
    } else if (examType === 'daily_chapter' || examType === 'chapter_test') {
      if (!chapterId) return sendError(res, 400, 'chapterId is required.', 'BAD_REQUEST');
      const chapter = await db.collection('chapters').findOne({ id: chapterId });
      if (!chapter) return sendError(res, 404, 'Chapter not found.', 'NOT_FOUND');
      const section = await db.collection('subjects').findOne({ id: chapter.subjectId });
      subjectId = chapter.subjectId;

      const targetCount = examType === 'daily_chapter'
        ? 100
        : ([25, 50, 100].includes(Number(body.questionCount)) ? Number(body.questionCount) : 25);

      durationSec = examType === 'daily_chapter'
        ? 120 * 60
        : Math.max(20 * 60, Math.round(targetCount * 72));

      let pool = await db.collection('questions').find({ chapterId }).toArray();

      // Adaptive distribution for chapter_test based on student history in this chapter
      let distribution = { Easy: 40, Moderate: 40, Hard: 20 };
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
        } else {
          distribution = {
            Easy: Math.round(targetCount * 0.4),
            Moderate: Math.round(targetCount * 0.4),
            Hard: targetCount - Math.round(targetCount * 0.4) - Math.round(targetCount * 0.4)
          };
        }
      }

      // If requested and bank has fewer unseen questions, generate up to 20 fresh questions via Gemini before freezing paper
      const unseenCount = pool.filter((q) => !recentIds.has(q.id)).length;
      if (useGemini && unseenCount < Math.min(targetCount, 20)) {
        const chapterMistakes = await db.collection('studentProgress')
          .find({ userId: user.userId, recordType: 'mistake', chapterId })
          .toArray();
        const weakTopics = chapterMistakes.map((m) => m.value && m.value.topic).filter(Boolean);
        try {
          const fresh = await generateChapterMcqs({
            db,
            userId: user.userId,
            role: user.role,
            section,
            chapter,
            count: Math.min(20, Math.max(10, targetCount - pool.length)),
            avoidQuestions: pool.map((q) => q.question),
            targetTopics: weakTopics
          });
          pool = [...fresh, ...pool];
        } catch (_err) {
          // Proceed safely with local bank + procedural fallback if Gemini is unavailable
        }
      }

      if (pool.length < targetCount && subjectId.startsWith('math')) {
        const existingNorms = new Set(pool.map((q) => String(q.question || '').trim().toLowerCase()));
        const generatedVars = buildProceduralMathVariants(chapter, targetCount - pool.length, existingNorms);
        pool = [...pool, ...generatedVars];
      }

      selectedQuestions = selectQuestionsWithDistribution(pool, targetCount, distribution, recentIds);
      title = examType === 'daily_chapter'
        ? `Daily Chapter Exam — ${chapter.title}`
        : `Chapter Test (${selectedQuestions.length} Qs) — ${chapter.title}`;
    } else if (examType === 'mock_exam') {
      const targetCount = Math.min(100, Math.max(10, Number(settings.examTotalQuestions) || 100));
      durationSec = (Number(settings.examDurationMinutes) || 120) * 60;
      const [subjects, allQuestions] = await Promise.all([
        db.collection('subjects').find({}).toArray(),
        db.collection('questions').find({}).toArray()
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
      negativeMarking: Boolean(settings.negativeMarking),
      negativeMarkValue: Number(settings.negativeMarkValue || 0),
      durationSec,
      questionLimitSec,
      startedAt: now,
      deadlineAt,
      createdAt: now
    };

    await db.collection('examAttempts').insertOne(frozenExam);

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

    return sendJson(res, 200, { ok: true, duplicate: false, report: fullReport });
  }

  return sendError(res, 400, 'Unknown exam action.', 'BAD_ACTION');
});
