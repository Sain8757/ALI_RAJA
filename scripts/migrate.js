#!/usr/bin/env node
'use strict';

const { getDb, ensureIndexes, seedSyllabusAndQuestionsIfNeeded } = require('../lib/db');

async function main() {
  const db = await getDb();
  await ensureIndexes(db);
  const stats = await seedSyllabusAndQuestionsIfNeeded(db);
  console.log('MongoDB indexes verified and safe syllabus/question migration complete:', stats);
  process.exit(0);
}

main().catch((err) => {
  console.error('Migration failed:', err.message);
  process.exit(1);
});
