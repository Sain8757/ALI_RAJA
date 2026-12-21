'use strict';

const zlib = require('zlib');
const { validateQuestionInput } = require('./validation');

function decodeXmlEntities(str) {
  return String(str || '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_m, n) => {
      const code = Number(n);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    })
    .replace(/&#x([0-9a-f]+);/gi, (_m, h) => {
      const code = parseInt(h, 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    });
}

function xmlToPlainText(xmlStr) {
  const withStructure = String(xmlStr || '')
    .replace(/<w:p\b[^>]*>/gi, '\n')
    .replace(/<\/w:p>/gi, '')
    .replace(/<w:br\b[^>]*\/?>/gi, '\n')
    .replace(/<w:tab\b[^>]*\/?>/gi, '\t')
    .replace(/<\/w:tc>/gi, '  ')
    .replace(/<\/w:tr>/gi, '\n')
    .replace(/<[^>]+>/g, '');
  return decodeXmlEntities(withStructure)
    .replace(/\r\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Extract readable plain text from a .docx ZIP Buffer using Node built-in zlib
 * and Central Directory headers (handles Word / Google Docs / Pages data descriptors).
 */
function extractTextFromDocxBuffer(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 30) {
    throw new Error('Invalid .docx file buffer.');
  }

  // Locate End of Central Directory (PK\x05\x06) searching backward
  let eocdOffset = -1;
  const minScan = Math.max(0, buf.length - 65560);
  for (let i = buf.length - 22; i >= minScan; i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset < 0) {
    throw new Error('Could not read .docx ZIP directory. Save as .docx or paste text.');
  }

  const totalEntries = buf.readUInt16LE(eocdOffset + 10);
  const cdOffset = buf.readUInt32LE(eocdOffset + 16);
  const chunks = [];

  let ptr = cdOffset;
  for (let idx = 0; idx < totalEntries && ptr + 46 <= eocdOffset; idx++) {
    if (buf.readUInt32LE(ptr) !== 0x02014b50) break;
    const method = buf.readUInt16LE(ptr + 10);
    const compSize = buf.readUInt32LE(ptr + 20);
    const nameLen = buf.readUInt16LE(ptr + 28);
    const extraLen = buf.readUInt16LE(ptr + 30);
    const commentLen = buf.readUInt16LE(ptr + 32);
    const localHeaderOffset = buf.readUInt32LE(ptr + 42);
    const fileName = buf.toString('utf8', ptr + 46, ptr + 46 + nameLen);
    ptr += 46 + nameLen + extraLen + commentLen;

    if (fileName !== 'word/document.xml' && fileName !== 'word/footnotes.xml') {
      continue;
    }
    if (localHeaderOffset + 30 > buf.length || buf.readUInt32LE(localHeaderOffset) !== 0x04034b50) {
      continue;
    }
    const lhNameLen = buf.readUInt16LE(localHeaderOffset + 26);
    const lhExtraLen = buf.readUInt16LE(localHeaderOffset + 28);
    const dataStart = localHeaderOffset + 30 + lhNameLen + lhExtraLen;
    const dataEnd = dataStart + compSize;
    if (dataEnd > buf.length) continue;

    const compressedSlice = buf.subarray(dataStart, dataEnd);
    const rawXml = method === 8
      ? zlib.inflateRawSync(compressedSlice).toString('utf8')
      : compressedSlice.toString('utf8');
    const txt = xmlToPlainText(rawXml);
    if (txt) chunks.push(txt);
  }

  const combined = chunks.join('\n\n').trim();
  if (!combined) {
    throw new Error('No readable text found inside this .docx document.');
  }
  return combined;
}

/**
 * Split extracted question-document text into clean ~20-question batches without
 * breaking inside an MCQ, while carrying over any trailing Answer Key section.
 */
function splitQuestionsTextIntoBatches(rawText, options = {}) {
  const maxCharsPerBatch = Math.max(2000, Number(options.maxCharsPerBatch) || 5200);
  const maxQuestionsPerBatch = Math.max(8, Number(options.maxQuestionsPerBatch) || 20);
  const clean = String(rawText || '')
    .replace(/\r\n/g, '\n')
    .replace(/\u00a0/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  if (!clean) return { batches: [], answerKeyHint: '' };

  let bodyText = clean;
  let answerKeyHint = '';
  const tailStart = Math.floor(clean.length * 0.65);
  const keyMatch = clean.slice(tailStart).match(/\n\s*(?:answer\s*key|answers\s*:?|correct\s*answers)\b/i);
  if (keyMatch && typeof keyMatch.index === 'number') {
    const splitAt = tailStart + keyMatch.index;
    answerKeyHint = clean.slice(splitAt).trim().slice(0, 4500);
    bodyText = clean.slice(0, splitAt).trim();
  }

  // Split at question boundaries: e.g. "\nQ1.", "\n1.", "\n1)", "\n(1)"
  let segments = `\n${bodyText}`
    .split(/(?=\n\s*(?:Q(?:uestion)?\.?\s*\d{1,3}|\d{1,3}\s*[.)\]])\s+)/i)
    .map((s) => s.trim())
    .filter(Boolean);

  if (segments.length <= 1) {
    segments = bodyText
      .split(/\n{2,}/)
      .map((s) => s.trim())
      .filter(Boolean);
  }

  // Ensure no single oversized segment breaks Gemini output
  const normalizedSegments = [];
  for (const seg of segments) {
    if (seg.length <= maxCharsPerBatch) {
      normalizedSegments.push(seg);
      continue;
    }
    const lines = seg.split('\n');
    let bufStr = '';
    for (const ln of lines) {
      if ((bufStr.length + ln.length + 1) > maxCharsPerBatch && bufStr) {
        normalizedSegments.push(bufStr.trim());
        bufStr = ln;
      } else {
        bufStr = bufStr ? `${bufStr}\n${ln}` : ln;
      }
    }
    if (bufStr.trim()) normalizedSegments.push(bufStr.trim());
  }

  const batches = [];
  let current = [];
  let currentLen = 0;

  for (const seg of normalizedSegments) {
    const addLen = seg.length + 2;
    if (current.length > 0 && (current.length >= maxQuestionsPerBatch || (currentLen + addLen) > maxCharsPerBatch)) {
      batches.push(current.join('\n\n'));
      current = [];
      currentLen = 0;
    }
    current.push(seg);
    currentLen += addLen;
  }
  if (current.length > 0) {
    batches.push(current.join('\n\n'));
  }

  return { batches, answerKeyHint };
}

function stripMarkdownCodeFences(rawText) {
  const s = String(rawText || '').trim();
  const match = s.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return match ? match[1].trim() : s;
}

function normalizeJsonDifficulty(val) {
  const low = String(val || '').trim().toLowerCase();
  if (low === 'easy' || low === 'e') return 'Easy';
  if (low === 'hard' || low === 'difficult' || low === 'tough' || low === 'h') return 'Hard';
  return 'Moderate';
}

function resolveJsonCorrectIndex(raw, options) {
  if (Number.isInteger(raw.correctIndex) && raw.correctIndex >= 0 && raw.correctIndex <= 3) {
    return raw.correctIndex;
  }
  const numIdx = Number(raw.correctIndex);
  if (Number.isInteger(numIdx) && numIdx >= 0 && numIdx <= 3 && raw.correctIndex !== '' && raw.correctIndex !== null) {
    return numIdx;
  }
  const cand = raw.correctAnswer ?? raw.answer ?? raw.ans ?? raw.correctOption ?? '';
  const str = String(cand).trim();
  if (!str) return -1;
  const letterMatch = str.toUpperCase().match(/^(?:OPTION\s*)?([A-D])(?:\)|\.|:|\s|$)/);
  if (letterMatch) {
    return { A: 0, B: 1, C: 2, D: 3 }[letterMatch[1]];
  }
  if (/^[0-3]$/.test(str)) return Number(str);
  if (/^[1-4]$/.test(str)) return Number(str) - 1;
  if (Array.isArray(options)) {
    const exactIdx = options.findIndex((o) => String(o).trim().toLowerCase() === str.toLowerCase());
    if (exactIdx >= 0) return exactIdx;
  }
  return -1;
}

function parseParentDocJsonQuestions(rawInput, { chapterId, subjectId, docBatchId, createdBy = 'parent' }) {
  let parsed = rawInput;
  if (typeof rawInput === 'string') {
    const clean = stripMarkdownCodeFences(rawInput);
    parsed = JSON.parse(clean);
  }
  const rawList = Array.isArray(parsed)
    ? parsed
    : (Array.isArray(parsed?.questions)
      ? parsed.questions
      : (Array.isArray(parsed?.mcqs) ? parsed.mcqs : (Array.isArray(parsed?.data) ? parsed.data : null)));

  if (!Array.isArray(rawList) || rawList.length === 0) {
    throw new Error('JSON me "questions" array empty ya missing hai.');
  }

  const validSubs = new Set([subjectId]);
  const validChs = new Set([chapterId]);
  const cleanBatchId = String(docBatchId || `doc_${Date.now().toString(36)}`).replace(/[^a-zA-Z0-9_-]/g, '');
  const now = new Date();
  const validDocs = [];
  const errors = [];
  let skippedCount = 0;

  for (let i = 0; i < rawList.length && i < 1000; i++) {
    const item = rawList[i] || {};
    let options = item.options;
    if (options && !Array.isArray(options) && typeof options === 'object') {
      options = ['A', 'B', 'C', 'D'].map((k) => String(options[k] ?? options[k.toLowerCase()] ?? '').trim());
    } else if (Array.isArray(options)) {
      options = options.slice(0, 4).map((o) => String(o ?? '').trim());
    }

    const correctIndex = resolveJsonCorrectIndex(item, options);
    const check = validateQuestionInput({
      id: `docq_${chapterId}_${cleanBatchId}_j${i}`,
      subjectId,
      chapterId,
      topic: String(item.topic || 'Core Concept').trim(),
      difficulty: normalizeJsonDifficulty(item.difficulty),
      type: ['conceptual', 'application', 'factual'].includes(item.type) ? item.type : 'conceptual',
      question: String(item.question || item.q || '').trim(),
      options,
      correctIndex,
      explanation: String(item.explanation || item.solution || 'Review the chapter concept carefully.').trim(),
      concept: String(item.concept || '').trim(),
      source: 'Parent JSON Doc'
    }, validSubs, validChs);

    if (!check.valid) {
      skippedCount += 1;
      if (errors.length < 3) errors.push(`Q${i + 1}: ${check.errors.join(', ')}`);
      continue;
    }

    validDocs.push({
      ...check.question,
      questionId: check.question.id,
      ...(item.conceptKey || item.conceptId ? { conceptKey: String(item.conceptKey || item.conceptId).trim().slice(0, 40) } : {}),
      ...(item.conceptType ? { conceptType: String(item.conceptType).trim().slice(0, 120) } : {}),
      ...(item.shortcutTrick || item.trick ? { shortcutTrick: String(item.shortcutTrick || item.trick).trim().slice(0, 500) } : {}),
      isAIGenerated: false,
      isParentDoc: true,
      isCustomByParent: true,
      docBatchId: cleanBatchId,
      disabledByParent: false,
      verified: true,
      createdBy,
      createdAt: now,
      updatedAt: now
    });
  }

  return { validDocs, skippedCount, errors, docBatchId: cleanBatchId };
}

function parseParentAiNotesJson(rawInput, { chapterId, subjectId, userId = 'parent' }) {
  let parsed = rawInput;
  if (typeof rawInput === 'string') {
    parsed = JSON.parse(stripMarkdownCodeFences(rawInput));
  }
  const src = (parsed && parsed.content && typeof parsed.content === 'object') ? parsed.content : parsed;
  if (!src || typeof src !== 'object') {
    throw new Error('AI Notes JSON object valid nahi hai.');
  }

  const formatItemText = (x) => {
    if (x == null) return '';
    if (typeof x === 'string' || typeof x === 'number' || typeof x === 'boolean') return String(x).trim();
    if (typeof x === 'object') {
      const head = x.title || x.heading || x.term || x.name || x.concept || x.label || ((x.detail || x.details || x.explanation || x.text) ? x.point : '') || '';
      const body = x.text || x.detail || x.details || x.explanation || x.definition || (head === x.point ? '' : x.point) || x.description || x.content || x.value || '';
      if (head && body) return `${String(head).trim()}: ${String(body).trim()}`;
      if (head) return String(head).trim();
      if (body) return String(body).trim();
      if (Array.isArray(x.points)) return x.points.map((p) => String(p || '').trim()).filter(Boolean).join(' • ');
      return Object.values(x).map((v) => String(v || '').trim()).filter(Boolean).join(' — ');
    }
    return '';
  };

  const toStrArr = (arr, limit = 80) => {
    if (typeof arr === 'string' && arr.trim()) return [arr.trim()];
    if (!Array.isArray(arr)) return [];
    return arr.map(formatItemText).filter(Boolean).slice(0, limit);
  };

  const shortNotes = formatItemText(src.shortNotes || src.summary || src.overview || src.introduction || '');
  const detailedNotes = toStrArr(src.detailedNotes || src.explanation || src.sections, 60);
  const bulletPoints = toStrArr(src.bulletPoints || src.keyPoints || src.keyTakeaways || src.highlights, 100);
  const easyHindiExplanation = toStrArr(src.easyHindiExplanation || src.hindiExplanation || src.hindiSummary || src.hindiPoints, 80);
  const importantConcepts = toStrArr(src.importantConcepts || src.concepts || src.keyConcepts, 80);
  const examOrientedPoints = toStrArr(src.examOrientedPoints || src.examTips || src.jmiTips || src.tips, 80);
  const lastMinuteRevision = toStrArr(src.lastMinuteRevision || src.quickRevision || src.revisionNotes, 80);

  const importantDefinitions = Array.isArray(src.importantDefinitions || src.definitions)
    ? (src.importantDefinitions || src.definitions)
        .filter((d) => d && (d.term || d.word || d.name) && (d.definition || d.meaning || d.explanation))
        .slice(0, 100)
        .map((d) => ({
          term: String(d.term || d.word || d.name).trim(),
          definition: String(d.definition || d.meaning || d.explanation).trim()
        }))
    : [];

  const examples = Array.isArray(src.examples || src.solvedExamples)
    ? (src.examples || src.solvedExamples)
        .filter((ex) => ex && (ex.title || ex.problem || ex.question || ex.solution || ex.answer))
        .slice(0, 50)
        .map((ex) => ({
          title: String(ex.title || 'Example').trim(),
          problem: String(ex.problem || ex.question || '').trim(),
          solution: String(ex.solution || ex.answer || '').trim()
        }))
    : [];

  const formulas = Array.isArray(src.formulas || src.rules)
    ? (src.formulas || src.rules)
        .filter((f) => f && (f.name || f.formula || f.title))
        .slice(0, 60)
        .map((f) => ({
          name: String(f.name || f.title || 'Formula').trim(),
          formula: String(f.formula || f.equation || '').trim(),
          explanation: String(f.explanation || f.meaning || '').trim()
        }))
    : [];

  // Preserve any extra custom sections Claude returned so nothing gets hidden
  const knownKeys = new Set([
    'shortNotes', 'summary', 'overview', 'introduction',
    'detailedNotes', 'explanation', 'sections',
    'bulletPoints', 'keyPoints', 'keyTakeaways', 'highlights',
    'easyHindiExplanation', 'hindiExplanation', 'hindiSummary', 'hindiPoints',
    'importantDefinitions', 'definitions',
    'importantConcepts', 'concepts', 'keyConcepts',
    'examples', 'solvedExamples', 'formulas', 'rules',
    'examOrientedPoints', 'examTips', 'jmiTips', 'tips',
    'lastMinuteRevision', 'quickRevision', 'revisionNotes',
    'glossaryWords', 'vocabulary', 'words', 'extraSections', 'title', 'subject', 'chapter'
  ]);
  const extraSections = Array.isArray(src.extraSections) ? [...src.extraSections] : [];
  for (const [k, val] of Object.entries(src)) {
    if (knownKeys.has(k) || val == null) continue;
    const label = k.replace(/([A-Z])/g, ' $1').replace(/[_-]+/g, ' ').trim();
    const title = label.charAt(0).toUpperCase() + label.slice(1);
    const items = Array.isArray(val) ? toStrArr(val, 60) : (formatItemText(val) ? [formatItemText(val)] : []);
    if (items.length > 0) extraSections.push({ title, items });
  }

  if (!shortNotes && detailedNotes.length === 0 && bulletPoints.length === 0 && easyHindiExplanation.length === 0 && importantConcepts.length === 0 && extraSections.length === 0) {
    throw new Error('AI Notes JSON me shortNotes, detailedNotes, bulletPoints ya easyHindiExplanation hona zaroori hai.');
  }

  const now = new Date();
  const notesDoc = {
    id: `ainotes_${chapterId}`,
    chapterId,
    subjectId,
    type: 'notes',
    content: {
      shortNotes,
      detailedNotes,
      bulletPoints,
      easyHindiExplanation,
      importantDefinitions,
      importantConcepts,
      examples,
      formulas,
      examOrientedPoints,
      lastMinuteRevision,
      extraSections: extraSections.slice(0, 20)
    },
    model: 'claude-json',
    promptVersion: 'parent-json-v2',
    isParentImported: true,
    userId,
    createdAt: now,
    updatedAt: now
  };

  const glossaryWords = Array.isArray(src.glossaryWords || src.vocabulary || src.words)
    ? (src.glossaryWords || src.vocabulary || src.words)
    : [];
  return { notesDoc, glossaryWords };
}

function parseParentVocabJson(rawInput, { chapterId, subjectId }) {
  let parsed = rawInput;
  if (typeof rawInput === 'string') {
    parsed = JSON.parse(stripMarkdownCodeFences(rawInput));
  }
  const rawList = Array.isArray(parsed)
    ? parsed
    : (Array.isArray(parsed?.words)
      ? parsed.words
      : (Array.isArray(parsed?.vocabulary) ? parsed.vocabulary : (Array.isArray(parsed?.glossaryWords) ? parsed.glossaryWords : null)));

  if (!Array.isArray(rawList) || rawList.length === 0) {
    throw new Error('Vocabulary JSON me "words" array empty ya missing hai.');
  }

  const now = new Date();
  const docs = [];
  const seen = new Set();

  for (const w of rawList.slice(0, 150)) {
    const wordText = String(w?.word || '').trim();
    if (!wordText) continue;
    const slug = wordText.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
    if (!slug || seen.has(slug)) continue;
    seen.add(slug);

    const meanings = Array.isArray(w.meanings)
      ? w.meanings.map((m) => String(m || '').trim()).filter(Boolean).slice(0, 4)
      : [];
    const hindiMeanings = Array.isArray(w.hindiMeanings)
      ? w.hindiMeanings.map((m) => String(m || '').trim()).filter(Boolean).slice(0, 4)
      : [];
    const synonyms = Array.isArray(w.synonyms)
      ? w.synonyms.map((s) => String(s || '').trim()).filter(Boolean).slice(0, 3)
      : [];
    const antonyms = Array.isArray(w.antonyms)
      ? w.antonyms.map((a) => String(a || '').trim()).filter(Boolean).slice(0, 3)
      : [];

    docs.push({
      wordId: `${chapterId}_${slug}`,
      chapterId,
      subjectId,
      word: wordText,
      englishMeaning: String(w.englishMeaning || meanings[0] || '').trim(),
      hindiMeaning: String(w.hindiMeaning || hindiMeanings[0] || '').trim(),
      hindiDefinition: String(w.hindiDefinition || '').trim(),
      hindiMeanings,
      hindiExample: String(w.hindiExample || '').trim(),
      meanings,
      synonyms,
      antonyms,
      ncertLine: String(w.ncertLine || w.exampleSentence || '').trim(),
      exampleSentence: String(w.exampleSentence || '').trim(),
      pronunciation: String(w.pronunciation || '').trim(),
      isParentImported: true,
      savedByUsers: [],
      favouriteByUsers: [],
      masteredByUsers: [],
      createdAt: now,
      updatedAt: now
    });
  }

  if (docs.length === 0) {
    throw new Error('Koi valid vocabulary word nahi mila.');
  }
  return docs;
}

function resolveSubjectAndChapterMatch(rawItem, subjects = [], chapters = []) {
  const subRaw = String(rawItem.syllabusSubjectId || rawItem.subjectId || rawItem.subject || rawItem.subjectName || '').trim();
  const chRaw = String(rawItem.syllabusChapterId || rawItem.chapterId || rawItem.chapter || rawItem.chapterTitle || '').trim();
  const subLow = subRaw.toLowerCase();
  const chLow = chRaw.toLowerCase().replace(/^chapter\s*\d+\s*[:.-]?\s*/i, '').trim();

  const chById = new Map((chapters || []).map((c) => [c.id, c]));
  const subById = new Map((subjects || []).map((s) => [s.id, s]));

  let matchedCh = chById.get(chRaw) || null;
  let matchedSub = subById.get(subRaw) || (matchedCh ? subById.get(matchedCh.subjectId) : null) || null;

  if (!matchedSub && subLow) {
    matchedSub = (subjects || []).find((s) => (
      s.id.toLowerCase() === subLow
      || String(s.name || '').toLowerCase() === subLow
      || String(s.shortName || '').toLowerCase() === subLow
    )) || null;
    if (!matchedSub) {
      if (/math/.test(subLow)) matchedSub = subById.get('math-new') || subById.get('math-old') || (subjects || []).find((s) => s.id.includes('math')) || null;
      else if (/sci/.test(subLow)) matchedSub = subById.get('science-new') || subById.get('science-old') || (subjects || []).find((s) => s.id.includes('sci')) || null;
      else if (/hist/.test(subLow)) matchedSub = subById.get('history') || null;
      else if (/geo/.test(subLow)) matchedSub = subById.get('geography') || null;
      else if (/civ|pol/.test(subLow)) matchedSub = subById.get('civics') || null;
      else if (/eng|gram/.test(subLow)) matchedSub = subById.get('english-grammar') || subById.get('supplementary') || null;
      else if (/sst|social/.test(subLow)) matchedSub = subById.get('exploring-society') || subById.get('history') || null;
    }
  }

  if (!matchedCh && (chLow || chRaw)) {
    const scopeChs = matchedSub ? (chapters || []).filter((c) => c.subjectId === matchedSub.id) : (chapters || []);
    matchedCh = scopeChs.find((c) => String(c.title || '').toLowerCase() === chRaw.toLowerCase())
      || scopeChs.find((c) => {
        const cleanTitle = String(c.title || '').toLowerCase().replace(/^chapter\s*\d+\s*[:.-]?\s*/i, '').trim();
        return cleanTitle && chLow && (cleanTitle.includes(chLow) || chLow.includes(cleanTitle));
      })
      || null;
    if (!matchedCh && matchedSub) {
      // Fall back across sibling subjects in same track (e.g. math-new vs math-old)
      const trackSibs = (chapters || []).filter((c) => {
        const cleanTitle = String(c.title || '').toLowerCase().replace(/^chapter\s*\d+\s*[:.-]?\s*/i, '').trim();
        return cleanTitle && chLow && (cleanTitle.includes(chLow) || chLow.includes(cleanTitle));
      });
      if (trackSibs.length > 0) {
        matchedCh = trackSibs[0];
        matchedSub = subById.get(matchedCh.subjectId) || matchedSub;
      }
    }
  }

  if (matchedCh && !matchedSub) {
    matchedSub = subById.get(matchedCh.subjectId) || null;
  }

  const finalSubId = matchedSub?.id || (subLow ? subLow.replace(/[^a-z0-9-]+/g, '-') : 'general');
  const finalSubName = matchedSub?.shortName || matchedSub?.name || (subRaw || 'General');
  let track = 'general';
  if (/math/.test(finalSubId) || /math/.test(finalSubName.toLowerCase())) track = 'math';
  else if (/sci/.test(finalSubId) || /sci/.test(finalSubName.toLowerCase())) track = 'science';
  else if (/hist|geo|civ|exploring|social|sst/.test(finalSubId) || /hist|geo|civ|social|sst/.test(finalSubName.toLowerCase())) track = 'social';
  else if (/eng|supp|gram/.test(finalSubId) || /eng|gram/.test(finalSubName.toLowerCase())) track = 'english';

  return {
    syllabusSubjectId: finalSubId,
    syllabusSubjectName: finalSubName,
    syllabusChapterId: matchedCh?.id || null,
    syllabusChapterTitle: matchedCh?.title || chRaw || String(rawItem.topic || '').trim() || 'General',
    syllabusTrack: track
  };
}

function parseParentPyqJson(rawInput, { year, subjects = [], chapters = [], createdBy = 'parent' }) {
  const cleanYear = Number(year);
  if (!Number.isInteger(cleanYear) || cleanYear < 2016 || cleanYear > 2026) {
    throw new Error('Select a valid JMI PYQ year between 2016 and 2026.');
  }
  let parsed = rawInput;
  if (typeof rawInput === 'string') {
    parsed = JSON.parse(stripMarkdownCodeFences(rawInput));
  }
  const rawList = Array.isArray(parsed)
    ? parsed
    : (Array.isArray(parsed?.questions)
      ? parsed.questions
      : (Array.isArray(parsed?.mcqs) ? parsed.mcqs : null));
  if (!Array.isArray(rawList) || rawList.length === 0) {
    throw new Error('PYQ JSON me "questions" array empty ya missing hai.');
  }

  const pyqChapterId = `pyq-${cleanYear}`;
  const validSubs = new Set(['pyq']);
  const validChs = new Set([pyqChapterId]);
  const batchTag = Date.now().toString(36);
  const now = new Date();
  const validDocs = [];
  let skippedCount = 0;

  for (let i = 0; i < rawList.length && i < 300; i++) {
    const item = rawList[i] || {};
    let options = item.options;
    if (options && !Array.isArray(options) && typeof options === 'object') {
      options = ['A', 'B', 'C', 'D'].map((k) => String(options[k] ?? options[k.toLowerCase()] ?? '').trim());
    } else if (Array.isArray(options)) {
      options = options.slice(0, 4).map((o) => String(o ?? '').trim());
    }
    const correctIndex = resolveJsonCorrectIndex(item, options);
    const cls = resolveSubjectAndChapterMatch(item, subjects, chapters);

    const check = validateQuestionInput({
      id: `pyqq_${cleanYear}_${batchTag}_q${i + 1}`,
      subjectId: 'pyq',
      chapterId: pyqChapterId,
      topic: String(item.topic || cls.syllabusChapterTitle || 'JMI PYQ').trim(),
      difficulty: normalizeJsonDifficulty(item.difficulty),
      type: ['conceptual', 'application', 'factual'].includes(item.type) ? item.type : 'conceptual',
      question: String(item.question || item.q || '').trim(),
      options,
      correctIndex,
      explanation: String(item.explanation || item.solution || `JMI ${cleanYear} Entrance Question`).trim(),
      concept: String(item.concept || '').trim(),
      source: `JMI PYQ ${cleanYear} JSON`
    }, validSubs, validChs);

    if (!check.valid) {
      skippedCount += 1;
      continue;
    }

    const qNum = Number(item.questionNumber || item.qNo || item.no || (i + 1));
    validDocs.push({
      ...check.question,
      questionId: check.question.id,
      questionNumber: Number.isFinite(qNum) && qNum > 0 ? Math.round(qNum) : (i + 1),
      isPyq: true,
      pyqYear: cleanYear,
      isParentDoc: true,
      isAIGenerated: false,
      disabledByParent: false,
      verified: true,
      syllabusSubjectId: cls.syllabusSubjectId,
      syllabusSubjectName: cls.syllabusSubjectName,
      syllabusChapterId: cls.syllabusChapterId,
      syllabusChapterTitle: cls.syllabusChapterTitle,
      syllabusTrack: cls.syllabusTrack,
      createdBy,
      createdAt: now,
      updatedAt: now
    });
  }

  if (validDocs.length === 0) {
    throw new Error('PYQ JSON me ek bhi valid 4-option MCQ nahi mila.');
  }

  const subjectCounts = {};
  const chapterCountMap = new Map();
  for (const q of validDocs) {
    const sKey = q.syllabusSubjectId || 'general';
    if (!subjectCounts[sKey]) {
      subjectCounts[sKey] = { subjectId: sKey, subjectName: q.syllabusSubjectName || sKey, track: q.syllabusTrack || 'general', count: 0 };
    }
    subjectCounts[sKey].count += 1;

    const cKey = q.syllabusChapterId || `${sKey}::${q.syllabusChapterTitle}`;
    if (!chapterCountMap.has(cKey)) {
      chapterCountMap.set(cKey, {
        chapterId: q.syllabusChapterId,
        chapterTitle: q.syllabusChapterTitle,
        subjectId: sKey,
        subjectName: q.syllabusSubjectName,
        track: q.syllabusTrack,
        count: 0
      });
    }
    chapterCountMap.get(cKey).count += 1;
  }

  const defaultInstructions = [
    'Use Black/Blue Ball Point Pen only for OMR practice — here each selected option locks immediately.',
    'All questions carry equal marks (1 Mark each). Same timer rule as Daily MCQ Exam (70 seconds per question).',
    'Filter by any completed syllabus subject (e.g. History, Mathematics, Science, English) or take the Full Question Booklet.'
  ];
  const rawMeta = (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) ? parsed : {};
  const bookletMeta = {
    examTitle: String(rawMeta.examTitle || rawMeta.title || `JAMIA MILLIA ISLAMIA — CLASS IX ENTRANCE (${cleanYear})`).trim().slice(0, 140),
    bookletCode: String(rawMeta.bookletCode || rawMeta.series || 'SET-A').trim().slice(0, 24),
    durationMinutes: Math.max(10, Number(rawMeta.durationMinutes) || Math.round((validDocs.length * 70) / 60)),
    totalMarks: Math.max(1, Number(rawMeta.totalMarks) || validDocs.length),
    instructions: Array.isArray(rawMeta.instructions) && rawMeta.instructions.length > 0
      ? rawMeta.instructions.map((s) => String(s || '').trim()).filter(Boolean).slice(0, 8)
      : defaultInstructions
  };

  return {
    year: cleanYear,
    validDocs,
    skippedCount,
    subjectCounts: Object.values(subjectCounts).sort((a, b) => b.count - a.count),
    chapterWeightage: [...chapterCountMap.values()].sort((a, b) => b.count - a.count),
    bookletMeta
  };
}

function parseMathConceptGuideJson(rawInput, { chapterId, subjectId, userId = 'parent' }) {
  let parsed = rawInput;
  if (typeof rawInput === 'string') {
    parsed = JSON.parse(stripMarkdownCodeFences(rawInput));
  }
  const rawList = Array.isArray(parsed)
    ? parsed
    : (Array.isArray(parsed?.conceptGuide)
      ? parsed.conceptGuide
      : (Array.isArray(parsed?.concept_guide)
        ? parsed.concept_guide
        : (Array.isArray(parsed?.guide)
          ? parsed.guide
          : (Array.isArray(parsed?.conceptQuestions) ? parsed.conceptQuestions : null))));

  if (!Array.isArray(rawList) || rawList.length === 0) {
    throw new Error('JSON me "conceptGuide" array empty ya missing hai.');
  }

  const now = new Date();
  const items = [];
  for (let i = 0; i < rawList.length && i < 80; i++) {
    const item = rawList[i] || {};
    const qText = String(item.question || item.q || '').trim();
    const expText = String(item.explanation || item.solution || item.steps || '').trim();
    if (!qText || !expText) continue;

    let options = item.options;
    if (options && !Array.isArray(options) && typeof options === 'object') {
      options = ['A', 'B', 'C', 'D'].map((k) => String(options[k] ?? options[k.toLowerCase()] ?? '').trim());
    } else if (Array.isArray(options)) {
      options = options.slice(0, 4).map((o) => String(o ?? '').trim());
    } else {
      options = [];
    }
    const correctIndex = options.length === 4 ? resolveJsonCorrectIndex(item, options) : -1;
    const answerText = String(item.answerText || item.finalAnswer || (correctIndex >= 0 ? options[correctIndex] : '') || item.answer || '').trim();

    items.push({
      id: `cg_${chapterId}_${i}`,
      order: i + 1,
      conceptKey: String(item.conceptKey || item.conceptId || `C${Math.floor(i / 5) + 1}`).trim().slice(0, 40),
      conceptType: String(item.conceptType || item.type || item.topic || `Concept Type ${Math.floor(i / 5) + 1}`).trim().slice(0, 120),
      question: qText.slice(0, 1200),
      options,
      correctIndex,
      answerText: answerText.slice(0, 300),
      formula: String(item.formula || item.rule || '').trim().slice(0, 400),
      explanation: expText.slice(0, 2000),
      hindiExplain: String(item.hindiExplain || item.hindiVoice || '').trim().slice(0, 1200),
      shortcutTrick: String(item.shortcutTrick || item.trick || item.fastMethod || '').trim().slice(0, 600),
      commonMistake: String(item.commonMistake || item.warning || item.trap || '').trim().slice(0, 400)
    });
  }

  if (items.length === 0) {
    throw new Error('Concept Guide me koi valid solved question nahi mila.');
  }

  const formulasSummary = Array.isArray(parsed?.formulasSummary)
    ? parsed.formulasSummary.map((f) => String(f || '').trim()).filter(Boolean).slice(0, 25)
    : [...new Set(items.map((it) => it.formula).filter(Boolean))].slice(0, 20);

  return {
    id: `math_cg:${chapterId}`,
    chapterId,
    subjectId,
    type: 'math_concept_guide',
    items,
    formulasSummary,
    createdBy: userId,
    createdAt: now,
    updatedAt: now
  };
}

module.exports = {
  extractTextFromDocxBuffer,
  splitQuestionsTextIntoBatches,
  parseParentDocJsonQuestions,
  parseParentAiNotesJson,
  parseParentVocabJson,
  parseParentPyqJson,
  parseMathConceptGuideJson
};
