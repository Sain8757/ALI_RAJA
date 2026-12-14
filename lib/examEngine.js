'use strict';

const { generateOpaqueToken } = require('./security');
const { normalizeDifficulty, validateQuestionInput } = require('./validation');

function shuffleArray(list) {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function shuffleOptions(q) {
  if (!q || !Array.isArray(q.options) || q.options.length !== 4) return q;
  const order = shuffleArray([0, 1, 2, 3]);
  return {
    ...q,
    options: order.map((idx) => q.options[idx]),
    correctIndex: order.indexOf(q.correctIndex)
  };
}

/**
 * Deterministic procedural fallback generator for server-side paper completion when offline/bank < target.
 */
function buildProceduralMathVariants(chapter, countNeeded, existingNorms) {
  const results = [];
  let seed = 1;
  for (let i = 0; i < countNeeded * 3 && results.length < countNeeded; i++) {
    const a = (seed * 7 + 3) % 19 + 2;
    const b = (seed * 11 + 5) % 23 + 3;
    const x = (seed * 5 + 2) % 17 + 2;
    seed++;

    let qObj;
    const subjectId = chapter.subjectId || '';
    if (subjectId.startsWith('math')) {
      const rhs = a * x + b;
      const diff = i % 5 === 0 ? 'Hard' : (i % 2 === 0 ? 'Easy' : 'Moderate');
      qObj = {
        id: `srvgen-${chapter.id}-${Date.now().toString(36)}-${i}`,
        subjectId,
        chapterId: chapter.id,
        subject: subjectId,
        chapter: chapter.id,
        topic: chapter.title,
        difficulty: diff,
        type: 'application',
        question: `[${chapter.title}] Find the value of x if ${a}x + ${b} = ${rhs}.`,
        options: [`${x}`, `${x + 1}`, `${x - 1}`, `${x + 2}`],
        correctIndex: 0,
        explanation: `${a}x = ${rhs} - ${b} = ${a * x}, so x = ${x}.`,
        concept: 'Linear balance and algebraic simplification.',
        source: 'Verified Procedural Variant',
        isAIGenerated: false
      };
    } else {
      break;
    }

    const norm = qObj.question.toLowerCase();
    if (!existingNorms.has(norm)) {
      existingNorms.add(norm);
      results.push(shuffleOptions(qObj));
    }
  }
  return results;
}

/**
 * Allocate question counts using a stable 40/40/20 Easy/Moderate/Hard mix.
 */
function buildDifficultyQuotas(questionCount, mode = 'Mixed') {
  const total = Math.max(0, Math.floor(Number(questionCount) || 0));
  const quotas = { Easy: 0, Moderate: 0, Hard: 0 };
  if (Object.prototype.hasOwnProperty.call(quotas, mode)) {
    quotas[mode] = total;
    return quotas;
  }

  const weights = { Easy: 40, Moderate: 40, Hard: 20 };
  const difficulties = Object.keys(weights);

  for (let assigned = 0; assigned < total; assigned++) {
    const nextPosition = assigned + 1;
    const nextDifficulty = difficulties.reduce((best, difficulty) => {
      const deficit = (nextPosition * weights[difficulty]) / 100 - quotas[difficulty];
      const bestDeficit = (nextPosition * weights[best]) / 100 - quotas[best];
      return deficit > bestDeficit ? difficulty : best;
    }, difficulties[0]);
    quotas[nextDifficulty]++;
  }

  return quotas;
}

/**
 * Allocate per-chapter difficulty quotas so that total across all selected chapters
 * sums cleanly to 10 Easy / 10 Moderate / 5 Hard for a 25-question Mixed exam.
 */
function allocateSelectedChapterQuotas(chapterCountList, mode = 'Mixed') {
  const total = chapterCountList.reduce((sum, count) => sum + count, 0);
  if (['Easy', 'Moderate', 'Hard'].includes(mode)) {
    return chapterCountList.map((count) => ({
      Easy: mode === 'Easy' ? count : 0,
      Moderate: mode === 'Moderate' ? count : 0,
      Hard: mode === 'Hard' ? count : 0
    }));
  }

  const pattern = ['Easy', 'Moderate', 'Easy', 'Moderate', 'Hard'];
  const slots = [];
  for (let i = 0; i < total; i++) {
    slots.push(pattern[i % pattern.length]);
  }

  let cursor = 0;
  return chapterCountList.map((count) => {
    const quotas = { Easy: 0, Moderate: 0, Hard: 0 };
    for (let j = 0; j < count; j++) {
      const diff = slots[cursor++] || 'Moderate';
      quotas[diff]++;
    }
    return quotas;
  });
}

/**
 * Select questions matching target difficulty distribution while avoiding recently used IDs.
 */
function selectQuestionsWithDistribution(pool, targetCount, distribution, recentIdsSet) {
  const validPool = pool.filter((q) => Array.isArray(q.options) && q.options.length === 4 && Number.isInteger(q.correctIndex));
  const unseen = shuffleArray(validPool.filter((q) => !recentIdsSet.has(q.id)));
  const seen = shuffleArray(validPool.filter((q) => recentIdsSet.has(q.id)));
  const orderedPool = [...unseen, ...seen];

  const chosen = [];
  const usedIds = new Set();

  if (distribution) {
    for (const [diffKey, want] of Object.entries(distribution)) {
      const matches = orderedPool.filter((q) => normalizeDifficulty(q.difficulty) === diffKey && !usedIds.has(q.id));
      for (const q of matches.slice(0, want)) {
        chosen.push(shuffleOptions(q));
        usedIds.add(q.id);
      }
    }
  }

  for (const q of orderedPool) {
    if (chosen.length >= targetCount) break;
    if (!usedIds.has(q.id)) {
      chosen.push(shuffleOptions(q));
      usedIds.add(q.id);
    }
  }

  return chosen.slice(0, targetCount);
}

/**
 * Grade a submitted examination strictly against the frozen answer key.
 */
function gradeFrozenExam({ frozenExam, answersMap, questionTimesMap, markedReviewMap, autoSubmitted, submittedAt }) {
  const items = frozenExam.questionsSnapshot.map((q, idx) => {
    const rawSel = answersMap && answersMap[q.id] !== undefined ? answersMap[q.id] : null;
    const selectedIndex = (rawSel !== null && Number.isInteger(Number(rawSel)) && Number(rawSel) >= 0 && Number(rawSel) <= 3)
      ? Number(rawSel)
      : null;
    const isAttempted = selectedIndex !== null;
    const isCorrect = isAttempted && selectedIndex === q.correctIndex;

    return {
      number: idx + 1,
      questionId: q.id,
      subject: q.subject || q.subjectId,
      chapter: q.chapter || q.chapterId,
      topic: q.topic || 'Core Concept',
      difficulty: normalizeDifficulty(q.difficulty),
      selectedIndex,
      correctIndex: q.correctIndex,
      isCorrect,
      markedReview: Boolean(markedReviewMap && markedReviewMap[q.id]),
      timeSpentSec: Math.max(0, Number((questionTimesMap && questionTimesMap[q.id]) || 0)),
      questionSnapshot: q
    };
  });

  const correctCount = items.filter((it) => it.isCorrect).length;
  const attemptedCount = items.filter((it) => it.selectedIndex !== null).length;
  const incorrectCount = attemptedCount - correctCount;
  const unattemptedCount = items.length - attemptedCount;

  const marksPerQ = Number(frozenExam.marksPerQuestion || 1);
  const negVal = frozenExam.negativeMarking ? Number(frozenExam.negativeMarkValue || 0) : 0;
  const rawScore = correctCount * marksPerQ - incorrectCount * negVal;
  const score = Math.max(0, Number(rawScore.toFixed(2)));
  const maxScore = items.length * marksPerQ;
  const percentage = maxScore > 0 ? Math.round((score / maxScore) * 100) : 0;
  const accuracy = attemptedCount > 0 ? Math.round((correctCount / attemptedCount) * 100) : 0;

  const startedMs = new Date(frozenExam.startedAt).getTime();
  const submittedMs = Math.min(new Date(submittedAt || Date.now()).getTime(), new Date(frozenExam.deadlineAt).getTime());
  const timeUsedSec = Math.max(1, Math.min(frozenExam.durationSec, Math.round((submittedMs - startedMs) / 1000)));
  const avgTimePerQuestionSec = items.length > 0 ? Math.round(timeUsedSec / items.length) : 0;

  return {
    items,
    totalQuestions: items.length,
    attemptedCount,
    correctCount,
    incorrectCount,
    unattemptedCount,
    score,
    maxScore,
    percentage,
    accuracy,
    timeUsedSec,
    avgTimePerQuestionSec,
    autoSubmitted: Boolean(autoSubmitted),
    submittedAt: new Date(submittedMs)
  };
}

function validateFrozenQuestionList(questions, validSubjects, validChapters) {
  const valid = [];
  for (const q of questions) {
    const check = validateQuestionInput(q, validSubjects, validChapters);
    if (check.valid) valid.push(check.question);
  }
  return valid;
}

function newAttemptId(prefix = 'att') {
  return `${prefix}_${Date.now().toString(36)}_${generateOpaqueToken(6)}`;
}

module.exports = {
  shuffleArray,
  shuffleOptions,
  buildProceduralMathVariants,
  buildDifficultyQuotas,
  allocateSelectedChapterQuotas,
  selectQuestionsWithDistribution,
  gradeFrozenExam,
  validateFrozenQuestionList,
  newAttemptId
};
