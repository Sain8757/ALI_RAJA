'use strict';

const fs = require('fs');
const path = require('path');
const { MongoClient } = require('mongodb');
const { getRequiredEnv, getOptionalEnv } = require('./env');
const { isD1Configured, getD1Db } = require('./d1');

const COLLECTIONS = [
  'users',
  'sessions',
  'subjects',
  'chapters',
  'questions',
  'aiContent',
  'examAttempts',
  'studentProgress',
  'vocabulary',
  'studyPlans',
  'achievements',
  'aiUsageLogs'
];

let indexesEnsured = false;
let seedVerifiedInProcess = false;

/**
 * Reuse a single pooled MongoClient across Vercel serverless invocations.
 */
async function getClient() {
  if (globalThis._arMongoClientPromise) {
    return globalThis._arMongoClientPromise;
  }
  const uri = getRequiredEnv('MONGODB_URI');
  const client = new MongoClient(uri, {
    maxPoolSize: 10,
    minPoolSize: 1,
    serverSelectionTimeoutMS: 12000,
    socketTimeoutMS: 45000
  });
  globalThis._arMongoClientPromise = client.connect().catch((err) => {
    globalThis._arMongoClientPromise = null;
    throw err;
  });
  return globalThis._arMongoClientPromise;
}

async function getDb() {
  if (isD1Configured()) {
    return getD1Db();
  }
  const client = await getClient();
  const dbName = getOptionalEnv('MONGODB_DB', 'ali_raja_jmi_2027');
  const db = client.db(dbName);
  if (!indexesEnsured) {
    try {
      await ensureIndexes(db);
    } catch (idxErr) {
      if (!isMongoQuotaError(idxErr)) throw idxErr;
    }
    indexesEnsured = true;
  }
  return db;
}

/**
 * Ensure all 12 MongoDB collections exist with required unique and query indexes.
 */
async function ensureIndexes(db) {
  const existing = new Set((await db.listCollections().toArray()).map((c) => c.name));
  for (const name of COLLECTIONS) {
    if (!existing.has(name)) {
      await db.createCollection(name).catch(() => {});
    }
  }

  // Self-heal legacy compound sparse index on examAttempts.clientAttemptId (compound sparse indexes still collide on null)
  try {
    const examAttemptIndexes = await db.collection('examAttempts').indexes();
    const legacyClientIdx = examAttemptIndexes.find((idx) => idx.name === 'uniq_user_clientAttemptId');
    if (legacyClientIdx && !legacyClientIdx.partialFilterExpression) {
      await db.collection('examAttempts').dropIndex('uniq_user_clientAttemptId').catch(() => {});
    }
    await db.collection('examAttempts').updateMany(
      { clientAttemptId: null },
      { $unset: { clientAttemptId: '' } }
    ).catch(() => {});
  } catch (_err) {}

  await Promise.all([
    db.collection('users').createIndexes([
      { key: { userId: 1 }, unique: true, name: 'uniq_userId' },
      { key: { username: 1 }, unique: true, name: 'uniq_username' },
      { key: { role: 1 }, name: 'idx_role' }
    ]),
    db.collection('sessions').createIndexes([
      { key: { sessionId: 1 }, unique: true, name: 'uniq_sessionId' },
      { key: { tokenHash: 1 }, unique: true, name: 'uniq_tokenHash' },
      { key: { userId: 1, revoked: 1 }, name: 'idx_user_revoked' },
      { key: { expiresAt: 1 }, expireAfterSeconds: 0, name: 'ttl_expiresAt' }
    ]),
    db.collection('subjects').createIndexes([
      { key: { id: 1 }, unique: true, name: 'uniq_subject_id' },
      { key: { sectionNumber: 1 }, name: 'idx_sectionNumber' }
    ]),
    db.collection('chapters').createIndexes([
      { key: { id: 1 }, unique: true, name: 'uniq_chapter_id' },
      { key: { subjectId: 1, order: 1 }, name: 'idx_subject_order' }
    ]),
    db.collection('questions').createIndexes([
      { key: { id: 1 }, unique: true, name: 'uniq_question_id' },
      { key: { subjectId: 1, chapterId: 1, difficulty: 1 }, name: 'idx_sub_chap_diff' },
      { key: { isAIGenerated: 1, createdAt: -1 }, name: 'idx_ai_created' }
    ]),
    db.collection('aiContent').createIndexes([
      { key: { id: 1 }, unique: true, name: 'uniq_ai_content_id' },
      { key: { chapterId: 1, type: 1 }, name: 'idx_chapter_type' },
      { key: { userId: 1, createdAt: -1 }, name: 'idx_user_created' }
    ]),
    db.collection('examAttempts').createIndexes([
      { key: { attemptId: 1 }, unique: true, name: 'uniq_attemptId' },
      {
        key: { userId: 1, clientAttemptId: 1 },
        unique: true,
        partialFilterExpression: { clientAttemptId: { $type: 'string' } },
        name: 'uniq_user_clientAttemptId'
      },
      { key: { userId: 1, examType: 1, submittedAt: -1 }, name: 'idx_user_type_sub' },
      { key: { userId: 1, chapterId: 1, submittedAt: -1 }, name: 'idx_user_chap_sub' }
    ]),
    db.collection('studentProgress').createIndexes([
      { key: { userId: 1, recordKey: 1 }, unique: true, name: 'uniq_user_recordKey' },
      { key: { userId: 1, recordType: 1 }, name: 'idx_user_recordType' },
      { key: { userId: 1, chapterId: 1 }, name: 'idx_user_chapterId' }
    ]),
    db.collection('vocabulary').createIndexes([
      { key: { wordId: 1 }, unique: true, name: 'uniq_wordId' },
      { key: { chapterId: 1, word: 1 }, name: 'idx_chapter_word' },
      { key: { isWordOfDay: 1 }, name: 'idx_wordOfDay' }
    ]),
    db.collection('studyPlans').createIndexes([
      { key: { planId: 1 }, unique: true, name: 'uniq_planId' },
      { key: { userId: 1, dateKey: 1 }, unique: true, name: 'uniq_user_dateKey' }
    ]),
    db.collection('achievements').createIndexes([
      { key: { achievementId: 1 }, unique: true, name: 'uniq_achievementId' },
      { key: { userId: 1, key: 1 }, unique: true, name: 'uniq_user_achKey' }
    ]),
    db.collection('aiUsageLogs').createIndexes([
      { key: { logId: 1 }, unique: true, name: 'uniq_logId' },
      { key: { userId: 1, createdAt: -1 }, name: 'idx_usage_user_time' },
      { key: { feature: 1, createdAt: -1 }, name: 'idx_usage_feature_time' }
    ])
  ]);
}

/**
 * Safely seed subjects, chapters, and curated questions if missing.
 * Preserves any existing records without overwriting custom edits or student data.
 */
async function seedSyllabusAndQuestionsIfNeeded(db) {
  if (seedVerifiedInProcess) {
    return { seededSubjects: 0, seededChapters: 0, seededQuestions: 0 };
  }
  const [subjectsCount, chaptersCount, questionsCount] = await Promise.all([
    db.collection('subjects').countDocuments(),
    db.collection('chapters').countDocuments(),
    db.collection('questions').countDocuments()
  ]);

  const dataDir = path.join(process.cwd(), 'data');
  let seededSubjects = 0;
  let seededChapters = 0;
  let seededQuestions = 0;

  if (subjectsCount < 10 || chaptersCount < 110) {
    const rawSubjects = JSON.parse(fs.readFileSync(path.join(dataDir, 'subjects.json'), 'utf8'));
    const now = new Date();
    for (const sub of rawSubjects.subjects || []) {
      const subDoc = {
        id: sub.id,
        sectionNumber: sub.sectionNumber,
        name: sub.name,
        shortName: sub.shortName || sub.name,
        examSubjectGroup: sub.examSubjectGroup || sub.id,
        bookHeading: sub.bookHeading || sub.name,
        pageRange: sub.pageRange || '',
        description: sub.description || '',
        updatedAt: now
      };
      const subRes = await db.collection('subjects').updateOne(
        { id: sub.id },
        { $setOnInsert: { ...subDoc, createdAt: now } },
        { upsert: true }
      );
      if (subRes.upsertedCount > 0) seededSubjects++;

      for (const ch of sub.chapters || []) {
        const chDoc = {
          id: ch.id,
          subjectId: sub.id,
          bookCode: ch.bookCode || '',
          title: ch.title,
          pages: ch.pages || '',
          order: ch.order || 0,
          syllabusStatus: ch.syllabusStatus || 'reference_book',
          examImportance: ch.examImportance || 'unverified',
          difficulty: ch.difficulty || 'Moderate',
          estimatedMinutes: ch.estimatedMinutes || 25,
          notes: ch.notes || '',
          introduction: ch.introduction || '',
          importantConcepts: Array.isArray(ch.importantConcepts) ? ch.importantConcepts : [],
          topics: Array.isArray(ch.topics) ? ch.topics : [],
          updatedAt: now
        };
        const chRes = await db.collection('chapters').updateOne(
          { id: ch.id },
          { $setOnInsert: { ...chDoc, createdAt: now } },
          { upsert: true }
        );
        if (chRes.upsertedCount > 0) seededChapters++;
      }
    }
  }

  if (questionsCount < 400) {
    const rawQuestions = JSON.parse(fs.readFileSync(path.join(dataDir, 'questions.json'), 'utf8'));
    const now = new Date();
    const ops = (rawQuestions.questions || []).map((q) => ({
      updateOne: {
        filter: { id: q.id },
        update: {
          $setOnInsert: {
            id: q.id,
            questionId: q.id,
            subjectId: q.subject,
            chapterId: q.chapter,
            subject: q.subject,
            chapter: q.chapter,
            topic: q.topic || 'General Topic',
            difficulty: q.difficulty || 'Moderate',
            type: q.type || 'conceptual',
            question: q.question,
            options: q.options,
            correctIndex: q.correctIndex,
            explanation: q.explanation || '',
            concept: q.concept || '',
            source: q.source || 'Master Bank',
            isAIGenerated: false,
            verified: true,
            createdAt: now
          }
        },
        upsert: true
      }
    }));
    if (ops.length > 0) {
      const bulkRes = await db.collection('questions').bulkWrite(ops, { ordered: false });
      seededQuestions = bulkRes.upsertedCount || 0;
    }
  }

  if (subjectsCount >= 10 && chaptersCount >= 110 && questionsCount >= 400) {
    seedVerifiedInProcess = true;
  }
  return { seededSubjects, seededChapters, seededQuestions };
}

/**
 * Stamp the live two-way sync cursor without overwriting the opposite role's timestamp.
 */
async function touchSyncPulse(db, userId, source, action = '') {
  if (!db || !userId) return 0;
  const nowMs = Date.now();
  const isParent = source === 'parent';
  const setFields = {
    userId,
    recordKey: 'syncPulse',
    recordType: 'sync_pulse',
    updatedAt: new Date(nowMs),
    ...(isParent
      ? { 'value.parentUpdatedAt': nowMs, 'value.lastParentAction': String(action || '').slice(0, 80) }
      : { 'value.studentUpdatedAt': nowMs, 'value.lastStudentAction': String(action || '').slice(0, 80) })
  };
  await db.collection('studentProgress').updateOne(
    { userId, recordKey: 'syncPulse' },
    { $set: setFields },
    { upsert: true }
  );
  return nowMs;
}

const PDF_DB_SLOTS = [
  { slot: 'pdf1', uriEnv: 'MONGODB_PDF_URI', fallbackUriEnv: 'ALIRAJA_MONGODB_URI', dbEnv: 'MONGODB_PDF_DB', defaultDb: 'ali_raja_pdfs' },
  { slot: 'pdf2', uriEnv: 'MONGODB_PDF_URI_2', dbEnv: 'MONGODB_PDF_DB_2', defaultDb: 'ali_raja_pdfs_2' },
  { slot: 'pdf3', uriEnv: 'MONGODB_PDF_URI_3', dbEnv: 'MONGODB_PDF_DB_3', defaultDb: 'ali_raja_pdfs_3' }
];

function getConfiguredPdfSlots() {
  const primaryUri = getOptionalEnv('MONGODB_URI');
  const slots = [];
  for (const cfg of PDF_DB_SLOTS) {
    const uri = getOptionalEnv(cfg.uriEnv) || (cfg.fallbackUriEnv ? getOptionalEnv(cfg.fallbackUriEnv) : null);
    if (uri && uri !== primaryUri) {
      slots.push({
        slot: cfg.slot,
        uri,
        dbName: getOptionalEnv(cfg.dbEnv, cfg.defaultDb)
      });
    }
  }
  return slots;
}

async function getPdfClientForSlot(slot, uri) {
  if (!globalThis._arPdfMongoClients) {
    globalThis._arPdfMongoClients = {};
  }
  if (globalThis._arPdfMongoClients[slot]) {
    return globalThis._arPdfMongoClients[slot];
  }
  const client = new MongoClient(uri, {
    maxPoolSize: 6,
    minPoolSize: 0,
    serverSelectionTimeoutMS: 8000,
    socketTimeoutMS: 20000
  });
  globalThis._arPdfMongoClients[slot] = client.connect().catch((err) => {
    delete globalThis._arPdfMongoClients[slot];
    throw err;
  });
  return globalThis._arPdfMongoClients[slot];
}

async function getPdfDbBySlot(primaryDb, slot) {
  if (!slot || slot === 'primary') return primaryDb;
  const cfg = getConfiguredPdfSlots().find((s) => s.slot === slot);
  if (!cfg) return primaryDb;
  const client = await getPdfClientForSlot(cfg.slot, cfg.uri);
  return client.db(cfg.dbName);
}

async function getAllPdfDbs(primaryDb) {
  const out = [];
  for (const cfg of getConfiguredPdfSlots()) {
    try {
      const db = await getPdfDbBySlot(primaryDb, cfg.slot);
      out.push({ slot: cfg.slot, db });
    } catch (_err) {}
  }
  out.push({ slot: 'primary', db: primaryDb });
  return out;
}

function isMongoQuotaError(err) {
  const msg = String((err && err.message) || err || '').toLowerCase();
  const code = Number(err && err.code);
  return code === 8000 ||
    msg.includes('space quota') ||
    msg.includes('over your space') ||
    msg.includes('quota') ||
    msg.includes('storage limit');
}

function extractPdfChunkBuffer(chunk) {
  if (!chunk) return Buffer.alloc(0);
  if (chunk.dataBinary) {
    if (Buffer.isBuffer(chunk.dataBinary)) return chunk.dataBinary;
    if (typeof chunk.dataBinary.value === 'function') {
      return Buffer.from(chunk.dataBinary.value(true));
    }
    if (chunk.dataBinary.buffer) {
      return Buffer.from(chunk.dataBinary.buffer);
    }
  }
  return Buffer.from(String(chunk.dataBase64 || ''), 'base64');
}

async function autoRelievePrimaryQuota(primaryDb) {
  const now = new Date();
  await Promise.all([
    primaryDb.collection('sessions').deleteMany({ $or: [{ revoked: true }, { expiresAt: { $lt: now } }] }).catch(() => {}),
    primaryDb.collection('aiUsageLogs').deleteMany({ createdAt: { $lt: new Date(now.getTime() - 7 * 86400000) } }).catch(() => {}),
    primaryDb.collection('aiContent').deleteMany({ type: 'tts_audio' }).catch(() => {})
  ]);

  const slots = getConfiguredPdfSlots();
  if (slots.length === 0) return { relieved: true, migrated: 0 };

  const targetSlot = slots[0].slot;
  const targetDb = await getPdfDbBySlot(primaryDb, targetSlot);
  const pending = await primaryDb.collection('chapters').find({
    'ncertPdf.uploadId': { $exists: true, $ne: null },
    $or: [
      { 'ncertPdf.storageDb': { $exists: false } },
      { 'ncertPdf.storageDb': null },
      { 'ncertPdf.storageDb': 'primary' }
    ]
  }).limit(3).toArray();

  let migrated = 0;
  for (const ch of pending) {
    const uploadId = ch.ncertPdf.uploadId;
    const chunks = await primaryDb.collection('chapterPdfChunks')
      .find({ chapterId: ch.id, uploadId })
      .sort({ chunkIndex: 1 })
      .toArray();
    if (chunks.length > 0) {
      for (const c of chunks) {
        const buf = extractPdfChunkBuffer(c);
        await targetDb.collection('chapterPdfChunks').updateOne(
          { chapterId: ch.id, uploadId, chunkIndex: c.chunkIndex },
          {
            $set: {
              chapterId: ch.id,
              uploadId,
              chunkIndex: c.chunkIndex,
              totalChunks: c.totalChunks || chunks.length,
              dataBinary: buf,
              updatedAt: now
            },
            $unset: { dataBase64: '' },
            $setOnInsert: { createdAt: c.createdAt || now }
          },
          { upsert: true }
        );
      }
      await primaryDb.collection('chapterPdfChunks').deleteMany({ chapterId: ch.id }).catch(() => {});
    }
    await primaryDb.collection('chapters').updateOne(
      { id: ch.id },
      { $set: { 'ncertPdf.storageDb': targetSlot, updatedAt: now } }
    ).catch(() => {});
    migrated += 1;
  }
  return { relieved: true, migrated };
}

module.exports = {
  COLLECTIONS,
  isD1Configured,
  getClient,
  getDb,
  ensureIndexes,
  seedSyllabusAndQuestionsIfNeeded,
  touchSyncPulse,
  getConfiguredPdfSlots,
  getPdfDbBySlot,
  getAllPdfDbs,
  isMongoQuotaError,
  extractPdfChunkBuffer,
  autoRelievePrimaryQuota
};
