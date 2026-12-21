#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');
const { MongoClient } = require('mongodb');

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

async function withRetry(fn, label) {
  let lastErr = null;
  for (let attempt = 1; attempt <= 4; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      console.warn(`  [Retry ${attempt}/4] ${label}: ${err.message}`);
      await new Promise((r) => setTimeout(r, 1500 * attempt));
    }
  }
  throw lastErr;
}

async function migrateClusterChunks(sourceDb, primaryDb, label) {
  const chCount = await sourceDb.collection('chapterPdfChunks').estimatedDocumentCount().catch(() => 0);
  console.log(`[${label}] Found ~${chCount} chapter PDF chunks.`);

  let movedChChunks = 0;
  const touchedChapters = new Set();
  while (true) {
    const c = await withRetry(
      () => sourceDb.collection('chapterPdfChunks').findOne({}),
      `${label} read chapter chunk`
    );
    if (!c) break;

    const key = r2ChapterChunkKey(c.chapterId, c.uploadId, c.chunkIndex);
    const buf = extractPdfChunkBuffer(c);
    await withRetry(
      () => putR2Object(key, buf, 'application/octet-stream'),
      `R2 PUT ${key}`
    );
    await withRetry(
      () => sourceDb.collection('chapterPdfChunks').deleteOne({ _id: c._id }),
      `${label} delete chapter chunk`
    );
    if (c.chapterId) touchedChapters.add(c.chapterId);
    movedChChunks++;
    console.log(`  [${label}] Chapter chunk ${movedChChunks}${chCount ? ` / ~${chCount}` : ''} -> R2 ✓ (${c.chapterId} #${c.chunkIndex})`);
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
  while (true) {
    const c = await withRetry(
      () => sourceDb.collection('pyqPdfChunks').findOne({}),
      `${label} read PYQ chunk`
    );
    if (!c) break;

    const key = r2PyqChunkKey(c.year, c.uploadId, c.chunkIndex);
    const buf = extractPdfChunkBuffer(c);
    await withRetry(
      () => putR2Object(key, buf, 'application/octet-stream'),
      `R2 PUT ${key}`
    );
    await withRetry(
      () => sourceDb.collection('pyqPdfChunks').deleteOne({ _id: c._id }),
      `${label} delete PYQ chunk`
    );
    if (c.year) touchedYears.add(c.year);
    movedPyqChunks++;
    console.log(`  [${label}] PYQ chunk ${movedPyqChunks}${pyqCount ? ` / ~${pyqCount}` : ''} -> R2 ✓ (${c.year} #${c.chunkIndex})`);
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
  const primaryClient = new MongoClient(mongoUri, { serverSelectionTimeoutMS: 20000, socketTimeoutMS: 300000 });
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
      pdfClient = new MongoClient(pdfUri, { serverSelectionTimeoutMS: 20000, socketTimeoutMS: 300000 });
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
