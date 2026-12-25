'use strict';

const { MongoClient } = require('mongodb');
const { getOptionalEnv } = require('../lib/env');
const { D1_TABLES, isD1Configured, d1Query, deserializeDoc, extractDocKey } = require('../lib/d1');

async function readCollectionFromD1(name) {
  const table = `col_${name}`;
  const { results } = await d1Query(`SELECT doc_json FROM ${table}`);
  return results.map((r) => deserializeDoc(r.doc_json)).filter(Boolean);
}

async function main() {
  const targetUri = (process.env.TARGET_MONGODB_URI || '').trim();
  if (!targetUri) {
    throw new Error('TARGET_MONGODB_URI is required.');
  }
  const sourceUri = getOptionalEnv('MONGODB_URI');
  const dbName = getOptionalEnv('MONGODB_DB', 'ali_raja_jmi_2027');

  const targetClient = new MongoClient(targetUri, { serverSelectionTimeoutMS: 15000 });
  await targetClient.connect();
  const targetDb = targetClient.db(dbName);

  let sourceClient = null;
  let sourceDb = null;
  if (sourceUri) {
    sourceClient = new MongoClient(sourceUri, { serverSelectionTimeoutMS: 15000 });
    await sourceClient.connect();
    sourceDb = sourceClient.db(dbName);
  }

  let useD1 = isD1Configured();
  if (useD1) {
    try {
      await d1Query('SELECT 1');
      console.log('Reading from Cloudflare D1...');
    } catch (err) {
      console.log(`Cloudflare D1 unavailable (${err.message}). Falling back to source MongoDB...`);
      useD1 = false;
    }
  }

  if (!useD1 && !sourceDb) {
    throw new Error('Neither Cloudflare D1 nor source MONGODB_URI is available to read from.');
  }

  try {
    let total = 0;
    for (const name of D1_TABLES) {
      const docs = useD1
        ? await readCollectionFromD1(name)
        : await sourceDb.collection(name).find({}, { projection: { _id: 0 } }).toArray();
      if (!docs || docs.length === 0) {
        console.log(` - ${name}: 0 docs (skipped)`);
        continue;
      }
      const ops = docs.map((doc) => {
        const key = extractDocKey(name, doc);
        let filter;
        if (name === 'studentProgress' && doc.userId && doc.recordKey) {
          filter = { userId: doc.userId, recordKey: doc.recordKey };
        } else if (name === 'users' && doc.userId) {
          filter = { userId: doc.userId };
        } else if (name === 'sessions' && doc.sessionId) {
          filter = { sessionId: doc.sessionId };
        } else if (name === 'examAttempts' && doc.attemptId) {
          filter = { attemptId: doc.attemptId };
        } else if (name === 'vocabulary' && doc.wordId) {
          filter = { wordId: doc.wordId };
        } else if (name === 'studyPlans' && doc.userId && doc.dateKey) {
          filter = { userId: doc.userId, dateKey: doc.dateKey };
        } else if (doc.id) {
          filter = { id: doc.id };
        } else {
          filter = { _d1Key: key };
        }
        return {
          replaceOne: {
            filter,
            replacement: doc,
            upsert: true
          }
        };
      });
      for (let i = 0; i < ops.length; i += 500) {
        await targetDb.collection(name).bulkWrite(ops.slice(i, i + 500), { ordered: false });
      }
      total += docs.length;
      console.log(` - ${name}: ${docs.length} doc(s) transferred`);
    }
    console.log(`\nTransfer complete! Total documents transferred: ${total}`);
  } finally {
    await targetClient.close();
    if (sourceClient) await sourceClient.close();
  }
}

main().catch((err) => {
  console.error('Transfer failed:', err.message);
  process.exit(1);
});
