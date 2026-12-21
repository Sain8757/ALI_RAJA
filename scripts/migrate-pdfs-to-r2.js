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

async function main() {
  const mongoUri = process.env.MONGODB_URI;
  const dbName = process.env.MONGODB_DB || 'ali_raja_jmi_2027';
  if (!mongoUri) {
    console.error('ERROR: MONGODB_URI env var missing hai.');
    process.exit(1);
  }
  if (!isR2Configured()) {
    console.error('ERROR: R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET_NAME env vars set karein.');
    process.exit(1);
  }

  console.log('Connecting to MongoDB...');
  const client = new MongoClient(mongoUri, { serverSelectionTimeoutMS: 15000, socketTimeoutMS: 60000 });
  await client.connect();
  const db = client.db(dbName);
  console.log(`Connected to DB: ${dbName}`);

  try {
    const chCount = await db.collection('chapterPdfChunks').estimatedDocumentCount().catch(() => 0);
    console.log(`Found ~${chCount} chapter PDF chunks in MongoDB.`);

    let movedChChunks = 0;
    const touchedChapters = new Set();
    const cursor = db.collection('chapterPdfChunks').find({}).batchSize(3);
    for await (const c of cursor) {
      const key = r2ChapterChunkKey(c.chapterId, c.uploadId, c.chunkIndex);
      const buf = extractPdfChunkBuffer(c);
      await putR2Object(key, buf, 'application/octet-stream');
      await db.collection('chapterPdfChunks').deleteOne({ _id: c._id });
      if (c.chapterId) touchedChapters.add(c.chapterId);
      movedChChunks++;
      if (movedChChunks % 5 === 0 || movedChChunks === chCount) {
        console.log(`  Chapter chunks shifted to R2: ${movedChChunks}${chCount ? ` / ~${chCount}` : ''}`);
      }
    }

    for (const chId of touchedChapters) {
      await db.collection('chapters').updateOne(
        { id: chId },
        { $set: { 'ncertPdf.storageDb': 'r2', updatedAt: new Date() } }
      ).catch(() => {});
    }

    const remCh = await db.collection('chapterPdfChunks').estimatedDocumentCount().catch(() => 0);
    if (remCh === 0) {
      await db.collection('chapterPdfChunks').drop().catch(() => {});
      console.log('Dropped chapterPdfChunks collection from MongoDB ✓');
    }

    const pyqCount = await db.collection('pyqPdfChunks').estimatedDocumentCount().catch(() => 0);
    console.log(`Found ~${pyqCount} PYQ PDF chunks in MongoDB.`);
    let movedPyqChunks = 0;
    const touchedYears = new Set();
    const pyqCursor = db.collection('pyqPdfChunks').find({}).batchSize(3);
    for await (const c of pyqCursor) {
      const key = r2PyqChunkKey(c.year, c.uploadId, c.chunkIndex);
      const buf = extractPdfChunkBuffer(c);
      await putR2Object(key, buf, 'application/octet-stream');
      await db.collection('pyqPdfChunks').deleteOne({ _id: c._id });
      if (c.year) touchedYears.add(c.year);
      movedPyqChunks++;
      if (movedPyqChunks % 5 === 0 || movedPyqChunks === pyqCount) {
        console.log(`  PYQ chunks shifted to R2: ${movedPyqChunks}${pyqCount ? ` / ~${pyqCount}` : ''}`);
      }
    }

    for (const yr of touchedYears) {
      await db.collection('studentProgress').updateMany(
        { recordType: 'pyq_paper', recordKey: `pyq_paper:${yr}` },
        { $set: { 'value.storageDb': 'r2', updatedAt: new Date() } }
      ).catch(() => {});
    }

    const remPyq = await db.collection('pyqPdfChunks').estimatedDocumentCount().catch(() => 0);
    if (remPyq === 0) {
      await db.collection('pyqPdfChunks').drop().catch(() => {});
      console.log('Dropped pyqPdfChunks collection from MongoDB ✓');
    }

    console.log(`\nDONE! Shifted ${movedChChunks} chapter chunks + ${movedPyqChunks} PYQ chunks to Cloudflare R2!`);
  } finally {
    await client.close();
  }
}

main().catch((err) => {
  console.error('Migration failed:', err);
  process.exit(1);
});
