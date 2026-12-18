'use strict';

const { seedSyllabusAndQuestionsIfNeeded, touchSyncPulse } = require('../lib/db');
const { withAuth, sendJson, sendError, readJsonBody } = require('../lib/http');
const { sanitizeSectionFlags, validateQuestionInput } = require('../lib/validation');
const { computeNextGeminiLock } = require('../lib/examEngine');
const { getIstDateParts } = require('../lib/timetable');

function todayKey(date = new Date()) {
  return getIstDateParts(new Date(date)).dateKey;
}

async function resolveStudentUserId(db, authUser) {
  if (authUser.role === 'student') return authUser.userId;
  const student = await db.collection('users').findOne({ username: 'ali.raja', role: 'student' });
  return student ? student.userId : authUser.userId;
}

async function handleGetBootstrap(db, studentUserId) {
  await seedSyllabusAndQuestionsIfNeeded(db);

  const [subjects, chapters, questions, progressDocs, examAttempts, vocabDocs, studyPlan, achievements, aiNotes] = await Promise.all([
    db.collection('subjects').find({}).sort({ sectionNumber: 1 }).toArray(),
    db.collection('chapters').find({}).sort({ order: 1 }).toArray(),
    db.collection('questions').find({ disabledByParent: { $ne: true } }).toArray(),
    db.collection('studentProgress').find({ userId: studentUserId }).toArray(),
    db.collection('examAttempts').find({ userId: studentUserId, status: 'submitted' }, { projection: { questionsSnapshot: 0 } }).sort({ submittedAt: -1 }).limit(80).toArray(),
    db.collection('vocabulary').find({}).toArray(),
    db.collection('studyPlans').findOne({ userId: studentUserId, dateKey: todayKey() }),
    db.collection('achievements').find({ userId: studentUserId }).sort({ unlockedAt: -1 }).toArray(),
    db.collection('aiContent').find({ type: 'notes' }).toArray()
  ]);

  const chaptersBySub = new Map();
  for (const ch of chapters) {
    if (!chaptersBySub.has(ch.subjectId)) chaptersBySub.set(ch.subjectId, []);
    chaptersBySub.get(ch.subjectId).push(ch);
  }
  const mergedSubjects = subjects.map((s) => ({
    ...s,
    chapters: chaptersBySub.get(s.id) || []
  }));

  const chapterStates = {};
  const geminiLocks = {};
  const mistakes = [];
  const studyLogs = [];
  const attempts = [];
  const pyqPapers = [];
  const parentAssignedTests = [];
  let settings = null;
  let syncPulse = { parentUpdatedAt: 0, studentUpdatedAt: 0 };

  for (const doc of progressDocs) {
    if (doc.recordType === 'settings') {
      settings = doc.value;
    } else if (doc.recordType === 'sync_pulse' && doc.value) {
      syncPulse = {
        parentUpdatedAt: Number(doc.value.parentUpdatedAt || 0),
        studentUpdatedAt: Number(doc.value.studentUpdatedAt || 0)
      };
    } else if (doc.recordType === 'chapter_state' && doc.chapterId) {
      chapterStates[doc.chapterId] = doc.value;
    } else if (doc.recordType === 'gemini_lock' && doc.value && doc.value.scope) {
      geminiLocks[doc.value.scope] = doc.value;
    } else if (doc.recordType === 'mistake') {
      mistakes.push(doc.value);
    } else if (doc.recordType === 'study_log') {
      studyLogs.push(doc.value);
    } else if (doc.recordType === 'practice_attempt') {
      attempts.push(doc.value);
    } else if (doc.recordType === 'pyq_paper' && doc.value) {
      pyqPapers.push(doc.value);
    } else if (doc.recordType === 'parent_assigned_test' && doc.value) {
      parentAssignedTests.push(doc.value);
    }
  }

  return {
    subjects: mergedSubjects,
    questions,
    settings,
    chapterStates,
    geminiLocks,
    mistakes: mistakes.sort((a, b) => (b.lastAttemptAt || 0) - (a.lastAttemptAt || 0)),
    examAttempts,
    studyLogs: studyLogs.sort((a, b) => String(a.dateKey).localeCompare(String(b.dateKey))),
    practiceAttempts: attempts.sort((a, b) => (a.timestamp || 0) - (b.timestamp || 0)).slice(-300),
    pyqPapers: pyqPapers.sort((a, b) => Number(a.year) - Number(b.year)),
    parentAssignedTests: parentAssignedTests.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)).slice(0, 20),
    vocabulary: vocabDocs,
    studyPlan,
    achievements,
    aiNotes,
    syncPulse
  };
}

module.exports = withAuth(async function handler(req, res) {
  const { db, user } = req.auth;
  const studentUserId = await resolveStudentUserId(db, user);
  const resource = (req.query && req.query.resource) || 'bootstrap';

  if (req.method === 'GET') {
    if (resource === 'bootstrap') {
      const payload = await handleGetBootstrap(db, studentUserId);
      return sendJson(res, 200, { ok: true, ...payload });
    }

    if (resource === 'syncPulse') {
      const [pulseDoc, heartbeatDoc, studyLogDoc] = await Promise.all([
        db.collection('studentProgress').findOne({ userId: studentUserId, recordKey: 'syncPulse' }),
        db.collection('studentProgress').findOne({ userId: studentUserId, recordKey: 'studyHeartbeat' }),
        db.collection('studentProgress').findOne({ userId: studentUserId, recordKey: `study_log:${todayKey()}` })
      ]);
      const pulse = pulseDoc?.value || {};
      const heartbeat = heartbeatDoc?.value || null;
      const todayStudyLog = studyLogDoc?.value || null;
      const effectiveStudentAt = Math.max(
        Number(pulse.studentUpdatedAt || 0),
        Number(heartbeat?.activeAt || 0),
        Number(todayStudyLog?.updatedAt || 0)
      );
      return sendJson(res, 200, {
        ok: true,
        serverTime: Date.now(),
        parentUpdatedAt: Number(pulse.parentUpdatedAt || 0),
        studentUpdatedAt: effectiveStudentAt,
        lastParentAction: pulse.lastParentAction || '',
        lastStudentAction: pulse.lastStudentAction || '',
        heartbeat,
        todayStudyLog
      });
    }

    if (resource === 'chapter') {
      const chapterId = String((req.query && req.query.chapterId) || '').trim();
      if (!chapterId) return sendError(res, 400, 'chapterId is required', 'BAD_REQUEST');
      const [chapter, aiNotes, glossary, chapterQuestions, progressDoc, chapterAttempts] = await Promise.all([
        db.collection('chapters').findOne({ id: chapterId }),
        db.collection('aiContent').findOne({ chapterId, type: 'notes' }),
        db.collection('vocabulary').find({ chapterId }).toArray(),
        db.collection('questions').find({ chapterId, disabledByParent: { $ne: true } }).toArray(),
        db.collection('studentProgress').findOne({ userId: studentUserId, recordKey: `chapter:${chapterId}` }),
        db.collection('examAttempts').find({ userId: studentUserId, chapterId, status: 'submitted' }, { projection: { questionsSnapshot: 0 } }).sort({ submittedAt: -1 }).toArray()
      ]);
      if (!chapter) return sendError(res, 404, 'Chapter not found', 'NOT_FOUND');
      return sendJson(res, 200, {
        ok: true,
        chapter,
        aiNotes,
        glossary,
        questions: chapterQuestions,
        state: progressDoc ? progressDoc.value : null,
        examHistory: chapterAttempts
      });
    }

    if (resource === 'chapterPdfChunk') {
      const chapterId = String((req.query && req.query.chapterId) || '').trim();
      const chunkIndex = Number(req.query && req.query.chunkIndex);
      if (!chapterId || !Number.isInteger(chunkIndex) || chunkIndex < 0) {
        return sendError(res, 400, 'Valid chapterId and chunkIndex are required.', 'BAD_REQUEST');
      }
      const chapter = await db.collection('chapters').findOne(
        { id: chapterId },
        { projection: { id: 1, ncertPdf: 1 } }
      );
      if (!chapter) return sendError(res, 404, 'Chapter not found.', 'NOT_FOUND');
      if (!chapter.ncertPdf || !chapter.ncertPdf.uploadId) {
        return sendError(res, 404, 'No NCERT PDF uploaded for this chapter.', 'PDF_NOT_FOUND');
      }
      const chunk = await db.collection('chapterPdfChunks').findOne({
        chapterId,
        uploadId: chapter.ncertPdf.uploadId,
        chunkIndex
      });
      if (!chunk) {
        return sendError(res, 404, 'PDF chunk not found.', 'PDF_CHUNK_NOT_FOUND');
      }
      return sendJson(res, 200, {
        ok: true,
        chapterId,
        uploadId: chapter.ncertPdf.uploadId,
        fileName: chapter.ncertPdf.fileName,
        fileSize: chapter.ncertPdf.fileSize,
        mimeType: chapter.ncertPdf.mimeType || 'application/pdf',
        totalChunks: chapter.ncertPdf.totalChunks,
        chunkIndex,
        dataBase64: chunk.dataBase64
      });
    }

    if (resource === 'parentQuestions') {
      if (user.role !== 'parent') {
        return sendError(res, 403, 'Only Parent can inspect full chapter question bank.', 'FORBIDDEN');
      }
      const chapterId = String((req.query && req.query.chapterId) || '').trim();
      if (!chapterId) return sendError(res, 400, 'chapterId is required', 'BAD_REQUEST');
      const chapterQuestions = await db.collection('questions')
        .find({ chapterId })
        .sort({ isAIGenerated: 1, createdAt: -1 })
        .toArray();
      return sendJson(res, 200, { ok: true, chapterId, questions: chapterQuestions });
    }

    if (resource === 'pyqPdfChunk') {
      const year = Number(req.query && req.query.year);
      const chunkIndex = Number(req.query && req.query.chunkIndex);
      if (!Number.isInteger(year) || year < 2016 || year > 2026 || !Number.isInteger(chunkIndex) || chunkIndex < 0) {
        return sendError(res, 400, 'Valid year (2016-2026) and chunkIndex are required.', 'BAD_REQUEST');
      }
      const metaDoc = await db.collection('studentProgress').findOne({
        userId: studentUserId,
        recordKey: `pyq_paper:${year}`,
        recordType: 'pyq_paper'
      });
      const pyqMeta = metaDoc && metaDoc.value;
      if (!pyqMeta || !pyqMeta.uploadId) {
        return sendError(res, 404, `No question paper PDF uploaded for ${year}.`, 'PDF_NOT_FOUND');
      }
      const chunk = await db.collection('pyqPdfChunks').findOne({
        year,
        uploadId: pyqMeta.uploadId,
        chunkIndex
      });
      if (!chunk) {
        return sendError(res, 404, 'PYQ PDF chunk not found.', 'PDF_CHUNK_NOT_FOUND');
      }
      return sendJson(res, 200, {
        ok: true,
        year,
        uploadId: pyqMeta.uploadId,
        fileName: pyqMeta.fileName,
        fileSize: pyqMeta.fileSize,
        mimeType: pyqMeta.mimeType || 'application/pdf',
        totalChunks: pyqMeta.totalChunks,
        chunkIndex,
        dataBase64: chunk.dataBase64
      });
    }

    return sendError(res, 400, 'Unknown resource.', 'BAD_RESOURCE');
  }

  if (req.method !== 'POST') {
    return sendError(res, 405, 'Method not allowed', 'METHOD_NOT_ALLOWED');
  }

  const body = await readJsonBody(req);
  const now = new Date();

  if (resource === 'chapterState') {
    if (user.role !== 'student') {
      return sendError(res, 403, 'Only the student account can modify chapter learning state.', 'FORBIDDEN');
    }
    const chapterId = String(body.chapterId || '').trim();
    if (!chapterId) return sendError(res, 400, 'chapterId is required', 'BAD_REQUEST');

    const chapter = await db.collection('chapters').findOne({ id: chapterId });
    if (!chapter) return sendError(res, 404, 'Chapter not found', 'NOT_FOUND');

    const existing = await db.collection('studentProgress').findOne({
      userId: studentUserId,
      recordKey: `chapter:${chapterId}`
    });
    const prev = (existing && existing.value) || {
      aiNotesDone: false,
      dailyMcqDone: false,
      chapterTestDone: false,
      revisionDone: false,
      vocabDone: false,
      notesRead: false,
      conceptsReviewed: false,
      revisionMarked: false,
      customNotes: '',
      lastVisitedAt: null
    };
    const patch = sanitizeSectionFlags(body);
    const merged = {
      ...prev,
      ...patch,
      lastVisitedAt: body.lastVisitedAt || Date.now(),
      updatedAt: Date.now()
    };

    await db.collection('studentProgress').updateOne(
      { userId: studentUserId, recordKey: `chapter:${chapterId}` },
      {
        $set: {
          userId: studentUserId,
          recordKey: `chapter:${chapterId}`,
          recordType: 'chapter_state',
          chapterId,
          subjectId: chapter.subjectId,
          value: merged,
          updatedAt: now
        }
      },
      { upsert: true }
    );

    await touchSyncPulse(db, studentUserId, 'student', 'chapterState');
    return sendJson(res, 200, { ok: true, state: merged });
  }

  if (resource === 'vocabulary') {
    if (user.role !== 'student') {
      return sendError(res, 403, 'Only student can update vocabulary progress.', 'FORBIDDEN');
    }
    const wordId = String(body.wordId || '').trim();
    const action = String(body.action || '').trim();
    if (!wordId || !['toggle_save', 'toggle_favourite', 'mark_mastered'].includes(action)) {
      return sendError(res, 400, 'Valid wordId and action required.', 'BAD_REQUEST');
    }
    const word = await db.collection('vocabulary').findOne({ wordId });
    if (!word) return sendError(res, 404, 'Vocabulary word not found.', 'NOT_FOUND');

    const field = action === 'toggle_save' ? 'savedByUsers' : (action === 'toggle_favourite' ? 'favouriteByUsers' : 'masteredByUsers');
    const arr = Array.isArray(word[field]) ? word[field] : [];
    const exists = arr.includes(studentUserId);
    const updateOp = exists
      ? { $pull: { [field]: studentUserId } }
      : { $addToSet: { [field]: studentUserId } };

    await db.collection('vocabulary').updateOne({ wordId }, updateOp);
    const updated = await db.collection('vocabulary').findOne({ wordId });
    await touchSyncPulse(db, studentUserId, 'student', 'vocabulary');
    return sendJson(res, 200, { ok: true, word: updated });
  }

  if (resource === 'mistake') {
    if (user.role !== 'student') {
      return sendError(res, 403, 'Only student can update mistakes.', 'FORBIDDEN');
    }
    const questionId = String(body.questionId || '').trim();
    if (!questionId) return sendError(res, 400, 'questionId required.', 'BAD_REQUEST');

    const recKey = `mistake:${questionId}`;
    const existing = await db.collection('studentProgress').findOne({ userId: studentUserId, recordKey: recKey });
    if (!existing) return sendError(res, 404, 'Mistake not found.', 'NOT_FOUND');

    const nextVal = { ...existing.value };
    if (typeof body.revised === 'boolean') nextVal.revised = body.revised;
    if (typeof body.incrementSuccess === 'boolean' && body.incrementSuccess) {
      nextVal.revisedSuccessCount = (nextVal.revisedSuccessCount || 0) + 1;
      nextVal.revised = true;
    }
    nextVal.updatedAt = Date.now();

    await db.collection('studentProgress').updateOne(
      { userId: studentUserId, recordKey: recKey },
      { $set: { value: nextVal, updatedAt: now } }
    );
    await touchSyncPulse(db, studentUserId, 'student', 'mistake');
    return sendJson(res, 200, { ok: true, mistake: nextVal });
  }

  if (resource === 'question') {
    if (user.role !== 'parent') {
      return sendError(res, 403, 'Only Parent/Admin can modify the verified question bank.', 'FORBIDDEN');
    }
    const items = Array.isArray(body.questions) ? body.questions : [body.question];
    const [subs, chs] = await Promise.all([
      db.collection('subjects').find({}, { projection: { id: 1 } }).toArray(),
      db.collection('chapters').find({}, { projection: { id: 1 } }).toArray()
    ]);
    const validSubs = new Set(subs.map((s) => s.id));
    const validChs = new Set(chs.map((c) => c.id));

    const saved = [];
    for (const raw of items) {
      const check = validateQuestionInput(raw, validSubs, validChs);
      if (!check.valid) {
        return sendError(res, 400, check.errors.join(' '), 'VALIDATION_ERROR');
      }
      const doc = {
        ...check.question,
        questionId: check.question.id,
        isAIGenerated: false,
        isCustomByParent: Boolean(raw.isCustomByParent || String(check.question.id || '').startsWith('par_q_')),
        disabledByParent: Boolean(raw.disabledByParent),
        verified: true,
        updatedAt: now
      };
      await db.collection('questions').updateOne({ id: doc.id }, { $set: doc }, { upsert: true });
      saved.push(doc);
    }
    await touchSyncPulse(db, studentUserId, 'parent', 'save_questions');
    return sendJson(res, 200, { ok: true, savedCount: saved.length, questions: saved });
  }

  if (resource === 'geminiLock') {
    if (user.role !== 'student') {
      return sendError(res, 403, 'Only student can update Gemini mastery locks.', 'FORBIDDEN');
    }
    const examType = String(body.examType || 'chapter_practice').trim();
    const chapterId = String(body.chapterId || '').trim();
    if (!chapterId) return sendError(res, 400, 'chapterId is required', 'BAD_REQUEST');
    const lockScope = `${examType}:${chapterId}`;
    const lockRecKey = `gemini_lock:${lockScope}`;
    const existingDoc = await db.collection('studentProgress').findOne({ userId: studentUserId, recordKey: lockRecKey });
    const nextLock = computeNextGeminiLock({
      prevLock: existingDoc?.value || null,
      examType,
      chapterId,
      attemptId: body.attemptId || null,
      title: body.title || '',
      questionIds: Array.isArray(body.questionIds) ? body.questionIds : [],
      correctCount: Number(body.correctCount || 0),
      totalQuestions: Number(body.totalQuestions || 0),
      usedGemini: Boolean(body.usedGemini),
      isSubmission: Boolean(body.isSubmission)
    });
    if (!nextLock) {
      return sendError(res, 400, 'Invalid examType or chapterId for Gemini lock.', 'BAD_REQUEST');
    }
    await db.collection('studentProgress').updateOne(
      { userId: studentUserId, recordKey: lockRecKey },
      {
        $set: {
          userId: studentUserId,
          recordKey: lockRecKey,
          recordType: 'gemini_lock',
          chapterId,
          value: nextLock,
          updatedAt: now
        }
      },
      { upsert: true }
    );
    await touchSyncPulse(db, studentUserId, 'student', 'geminiLock');
    return sendJson(res, 200, { ok: true, lock: nextLock });
  }

  if (resource === 'studentDoubt') {
    if (user.role !== 'student') {
      return sendError(res, 403, 'Only student can send doubts.', 'FORBIDDEN');
    }
    const chapterId = String(body.chapterId || '').trim().slice(0, 80);
    const chapterTitle = String(body.chapterTitle || '').trim().slice(0, 120);
    const subjectName = String(body.subjectName || '').trim().slice(0, 80);
    const questionId = String(body.questionId || '').trim().slice(0, 100);
    const questionText = String(body.questionText || '').trim().slice(0, 260);
    const note = String(body.note || '').trim().slice(0, 300);
    if (!chapterId && !questionText && !note) {
      return sendError(res, 400, 'Doubt detail or question is required.', 'BAD_REQUEST');
    }
    const createdAt = Date.now();
    const doubtId = `dbt_${createdAt}_${Math.random().toString(36).slice(2, 7)}`;
    const value = {
      doubtId,
      chapterId,
      chapterTitle,
      subjectName,
      questionId,
      questionText,
      note,
      createdAt,
      resolvedAt: null
    };
    await db.collection('studentProgress').updateOne(
      { userId: studentUserId, recordKey: `doubt:${doubtId}` },
      {
        $set: {
          userId: studentUserId,
          recordKey: `doubt:${doubtId}`,
          recordType: 'student_doubt',
          chapterId: chapterId || null,
          value,
          updatedAt: now
        }
      },
      { upsert: true }
    );
    await touchSyncPulse(db, studentUserId, 'student', 'studentDoubt');
    return sendJson(res, 200, { ok: true, doubt: value });
  }

  if (resource === 'appTelemetry') {
    if (user.role !== 'student') {
      return sendError(res, 403, 'Only student can update study telemetry.', 'FORBIDDEN');
    }
    const rawKey = String(body.dateKey || '').trim();
    const dateKey = /^\d{4}-\d{2}-\d{2}$/.test(rawKey) ? rawKey : todayKey();
    const activeSecDelta = Math.max(0, Math.min(900, Math.round(Number(body.activeSecDelta || 0))));
    const idleSecDelta = Math.max(0, Math.min(900, Math.round(Number(body.idleSecDelta || 0))));
    const focusSecDelta = Math.max(0, Math.min(7200, Math.round(Number(body.focusSecDelta || 0))));
    const focusSessionsDelta = Math.max(0, Math.min(5, Math.round(Number(body.focusSessionsDelta || 0))));
    const currentRoute = String(body.route || '').trim().slice(0, 60);
    const chapterId = body.chapterId ? String(body.chapterId).trim().slice(0, 80) : null;

    const logKey = `study_log:${dateKey}`;
    const [existing, pulseDoc] = await Promise.all([
      db.collection('studentProgress').findOne({ userId: studentUserId, recordKey: logKey }),
      db.collection('studentProgress').findOne({ userId: studentUserId, recordKey: 'syncPulse' })
    ]);
    const prev = (existing && existing.value) || {
      dateKey,
      seconds: 0,
      questionsPracticed: 0,
      mockTestsCompleted: 0,
      activeAppSec: 0,
      idleAppSec: 0,
      focusSec: 0,
      focusSessions: 0
    };
    const nextLog = {
      ...prev,
      dateKey,
      activeAppSec: Number(prev.activeAppSec || 0) + activeSecDelta,
      idleAppSec: Number(prev.idleAppSec || 0) + idleSecDelta,
      focusSec: Number(prev.focusSec || 0) + focusSecDelta,
      focusSessions: Number(prev.focusSessions || 0) + focusSessionsDelta,
      seconds: Math.max(Number(prev.seconds || 0), Number(prev.activeAppSec || 0) + activeSecDelta),
      lastRoute: currentRoute || prev.lastRoute || 'dashboard',
      lastChapterId: chapterId || prev.lastChapterId || null,
      lastActiveAt: Date.now(),
      updatedAt: Date.now()
    };

    await db.collection('studentProgress').updateOne(
      { userId: studentUserId, recordKey: logKey },
      {
        $set: {
          userId: studentUserId,
          recordKey: logKey,
          recordType: 'study_log',
          value: nextLog,
          updatedAt: now
        }
      },
      { upsert: true }
    );
    if (activeSecDelta > 0 || focusSecDelta > 0 || currentRoute) {
      await db.collection('studentProgress').updateOne(
        { userId: studentUserId, recordKey: 'studyHeartbeat' },
        {
          $set: {
            userId: studentUserId,
            recordKey: 'studyHeartbeat',
            recordType: 'study_heartbeat',
            value: { activeAt: Date.now(), chapterId: chapterId || null, route: currentRoute || 'dashboard' },
            updatedAt: now
          }
        },
        { upsert: true }
      );
      await touchSyncPulse(db, studentUserId, 'student', currentRoute || 'telemetry');
    }
    return sendJson(res, 200, {
      ok: true,
      studyLog: nextLog,
      parentUpdatedAt: Number(pulseDoc?.value?.parentUpdatedAt || 0),
      lastParentAction: pulseDoc?.value?.lastParentAction || ''
    });
  }

  return sendError(res, 400, 'Unknown POST resource.', 'BAD_RESOURCE');
});
