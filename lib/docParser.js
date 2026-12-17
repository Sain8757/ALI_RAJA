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

  for (let i = 0; i < rawList.length && i < 600; i++) {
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

module.exports = {
  extractTextFromDocxBuffer,
  splitQuestionsTextIntoBatches,
  parseParentDocJsonQuestions
};
