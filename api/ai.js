'use strict';

const { withAuth, sendJson, sendError, readJsonBody } = require('../lib/http');
const { checkAiRateLimit } = require('../lib/security');
const {
  getGeminiKeyPool,
  isVocabEntryEnriched,
  generateChapterNotes,
  generateChapterVocabulary,
  generateChapterMcqs,
  generatePyqPaperMcqs,
  lookupDictionaryWord,
  generateMistakeRemediation,
  askStudyBuddy,
  explainPdfPage,
  generateParentReportSummary,
  buildTtsCacheId,
  generateTtsAudio
} = require('../lib/gemini');
const { isParentDocAiUnlocked } = require('../lib/examEngine');

module.exports = withAuth(async function handler(req, res) {
  if (req.method !== 'POST') {
    return sendError(res, 405, 'Method not allowed', 'METHOD_NOT_ALLOWED');
  }

  const { db, user } = req.auth;
  const body = await readJsonBody(req);
  const action = String(body.action || '').trim();

  if (!action) {
    return sendError(res, 400, 'AI action is required.', 'BAD_REQUEST');
  }

  // Check cached chapter notes or dictionary entry before counting against rate limit
  if (action === 'notes' && body.chapterId && !body.forceRefresh) {
    const cached = await db.collection('aiContent').findOne({ chapterId: body.chapterId, type: 'notes' });
    if (cached) {
      const glossary = await db.collection('vocabulary').find({ chapterId: body.chapterId }).toArray();
      return sendJson(res, 200, { ok: true, cached: true, aiNotes: cached, glossary });
    }
  }
  if (action === 'dictionary' && body.word && !body.forceRefresh) {
    const cleanWord = String(body.word || '').trim().slice(0, 200).toLowerCase();
    if (cleanWord) {
      const cached = await db.collection('aiContent').findOne({ id: `dict:${cleanWord}`, type: 'dictionary' });
      const hasHindiList = Array.isArray(cached?.entry?.hindiMeanings) && cached.entry.hindiMeanings.length >= 3 && Boolean(cached?.entry?.hindiExample);
      if (cached && cached.entry && (!body.requireHindiMeanings || hasHindiList)) {
        return sendJson(res, 200, { ok: true, cached: true, entry: cached.entry });
      }
    }
  }
  if (action === 'tts' && body.text) {
    const cleanText = String(body.text || '').trim().slice(0, 600);
    const voiceName = String(body.voiceName || 'Aoede').trim();
    const lang = String(body.lang || 'hi-IN').trim();
    if (cleanText) {
      const cacheId = buildTtsCacheId(cleanText, voiceName, lang);
      const cached = await db.collection('aiContent').findOne({ id: cacheId, type: 'tts_audio' });
      if (cached && cached.audioBase64) {
        return sendJson(res, 200, {
          ok: true,
          cached: true,
          mimeType: cached.mimeType || 'audio/wav',
          audioBase64: cached.audioBase64,
          voiceName: cached.voiceName || voiceName
        });
      }
    }
  }

  const keyPool = await getGeminiKeyPool(db);
  const dynamicHourlyCap = Math.min(250, 45 * Math.max(1, keyPool.length));
  const limitCheck = await checkAiRateLimit(db, user.userId, dynamicHourlyCap);
  if (!limitCheck.allowed) {
    return sendError(res, 429, 'Hourly AI generation limit reached. You can continue using cached notes and offline questions.', 'AI_RATE_LIMITED');
  }

  const chapterId = body.chapterId ? String(body.chapterId).trim() : null;
  let chapter = null;
  let section = null;
  if (chapterId) {
    chapter = await db.collection('chapters').findOne({ id: chapterId });
    if (!chapter) return sendError(res, 404, 'Chapter not found.', 'NOT_FOUND');
    section = await db.collection('subjects').findOne({ id: chapter.subjectId });
  }

  if (action === 'notes') {
    if (!chapter || !section) return sendError(res, 400, 'chapterId is required.', 'BAD_REQUEST');
    if (!chapter.ncertPdf || !chapter.ncertPdf.uploadId) {
      return sendError(res, 400, `NCERT Book PDF upload nahi hai ("${chapter.title}"). Pehle Parent Portal se NCERT Book PDF upload karein.`, 'NCERT_PDF_REQUIRED');
    }
    const aiNotes = await generateChapterNotes({
      db,
      userId: user.userId,
      role: user.role,
      section,
      chapter
    });
    const glossary = await db.collection('vocabulary').find({ chapterId: chapter.id }).toArray();
    return sendJson(res, 200, { ok: true, cached: false, aiNotes, glossary });
  }

  if (action === 'vocabulary') {
    if (!chapter || !section) return sendError(res, 400, 'chapterId is required.', 'BAD_REQUEST');
    if (!chapter.ncertPdf || !chapter.ncertPdf.uploadId) {
      return sendError(res, 400, `NCERT Book PDF upload nahi hai ("${chapter.title}"). Pehle Parent Portal se NCERT Book PDF upload karein.`, 'NCERT_PDF_REQUIRED');
    }
    const existing = await db.collection('vocabulary').find({ chapterId: chapter.id }).toArray();
    const enrichedCount = existing.filter(isVocabEntryEnriched).length;
    if (existing.length >= 25 && enrichedCount >= 25 && !body.forceMore) {
      return sendJson(res, 200, { ok: true, cached: true, glossary: existing });
    }
    const glossary = await generateChapterVocabulary({
      db,
      userId: user.userId,
      role: user.role,
      section,
      chapter,
      existingWords: existing.map((w) => w.word)
    });
    return sendJson(res, 200, { ok: true, cached: false, glossary });
  }

  if (action === 'generate_mcqs') {
    if (!chapter || !section) return sendError(res, 400, 'chapterId is required.', 'BAD_REQUEST');

    const parentDocCount = await db.collection('questions').countDocuments({
      chapterId: chapter.id,
      isParentDoc: true,
      disabledByParent: { $ne: true }
    });
    if (parentDocCount > 0 && user.role === 'student') {
      const chDoc = await db.collection('studentProgress').findOne({
        userId: user.userId,
        recordKey: `chapter:${chapter.id}`
      });
      const st = chDoc?.value || {};
      const batchId = chapter.parentDocMeta?.docBatchId || 'parent_doc';
      const totalSets = Math.max(1, Math.ceil(parentDocCount / 100));
      if (!isParentDocAiUnlocked(st, batchId, totalSets)) {
        const ctDone = st.parentDocChapterTestDoneFor === batchId;
        const doneArr = st.parentDocDailySetsBatch === batchId && Array.isArray(st.parentDocCompletedSets) ? st.parentDocCompletedSets : [];
        const dtDone = st.parentDocDailyTestDoneFor === batchId || doneArr.length >= totalSets;
        const missingParts = [
          !ctDone ? 'Chapter Test' : null,
          !dtDone ? `Daily MCQ (${doneArr.length}/${totalSets} Sets • ${parentDocCount} Qs)` : null
        ].filter(Boolean).join(' aur ');
        return sendError(
          res,
          403,
          `Parent Doc Assignment Lock: Pehle ${missingParts} complete karein — uske baad AI Question Generator khulega!`,
          'PARENT_DOC_LOCK_ACTIVE'
        );
      }
    } else if (!chapter.ncertPdf || !chapter.ncertPdf.uploadId) {
      return sendError(res, 400, `NCERT Book PDF upload nahi hai ("${chapter.title}"). Pehle Parent Portal se NCERT Book PDF upload karein.`, 'NCERT_PDF_REQUIRED');
    }
    const lockScope = body.lockScope ? String(body.lockScope).trim() : null;
    if (lockScope && user.role === 'student') {
      const existingLockDoc = await db.collection('studentProgress').findOne({
        userId: user.userId,
        recordKey: `gemini_lock:${lockScope}`
      });
      if (existingLockDoc?.value?.locked) {
        const lk = existingLockDoc.value;
        return sendError(
          res,
          409,
          `Mastery Lock Active: Pehle current ${lk.totalQuestions} questions ko 100% (${lk.totalQuestions}/${lk.totalQuestions}) sahi karein (Last: ${lk.lastCorrectCount}/${lk.totalQuestions}).`,
          'MASTERY_LOCK_ACTIVE'
        );
      }
    }
    const existingQs = await db.collection('questions')
      .find({ chapterId: chapter.id }, { projection: { question: 1 } })
      .sort({ createdAt: -1 })
      .limit(50)
      .toArray();
    const count = Math.min(25, Math.max(1, Number(body.count) || 10));
    const generated = await generateChapterMcqs({
      db,
      userId: user.userId,
      role: user.role,
      section,
      chapter,
      count,
      distribution: body.distribution || null,
      avoidQuestions: existingQs.map((q) => q.question).filter(Boolean),
      targetTopics: Array.isArray(body.targetTopics) ? body.targetTopics : [],
      preferNotesText: Boolean(body.preferNotesText)
    });
    return sendJson(res, 200, { ok: true, generatedCount: generated.length, questions: generated });
  }

  if (action === 'mistake_remediation') {
    if (user.role !== 'student') {
      return sendError(res, 403, 'Mistake remediation is for student practice.', 'FORBIDDEN');
    }
    const questionId = String(body.questionId || '').trim();
    const mistakeDoc = await db.collection('studentProgress').findOne({
      userId: user.userId,
      recordKey: `mistake:${questionId}`
    });
    const mistake = (mistakeDoc && mistakeDoc.value) || body.mistakeSnapshot;
    if (!mistake) return sendError(res, 404, 'Mistake record not found.', 'NOT_FOUND');

    const ch = chapter || await db.collection('chapters').findOne({ id: mistake.chapter });
    const sec = section || (ch ? await db.collection('subjects').findOne({ id: ch.subjectId }) : null);

    const remediation = await generateMistakeRemediation({
      db,
      userId: user.userId,
      role: user.role,
      section: sec,
      chapter: ch,
      mistake
    });

    if (mistakeDoc) {
      await db.collection('studentProgress').updateOne(
        { userId: user.userId, recordKey: `mistake:${questionId}` },
        {
          $set: {
            'value.aiRemediation': {
              underlyingConcept: remediation.underlyingConcept,
              simpleMistakeExplanation: remediation.simpleMistakeExplanation,
              revisionNotes: remediation.revisionNotes,
              recommendedTopic: remediation.recommendedTopic,
              reassessmentQuestionIds: remediation.reassessmentQuestions.map((q) => q.id),
              generatedAt: Date.now()
            }
          }
        }
      );
    }

    return sendJson(res, 200, { ok: true, remediation });
  }

  if (action === 'dictionary') {
    const word = String(body.word || '').trim();
    if (!word) return sendError(res, 400, 'Please enter a word to look up.', 'BAD_REQUEST');
    const entry = await lookupDictionaryWord({
      db,
      userId: user.userId,
      role: user.role,
      word
    });
    return sendJson(res, 200, { ok: true, cached: false, entry });
  }

  if (action === 'generate_pyq_mcqs') {
    const pyqYear = Number(body.pyqYear || body.year);
    if (!Number.isInteger(pyqYear) || pyqYear < 2016 || pyqYear > 2026) {
      return sendError(res, 400, 'Select a valid PYQ year between 2016 and 2026.', 'BAD_REQUEST');
    }
    const existingQs = await db.collection('questions')
      .find({ chapterId: `pyq-${pyqYear}` }, { projection: { question: 1 } })
      .sort({ createdAt: -1 })
      .limit(50)
      .toArray();
    const count = Math.min(15, Math.max(1, Number(body.count) || 10));
    const generated = await generatePyqPaperMcqs({
      db,
      userId: user.userId,
      role: user.role,
      year: pyqYear,
      count,
      distribution: body.distribution || null,
      avoidQuestions: existingQs.map((q) => q.question).filter(Boolean)
    });
    return sendJson(res, 200, { ok: true, generatedCount: generated.length, questions: generated });
  }

  if (action === 'study_buddy') {
    const reply = await askStudyBuddy({
      db,
      userId: user.userId,
      role: user.role,
      section,
      chapter,
      action: String(body.buddyAction || 'custom'),
      userMessage: String(body.message || '').slice(0, 1000),
      mistakeContext: body.mistakeContext || null
    });
    return sendJson(res, 200, { ok: true, reply: reply.text, model: reply.model });
  }

  if (action === 'explain_pdf_page') {
    const explanation = await explainPdfPage({
      db,
      userId: user.userId,
      role: user.role,
      section,
      chapter,
      pageNumber: Number(body.pageNumber) || 1,
      pageText: String(body.pageText || '')
    });
    return sendJson(res, 200, { ok: true, explanation });
  }

  if (action === 'parent_report_summary') {
    if (user.role !== 'parent') {
      return sendError(res, 403, 'Parent AI summary is restricted to Parent account.', 'FORBIDDEN');
    }
    const summary = await generateParentReportSummary({
      db,
      userId: user.userId,
      role: user.role,
      statsSummary: body.statsSummary || {}
    });
    return sendJson(res, 200, { ok: true, summary });
  }

  if (action === 'tts') {
    const ttsRes = await generateTtsAudio({
      db,
      userId: user.userId,
      role: user.role,
      text: String(body.text || ''),
      voiceName: String(body.voiceName || 'Aoede'),
      lang: String(body.lang || 'hi-IN')
    });
    return sendJson(res, 200, { ok: true, ...ttsRes });
  }

  return sendError(res, 400, `Unsupported AI action: ${action}`, 'BAD_ACTION');
});
