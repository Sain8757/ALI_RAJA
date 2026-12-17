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

function pickUniqueDistractors(correctValue, poolValues, needed = 3) {
  const normCorrect = String(correctValue || '').trim().toLowerCase();
  const seen = new Set([normCorrect]);
  const out = [];
  for (const val of shuffleArray(poolValues)) {
    const clean = String(val || '').trim();
    const norm = clean.toLowerCase();
    if (!clean || seen.has(norm)) continue;
    seen.add(norm);
    out.push(clean);
    if (out.length >= needed) break;
  }
  return out;
}

/**
 * Build verified NCERT-grounded MCQs from a chapter's AI Notes, Formulas, Glossary,
 * and procedural math variants so 50/100-question exams never fail short when Gemini quota is limited.
 */
function buildChapterAutoFillQuestions({ chapter, aiNotes = null, glossary = [], countNeeded = 0, existingNorms = new Set() }) {
  if (!chapter || countNeeded <= 0) return [];
  const results = [];
  const subjectId = chapter.subjectId || '';
  const notesContent = (aiNotes && aiNotes.content && typeof aiNotes.content === 'object') ? aiNotes.content : {};
  const defs = Array.isArray(notesContent.importantDefinitions) ? notesContent.importantDefinitions.filter((d) => d && d.term && d.definition) : [];
  const formulas = Array.isArray(notesContent.formulas) ? notesContent.formulas.filter((f) => f && f.name && f.formula) : [];
  const words = Array.isArray(glossary) ? glossary.filter((w) => w && w.word && (w.englishMeaning || w.hindiMeaning)) : [];
  const uidPrefix = `autofill-${chapter.id}-${Date.now().toString(36)}`;

  const pushIfUnique = (rawQ) => {
    if (results.length >= countNeeded) return;
    const norm = String(rawQ.question || '').trim().toLowerCase();
    if (!norm || existingNorms.has(norm)) return;
    if (!Array.isArray(rawQ.options) || rawQ.options.length !== 4) return;
    const uniqueOpts = new Set(rawQ.options.map((o) => String(o || '').trim().toLowerCase()).filter(Boolean));
    if (uniqueOpts.size !== 4) return;
    existingNorms.add(norm);
    results.push(shuffleOptions(rawQ));
  };

  // 1. Definition-based MCQs from chapter AI Notes
  const allTerms = [
    ...defs.map((d) => d.term),
    ...words.map((w) => w.word),
    ...(Array.isArray(chapter.importantConcepts) ? chapter.importantConcepts.slice(0, 6) : [])
  ];
  defs.forEach((d, idx) => {
    if (results.length >= countNeeded) return;
    const dist = pickUniqueDistractors(d.term, allTerms, 3);
    if (dist.length < 3) return;
    pushIfUnique({
      id: `${uidPrefix}-def-${idx}`,
      subjectId,
      chapterId: chapter.id,
      subject: subjectId,
      chapter: chapter.id,
      topic: d.term,
      difficulty: idx % 2 === 0 ? 'Easy' : 'Moderate',
      type: 'factual',
      question: `[${chapter.title}] Which NCERT term is defined as: "${String(d.definition).slice(0, 220)}"?`,
      options: [String(d.term).trim(), ...dist],
      correctIndex: 0,
      explanation: `${d.term}: ${d.definition}`,
      concept: d.term,
      source: 'NCERT Notes Question Bank',
      isAIGenerated: false
    });
  });

  // 2. Formula / Rule MCQs from chapter AI Notes
  const allFormulaStrings = formulas.map((f) => f.formula);
  formulas.forEach((f, idx) => {
    if (results.length >= countNeeded) return;
    const dist = pickUniqueDistractors(f.formula, allFormulaStrings, 3);
    if (dist.length < 3) return;
    pushIfUnique({
      id: `${uidPrefix}-frm-${idx}`,
      subjectId,
      chapterId: chapter.id,
      subject: subjectId,
      chapter: chapter.id,
      topic: f.name,
      difficulty: 'Moderate',
      type: 'conceptual',
      question: `[${chapter.title}] Identify the correct formula or rule for "${f.name}":`,
      options: [String(f.formula).trim(), ...dist],
      correctIndex: 0,
      explanation: `${f.name}: ${f.formula}${f.explanation ? ' — ' + f.explanation : ''}`,
      concept: f.name,
      source: 'NCERT Notes Question Bank',
      isAIGenerated: false
    });
  });

  // 3. Vocabulary meaning, synonym & antonym MCQs from chapter Glossary
  const allMeanings = words.map((w) => w.englishMeaning).filter(Boolean);
  const allWordsList = words.map((w) => w.word).filter(Boolean);
  const allSynonyms = words.flatMap((w) => Array.isArray(w.synonyms) ? w.synonyms : []);
  const allAntonyms = words.flatMap((w) => Array.isArray(w.antonyms) ? w.antonyms : []);

  words.forEach((w, idx) => {
    if (results.length >= countNeeded) return;
    if (w.englishMeaning) {
      const distM = pickUniqueDistractors(w.englishMeaning, allMeanings, 3);
      if (distM.length === 3) {
        pushIfUnique({
          id: `${uidPrefix}-vm-${idx}`,
          subjectId,
          chapterId: chapter.id,
          subject: subjectId,
          chapter: chapter.id,
          topic: 'Chapter Vocabulary',
          difficulty: 'Easy',
          type: 'factual',
          question: `[${chapter.title}] What is the meaning of "${w.word}" in NCERT context?`,
          options: [String(w.englishMeaning).trim(), ...distM],
          correctIndex: 0,
          explanation: `"${w.word}" means: ${w.englishMeaning}${w.hindiMeaning ? ` (${w.hindiMeaning})` : ''}.`,
          concept: w.word,
          source: 'NCERT Glossary Question Bank',
          isAIGenerated: false
        });
      }
    }

    const syn = Array.isArray(w.synonyms) ? w.synonyms[0] : null;
    if (syn && results.length < countNeeded) {
      const distS = pickUniqueDistractors(syn, [...allWordsList, ...allSynonyms], 3);
      if (distS.length === 3) {
        pushIfUnique({
          id: `${uidPrefix}-vs-${idx}`,
          subjectId,
          chapterId: chapter.id,
          subject: subjectId,
          chapter: chapter.id,
          topic: 'Vocabulary Synonyms',
          difficulty: 'Moderate',
          type: 'application',
          question: `[${chapter.title}] Choose the synonym (similar meaning word) for "${w.word}":`,
          options: [String(syn).trim(), ...distS],
          correctIndex: 0,
          explanation: `"${syn}" is a synonym of "${w.word}" (${w.englishMeaning || ''}).`,
          concept: `${w.word} ≈ ${syn}`,
          source: 'NCERT Glossary Question Bank',
          isAIGenerated: false
        });
      }
    }

    const ant = Array.isArray(w.antonyms) ? w.antonyms[0] : null;
    if (ant && results.length < countNeeded) {
      const distA = pickUniqueDistractors(ant, [...allWordsList, ...allAntonyms], 3);
      if (distA.length === 3) {
        pushIfUnique({
          id: `${uidPrefix}-va-${idx}`,
          subjectId,
          chapterId: chapter.id,
          subject: subjectId,
          chapter: chapter.id,
          topic: 'Vocabulary Antonyms',
          difficulty: 'Hard',
          type: 'application',
          question: `[${chapter.title}] Which word is an antonym (opposite) of "${w.word}"?`,
          options: [String(ant).trim(), ...distA],
          correctIndex: 0,
          explanation: `"${ant}" is an opposite of "${w.word}".`,
          concept: `${w.word} ≠ ${ant}`,
          source: 'NCERT Glossary Question Bank',
          isAIGenerated: false
        });
      }
    }
  });

  // 4. Math procedural algebraic / numeric variants if still short
  if (results.length < countNeeded && subjectId.startsWith('math')) {
    const mathVars = buildProceduralMathVariants(chapter, countNeeded - results.length, existingNorms);
    results.push(...mathVars);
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

function buildGeminiLockScope(examType, chapterId) {
  const cleanType = String(examType || '').trim();
  const cleanCh = String(chapterId || '').trim();
  if (!cleanCh) return null;
  if (!['daily_chapter', 'chapter_test', 'chapter_practice'].includes(cleanType)) return null;
  return `${cleanType}:${cleanCh}`;
}

function computeNextGeminiLock({
  prevLock = null,
  examType,
  chapterId,
  attemptId = null,
  title = '',
  questionIds = [],
  correctCount = 0,
  totalQuestions = 0,
  usedGemini = false,
  isSubmission = false
}) {
  const scope = buildGeminiLockScope(examType, chapterId);
  if (!scope) return null;

  const cleanIds = Array.isArray(questionIds) && questionIds.length > 0
    ? questionIds
    : (Array.isArray(prevLock?.questionIds) ? prevLock.questionIds : []);
  const total = Math.max(0, Number(totalQuestions || prevLock?.totalQuestions || cleanIds.length));
  const correct = Math.max(0, Number(correctCount || 0));

  if (!isSubmission) {
    if (prevLock && prevLock.locked) return prevLock;
    if (!usedGemini || cleanIds.length === 0) return prevLock;
    return {
      scope,
      examType,
      chapterId,
      locked: true,
      attemptId: attemptId || prevLock?.attemptId || null,
      title: String(title || prevLock?.title || '').trim(),
      questionIds: cleanIds,
      totalQuestions: total,
      lastCorrectCount: 0,
      bestCorrectCount: 0,
      attemptsOnPaper: 0,
      lockedAt: Date.now(),
      unlockedAt: null
    };
  }

  const shouldEvaluate = Boolean(prevLock?.locked) || Boolean(usedGemini);
  if (!shouldEvaluate || total === 0) return prevLock;

  const isMastered = correct >= total;
  return {
    scope,
    examType,
    chapterId,
    locked: !isMastered,
    attemptId: prevLock?.attemptId || attemptId || null,
    title: String(prevLock?.title || title || '').trim(),
    questionIds: cleanIds,
    totalQuestions: total,
    lastCorrectCount: correct,
    bestCorrectCount: Math.max(Number(prevLock?.bestCorrectCount || 0), correct),
    attemptsOnPaper: Number(prevLock?.attemptsOnPaper || 0) + 1,
    lockedAt: prevLock?.lockedAt || Date.now(),
    unlockedAt: isMastered ? Date.now() : null
  };
}

function buildBalancedParentDocSets(docQuestions, setSize = 100) {
  const clean = (Array.isArray(docQuestions) ? docQuestions : [])
    .filter((q) => q && q.isParentDoc && !q.disabledByParent)
    .slice()
    .sort((a, b) => String(a.id || '').localeCompare(String(b.id || ''), undefined, { numeric: true }));

  if (clean.length === 0) return [];
  const easy = clean.filter((q) => String(q.difficulty || '').toLowerCase() === 'easy');
  const hard = clean.filter((q) => {
    const d = String(q.difficulty || '').toLowerCase();
    return d === 'hard' || d === 'difficult';
  });
  const mod = clean.filter((q) => {
    const d = String(q.difficulty || '').toLowerCase();
    return d !== 'easy' && d !== 'hard' && d !== 'difficult';
  });

  const ordered = [];
  const buckets = [
    { list: easy, idx: 0, weight: easy.length },
    { list: mod, idx: 0, weight: mod.length },
    { list: hard, idx: 0, weight: hard.length }
  ];
  while (ordered.length < clean.length) {
    let best = null;
    for (const b of buckets) {
      if (b.idx >= b.list.length) continue;
      const ratio = b.idx / b.weight;
      if (!best || ratio < best.ratio) {
        best = { bucket: b, ratio };
      }
    }
    if (!best) break;
    ordered.push(best.bucket.list[best.bucket.idx++]);
  }

  const size = Math.max(10, Number(setSize) || 100);
  const sets = [];
  for (let start = 0; start < ordered.length; start += size) {
    const slice = ordered.slice(start, start + size);
    sets.push({
      setIndex: sets.length,
      startNum: start + 1,
      endNum: start + slice.length,
      questions: slice
    });
  }
  return sets;
}

function isParentDocAiUnlocked(chapterState, docBatchId, totalSets = 1) {
  const st = chapterState && typeof chapterState === 'object' ? chapterState : {};
  const batchId = docBatchId || 'parent_doc';
  const ctDone = st.parentDocChapterTestDoneFor === batchId;
  if (!ctDone) return false;
  if (st.parentDocDailyTestDoneFor === batchId) return true;
  const setsNeeded = Math.max(1, Number(totalSets) || 1);
  if (st.parentDocDailySetsBatch !== batchId || !Array.isArray(st.parentDocCompletedSets)) return false;
  const completed = new Set(st.parentDocCompletedSets);
  for (let i = 0; i < setsNeeded; i++) {
    if (!completed.has(i)) return false;
  }
  return true;
}

module.exports = {
  shuffleArray,
  shuffleOptions,
  buildProceduralMathVariants,
  buildChapterAutoFillQuestions,
  buildDifficultyQuotas,
  allocateSelectedChapterQuotas,
  selectQuestionsWithDistribution,
  buildBalancedParentDocSets,
  isParentDocAiUnlocked,
  gradeFrozenExam,
  validateFrozenQuestionList,
  newAttemptId,
  buildGeminiLockScope,
  computeNextGeminiLock
};
