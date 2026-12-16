'use strict';

const { withAuth, sendJson, sendError, readJsonBody } = require('../lib/http');
const { hashPassword, generateOpaqueToken } = require('../lib/security');
const { validatePasswordStrength, validateChapterVideosInput, validateCoverImageDataUrl } = require('../lib/validation');
const { parseApiKeysInput, buildPublicGeminiKeySummary, testParentGeminiKeys } = require('../lib/gemini');
const { findBestChapterVideos } = require('../lib/youtubeSearch');
const { getOptionalEnv } = require('../lib/env');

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
    const [sessions, studyPlan, aiLogs, parentDoc] = await Promise.all([
      db.collection('sessions').find({
        userId: student.userId,
        revoked: false,
        $or: [
          { expiresAt: { $exists: false } },
          { expiresAt: { $gt: new Date() } }
        ]
      }, { projection: { tokenHash: 0, csrfToken: 0 } }).sort({ lastSeenAt: -1 }).toArray(),
      db.collection('studyPlans').findOne({ userId: student.userId, dateKey: todayKey() }),
      db.collection('aiUsageLogs').find({ userId: student.userId }).sort({ createdAt: -1 }).limit(30).toArray(),
      db.collection('users').findOne({ userId: req.auth.user.userId }, { projection: { geminiApiKeys: 1 } })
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
      recentAiLogs: aiLogs,
      geminiKeys: buildPublicGeminiKeySummary(parentDoc?.geminiApiKeys || []),
      envGeminiKeyConfigured: Boolean(getOptionalEnv('GEMINI_API_KEY') || getOptionalEnv('GEMINI_API_KEYS'))
    });
  }

  if (req.method !== 'POST') {
    return sendError(res, 405, 'Method not allowed', 'METHOD_NOT_ALLOWED');
  }

  const action = String((req.query && req.query.action) || '');
  const body = await readJsonBody(req, 3.5 * 1024 * 1024);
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
    if (typeof body.parentNote === 'string') {
      updates.parentNote = body.parentNote.trim().slice(0, 400);
    }
    await db.collection('chapters').updateOne({ id: chapterId }, { $set: updates });
    return sendJson(res, 200, { ok: true });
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

    const candidates = await findBestChapterVideos(chapter.title, subject?.name || '', 3);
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
        const candidates = await findBestChapterVideos(ch.title, subMap.get(ch.subjectId) || '', 3);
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

  if (action === 'upload_chapter_pdf_chunk') {
    const chapterId = String(body.chapterId || '').trim();
    const uploadId = String(body.uploadId || '').trim();
    const fileName = String(body.fileName || '').trim().slice(0, 180);
    const fileSize = Number(body.fileSize || 0);
    const chunkIndex = Number(body.chunkIndex);
    const totalChunks = Number(body.totalChunks);
    const dataBase64 = typeof body.dataBase64 === 'string' ? body.dataBase64.trim() : '';

    if (!chapterId || !uploadId || !fileName || !dataBase64) {
      return sendError(res, 400, 'Missing required PDF upload fields.', 'BAD_REQUEST');
    }
    if (!/\.pdf$/i.test(fileName)) {
      return sendError(res, 400, 'Only PDF (.pdf) files are allowed.', 'INVALID_FILE_TYPE');
    }
    if (!Number.isFinite(fileSize) || fileSize <= 0 || fileSize > 25 * 1024 * 1024) {
      return sendError(res, 400, 'PDF size must be between 1 byte and 25 MB.', 'INVALID_FILE_SIZE');
    }
    if (!Number.isInteger(totalChunks) || totalChunks < 1 || totalChunks > 20) {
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

    await db.collection('chapterPdfChunks').updateOne(
      { chapterId, uploadId, chunkIndex },
      {
        $set: {
          chapterId,
          uploadId,
          chunkIndex,
          totalChunks,
          dataBase64,
          updatedAt: now
        },
        $setOnInsert: { createdAt: now }
      },
      { upsert: true }
    );

    const uploadedCount = await db.collection('chapterPdfChunks').countDocuments({ chapterId, uploadId });
    if (uploadedCount >= totalChunks) {
      const ncertPdf = {
        uploadId,
        fileName,
        fileSize,
        mimeType: 'application/pdf',
        totalChunks,
        uploadedAt: now.getTime(),
        uploadedBy: req.auth.user.username
      };
      await db.collection('chapters').updateOne(
        { id: chapterId },
        { $set: { ncertPdf, updatedAt: now } }
      );
      await db.collection('chapterPdfChunks').deleteMany({ chapterId, uploadId: { $ne: uploadId } });
      return sendJson(res, 200, { ok: true, completed: true, chapterId, ncertPdf });
    }

    return sendJson(res, 200, { ok: true, completed: false, chunkIndex, uploadedCount, totalChunks });
  }

  if (action === 'delete_chapter_pdf') {
    const chapterId = String(body.chapterId || '').trim();
    if (!chapterId) return sendError(res, 400, 'chapterId is required.', 'BAD_REQUEST');
    await Promise.all([
      db.collection('chapters').updateOne({ id: chapterId }, { $set: { ncertPdf: null, updatedAt: now } }),
      db.collection('chapterPdfChunks').deleteMany({ chapterId })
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
    if (!/\.pdf$/i.test(fileName)) {
      return sendError(res, 400, 'Only PDF (.pdf) files are allowed.', 'INVALID_FILE_TYPE');
    }
    if (!Number.isFinite(fileSize) || fileSize <= 0 || fileSize > 25 * 1024 * 1024) {
      return sendError(res, 400, 'PDF size must be between 1 byte and 25 MB.', 'INVALID_FILE_SIZE');
    }
    if (!Number.isInteger(totalChunks) || totalChunks < 1 || totalChunks > 20) {
      return sendError(res, 400, 'Invalid PDF chunk count.', 'INVALID_CHUNKS');
    }
    if (!Number.isInteger(chunkIndex) || chunkIndex < 0 || chunkIndex >= totalChunks) {
      return sendError(res, 400, 'Invalid PDF chunk index.', 'INVALID_CHUNK_INDEX');
    }
    if (dataBase64.length > 2.6 * 1024 * 1024) {
      return sendError(res, 400, 'PDF chunk exceeds size limit.', 'CHUNK_TOO_LARGE');
    }

    await db.collection('pyqPdfChunks').updateOne(
      { year, uploadId, chunkIndex },
      {
        $set: {
          year,
          uploadId,
          chunkIndex,
          totalChunks,
          dataBase64,
          updatedAt: now
        },
        $setOnInsert: { createdAt: now }
      },
      { upsert: true }
    );

    const uploadedCount = await db.collection('pyqPdfChunks').countDocuments({ year, uploadId });
    if (uploadedCount >= totalChunks) {
      let safePreview = null;
      if (body.coverPreviewDataUrl) {
        const previewCheck = validateCoverImageDataUrl(body.coverPreviewDataUrl);
        if (previewCheck.valid && previewCheck.value) {
          safePreview = previewCheck.value;
        }
      }
      const pyqPaper = {
        year,
        title: `JMI Class 9 Entrance ${year}`,
        uploadId,
        fileName,
        fileSize,
        mimeType: 'application/pdf',
        totalChunks,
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
      await db.collection('pyqPdfChunks').deleteMany({ year, uploadId: { $ne: uploadId } });
      return sendJson(res, 200, { ok: true, completed: true, year, pyqPaper });
    }

    return sendJson(res, 200, { ok: true, completed: false, chunkIndex, uploadedCount, totalChunks });
  }

  if (action === 'delete_pyq_pdf') {
    const year = Number(body.year);
    if (!Number.isInteger(year) || year < 2016 || year > 2026) {
      return sendError(res, 400, 'Invalid PYQ year.', 'INVALID_PYQ_YEAR');
    }
    await Promise.all([
      db.collection('studentProgress').deleteOne({ userId: student.userId, recordKey: `pyq_paper:${year}` }),
      db.collection('pyqPdfChunks').deleteMany({ year })
    ]);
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

  return sendError(res, 400, 'Unknown parent action.', 'BAD_ACTION');
}, { roles: ['parent'] });
