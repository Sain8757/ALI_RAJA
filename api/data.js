'use strict';

const { seedSyllabusAndQuestionsIfNeeded, touchSyncPulse, getPdfDbBySlot, getAllPdfDbs, extractPdfChunkBuffer } = require('../lib/db');
const { isR2Configured, getR2ObjectBuffer, r2ChapterChunkKey, r2PyqChunkKey } = require('../lib/r2');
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

async function handleGetBootstrap(db, studentUserId, { lite = false } = {}) {
  await seedSyllabusAndQuestionsIfNeeded(db);

  const [subjects, chapters, questions, progressDocs, examAttempts, vocabDocs, studyPlan, achievements, aiNotes, mathConceptGuides] = await Promise.all([
    db.collection('subjects').find({}, { projection: { _id: 0 } }).sort({ sectionNumber: 1 }).toArray(),
    db.collection('chapters').find({}, { projection: { _id: 0 } }).sort({ order: 1 }).toArray(),
    lite ? Promise.resolve(null) : db.collection('questions').find({ disabledByParent: { $ne: true } }, { projection: { _id: 0 } }).toArray(),
    db.collection('studentProgress').find({ userId: studentUserId }, { projection: { _id: 0 } }).toArray(),
    db.collection('examAttempts').find({ userId: studentUserId, status: 'submitted' }, { projection: { _id: 0, questionsSnapshot: 0 } }).sort({ submittedAt: -1 }).limit(400).toArray(),
    lite ? Promise.resolve(null) : db.collection('vocabulary').find({}, { projection: { _id: 0 } }).toArray(),
    db.collection('studyPlans').findOne({ userId: studentUserId, dateKey: todayKey() }, { projection: { _id: 0 } }),
    db.collection('achievements').find({ userId: studentUserId }, { projection: { _id: 0 } }).sort({ unlockedAt: -1 }).toArray(),
    lite ? Promise.resolve(null) : db.collection('aiContent').find({ type: 'notes' }, { projection: { _id: 0 } }).toArray(),
    lite ? Promise.resolve(null) : db.collection('aiContent').find({ type: 'math_concept_guide' }, { projection: { _id: 0 } }).toArray()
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
  const vocabTestHistory = [];
  let settings = null;
  let dailyMission = null;
  let syncPulse = { parentUpdatedAt: 0, studentUpdatedAt: 0 };
  const todayMissionKey = `dailyMission:${todayKey()}`;

  for (const doc of progressDocs) {
    if (doc.recordType === 'settings') {
      settings = doc.value;
    } else if (doc.recordType === 'daily_mission' && doc.recordKey === todayMissionKey && doc.value && typeof doc.value === 'object') {
      dailyMission = { dateKey: todayKey(), chapters: doc.value };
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
    } else if (doc.recordType === 'vocab_test_history' && doc.value) {
      vocabTestHistory.push(doc.value);
    }
  }

  return {
    lite: Boolean(lite),
    subjects: mergedSubjects,
    ...(questions !== null ? { questions } : {}),
    settings: settings ? { ...settings, negativeMarking: false, negativeMarkValue: 0 } : null,
    chapterStates,
    geminiLocks,
    mistakes: mistakes.sort((a, b) => (b.lastAttemptAt || 0) - (a.lastAttemptAt || 0)),
    examAttempts,
    studyLogs: studyLogs.sort((a, b) => String(a.dateKey).localeCompare(String(b.dateKey))),
    practiceAttempts: attempts.sort((a, b) => (a.timestamp || 0) - (b.timestamp || 0)).slice(-300),
    pyqPapers: pyqPapers.sort((a, b) => Number(a.year) - Number(b.year)),
    parentAssignedTests: parentAssignedTests.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)).slice(0, 20),
    vocabTestHistory: vocabTestHistory.sort((a, b) => (b.submittedAt || 0) - (a.submittedAt || 0)).slice(0, 50),
    ...(vocabDocs !== null ? { vocabulary: vocabDocs } : {}),
    studyPlan,
    dailyMission,
    achievements,
    ...(aiNotes !== null ? { aiNotes } : {}),
    ...(mathConceptGuides !== null ? { mathConceptGuides } : {}),
    syncPulse
  };
}

async function handleGetLiveDelta(db, studentUserId) {
  const tKey = todayKey();
  const todayMissionKey = `dailyMission:${tKey}`;
  const [progressDocs, studyPlan] = await Promise.all([
    db.collection('studentProgress').find({
      userId: studentUserId,
      recordType: { $in: ['settings', 'daily_mission', 'sync_pulse', 'chapter_state', 'gemini_lock', 'parent_assigned_test'] }
    }, { projection: { _id: 0 } }).toArray(),
    db.collection('studyPlans').findOne({ userId: studentUserId, dateKey: tKey }, { projection: { _id: 0 } })
  ]);

  const chapterStates = {};
  const geminiLocks = {};
  const parentAssignedTests = [];
  let settings = null;
  let dailyMission = null;
  let syncPulse = { parentUpdatedAt: 0, studentUpdatedAt: 0 };

  for (const doc of progressDocs) {
    if (doc.recordType === 'settings') {
      settings = doc.value;
    } else if (doc.recordType === 'daily_mission' && doc.recordKey === todayMissionKey && doc.value && typeof doc.value === 'object') {
      dailyMission = { dateKey: tKey, chapters: doc.value };
    } else if (doc.recordType === 'sync_pulse' && doc.value) {
      syncPulse = {
        parentUpdatedAt: Number(doc.value.parentUpdatedAt || 0),
        studentUpdatedAt: Number(doc.value.studentUpdatedAt || 0)
      };
    } else if (doc.recordType === 'chapter_state' && doc.chapterId) {
      chapterStates[doc.chapterId] = doc.value;
    } else if (doc.recordType === 'gemini_lock' && doc.value && doc.value.scope) {
      geminiLocks[doc.value.scope] = doc.value;
    } else if (doc.recordType === 'parent_assigned_test' && doc.value) {
      parentAssignedTests.push(doc.value);
    }
  }

  return {
    delta: true,
    settings: settings ? { ...settings, negativeMarking: false, negativeMarkValue: 0 } : null,
    chapterStates,
    geminiLocks,
    parentAssignedTests: parentAssignedTests.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)).slice(0, 20),
    studyPlan,
    dailyMission,
    syncPulse
  };
}

module.exports = withAuth(async function handler(req, res) {
  const { db, user } = req.auth;
  const studentUserId = await resolveStudentUserId(db, user);
  const resource = (req.query && req.query.resource) || 'bootstrap';

  if (req.method === 'GET') {
    if (resource === 'bootstrap') {
      const lite = String(req.query?.lite || '') === '1';
      const payload = await handleGetBootstrap(db, studentUserId, { lite });
      return sendJson(res, 200, { ok: true, ...payload });
    }

    if (resource === 'liveDelta') {
      const payload = await handleGetLiveDelta(db, studentUserId);
      return sendJson(res, 200, { ok: true, ...payload });
    }

    if (resource === 'contentPack') {
      const [questions, vocabulary, aiNotes, mathConceptGuides] = await Promise.all([
        db.collection('questions').find({ disabledByParent: { $ne: true } }, { projection: { _id: 0 } }).toArray(),
        db.collection('vocabulary').find({}, { projection: { _id: 0 } }).toArray(),
        db.collection('aiContent').find({ type: 'notes' }, { projection: { _id: 0 } }).toArray(),
        db.collection('aiContent').find({ type: 'math_concept_guide' }, { projection: { _id: 0 } }).toArray()
      ]);
      return sendJson(res, 200, { ok: true, questions, vocabulary, aiNotes, mathConceptGuides });
    }

    if (resource === 'chapters') {
      const [subjects, chapters] = await Promise.all([
        db.collection('subjects').find({}, { projection: { _id: 0 } }).sort({ sectionNumber: 1 }).toArray(),
        db.collection('chapters').find({}, { projection: { _id: 0 } }).sort({ order: 1 }).toArray()
      ]);
      const chaptersBySub = new Map();
      for (const ch of chapters) {
        if (!chaptersBySub.has(ch.subjectId)) chaptersBySub.set(ch.subjectId, []);
        chaptersBySub.get(ch.subjectId).push(ch);
      }
      const mergedSubjects = subjects.map((s) => ({ ...s, chapters: chaptersBySub.get(s.id) || [] }));
      return sendJson(res, 200, { ok: true, subjects: mergedSubjects });
    }

    if (resource === 'syncPulse') {
      const seenParentAt = user.role === 'student' ? Math.max(0, Number(req.query?.seenParentAt || 0)) : 0;
      if (seenParentAt > 0) {
        await db.collection('studentProgress').updateOne(
          { userId: studentUserId, recordKey: 'syncPulse' },
          {
            $max: { 'value.studentAckParentAt': seenParentAt },
            $setOnInsert: { userId: studentUserId, recordKey: 'syncPulse', recordType: 'sync_pulse' }
          },
          { upsert: true }
        );
      }
      const tKey = todayKey();
      const pulseDocs = await db.collection('studentProgress').find({
        userId: studentUserId,
        recordKey: { $in: ['syncPulse', 'studyHeartbeat', `study_log:${tKey}`, 'vc:activeCall'] }
      }).toArray();
      const byKey = new Map(pulseDocs.map((d) => [d.recordKey, d]));
      const pulseDoc = byKey.get('syncPulse') || null;
      const heartbeatDoc = byKey.get('studyHeartbeat') || null;
      const studyLogDoc = byKey.get(`study_log:${tKey}`) || null;
      const vcDoc = byKey.get('vc:activeCall') || null;
      const pulse = pulseDoc?.value || {};
      const heartbeat = heartbeatDoc?.value || null;
      const todayStudyLog = studyLogDoc?.value || null;
      const rawVc = vcDoc?.value || null;
      const vcAlive = rawVc && rawVc.status !== 'ended' && (Date.now() - Number(rawVc.callerHeartbeatAt || rawVc.createdAt || 0)) <= 75000;
      const effectiveStudentAt = Math.max(
        Number(pulse.studentUpdatedAt || 0),
        Number(heartbeat?.activeAt || 0),
        Number(todayStudyLog?.updatedAt || 0)
      );
      return sendJson(res, 200, {
        ok: true,
        serverTime: Date.now(),
        parentUpdatedAt: Number(pulse.parentUpdatedAt || 0),
        studentAckParentAt: Number(pulse.studentAckParentAt || 0),
        studentUpdatedAt: effectiveStudentAt,
        lastParentAction: pulse.lastParentAction || '',
        lastStudentAction: pulse.lastStudentAction || '',
        heartbeat,
        todayStudyLog,
        activeVcCall: vcAlive ? {
          callId: rawVc.callId,
          status: rawVc.status,
          callerRole: rawVc.callerRole,
          callerName: rawVc.callerName || 'Parent',
          createdAt: rawVc.createdAt,
          updatedAt: rawVc.updatedAt
        } : null
      });
    }

    if (resource === 'chapter') {
      const chapterId = String((req.query && req.query.chapterId) || '').trim();
      if (!chapterId) return sendError(res, 400, 'chapterId is required', 'BAD_REQUEST');
      const [chapter, aiNotes, mathConceptGuide, glossary, chapterQuestions, progressDoc, chapterAttempts] = await Promise.all([
        db.collection('chapters').findOne({ id: chapterId }, { projection: { _id: 0 } }),
        db.collection('aiContent').findOne({ chapterId, type: 'notes' }, { projection: { _id: 0 } }),
        db.collection('aiContent').findOne({ chapterId, type: 'math_concept_guide' }, { projection: { _id: 0 } }),
        db.collection('vocabulary').find({ chapterId }, { projection: { _id: 0 } }).toArray(),
        db.collection('questions').find({ chapterId, disabledByParent: { $ne: true } }, { projection: { _id: 0 } }).toArray(),
        db.collection('studentProgress').findOne({ userId: studentUserId, recordKey: `chapter:${chapterId}` }, { projection: { _id: 0 } }),
        db.collection('examAttempts').find({ userId: studentUserId, chapterId, status: 'submitted' }, { projection: { _id: 0, questionsSnapshot: 0 } }).sort({ submittedAt: -1 }).toArray()
      ]);
      if (!chapter) return sendError(res, 404, 'Chapter not found', 'NOT_FOUND');
      return sendJson(res, 200, {
        ok: true,
        chapter,
        aiNotes,
        mathConceptGuide,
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
      if (chapter.ncertPdf.storageDb === 'r2' && isR2Configured()) {
        const buf = await getR2ObjectBuffer(r2ChapterChunkKey(chapterId, chapter.ncertPdf.uploadId, chunkIndex));
        if (!buf) {
          return sendError(res, 404, 'PDF chunk not found in R2.', 'PDF_CHUNK_NOT_FOUND');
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
          dataBase64: buf.toString('base64')
        });
      }
      const pdfDb = await getPdfDbBySlot(db, chapter.ncertPdf.storageDb);
      let chunk = await pdfDb.collection('chapterPdfChunks').findOne({
        chapterId,
        uploadId: chapter.ncertPdf.uploadId,
        chunkIndex
      });
      if (!chunk) {
        const allDbs = await getAllPdfDbs(db);
        for (const entry of allDbs) {
          chunk = await entry.db.collection('chapterPdfChunks').findOne({
            chapterId,
            uploadId: chapter.ncertPdf.uploadId,
            chunkIndex
          });
          if (chunk) break;
        }
      }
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
        dataBase64: chunk.dataBase64 || extractPdfChunkBuffer(chunk).toString('base64')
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
      if (pyqMeta.storageDb === 'r2' && isR2Configured()) {
        const buf = await getR2ObjectBuffer(r2PyqChunkKey(year, pyqMeta.uploadId, chunkIndex));
        if (!buf) {
          return sendError(res, 404, 'PYQ PDF chunk not found in R2.', 'PDF_CHUNK_NOT_FOUND');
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
          dataBase64: buf.toString('base64')
        });
      }
      const pdfDb = await getPdfDbBySlot(db, pyqMeta.storageDb);
      let chunk = await pdfDb.collection('pyqPdfChunks').findOne({
        year,
        uploadId: pyqMeta.uploadId,
        chunkIndex
      });
      if (!chunk) {
        const allDbs = await getAllPdfDbs(db);
        for (const entry of allDbs) {
          chunk = await entry.db.collection('pyqPdfChunks').findOne({
            year,
            uploadId: pyqMeta.uploadId,
            chunkIndex
          });
          if (chunk) break;
        }
      }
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
        dataBase64: chunk.dataBase64 || extractPdfChunkBuffer(chunk).toString('base64')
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

    const chapter = await db.collection('chapters').findOne({ id: chapterId }, { projection: { id: 1, subjectId: 1 } });
    if (!chapter) return sendError(res, 404, 'Chapter not found', 'NOT_FOUND');

    const patch = sanitizeSectionFlags(body);
    const nowMs = Date.now();
    const setOps = {
      userId: studentUserId,
      recordKey: `chapter:${chapterId}`,
      recordType: 'chapter_state',
      chapterId,
      subjectId: chapter.subjectId,
      'value.lastVisitedAt': Number(body.lastVisitedAt) || nowMs,
      'value.updatedAt': nowMs,
      updatedAt: now
    };
    for (const [k, v] of Object.entries(patch)) {
      setOps[`value.${k}`] = v;
    }

    const updatedDoc = await db.collection('studentProgress').findOneAndUpdate(
      { userId: studentUserId, recordKey: `chapter:${chapterId}` },
      { $set: setOps, $setOnInsert: { createdAt: now, 'value.firstStartedAt': nowMs } },
      { upsert: true, returnDocument: 'after' }
    );
    const merged = (updatedDoc && updatedDoc.value) || { ...patch, lastVisitedAt: setOps['value.lastVisitedAt'], updatedAt: nowMs };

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
    const questionId = String(body.questionId || '').trim().slice(0, 120);
    if (!questionId) return sendError(res, 400, 'questionId required.', 'BAD_REQUEST');

    const recKey = `mistake:${questionId}`;
    const existing = await db.collection('studentProgress').findOne({ userId: studentUserId, recordKey: recKey });
    const upsertSnap = body.upsertMistake && typeof body.upsertMistake === 'object' ? body.upsertMistake : null;
    if (!existing && !upsertSnap) return sendError(res, 404, 'Mistake not found.', 'NOT_FOUND');

    const prevVal = existing?.value || {};
    const prevHist = Array.isArray(prevVal.revisionHistory) ? prevVal.revisionHistory : [];
    let nextVal;

    if (upsertSnap) {
      const nextHist = [
        ...prevHist,
        ...(Array.isArray(upsertSnap.historyEntry ? [upsertSnap.historyEntry] : upsertSnap.revisionHistory)
          ? (upsertSnap.historyEntry ? [upsertSnap.historyEntry] : upsertSnap.revisionHistory.slice(-1))
          : [])
      ].slice(-20);
      nextVal = {
        ...prevVal,
        questionId,
        subject: String(upsertSnap.subject || prevVal.subject || 'general').slice(0, 80),
        chapter: String(upsertSnap.chapter || prevVal.chapter || 'general').slice(0, 100),
        topic: String(upsertSnap.topic || prevVal.topic || 'Core Concept').slice(0, 120),
        difficulty: String(upsertSnap.difficulty || prevVal.difficulty || 'Moderate').slice(0, 30),
        question: String(upsertSnap.question || prevVal.question || '').slice(0, 1000),
        options: Array.isArray(upsertSnap.options) ? upsertSnap.options.slice(0, 4).map((o) => String(o || '').slice(0, 300)) : (prevVal.options || []),
        correctIndex: Number.isInteger(upsertSnap.correctIndex) ? upsertSnap.correctIndex : (prevVal.correctIndex ?? 0),
        explanation: String(upsertSnap.explanation || prevVal.explanation || '').slice(0, 1000),
        concept: String(upsertSnap.concept || prevVal.concept || '').slice(0, 200),
        lastSelectedIndex: upsertSnap.lastSelectedIndex ?? prevVal.lastSelectedIndex ?? null,
        lastAttemptDate: String(upsertSnap.lastAttemptDate || todayKey()).slice(0, 20),
        lastAttemptAt: Number(upsertSnap.lastAttemptAt || Date.now()),
        wrongCount: Number(prevVal.wrongCount || 0) + 1,
        revised: false,
        revisedAt: null,
        revisedSuccessCount: Number(prevVal.revisedSuccessCount || 0),
        aiRemediation: upsertSnap.aiRemediation || prevVal.aiRemediation || null,
        sourceMode: String(upsertSnap.sourceMode || prevVal.sourceMode || 'practice').slice(0, 50),
        sourceTitle: String(upsertSnap.sourceTitle || prevVal.sourceTitle || '').slice(0, 140),
        vocabWordId: upsertSnap.vocabWordId || prevVal.vocabWordId || null,
        vocabWord: upsertSnap.vocabWord || prevVal.vocabWord || null,
        vocabQuizMode: upsertSnap.vocabQuizMode || prevVal.vocabQuizMode || null,
        hindiMeaning: upsertSnap.hindiMeaning || prevVal.hindiMeaning || null,
        englishMeaning: upsertSnap.englishMeaning || prevVal.englishMeaning || null,
        typedAnswer: upsertSnap.typedAnswer || prevVal.typedAnswer || null,
        revisionHistory: nextHist,
        updatedAt: Date.now()
      };
    } else {
      const nextHist = [...prevHist];
      if (body.historyEntry && typeof body.historyEntry === 'object') {
        nextHist.push(body.historyEntry);
      } else if (typeof body.revised === 'boolean') {
        nextHist.push({
          action: body.revised ? (body.incrementSuccess ? 'retried_pass' : 'marked_revised') : 'reopened',
          at: Date.now(),
          dateKey: todayKey()
        });
      }
      nextVal = { ...prevVal, revisionHistory: nextHist.slice(-20) };
      if (typeof body.revised === 'boolean') {
        nextVal.revised = body.revised;
        nextVal.revisedAt = body.revised ? Number(body.revisedAt || Date.now()) : null;
      }
      const prevSuccessCount = Number(prevVal.revisedSuccessCount || 0);
      if (typeof body.revisedSuccessCount === 'number') {
        nextVal.revisedSuccessCount = Math.max(prevSuccessCount, Number(body.revisedSuccessCount || 0));
      }
      if (typeof body.incrementSuccess === 'boolean' && body.incrementSuccess) {
        nextVal.revisedSuccessCount = Math.max(Number(nextVal.revisedSuccessCount || 0), prevSuccessCount + 1);
        nextVal.revised = true;
        nextVal.revisedAt = nextVal.revisedAt || Date.now();
      }
      if (body.aiRemediation && typeof body.aiRemediation === 'object') {
        nextVal.aiRemediation = body.aiRemediation;
      }
      nextVal.updatedAt = Date.now();
    }

    await db.collection('studentProgress').updateOne(
      { userId: studentUserId, recordKey: recKey },
      {
        $set: {
          userId: studentUserId,
          recordKey: recKey,
          recordType: 'mistake',
          chapterId: nextVal.chapter || null,
          subjectId: nextVal.subject || null,
          value: nextVal,
          updatedAt: now
        }
      },
      { upsert: true }
    );
    await touchSyncPulse(db, studentUserId, 'student', 'mistake');
    return sendJson(res, 200, { ok: true, mistake: nextVal });
  }

  if (resource === 'vocabTestHistory') {
    if (user.role !== 'student') {
      return sendError(res, 403, 'Only student can save vocabulary test history.', 'FORBIDDEN');
    }
    const id = String(body.id || `vth_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`).trim().slice(0, 80);
    const entry = {
      id,
      quizMode: String(body.quizMode || 'quick').slice(0, 40),
      quizTitle: String(body.quizTitle || 'Quick Vocab Test').slice(0, 120),
      chapterId: body.chapterId ? String(body.chapterId).slice(0, 80) : null,
      chapterTitle: body.chapterTitle ? String(body.chapterTitle).slice(0, 120) : '',
      total: Math.max(0, Number(body.total || 0)),
      correct: Math.max(0, Number(body.correct || 0)),
      wrongCount: Math.max(0, Number(body.wrongCount || 0)),
      accuracy: Math.max(0, Math.min(100, Number(body.accuracy || 0))),
      wrongWords: Array.isArray(body.wrongWords) ? body.wrongWords.slice(0, 30) : [],
      submittedAt: Number(body.submittedAt || Date.now()),
      dateKey: String(body.dateKey || todayKey()).slice(0, 20)
    };
    await db.collection('studentProgress').updateOne(
      { userId: studentUserId, recordKey: `vocab_test_history:${id}` },
      {
        $set: {
          userId: studentUserId,
          recordKey: `vocab_test_history:${id}`,
          recordType: 'vocab_test_history',
          chapterId: entry.chapterId,
          value: entry,
          updatedAt: now
        }
      },
      { upsert: true }
    );
    await touchSyncPulse(db, studentUserId, 'student', 'vocabTestHistory');
    return sendJson(res, 200, { ok: true, entry });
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
      focusSessions: 0,
      areaSeconds: {}
    };
    const nextAreaSeconds = { ...(prev.areaSeconds && typeof prev.areaSeconds === 'object' ? prev.areaSeconds : {}) };
    if (body.areaSecDeltas && typeof body.areaSecDeltas === 'object' && !Array.isArray(body.areaSecDeltas)) {
      for (const [rawArea, rawVal] of Object.entries(body.areaSecDeltas).slice(0, 20)) {
        const cleanArea = String(rawArea || '').trim().replace(/[^a-z0-9:_-]/gi, '').slice(0, 40);
        const delta = Math.max(0, Math.min(900, Math.round(Number(rawVal || 0))));
        if (cleanArea && delta > 0) {
          nextAreaSeconds[cleanArea] = Number(nextAreaSeconds[cleanArea] || 0) + delta;
        }
      }
    }
    const nextLog = {
      ...prev,
      dateKey,
      activeAppSec: Number(prev.activeAppSec || 0) + activeSecDelta,
      idleAppSec: Number(prev.idleAppSec || 0) + idleSecDelta,
      focusSec: Number(prev.focusSec || 0) + focusSecDelta,
      focusSessions: Number(prev.focusSessions || 0) + focusSessionsDelta,
      areaSeconds: nextAreaSeconds,
      seconds: Math.max(Number(prev.seconds || 0), Number(prev.activeAppSec || 0) + activeSecDelta),
      lastRoute: currentRoute || prev.lastRoute || 'dashboard',
      lastChapterId: chapterId || prev.lastChapterId || null,
      lastActiveAt: Date.now(),
      updatedAt: Date.now()
    };

    const seenParentAt = Math.max(0, Number(body.seenParentAt || 0));
    if (seenParentAt > 0) {
      await db.collection('studentProgress').updateOne(
        { userId: studentUserId, recordKey: 'syncPulse' },
        {
          $max: { 'value.studentAckParentAt': seenParentAt },
          $setOnInsert: { userId: studentUserId, recordKey: 'syncPulse', recordType: 'sync_pulse' }
        },
        { upsert: true }
      );
    }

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
