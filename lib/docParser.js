'use strict';

const zlib = require('zlib');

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

module.exports = {
  extractTextFromDocxBuffer,
  splitQuestionsTextIntoBatches
};
