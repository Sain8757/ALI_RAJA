'use strict';

const { MongoClient } = require('mongodb');
const { getRequiredEnv, getOptionalEnv } = require('../lib/env');
const {
  D1_TABLES,
  isD1Configured,
  ensureD1Schema,
  d1Query,
  extractDocKey,
  serializeDoc
} = require('../lib/d1');

async function migrate() {
  if (!isD1Configured()) {
    throw new Error('Set CLOUDFLARE_ACCOUNT_ID, CLOUDFLARE_D1_DATABASE_ID, and CLOUDFLARE_API_TOKEN first.');
  }
  const mongoUri = getRequiredEnv('MONGODB_URI');
  const dbName = getOptionalEnv('MONGODB_DB', 'ali_raja_jmi_2027');

  console.log('1. Ensuring Cloudflare D1 schema (14 tables)...');
  await ensureD1Schema();

  console.log('2. Connecting to MongoDB source...');
  const client = new MongoClient(mongoUri, { serverSelectionTimeoutMS: 15000 });
  await client.connect();
  const mongoDb = client.db(dbName);

  try {
    let totalMigrated = 0;
    for (const name of D1_TABLES) {
      const docs = await mongoDb.collection(name).find({}, { projection: { _id: 0 } }).toArray();
      if (docs.length === 0) {
        console.log(`   - ${name}: 0 docs (skipped)`);
        continue;
      }
      const table = `col_${name}`;
      const now = Date.now();
      const batchSize = (name === 'aiContent' || name === 'chapterPdfChunks' || name === 'pyqPdfChunks') ? 3 : 30;
      const batches = [];
      for (let i = 0; i < docs.length; i += batchSize) {
        batches.push(docs.slice(i, i + batchSize));
      }
      let done = 0;
      const concurrency = 8;
      for (let b = 0; b < batches.length; b += concurrency) {
        const slice = batches.slice(b, b + concurrency);
        await Promise.all(slice.map(async (chunk) => {
          const placeholders = chunk.map(() => '(?, ?, ?)').join(', ');
          const params = [];
          for (const doc of chunk) {
            params.push(extractDocKey(name, doc), serializeDoc(doc), now);
          }
          try {
            await d1Query(
              `INSERT INTO ${table} (doc_key, doc_json, updated_at) VALUES ${placeholders} ON CONFLICT(doc_key) DO UPDATE SET doc_json = excluded.doc_json, updated_at = excluded.updated_at`,
              params
            );
          } catch (_batchErr) {
            for (const doc of chunk) {
              await d1Query(
                `INSERT INTO ${table} (doc_key, doc_json, updated_at) VALUES (?, ?, ?) ON CONFLICT(doc_key) DO UPDATE SET doc_json = excluded.doc_json, updated_at = excluded.updated_at`,
                [extractDocKey(name, doc), serializeDoc(doc), now]
              );
            }
          }
          done += chunk.length;
        }));
        if (docs.length > 200) {
          process.stdout.write(`\r   - ${name}: ${done}/${docs.length}`);
        }
      }
      if (docs.length > 200) process.stdout.write('\n');
      totalMigrated += docs.length;
      console.log(`   - ${name}: ${docs.length} doc(s) migrated to D1`);
    }
    console.log(`\nMigration complete! Total documents migrated to Cloudflare D1: ${totalMigrated}`);
  } finally {
    await client.close();
  }
}

migrate().catch((err) => {
  console.error('Migration failed:', err.message);
  process.exit(1);
});
