'use strict';

const ALLOWED_DIFFICULTIES = ['Easy', 'Moderate', 'Difficult', 'Hard'];
const ALLOWED_ROLES = ['student', 'parent'];

function normalizeDifficulty(raw) {
  const val = String(raw || '').trim();
  if (val === 'Hard') return 'Hard';
  if (val === 'Difficult') return 'Hard';
  if (val === 'Easy') return 'Easy';
  return 'Moderate';
}

function validateQuestionInput(raw, validSubjects = null, validChapters = null) {
  const errors = [];
  if (!raw || typeof raw !== 'object') {
    return { valid: false, errors: ['Question must be an object.'] };
  }

  const questionText = String(raw.question || '').trim();
  if (questionText.length < 6) {
    errors.push('Question text must be at least 6 characters.');
  }

  if (!Array.isArray(raw.options) || raw.options.length !== 4) {
    errors.push('Question must have exactly 4 options.');
  } else if (raw.options.some((o) => typeof o !== 'string' || !o.trim())) {
    errors.push('All 4 options must be non-empty strings.');
  }

  let correctIndex = Number.isInteger(raw.correctIndex) ? raw.correctIndex : -1;
  if ((correctIndex < 0 || correctIndex > 3) && typeof raw.correctAnswer === 'string') {
    const trimmed = raw.correctAnswer.trim().toUpperCase();
    const map = { A: 0, B: 1, C: 2, D: 3 };
    if (Object.prototype.hasOwnProperty.call(map, trimmed)) {
      correctIndex = map[trimmed];
    } else if (Array.isArray(raw.options)) {
      correctIndex = raw.options.findIndex((o) => String(o).trim() === raw.correctAnswer.trim());
    }
  }
  if (correctIndex < 0 || correctIndex > 3) {
    errors.push('correctIndex must be an integer between 0 and 3.');
  }

  const subjectId = String(raw.subjectId || raw.subject || '').trim();
  const chapterId = String(raw.chapterId || raw.chapter || '').trim();

  if (!subjectId || (validSubjects && !validSubjects.has(subjectId))) {
    errors.push(`Invalid subjectId: ${subjectId}`);
  }
  if (!chapterId || (validChapters && !validChapters.has(chapterId))) {
    errors.push(`Invalid chapterId: ${chapterId}`);
  }

  const normalized = {
    id: String(raw.id || `q-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`).trim(),
    subjectId,
    chapterId,
    subject: subjectId,
    chapter: chapterId,
    topic: String(raw.topic || 'Core Concept').trim().slice(0, 120),
    difficulty: ALLOWED_DIFFICULTIES.includes(raw.difficulty) ? normalizeDifficulty(raw.difficulty) : 'Moderate',
    type: ['conceptual', 'application', 'factual', 'mistake_remediation'].includes(raw.type)
      ? raw.type
      : 'conceptual',
    question: questionText,
    options: Array.isArray(raw.options) ? raw.options.map((o) => String(o).trim()) : [],
    correctIndex,
    explanation: String(raw.explanation || 'Review the chapter notes for this concept.').trim(),
    concept: String(raw.concept || '').trim().slice(0, 240),
    source: String(raw.source || 'Verified Syllabus Bank').trim().slice(0, 120)
  };

  return {
    valid: errors.length === 0,
    errors,
    question: normalized
  };
}

function validateUsername(username) {
  const val = String(username || '').trim().toLowerCase();
  return val === 'ali.raja' || val === 'parent' ? val : null;
}

function validatePasswordStrength(password) {
  if (typeof password !== 'string' || password.length < 8 || password.length > 128) {
    return 'Password must be between 8 and 128 characters.';
  }
  return null;
}

function sanitizeSectionFlags(raw) {
  const out = {};
  const boolFields = ['aiNotesDone', 'dailyMcqDone', 'chapterTestDone', 'revisionDone', 'vocabDone', 'ncertDone', 'videoDone', 'notesRead', 'conceptsReviewed', 'revisionMarked', 'notesBookmarked', 'conceptGuideDone', 'conceptQuizPassed'];
  for (const field of boolFields) {
    if (typeof raw[field] === 'boolean') out[field] = raw[field];
  }
  if (typeof raw.customNotes === 'string') {
    out.customNotes = raw.customNotes.slice(0, 20000);
  }
  if (raw.watchedVideos && typeof raw.watchedVideos === 'object' && !Array.isArray(raw.watchedVideos)) {
    const cleanWatched = {};
    for (const [vid, flag] of Object.entries(raw.watchedVideos).slice(0, 12)) {
      const cleanId = String(vid || '').trim().slice(0, 32);
      if (cleanId && typeof flag === 'boolean') cleanWatched[cleanId] = flag;
    }
    out.watchedVideos = cleanWatched;
  }
  if (raw.videoNotes && typeof raw.videoNotes === 'object' && !Array.isArray(raw.videoNotes)) {
    const cleanNotes = {};
    for (const [vid, list] of Object.entries(raw.videoNotes).slice(0, 12)) {
      const cleanId = String(vid || '').trim().slice(0, 32);
      if (!cleanId || !Array.isArray(list)) continue;
      cleanNotes[cleanId] = list
        .filter((item) => item && typeof item.note === 'string' && item.note.trim())
        .slice(0, 30)
        .map((item) => ({
          time: String(item.time || '').trim().slice(0, 20),
          note: String(item.note || '').trim().slice(0, 300),
          createdAt: Number(item.createdAt) || Date.now()
        }));
    }
    out.videoNotes = cleanNotes;
  }
  for (const numField of ['revisionCount', 'lastRevisedAt', 'nextRevisionAt', 'notesTimeSec', 'vocabTimeSec', 'ncertTimeSec', 'videoTimeSec', 'conceptTimeSec', 'conceptQuizBestPct']) {
    if (typeof raw[numField] === 'number' && Number.isFinite(raw[numField]) && raw[numField] >= 0) {
      out[numField] = Math.floor(raw[numField]);
    }
  }
  if (Array.isArray(raw.revisedFormulaKeys)) {
    out.revisedFormulaKeys = [...new Set(
      raw.revisedFormulaKeys
        .map((k) => String(k || '').trim().slice(0, 40))
        .filter(Boolean)
    )].slice(0, 60);
  }
  for (const docField of ['parentDocChapterTestDoneFor', 'parentDocDailyTestDoneFor', 'parentDocDailySetsBatch']) {
    if (typeof raw[docField] === 'string' && raw[docField].trim()) {
      out[docField] = raw[docField].trim().slice(0, 80);
    }
  }
  if (Array.isArray(raw.parentDocCompletedSets)) {
    out.parentDocCompletedSets = [...new Set(
      raw.parentDocCompletedSets
        .map((n) => Number(n))
        .filter((n) => Number.isInteger(n) && n >= 0 && n < 50)
    )];
  }
  return out;
}

function extractYouTubeVideoId(rawUrl) {
  const input = String(rawUrl || '').trim();
  if (!input) return null;
  if (/^[A-Za-z0-9_-]{11}$/.test(input)) return input;
  let url;
  try {
    url = new URL(input.startsWith('http://') || input.startsWith('https://') ? input : `https://${input}`);
  } catch (_err) {
    return null;
  }
  const host = url.hostname.toLowerCase().replace(/^www\./, '').replace(/^m\./, '');
  let id = null;
  if (host === 'youtu.be') {
    id = url.pathname.split('/').filter(Boolean)[0] || null;
  } else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    if (url.pathname === '/watch') {
      id = url.searchParams.get('v');
    } else {
      const parts = url.pathname.split('/').filter(Boolean);
      if (['embed', 'shorts', 'live', 'v'].includes(parts[0]) && parts[1]) {
        id = parts[1];
      }
    }
  }
  return id && /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null;
}

function extractYouTubePlaylistId(rawUrl) {
  const input = String(rawUrl || '').trim();
  if (!input) return null;
  let url;
  try {
    url = new URL(input.startsWith('http://') || input.startsWith('https://') ? input : `https://${input}`);
  } catch (_err) {
    return null;
  }
  const host = url.hostname.toLowerCase().replace(/^www\./, '').replace(/^m\./, '');
  if (host !== 'youtube.com' && host !== 'youtube-nocookie.com' && host !== 'youtu.be') return null;
  const listId = url.searchParams.get('list');
  return listId && /^[A-Za-z0-9_-]{10,64}$/.test(listId) ? listId : null;
}

function validateChapterVideosInput(rawVideos) {
  if (!Array.isArray(rawVideos)) {
    return { valid: false, errors: ['Videos list must be an array.'], videos: [] };
  }
  if (rawVideos.length > 12) {
    return { valid: false, errors: ['Maximum 12 YouTube videos allowed per chapter.'], videos: [] };
  }
  const videos = [];
  const seenIds = new Set();
  const errors = [];
  for (let i = 0; i < rawVideos.length; i++) {
    const item = rawVideos[i] || {};
    const url = String(item.url || '').trim();
    if (!url) continue;
    const videoId = extractYouTubeVideoId(url);
    const playlistId = extractYouTubePlaylistId(url);
    if (!videoId && !playlistId) {
      errors.push(`Video #${i + 1} is not a valid YouTube link or playlist.`);
      continue;
    }
    const effectiveKey = videoId || `pl_${playlistId}`;
    if (seenIds.has(effectiveKey)) {
      errors.push(`Video #${i + 1} is a duplicate of another video in this chapter.`);
      continue;
    }
    seenIds.add(effectiveKey);
    videos.push({
      id: String(item.id || (videoId ? `yt_${videoId}` : `pl_${playlistId}`)).trim(),
      videoId: effectiveKey,
      ...(playlistId ? { playlistId, isPlaylist: true } : {}),
      url: videoId
        ? `https://www.youtube.com/watch?v=${videoId}${playlistId ? `&list=${playlistId}` : ''}`
        : `https://www.youtube.com/playlist?list=${playlistId}`,
      title: String(item.title || (playlistId ? `Playlist ${videos.length + 1}` : `Chapter Video ${videos.length + 1}`)).trim().slice(0, 140) || `Chapter Video ${videos.length + 1}`,
      addedAt: item.addedAt || Date.now()
    });
  }
  return { valid: errors.length === 0, errors, videos };
}

function validateCoverImageDataUrl(raw) {
  if (raw === null || raw === '') return { valid: true, value: null };
  if (typeof raw !== 'string') {
    return { valid: false, error: 'Cover image must be a valid image data URL.' };
  }
  const trimmed = raw.trim();
  if (!/^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)) {
    return { valid: false, error: 'Unsupported cover image format. Use JPG, PNG, or WebP.' };
  }
  if (trimmed.length > 900 * 1024) {
    return { valid: false, error: 'Cover image is too large. Please upload a smaller image.' };
  }
  return { valid: true, value: trimmed };
}

module.exports = {
  ALLOWED_ROLES,
  normalizeDifficulty,
  validateQuestionInput,
  validateUsername,
  validatePasswordStrength,
  sanitizeSectionFlags,
  extractYouTubeVideoId,
  extractYouTubePlaylistId,
  validateChapterVideosInput,
  validateCoverImageDataUrl
};
