#!/usr/bin/env node
'use strict';

const assert = require('assert');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

// Provide deterministic test session secret for token HMAC tests
process.env.SESSION_SECRET = process.env.SESSION_SECRET || 'test-only-ephemeral-session-secret-32-chars';

const { COLLECTIONS } = require('../lib/db');
const {
  hashPassword,
  verifyPassword,
  generateOpaqueToken,
  hashToken,
  createSession,
  SESSION_COOKIE_MAX_AGE_SEC,
  verifyCsrf,
  parseCookies,
  buildSessionCookie
} = require('../lib/security');
const {
  validateQuestionInput,
  validateUsername,
  validatePasswordStrength,
  sanitizeSectionFlags,
  extractYouTubeVideoId,
  validateChapterVideosInput,
  validateCoverImageDataUrl
} = require('../lib/validation');
const {
  buildChapterAutoFillQuestions,
  buildDifficultyQuotas,
  allocateSelectedChapterQuotas,
  selectQuestionsWithDistribution,
  gradeFrozenExam,
  buildGeminiLockScope,
  computeNextGeminiLock
} = require('../lib/examEngine');
const {
  maskApiKey,
  parseApiKeysInput,
  getGeminiKeyPool,
  buildPublicGeminiKeySummary,
  isQuotaOrRateLimitError,
  isAuthOrKeyError,
  isTransientModelError,
  getGeminiModelChain,
  executeWithKeyPool,
  isVocabEntryEnriched,
  getChapterNcertPdfBase64,
  getPyqPdfBase64,
  lookupDictionaryWord,
  generatePyqPaperMcqs,
  pcmToWavBuffer,
  getGeminiTtsModelChain,
  buildTtsCacheId,
  explainPdfPage,
  generateParentReportSummary
} = require('../lib/gemini');
const {
  parseCompactViews,
  parseDurationSeconds,
  scoreVideoCandidate
} = require('../lib/youtubeSearch');
const {
  generateVapidKeys,
  createVapidAuthHeader,
  encryptWebPushPayload
} = require('../lib/webPush');
const {
  getIstDateParts,
  sanitizeTimetableConfig,
  buildConfiguredBlocks,
  getCurrentScheduleBlock,
  getOrderedChaptersForTrack,
  pickTrackMissionChapter,
  getChapterSectionProgress,
  getChapterForGroupFromLists,
  getAlertStage,
  buildReminderMessage
} = require('../lib/timetable');
const pushHandler = require('../api/push');

async function run() {
  console.log('1. Verifying Master Syllabus (10 sections, 110 learning units) & Question Bank...');
  const subjectsData = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'data/subjects.json'), 'utf8'));
  const questionsData = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'data/questions.json'), 'utf8'));

  assert.strictEqual(subjectsData.subjects.length, 10, 'Expected 10 independent sections');
  const totalChapters = subjectsData.subjects.reduce((sum, s) => sum + (s.chapters || []).length, 0);
  assert.strictEqual(totalChapters, 110, 'Expected exact 110 learning units');

  const expectedCounts = {
    'math-old': 16,
    'math-new': 14,
    'science-old': 13,
    'science-new': 13,
    'english-grammar': 15,
    'history': 8,
    'geography': 6,
    'civics': 8,
    'exploring-society': 7,
    'supplementary': 10
  };
  for (const sub of subjectsData.subjects) {
    assert.strictEqual(sub.chapters.length, expectedCounts[sub.id], `Mismatch count for ${sub.id}`);
  }
  assert(questionsData.questions.length >= 432, 'Preserved all existing 432 curated MCQs');

  console.log('2. Verifying 12 MongoDB Atlas collections definition...');
  const expectedCollections = [
    'users', 'sessions', 'subjects', 'chapters', 'questions', 'aiContent',
    'examAttempts', 'studentProgress', 'vocabulary', 'studyPlans', 'achievements', 'aiUsageLogs'
  ];
  assert.deepStrictEqual(COLLECTIONS, expectedCollections);

  console.log('3. Verifying Argon2id password hashing, CSRF, and cookie security...');
  const hash = await hashPassword('AliRajaTest!2027');
  assert(hash.startsWith('$argon2id$'), 'Expected Argon2id hash format');
  assert.strictEqual(await verifyPassword(hash, 'AliRajaTest!2027'), true);
  assert.strictEqual(await verifyPassword(hash, 'WrongPassword'), false);

  const tok = generateOpaqueToken(24);
  const tokHash = hashToken(tok);
  assert.strictEqual(tokHash.length, 64);

  const csrfToken = generateOpaqueToken(16);
  assert.strictEqual(
    verifyCsrf({ headers: { 'x-csrf-token': csrfToken, host: 'aliraja.vercel.app', origin: 'https://aliraja.vercel.app' } }, { csrfToken }),
    true
  );
  assert.strictEqual(
    verifyCsrf({ headers: { 'x-csrf-token': 'bad', host: 'aliraja.vercel.app', origin: 'https://aliraja.vercel.app' } }, { csrfToken }),
    false
  );
  assert.strictEqual(
    verifyCsrf({ headers: { 'x-csrf-token': csrfToken, host: 'aliraja.vercel.app', origin: 'https://evil.example' } }, { csrfToken }),
    false
  );

  const cookieStr = buildSessionCookie('abc123', 3600, { headers: { 'x-forwarded-proto': 'https' } });
  assert(cookieStr.includes('HttpOnly') && cookieStr.includes('SameSite=Lax') && cookieStr.includes('Secure'));
  assert(cookieStr.includes('Max-Age=3600'));
  let createdSession;
  await createSession(
    { collection: () => ({ insertOne: async (session) => { createdSession = session; } }) },
    { userId: 'test-user', username: 'student', role: 'student' },
    { headers: { 'user-agent': 'verification-test' } }
  );
  assert.strictEqual(createdSession.expiresAt, undefined, 'New sessions remain active until explicitly revoked');
  assert.strictEqual(SESSION_COOKIE_MAX_AGE_SEC, 10 * 365 * 24 * 60 * 60);
  const parsed = parseCookies({ headers: { cookie: 'ar_session=abc123; other=1' } });
  assert.strictEqual(parsed.ar_session, 'abc123');

  console.log('4. Verifying account rules, validation, and section completion flags...');
  assert.strictEqual(validateUsername('ali.raja'), 'ali.raja');
  assert.strictEqual(validateUsername('parent'), 'parent');
  assert.strictEqual(validateUsername('random_user'), null);
  assert.notStrictEqual(validatePasswordStrength('short'), null);
  assert.strictEqual(validatePasswordStrength('ValidPass123'), null);

  const validSubs = new Set(subjectsData.subjects.map((s) => s.id));
  const validChs = new Set(subjectsData.subjects.flatMap((s) => s.chapters.map((c) => c.id)));
  for (const q of questionsData.questions) {
    const check = validateQuestionInput(q, validSubs, validChs);
    assert(check.valid, `Invalid seed question ${q.id}: ${check.errors.join(', ')}`);
  }

  const flags = sanitizeSectionFlags({
    aiNotesDone: true,
    vocabDone: false,
    watchedVideos: { dQw4w9WgXcQ: true, bad: 'yes' },
    videoNotes: { dQw4w9WgXcQ: [{ time: '02:15', note: 'Key point', createdAt: 1700000000 }] },
    revisionCount: 2,
    lastRevisedAt: 1700000000000,
    nextRevisionAt: 1700259200000,
    unknownField: 'hack'
  });
  assert.strictEqual(flags.aiNotesDone, true);
  assert.strictEqual(flags.vocabDone, false);
  assert.deepStrictEqual(flags.watchedVideos, { dQw4w9WgXcQ: true });
  assert.strictEqual(flags.videoNotes.dQw4w9WgXcQ.length, 1);
  assert.strictEqual(flags.videoNotes.dQw4w9WgXcQ[0].time, '02:15');
  assert.strictEqual(flags.revisionCount, 2);
  assert.strictEqual(flags.lastRevisedAt, 1700000000000);
  assert.strictEqual(flags.nextRevisionAt, 1700259200000);
  assert.strictEqual(flags.unknownField, undefined);

  console.log('5. Verifying exam distribution, frozen grading, and negative marking...');
  assert.deepStrictEqual(buildDifficultyQuotas(100), { Easy: 40, Moderate: 40, Hard: 20 });
  assert.deepStrictEqual(buildDifficultyQuotas(5), { Easy: 2, Moderate: 2, Hard: 1 });
  assert.deepStrictEqual(buildDifficultyQuotas(0), { Easy: 0, Moderate: 0, Hard: 0 });
  assert.deepStrictEqual(buildDifficultyQuotas(25, 'Easy'), { Easy: 25, Moderate: 0, Hard: 0 });
  assert.deepStrictEqual(buildDifficultyQuotas(25, 'Moderate'), { Easy: 0, Moderate: 25, Hard: 0 });
  assert.deepStrictEqual(buildDifficultyQuotas(25, 'Hard'), { Easy: 0, Moderate: 0, Hard: 25 });
  const samplePool = [];
  for (let i = 0; i < 40; i++) samplePool.push({ id: `e${i}`, subjectId: 'math-old', chapterId: 'math-old-01', difficulty: 'Easy', question: `E${i}?`, options: ['1', '2', '3', '4'], correctIndex: 0 });
  for (let i = 0; i < 40; i++) samplePool.push({ id: `m${i}`, subjectId: 'math-old', chapterId: 'math-old-01', difficulty: 'Moderate', question: `M${i}?`, options: ['1', '2', '3', '4'], correctIndex: 1 });
  for (let i = 0; i < 20; i++) samplePool.push({ id: `h${i}`, subjectId: 'math-old', chapterId: 'math-old-01', difficulty: 'Hard', question: `H${i}?`, options: ['1', '2', '3', '4'], correctIndex: 2 });

  const selected = selectQuestionsWithDistribution(samplePool, 100, { Easy: 40, Moderate: 40, Hard: 20 }, new Set());
  assert.strictEqual(selected.length, 100);
  assert.strictEqual(selected.filter((q) => q.difficulty === 'Easy').length, 40);
  assert.strictEqual(selected.filter((q) => q.difficulty === 'Moderate').length, 40);
  assert.strictEqual(selected.filter((q) => q.difficulty === 'Hard').length, 20);

  const frozen = {
    questionsSnapshot: selected.slice(0, 4),
    marksPerQuestion: 1,
    negativeMarking: false,
    negativeMarkValue: 0,
    durationSec: 600,
    startedAt: new Date(Date.now() - 120000),
    deadlineAt: new Date(Date.now() + 480000)
  };
  const answers = {
    [frozen.questionsSnapshot[0].id]: frozen.questionsSnapshot[0].correctIndex,
    [frozen.questionsSnapshot[1].id]: frozen.questionsSnapshot[1].correctIndex,
    [frozen.questionsSnapshot[2].id]: (frozen.questionsSnapshot[2].correctIndex + 1) % 4
  };
  const graded = gradeFrozenExam({
    frozenExam: frozen,
    answersMap: answers,
    questionTimesMap: { [frozen.questionsSnapshot[0].id]: 30 },
    markedReviewMap: {},
    autoSubmitted: false,
    submittedAt: Date.now()
  });
  assert.strictEqual(graded.correctCount, 2);
  assert.strictEqual(graded.incorrectCount, 1);
  assert.strictEqual(graded.unattemptedCount, 1);
  assert.strictEqual(graded.score, 2);
  assert.strictEqual(graded.percentage, 50);

  console.log('6. Verifying Service Worker precache asset list exists on disk...');
  const swText = fs.readFileSync(path.join(process.cwd(), 'sw.js'), 'utf8');
  const assetMatches = [...swText.matchAll(/'\.\/([^']+)'/g)].map((m) => m[1]);
  assert(assetMatches.length >= 20);
  for (const rel of assetMatches) {
    assert(fs.existsSync(path.join(process.cwd(), rel)), `Missing SW precache asset: ${rel}`);
  }

  console.log('7. Verifying YouTube links, Mixed 25-Q quotas, and Gemini key helpers...');
  assert.strictEqual(extractYouTubeVideoId('https://www.youtube.com/watch?v=dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
  assert.strictEqual(extractYouTubeVideoId('https://youtu.be/dQw4w9WgXcQ?si=123'), 'dQw4w9WgXcQ');
  assert.strictEqual(extractYouTubeVideoId('https://youtube.com/shorts/dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
  assert.strictEqual(extractYouTubeVideoId('https://example.com/video'), null);

  const valid3 = validateChapterVideosInput([
    { title: 'V1', url: 'https://youtu.be/dQw4w9WgXcQ' },
    { title: 'V2', url: 'https://www.youtube.com/watch?v=M7lc1UVf-VE' },
    { title: 'V3', url: 'https://www.youtube.com/shorts/aqz-KE-bpKQ' }
  ]);
  assert.strictEqual(valid3.valid, true);
  assert.strictEqual(valid3.videos.length, 3);
  const invalid4 = validateChapterVideosInput([
    { url: 'https://youtu.be/dQw4w9WgXcQ' },
    { url: 'https://youtu.be/M7lc1UVf-VE' },
    { url: 'https://youtu.be/aqz-KE-bpKQ' },
    { url: 'https://youtu.be/oHg5SJYRHA0' }
  ]);
  assert.strictEqual(invalid4.valid, false);

  const mixedOne = allocateSelectedChapterQuotas([25], 'Mixed');
  assert.deepStrictEqual(mixedOne, [{ Easy: 10, Moderate: 10, Hard: 5 }]);
  const mixedMany = allocateSelectedChapterQuotas([3, 3, 3, 3, 3, 2, 2, 2, 2, 2], 'Mixed');
  const sumMixed = mixedMany.reduce((acc, q) => ({
    Easy: acc.Easy + q.Easy,
    Moderate: acc.Moderate + q.Moderate,
    Hard: acc.Hard + q.Hard
  }), { Easy: 0, Moderate: 0, Hard: 0 });
  assert.deepStrictEqual(sumMixed, { Easy: 10, Moderate: 10, Hard: 5 });

  assert.strictEqual(maskApiKey('AIzaSyA1234567890XYZ'), 'AIzaSy••••0XYZ');
  assert.deepStrictEqual(
    parseApiKeysInput('AIzaSyA1234567890AAA\nAIzaSyA1234567890BBB, AIzaSyA1234567890AAA'),
    ['AIzaSyA1234567890AAA', 'AIzaSyA1234567890BBB']
  );

  const err503 = new Error('{"error":{"code":503,"message":"This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again later.","status":"UNAVAILABLE"}}');
  const err403 = new Error('{"error":{"code":403,"message":"The Gemini API free tier is not available for this project. To use the Gemini API, please set up billing to upgrade to the paid tier"}}');
  const err429 = new Error('{"error":{"code":429,"message":"Resource has been exhausted (e.g. check quota).","status":"RESOURCE_EXHAUSTED"}}');
  assert.strictEqual(isTransientModelError(err503), true);
  assert.strictEqual(isTransientModelError(err403), false);
  assert.strictEqual(isTransientModelError(err429), false);
  assert.strictEqual(isAuthOrKeyError(err403), true);
  assert.strictEqual(isQuotaOrRateLimitError(err429), true);
  assert(getGeminiModelChain().includes('gemini-2.5-flash-lite'), 'Expected fallback model chain to include gemini-2.5-flash-lite');

  const keySummaries = buildPublicGeminiKeySummary([
    {
      id: 'k1',
      label: 'Key 1',
      apiKey: 'AIzaSyA1234567890AAA',
      lastError: err503.message,
      lastErrorAt: new Date(Date.now() - 5 * 60 * 1000)
    },
    {
      id: 'k2',
      label: 'Key 2',
      apiKey: 'AIzaSyA1234567890BBB',
      lastError: err403.message,
      lastErrorAt: new Date(Date.now() - 5 * 60 * 1000)
    }
  ]);
  assert.strictEqual(keySummaries[0].status, 'active', 'Stale 503 transient errors should auto-clear');
  assert.strictEqual(keySummaries[0].lastError, null);
  assert.strictEqual(keySummaries[1].status, 'warning', 'Real 403 key error should remain flagged');

  const keyPatches = [];
  const fakePoolKeys = [1, 2, 3, 4].map((n) => ({
    id: `gk${n}`,
    label: `Key ${n}`,
    apiKey: `AIzaSyTestPoolKey000000${n}`,
    lastError: null,
    rateLimitedUntil: null
  }));
  const mockDbForFallback = {
    collection: (name) => {
      if (name === 'users') {
        return {
          findOne: async () => ({ geminiApiKeys: fakePoolKeys }),
          updateOne: async (_q, update) => {
            keyPatches.push(update);
          }
        };
      }
      return { insertOne: async () => {} };
    }
  };
  let seenModels = [];
  const fallbackRes = await executeWithKeyPool({
    db: mockDbForFallback,
    userId: 'u1',
    role: 'student',
    feature: 'test',
    runRequest: async (_ai, model) => {
      seenModels.push(model);
      if (model === 'gemini-2.5-flash') throw err503;
      return { result: { ok: true }, usage: {}, status: 'success' };
    }
  });
  assert.strictEqual(fallbackRes.ok, true);
  assert.strictEqual(fallbackRes.model, 'gemini-2.5-flash-lite', 'Should fall back to gemini-2.5-flash-lite on 503');
  assert.deepStrictEqual(seenModels, ['gemini-2.5-flash', 'gemini-2.5-flash-lite']);

  const overloadedPatches = [];
  let overloadedCalls = 0;
  const mockDbOverloaded = {
    collection: (name) => {
      if (name === 'users') {
        return {
          findOne: async () => ({ geminiApiKeys: fakePoolKeys }),
          updateOne: async (_q, update) => {
            overloadedPatches.push(update);
          }
        };
      }
      return { insertOne: async () => {} };
    }
  };
  let overloadErr = null;
  try {
    await executeWithKeyPool({
      db: mockDbOverloaded,
      userId: 'u1',
      role: 'student',
      feature: 'test',
      runRequest: async () => {
        overloadedCalls += 1;
        throw err503;
      }
    });
  } catch (err) {
    overloadErr = err;
  }
  assert(overloadErr && overloadErr.code === 'GEMINI_OVERLOADED' && overloadErr.statusCode === 503);
  assert.strictEqual(overloadedPatches.length, 0, '503 overload must not stamp lastError onto saved keys');
  assert(overloadedCalls <= 6, '503 overload must cap retries instead of hitting all keys');
  assert.strictEqual(validateCoverImageDataUrl('data:image/jpeg;base64,/9j/4AAQ').valid, true);
  assert.strictEqual(validateCoverImageDataUrl('').valid, true);
  assert.strictEqual(validateCoverImageDataUrl('https://evil.example/a.jpg').valid, false);

  let missingPdfErr = null;
  try {
    await getChapterNcertPdfBase64(null, { id: 'hist-01', title: 'Chapter 1: How, When and Where' }, { required: true });
  } catch (err) {
    missingPdfErr = err;
  }
  assert(missingPdfErr && missingPdfErr.code === 'NCERT_PDF_REQUIRED', 'Expected NCERT_PDF_REQUIRED error when chapter PDF missing');

  const safeFlags = sanitizeSectionFlags({
    notesBookmarked: true,
    ncertDone: true,
    notesTimeSec: 2100,
    vocabTimeSec: 6000,
    ncertTimeSec: 1800,
    notesDoneByParent: true,
    vocabDoneByParent: true,
    ncertDoneByParent: true,
    unknownFlag: true
  });
  assert.strictEqual(safeFlags.notesBookmarked, true);
  assert.strictEqual(safeFlags.ncertDone, true);
  assert.strictEqual(safeFlags.notesTimeSec, 2100);
  assert.strictEqual(safeFlags.vocabTimeSec, 6000);
  assert.strictEqual(safeFlags.ncertTimeSec, 1800);
  assert.strictEqual(safeFlags.notesDoneByParent, undefined);
  assert.strictEqual(safeFlags.vocabDoneByParent, undefined);
  assert.strictEqual(safeFlags.ncertDoneByParent, undefined);
  assert.strictEqual(safeFlags.unknownFlag, undefined);
  assert.strictEqual(typeof getGeminiKeyPool, 'function');
  assert.strictEqual(typeof isVocabEntryEnriched, 'function');
  assert.strictEqual(isVocabEntryEnriched({ word: 'Test' }), false);
  assert.strictEqual(typeof lookupDictionaryWord, 'function');
  assert.strictEqual(typeof generatePyqPaperMcqs, 'function');
  assert.strictEqual(typeof getPyqPdfBase64, 'function');

  let badPyqErr = null;
  try {
    await getPyqPdfBase64(null, 2010);
  } catch (err) {
    badPyqErr = err;
  }
  assert(badPyqErr && badPyqErr.code === 'INVALID_PYQ_YEAR', 'Expected INVALID_PYQ_YEAR for year < 2016');

  assert.strictEqual(parseCompactViews('1.2M views'), 1200000);
  assert.strictEqual(parseCompactViews('450K views'), 450000);
  assert.strictEqual(parseDurationSeconds('1:15:30'), 4530);
  assert.strictEqual(parseDurationSeconds('42:10'), 2530);
  const jmiScore = scoreVideoCandidate({
    title: 'Rational Numbers One Shot Complete Chapter | AMU & JMI Class 9 Entrance',
    channel: 'Education Adda',
    views: 250000,
    durationSec: 3600
  }, 'Chapter 1: Rational Numbers', 'Mathematics - Old NCERT');
  const shortScore = scoreVideoCandidate({
    title: 'Rational Numbers #shorts',
    channel: 'Random',
    views: 500000,
    durationSec: 45
  }, 'Chapter 1: Rational Numbers', 'Mathematics - Old NCERT');
  assert(jmiScore > 100, 'Expected JMI/AMU one-shot lecture to score strongly');
  assert(shortScore < 0, 'Expected short clip to be excluded');

  console.log('7b. Verifying Web Push (VAPID + RFC 8291 encryption) and IST Timetable nag stages...');
  const vapid = generateVapidKeys();
  assert.strictEqual(Buffer.from(vapid.publicKey, 'base64url').length, 65, 'Expected 65-byte uncompressed P-256 VAPID public key');
  const authHeader = createVapidAuthHeader({
    endpoint: 'https://web.push.apple.com/QTestEndpoint123',
    subject: vapid.subject,
    publicKey: vapid.publicKey,
    privateKey: vapid.privateKey
  });
  assert(authHeader.startsWith('vapid t=') && authHeader.includes(`, k=${vapid.publicKey}`), 'Expected valid VAPID Authorization header');

  const uaEcdh = crypto.createECDH('prime256v1');
  uaEcdh.generateKeys();
  const uaAuth = crypto.randomBytes(16);
  const sub = {
    endpoint: 'https://web.push.apple.com/QTestEndpoint123',
    keys: {
      p256dh: uaEcdh.getPublicKey().toString('base64url'),
      auth: uaAuth.toString('base64url')
    }
  };
  const secretMsg = JSON.stringify({ title: 'ALI RAJA', body: 'Kar lo bhai!' });
  const encrypted = encryptWebPushPayload(sub, secretMsg);
  const encSalt = encrypted.subarray(0, 16);
  const idLen = encrypted.readUInt8(20);
  const asPub = encrypted.subarray(21, 21 + idLen);
  const cipherAndTag = encrypted.subarray(21 + idLen);
  const shared = uaEcdh.computeSecret(asPub);
  const ikm = Buffer.from(crypto.hkdfSync('sha256', shared, uaAuth, Buffer.concat([Buffer.from('WebPush: info\0'), uaEcdh.getPublicKey(), asPub]), 32));
  const cek = Buffer.from(crypto.hkdfSync('sha256', ikm, encSalt, Buffer.from('Content-Encoding: aes128gcm\0'), 16));
  const nonce = Buffer.from(crypto.hkdfSync('sha256', ikm, encSalt, Buffer.from('Content-Encoding: nonce\0'), 12));
  const decipher = crypto.createDecipheriv('aes-128-gcm', cek, nonce);
  decipher.setAuthTag(cipherAndTag.subarray(cipherAndTag.length - 16));
  const decrypted = Buffer.concat([decipher.update(cipherAndTag.subarray(0, cipherAndTag.length - 16)), decipher.final()]);
  assert.strictEqual(decrypted.subarray(0, decrypted.length - 1).toString('utf8'), secretMsg, 'Expected RFC 8291 round-trip decryption to match');

  const istInClass = getIstDateParts(new Date('2026-12-16T07:50:00Z')); // 13:20 IST (inside 10:00-13:30 Class)
  assert.strictEqual(getCurrentScheduleBlock(istInClass)?.id, 'class');
  const istMathStart = getIstDateParts(new Date('2026-12-16T08:50:00Z')); // 14:20 IST (Maths 90m slot: 14:15-15:45)
  const mathBlock = getCurrentScheduleBlock(istMathStart);
  assert.strictEqual(mathBlock && mathBlock.id, 'math');
  assert.strictEqual(getAlertStage(mathBlock, istMathStart.minuteOfDay, 10), 0);
  const istMathNag = getIstDateParts(new Date('2026-12-16T09:00:00Z')); // 14:30 IST
  assert.strictEqual(getAlertStage(mathBlock, istMathNag.minuteOfDay, 10), 1);

  const flatChapters = subjectsData.subjects.flatMap((s) => (s.chapters || []).map((c) => ({ ...c, subjectId: s.id })));
  const mathCh = getChapterForGroupFromLists(subjectsData.subjects, flatChapters, 'math', istMathStart.dayNumber);
  assert(mathCh && mathCh.subjectId === 'math-old', 'Expected Maths to start with math-old');

  const sstOrdered = getOrderedChaptersForTrack(subjectsData.subjects, flatChapters, 'social');
  assert.strictEqual(sstOrdered[0].subjectId, 'history', 'SST track must start with History');
  const fullDone = { aiNotesDone: true, dailyMcqDone: true, chapterTestDone: true, revisionDone: true, vocabDone: true };
  assert.strictEqual(getChapterSectionProgress(fullDone).isCompleted, true);
  assert.strictEqual(getChapterSectionProgress({ aiNotesDone: true, dailyMcqDone: true }).isCompleted, false);

  const historyDoneStates = {};
  for (const ch of sstOrdered.filter((c) => c.subjectId === 'history')) {
    historyDoneStates[ch.id] = fullDone;
  }
  const nextSstAfterHistory = pickTrackMissionChapter(sstOrdered, historyDoneStates);
  assert.strictEqual(nextSstAfterHistory.subjectId, 'geography', 'SST must auto-rollover to Geography once History completes');

  const stage0Msg = buildReminderMessage(mathBlock, mathCh, 0);
  const stage1Msg = buildReminderMessage(mathBlock, mathCh, 1);
  const partialMsg = buildReminderMessage(mathBlock, mathCh, 0, { sectionsDone: 3 });
  assert(stage0Msg.body.includes('open kar lo'));
  assert(stage1Msg.title.includes('Kar lo bhai!'));
  assert(partialMsg.title.includes('3/5'));

  const istGate = getIstDateParts(new Date('2026-12-16T16:10:00Z')); // 21:40 IST (Daily 4/4 Gate: 21:35-22:30)
  const gateBlock = getCurrentScheduleBlock(istGate);
  assert.strictEqual(gateBlock && gateBlock.id, 'day-review');
  const gateMsg = buildReminderMessage(gateBlock, null, 0, { dailyDoneCount: 2, pendingLabels: ['Science', 'SST'] });
  assert(gateMsg.body.includes('2/4') && gateMsg.body.includes('Science, SST'));

  const istLateNight = new Date('2026-12-16T20:10:00Z'); // 01:40 IST on 2026-12-17
  assert.strictEqual(getIstDateParts(istLateNight).dateKey, '2026-12-17');
  assert.strictEqual(getIstDateParts(new Date(istLateNight.getTime() + 86400000)).dateKey, '2026-12-18');

  const istWakeup = getIstDateParts(new Date('2026-12-16T02:05:00Z')); // 07:35 IST (Daily Wake-Up 07:30)
  const wakeupBlock = getCurrentScheduleBlock(istWakeup);
  assert.strictEqual(wakeupBlock && wakeupBlock.id, 'wakeup');
  assert.strictEqual(getAlertStage(wakeupBlock, istWakeup.minuteOfDay, 5), 1);
  const wakeMsg0 = buildReminderMessage(wakeupBlock, null, 0);
  const wakeMsg1 = buildReminderMessage(wakeupBlock, null, 1);
  assert(wakeMsg0.title.includes('Uth Jaao'));
  assert(wakeMsg1.body.includes('Uth Gaya'));

  assert.strictEqual(typeof pushHandler, 'function');
  assert.strictEqual(typeof pushHandler._internals.runTimetablePushCheck, 'function');
  const mockRes = {
    statusCode: 200,
    headers: {},
    body: null,
    setHeader(k, v) { this.headers[k] = v; },
    end(txt) { this.body = JSON.parse(txt); }
  };
  const unauthRes = await pushHandler._internals.requireSession({ headers: {} }, mockRes, {});
  assert.strictEqual(unauthRes, null);
  assert.strictEqual(mockRes.statusCode, 401);

  const mockPushDb = {
    collection: (name) => {
      if (name === 'users') {
        return { findOne: async () => ({ userId: 'stu1', role: 'student', pushSubscriptions: [] }) };
      }
      return { findOne: async () => null };
    }
  };
  const tickRes = await pushHandler._internals.runTimetablePushCheck(mockPushDb, new Date('2026-12-16T08:50:00Z'));
  assert.strictEqual(tickRes.ok, true);
  assert.strictEqual(tickRes.skipped, 'no_subscriptions');

  const mockActiveStudyDb = {
    collection: (name) => {
      if (name === 'users') {
        return {
          findOne: async () => ({
            userId: 'stu1',
            role: 'student',
            pushSubscriptions: [{ endpoint: 'https://example.com/push', keys: { p256dh: 'x', auth: 'y' } }]
          })
        };
      }
      if (name === 'subjects') return { find: () => ({ toArray: async () => subjectsData.subjects }) };
      if (name === 'chapters') return { find: () => ({ toArray: async () => flatChapters }) };
      if (name === 'studentProgress') {
        return {
          find: () => ({ toArray: async () => [] }),
          findOne: async (q) => {
            if (q && q.recordKey === 'studyHeartbeat') {
              return { value: { activeAt: new Date('2026-12-16T08:50:00Z').getTime() - 60000, chapterId: 'math-old-01' } };
            }
            return null;
          },
          updateOne: async () => {}
        };
      }
      return { findOne: async () => null };
    }
  };
  const quietRes = await pushHandler._internals.runTimetablePushCheck(mockActiveStudyDb, new Date('2026-12-16T08:50:00Z'));
  assert.strictEqual(quietRes.ok, true);
  assert.strictEqual(quietRes.skipped, 'student_actively_studying');

  const rawPcm = Buffer.from([1, 2, 3, 4]);
  const wav = pcmToWavBuffer(rawPcm, 24000);
  assert.strictEqual(wav.subarray(0, 4).toString('ascii'), 'RIFF');
  assert.strictEqual(wav.subarray(8, 12).toString('ascii'), 'WAVE');
  assert.strictEqual(wav.readUInt32LE(24), 24000);
  assert.strictEqual(wav.length, 48);
  assert.strictEqual(pcmToWavBuffer(wav, 24000).length, 48, 'Existing WAV buffer should not be double-wrapped');
  assert(getGeminiTtsModelChain().includes('gemini-2.5-flash-preview-tts'));
  assert(buildTtsCacheId('Hello', 'Aoede', 'hi-IN').startsWith('tts:'));

  const autoQs = buildChapterAutoFillQuestions({
    chapter: { id: 'sci-old-01', subjectId: 'science-old', title: 'Crop Production' },
    aiNotes: {
      content: {
        importantDefinitions: [
          { term: 'Kharif', definition: 'Crops sown in rainy season' },
          { term: 'Rabi', definition: 'Crops grown in winter season' },
          { term: 'Irrigation', definition: 'Supply of water to crops at regular intervals' },
          { term: 'Weeding', definition: 'Removal of unwanted plants from fields' }
        ],
        formulas: [
          { name: 'Rule A', formula: 'A = B + C' },
          { name: 'Rule B', formula: 'D = E * F' },
          { name: 'Rule C', formula: 'G = H / I' },
          { name: 'Rule D', formula: 'J = K - L' }
        ]
      }
    },
    glossary: [
      { word: 'Plough', englishMeaning: 'Tool for tilling soil', synonyms: ['Tiller'], antonyms: ['Harvest'] },
      { word: 'Sowing', englishMeaning: 'Planting seeds in soil', synonyms: ['Planting'], antonyms: ['Reaping'] },
      { word: 'Manure', englishMeaning: 'Organic substance from plant waste', synonyms: ['Compost'], antonyms: ['Toxin'] },
      { word: 'Harvesting', englishMeaning: 'Cutting mature crop', synonyms: ['Reaping'], antonyms: ['Sowing'] }
    ],
    countNeeded: 15,
    existingNorms: new Set()
  });
  assert.strictEqual(autoQs.length, 15, 'Expected auto-fill to build 15 valid NCERT Notes/Vocab MCQs');
  for (const q of autoQs) {
    assert.strictEqual(validateQuestionInput(q, validSubs, validChs).valid, true);
  }

  assert.strictEqual(typeof explainPdfPage, 'function');
  let emptyPageRejected = false;
  try {
    await explainPdfPage({ db: {}, userId: 'u1', chapter: { title: 'Test' }, pageNumber: 1, pageText: 'hi' });
  } catch (err) {
    emptyPageRejected = Boolean(err && /text/i.test(err.message));
  }
  assert.strictEqual(emptyPageRejected, true, 'Expected explainPdfPage to reject short/empty page text');

  // Verify 100% Gemini mastery lock state transitions
  assert.strictEqual(buildGeminiLockScope('daily_chapter', 'math-old-01'), 'daily_chapter:math-old-01');
  assert.strictEqual(buildGeminiLockScope('chapter_test', 'sci-old-01'), 'chapter_test:sci-old-01');
  assert.strictEqual(buildGeminiLockScope('mock_exam', 'math-old-01'), null);

  const lockInit = computeNextGeminiLock({
    prevLock: null,
    examType: 'daily_chapter',
    chapterId: 'math-old-01',
    attemptId: 'att_1',
    title: 'Daily Chapter Exam',
    questionIds: ['q1', 'q2', 'q3', 'q4'],
    totalQuestions: 4,
    usedGemini: true,
    isSubmission: false
  });
  assert.strictEqual(lockInit.locked, true);
  assert.strictEqual(lockInit.questionIds.length, 4);

  const lockFailed = computeNextGeminiLock({
    prevLock: lockInit,
    examType: 'daily_chapter',
    chapterId: 'math-old-01',
    correctCount: 3,
    totalQuestions: 4,
    isSubmission: true
  });
  assert.strictEqual(lockFailed.locked, true);
  assert.strictEqual(lockFailed.lastCorrectCount, 3);
  assert.strictEqual(lockFailed.bestCorrectCount, 3);
  assert.strictEqual(lockFailed.attemptsOnPaper, 1);

  const lockCleared = computeNextGeminiLock({
    prevLock: lockFailed,
    examType: 'daily_chapter',
    chapterId: 'math-old-01',
    correctCount: 4,
    totalQuestions: 4,
    isSubmission: true
  });
  assert.strictEqual(lockCleared.locked, false);
  assert.strictEqual(lockCleared.bestCorrectCount, 4);
  assert(lockCleared.unlockedAt > 0);

  // Verify custom timetableConfig & holidayMode & generateParentReportSummary
  assert.strictEqual(typeof generateParentReportSummary, 'function');
  const customCfg = sanitizeTimetableConfig({ wakeupStart: '07:30', mathStart: '14:00', alertsEnabled: true, holidayMode: true, invalidField: 'bad' });
  assert.strictEqual(customCfg.wakeupStart, '07:30');
  assert.strictEqual(customCfg.mathStart, '14:00');
  assert.strictEqual(customCfg.holidayMode, true);
  const customBlocks = buildConfiguredBlocks(false, customCfg);
  const wakeBlk = customBlocks.find((b) => b.id === 'wakeup');
  assert.strictEqual(wakeBlk.start, '07:30');
  const istCustomWake = getIstDateParts(new Date('2026-12-16T02:05:00Z')); // 07:35 IST
  assert.strictEqual(getCurrentScheduleBlock(istCustomWake, customCfg)?.id, 'wakeup');

  console.log('7c. Verifying Parent Doc parser (.docx ZIP XML, 250-Q batch splitting & .json zero-AI import)...');
  const zlib = require('zlib');
  const { extractTextFromDocxBuffer, splitQuestionsTextIntoBatches, parseParentDocJsonQuestions, parseParentAiNotesJson, parseParentVocabJson, parseParentPyqJson } = require('../lib/docParser');
  const { buildBalancedParentDocSets, isParentDocAiUnlocked } = require('../lib/examEngine');

  const sampleXml = '<w:document><w:body><w:p><w:r><w:t>1. What is 2 + 2?</w:t></w:r></w:p><w:p><w:r><w:t>A) 3 B) 4 C) 5 D) 6</w:t></w:r></w:p></w:body></w:document>';
  const fnameBuf = Buffer.from('word/document.xml', 'utf8');
  const compXml = zlib.deflateRawSync(Buffer.from(sampleXml, 'utf8'));
  const lfh = Buffer.alloc(30 + fnameBuf.length);
  lfh.writeUInt32LE(0x04034b50, 0);
  lfh.writeUInt16LE(20, 4);
  lfh.writeUInt16LE(8, 8);
  lfh.writeUInt32LE(compXml.length, 18);
  lfh.writeUInt32LE(Buffer.byteLength(sampleXml), 22);
  lfh.writeUInt16LE(fnameBuf.length, 26);
  fnameBuf.copy(lfh, 30);
  const cdh = Buffer.alloc(46 + fnameBuf.length);
  cdh.writeUInt32LE(0x02014b50, 0);
  cdh.writeUInt16LE(20, 4);
  cdh.writeUInt16LE(20, 6);
  cdh.writeUInt16LE(8, 10);
  cdh.writeUInt32LE(compXml.length, 20);
  cdh.writeUInt32LE(Buffer.byteLength(sampleXml), 24);
  cdh.writeUInt16LE(fnameBuf.length, 28);
  cdh.writeUInt32LE(0, 42);
  fnameBuf.copy(cdh, 46);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(1, 8);
  eocd.writeUInt16LE(1, 10);
  eocd.writeUInt32LE(cdh.length, 12);
  eocd.writeUInt32LE(lfh.length + compXml.length, 16);
  const syntheticDocx = Buffer.concat([lfh, compXml, cdh, eocd]);
  const extractedDocxText = extractTextFromDocxBuffer(syntheticDocx);
  assert(extractedDocxText.includes('What is 2 + 2?'));
  assert(extractedDocxText.includes('A) 3 B) 4 C) 5 D) 6'));

  const qs250 = Array.from({ length: 250 }, (_, idx) =>
    `${idx + 1}. Sample question number ${idx + 1} for JMI exam?\nA) Opt1  B) Opt2  C) Opt3  D) Opt4`
  ).join('\n\n') + '\n\nAnswer Key:\n1. A\n2. B';
  const splitRes = splitQuestionsTextIntoBatches(qs250, { maxCharsPerBatch: 5200, maxQuestionsPerBatch: 20 });
  assert(splitRes.batches.length >= 13, `Expected >=13 batches for 250 Qs, got ${splitRes.batches.length}`);
  assert(splitRes.answerKeyHint.includes('Answer Key'));

  const fencedJson = '```json\n' + JSON.stringify({
    questions: [
      {
        topic: 'Rational Numbers',
        difficulty: 'Easy',
        question: 'What is the additive inverse of 3/5?',
        options: ['-3/5', '3/5', '5/3', '-5/3'],
        correctIndex: 0,
        explanation: 'Sum of 3/5 and -3/5 is 0.'
      },
      {
        topic: 'Square Roots',
        difficulty: 'Medium',
        question: 'Which of the following is the square of 15?',
        options: { A: '125', B: '225', C: '250', D: '195' },
        answer: 'B',
        explanation: '15 x 15 = 225.'
      },
      {
        topic: 'Identities',
        difficulty: 'Difficult',
        question: 'Find (a + b)^2 when a = 3 and b = 4.',
        options: ['12', '25', '49', '36'],
        correctAnswer: 'C',
        explanation: '(3 + 4)^2 = 7^2 = 49.'
      }
    ]
  }) + '\n```';
  const parsedJsonOut = parseParentDocJsonQuestions(fencedJson, {
    chapterId: 'math-old-01',
    subjectId: 'math-old',
    docBatchId: 'doc_test_1',
    createdBy: 'parent'
  });
  assert.strictEqual(parsedJsonOut.validDocs.length, 3);
  assert.strictEqual(parsedJsonOut.validDocs[0].difficulty, 'Easy');
  assert.strictEqual(parsedJsonOut.validDocs[1].difficulty, 'Moderate');
  assert.strictEqual(parsedJsonOut.validDocs[1].correctIndex, 1);
  assert.strictEqual(parsedJsonOut.validDocs[2].difficulty, 'Hard');
  assert.strictEqual(parsedJsonOut.validDocs[2].correctIndex, 2);
  assert.strictEqual(parsedJsonOut.validDocs[2].isParentDoc, true);
  assert.strictEqual(parsedJsonOut.validDocs[2].isAIGenerated, false);
  assert.strictEqual(parsedJsonOut.validDocs[1].explanation, '15 x 15 = 225.');

  const fake500 = Array.from({ length: 500 }, (_, i) => ({
    id: `docq_m_${i}`,
    isParentDoc: true,
    difficulty: i < 200 ? 'Easy' : (i < 400 ? 'Moderate' : 'Hard')
  }));
  const balancedSets = buildBalancedParentDocSets(fake500, 100);
  assert.strictEqual(balancedSets.length, 5);
  assert.strictEqual(balancedSets[0].questions.length, 100);
  assert.strictEqual(balancedSets[4].startNum, 401);
  assert.strictEqual(balancedSets[4].endNum, 500);
  assert.strictEqual(isParentDocAiUnlocked({ parentDocChapterTestDoneFor: 'b1', parentDocDailySetsBatch: 'b1', parentDocCompletedSets: [0, 1, 2, 3] }, 'b1', 5), false);
  assert.strictEqual(isParentDocAiUnlocked({ parentDocChapterTestDoneFor: 'b1', parentDocDailySetsBatch: 'b1', parentDocCompletedSets: [0, 1, 2, 3, 4] }, 'b1', 5), true);

  const notesParsed = parseParentAiNotesJson(JSON.stringify({
    shortNotes: 'Overview of rational numbers.',
    bulletPoints: ['Closure holds under addition'],
    easyHindiExplanation: ['परिमेय संख्या p/q रूप में होती है'],
    glossaryWords: [{ word: 'Rational', englishMeaning: 'Ratio', hindiMeaning: 'परिमेय', meanings: ['1', '2', '3', '4'], synonyms: ['a', 'b', 'c'], antonyms: ['x', 'y', 'z'], ncertLine: 'NCERT' }]
  }), { chapterId: 'math-old-01', subjectId: 'math-old', userId: 'parent' });
  assert.strictEqual(notesParsed.notesDoc.id, 'ainotes_math-old-01');
  assert.strictEqual(notesParsed.notesDoc.content.bulletPoints.length, 1);
  assert.strictEqual(notesParsed.glossaryWords.length, 1);

  const vocabParsed = parseParentVocabJson(JSON.stringify({
    words: [{
      word: 'Commutative',
      pronunciation: 'kuh-myoo-tuh-tiv',
      englishMeaning: 'Order does not change result',
      hindiMeaning: 'क्रमविनिमेय',
      hindiDefinition: 'संख्याओं का क्रम बदलने पर उत्तर नहीं बदलता',
      hindiMeanings: ['अर्थ 1', 'अर्थ 2', 'अर्थ 3', 'अर्थ 4'],
      meanings: ['1. Order swap', '2. Everyday', '3. Math law', '4. Bilingual'],
      synonyms: ['interchangeable', 'reversible', 'equivalent'],
      antonyms: ['non-commutative', 'ordered', 'fixed'],
      ncertLine: 'Addition is commutative for rational numbers.',
      exampleSentence: 'a + b = b + a',
      hindiExample: '2 + 3 = 3 + 2 यही क्रमविनिमेय नियम है।'
    }]
  }), { chapterId: 'math-old-01', subjectId: 'math-old' });
  assert.strictEqual(vocabParsed.length, 1);
  assert.strictEqual(vocabParsed[0].hindiMeanings.length, 4);
  assert.strictEqual(vocabParsed[0].isParentImported, true);

  const richNotesParsed = parseParentAiNotesJson(JSON.stringify({
    summary: 'Complete chapter guide.',
    importantConcepts: [{ title: 'Identity', explanation: 'a + 0 = a' }],
    bulletPoints: [{ point: 'Additive inverse', detail: '-a' }, 'Multiplicative inverse'],
    commonMistakes: ['Forgetting sign change on transpose'],
    keyDatesOrFacts: 'Zero has no reciprocal.'
  }), { chapterId: 'math-old-01', subjectId: 'math-old', userId: 'parent' });
  assert.strictEqual(richNotesParsed.notesDoc.content.shortNotes, 'Complete chapter guide.');
  assert.strictEqual(richNotesParsed.notesDoc.content.importantConcepts.length, 1);
  assert(richNotesParsed.notesDoc.content.importantConcepts[0].includes('Identity'));
  assert(richNotesParsed.notesDoc.content.bulletPoints[0].includes('Additive inverse'));
  assert.strictEqual(richNotesParsed.notesDoc.content.extraSections.length, 2);
  assert.strictEqual(richNotesParsed.notesDoc.content.extraSections[0].title, 'Common Mistakes');

  // Verify Active vs Idle & Focus telemetry summary computation
  const fmtLocalKey = (d = new Date()) => {
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `${d.getFullYear()}-${mm}-${dd}`;
  };
  const todayKeyIso = fmtLocalKey(new Date());
  const telemetryWindow = {
    ARStorage: { todayKey: fmtLocalKey }
  };
  telemetryWindow.window = telemetryWindow;
  vm.runInNewContext(fs.readFileSync(path.join(process.cwd(), 'js/analytics.js'), 'utf8'), telemetryWindow);
  const telSummary = telemetryWindow.ARAnalytics.computeDashboardSummary({
    subjects: [],
    questions: [],
    attempts: [],
    mockExams: [],
    mistakes: [],
    settings: { dailyQuestionGoal: 20, dailyMinutesGoal: 45 },
    studyLogs: [{
      dateKey: todayKeyIso,
      seconds: 2400,
      questionsPracticed: 10,
      activeAppSec: 2700,
      idleAppSec: 360,
      focusSec: 1800,
      focusSessions: 1
    }]
  });
  assert.strictEqual(telSummary.todayEffectiveMin, 45);
  assert.strictEqual(telSummary.todayActiveSec, 2700);
  assert.strictEqual(telSummary.todayIdleMin, 6);
  assert.strictEqual(telSummary.todayFocusSessions, 1);

  // Verify 10:00 AM - 1:30 PM Class timetable defaults + legacy upgrade + silent class hours
  const upgradedLegacyCfg = sanitizeTimetableConfig({ wakeupStart: '08:00', mathStart: '13:15', scienceStart: '15:00', socialStart: '17:00', englishStart: '19:15', alertsEnabled: true });
  assert.strictEqual(upgradedLegacyCfg.wakeupStart, '07:30');
  assert.strictEqual(upgradedLegacyCfg.mathStart, '14:15');
  assert.strictEqual(upgradedLegacyCfg.englishStart, '20:15');
  const ist11Am = getIstDateParts(new Date('2026-12-16T05:30:00Z')); // 11:00 IST during 10-1:30 class
  const classBlk = getCurrentScheduleBlock(ist11Am, upgradedLegacyCfg);
  assert.strictEqual(classBlk?.id, 'class');
  assert.strictEqual(classBlk?.start, '10:00');
  assert.strictEqual(classBlk?.end, '13:30');

  // Verify PYQ JSON Booklet parser + Syllabus Subject & Chapter Weightage
  const pyqParsed = parseParentPyqJson(JSON.stringify({
    examTitle: 'JAMIA MILLIA ISLAMIA — CLASS IX ENTRANCE (2024)',
    bookletCode: 'SET-B',
    questions: [
      { questionNumber: 1, subject: 'History', chapter: 'Chapter 1: How, When and Where', difficulty: 'Easy', question: 'Who divided Indian history into Hindu, Muslim and British periods?', options: ['James Mill', 'Warren Hastings', 'Lord Dalhousie', 'Lord Curzon'], correctAnswer: 'A', explanation: 'James Mill in 1817.' },
      { questionNumber: 2, subject: 'Mathematics', chapter: 'Rational Numbers', difficulty: 'Moderate', question: 'What is the additive inverse of -3/5?', options: ['3/5', '-3/5', '5/3', '-5/3'], correctAnswer: 'A', explanation: '-3/5 + 3/5 = 0.' }
    ]
  }), {
    year: 2024,
    subjects: [
      { id: 'history', name: 'History — Our Pasts III', shortName: 'History' },
      { id: 'math-old', name: 'Mathematics', shortName: 'Maths' }
    ],
    chapters: [
      { id: 'hist-01', subjectId: 'history', title: 'Chapter 1: How, When and Where' },
      { id: 'math-old-01', subjectId: 'math-old', title: 'Chapter 1: Rational Numbers' }
    ]
  });
  assert.strictEqual(pyqParsed.validDocs.length, 2);
  assert.strictEqual(pyqParsed.validDocs[0].syllabusSubjectId, 'history');
  assert.strictEqual(pyqParsed.validDocs[0].syllabusChapterId, 'hist-01');
  assert.strictEqual(pyqParsed.validDocs[1].syllabusChapterId, 'math-old-01');
  assert.strictEqual(pyqParsed.bookletMeta.bookletCode, 'SET-B');
  assert.strictEqual(pyqParsed.chapterWeightage.length, 2);

  console.log('8. Verifying JavaScript syntax across all api/, lib/, and js/ modules...');
  for (const dir of ['api', 'lib', 'js']) {
    const absDir = path.join(process.cwd(), dir);
    for (const file of fs.readdirSync(absDir).filter((f) => f.endsWith('.js'))) {
      const fullPath = path.join(absDir, file);
      const src = fs.readFileSync(fullPath, 'utf8');
      new vm.Script(src, { filename: `${dir}/${file}` });
    }
  }

  console.log('ALL VERIFICATION CHECKS PASSED!');
}

run().catch((err) => {
  console.error('TEST FAILURE:', err);
  process.exit(1);
});
