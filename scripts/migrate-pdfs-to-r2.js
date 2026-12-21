#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');
const { MongoClient } = require('mongodb');

// Load .env / .env.local if present (without requiring dotenv)
for (const envFile of ['.env.local', '.env']) {
  const full = path.join(process.cwd(), envFile);
  if (!fs.existsSync(full)) continue;
  const lines = fs.readFileSync(full, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq <= 0) continue;
    const k = trimmed.slice(0, eq).trim();
    let v = trimmed.slice(eq + 1).trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
      v = v.slice(1, -1);
    }
    if (!process.env[k]) process.env[k] = v;
  }
}

const { extractPdfChunkBuffer } = require('../lib/db');
const { isR2Configured, putR2Object, r2ChapterChunkKey, r2PyqChunkKey } = require('../lib/r2');

async function migrateClusterChunks(sourceDb, primaryDb, label) {
  const chCount = await sourceDb.collection('chapterPdfChunks').estimatedDocumentCount().catch(() => 0);
  console.log(`[${label}] Found ~${chCount} chapter PDF chunks.`);

  let movedChChunks = 0;
  const touchedChapters = new Set();
  const cursor = sourceDb.collection('chapterPdfChunks').find({}).batchSize(3);
  for await (const c of cursor) {
    const key = r2ChapterChunkKey(c.chapterId, c.uploadId, c.chunkIndex);
    const buf = extractPdfChunkBuffer(c);
    await putR2Object(key, buf, 'application/octet-stream');
    await sourceDb.collection('chapterPdfChunks').deleteOne({ _id: c._id });
    if (c.chapterId) touchedChapters.add(c.chapterId);
    movedChChunks++;
    if (movedChChunks % 5 === 0 || movedChChunks === chCount) {
      console.log(`  [${label}] Chapter chunks shifted to R2: ${movedChChunks}${chCount ? ` / ~${chCount}` : ''}`);
    }
  }

  for (const chId of touchedChapters) {
    await primaryDb.collection('chapters').updateOne(
      { id: chId },
      { $set: { 'ncertPdf.storageDb': 'r2', updatedAt: new Date() } }
    ).catch(() => {});
  }

  const remCh = await sourceDb.collection('chapterPdfChunks').estimatedDocumentCount().catch(() => 0);
  if (remCh === 0) {
    await sourceDb.collection('chapterPdfChunks').drop().catch(() => {});
    console.log(`[${label}] Dropped chapterPdfChunks collection ✓`);
  }

  const pyqCount = await sourceDb.collection('pyqPdfChunks').estimatedDocumentCount().catch(() => 0);
  console.log(`[${label}] Found ~${pyqCount} PYQ PDF chunks.`);
  let movedPyqChunks = 0;
  const touchedYears = new Set();
  const pyqCursor = sourceDb.collection('pyqPdfChunks').find({}).batchSize(3);
  for await (const c of pyqCursor) {
    const key = r2PyqChunkKey(c.year, c.uploadId, c.chunkIndex);
    const buf = extractPdfChunkBuffer(c);
    await putR2Object(key, buf, 'application/octet-stream');
    await sourceDb.collection('pyqPdfChunks').deleteOne({ _id: c._id });
    if (c.year) touchedYears.add(c.year);
    movedPyqChunks++;
    if (movedPyqChunks % 5 === 0 || movedPyqChunks === pyqCount) {
      console.log(`  [${label}] PYQ chunks shifted to R2: ${movedPyqChunks}${pyqCount ? ` / ~${pyqCount}` : ''}`);
    }
  }

  for (const yr of touchedYears) {
    await primaryDb.collection('studentProgress').updateMany(
      { recordType: 'pyq_paper', recordKey: `pyq_paper:${yr}` },
      { $set: { 'value.storageDb': 'r2', updatedAt: new Date() } }
    ).catch(() => {});
  }

  const remPyq = await sourceDb.collection('pyqPdfChunks').estimatedDocumentCount().catch(() => 0);
  if (remPyq === 0) {
    await sourceDb.collection('pyqPdfChunks').drop().catch(() => {});
    console.log(`[${label}] Dropped pyqPdfChunks collection ✓`);
  }

  return { movedChChunks, movedPyqChunks };
}

async function main() {
  const mongoUri = process.env.MONGODB_URI;
  const dbName = process.env.MONGODB_DB || 'ali_raja_jmi_2027';
  const pdfUri = process.env.MONGODB_PDF_URI || process.env.ALIRAJA_MONGODB_URI;
  const pdfDbName = process.env.MONGODB_PDF_DB || 'ali_raja_pdfs';

  if (!mongoUri) {
    console.error('ERROR: MONGODB_URI env var missing hai.');
    process.exit(1);
  }
  if (!isR2Configured()) {
    console.error('ERROR: R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET_NAME env vars set karein.');
    process.exit(1);
  }

  console.log('Connecting to Primary MongoDB...');
  const primaryClient = new MongoClient(mongoUri, { serverSelectionTimeoutMS: 15000, socketTimeoutMS: 60000 });
  await primaryClient.connect();
  const primaryDb = primaryClient.db(dbName);
  console.log(`Connected to Primary DB: ${dbName}`);

  let pdfClient = null;
  let totalCh = 0;
  let totalPyq = 0;

  try {
    const r1 = await migrateClusterChunks(primaryDb, primaryDb, 'Primary MongoDB');
    totalCh += r1.movedChChunks;
    totalPyq += r1.movedPyqChunks;

    if (pdfUri && pdfUri !== mongoUri) {
      console.log('\nConnecting to Secondary PDF MongoDB...');
      pdfClient = new MongoClient(pdfUri, { serverSelectionTimeoutMS: 15000, socketTimeoutMS: 60000 });
      await pdfClient.connect();
      const pdfDb = pdfClient.db(pdfDbName);
      console.log(`Connected to Secondary PDF DB: ${pdfDbName}`);
      const r2 = await migrateClusterChunks(pdfDb, primaryDb, 'Secondary PDF MongoDB');
      totalCh += r2.movedChChunks;
      totalPyq += r2.movedPyqChunks;
    }

    console.log(`\nDONE! Total shifted to Cloudflare R2: ${totalCh} chapter chunks + ${totalPyq} PYQ chunks!`);
  } finally {
    await primaryClient.close();
    if (pdfClient) await pdfClient.close();
  }
}

main().catch((err) => {
  console.error('Migration failed:', err);
  process.exit(1);
});
