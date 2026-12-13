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
  const boolFields = ['aiNotesDone', 'dailyMcqDone', 'chapterTestDone', 'revisionDone', 'vocabDone', 'notesRead', 'conceptsReviewed', 'revisionMarked'];
  for (const field of boolFields) {
    if (typeof raw[field] === 'boolean') out[field] = raw[field];
  }
  if (typeof raw.customNotes === 'string') {
    out.customNotes = raw.customNotes.slice(0, 20000);
  }
  return out;
}

module.exports = {
  ALLOWED_ROLES,
  normalizeDifficulty,
  validateQuestionInput,
  validateUsername,
  validatePasswordStrength,
  sanitizeSectionFlags
};
