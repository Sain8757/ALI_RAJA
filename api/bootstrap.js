'use strict';

const { getDb, seedSyllabusAndQuestionsIfNeeded } = require('../lib/db');
const { getOptionalEnv } = require('../lib/env');
const { hashPassword, generateOpaqueToken, safeEqualString } = require('../lib/security');
const { sendJson, sendError, readJsonBody } = require('../lib/http');
const { validatePasswordStrength } = require('../lib/validation');

/**
 * One-time bootstrap endpoint for initial student (ali.raja) and parent (parent) accounts.
 * Disabled permanently once users exist in MongoDB.
 */
module.exports = async function handler(req, res) {
  try {
    const db = await getDb();
    const existingCount = await db.collection('users').countDocuments();

    if (req.method === 'GET') {
      return sendJson(res, 200, {
        ok: true,
        bootstrapped: existingCount > 0,
        requiresBootstrapToken: Boolean(getOptionalEnv('BOOTSTRAP_TOKEN'))
      });
    }

    if (req.method !== 'POST') {
      return sendError(res, 405, 'Method not allowed', 'METHOD_NOT_ALLOWED');
    }

    if (existingCount > 0) {
      return sendError(res, 403, 'Initial accounts are already configured. Bootstrap is permanently locked.', 'ALREADY_BOOTSTRAPPED');
    }

    const body = await readJsonBody(req);
    const configuredToken = getOptionalEnv('BOOTSTRAP_TOKEN');
    if (configuredToken) {
      const supplied = String(body.bootstrapToken || (req.headers && req.headers['x-bootstrap-token']) || '');
      if (!safeEqualString(configuredToken, supplied)) {
        return sendError(res, 403, 'Invalid bootstrap token.', 'INVALID_BOOTSTRAP_TOKEN');
      }
    }

    const studentPass = String(body.studentPassword || '');
    const parentPass = String(body.parentPassword || '');
    const errStudent = validatePasswordStrength(studentPass);
    if (errStudent) return sendError(res, 400, `Student password: ${errStudent}`, 'WEAK_PASSWORD');
    const errParent = validatePasswordStrength(parentPass);
    if (errParent) return sendError(res, 400, `Parent password: ${errParent}`, 'WEAK_PASSWORD');

    if (studentPass === parentPass) {
      return sendError(res, 400, 'Student and parent passwords must be different.', 'SAME_PASSWORDS');
    }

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

    // Initialize default study plan and student settings safely
    await db.collection('studentProgress').updateOne(
      { userId: studentUser.userId, recordKey: 'settings' },
      {
        $setOnInsert: {
          userId: studentUser.userId,
          recordKey: 'settings',
          recordType: 'settings',
          value: {
            studentName: 'Ali Raja',
            examTitle: 'JMI Class 9 Entrance 2027',
            dailyQuestionGoal: 20,
            dailyMinutesGoal: 45,
            examTotalQuestions: 100,
            examDurationMinutes: 120,
            marksPerQuestion: 1,
            negativeMarking: false,
            negativeMarkValue: 0.25,
            excessiveTimeThresholdSec: 105
          },
          updatedAt: now
        }
      },
      { upsert: true }
    );

    const seedStats = await seedSyllabusAndQuestionsIfNeeded(db);

    return sendJson(res, 201, {
      ok: true,
      message: 'Initial accounts (ali.raja & parent) and Master Syllabus initialized.',
      seedStats
    });
  } catch (err) {
    console.error('[Bootstrap Error]', err);
    return sendError(res, 500, err.message || 'Bootstrap failed.', 'BOOTSTRAP_ERROR');
  }
};
