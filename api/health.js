'use strict';

const { getDb, isD1Configured } = require('../lib/db');
const { isR2Configured } = require('../lib/r2');
const { getOptionalEnv } = require('../lib/env');
const { sendJson } = require('../lib/http');

module.exports = async function handler(_req, res) {
  const hasD1 = isD1Configured();
  const hasR2 = isR2Configured();
  const hasMongo = Boolean(getOptionalEnv('MONGODB_URI'));
  const hasGemini = Boolean(getOptionalEnv('GEMINI_API_KEY'));
  const hasSessionSecret = Boolean(getOptionalEnv('SESSION_SECRET'));
  const geminiModel = getOptionalEnv('GEMINI_MODEL', '');

  let dbConnected = false;
  let bootstrapped = false;
  let dbError = null;

  if (hasD1 || hasMongo) {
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
    databaseEngine: hasD1 ? 'cloudflare-d1' : (hasMongo ? 'mongodb' : 'none'),
    configured: {
      cloudflareD1: hasD1,
      cloudflareR2: hasR2,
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
