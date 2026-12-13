'use strict';

const { getDb } = require('../lib/db');
const { getOptionalEnv } = require('../lib/env');
const { sendJson } = require('../lib/http');

module.exports = async function handler(_req, res) {
  const hasMongo = Boolean(getOptionalEnv('MONGODB_URI'));
  const hasGemini = Boolean(getOptionalEnv('GEMINI_API_KEY'));
  const hasSessionSecret = Boolean(getOptionalEnv('SESSION_SECRET'));
  const geminiModel = getOptionalEnv('GEMINI_MODEL', '');

  let dbConnected = false;
  let bootstrapped = false;
  let dbError = null;

  if (hasMongo) {
    try {
      const db = await getDb();
      const userCount = await db.collection('users').countDocuments();
      dbConnected = true;
      bootstrapped = userCount >= 2;
    } catch (err) {
      dbError = err.message;
    }
  }

  return sendJson(res, 200, {
    ok: true,
    service: 'ALI RAJA | JMI Class 9 Entrance 2027',
    configured: {
      mongodb: hasMongo,
      gemini: hasGemini,
      geminiModel: geminiModel || null,
      sessionSecret: hasSessionSecret
    },
    dbConnected,
    bootstrapped,
    dbError
  });
};
