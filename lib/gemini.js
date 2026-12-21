'use strict';

const crypto = require('crypto');
const { GoogleGenAI } = require('@google/genai');
const { getOptionalEnv } = require('./env');
const { getPdfDbBySlot, getAllPdfDbs, extractPdfChunkBuffer } = require('./db');
const { isR2Configured, getR2ObjectBuffer, r2ChapterChunkKey, r2PyqChunkKey } = require('./r2');
const { generateOpaqueToken } = require('./security');
const { validateQuestionInput } = require('./validation');

function maskApiKey(key) {
  const clean = String(key || '').trim();
  if (!clean) return '••••';
  if (clean.length <= 10) return `${clean.slice(0, 2)}••••${clean.slice(-2)}`;
  return `${clean.slice(0, 6)}••••${clean.slice(-4)}`;
}

function parseApiKeysInput(raw) {
  const list = Array.isArray(raw)
    ? raw
    : String(raw || '').split(/[\r\n,;]+/);
  const seen = new Set();
  const out = [];
  for (const item of list) {
    const clean = String(item || '').trim();
    if (clean.length < 15 || seen.has(clean)) continue;
    seen.add(clean);
    out.push(clean);
  }
  return out;
}

function getErrorStatus(err) {
  return Number((err && (err.status || err.statusCode || err.code)) || 0) || 0;
}

function isQuotaOrRateLimitError(err) {
  const msg = String((err && err.message) || err || '').toLowerCase();
  const status = getErrorStatus(err);
  return status === 429 ||
    msg.includes('"code":429') ||
    msg.includes('429') ||
    msg.includes('resource_exhausted') ||
    msg.includes('quota') ||
    msg.includes('rate limit') ||
    msg.includes('too many requests') ||
    msg.includes('exceeded');
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function getGeminiModelChain() {
  const primaryModel = getOptionalEnv('GEMINI_MODEL', 'gemini-2.5-flash');
  const customRaw = getOptionalEnv('GEMINI_FALLBACK_MODELS', '');
  const customFallbacks = customRaw
    ? customRaw.split(/[\r\n,;]+/).map((s) => s.trim()).filter(Boolean)
    : [];
  const defaults = ['gemini-2.5-flash-lite', 'gemini-3.5-flash-lite'];
  const chain = [];
  for (const model of [primaryModel, ...customFallbacks, ...defaults]) {
    if (model && !chain.includes(model)) chain.push(model);
  }
  return chain;
}

async function getParentGeminiKeys(db) {
  if (!db) return [];
  try {
    const parentDoc = await db.collection('users').findOne(
      { role: 'parent' },
      { projection: { geminiApiKeys: 1 } }
    );
    return Array.isArray(parentDoc?.geminiApiKeys) ? parentDoc.geminiApiKeys : [];
  } catch (_err) {
    return [];
  }
}

function getEnvGeminiKeys() {
  const combined = [
    getOptionalEnv('GEMINI_API_KEY'),
    getOptionalEnv('GEMINI_API_KEYS')
  ].filter(Boolean).join('\n');
  return parseApiKeysInput(combined);
}

async function getGeminiKeyPool(db) {
  const nowMs = Date.now();
  const parentKeys = await getParentGeminiKeys(db);
  const envKeys = getEnvGeminiKeys();

  const seen = new Set();
  const ready = [];
  const cooledDown = [];

  parentKeys.forEach((entry, index) => {
    const cleanKey = String(entry && entry.apiKey ? entry.apiKey : '').trim();
    if (!cleanKey || seen.has(cleanKey)) return;
    seen.add(cleanKey);
    const cooldownMs = entry.rateLimitedUntil ? new Date(entry.rateLimitedUntil).getTime() : 0;
    const item = {
      source: 'parent',
      id: entry.id || `gkey_${index}`,
      label: entry.label || `API Key ${index + 1}`,
      apiKey: cleanKey,
      rateLimitedUntil: entry.rateLimitedUntil || null,
      lastUsedAtMs: entry.lastUsedAt ? new Date(entry.lastUsedAt).getTime() : 0,
      lastError: entry.lastError || null
    };
    if (cooldownMs > nowMs) cooledDown.push(item);
    else ready.push(item);
  });

  // Least-recently-used ordering distributes requests evenly across all ready keys
  ready.sort((a, b) => a.lastUsedAtMs - b.lastUsedAtMs);

  envKeys.forEach((cleanKey, index) => {
    if (seen.has(cleanKey)) return;
    seen.add(cleanKey);
    ready.push({
      source: 'env',
      id: `env_${index}`,
      label: index === 0 ? 'Server Default Key' : `Server Key ${index + 1}`,
      apiKey: cleanKey,
      rateLimitedUntil: null,
      lastUsedAtMs: 0,
      lastError: null
    });
  });

  return [...ready, ...cooledDown];
}

async function hasAvailableGeminiKey(db) {
  const pool = await getGeminiKeyPool(db);
  return pool.length > 0;
}

const TRANSIENT_WARNING_TTL_MS = 2 * 60 * 1000;

function buildPublicGeminiKeySummary(parentKeys = []) {
  const nowMs = Date.now();
  return (Array.isArray(parentKeys) ? parentKeys : []).map((entry, idx) => {
    const cooldownMs = entry.rateLimitedUntil ? new Date(entry.rateLimitedUntil).getTime() : 0;
    const inCooldown = cooldownMs > nowMs;
    const lastErrorAtMs = entry.lastErrorAt ? new Date(entry.lastErrorAt).getTime() : 0;
    const isStaleTransient = Boolean(entry.lastError) &&
      !inCooldown &&
      isTransientModelError(entry.lastError) &&
      (!lastErrorAtMs || (nowMs - lastErrorAtMs) > TRANSIENT_WARNING_TTL_MS);
    const visibleError = isStaleTransient ? null : (entry.lastError || null);
    return {
      id: entry.id || `gkey_${idx}`,
      label: entry.label || `API Key ${idx + 1}`,
      maskedKey: maskApiKey(entry.apiKey),
      addedAt: entry.addedAt || null,
      lastUsedAt: entry.lastUsedAt || null,
      lastError: visibleError,
      lastErrorAt: isStaleTransient ? null : (entry.lastErrorAt || null),
      rateLimitedUntil: inCooldown ? entry.rateLimitedUntil : null,
      status: inCooldown ? 'rate_limited' : (visibleError ? 'warning' : 'active')
    };
  });
}

async function updateParentKeyHealth(db, keyId, patch) {
  if (!db || !keyId) return;
  try {
    await db.collection('users').updateOne(
      { role: 'parent', 'geminiApiKeys.id': keyId },
      {
        $set: Object.fromEntries(
          Object.entries(patch).map(([k, v]) => [`geminiApiKeys.$.${k}`, v])
        )
      }
    );
  } catch (_err) {
    // Non-fatal metadata update
  }
}

function parseJsonSafe(rawText) {
  if (!rawText) return null;
  let cleaned = String(rawText).trim();
  if (cleaned.startsWith('```')) {
    cleaned = cleaned.replace(/^```(?:json)?\s*/i, '').replace(/```$/i, '').trim();
  }
  try {
    return JSON.parse(cleaned);
  } catch (_err) {
    const firstBrace = cleaned.indexOf('{');
    const firstBracket = cleaned.indexOf('[');
    const start = firstBrace === -1 ? firstBracket : (firstBracket === -1 ? firstBrace : Math.min(firstBrace, firstBracket));
    if (start >= 0) {
      const endBrace = cleaned.lastIndexOf('}');
      const endBracket = cleaned.lastIndexOf(']');
      const end = Math.max(endBrace, endBracket);
      if (end > start) {
        try {
          return JSON.parse(cleaned.slice(start, end + 1));
        } catch (_inner) {
          return null;
        }
      }
    }
    return null;
  }
}

async function logAiUsage(db, entry) {
  try {
    await db.collection('aiUsageLogs').insertOne({
      logId: `ailog_${generateOpaqueToken(10)}`,
      userId: entry.userId,
      role: entry.role || 'student',
      feature: entry.feature,
      chapterId: entry.chapterId || null,
      model: entry.model || getOptionalEnv('GEMINI_MODEL', 'gemini-2.5-flash'),
      promptTokens: entry.promptTokens || 0,
      outputTokens: entry.outputTokens || 0,
      status: entry.status || 'success',
      latencyMs: entry.latencyMs || 0,
      errorMessage: entry.errorMessage || null,
      createdAt: new Date()
    });
  } catch (_err) {
    // Do not block primary workflow if usage logging fails
  }
}

async function getChapterNcertPdfBase64(db, chapter, { required = true } = {}) {
  if (!chapter || !chapter.ncertPdf || !chapter.ncertPdf.uploadId) {
    if (required) {
      const title = chapter && chapter.title ? chapter.title : 'this chapter';
      const err = new Error(`NCERT Book PDF upload nahi hai ("${title}"). Pehle Parent Portal se NCERT Book PDF upload karein.`);
      err.statusCode = 400;
      err.code = 'NCERT_PDF_REQUIRED';
      throw err;
    }
    return null;
  }

  const expected = Math.max(1, Number(chapter.ncertPdf.totalChunks) || 1);
  if (chapter.ncertPdf.storageDb === 'r2' && isR2Configured()) {
    const r2Bufs = await Promise.all(
      Array.from({ length: expected }, (_, idx) => getR2ObjectBuffer(r2ChapterChunkKey(chapter.id, chapter.ncertPdf.uploadId, idx)))
    );
    if (r2Bufs.some((b) => !b)) {
      if (required) {
        const err = new Error(`NCERT Book PDF incomplete for "${chapter.title}". Please re-upload from Parent Portal.`);
        err.statusCode = 400;
        err.code = 'NCERT_PDF_REQUIRED';
        throw err;
      }
      return null;
    }
    const combined = Buffer.concat(r2Bufs);
    return {
      base64: combined.toString('base64'),
      fileName: chapter.ncertPdf.fileName || `${chapter.title}.pdf`,
      byteLength: combined.length
    };
  }
  const pdfDb = await getPdfDbBySlot(db, chapter.ncertPdf.storageDb);
  let chunks = await pdfDb.collection('chapterPdfChunks')
    .find({ chapterId: chapter.id, uploadId: chapter.ncertPdf.uploadId })
    .sort({ chunkIndex: 1 })
    .toArray();
  if (chunks.length < expected) {
    const allDbs = await getAllPdfDbs(db);
    for (const entry of allDbs) {
      const alt = await entry.db.collection('chapterPdfChunks')
        .find({ chapterId: chapter.id, uploadId: chapter.ncertPdf.uploadId })
        .sort({ chunkIndex: 1 })
        .toArray();
      if (alt.length >= expected) {
        chunks = alt;
        break;
      }
    }
  }
  if (chunks.length < expected) {
    if (required) {
      const err = new Error(`NCERT Book PDF incomplete for "${chapter.title}". Please re-upload from Parent Portal.`);
      err.statusCode = 400;
      err.code = 'NCERT_PDF_REQUIRED';
      throw err;
    }
    return null;
  }

  const buffers = chunks.map(extractPdfChunkBuffer);
  const combined = Buffer.concat(buffers);
  return {
    base64: combined.toString('base64'),
    fileName: chapter.ncertPdf.fileName || `${chapter.title}.pdf`,
    byteLength: combined.length
  };
}

function isAuthOrKeyError(err) {
  const msg = String((err && err.message) || err || '').toLowerCase();
  const status = getErrorStatus(err);
  return status === 401 ||
    status === 403 ||
    msg.includes('"code":401') ||
    msg.includes('"code":403') ||
    msg.includes('api_key_invalid') ||
    msg.includes('api key not valid') ||
    msg.includes('permission_denied') ||
    msg.includes('free tier is not available') ||
    msg.includes('set up billing') ||
    msg.includes('expired');
}

function isModelUnavailableError(err) {
  const msg = String((err && err.message) || err || '').toLowerCase();
  const status = getErrorStatus(err);
  return status === 404 ||
    msg.includes('"code":404') ||
    msg.includes('not found') ||
    msg.includes('404') ||
    msg.includes('not supported');
}

function isTransientModelError(err) {
  if (!err) return false;
  if (isQuotaOrRateLimitError(err) || isAuthOrKeyError(err) || isModelUnavailableError(err)) {
    return false;
  }
  const msg = String((err && err.message) || err || '').toLowerCase();
  const status = getErrorStatus(err);
  return status === 500 ||
    status === 502 ||
    status === 503 ||
    status === 504 ||
    msg.includes('"code":503') ||
    msg.includes('"code":500') ||
    msg.includes('"code":502') ||
    msg.includes('"code":504') ||
    msg.includes('unavailable') ||
    msg.includes('high demand') ||
    msg.includes('overloaded') ||
    msg.includes('try again later') ||
    msg.includes('internal') ||
    msg.includes('timed out') ||
    msg.includes('timeout') ||
    msg.includes('econnreset') ||
    msg.includes('fetch failed');
}

async function pingGeminiKeyWithModel(apiKey, model) {
  const ai = new GoogleGenAI({ apiKey });
  await ai.models.generateContent({
    model,
    contents: 'Reply with OK',
    config: { maxOutputTokens: 8, temperature: 0 }
  });
}

async function testParentGeminiKeys(db) {
  const parentKeys = await getParentGeminiKeys(db);
  if (parentKeys.length === 0) return [];
  const modelChain = getGeminiModelChain();
  const transientErrorsById = new Map();
  const BATCH_SIZE = 3;

  for (let i = 0; i < parentKeys.length; i += BATCH_SIZE) {
    const batch = parentKeys.slice(i, i + BATCH_SIZE);
    await Promise.allSettled(
      batch.map(async (entry) => {
        const cleanKey = String(entry && entry.apiKey ? entry.apiKey : '').trim();
        if (!cleanKey) return;
        let lastTestErr = null;
        for (let mIdx = 0; mIdx < modelChain.length; mIdx++) {
          try {
            await pingGeminiKeyWithModel(cleanKey, modelChain[mIdx]);
            await updateParentKeyHealth(db, entry.id, {
              lastUsedAt: new Date(),
              rateLimitedUntil: null,
              lastError: null,
              lastErrorAt: null
            });
            return;
          } catch (err) {
            lastTestErr = err;
            if ((isTransientModelError(err) || isModelUnavailableError(err)) && mIdx + 1 < modelChain.length) {
              await sleep(350);
              continue;
            }
            if (isTransientModelError(err) && mIdx === 0 && modelChain.length === 1) {
              await sleep(500);
              try {
                await pingGeminiKeyWithModel(cleanKey, modelChain[0]);
                await updateParentKeyHealth(db, entry.id, {
                  lastUsedAt: new Date(),
                  rateLimitedUntil: null,
                  lastError: null,
                  lastErrorAt: null
                });
                return;
              } catch (retryErr) {
                lastTestErr = retryErr;
              }
            }
            break;
          }
        }

        if (isTransientModelError(lastTestErr)) {
          // 503 / high demand is a temporary Google server spike, not a broken key
          transientErrorsById.set(entry.id, 'Model busy (503) — temporary spike, key not marked bad');
          return;
        }

        const errMsg = String(lastTestErr && lastTestErr.message ? lastTestErr.message : 'Key test failed').slice(0, 200);
        const shouldCooldown = isQuotaOrRateLimitError(lastTestErr) || isAuthOrKeyError(lastTestErr);
        await updateParentKeyHealth(db, entry.id, {
          lastError: errMsg,
          lastErrorAt: new Date(),
          ...(shouldCooldown ? { rateLimitedUntil: new Date(Date.now() + 60 * 60 * 1000) } : {})
        });
      })
    );
    if (i + BATCH_SIZE < parentKeys.length) {
      await sleep(150);
    }
  }

  const refreshed = await getParentGeminiKeys(db);
  return buildPublicGeminiKeySummary(refreshed).map((item) => (
    transientErrorsById.has(item.id)
      ? { ...item, transientError: transientErrorsById.get(item.id) }
      : item
  ));
}

async function executeWithKeyPool({ db, userId, role, feature, chapterId, runRequest }) {
  const pool = await getGeminiKeyPool(db);
  if (pool.length === 0) {
    const err = new Error('No Gemini API key configured. Parent can add Gemini API keys in the Parent Portal.');
    err.statusCode = 503;
    err.code = 'GEMINI_CONFIG_ERROR';
    throw err;
  }
  const modelChain = getGeminiModelChain();
  const MAX_TRANSIENT_KEY_ATTEMPTS = Math.min(2, pool.length);
  let transientKeyAttempts = 0;
  let lastErr = null;

  for (const keyEntry of pool) {
    let keyHadOnlyTransientErrors = false;
    for (let mIdx = 0; mIdx < modelChain.length; mIdx++) {
      const model = modelChain[mIdx];
      const start = Date.now();
      try {
        const ai = new GoogleGenAI({ apiKey: keyEntry.apiKey });
        const { result, usage, status } = await runRequest(ai, model);

        await Promise.allSettled([
          logAiUsage(db, {
            userId,
            role,
            feature,
            chapterId,
            model,
            promptTokens: usage.promptTokenCount || 0,
            outputTokens: usage.candidatesTokenCount || 0,
            status: status || 'success',
            latencyMs: Date.now() - start
          }),
          keyEntry.source === 'parent'
            ? updateParentKeyHealth(db, keyEntry.id, {
              lastUsedAt: new Date(),
              rateLimitedUntil: null,
              lastError: null,
              lastErrorAt: null
            })
            : Promise.resolve()
        ]);
        return { ...result, model };
      } catch (err) {
        lastErr = err;
        const errMsg = String(err && err.message ? err.message : 'Unknown Gemini error').slice(0, 240);
        const isLimit = isQuotaOrRateLimitError(err);
        const isBadKey = isAuthOrKeyError(err);
        const isModelMissing = isModelUnavailableError(err);
        const isTransient = isTransientModelError(err);

        if ((isModelMissing || isTransient) && mIdx + 1 < modelChain.length) {
          keyHadOnlyTransientErrors = isTransient;
          if (isTransient) await sleep(300);
          continue;
        }

        if (isTransient || (mIdx > 0 && (isModelMissing || keyHadOnlyTransientErrors))) {
          keyHadOnlyTransientErrors = true;
          await logAiUsage(db, {
            userId,
            role,
            feature,
            chapterId,
            model,
            status: 'transient_unavailable',
            latencyMs: Date.now() - start,
            errorMessage: `[${keyEntry.label}] ${errMsg}`
          });
          break;
        }

        await Promise.allSettled([
          logAiUsage(db, {
            userId,
            role,
            feature,
            chapterId,
            model,
            status: isLimit ? 'key_rate_limited' : 'error',
            latencyMs: Date.now() - start,
            errorMessage: `[${keyEntry.label}] ${errMsg}`
          }),
          keyEntry.source === 'parent'
            ? updateParentKeyHealth(db, keyEntry.id, {
              lastError: errMsg,
              lastErrorAt: new Date(),
              ...((isLimit || isBadKey) ? { rateLimitedUntil: new Date(Date.now() + 60 * 60 * 1000) } : {})
            })
            : Promise.resolve()
        ]);
        break;
      }
    }

    if (keyHadOnlyTransientErrors) {
      transientKeyAttempts += 1;
      if (transientKeyAttempts >= MAX_TRANSIENT_KEY_ATTEMPTS) {
        break;
      }
      await sleep(500);
    }
  }

  if (isTransientModelError(lastErr)) {
    const outErr = new Error('Gemini AI is temporarily experiencing high demand (503). Please try again in a few seconds.');
    outErr.statusCode = 503;
    outErr.code = 'GEMINI_OVERLOADED';
    throw outErr;
  }

  const finalMsg = lastErr && lastErr.message
    ? String(lastErr.message).slice(0, 220)
    : 'All configured Gemini API keys failed or reached their limit.';
  const outErr = new Error(finalMsg);
  outErr.statusCode = isQuotaOrRateLimitError(lastErr) ? 429 : 502;
  outErr.code = isQuotaOrRateLimitError(lastErr) ? 'AI_RATE_LIMITED' : 'GEMINI_ERROR';
  throw outErr;
}

function buildGeminiContents(prompt, pdfBase64 = null) {
  if (!pdfBase64) return prompt;
  return [
    {
      role: 'user',
      parts: [
        { inlineData: { mimeType: 'application/pdf', data: pdfBase64 } },
        { text: prompt }
      ]
    }
  ];
}

async function callGeminiJson({ db, userId, role, feature, chapterId, systemInstruction, prompt, pdfBase64 = null }) {
  return executeWithKeyPool({
    db,
    userId,
    role,
    feature,
    chapterId,
    runRequest: async (ai, model) => {
      const config = {
        systemInstruction,
        responseMimeType: 'application/json',
        temperature: feature === 'dictionary' ? 0.3 : 0.45
      };
      if (feature === 'dictionary' && /^gemini-2\.5-flash/i.test(String(model || ''))) {
        config.thinkingConfig = { thinkingBudget: 0 };
      }
      const response = await ai.models.generateContent({
        model,
        contents: buildGeminiContents(prompt, pdfBase64),
        config
      });
      const text = typeof response.text === 'string' ? response.text : '';
      const parsed = parseJsonSafe(text);
      const usage = response.usageMetadata || {};
      if (!parsed) {
        throw new Error('AI returned an invalid response format.');
      }
      return { result: { parsed }, usage, status: 'success' };
    }
  });
}

async function callGeminiText({ db, userId, role, feature, chapterId, systemInstruction, prompt, pdfBase64 = null }) {
  return executeWithKeyPool({
    db,
    userId,
    role,
    feature,
    chapterId,
    runRequest: async (ai, model) => {
      const response = await ai.models.generateContent({
        model,
        contents: buildGeminiContents(prompt, pdfBase64),
        config: {
          systemInstruction,
          temperature: 0.5
        }
      });
      const text = typeof response.text === 'string' ? response.text.trim() : '';
      const usage = response.usageMetadata || {};
      if (!text) {
        throw new Error('AI returned an empty response.');
      }
      return { result: { text }, usage, status: 'success' };
    }
  });
}

const TEACHER_SYSTEM = [
  'You are an expert, child-friendly Class 8 NCERT Teacher preparing student Ali Raja for JMI Class 9 Entrance (based strictly on Class 8 syllabus).',
  'STRICT CLASS 8 RULE: Every explanation, note, vocabulary item, formula, and MCQ MUST stay strictly within NCERT Class 8 standard.',
  'NEVER include Class 9, Class 10, or higher-grade concepts, formulas, laws, or terminology.',
  'Use the supplied syllabus chapter, textbook notes, and verified concepts as the primary reference.',
  'Never fabricate official JMI 2027 notification details or fake syllabus claims.',
  'Keep explanations accurate, crystal clear, encouraging, and structured for a Class 8 student.'
].join(' ');

async function generateChapterNotes({ db, userId, role, section, chapter }) {
  const pdf = await getChapterNcertPdfBase64(db, chapter, { required: true });
  const prompt = `
Create comprehensive, accurate Class 8 study notes strictly based on the attached NCERT Book PDF ("${pdf.fileName}") for this chapter:
Section: ${section.name}
Chapter: ${chapter.title} (Book Code: ${chapter.bookCode || ''}, Pages: ${chapter.pages || 'N/A'})
Reference Summary: ${chapter.notes || chapter.introduction || ''}
Reference Concepts: ${(chapter.importantConcepts || []).join(' | ')}
IMPORTANT: Use the attached NCERT PDF content as the primary source and stay strictly within Class 8 NCERT standard.

Return a JSON object with EXACT keys:
{
  "shortNotes": "Concise 4-6 sentence overview",
  "detailedNotes": ["Paragraph 1...", "Paragraph 2...", "Paragraph 3..."],
  "bulletPoints": ["Point 1", "Point 2", "... (6 to 10 crisp bullets)"],
  "easyHindiExplanation": ["आसान हिंदी बिंदु 1 (Simple Devanagari Hindi with key English terms in brackets)", "... (4 to 6 points)"],
  "importantDefinitions": [{"term": "...", "definition": "..."}],
  "importantConcepts": ["Concept 1", "Concept 2", "..."],
  "examples": [{"title": "...", "problem": "...", "solution": "..."}],
  "formulas": [{"name": "...", "formula": "...", "explanation": "..."}],
  "examOrientedPoints": ["High-yield JMI entrance tip 1", "..."],
  "lastMinuteRevision": ["Quick 1-line recall point 1", "..."],
  "glossaryWords": [
    {
      "word": "difficult word or key term from this chapter",
      "englishMeaning": "clear student-friendly English definition",
      "hindiMeaning": "सरल हिंदी अर्थ",
      "hindiDefinition": "आसान हिंदी परिभाषा",
      "meanings": [
        "Meaning 1 (Core definition)",
        "Meaning 2 (Simple everyday sense)",
        "Meaning 3 (Chapter/NCERT context meaning)",
        "Meaning 4 (Hindi + English easy meaning)"
      ],
      "synonyms": ["synonym 1", "synonym 2", "synonym 3"],
      "antonyms": ["antonym 1", "antonym 2", "antonym 3"],
      "ncertLine": "Exact or faithful NCERT Class 8 textbook line/sentence from this chapter using or explaining this word.",
      "exampleSentence": "Short educational example sentence",
      "pronunciation": "phonetic guide e.g. reh-shuh-nuhl"
    }
  ]
}
Include 10 to 12 glossaryWords directly relevant to the chapter, each with 4 meanings, 3 synonyms, 3 antonyms, and an NCERT line. Ensure JSON is valid.`;

  const { parsed, model } = await callGeminiJson({
    db,
    userId,
    role,
    feature: 'chapter_notes',
    chapterId: chapter.id,
    systemInstruction: TEACHER_SYSTEM,
    prompt,
    pdfBase64: pdf.base64
  });

  const now = new Date();
  const contentDoc = {
    id: `ainotes_${chapter.id}`,
    chapterId: chapter.id,
    subjectId: section.id,
    type: 'notes',
    content: {
      shortNotes: String(parsed.shortNotes || ''),
      detailedNotes: Array.isArray(parsed.detailedNotes) ? parsed.detailedNotes.map(String) : [],
      bulletPoints: Array.isArray(parsed.bulletPoints) ? parsed.bulletPoints.map(String) : [],
      easyHindiExplanation: Array.isArray(parsed.easyHindiExplanation) ? parsed.easyHindiExplanation.map(String) : [],
      importantDefinitions: Array.isArray(parsed.importantDefinitions) ? parsed.importantDefinitions : [],
      importantConcepts: Array.isArray(parsed.importantConcepts) ? parsed.importantConcepts.map(String) : [],
      examples: Array.isArray(parsed.examples) ? parsed.examples : [],
      formulas: Array.isArray(parsed.formulas) ? parsed.formulas : [],
      examOrientedPoints: Array.isArray(parsed.examOrientedPoints) ? parsed.examOrientedPoints.map(String) : [],
      lastMinuteRevision: Array.isArray(parsed.lastMinuteRevision) ? parsed.lastMinuteRevision.map(String) : []
    },
    model,
    promptVersion: 'v1',
    userId,
    createdAt: now,
    updatedAt: now
  };

  await db.collection('aiContent').updateOne(
    { id: contentDoc.id },
    { $set: contentDoc },
    { upsert: true }
  );

  // Store extracted glossary words in vocabulary collection
  const rawGlossary = Array.isArray(parsed.glossaryWords) ? parsed.glossaryWords : [];
  if (rawGlossary.length > 0) {
    await upsertGlossaryWords(db, section.id, chapter.id, rawGlossary);
  }

  return contentDoc;
}

function normalizeStringList(raw, limit) {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item) => String(item || '').trim())
    .filter(Boolean)
    .slice(0, limit);
}

async function upsertGlossaryWords(db, subjectId, chapterId, words) {
  const now = new Date();
  const ops = [];
  for (const w of words) {
    const cleanWord = String(w.word || '').trim();
    if (!cleanWord) continue;
    const wordSlug = cleanWord.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    if (!wordSlug) continue;
    const wordId = `vocab_${chapterId}_${wordSlug}`;
    const englishMeaning = String(w.englishMeaning || '').trim();
    const hindiMeaning = String(w.hindiMeaning || '').trim();
    const hindiDefinition = String(w.hindiDefinition || '').trim();
    const meanings = normalizeStringList(w.meanings, 4);
    if (meanings.length === 0 && englishMeaning) meanings.push(englishMeaning);
    const synonyms = normalizeStringList(w.synonyms, 3);
    const antonyms = normalizeStringList(w.antonyms, 3);
    const ncertLine = String(w.ncertLine || w.ncertSentence || '').trim();

    ops.push({
      updateOne: {
        filter: { wordId },
        update: {
          $set: {
            chapterId,
            subjectId,
            word: cleanWord,
            englishMeaning,
            hindiMeaning,
            hindiDefinition,
            meanings,
            synonyms,
            antonyms,
            ncertLine,
            exampleSentence: String(w.exampleSentence || '').trim(),
            pronunciation: String(w.pronunciation || '').trim(),
            updatedAt: now
          },
          $setOnInsert: {
            wordId,
            isWordOfDay: false,
            savedByUsers: [],
            favouriteByUsers: [],
            masteredByUsers: [],
            createdAt: now
          }
        },
        upsert: true
      }
    });
  }
  if (ops.length > 0) {
    await db.collection('vocabulary').bulkWrite(ops, { ordered: false }).catch(() => {});
  }
}

function isVocabEntryEnriched(w) {
  return Boolean(
    w &&
    Array.isArray(w.meanings) && w.meanings.length >= 4 &&
    Array.isArray(w.synonyms) && w.synonyms.length >= 3 &&
    Array.isArray(w.antonyms) && w.antonyms.length >= 3 &&
    String(w.ncertLine || '').trim().length > 0
  );
}

async function generateChapterVocabulary({ db, userId, role, section, chapter, existingWords = [] }) {
  const pdf = await getChapterNcertPdfBase64(db, chapter, { required: true });
  const existingDocs = await db.collection('vocabulary').find({ chapterId: chapter.id }).toArray();
  const incompleteWords = existingDocs.filter((w) => !isVocabEntryEnriched(w)).map((w) => w.word);
  const completeWords = existingDocs.filter((w) => isVocabEntryEnriched(w)).map((w) => w.word);
  const minTarget = 25;

  for (let pass = 0; pass < 2; pass++) {
    const currentDocs = await db.collection('vocabulary').find({ chapterId: chapter.id }).toArray();
    const enrichedCount = currentDocs.filter(isVocabEntryEnriched).length;
    if (enrichedCount >= minTarget && pass > 0) break;
    if (currentDocs.length >= minTarget && incompleteWords.length === 0 && pass === 0) break;

    const remainingNeeded = Math.max(12, minTarget - enrichedCount);
    const batchCount = Math.min(25, remainingNeeded);
    const avoidList = [...new Set([...completeWords, ...currentDocs.filter(isVocabEntryEnriched).map((w) => w.word)])];
    const enrichHint = pass === 0 && incompleteWords.length > 0
      ? `First include and enrich these chapter words with 4 meanings, 3 synonyms, 3 antonyms, and an NCERT line: ${incompleteWords.slice(0, 12).join(', ')}.`
      : '';

    const prompt = `
Read the attached NCERT Book PDF ("${pdf.fileName}") and generate ${batchCount} chapter-related vocabulary / key terminology entries strictly from this NCERT chapter for Class 8:
Section: ${section.name}
Chapter: ${chapter.title}
Reference Notes: ${chapter.notes || chapter.introduction || ''}
Key Concepts: ${(chapter.importantConcepts || []).join(' | ')}
${enrichHint}
${avoidList.length > 0 ? `Avoid repeating these already-complete words: ${avoidList.slice(0, 40).join(', ')}` : ''}

Every word MUST strictly follow ALL requirements:
1. Taken from or directly relevant to the attached NCERT Chapter PDF "${chapter.title}".
2. Clear English definition ("englishMeaning") + Hindi meaning ("hindiMeaning") + easy Hindi definition ("hindiDefinition").
3. EXACTLY 4 distinct meanings/explanations in "meanings" array (covering primary meaning, simple everyday meaning, chapter usage meaning, and Hindi-English meaning).
4. EXACTLY 3 synonyms in "synonyms" array.
5. EXACTLY 3 antonyms in "antonyms" array.
6. "ncertLine": Exact sentence/line quoted or faithfully adapted directly from the attached NCERT PDF showing how this word appears in the chapter.

Return valid JSON:
{
  "words": [
    {
      "word": "Term or difficult English word from this chapter",
      "englishMeaning": "Clear English definition for Class 8",
      "hindiMeaning": "सरल हिंदी शब्द/अर्थ",
      "hindiDefinition": "आसान हिंदी में 1 वाक्य की परिभाषा",
      "meanings": [
        "1. Core textbook meaning",
        "2. Simple everyday meaning",
        "3. Contextual meaning in this chapter",
        "4. Bilingual easy meaning (हिंदी + English)"
      ],
      "synonyms": ["synonym1", "synonym2", "synonym3"],
      "antonyms": ["antonym1", "antonym2", "antonym3"],
      "ncertLine": "Exact NCERT textbook line from the attached PDF containing or explaining the word.",
      "exampleSentence": "Simple educational example sentence",
      "pronunciation": "easy phonetic pronunciation"
    }
  ]
}`;

    const { parsed } = await callGeminiJson({
      db,
      userId,
      role,
      feature: 'chapter_vocabulary',
      chapterId: chapter.id,
      systemInstruction: TEACHER_SYSTEM,
      prompt,
      pdfBase64: pdf.base64
    });

    const words = Array.isArray(parsed.words) ? parsed.words : [];
    await upsertGlossaryWords(db, section.id, chapter.id, words);

    const afterDocs = await db.collection('vocabulary').find({ chapterId: chapter.id }).toArray();
    if (afterDocs.length >= minTarget && afterDocs.filter(isVocabEntryEnriched).length >= minTarget) {
      break;
    }
  }

  return db.collection('vocabulary').find({ chapterId: chapter.id }).toArray();
}

function buildNotesContextText(chapter, aiNotesDoc, glossary = []) {
  const c = (aiNotesDoc && aiNotesDoc.content && typeof aiNotesDoc.content === 'object') ? aiNotesDoc.content : null;
  if (!c) return null;
  const parts = [];
  if (c.shortNotes) parts.push(`Summary:\n${c.shortNotes}`);
  if (Array.isArray(c.bulletPoints) && c.bulletPoints.length > 0) {
    parts.push(`Key Points:\n- ${c.bulletPoints.slice(0, 20).join('\n- ')}`);
  }
  if (Array.isArray(c.importantDefinitions) && c.importantDefinitions.length > 0) {
    parts.push(`Definitions:\n${c.importantDefinitions.slice(0, 15).map((d) => `- ${d.term}: ${d.definition}`).join('\n')}`);
  }
  if (Array.isArray(c.formulas) && c.formulas.length > 0) {
    parts.push(`Formulas & Rules:\n${c.formulas.slice(0, 15).map((f) => `- ${f.name}: ${f.formula} (${f.explanation || ''})`).join('\n')}`);
  }
  if (Array.isArray(c.examples) && c.examples.length > 0) {
    parts.push(`Solved Examples:\n${c.examples.slice(0, 8).map((ex) => `- ${ex.title}: ${ex.problem} -> ${ex.solution}`).join('\n')}`);
  }
  if (Array.isArray(c.examOrientedPoints) && c.examOrientedPoints.length > 0) {
    parts.push(`Exam-Oriented Points:\n- ${c.examOrientedPoints.slice(0, 15).join('\n- ')}`);
  }
  if (Array.isArray(glossary) && glossary.length > 0) {
    parts.push(`Key Terms:\n${glossary.slice(0, 25).map((w) => `- ${w.word}: ${w.englishMeaning || ''}`).join('\n')}`);
  }
  const combined = parts.join('\n\n').trim();
  return combined.length >= 120 ? combined.slice(0, 14000) : null;
}

async function generateChapterMcqs({
  db,
  userId,
  role,
  section,
  chapter,
  count = 20,
  distribution = null,
  avoidQuestions = [],
  targetTopics = [],
  preferNotesText = false
}) {
  const [aiNotesDoc, glossaryDocs] = db
    ? await Promise.all([
      db.collection('aiContent').findOne({ chapterId: chapter.id, type: 'notes' }),
      db.collection('vocabulary').find({ chapterId: chapter.id }).limit(30).toArray()
    ])
    : [null, []];
  const notesContextText = buildNotesContextText(chapter, aiNotesDoc, glossaryDocs);
  const useNotesDirectly = Boolean(preferNotesText && notesContextText);
  const pdf = useNotesDirectly ? null : await getChapterNcertPdfBase64(db, chapter, { required: !notesContextText });

  const cappedCount = Math.min(25, Math.max(1, Number(count) || 10));
  const distText = distribution
    ? `Difficulty split: Easy=${distribution.Easy || 0}, Moderate=${distribution.Moderate || 0}, Hard=${distribution.Hard || 0}. Match these counts exactly and label each question with its requested difficulty. Easy means direct recall or one step; Moderate means a familiar application or two steps; Hard means multi-step reasoning using Class 8 concepts only.`
    : 'Include a balanced mix of Easy, Moderate, and Hard conceptual and application-based questions.';

  const buildMcqPrompt = (sourceLabel, extraContext = '') => `
Read the attached NCERT Book content (${sourceLabel}) and generate ${cappedCount} unique, fresh, accurate Class 8 standard MCQs strictly from this chapter:
STRICT RULES:
1. Every question MUST be grounded strictly in NCERT Class 8 content for "${chapter.title}".
2. Every single question, calculation, terminology, and explanation MUST strictly belong to NCERT Class 8 standard only. NEVER ask Class 9, Class 10, or higher-grade questions.
3. Produce ALL ${cappedCount} questions cleanly in the JSON array.
Section: ${section.name}
Chapter: ${chapter.title}
Reference Notes: ${chapter.notes || chapter.introduction || ''}
Key Concepts: ${(chapter.importantConcepts || []).join(' | ')}
${extraContext ? `\nExtracted NCERT Chapter Content:\n${extraContext}\n` : ''}
${targetTopics.length > 0 ? `Prioritize these weak/target topics: ${targetTopics.join(', ')}` : ''}
${distText}
${avoidQuestions.length > 0 ? `Do NOT repeat or closely paraphrase these recent questions:\n- ${avoidQuestions.slice(0, 50).join('\n- ')}` : ''}

Return JSON:
{
  "questions": [
    {
      "topic": "Specific sub-topic",
      "difficulty": "Easy" | "Moderate" | "Hard",
      "type": "conceptual" | "application" | "factual",
      "question": "Clear unambiguous MCQ question text",
      "options": ["Option A", "Option B", "Option C", "Option D"],
      "correctIndex": 0,
      "explanation": "Step-by-step simple explanation",
      "concept": "1-sentence key concept takeaway"
    }
  ]
}`;

  let parsedRes;
  if (useNotesDirectly || !pdf) {
    parsedRes = await callGeminiJson({
      db,
      userId,
      role,
      feature: 'mcq_generation_notes',
      chapterId: chapter.id,
      systemInstruction: TEACHER_SYSTEM,
      prompt: buildMcqPrompt('Extracted NCERT Notes & Concepts', notesContextText || ''),
      pdfBase64: null
    });
  } else {
    try {
      parsedRes = await callGeminiJson({
        db,
        userId,
        role,
        feature: 'mcq_generation',
        chapterId: chapter.id,
        systemInstruction: TEACHER_SYSTEM,
        prompt: buildMcqPrompt(`PDF "${pdf.fileName}"`),
        pdfBase64: pdf.base64
      });
    } catch (pdfErr) {
      if (!notesContextText) throw pdfErr;
      parsedRes = await callGeminiJson({
        db,
        userId,
        role,
        feature: 'mcq_generation_notes_fallback',
        chapterId: chapter.id,
        systemInstruction: TEACHER_SYSTEM,
        prompt: buildMcqPrompt('Extracted NCERT Notes & Concepts', notesContextText),
        pdfBase64: null
      });
    }
  }
  const { parsed, model } = parsedRes;

  const rawList = Array.isArray(parsed.questions) ? parsed.questions : [];
  const validSubs = new Set([section.id]);
  const validChs = new Set([chapter.id]);
  const existingSet = new Set(avoidQuestions.map((t) => String(t).trim().toLowerCase()));
  const inserted = [];
  const now = new Date();

  for (const raw of rawList) {
    const check = validateQuestionInput({
      ...raw,
      id: `aiq-${chapter.id}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      subjectId: section.id,
      chapterId: chapter.id,
      source: `Gemini AI (${model})`
    }, validSubs, validChs);

    if (!check.valid) continue;
    const norm = check.question.question.toLowerCase();
    if (existingSet.has(norm)) continue;
    existingSet.add(norm);

    const doc = {
      ...check.question,
      questionId: check.question.id,
      isAIGenerated: true,
      verified: true,
      createdBy: userId,
      createdAt: now
    };
    await db.collection('questions').updateOne({ id: doc.id }, { $setOnInsert: doc }, { upsert: true });
    inserted.push(doc);
  }

  return inserted;
}

async function generateMistakeRemediation({ db, userId, role, section, chapter, mistake }) {
  const prompt = `
A Class 8 student (Ali Raja) answered a question incorrectly. Help them master the underlying Class 8 concept and generate 10 fresh Class 8 NCERT standard reassessment questions (NOT repeating the original question and NEVER using Class 9+ concepts).

Section: ${section ? section.name : mistake.subject}
Chapter: ${chapter ? chapter.title : mistake.chapter}
Original Question: ${mistake.question}
Options: ${(mistake.options || []).map((o, i) => `${['A', 'B', 'C', 'D'][i]}. ${o}`).join(' | ')}
Student Selected: ${mistake.lastSelectedIndex !== undefined && mistake.options?.[mistake.lastSelectedIndex] ? mistake.options[mistake.lastSelectedIndex] : 'Unknown'}
Correct Answer: ${mistake.options?.[mistake.correctIndex] || ''}

Return JSON:
{
  "underlyingConcept": "Exact concept name",
  "simpleMistakeExplanation": "Warm, simple explanation of why the wrong option is a common trap and how to solve correctly",
  "revisionNotes": ["Bullet 1", "Bullet 2", "Bullet 3", "Bullet 4"],
  "recommendedTopic": "Topic name to revise",
  "reassessmentQuestions": [
    {
      "topic": "Same underlying concept",
      "difficulty": "Easy" | "Moderate" | "Hard",
      "type": "conceptual" | "application",
      "question": "Fresh question testing the same concept differently",
      "options": ["Option A", "Option B", "Option C", "Option D"],
      "correctIndex": 0,
      "explanation": "Clear explanation",
      "concept": "Takeaway"
    }
  ]
}
Provide 10 fresh reassessmentQuestions.`;

  const { parsed, model } = await callGeminiJson({
    db,
    userId,
    role,
    feature: 'mistake_remediation',
    chapterId: mistake.chapter,
    systemInstruction: TEACHER_SYSTEM,
    prompt
  });

  const validSubs = new Set([mistake.subject]);
  const validChs = new Set([mistake.chapter]);
  const origNorm = String(mistake.question || '').trim().toLowerCase();
  const freshQuestions = [];
  const now = new Date();

  for (const raw of Array.isArray(parsed.reassessmentQuestions) ? parsed.reassessmentQuestions : []) {
    const check = validateQuestionInput({
      ...raw,
      id: `reassess-${mistake.chapter}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      subjectId: mistake.subject,
      chapterId: mistake.chapter,
      type: 'mistake_remediation',
      source: `Gemini Remediation (${model})`
    }, validSubs, validChs);

    if (!check.valid) continue;
    if (check.question.question.trim().toLowerCase() === origNorm) continue;

    const doc = {
      ...check.question,
      questionId: check.question.id,
      isAIGenerated: true,
      verified: true,
      createdBy: userId,
      createdAt: now
    };
    await db.collection('questions').updateOne({ id: doc.id }, { $setOnInsert: doc }, { upsert: true });
    freshQuestions.push(doc);
  }

  return {
    underlyingConcept: String(parsed.underlyingConcept || mistake.topic || 'Core Concept'),
    simpleMistakeExplanation: String(parsed.simpleMistakeExplanation || mistake.explanation || ''),
    revisionNotes: Array.isArray(parsed.revisionNotes) ? parsed.revisionNotes.map(String) : [],
    recommendedTopic: String(parsed.recommendedTopic || mistake.topic || ''),
    reassessmentQuestions: freshQuestions,
    model
  };
}

async function askStudyBuddy({ db, userId, role, section, chapter, action, userMessage, mistakeContext }) {
  const actionMap = {
    explain_chapter: 'Explain this chapter simply from basics with real-life examples suitable for Class 8.',
    explain_hindi: 'Explain the key ideas of this chapter in very easy, friendly Hindi (Devanagari script with key English NCERT terms in brackets).',
    give_example: 'Give 2 clear step-by-step solved examples from this chapter.',
    ask_questions: 'Ask Ali Raja 3 short interactive check-yourself questions (without giving the answer immediately, put answers under a short "Check Your Answers" section at the bottom).',
    explain_wrong_answer: 'Explain why the wrong answer was incorrect and walk step-by-step to the correct answer kindly.',
    revision_notes: 'Give crisp last-minute revision bullet notes and formulas/definitions for this chapter.'
  };

  const directive = actionMap[action] || 'Answer the student’s syllabus doubt clearly and concisely.';
  const contextParts = [
    section ? `Section: ${section.name}` : '',
    chapter ? `Chapter: ${chapter.title}\nReference Notes: ${chapter.notes || ''}\nKey Concepts: ${(chapter.importantConcepts || []).join(' | ')}` : '',
    mistakeContext ? `Wrong Answer Context: Question="${mistakeContext.question}", Student chose="${mistakeContext.chosen}", Correct="${mistakeContext.correct}"` : '',
    userMessage ? `Student Question: ${userMessage}` : ''
  ].filter(Boolean).join('\n\n');

  const prompt = `${directive}\n\n${contextParts}\n\nKeep the response age-appropriate, encouraging, structured with clean headings or bullet points, and strictly within NCERT Class 8 standard (no Class 9+ concepts).`;

  return callGeminiText({
    db,
    userId,
    role,
    feature: 'study_buddy',
    chapterId: chapter ? chapter.id : null,
    systemInstruction: TEACHER_SYSTEM,
    prompt
  });
}

async function explainPdfPage({ db, userId, role, section, chapter, pageNumber, pageText }) {
  const cleanText = String(pageText || '').trim().slice(0, 6000);
  if (!cleanText || cleanText.length < 15) {
    const err = new Error('Is page par readable text nahi mila (scanned image page ho sakta hai).');
    err.statusCode = 400;
    err.code = 'EMPTY_PAGE_TEXT';
    throw err;
  }
  const prompt = `
Explain Page ${Number(pageNumber) || 1} of this NCERT Class 8 chapter clearly for Ali Raja (preparing for JMI Class 9 Entrance):
${section ? `Section: ${section.name}` : ''}
${chapter ? `Chapter: ${chapter.title}` : ''}

Page ${Number(pageNumber) || 1} Text:
"""
${cleanText}
"""

Return valid JSON only:
{
  "pageTitle": "Short topic heading for this page",
  "simpleEnglish": "2-4 clear sentences explaining the page in simple Class 8 English",
  "simpleHindi": "आसान और स्वाभाविक हिंदी (Devanagari) में इस पेज का पूरा मतलब 3-4 वाक्यों में",
  "keyPoints": ["Key takeaway 1", "Key takeaway 2", "Key takeaway 3"],
  "examTip": "1 important JMI exam tip or formula from this page"
}`;

  const { parsed, model } = await callGeminiJson({
    db,
    userId,
    role,
    feature: 'explain_pdf_page',
    chapterId: chapter ? chapter.id : null,
    systemInstruction: TEACHER_SYSTEM,
    prompt
  });
  return {
    pageNumber: Number(pageNumber) || 1,
    pageTitle: String(parsed.pageTitle || `Page ${Number(pageNumber) || 1}`).trim(),
    simpleEnglish: String(parsed.simpleEnglish || '').trim(),
    simpleHindi: String(parsed.simpleHindi || '').trim(),
    keyPoints: Array.isArray(parsed.keyPoints) ? parsed.keyPoints.map((p) => String(p).trim()).filter(Boolean).slice(0, 6) : [],
    examTip: String(parsed.examTip || '').trim(),
    model
  };
}

async function generateParentReportSummary({ db, userId, role, statsSummary = {} }) {
  const safeJson = JSON.stringify(statsSummary || {}).slice(0, 5000);
  const prompt = `
You are an insightful JMI Class 9 Entrance academic mentor briefing Ali Raja's Parent based on Ali's real study metrics.
Analyze these metrics carefully:
${safeJson}

Return valid JSON only:
{
  "englishSummary": "3-4 crisp sentences summarizing strengths, weak chapters, speed/guessing habits, and today's output.",
  "hindiSummary": "3-4 आसान हिंदी/हिंग्लिश वाक्य माता-पिता के लिए — आज अली ने क्या अच्छा किया, किस chapter में ध्यान देना है, और क्या जल्दीबाजी (<15s) या slow speed की समस्या है।",
  "focusActionItems": ["Action 1 for tomorrow", "Action 2", "Action 3"],
  "whatsappMessage": "Short encouraging WhatsApp-ready update message for family (4-5 lines with clear bullets)."
}`;

  const { parsed, model } = await callGeminiJson({
    db,
    userId,
    role,
    feature: 'parent_report_summary',
    chapterId: null,
    systemInstruction: TEACHER_SYSTEM,
    prompt
  });
  return {
    englishSummary: String(parsed.englishSummary || '').trim(),
    hindiSummary: String(parsed.hindiSummary || '').trim(),
    focusActionItems: Array.isArray(parsed.focusActionItems) ? parsed.focusActionItems.map((x) => String(x).trim()).filter(Boolean).slice(0, 5) : [],
    whatsappMessage: String(parsed.whatsappMessage || '').trim(),
    model
  };
}

async function lookupDictionaryWord({ db, userId, role, word }) {
  const cleanWord = String(word || '').trim().slice(0, 200);
  if (!cleanWord) {
    const err = new Error('Please enter a word to look up.');
    err.statusCode = 400;
    err.code = 'BAD_REQUEST';
    throw err;
  }

  const prompt = `
You are building a clear, student-friendly English-Hindi Dictionary entry for a Class 8 student (Ali Raja preparing for JMI Class 9 Entrance).
Look up the word, phrase, or short sentence: "${cleanWord}"

If the input is in Hindi / Roman Hindi (e.g. "imandari"), explain the closest English word alongside the Hindi meaning.
If the input is a short sentence or phrase, explain its exact clear meaning in easy Class 8 Hindi points.
Provide:
1. Exact English headword or short phrase ("word"), phonetic pronunciation ("pronunciation"), and part of speech ("partOfSpeech", e.g. Noun, Verb, Adjective, or Phrase).
2. Clear Class 8 English definition ("englishMeaning"), concise Hindi word/meaning ("hindiMeaning"), and easy 1-sentence Hindi explanation ("hindiDefinition").
3. EXACTLY 4 clear, distinct, simple HINDI meanings ("hindiMeanings" array — written cleanly in Devanagari Hindi, 3 to 4 everyday meanings/senses of that word or phrase so a Class 8 student understands immediately).
4. EXACTLY 4 distinct English meaning nuances/usages in "meanings" array.
5. EXACTLY 3 synonyms in "synonyms" array.
6. EXACTLY 3 antonyms in "antonyms" array.
6. One clean educational "exampleSentence" suitable for Class 8 NCERT / JMI Entrance.
7. One simple Hindi example ("hindiExample") explaining/translating that example in everyday Class 8 Hindi so Ali easily grasps how the word is used.

Return valid JSON only:
{
  "word": "Headword",
  "partOfSpeech": "Noun / Verb / Adjective",
  "pronunciation": "/phonetic/",
  "englishMeaning": "Clear English definition for Class 8",
  "hindiMeaning": "सरल हिंदी शब्द/अर्थ",
  "hindiDefinition": "आसान हिंदी में 1 वाक्य की परिभाषा",
  "hindiMeanings": [
    "पहला सरल हिंदी अर्थ",
    "दूसरा आसान रोज़मर्रा वाला हिंदी अर्थ",
    "तीसरा किताब / परीक्षा से जुड़ा हिंदी अर्थ",
    "चौथा मिलता-जुलता हिंदी अर्थ या भाव"
  ],
  "meanings": [
    "1. Primary meaning",
    "2. Simple everyday meaning",
    "3. Exam / textbook usage meaning",
    "4. Bilingual easy meaning (हिंदी + English)"
  ],
  "synonyms": ["syn1", "syn2", "syn3"],
  "antonyms": ["ant1", "ant2", "ant3"],
  "exampleSentence": "Simple example sentence for a Class 8 student.",
  "hindiExample": "सरल हिंदी उदाहरण वाक्य (जैसे रोज़मर्रा या किताब में इस्तेमाल होता है)"
}`;

  const { parsed, model } = await callGeminiJson({
    db,
    userId,
    role,
    feature: 'dictionary',
    chapterId: null,
    systemInstruction: TEACHER_SYSTEM,
    prompt
  });

  const cleanHindiMeanings = (Array.isArray(parsed.hindiMeanings) ? parsed.hindiMeanings : [])
    .map((m) => String(m || '').replace(/^\d+[.)]\s*/, '').trim())
    .filter(Boolean)
    .slice(0, 4);

  const entry = {
    word: String(parsed.word || cleanWord).trim().slice(0, 120),
    partOfSpeech: String(parsed.partOfSpeech || 'Word').trim().slice(0, 40),
    pronunciation: String(parsed.pronunciation || '').trim().slice(0, 80),
    englishMeaning: String(parsed.englishMeaning || '').trim(),
    hindiMeaning: String(parsed.hindiMeaning || '').trim(),
    hindiDefinition: String(parsed.hindiDefinition || '').trim(),
    hindiMeanings: cleanHindiMeanings.length > 0
      ? cleanHindiMeanings
      : [String(parsed.hindiMeaning || '').trim(), String(parsed.hindiDefinition || '').trim()].filter(Boolean),
    meanings: (Array.isArray(parsed.meanings) ? parsed.meanings : []).map((m) => String(m || '').trim()).filter(Boolean).slice(0, 4),
    synonyms: (Array.isArray(parsed.synonyms) ? parsed.synonyms : []).map((s) => String(s || '').trim()).filter(Boolean).slice(0, 3),
    antonyms: (Array.isArray(parsed.antonyms) ? parsed.antonyms : []).map((a) => String(a || '').trim()).filter(Boolean).slice(0, 3),
    exampleSentence: String(parsed.exampleSentence || '').trim(),
    hindiExample: String(parsed.hindiExample || '').trim(),
    model,
    updatedAt: Date.now()
  };

  if (db) {
    const normalizedWord = cleanWord.toLowerCase();
    await db.collection('aiContent').updateOne(
      { id: `dict:${normalizedWord}` },
      {
        $set: {
          id: `dict:${normalizedWord}`,
          type: 'dictionary',
          normalizedWord,
          chapterId: null,
          userId,
          entry,
          updatedAt: new Date()
        },
        $setOnInsert: { createdAt: new Date() }
      },
      { upsert: true }
    ).catch(() => {});
  }

  return entry;
}

async function getPyqPdfBase64(db, year, { required = true } = {}) {
  const cleanYear = Number(year);
  if (!db || !Number.isInteger(cleanYear) || cleanYear < 2016 || cleanYear > 2026) {
    const err = new Error('Select a valid JMI PYQ year between 2016 and 2026.');
    err.statusCode = 400;
    err.code = 'INVALID_PYQ_YEAR';
    throw err;
  }

  const metaDoc = await db.collection('studentProgress').findOne({
    recordKey: `pyq_paper:${cleanYear}`,
    recordType: 'pyq_paper'
  });
  const pyqMeta = metaDoc && metaDoc.value ? metaDoc.value : null;
  if (!pyqMeta || !pyqMeta.uploadId) {
    if (required) {
      const err = new Error(`JMI ${cleanYear} Question Paper PDF upload nahi hai. Pehle Parent Portal se ${cleanYear} ka PDF upload karein.`);
      err.statusCode = 400;
      err.code = 'PYQ_PDF_REQUIRED';
      throw err;
    }
    return null;
  }

  const expected = Math.max(1, Number(pyqMeta.totalChunks) || 1);
  if (pyqMeta.storageDb === 'r2' && isR2Configured()) {
    const r2Bufs = await Promise.all(
      Array.from({ length: expected }, (_, idx) => getR2ObjectBuffer(r2PyqChunkKey(cleanYear, pyqMeta.uploadId, idx)))
    );
    if (r2Bufs.some((b) => !b)) {
      if (required) {
        const err = new Error(`JMI ${cleanYear} PDF incomplete on server. Please re-upload from Parent Portal.`);
        err.statusCode = 400;
        err.code = 'PYQ_PDF_REQUIRED';
        throw err;
      }
      return null;
    }
    const combined = Buffer.concat(r2Bufs);
    return {
      base64: combined.toString('base64'),
      fileName: pyqMeta.fileName || `JMI_${cleanYear}_Question_Paper.pdf`,
      byteLength: combined.length,
      year: cleanYear
    };
  }
  const pdfDb = await getPdfDbBySlot(db, pyqMeta.storageDb);
  let chunks = await pdfDb.collection('pyqPdfChunks')
    .find({ year: cleanYear, uploadId: pyqMeta.uploadId })
    .sort({ chunkIndex: 1 })
    .toArray();
  if (chunks.length < expected) {
    const allDbs = await getAllPdfDbs(db);
    for (const entry of allDbs) {
      const alt = await entry.db.collection('pyqPdfChunks')
        .find({ year: cleanYear, uploadId: pyqMeta.uploadId })
        .sort({ chunkIndex: 1 })
        .toArray();
      if (alt.length >= expected) {
        chunks = alt;
        break;
      }
    }
  }
  if (chunks.length < expected) {
    if (required) {
      const err = new Error(`JMI ${cleanYear} PDF incomplete on server. Please re-upload from Parent Portal.`);
      err.statusCode = 400;
      err.code = 'PYQ_PDF_REQUIRED';
      throw err;
    }
    return null;
  }

  const buffers = chunks.map(extractPdfChunkBuffer);
  const combined = Buffer.concat(buffers);
  return {
    base64: combined.toString('base64'),
    fileName: pyqMeta.fileName || `JMI_${cleanYear}_Question_Paper.pdf`,
    byteLength: combined.length,
    year: cleanYear
  };
}

async function generatePyqPaperMcqs({ db, userId, role, year, count = 10, distribution = null, avoidQuestions = [] }) {
  const pdf = await getPyqPdfBase64(db, year, { required: true });
  const cappedCount = Math.min(15, Math.max(1, Number(count) || 10));
  const pyqChapterId = `pyq-${pdf.year}`;
  const distText = distribution
    ? `Difficulty split: Easy=${distribution.Easy || 0}, Moderate=${distribution.Moderate || 0}, Hard=${distribution.Hard || 0}.`
    : 'Mix Easy, Moderate, and Hard questions matching JMI Class 9 Entrance (Class 8 NCERT level).';

  const prompt = `
Read the attached JMI Class 9 Entrance ${pdf.year} Previous Year Question Paper PDF ("${pdf.fileName}") carefully and extract/create ${cappedCount} accurate MCQ questions directly from this attached paper!
STRICT RULES:
1. Extract exact questions (or closely equivalent JMI Class 9 Entrance questions covering Maths, Science, English, Social Science) present inside the attached ${pdf.year} PDF.
2. Keep every single question, option, and step-by-step explanation crystal clear for a Class 8 student.
3. Produce ALL ${cappedCount} questions cleanly in the JSON array.
${distText}
${avoidQuestions.length > 0 ? `Do NOT repeat these already extracted questions:\n- ${avoidQuestions.slice(0, 40).join('\n- ')}` : ''}

Return valid JSON:
{
  "questions": [
    {
      "topic": "JMI ${pdf.year} Paper (Maths/Science/SST/English)",
      "difficulty": "Easy" | "Moderate" | "Hard",
      "type": "application" | "conceptual" | "factual",
      "question": "Clear unambiguous MCQ question text",
      "options": ["Option A", "Option B", "Option C", "Option D"],
      "correctIndex": 0,
      "explanation": "Step-by-step simple explanation",
      "concept": "1-sentence key exam concept"
    }
  ]
}`;

  const { parsed, model } = await callGeminiJson({
    db,
    userId,
    role,
    feature: 'pyq_mcq_generation',
    chapterId: pyqChapterId,
    systemInstruction: TEACHER_SYSTEM,
    prompt,
    pdfBase64: pdf.base64
  });

  const rawList = Array.isArray(parsed.questions) ? parsed.questions : [];
  const validSubs = new Set(['pyq']);
  const validChs = new Set([pyqChapterId]);
  const existingSet = new Set(avoidQuestions.map((t) => String(t).trim().toLowerCase()));
  const inserted = [];
  const now = new Date();

  for (const raw of rawList) {
    const check = validateQuestionInput({
      ...raw,
      id: `pyqq-${pdf.year}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      subjectId: 'pyq',
      chapterId: pyqChapterId,
      source: `JMI PYQ ${pdf.year} (${model})`
    }, validSubs, validChs);

    if (!check.valid) continue;
    const norm = check.question.question.toLowerCase();
    if (existingSet.has(norm)) continue;
    existingSet.add(norm);

    const doc = {
      ...check.question,
      questionId: check.question.id,
      isAIGenerated: true,
      isPyq: true,
      pyqYear: pdf.year,
      verified: true,
      createdBy: userId,
      createdAt: now
    };
    await db.collection('questions').updateOne({ id: doc.id }, { $setOnInsert: doc }, { upsert: true });
    inserted.push(doc);
  }

  return inserted;
}

function pcmToWavBuffer(rawBuffer, sampleRate = 24000, channels = 1, bitsPerSample = 16) {
  const buf = Buffer.isBuffer(rawBuffer) ? rawBuffer : Buffer.from(rawBuffer || '');
  if (buf.length >= 12 && buf.subarray(0, 4).toString('ascii') === 'RIFF' && buf.subarray(8, 12).toString('ascii') === 'WAVE') {
    return buf;
  }
  const byteRate = sampleRate * channels * (bitsPerSample / 8);
  const blockAlign = channels * (bitsPerSample / 8);
  const header = Buffer.alloc(44);
  header.write('RIFF', 0, 'ascii');
  header.writeUInt32LE(36 + buf.length, 4);
  header.write('WAVE', 8, 'ascii');
  header.write('fmt ', 12, 'ascii');
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write('data', 36, 'ascii');
  header.writeUInt32LE(buf.length, 40);
  return Buffer.concat([header, buf]);
}

function getGeminiTtsModelChain() {
  const primary = getOptionalEnv('GEMINI_TTS_MODEL', 'gemini-2.5-flash-preview-tts');
  const candidates = [primary, 'gemini-2.5-flash-preview-tts', 'gemini-3.8-flash-tts'];
  const chain = [];
  for (const m of candidates) {
    if (m && !chain.includes(m)) chain.push(m);
  }
  return chain;
}

function buildTtsCacheId(text, voiceName = 'Aoede', lang = 'hi-IN') {
  const hash = crypto.createHash('sha256')
    .update(`${String(voiceName)}|${String(lang)}|${String(text).trim()}`)
    .digest('hex')
    .slice(0, 24);
  return `tts:${hash}`;
}

async function generateTtsAudio({ db, userId, role, text, voiceName = 'Aoede', lang = 'hi-IN' }) {
  const cleanText = String(text || '').trim().slice(0, 600);
  if (!cleanText) {
    const err = new Error('Text is required for speech generation.');
    err.statusCode = 400;
    throw err;
  }
  const allowedVoices = new Set(['Aoede', 'Kore', 'Puck', 'Zephyr', 'Charon', 'Fenrir']);
  const safeVoice = allowedVoices.has(voiceName) ? voiceName : 'Aoede';
  const cacheId = buildTtsCacheId(cleanText, safeVoice, lang);

  if (db) {
    const cached = await db.collection('aiContent').findOne({ id: cacheId, type: 'tts_audio' });
    if (cached && cached.audioBase64) {
      return {
        cached: true,
        mimeType: cached.mimeType || 'audio/wav',
        audioBase64: cached.audioBase64,
        voiceName: cached.voiceName || safeVoice,
        model: cached.model || 'cache'
      };
    }
  }

  const pool = await getGeminiKeyPool(db);
  if (pool.length === 0) {
    const err = new Error('No Gemini API key configured.');
    err.statusCode = 503;
    err.code = 'GEMINI_CONFIG_ERROR';
    throw err;
  }

  const ttsModels = getGeminiTtsModelChain();
  const MAX_TRANSIENT_KEYS = Math.min(2, pool.length);
  let transientKeys = 0;
  let lastErr = null;

  for (const keyEntry of pool) {
    let keyHadTransient = false;
    for (let mIdx = 0; mIdx < ttsModels.length; mIdx++) {
      const model = ttsModels[mIdx];
      const start = Date.now();
      try {
        const ai = new GoogleGenAI({ apiKey: keyEntry.apiKey, httpOptions: { apiVersion: 'v1beta' } });
        const promptPrefix = String(lang || '').toLowerCase().startsWith('hi')
          ? 'Speak warmly, clearly, and at a steady teaching pace in Indian Hindi/Hinglish, pronouncing every math number, fraction, and formula clearly for a Class 8 student: '
          : 'Speak warmly, clearly, and at a steady teaching pace in Indian English: ';
        const response = await ai.models.generateContent({
          model,
          contents: `${promptPrefix}${cleanText}`,
          config: {
            responseModalities: ['AUDIO'],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName: safeVoice }
              }
            }
          }
        });

        const parts = response?.candidates?.[0]?.content?.parts || [];
        const audioPart = parts.find((p) => p && p.inlineData && p.inlineData.data);
        if (!audioPart) {
          throw new Error('Gemini TTS returned no audio data.');
        }

        const rawMime = String(audioPart.inlineData.mimeType || '');
        const rateMatch = rawMime.match(/rate=(\d+)/i);
        const sampleRate = rateMatch ? Math.max(8000, Math.min(48000, Number(rateMatch[1]))) : 24000;
        const rawBuf = Buffer.from(audioPart.inlineData.data, 'base64');
        const wavBuf = pcmToWavBuffer(rawBuf, sampleRate);
        const audioBase64 = wavBuf.toString('base64');

        await Promise.allSettled([
          logAiUsage(db, {
            userId,
            role,
            feature: 'tts_audio',
            model,
            promptTokens: response?.usageMetadata?.promptTokenCount || 0,
            outputTokens: response?.usageMetadata?.candidatesTokenCount || 0,
            status: 'success',
            latencyMs: Date.now() - start
          }),
          db && wavBuf.length <= 1500000
            ? db.collection('aiContent').updateOne(
              { id: cacheId },
              {
                $setOnInsert: {
                  id: cacheId,
                  type: 'tts_audio',
                  chapterId: null,
                  userId,
                  voiceName: safeVoice,
                  lang,
                  mimeType: 'audio/wav',
                  audioBase64,
                  model,
                  createdAt: new Date()
                }
              },
              { upsert: true }
            )
            : Promise.resolve()
        ]);

        return {
          cached: false,
          mimeType: 'audio/wav',
          audioBase64,
          voiceName: safeVoice,
          model
        };
      } catch (err) {
        lastErr = err;
        const isLimit = isQuotaOrRateLimitError(err);
        const isBadKey = isAuthOrKeyError(err);
        const isMissing = isModelUnavailableError(err);
        const isTransient = isTransientModelError(err);

        if ((isMissing || isTransient) && mIdx + 1 < ttsModels.length) {
          keyHadTransient = isTransient;
          if (isTransient) await sleep(250);
          continue;
        }
        if (isTransient || (mIdx > 0 && (isMissing || keyHadTransient))) {
          keyHadTransient = true;
          break;
        }
        if (mIdx === 0 && (isLimit || isBadKey) && keyEntry.source === 'parent') {
          await updateParentKeyHealth(db, keyEntry.id, {
            lastError: String(err.message || 'TTS error').slice(0, 200),
            lastErrorAt: new Date(),
            rateLimitedUntil: new Date(Date.now() + 60 * 60 * 1000)
          });
        }
        break;
      }
    }
    if (keyHadTransient) {
      transientKeys += 1;
      if (transientKeys >= MAX_TRANSIENT_KEYS) break;
      await sleep(350);
    }
  }

  const outErr = new Error((lastErr && lastErr.message) ? String(lastErr.message).slice(0, 200) : 'Gemini TTS failed.');
  outErr.statusCode = isTransientModelError(lastErr) ? 503 : (isQuotaOrRateLimitError(lastErr) ? 429 : 502);
  throw outErr;
}

async function extractRawTextFromPdfWithGemini({ db, userId, role, pdfBase64, fileName = 'questions.pdf' }) {
  const prompt = `Extract ALL questions, all 4 options (A, B, C, D), and any Answer Key verbatim as clean plain text from this PDF ("${fileName}"). Keep every question numbered (1., 2., 3...) on new lines. Do NOT omit any question. Return plain text only (no markdown fences).`;
  const { text } = await executeWithKeyPool({
    db,
    userId,
    role,
    feature: 'doc_pdf_extract',
    chapterId: null,
    runRequest: async (ai, model) => {
      const response = await ai.models.generateContent({
        model,
        contents: buildGeminiContents(prompt, pdfBase64),
        config: {
          temperature: 0.1,
          maxOutputTokens: 16384
        }
      });
      return { text: String(response?.text || '').trim() };
    }
  });
  return text;
}

async function classifyAndFormatDocQuestionsBatch({
  db,
  userId,
  role,
  section,
  chapter,
  batchText,
  answerKeyHint = '',
  batchIndex = 0,
  docBatchId = ''
}) {
  const prompt = `
You are importing questions provided by a Parent for Class 8 / JMI Class 9 Entrance:
Subject: ${section?.name || chapter.subjectId}
Chapter: ${chapter.title}

Read EVERY SINGLE QUESTION in the document snippet below and convert it into clean, structured MCQ JSON, dividing each question accurately into "Easy", "Moderate", or "Hard" difficulty for JMI Class 9 Entrance level:
- "Easy": direct recall, basic definition, simple formula or 1-step problem.
- "Moderate": NCERT conceptual / application / 2-step calculation or reasoning.
- "Hard": tricky multi-step JMI entrance / assertion-reason / high-order conceptual question.

STRICT RULES:
1. Extract EVERY question from the input text — do NOT skip or merge any question.
2. Preserve original question wording and options accurately. If an item only gives a question without 4 options (e.g. fill-in-the-blank or short Q), convert it faithfully into a clean 4-option MCQ with plausible distractors.
3. Determine correctIndex (0=A, 1=B, 2=C, 3=D) using inline marks or the Answer Key below if provided, otherwise solve accurately.
4. Provide a concise topic label and 1-2 line Class 8 explanation.

${answerKeyHint ? `Answer Key Hint from Document:\n${answerKeyHint}\n` : ''}
Document Snippet (Batch ${batchIndex + 1}):
"""
${String(batchText || '').slice(0, 8000)}
"""

Return valid JSON only:
{
  "questions": [
    {
      "topic": "Short topic",
      "difficulty": "Easy" | "Moderate" | "Hard",
      "type": "conceptual" | "application" | "factual",
      "question": "Exact clean question text",
      "options": ["Option A", "Option B", "Option C", "Option D"],
      "correctIndex": 0,
      "explanation": "Concise explanation"
    }
  ]
}`;

  const { parsed, model } = await callGeminiJson({
    db,
    userId,
    role,
    feature: 'parent_doc_classify',
    chapterId: chapter.id,
    systemInstruction: TEACHER_SYSTEM,
    prompt,
    pdfBase64: null
  });

  const rawList = Array.isArray(parsed?.questions) ? parsed.questions : [];
  const validSubs = new Set([chapter.subjectId]);
  const validChs = new Set([chapter.id]);
  const cleanBatchId = String(docBatchId || `doc_${Date.now().toString(36)}`).replace(/[^a-zA-Z0-9_-]/g, '');
  const now = new Date();
  const saved = [];

  for (let i = 0; i < rawList.length; i++) {
    const raw = rawList[i];
    const check = validateQuestionInput({
      ...raw,
      id: `docq_${chapter.id}_${cleanBatchId}_b${batchIndex}_${i}`,
      subjectId: chapter.subjectId,
      chapterId: chapter.id,
      source: `Parent Doc (${model})`
    }, validSubs, validChs);

    if (!check.valid) continue;

    const doc = {
      ...check.question,
      questionId: check.question.id,
      isAIGenerated: false,
      isParentDoc: true,
      isCustomByParent: true,
      docBatchId: cleanBatchId,
      disabledByParent: false,
      verified: true,
      createdBy: userId,
      createdAt: now,
      updatedAt: now
    };
    await db.collection('questions').updateOne({ id: doc.id }, { $set: doc }, { upsert: true });
    saved.push(doc);
  }

  return saved;
}

module.exports = {
  maskApiKey,
  parseApiKeysInput,
  getGeminiKeyPool,
  hasAvailableGeminiKey,
  buildPublicGeminiKeySummary,
  testParentGeminiKeys,
  isQuotaOrRateLimitError,
  isAuthOrKeyError,
  isModelUnavailableError,
  isTransientModelError,
  getGeminiModelChain,
  executeWithKeyPool,
  getChapterNcertPdfBase64,
  getPyqPdfBase64,
  isVocabEntryEnriched,
  generateChapterNotes,
  generateChapterVocabulary,
  generateChapterMcqs,
  generatePyqPaperMcqs,
  extractRawTextFromPdfWithGemini,
  classifyAndFormatDocQuestionsBatch,
  lookupDictionaryWord,
  generateMistakeRemediation,
  askStudyBuddy,
  explainPdfPage,
  generateParentReportSummary,
  pcmToWavBuffer,
  getGeminiTtsModelChain,
  buildTtsCacheId,
  generateTtsAudio
};
