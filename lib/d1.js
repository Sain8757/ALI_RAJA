'use strict';

const crypto = require('crypto');
const https = require('https');
const { getOptionalEnv } = require('./env');

const D1_TABLES = [
  'users',
  'sessions',
  'subjects',
  'chapters',
  'questions',
  'aiContent',
  'examAttempts',
  'studentProgress',
  'vocabulary',
  'studyPlans',
  'achievements',
  'aiUsageLogs',
  'chapterPdfChunks',
  'pyqPdfChunks'
];

let d1SchemaEnsured = false;

function getD1Config() {
  const accountId = getOptionalEnv('CLOUDFLARE_ACCOUNT_ID').trim();
  const databaseId = getOptionalEnv('CLOUDFLARE_D1_DATABASE_ID').trim();
  const apiToken = getOptionalEnv('CLOUDFLARE_API_TOKEN').trim();
  if (!accountId || !databaseId || !apiToken) return null;
  return { accountId, databaseId, apiToken };
}

function isD1Configured() {
  if (getOptionalEnv('DISABLE_D1') === '1') return false;
  return Boolean(getD1Config());
}

const d1HttpsAgent = new https.Agent({ keepAlive: true, maxSockets: 16 });

function d1Query(sql, params = [], _retriedSchema = false) {
  const cfg = getD1Config();
  if (!cfg) {
    return Promise.reject(new Error('Cloudflare D1 is not configured (CLOUDFLARE_ACCOUNT_ID, CLOUDFLARE_D1_DATABASE_ID, CLOUDFLARE_API_TOKEN).'));
  }
  const body = JSON.stringify({ sql, params });
  const options = {
    hostname: 'api.cloudflare.com',
    port: 443,
    path: `/client/v4/accounts/${encodeURIComponent(cfg.accountId)}/d1/database/${encodeURIComponent(cfg.databaseId)}/query`,
    method: 'POST',
    agent: d1HttpsAgent,
    headers: {
      Authorization: `Bearer ${cfg.apiToken}`,
      'Content-Type': 'application/json',
      'Content-Length': Buffer.byteLength(body)
    }
  };

  return new Promise((resolve, reject) => {
    const req = https.request(options, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', async () => {
        const raw = Buffer.concat(chunks).toString('utf8');
        let parsed = null;
        try {
          parsed = JSON.parse(raw);
        } catch (_e) {
          return reject(new Error(`Cloudflare D1 invalid JSON (${res.statusCode}): ${raw.slice(0, 200)}`));
        }
        if (res.statusCode >= 400 || !parsed || parsed.success === false) {
          const msg = (parsed && parsed.errors && parsed.errors[0] && parsed.errors[0].message)
            || `Cloudflare D1 error (${res.statusCode})`;
          if (!_retriedSchema && /no such table/i.test(msg)) {
            try {
              await ensureD1Schema();
              return resolve(await d1Query(sql, params, true));
            } catch (schemaErr) {
              return reject(schemaErr);
            }
          }
          return reject(new Error(msg));
        }
        const first = Array.isArray(parsed.result) ? parsed.result[0] : parsed.result;
        resolve({
          results: (first && Array.isArray(first.results)) ? first.results : [],
          meta: (first && first.meta) || {}
        });
      });
    });
    req.on('error', reject);
    req.setTimeout(25000, () => {
      req.destroy(new Error('Cloudflare D1 request timed out.'));
    });
    req.write(body);
    req.end();
  });
}

function serializeDoc(doc) {
  return JSON.stringify(doc, function (k, v) {
    const raw = this && k ? this[k] : v;
    if (raw instanceof Date) return { __arDate: raw.toISOString() };
    if (Buffer.isBuffer(raw)) return { __arBuf: raw.toString('base64') };
    if (raw && raw.type === 'Buffer' && Array.isArray(raw.data)) return { __arBuf: Buffer.from(raw.data).toString('base64') };
    return v;
  });
}

function deserializeDoc(jsonStr) {
  if (!jsonStr) return null;
  return JSON.parse(jsonStr, (_k, v) => {
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      if (typeof v.__arDate === 'string' && Object.keys(v).length === 1) {
        return new Date(v.__arDate);
      }
      if (typeof v.__arBuf === 'string' && Object.keys(v).length === 1) {
        return Buffer.from(v.__arBuf, 'base64');
      }
    }
    return v;
  });
}

function sanitizeTableName(name) {
  if (!/^[a-zA-Z0-9_]+$/.test(String(name || ''))) {
    throw new Error(`Invalid collection name: ${name}`);
  }
  return `col_${name}`;
}

function extractDocKey(collectionName, doc) {
  if (!doc || typeof doc !== 'object') return crypto.randomUUID();
  switch (collectionName) {
    case 'users': return String(doc.userId || doc.username || crypto.randomUUID());
    case 'sessions': return String(doc.sessionId || doc.tokenHash || crypto.randomUUID());
    case 'subjects': return String(doc.id || crypto.randomUUID());
    case 'chapters': return String(doc.id || crypto.randomUUID());
    case 'questions': return String(doc.id || crypto.randomUUID());
    case 'aiContent': return String(doc.id || (doc.chapterId && doc.type ? `${doc.chapterId}::${doc.type}` : crypto.randomUUID()));
    case 'examAttempts': return String(doc.attemptId || doc.id || crypto.randomUUID());
    case 'studentProgress': return String(doc.userId && doc.recordKey ? `${doc.userId}::${doc.recordKey}` : (doc.recordKey || crypto.randomUUID()));
    case 'vocabulary': return String(doc.wordId || crypto.randomUUID());
    case 'studyPlans': return String(doc.planId || (doc.userId && doc.dateKey ? `${doc.userId}::${doc.dateKey}` : crypto.randomUUID()));
    case 'achievements': return String(doc.achievementId || (doc.userId && doc.key ? `${doc.userId}::${doc.key}` : crypto.randomUUID()));
    case 'aiUsageLogs': return String(doc.logId || doc.id || crypto.randomUUID());
    case 'chapterPdfChunks': return String(doc.chapterId !== undefined && doc.chunkIndex !== undefined ? `${doc.chapterId}::${doc.chunkIndex}` : crypto.randomUUID());
    case 'pyqPdfChunks': return String(doc.year !== undefined && doc.chunkIndex !== undefined ? `${doc.year}::${doc.chunkIndex}` : crypto.randomUUID());
    default: return String(doc.id || doc._id || crypto.randomUUID());
  }
}

function getByPath(obj, dotPath) {
  if (!obj || typeof obj !== 'object') return undefined;
  const parts = String(dotPath).split('.');
  let cur = obj;
  for (const p of parts) {
    if (cur === null || cur === undefined) return undefined;
    cur = cur[p];
  }
  return cur;
}

function setByPath(obj, dotPath, value) {
  const parts = String(dotPath).split('.');
  let cur = obj;
  for (let i = 0; i < parts.length - 1; i++) {
    const p = parts[i];
    if (!cur[p] || typeof cur[p] !== 'object' || Array.isArray(cur[p])) {
      cur[p] = {};
    }
    cur = cur[p];
  }
  cur[parts[parts.length - 1]] = value;
}

function unsetByPath(obj, dotPath) {
  const parts = String(dotPath).split('.');
  let cur = obj;
  for (let i = 0; i < parts.length - 1; i++) {
    if (!cur || typeof cur !== 'object') return;
    cur = cur[parts[i]];
  }
  if (cur && typeof cur === 'object') {
    delete cur[parts[parts.length - 1]];
  }
}

function normVal(v) {
  if (v instanceof Date) return v.getTime();
  return v;
}

function eqVal(a, b) {
  if (a instanceof Date && b instanceof Date) return a.getTime() === b.getTime();
  if (a instanceof Date && typeof b === 'string') return a.toISOString() === b;
  if (b instanceof Date && typeof a === 'string') return b.toISOString() === a;
  return a === b;
}

function matchesCondition(val, cond) {
  if (cond && typeof cond === 'object' && !Array.isArray(cond) && !(cond instanceof Date) && !(cond instanceof RegExp)) {
    const ops = Object.keys(cond);
    const hasDollar = ops.some((k) => k.startsWith('$'));
    if (!hasDollar) {
      return eqVal(val, cond);
    }
    for (const op of ops) {
      const target = cond[op];
      if (op === '$eq') {
        if (!eqVal(val, target)) return false;
      } else if (op === '$ne') {
        if (Array.isArray(val) ? val.some((x) => eqVal(x, target)) : eqVal(val, target)) return false;
      } else if (op === '$in') {
        const arr = Array.isArray(target) ? target : [];
        if (Array.isArray(val)) {
          if (!val.some((x) => arr.some((t) => eqVal(x, t)))) return false;
        } else if (!arr.some((t) => eqVal(val, t))) {
          return false;
        }
      } else if (op === '$nin') {
        const arr = Array.isArray(target) ? target : [];
        if (Array.isArray(val)) {
          if (val.some((x) => arr.some((t) => eqVal(x, t)))) return false;
        } else if (arr.some((t) => eqVal(val, t))) {
          return false;
        }
      } else if (op === '$gt') {
        if (val === undefined || val === null || normVal(val) <= normVal(target)) return false;
      } else if (op === '$gte') {
        if (val === undefined || val === null || normVal(val) < normVal(target)) return false;
      } else if (op === '$lt') {
        if (val === undefined || val === null || normVal(val) >= normVal(target)) return false;
      } else if (op === '$lte') {
        if (val === undefined || val === null || normVal(val) > normVal(target)) return false;
      } else if (op === '$exists') {
        const exists = val !== undefined;
        if (Boolean(target) !== exists) return false;
      } else if (op === '$type') {
        if (target === 'string' && typeof val !== 'string') return false;
        if (target === 'number' && typeof val !== 'number') return false;
        if (target === 'boolean' && typeof val !== 'boolean') return false;
      } else if (op === '$regex') {
        const rx = target instanceof RegExp ? target : new RegExp(target, cond.$options || '');
        if (!rx.test(String(val || ''))) return false;
      }
    }
    return true;
  }
  if (cond instanceof RegExp) {
    return cond.test(String(val || ''));
  }
  if (Array.isArray(val)) {
    return val.some((x) => eqVal(x, cond));
  }
  return eqVal(val, cond);
}

function matchesFilter(doc, filter) {
  if (!filter || typeof filter !== 'object') return true;
  for (const [k, v] of Object.entries(filter)) {
    if (k === '$and') {
      if (!Array.isArray(v) || !v.every((sub) => matchesFilter(doc, sub))) return false;
    } else if (k === '$or') {
      if (!Array.isArray(v) || !v.some((sub) => matchesFilter(doc, sub))) return false;
    } else if (k === '$nor') {
      if (!Array.isArray(v) || v.some((sub) => matchesFilter(doc, sub))) return false;
    } else {
      const val = getByPath(doc, k);
      if (!matchesCondition(val, v)) return false;
    }
  }
  return true;
}

function buildSqlWhere(filter) {
  if (!filter || typeof filter !== 'object') return { sql: '', params: [] };
  const clauses = [];
  const params = [];
  for (const [k, v] of Object.entries(filter)) {
    if (k.startsWith('$') || !/^[a-zA-Z0-9_.]+$/.test(k)) continue;
    if (v === null || typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') {
      if (v === null) {
        clauses.push(`json_extract(doc_json, '$.${k}') IS NULL`);
      } else if (typeof v === 'boolean') {
        clauses.push(`json_extract(doc_json, '$.${k}') = ?`);
        params.push(v ? 1 : 0);
      } else {
        clauses.push(`json_extract(doc_json, '$.${k}') = ?`);
        params.push(v);
      }
    } else if (v && typeof v === 'object' && Array.isArray(v.$in) && v.$in.length > 0 && v.$in.length <= 20) {
      const primitives = v.$in.filter((x) => typeof x === 'string' || typeof x === 'number');
      if (primitives.length === v.$in.length) {
        clauses.push(`json_extract(doc_json, '$.${k}') IN (${primitives.map(() => '?').join(', ')})`);
        params.push(...primitives);
      }
    } else if (v && typeof v === 'object' && v.$ne === true) {
      clauses.push(`(json_extract(doc_json, '$.${k}') IS NULL OR json_extract(doc_json, '$.${k}') != 1)`);
    }
  }
  if (clauses.length === 0) return { sql: '', params: [] };
  return { sql: ` WHERE ${clauses.join(' AND ')}`, params };
}

function applyProjection(doc, projection) {
  if (!doc || !projection || typeof projection !== 'object') return doc;
  const entries = Object.entries(projection).filter(([k]) => k !== '_id');
  if (entries.length === 0) {
    if (projection._id === 0) {
      const copy = { ...doc };
      delete copy._id;
      return copy;
    }
    return doc;
  }
  const hasInclude = entries.some(([, v]) => Boolean(v));
  if (hasInclude) {
    const out = {};
    for (const [k, v] of entries) {
      if (v && doc[k] !== undefined) out[k] = doc[k];
    }
    return out;
  }
  const out = { ...doc };
  if (projection._id === 0) delete out._id;
  for (const [k, v] of entries) {
    if (!v) delete out[k];
  }
  return out;
}

function applyUpdateOps(baseDoc, update, isInsert) {
  const doc = baseDoc ? deserializeDoc(serializeDoc(baseDoc)) : {};
  const u = update || {};
  const hasDollar = Object.keys(u).some((k) => k.startsWith('$'));
  if (!hasDollar) {
    return { ...u };
  }
  if (isInsert && u.$setOnInsert) {
    for (const [k, v] of Object.entries(u.$setOnInsert)) {
      setByPath(doc, k, v);
    }
  }
  if (u.$set) {
    for (const [k, v] of Object.entries(u.$set)) {
      setByPath(doc, k, v);
    }
  }
  if (u.$unset) {
    for (const k of Object.keys(u.$unset)) {
      unsetByPath(doc, k);
    }
  }
  if (u.$inc) {
    for (const [k, v] of Object.entries(u.$inc)) {
      const prev = Number(getByPath(doc, k) || 0);
      setByPath(doc, k, prev + Number(v || 0));
    }
  }
  if (u.$max) {
    for (const [k, v] of Object.entries(u.$max)) {
      const prev = getByPath(doc, k);
      if (prev === undefined || prev === null || normVal(v) > normVal(prev)) {
        setByPath(doc, k, v);
      }
    }
  }
  if (u.$min) {
    for (const [k, v] of Object.entries(u.$min)) {
      const prev = getByPath(doc, k);
      if (prev === undefined || prev === null || normVal(v) < normVal(prev)) {
        setByPath(doc, k, v);
      }
    }
  }
  if (u.$push) {
    for (const [k, v] of Object.entries(u.$push)) {
      const prev = getByPath(doc, k);
      const arr = Array.isArray(prev) ? [...prev] : [];
      if (v && typeof v === 'object' && Array.isArray(v.$each)) {
        arr.push(...v.$each);
      } else {
        arr.push(v);
      }
      setByPath(doc, k, arr);
    }
  }
  if (u.$addToSet) {
    for (const [k, v] of Object.entries(u.$addToSet)) {
      const prev = getByPath(doc, k);
      const arr = Array.isArray(prev) ? [...prev] : [];
      if (!arr.some((x) => eqVal(x, v))) arr.push(v);
      setByPath(doc, k, arr);
    }
  }
  return doc;
}

function createD1Collection(name) {
  const table = sanitizeTableName(name);

  async function loadMatching(filter = {}) {
    // Fast-path: direct PRIMARY KEY (doc_key) lookup when possible (reads 1 row instead of full table scan!)
    let directKey = null;
    if (name === 'studentProgress' && typeof filter.userId === 'string' && typeof filter.recordKey === 'string') {
      directKey = `${filter.userId}::${filter.recordKey}`;
    } else if (name === 'users' && typeof filter.userId === 'string') {
      directKey = filter.userId;
    } else if (name === 'sessions' && typeof filter.sessionId === 'string') {
      directKey = filter.sessionId;
    } else if ((name === 'subjects' || name === 'chapters' || name === 'questions') && typeof filter.id === 'string') {
      directKey = filter.id;
    } else if (name === 'examAttempts' && typeof filter.attemptId === 'string') {
      directKey = filter.attemptId;
    } else if (name === 'vocabulary' && typeof filter.wordId === 'string') {
      directKey = filter.wordId;
    } else if (name === 'studyPlans' && typeof filter.userId === 'string' && typeof filter.dateKey === 'string') {
      directKey = `${filter.userId}::${filter.dateKey}`;
    }

    if (directKey !== null) {
      const { results } = await d1Query(`SELECT doc_key, doc_json FROM ${table} WHERE doc_key = ? LIMIT 1`, [directKey]);
      const out = [];
      for (const row of results) {
        const doc = deserializeDoc(row.doc_json);
        if (doc && matchesFilter(doc, filter)) out.push({ docKey: row.doc_key, doc });
      }
      return out;
    }

    // Fast-path: studentProgress recordKey $in lookup using doc_key IN (...)
    if (name === 'studentProgress' && typeof filter.userId === 'string' && filter.recordKey && Array.isArray(filter.recordKey.$in) && filter.recordKey.$in.length > 0 && filter.recordKey.$in.length <= 20) {
      const keys = filter.recordKey.$in.map((rk) => `${filter.userId}::${rk}`);
      const { results } = await d1Query(
        `SELECT doc_key, doc_json FROM ${table} WHERE doc_key IN (${keys.map(() => '?').join(', ')})`,
        keys
      );
      const out = [];
      for (const row of results) {
        const doc = deserializeDoc(row.doc_json);
        if (doc && matchesFilter(doc, filter)) out.push({ docKey: row.doc_key, doc });
      }
      return out;
    }

    const where = buildSqlWhere(filter);
    const { results } = await d1Query(`SELECT doc_key, doc_json FROM ${table}${where.sql}`, where.params);
    const out = [];
    for (const row of results) {
      const doc = deserializeDoc(row.doc_json);
      if (doc && matchesFilter(doc, filter)) {
        out.push({ docKey: row.doc_key, doc });
      }
    }
    return out;
  }

  return {
    find(filter = {}, options = {}) {
      let sortSpec = null;
      let limitNum = 0;
      let skipNum = 0;
      const projection = options.projection || null;
      const cursor = {
        sort(s) { sortSpec = s; return cursor; },
        limit(n) { limitNum = Math.max(0, Number(n) || 0); return cursor; },
        skip(n) { skipNum = Math.max(0, Number(n) || 0); return cursor; },
        async toArray() {
          const rows = await loadMatching(filter);
          let docs = rows.map((r) => r.doc);
          if (sortSpec && typeof sortSpec === 'object') {
            const keys = Object.entries(sortSpec);
            docs.sort((a, b) => {
              for (const [k, dir] of keys) {
                const av = normVal(getByPath(a, k));
                const bv = normVal(getByPath(b, k));
                if (av === bv) continue;
                if (av === undefined || av === null) return dir >= 0 ? -1 : 1;
                if (bv === undefined || bv === null) return dir >= 0 ? 1 : -1;
                if (av < bv) return dir >= 0 ? -1 : 1;
                if (av > bv) return dir >= 0 ? 1 : -1;
              }
              return 0;
            });
          }
          if (skipNum > 0) docs = docs.slice(skipNum);
          if (limitNum > 0) docs = docs.slice(0, limitNum);
          return projection ? docs.map((d) => applyProjection(d, projection)) : docs;
        }
      };
      return cursor;
    },

    async findOne(filter = {}, options = {}) {
      const docs = await this.find(filter, options).limit(1).toArray();
      return docs[0] || null;
    },

    async countDocuments(filter = {}) {
      if (!filter || Object.keys(filter).length === 0) {
        const { results } = await d1Query(`SELECT COUNT(*) AS cnt FROM ${table}`);
        return Number(results[0]?.cnt || 0);
      }
      const rows = await loadMatching(filter);
      return rows.length;
    },

    async estimatedDocumentCount() {
      const { results } = await d1Query(`SELECT COUNT(*) AS cnt FROM ${table}`);
      return Number(results[0]?.cnt || 0);
    },

    async insertOne(doc) {
      const docKey = extractDocKey(name, doc);
      const json = serializeDoc(doc);
      await d1Query(
        `INSERT INTO ${table} (doc_key, doc_json, updated_at) VALUES (?, ?, ?) ON CONFLICT(doc_key) DO UPDATE SET doc_json = excluded.doc_json, updated_at = excluded.updated_at`,
        [docKey, json, Date.now()]
      );
      return { acknowledged: true, insertedId: docKey };
    },

    async insertMany(docs) {
      if (!Array.isArray(docs) || docs.length === 0) return { acknowledged: true, insertedCount: 0 };
      const now = Date.now();
      for (const doc of docs) {
        const docKey = extractDocKey(name, doc);
        await d1Query(
          `INSERT INTO ${table} (doc_key, doc_json, updated_at) VALUES (?, ?, ?) ON CONFLICT(doc_key) DO UPDATE SET doc_json = excluded.doc_json, updated_at = excluded.updated_at`,
          [docKey, serializeDoc(doc), now]
        );
      }
      return { acknowledged: true, insertedCount: docs.length };
    },

    async updateOne(filter, update, options = {}) {
      const rows = await loadMatching(filter);
      const existing = rows[0] || null;
      if (!existing && !options.upsert) {
        return { acknowledged: true, matchedCount: 0, modifiedCount: 0 };
      }
      const isInsert = !existing;
      const base = existing ? existing.doc : {};
      if (isInsert && filter && typeof filter === 'object') {
        for (const [k, v] of Object.entries(filter)) {
          if (!k.startsWith('$') && (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean')) {
            if (getByPath(base, k) === undefined) setByPath(base, k, v);
          }
        }
      }
      const nextDoc = applyUpdateOps(base, update, isInsert);
      const docKey = existing ? existing.docKey : extractDocKey(name, nextDoc);
      await d1Query(
        `INSERT INTO ${table} (doc_key, doc_json, updated_at) VALUES (?, ?, ?) ON CONFLICT(doc_key) DO UPDATE SET doc_json = excluded.doc_json, updated_at = excluded.updated_at`,
        [docKey, serializeDoc(nextDoc), Date.now()]
      );
      return {
        acknowledged: true,
        matchedCount: existing ? 1 : 0,
        modifiedCount: existing ? 1 : 0,
        upsertedCount: isInsert ? 1 : 0,
        upsertedId: isInsert ? docKey : null
      };
    },

    async updateMany(filter, update) {
      const rows = await loadMatching(filter);
      const now = Date.now();
      for (const row of rows) {
        const nextDoc = applyUpdateOps(row.doc, update, false);
        await d1Query(
          `UPDATE ${table} SET doc_json = ?, updated_at = ? WHERE doc_key = ?`,
          [serializeDoc(nextDoc), now, row.docKey]
        );
      }
      return { acknowledged: true, matchedCount: rows.length, modifiedCount: rows.length };
    },

    async findOneAndUpdate(filter, update, options = {}) {
      const rows = await loadMatching(filter);
      const existing = rows[0] || null;
      if (!existing && !options.upsert) return null;
      const isInsert = !existing;
      const base = existing ? existing.doc : {};
      if (isInsert && filter && typeof filter === 'object') {
        for (const [k, v] of Object.entries(filter)) {
          if (!k.startsWith('$') && (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean')) {
            if (getByPath(base, k) === undefined) setByPath(base, k, v);
          }
        }
      }
      const nextDoc = applyUpdateOps(base, update, isInsert);
      const docKey = existing ? existing.docKey : extractDocKey(name, nextDoc);
      await d1Query(
        `INSERT INTO ${table} (doc_key, doc_json, updated_at) VALUES (?, ?, ?) ON CONFLICT(doc_key) DO UPDATE SET doc_json = excluded.doc_json, updated_at = excluded.updated_at`,
        [docKey, serializeDoc(nextDoc), Date.now()]
      );
      if (options.returnDocument === 'before') return existing ? existing.doc : null;
      return nextDoc;
    },

    async deleteOne(filter) {
      const rows = await loadMatching(filter);
      if (rows.length === 0) return { acknowledged: true, deletedCount: 0 };
      await d1Query(`DELETE FROM ${table} WHERE doc_key = ?`, [rows[0].docKey]);
      return { acknowledged: true, deletedCount: 1 };
    },

    async deleteMany(filter = {}) {
      if (!filter || Object.keys(filter).length === 0) {
        await d1Query(`DELETE FROM ${table}`);
        return { acknowledged: true, deletedCount: 1 };
      }
      const rows = await loadMatching(filter);
      for (const row of rows) {
        await d1Query(`DELETE FROM ${table} WHERE doc_key = ?`, [row.docKey]);
      }
      return { acknowledged: true, deletedCount: rows.length };
    },

    async bulkWrite(ops = []) {
      for (const op of ops) {
        if (op.insertOne) {
          await this.insertOne(op.insertOne.document);
        } else if (op.updateOne) {
          await this.updateOne(op.updateOne.filter, op.updateOne.update, { upsert: Boolean(op.updateOne.upsert) });
        } else if (op.updateMany) {
          await this.updateMany(op.updateMany.filter, op.updateMany.update);
        } else if (op.deleteOne) {
          await this.deleteOne(op.deleteOne.filter);
        } else if (op.deleteMany) {
          await this.deleteMany(op.deleteMany.filter);
        }
      }
      return { acknowledged: true };
    },

    async createIndexes() { return []; },
    async indexes() { return []; },
    async dropIndex() { return {}; },
    async drop() {
      await d1Query(`DELETE FROM ${table}`);
      return true;
    }
  };
}

async function ensureD1Schema() {
  if (d1SchemaEnsured) return;
  const tableSql = D1_TABLES
    .map((name) => `CREATE TABLE IF NOT EXISTS ${sanitizeTableName(name)} (doc_key TEXT PRIMARY KEY, doc_json TEXT NOT NULL, updated_at INTEGER NOT NULL DEFAULT 0);`)
    .join('\n');
  const indexSql = [
    `CREATE INDEX IF NOT EXISTS idx_d1_users_username ON col_users(json_extract(doc_json, '$.username'));`,
    `CREATE INDEX IF NOT EXISTS idx_d1_sessions_token ON col_sessions(json_extract(doc_json, '$.tokenHash'));`,
    `CREATE INDEX IF NOT EXISTS idx_d1_sessions_user ON col_sessions(json_extract(doc_json, '$.userId'));`,
    `CREATE INDEX IF NOT EXISTS idx_d1_sp_user_type ON col_studentProgress(json_extract(doc_json, '$.userId'), json_extract(doc_json, '$.recordType'));`,
    `CREATE INDEX IF NOT EXISTS idx_d1_sp_user_key ON col_studentProgress(json_extract(doc_json, '$.userId'), json_extract(doc_json, '$.recordKey'));`,
    `CREATE INDEX IF NOT EXISTS idx_d1_questions_chap ON col_questions(json_extract(doc_json, '$.chapterId'));`,
    `CREATE INDEX IF NOT EXISTS idx_d1_attempts_user ON col_examAttempts(json_extract(doc_json, '$.userId'));`,
    `CREATE INDEX IF NOT EXISTS idx_d1_chapters_sub ON col_chapters(json_extract(doc_json, '$.subjectId'));`,
    `CREATE INDEX IF NOT EXISTS idx_d1_aicontent_type ON col_aiContent(json_extract(doc_json, '$.type'));`
  ].join('\n');
  await d1Query(`${tableSql}\n${indexSql}`, [], true);
  d1SchemaEnsured = true;
}

async function getD1Db() {
  // Skip 14 schema round-trips on hot path; d1Query auto-creates tables if 'no such table' occurs.
  const collections = new Map();
  return {
    isCloudflareD1: true,
    collection(name) {
      if (!collections.has(name)) {
        collections.set(name, createD1Collection(name));
      }
      return collections.get(name);
    },
    listCollections() {
      return {
        async toArray() {
          return D1_TABLES.map((name) => ({ name }));
        }
      };
    },
    async createCollection(name) {
      const table = sanitizeTableName(name);
      await d1Query(
        `CREATE TABLE IF NOT EXISTS ${table} (doc_key TEXT PRIMARY KEY, doc_json TEXT NOT NULL, updated_at INTEGER NOT NULL DEFAULT 0)`
      );
      return {};
    }
  };
}

module.exports = {
  D1_TABLES,
  isD1Configured,
  getD1Config,
  d1Query,
  ensureD1Schema,
  getD1Db,
  extractDocKey,
  serializeDoc,
  deserializeDoc
};
