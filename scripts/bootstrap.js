#!/usr/bin/env node
'use strict';

const readline = require('readline');
const { getDb, seedSyllabusAndQuestionsIfNeeded } = require('../lib/db');
const { getOptionalEnv } = require('../lib/env');
const { hashPassword, generateOpaqueToken } = require('../lib/security');
const { validatePasswordStrength } = require('../lib/validation');

function ask(question) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise((resolve) => {
    rl.question(question, (ans) => {
      rl.close();
      resolve(ans.trim());
    });
  });
}

async function main() {
  const db = await getDb();
  const existing = await db.collection('users').countDocuments();
  if (existing > 0) {
    console.log('Accounts already exist in MongoDB. Running safe syllabus & question migration only...');
    const stats = await seedSyllabusAndQuestionsIfNeeded(db);
    console.log('Migration complete:', stats);
    process.exit(0);
  }

  let studentPass = getOptionalEnv('STUDENT_INITIAL_PASSWORD');
  let parentPass = getOptionalEnv('PARENT_INITIAL_PASSWORD');

  if (!studentPass) {
    studentPass = await ask('Enter initial password for student (ali.raja, min 8 chars): ');
  }
  if (!parentPass) {
    parentPass = await ask('Enter initial password for parent (parent, min 8 chars): ');
  }

  const errS = validatePasswordStrength(studentPass);
  if (errS) throw new Error(`Student password invalid: ${errS}`);
  const errP = validatePasswordStrength(parentPass);
  if (errP) throw new Error(`Parent password invalid: ${errP}`);
  if (studentPass === parentPass) throw new Error('Student and parent passwords must differ.');

  const [studentHash, parentHash] = await Promise.all([
    hashPassword(studentPass),
    hashPassword(parentPass)
  ]);

  const now = new Date();
  const studentUser = {
    userId: `usr_student_${generateOpaqueToken(8)}`,
    username: 'ali.raja',
    role: 'student',
    displayName: 'Ali Raja',
    passwordHash: studentHash,
    failedLoginAttempts: 0,
    lockUntil: null,
    createdAt: now,
    updatedAt: now
  };
  const parentUser = {
    userId: `usr_parent_${generateOpaqueToken(8)}`,
    username: 'parent',
    role: 'parent',
    displayName: 'Parent Guardian',
    passwordHash: parentHash,
    failedLoginAttempts: 0,
    lockUntil: null,
    createdAt: now,
    updatedAt: now
  };

  await db.collection('users').insertMany([studentUser, parentUser]);
  const seedStats = await seedSyllabusAndQuestionsIfNeeded(db);
  console.log('Bootstrap succeeded for ali.raja & parent:', seedStats);
  process.exit(0);
}

main().catch((err) => {
  console.error('Bootstrap failed:', err.message);
  process.exit(1);
});
