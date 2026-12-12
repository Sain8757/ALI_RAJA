/* =========================================================
   ALI RAJA | storage.js
   IndexedDB persistence with automatic live fallback to
   localStorage/memory on Safari Private Mode or quota/IO errors,
   salted SHA-256 PIN hashing, sync queue, and validation.
   ========================================================= */

(function (global) {
  'use strict';

  const DB_NAME = 'ali_raja_jmi_2027';
  const DB_VERSION = 1;
  const QUESTION_BANK_VERSION = '2.2.0';
  const EXAM_BACKUP_KEY = 'ar_active_exam_backup_v1';
  const LS_FALLBACK_PREFIX = 'ar_ls_fallback_';

  const DEFAULT_SETTINGS = {
    studentName: 'Ali Raja',
    examTitle: 'JMI Class 9 Entrance 2027',
    dailyQuestionGoal: 20,
    examTotalQuestions: 100,
    examDurationMinutes: 120,
    marksPerQuestion: 1,
    negativeMarking: false,
    negativeMarkValue: 0.25,
    excessiveTimeThresholdSec: 105
  };

  let dbPromise = null;
  let memoryFallback = {};
  let usingFallback = false;

  // Pure-JS SHA-256 fallback when crypto.subtle is unavailable (e.g., plain HTTP)
  function sha256Fallback(str) {
    const utf8 = unescape(encodeURIComponent(str));
    const words = [];
    for (let i = 0; i < utf8.length; i++) {
      words[i >> 2] |= (utf8.charCodeAt(i) & 0xff) << (24 - (i % 4) * 8);
    }
    const bitLen = utf8.length * 8;
    words[bitLen >> 5] |= 0x80 << (24 - (bitLen % 32));
    words[(((bitLen + 64) >> 9) << 4) + 15] = bitLen;

    const K = [
      0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
      0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
      0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
      0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
      0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
      0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
      0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
      0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
    ];
    let H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
    const rrot = (v, n) => (v >>> n) | (v << (32 - n));

    for (let i = 0; i < words.length; i += 16) {
      const W = new Array(64);
      for (let t = 0; t < 16; t++) W[t] = words[i + t] | 0;
      for (let t = 16; t < 64; t++) {
        const s0 = rrot(W[t - 15], 7) ^ rrot(W[t - 15], 18) ^ (W[t - 15] >>> 3);
        const s1 = rrot(W[t - 2], 17) ^ rrot(W[t - 2], 19) ^ (W[t - 2] >>> 10);
        W[t] = (W[t - 16] + s0 + W[t - 7] + s1) | 0;
      }
      let [a, b, c, d, e, f, g, h] = H;
      for (let t = 0; t < 64; t++) {
        const S1 = rrot(e, 6) ^ rrot(e, 11) ^ rrot(e, 25);
        const ch = (e & f) ^ (~e & g);
        const temp1 = (h + S1 + ch + K[t] + W[t]) | 0;
        const S0 = rrot(a, 2) ^ rrot(a, 13) ^ rrot(a, 22);
        const maj = (a & b) ^ (a & c) ^ (b & c);
        const temp2 = (S0 + maj) | 0;
        h = g; g = f; f = e; e = (d + temp1) | 0;
        d = c; c = b; b = a; a = (temp1 + temp2) | 0;
      }
      H = [
        (H[0] + a) | 0, (H[1] + b) | 0, (H[2] + c) | 0, (H[3] + d) | 0,
        (H[4] + e) | 0, (H[5] + f) | 0, (H[6] + g) | 0, (H[7] + h) | 0
      ];
    }
    return H.map((n) => (n >>> 0).toString(16).padStart(8, '0')).join('');
  }

  async function hashPin(pin, salt) {
    const input = `${salt}:${String(pin)}`;
    if (global.crypto && global.crypto.subtle) {
      const data = new TextEncoder().encode(input);
      const digest = await global.crypto.subtle.digest('SHA-256', data);
      return Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    }
    return sha256Fallback(input);
  }

  function generateSalt() {
    if (global.crypto && global.crypto.getRandomValues) {
      const arr = new Uint8Array(12);
      global.crypto.getRandomValues(arr);
      return Array.from(arr).map((b) => b.toString(16).padStart(2, '0')).join('');
    }
    return `${Date.now().toString(16)}_${Math.random().toString(16).slice(2, 10)}`;
  }

  function keyPropFor(storeName) {
    if (storeName === 'kv') return 'key';
    if (storeName === 'mistakes') return 'questionId';
    if (storeName === 'studyLog') return 'dateKey';
    return 'id';
  }

  function lsReadStore(storeName) {
    const mem = memoryFallback[storeName];
    if (mem && Object.keys(mem).length > 0) return mem;
    try {
      const raw = global.localStorage.getItem(LS_FALLBACK_PREFIX + storeName);
      if (raw) {
        const parsed = JSON.parse(raw);
        memoryFallback[storeName] = parsed;
        return parsed;
      }
    } catch (_err) {
      // ignore localStorage access failure
    }
    return memoryFallback[storeName] || {};
  }

  function lsWriteStore(storeName, map) {
    memoryFallback[storeName] = map;
    try {
      global.localStorage.setItem(LS_FALLBACK_PREFIX + storeName, JSON.stringify(map));
    } catch (_err) {
      // Storage quota or Safari private mode: keep in-memory copy alive
    }
  }

  function mirrorWrite(storeName, value) {
    const map = lsReadStore(storeName);
    const kp = keyPropFor(storeName);
    map[value[kp]] = value;
    lsWriteStore(storeName, map);
  }

  function mirrorDelete(storeName, key) {
    const map = lsReadStore(storeName);
    delete map[key];
    lsWriteStore(storeName, map);
  }

  function activateFallback() {
    usingFallback = true;
    dbPromise = Promise.resolve(null);
  }

  function openDB() {
    if (usingFallback) return Promise.resolve(null);
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve) => {
      if (!('indexedDB' in global)) {
        activateFallback();
        resolve(null);
        return;
      }
      try {
        const req = global.indexedDB.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = (event) => {
          const db = event.target.result;
          if (!db.objectStoreNames.contains('kv')) {
            db.createObjectStore('kv', { keyPath: 'key' });
          }
          if (!db.objectStoreNames.contains('attempts')) {
            const st = db.createObjectStore('attempts', { keyPath: 'id' });
            st.createIndex('byDate', 'dateKey', { unique: false });
            st.createIndex('byChapter', 'chapter', { unique: false });
          }
          if (!db.objectStoreNames.contains('mockExams')) {
            const st = db.createObjectStore('mockExams', { keyPath: 'id' });
            st.createIndex('bySubmittedAt', 'submittedAt', { unique: false });
          }
          if (!db.objectStoreNames.contains('mistakes')) {
            db.createObjectStore('mistakes', { keyPath: 'questionId' });
          }
          if (!db.objectStoreNames.contains('studyLog')) {
            db.createObjectStore('studyLog', { keyPath: 'dateKey' });
          }
          if (!db.objectStoreNames.contains('syncQueue')) {
            db.createObjectStore('syncQueue', { keyPath: 'id' });
          }
        };
        req.onsuccess = (event) => {
          const db = event.target.result;
          db.onclose = () => activateFallback();
          db.onerror = () => activateFallback();
          resolve(db);
        };
        req.onerror = () => {
          activateFallback();
          resolve(null);
        };
      } catch (_err) {
        activateFallback();
        resolve(null);
      }
    });
    return dbPromise;
  }

  async function idbGet(storeName, key) {
    const db = await openDB();
    if (!db || usingFallback) {
      return lsReadStore(storeName)[key] || null;
    }
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(storeName, 'readonly');
        const req = tx.objectStore(storeName).get(key);
        req.onsuccess = () => resolve(req.result || lsReadStore(storeName)[key] || null);
        req.onerror = () => {
          activateFallback();
          resolve(lsReadStore(storeName)[key] || null);
        };
      } catch (_err) {
        activateFallback();
        resolve(lsReadStore(storeName)[key] || null);
      }
    });
  }

  async function idbPut(storeName, value) {
    // Always mirror into memory + localStorage so data survives IDB IO/quota failures
    mirrorWrite(storeName, value);

    const db = await openDB();
    if (!db || usingFallback) {
      return value;
    }
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(storeName, 'readwrite');
        tx.objectStore(storeName).put(value);
        tx.oncomplete = () => resolve(value);
        tx.onerror = () => {
          activateFallback();
          resolve(value);
        };
        tx.onabort = () => {
          activateFallback();
          resolve(value);
        };
      } catch (_err) {
        activateFallback();
        resolve(value);
      }
    });
  }

  async function idbDelete(storeName, key) {
    mirrorDelete(storeName, key);
    const db = await openDB();
    if (!db || usingFallback) {
      return true;
    }
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(storeName, 'readwrite');
        tx.objectStore(storeName).delete(key);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => {
          activateFallback();
          resolve(true);
        };
      } catch (_err) {
        activateFallback();
        resolve(true);
      }
    });
  }

  async function idbGetAll(storeName) {
    const db = await openDB();
    if (!db || usingFallback) {
      return Object.values(lsReadStore(storeName));
    }
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(storeName, 'readonly');
        const req = tx.objectStore(storeName).getAll();
        req.onsuccess = () => {
          const rows = req.result || [];
          if (rows.length > 0) {
            const map = {};
            const kp = keyPropFor(storeName);
            for (const r of rows) map[r[kp]] = r;
            memoryFallback[storeName] = map;
            resolve(rows);
          } else {
            resolve(Object.values(lsReadStore(storeName)));
          }
        };
        req.onerror = () => {
          activateFallback();
          resolve(Object.values(lsReadStore(storeName)));
        };
      } catch (_err) {
        activateFallback();
        resolve(Object.values(lsReadStore(storeName)));
      }
    });
  }

  async function idbClear(storeName) {
    lsWriteStore(storeName, {});
    const db = await openDB();
    if (!db || usingFallback) {
      return true;
    }
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(storeName, 'readwrite');
        tx.objectStore(storeName).clear();
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => {
          activateFallback();
          resolve(true);
        };
      } catch (_err) {
        activateFallback();
        resolve(true);
      }
    });
  }

  async function getKV(key, defaultValue = null) {
    const rec = await idbGet('kv', key);
    return rec ? rec.value : defaultValue;
  }

  async function setKV(key, value) {
    await idbPut('kv', { key, value, updatedAt: Date.now() });
    return value;
  }

  function todayKey(date = new Date()) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function validateQuestionObject(raw, validSubjectIds, validChapterIds) {
    const errors = [];
    if (!raw || typeof raw !== 'object') {
      return { valid: false, errors: ['Question entry must be an object.'] };
    }

    const questionText = String(raw.question || '').trim();
    if (questionText.length < 4) errors.push('Question text is missing or too short.');

    if (!Array.isArray(raw.options) || raw.options.length !== 4) {
      errors.push('Exactly 4 answer options are required.');
    } else if (raw.options.some((opt) => typeof opt !== 'string' || !opt.trim())) {
      errors.push('All 4 options must be non-empty text.');
    }

    let correctIndex = Number.isInteger(raw.correctIndex) ? raw.correctIndex : -1;
    if (correctIndex < 0 || correctIndex > 3) {
      if (typeof raw.correctAnswer === 'string') {
        const trimmed = raw.correctAnswer.trim();
        const letterMap = { A: 0, B: 1, C: 2, D: 3 };
        if (Object.prototype.hasOwnProperty.call(letterMap, trimmed.toUpperCase())) {
          correctIndex = letterMap[trimmed.toUpperCase()];
        } else if (Array.isArray(raw.options)) {
          correctIndex = raw.options.findIndex((o) => String(o).trim() === trimmed);
        }
      }
    }
    if (correctIndex < 0 || correctIndex > 3) {
      errors.push('Valid correctIndex (0-3) or matching correctAnswer is required.');
    }

    const subject = String(raw.subject || '').trim();
    if (!subject || (validSubjectIds && !validSubjectIds.has(subject))) {
      errors.push(`Unknown or missing subject: "${subject}".`);
    }

    const chapter = String(raw.chapter || '').trim();
    if (!chapter || (validChapterIds && !validChapterIds.has(chapter))) {
      errors.push(`Unknown or missing chapter: "${chapter}".`);
    }

    const allowedDiff = ['Easy', 'Moderate', 'Difficult'];
    const difficulty = allowedDiff.includes(raw.difficulty) ? raw.difficulty : 'Moderate';

    const normalized = {
      id: String(raw.id || `q-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`).trim(),
      subject,
      chapter,
      topic: String(raw.topic || 'General Topic').trim(),
      difficulty,
      question: questionText,
      options: Array.isArray(raw.options) ? raw.options.map((o) => String(o).trim()) : [],
      correctIndex,
      explanation: String(raw.explanation || 'Review the chapter concept notes for this topic.').trim(),
      concept: String(raw.concept || '').trim(),
      source: String(raw.source || 'Administrator Added').trim()
    };

    return {
      valid: errors.length === 0,
      errors,
      question: normalized
    };
  }

  async function initSeedData() {
    await openDB();

    const existingSettings = await getKV('settings');
    if (!existingSettings) {
      await setKV('settings', { ...DEFAULT_SETTINGS });
    }

    const existingAuth = await getKV('parentAuth');
    if (!existingAuth) {
      const salt = generateSalt();
      const hash = await hashPin('2027', salt);
      await setKV('parentAuth', {
        salt,
        hash,
        isDefaultPin: true,
        updatedAt: Date.now()
      });
    }

    let subjectsData = await getKV('subjects');
    const needsMasterUpgrade = !subjectsData
      || !Array.isArray(subjectsData.subjects)
      || subjectsData.subjects.length < 10
      || (subjectsData.meta && subjectsData.meta.version !== '2.0.0');

    if (needsMasterUpgrade) {
      try {
        const res = await fetch('data/subjects.json');
        if (res.ok) {
          subjectsData = await res.json();
          await setKV('subjects', subjectsData);
        }
      } catch (_err) {
        if (!subjectsData) {
          subjectsData = { meta: { version: '2.0.0' }, subjects: [] };
          await setKV('subjects', subjectsData);
        }
      }
    }

    let questionsData = await getKV('questions');
    const savedQuestionBankVersion = await getKV('questionBankVersion');
    const needsQuestionBankUpgrade = !Array.isArray(questionsData)
      || questionsData.length === 0
      || needsMasterUpgrade
      || savedQuestionBankVersion !== QUESTION_BANK_VERSION;
    if (needsQuestionBankUpgrade) {
      try {
        const res = await fetch('data/questions.json');
        if (res.ok) {
          const parsed = await res.json();
          const seedQuestions = Array.isArray(parsed.questions) ? parsed.questions : [];
          if (!Array.isArray(questionsData) || questionsData.length === 0) {
            questionsData = seedQuestions;
          } else {
            // Preserve custom administrator questions while updating/adding Master Syllabus mapped questions
            const seedById = new Map(seedQuestions.map((q) => [q.id, q]));
            const merged = new Map();
            for (const q of seedQuestions) merged.set(q.id, q);
            for (const q of questionsData) {
              if (!seedById.has(q.id)) merged.set(q.id, q);
            }
            questionsData = Array.from(merged.values());
          }
          await setKV('questions', questionsData);
          await setKV('questionBankVersion', QUESTION_BANK_VERSION);
        }
      } catch (_err) {
        if (!Array.isArray(questionsData)) {
          questionsData = [];
          await setKV('questions', questionsData);
        }
      }
    }

    return {
      settings: await getSettings(),
      subjects: await getSubjects(),
      questions: await getQuestions()
    };
  }

  async function getSettings() {
    const saved = await getKV('settings', {});
    return { ...DEFAULT_SETTINGS, ...saved };
  }

  async function saveSettings(partial) {
    const current = await getSettings();
    const updated = { ...current, ...partial };
    await setKV('settings', updated);
    await enqueueSync('settings_updated', { updatedAt: Date.now() });
    return updated;
  }

  async function getSubjects() {
    const data = await getKV('subjects', { meta: {}, subjects: [] });
    return data && Array.isArray(data.subjects) ? data.subjects : [];
  }

  async function saveSubjects(subjects) {
    const existing = await getKV('subjects', { meta: {} });
    const updated = {
      meta: { ...(existing.meta || {}), lastUpdated: todayKey() },
      subjects
    };
    await setKV('subjects', updated);
    await enqueueSync('subjects_updated', { count: subjects.length });
    return subjects;
  }

  async function getQuestions() {
    const list = await getKV('questions', []);
    return Array.isArray(list) ? list : [];
  }

  async function saveQuestions(questions) {
    await setKV('questions', questions);
    await enqueueSync('questions_updated', { count: questions.length });
    return questions;
  }

  async function recordAttempt(attempt) {
    const entry = {
      id: attempt.id || `att-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      questionId: attempt.questionId,
      subject: attempt.subject,
      chapter: attempt.chapter,
      topic: attempt.topic || 'General Topic',
      selectedIndex: attempt.selectedIndex,
      correctIndex: attempt.correctIndex,
      isCorrect: Boolean(attempt.isCorrect),
      mode: attempt.mode || 'practice',
      timeSpentSec: Math.max(0, Number(attempt.timeSpentSec) || 0),
      timestamp: attempt.timestamp || Date.now(),
      dateKey: attempt.dateKey || todayKey()
    };
    await idbPut('attempts', entry);
    await addStudySeconds(Math.max(15, entry.timeSpentSec || 25), entry.dateKey, 1);

    if (!entry.isCorrect && attempt.questionSnapshot) {
      await upsertMistake(attempt.questionSnapshot, entry.selectedIndex, entry.dateKey);
    }

    await enqueueSync('attempt_recorded', { id: entry.id });
    return entry;
  }

  async function getAllAttempts() {
    const all = await idbGetAll('attempts');
    return all.sort((a, b) => (a.timestamp || 0) - (b.timestamp || 0));
  }

  async function upsertMistake(question, selectedIndex, dateKey = todayKey()) {
    const existing = await idbGet('mistakes', question.id);
    const entry = {
      questionId: question.id,
      subject: question.subject,
      chapter: question.chapter,
      topic: question.topic || 'General Topic',
      difficulty: question.difficulty || 'Moderate',
      question: question.question,
      options: question.options,
      correctIndex: question.correctIndex,
      explanation: question.explanation,
      concept: question.concept || '',
      lastSelectedIndex: selectedIndex,
      lastAttemptDate: dateKey,
      lastAttemptAt: Date.now(),
      wrongCount: (existing ? existing.wrongCount : 0) + 1,
      revised: false,
      revisedSuccessCount: existing ? (existing.revisedSuccessCount || 0) : 0
    };
    await idbPut('mistakes', entry);
    return entry;
  }

  async function getAllMistakes() {
    const list = await idbGetAll('mistakes');
    return list.sort((a, b) => (b.lastAttemptAt || 0) - (a.lastAttemptAt || 0));
  }

  async function updateMistake(questionId, updates) {
    const existing = await idbGet('mistakes', questionId);
    if (!existing) return null;
    const next = { ...existing, ...updates };
    await idbPut('mistakes', next);
    return next;
  }

  async function addStudySeconds(seconds, dateKey = todayKey(), questionsCount = 0) {
    const existing = (await idbGet('studyLog', dateKey)) || {
      dateKey,
      seconds: 0,
      questionsPracticed: 0,
      mockTestsCompleted: 0,
      updatedAt: Date.now()
    };
    existing.seconds += Math.max(0, Math.round(seconds));
    existing.questionsPracticed += Math.max(0, questionsCount);
    existing.updatedAt = Date.now();
    await idbPut('studyLog', existing);
    return existing;
  }

  async function getAllStudyLogs() {
    const logs = await idbGetAll('studyLog');
    return logs.sort((a, b) => a.dateKey.localeCompare(b.dateKey));
  }

  async function saveActiveExam(examState) {
    const compact = {
      ...examState,
      questionIds: examState.questionIds || (examState.questions ? examState.questions.map((q) => q.id) : [])
    };
    delete compact.questions;
    try {
      global.localStorage.setItem(EXAM_BACKUP_KEY, JSON.stringify(compact));
    } catch (_err) {
      // ignore localStorage quota errors
    }
    await setKV('activeExam', compact);
  }

  async function getActiveExam() {
    let saved = await getKV('activeExam', null);
    if (!saved) {
      try {
        const raw = global.localStorage.getItem(EXAM_BACKUP_KEY);
        saved = raw ? JSON.parse(raw) : null;
      } catch (_err) {
        saved = null;
      }
    }
    if (!saved) return null;
    if ((!saved.questions || saved.questions.length === 0) && Array.isArray(saved.questionIds)) {
      const allQ = await getQuestions();
      const map = new Map(allQ.map((q) => [q.id, q]));
      saved.questions = saved.questionIds.map((id) => map.get(id)).filter(Boolean);
    }
    return saved;
  }

  async function clearActiveExam() {
    try {
      global.localStorage.removeItem(EXAM_BACKUP_KEY);
    } catch (_err) {
      // ignore
    }
    await setKV('activeExam', null);
  }

  async function saveMockResult(report) {
    await idbPut('mockExams', report);
    const dateKey = todayKey(new Date(report.submittedAt || Date.now()));
    const log = (await idbGet('studyLog', dateKey)) || {
      dateKey,
      seconds: 0,
      questionsPracticed: 0,
      mockTestsCompleted: 0,
      updatedAt: Date.now()
    };
    log.seconds += Math.max(0, Math.round(report.timeUsedSec || 0));
    log.questionsPracticed += (report.attemptedCount || 0);
    log.mockTestsCompleted += 1;
    log.updatedAt = Date.now();
    await idbPut('studyLog', log);

    if (Array.isArray(report.items)) {
      for (const item of report.items) {
        if (item.selectedIndex !== null && item.selectedIndex !== undefined && !item.isCorrect && item.questionSnapshot) {
          await upsertMistake(item.questionSnapshot, item.selectedIndex, dateKey);
        }
      }
    }

    await enqueueSync('mock_completed', { id: report.id });
    return report;
  }

  async function getAllMockResults() {
    const list = await idbGetAll('mockExams');
    return list.sort((a, b) => (b.submittedAt || 0) - (a.submittedAt || 0));
  }

  async function getDailyChallengeState(dateKey = todayKey()) {
    const all = await getKV('dailyChallenges', {});
    return all[dateKey] || null;
  }

  async function saveDailyChallengeState(dateKey, state) {
    const all = await getKV('dailyChallenges', {});
    all[dateKey] = state;
    await setKV('dailyChallenges', all);
    return state;
  }

  async function getAllDailyChallenges() {
    return (await getKV('dailyChallenges', {})) || {};
  }

  async function verifyParentPin(pin) {
    let auth = await getKV('parentAuth');
    if (!auth) {
      const salt = generateSalt();
      const hash = await hashPin('2027', salt);
      auth = { salt, hash, isDefaultPin: true, updatedAt: Date.now() };
      await setKV('parentAuth', auth);
    }
    const computed = await hashPin(pin, auth.salt);
    return computed === auth.hash;
  }

  async function getParentAuthMeta() {
    const auth = await getKV('parentAuth');
    return auth ? { isDefaultPin: Boolean(auth.isDefaultPin), updatedAt: auth.updatedAt } : { isDefaultPin: true };
  }

  async function changeParentPin(newPin) {
    const salt = generateSalt();
    const hash = await hashPin(newPin, salt);
    await setKV('parentAuth', {
      salt,
      hash,
      isDefaultPin: false,
      updatedAt: Date.now()
    });
    return true;
  }

  async function enqueueSync(type, payload) {
    const entry = {
      id: `sync-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      type,
      payload,
      createdAt: Date.now(),
      synced: navigator.onLine
    };
    await idbPut('syncQueue', entry);
    return entry;
  }

  async function flushSyncQueue() {
    if (!navigator.onLine) return 0;
    const items = await idbGetAll('syncQueue');
    let flushed = 0;
    for (const item of items) {
      if (!item.synced) {
        item.synced = true;
        item.syncedAt = Date.now();
        await idbPut('syncQueue', item);
        flushed++;
      }
    }
    await setKV('lastSyncedAt', Date.now());
    return flushed;
  }

  async function getSyncStatus() {
    const items = await idbGetAll('syncQueue');
    const pending = items.filter((i) => !i.synced).length;
    const lastSyncedAt = await getKV('lastSyncedAt', null);
    return { pending, totalEvents: items.length, lastSyncedAt, usingFallback };
  }

  async function getAllChapterStates() {
    return (await getKV('chapterStates', {})) || {};
  }

  async function getChapterState(chapterId) {
    const all = await getAllChapterStates();
    return all[chapterId] || {
      notesRead: false,
      conceptsReviewed: false,
      revisionMarked: false,
      customNotes: '',
      lastVisitedAt: null
    };
  }

  async function saveChapterState(chapterId, partial) {
    const all = await getAllChapterStates();
    const current = all[chapterId] || {
      notesRead: false,
      conceptsReviewed: false,
      revisionMarked: false,
      customNotes: '',
      lastVisitedAt: null
    };
    all[chapterId] = { ...current, ...partial, updatedAt: Date.now() };
    await setKV('chapterStates', all);
    await enqueueSync('chapter_state_updated', { chapterId });
    return all[chapterId];
  }

  async function getChapterTestResults(chapterId = null) {
    const all = (await getKV('chapterTests', [])) || [];
    const sorted = [...all].sort((a, b) => (b.submittedAt || 0) - (a.submittedAt || 0));
    return chapterId ? sorted.filter((t) => t.chapterId === chapterId) : sorted;
  }

  async function getChapterPracticeRotation(chapterId) {
    const all = (await getKV('chapterPracticeRotation', {})) || {};
    return all[chapterId] || { cycleNumber: 1, usedQuestionIds: [] };
  }

  async function saveChapterPracticeRotation(chapterId, rotation) {
    const all = (await getKV('chapterPracticeRotation', {})) || {};
    all[chapterId] = {
      cycleNumber: Math.max(1, Number(rotation.cycleNumber) || 1),
      usedQuestionIds: [...new Set(rotation.usedQuestionIds || [])]
    };
    await setKV('chapterPracticeRotation', all);
    await enqueueSync('chapter_practice_rotation_updated', { chapterId });
    return all[chapterId];
  }

  async function getChapterQuestionRotation(chapterId) {
    const all = (await getKV('chapterQuestionRotation', {})) || {};
    return all[chapterId] || { cycleNumber: 1, usedQuestionIds: [] };
  }

  async function saveChapterQuestionRotation(chapterId, rotation) {
    const all = (await getKV('chapterQuestionRotation', {})) || {};
    all[chapterId] = {
      cycleNumber: Math.max(1, Number(rotation.cycleNumber) || 1),
      usedQuestionIds: [...new Set(rotation.usedQuestionIds || [])]
    };
    await setKV('chapterQuestionRotation', all);
    await enqueueSync('chapter_question_rotation_updated', { chapterId });
    return all[chapterId];
  }

  async function saveChapterTestResult(result) {
    const all = (await getKV('chapterTests', [])) || [];
    all.push(result);
    await setKV('chapterTests', all);

    const dateKey = todayKey(new Date(result.submittedAt || Date.now()));
    await addStudySeconds(Math.max(15, result.timeUsedSec || 30), dateKey, result.attemptedCount || 0);

    if (Array.isArray(result.items)) {
      for (const item of result.items) {
        if (item.selectedIndex !== null && item.selectedIndex !== undefined && !item.isCorrect && item.questionSnapshot) {
          await upsertMistake(item.questionSnapshot, item.selectedIndex, dateKey);
        }
      }
    }
    await enqueueSync('chapter_test_completed', { id: result.id, chapterId: result.chapterId });
    return result;
  }

  async function exportFullBackup() {
    return {
      app: 'ALI RAJA | JMI Class 9 Entrance 2027',
      schemaVersion: 2,
      exportedAt: new Date().toISOString(),
      settings: await getSettings(),
      subjects: await getSubjects(),
      questions: await getQuestions(),
      attempts: await getAllAttempts(),
      mockExams: await getAllMockResults(),
      mistakes: await getAllMistakes(),
      studyLog: await getAllStudyLogs(),
      dailyChallenges: await getAllDailyChallenges(),
      chapterStates: await getAllChapterStates(),
      chapterTests: await getChapterTestResults(),
      chapterQuestionRotation: await getKV('chapterQuestionRotation', {}),
      chapterPracticeRotation: await getKV('chapterPracticeRotation', {})
    };
  }

  async function importFullBackup(backup) {
    if (!backup || typeof backup !== 'object' || !Array.isArray(backup.questions) || !Array.isArray(backup.subjects)) {
      throw new Error('Invalid backup file format.');
    }
    if (backup.settings) await saveSettings(backup.settings);
    await saveSubjects(backup.subjects);
    await saveQuestions(backup.questions);

    for (const store of ['attempts', 'mockExams', 'mistakes', 'studyLog']) {
      await idbClear(store);
      if (Array.isArray(backup[store])) {
        for (const item of backup[store]) {
          await idbPut(store, item);
        }
      }
    }
    if (backup.dailyChallenges && typeof backup.dailyChallenges === 'object') {
      await setKV('dailyChallenges', backup.dailyChallenges);
    }
    if (backup.chapterStates && typeof backup.chapterStates === 'object') {
      await setKV('chapterStates', backup.chapterStates);
    }
    if (Array.isArray(backup.chapterTests)) {
      await setKV('chapterTests', backup.chapterTests);
    }
    await setKV(
      'chapterPracticeRotation',
      backup.chapterPracticeRotation && typeof backup.chapterPracticeRotation === 'object'
        ? backup.chapterPracticeRotation
        : {}
    );
    await setKV(
      'chapterQuestionRotation',
      backup.chapterQuestionRotation && typeof backup.chapterQuestionRotation === 'object'
        ? backup.chapterQuestionRotation
        : {}
    );
    return true;
  }

  async function resetStudentProgress() {
    await clearActiveExam();
    await idbClear('attempts');
    await idbClear('mockExams');
    await idbClear('mistakes');
    await idbClear('studyLog');
    await setKV('dailyChallenges', {});
    await setKV('chapterStates', {});
    await setKV('chapterTests', []);
    await setKV('chapterQuestionRotation', {});
    await setKV('chapterPracticeRotation', {});
    return true;
  }

  global.ARStorage = {
    DEFAULT_SETTINGS,
    todayKey,
    initSeedData,
    getSettings,
    saveSettings,
    getSubjects,
    saveSubjects,
    getQuestions,
    saveQuestions,
    validateQuestionObject,
    recordAttempt,
    getAllAttempts,
    getAllMistakes,
    updateMistake,
    upsertMistake,
    addStudySeconds,
    getAllStudyLogs,
    saveActiveExam,
    getActiveExam,
    clearActiveExam,
    saveMockResult,
    getAllMockResults,
    getDailyChallengeState,
    saveDailyChallengeState,
    getAllDailyChallenges,
    getAllChapterStates,
    getChapterState,
    saveChapterState,
    getChapterTestResults,
    getChapterQuestionRotation,
    saveChapterQuestionRotation,
    getChapterPracticeRotation,
    saveChapterPracticeRotation,
    saveChapterTestResult,
    verifyParentPin,
    getParentAuthMeta,
    changeParentPin,
    flushSyncQueue,
    getSyncStatus,
    exportFullBackup,
    importFullBackup,
    resetStudentProgress,
    getKV,
    setKV
  };
})(window);
