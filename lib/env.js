'use strict';

const fs = require('fs');
const path = require('path');

let envLoaded = false;

/**
 * Load local .env file when running CLI scripts outside Vercel runtime.
 */
function loadLocalEnv() {
  if (envLoaded) return;
  envLoaded = true;
  const candidates = ['.env.local', '.env'];
  for (const filename of candidates) {
    const filePath = path.join(process.cwd(), filename);
    if (!fs.existsSync(filePath)) continue;
    const raw = fs.readFileSync(filePath, 'utf8');
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eqIdx = trimmed.indexOf('=');
      if (eqIdx <= 0) continue;
      const key = trimmed.slice(0, eqIdx).trim();
      let val = trimmed.slice(eqIdx + 1).trim();
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1);
      }
      if (!process.env[key]) {
        process.env[key] = val;
      }
    }
  }
}

function getRequiredEnv(name) {
  loadLocalEnv();
  const value = (process.env[name] || '').trim();
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

function getOptionalEnv(name, fallback = '') {
  loadLocalEnv();
  const value = (process.env[name] || '').trim();
  return value || fallback;
}

function isProduction() {
  return process.env.NODE_ENV === 'production' || process.env.VERCEL_ENV === 'production';
}

module.exports = {
  loadLocalEnv,
  getRequiredEnv,
  getOptionalEnv,
  isProduction
};
