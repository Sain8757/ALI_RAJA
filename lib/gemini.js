'use strict';

const { GoogleGenAI } = require('@google/genai');
const { getOptionalEnv } = require('./env');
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

function isQuotaOrRateLimitError(err) {
  const msg = String((err && err.message) || err || '').toLowerCase();
  const status = err && (err.status || err.code);
  return status === 429 ||
    msg.includes('429') ||
    msg.includes('resource_exhausted') ||
    msg.includes('quota') ||
    msg.includes('rate limit') ||
    msg.includes('too many requests') ||
    msg.includes('exceeded');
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

function buildPublicGeminiKeySummary(parentKeys = []) {
  const nowMs = Date.now();
  return (Array.isArray(parentKeys) ? parentKeys : []).map((entry, idx) => {
    const cooldownMs = entry.rateLimitedUntil ? new Date(entry.rateLimitedUntil).getTime() : 0;
    const inCooldown = cooldownMs > nowMs;
    return {
      id: entry.id || `gkey_${idx}`,
      label: entry.label || `API Key ${idx + 1}`,
      maskedKey: maskApiKey(entry.apiKey),
      addedAt: entry.addedAt || null,
      lastUsedAt: entry.lastUsedAt || null,
      lastError: entry.lastError || null,
      lastErrorAt: entry.lastErrorAt || null,
      rateLimitedUntil: inCooldown ? entry.rateLimitedUntil : null,
      status: inCooldown ? 'rate_limited' : (entry.lastError ? 'warning' : 'active')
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

  const chunks = await db.collection('chapterPdfChunks')
    .find({ chapterId: chapter.id, uploadId: chapter.ncertPdf.uploadId })
    .sort({ chunkIndex: 1 })
    .toArray();

  const expected = Math.max(1, Number(chapter.ncertPdf.totalChunks) || 1);
  if (chunks.length < expected) {
    if (required) {
      const err = new Error(`NCERT Book PDF incomplete for "${chapter.title}". Please re-upload from Parent Portal.`);
      err.statusCode = 400;
      err.code = 'NCERT_PDF_REQUIRED';
      throw err;
    }
    return null;
  }

  const buffers = chunks.map((c) => Buffer.from(String(c.dataBase64 || ''), 'base64'));
  const combined = Buffer.concat(buffers);
  return {
    base64: combined.toString('base64'),
    fileName: chapter.ncertPdf.fileName || `${chapter.title}.pdf`,
    byteLength: combined.length
  };
}

function isAuthOrKeyError(err) {
  const msg = String((err && err.message) || err || '').toLowerCase();
  const status = err && (err.status || err.code);
  return status === 401 ||
    status === 403 ||
    msg.includes('api_key_invalid') ||
    msg.includes('api key not valid') ||
    msg.includes('permission_denied') ||
    msg.includes('expired');
}

async function testParentGeminiKeys(db) {
  const parentKeys = await getParentGeminiKeys(db);
  if (parentKeys.length === 0) return [];
  const model = getOptionalEnv('GEMINI_MODEL', 'gemini-2.5-flash');

  await Promise.allSettled(
    parentKeys.map(async (entry) => {
      const cleanKey = String(entry && entry.apiKey ? entry.apiKey : '').trim();
      if (!cleanKey) return;
      try {
        const ai = new GoogleGenAI({ apiKey: cleanKey });
        await ai.models.generateContent({
          model,
          contents: 'Reply with OK',
          config: { maxOutputTokens: 8, temperature: 0 }
        });
        await updateParentKeyHealth(db, entry.id, {
          lastUsedAt: new Date(),
          rateLimitedUntil: null,
          lastError: null,
          lastErrorAt: null
        });
      } catch (err) {
        const errMsg = String(err && err.message ? err.message : 'Key test failed').slice(0, 200);
        const shouldCooldown = isQuotaOrRateLimitError(err) || isAuthOrKeyError(err);
        await updateParentKeyHealth(db, entry.id, {
          lastError: errMsg,
          lastErrorAt: new Date(),
          ...(shouldCooldown ? { rateLimitedUntil: new Date(Date.now() + 60 * 60 * 1000) } : {})
        });
      }
    })
  );

  const refreshed = await getParentGeminiKeys(db);
  return buildPublicGeminiKeySummary(refreshed);
}

function isModelUnavailableError(err) {
  const msg = String((err && err.message) || err || '').toLowerCase();
  return msg.includes('not found') || msg.includes('404') || msg.includes('not supported');
}

async function executeWithKeyPool({ db, userId, role, feature, chapterId, runRequest }) {
  const pool = await getGeminiKeyPool(db);
  if (pool.length === 0) {
    const err = new Error('No Gemini API key configured. Parent can add Gemini API keys in the Parent Portal.');
    err.statusCode = 503;
    err.code = 'GEMINI_CONFIG_ERROR';
    throw err;
  }
  const primaryModel = getOptionalEnv('GEMINI_MODEL', 'gemini-2.5-flash');
  const fallbackModel = primaryModel === 'gemini-2.0-flash' ? 'gemini-2.5-flash' : 'gemini-2.0-flash';
  let lastErr = null;

  for (const keyEntry of pool) {
    const modelsToTry = [primaryModel];
    for (let mIdx = 0; mIdx < modelsToTry.length; mIdx++) {
      const model = modelsToTry[mIdx];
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

        if (!isLimit && !isBadKey && mIdx === 0 && isModelUnavailableError(err) && !modelsToTry.includes(fallbackModel)) {
          modelsToTry.push(fallbackModel);
          continue;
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
      const response = await ai.models.generateContent({
        model,
        contents: buildGeminiContents(prompt, pdfBase64),
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
          temperature: 0.45
        }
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

async function generateChapterMcqs({
  db,
  userId,
  role,
  section,
  chapter,
  count = 20,
  distribution = null,
  avoidQuestions = [],
  targetTopics = []
}) {
  const pdf = await getChapterNcertPdfBase64(db, chapter, { required: true });
  const cappedCount = Math.min(25, Math.max(1, Number(count) || 10));
  const distText = distribution
    ? `Difficulty split: Easy=${distribution.Easy || 0}, Moderate=${distribution.Moderate || 0}, Hard=${distribution.Hard || 0}. Match these counts exactly and label each question with its requested difficulty. Easy means direct recall or one step; Moderate means a familiar application or two steps; Hard means multi-step reasoning using Class 8 concepts only.`
    : 'Include a balanced mix of Easy, Moderate, and Hard conceptual and application-based questions.';

  const prompt = `
Read the attached NCERT Book PDF ("${pdf.fileName}") and generate ${cappedCount} unique, fresh, accurate Class 8 standard MCQs strictly from this attached NCERT Book PDF:
STRICT RULES:
1. Every question MUST be grounded in the attached NCERT Book PDF content for "${chapter.title}".
2. Every single question, calculation, terminology, and explanation MUST strictly belong to NCERT Class 8 standard only. NEVER ask Class 9, Class 10, or higher-grade questions.
3. Produce ALL ${cappedCount} questions cleanly in the JSON array.
Section: ${section.name}
Chapter: ${chapter.title}
Reference Notes: ${chapter.notes || chapter.introduction || ''}
Key Concepts: ${(chapter.importantConcepts || []).join(' | ')}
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

  const { parsed, model } = await callGeminiJson({
    db,
    userId,
    role,
    feature: 'mcq_generation',
    chapterId: chapter.id,
    systemInstruction: TEACHER_SYSTEM,
    prompt,
    pdfBase64: pdf.base64
  });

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

async function lookupDictionaryWord({ db, userId, role, word }) {
  const cleanWord = String(word || '').trim().slice(0, 80);
  if (!cleanWord) {
    const err = new Error('Please enter a word to look up.');
    err.statusCode = 400;
    err.code = 'BAD_REQUEST';
    throw err;
  }

  const prompt = `
You are building a clear, student-friendly English-Hindi Dictionary entry for a Class 8 student (Ali Raja preparing for JMI Class 9 Entrance).
Look up the word or short phrase: "${cleanWord}"

If the input is in Hindi / Roman Hindi (e.g. "imandari"), explain the closest English word alongside the Hindi meaning.
Provide:
1. Exact English headword ("word"), phonetic pronunciation ("pronunciation"), and part of speech ("partOfSpeech", e.g. Noun, Verb, Adjective).
2. Clear Class 8 English definition ("englishMeaning"), concise Hindi word/meaning ("hindiMeaning"), and easy 1-sentence Hindi explanation ("hindiDefinition").
3. EXACTLY 4 distinct meaning nuances/usages in "meanings" array.
4. EXACTLY 3 synonyms in "synonyms" array.
5. EXACTLY 3 antonyms in "antonyms" array.
6. One clean educational "exampleSentence" suitable for Class 8 NCERT / JMI Entrance.

Return valid JSON only:
{
  "word": "Headword",
  "partOfSpeech": "Noun / Verb / Adjective",
  "pronunciation": "/phonetic/",
  "englishMeaning": "Clear English definition for Class 8",
  "hindiMeaning": "सरल हिंदी शब्द/अर्थ",
  "hindiDefinition": "आसान हिंदी में 1 वाक्य की परिभाषा",
  "meanings": [
    "1. Primary meaning",
    "2. Simple everyday meaning",
    "3. Exam / textbook usage meaning",
    "4. Bilingual easy meaning (हिंदी + English)"
  ],
  "synonyms": ["syn1", "syn2", "syn3"],
  "antonyms": ["ant1", "ant2", "ant3"],
  "exampleSentence": "Simple example sentence for a Class 8 student."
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

  const entry = {
    word: String(parsed.word || cleanWord).trim().slice(0, 80),
    partOfSpeech: String(parsed.partOfSpeech || 'Word').trim().slice(0, 40),
    pronunciation: String(parsed.pronunciation || '').trim().slice(0, 80),
    englishMeaning: String(parsed.englishMeaning || '').trim(),
    hindiMeaning: String(parsed.hindiMeaning || '').trim(),
    hindiDefinition: String(parsed.hindiDefinition || '').trim(),
    meanings: (Array.isArray(parsed.meanings) ? parsed.meanings : []).map((m) => String(m || '').trim()).filter(Boolean).slice(0, 4),
    synonyms: (Array.isArray(parsed.synonyms) ? parsed.synonyms : []).map((s) => String(s || '').trim()).filter(Boolean).slice(0, 3),
    antonyms: (Array.isArray(parsed.antonyms) ? parsed.antonyms : []).map((a) => String(a || '').trim()).filter(Boolean).slice(0, 3),
    exampleSentence: String(parsed.exampleSentence || '').trim(),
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

  const chunks = await db.collection('pyqPdfChunks')
    .find({ year: cleanYear, uploadId: pyqMeta.uploadId })
    .sort({ chunkIndex: 1 })
    .toArray();

  const expected = Math.max(1, Number(pyqMeta.totalChunks) || 1);
  if (chunks.length < expected) {
    if (required) {
      const err = new Error(`JMI ${cleanYear} PDF incomplete on server. Please re-upload from Parent Portal.`);
      err.statusCode = 400;
      err.code = 'PYQ_PDF_REQUIRED';
      throw err;
    }
    return null;
  }

  const buffers = chunks.map((c) => Buffer.from(String(c.dataBase64 || ''), 'base64'));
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

module.exports = {
  maskApiKey,
  parseApiKeysInput,
  getGeminiKeyPool,
  hasAvailableGeminiKey,
  buildPublicGeminiKeySummary,
  testParentGeminiKeys,
  getChapterNcertPdfBase64,
  getPyqPdfBase64,
  isVocabEntryEnriched,
  generateChapterNotes,
  generateChapterVocabulary,
  generateChapterMcqs,
  generatePyqPaperMcqs,
  lookupDictionaryWord,
  generateMistakeRemediation,
  askStudyBuddy
};
