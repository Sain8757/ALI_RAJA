/* =========================================================
   ALI RAJA | storage.js
   Hybrid Cloud + IndexedDB Persistence Engine:
   - IndexedDB v2 with automatic Safari Private Mode fallback
   - Stores downloaded AI notes, chapter vocabulary, frozen exams
   - Idempotent offline syncQueue -> /api/sync when online
   - Preserves all 10 sections, 110 chapters, and student progress
   ========================================================= */

(function (global) {
  'use strict';

  const DB_NAME = 'ali_raja_jmi_2027';
  const DB_VERSION = 3;
  const QUESTION_BANK_VERSION = '2.3.0';
  const EXAM_BACKUP_KEY = 'ar_active_exam_backup_v2';
  const LS_FALLBACK_PREFIX = 'ar_ls_fallback_';

  const DEFAULT_SETTINGS = {
    studentName: 'Ali Raja',
    examTitle: 'JMI Class 9 Entrance 2027',
    dailyQuestionGoal: 20,
    dailyMinutesGoal: 45,
    examTotalQuestions: 100,
    examDurationMinutes: 120,
    marksPerQuestion: 1,
    negativeMarking: false,
    negativeMarkValue: 0,
    excessiveTimeThresholdSec: 105,
    notesMinMinutes: 35,
    vocabSecPerWord: 60,
    ncertMinMinutes: 30,
    rewardStars: 0,
    latestRewardNote: '',
    latestRewardAt: null
  };

  let dbPromise = null;
  let memoryFallback = {};
  let usingFallback = false;
  const pendingRemoteSaves = new Set();
  let instantSyncTimer = null;
  const CH_STATE_LS_BACKUP_KEY = 'ar_chapter_states_backup_v1';
  const LARGE_KV_KEYS = new Set(['questions', 'subjects', 'pyqPapers', 'chapterTests', 'dailyChapterExams', 'chapterPracticeRotation']);

  function trackRemoteSave(promise) {
    if (!promise || typeof promise.then !== 'function') return promise;
    pendingRemoteSaves.add(promise);
    Promise.resolve(promise).finally(() => pendingRemoteSaves.delete(promise));
    return promise;
  }

  function scheduleInstantSync(delayMs = 450) {
    if (!navigator.onLine || !global.ARApi?.getCsrfToken?.()) return;
    if (global.ARAuth && !global.ARAuth.isStudent()) return;
    if (instantSyncTimer) global.clearTimeout(instantSyncTimer);
    instantSyncTimer = global.setTimeout(() => {
      instantSyncTimer = null;
      flushSyncQueue().catch(() => {});
    }, delayMs);
  }

  function keyPropFor(storeName) {
    if (storeName === 'kv') return 'key';
    if (storeName === 'mistakes') return 'questionId';
    if (storeName === 'studyLog') return 'dateKey';
    if (storeName === 'aiNotes') return 'chapterId';
    if (storeName === 'vocabulary') return 'wordId';
    return 'id';
  }

  function lsReadStore(storeName) {
    const mem = memoryFallback[storeName];
    if (mem && Object.keys(mem).length > 0) return mem;
    if (!usingFallback) return memoryFallback[storeName] || {};
    try {
      const raw = global.localStorage.getItem(LS_FALLBACK_PREFIX + storeName);
      if (raw) {
        const parsed = JSON.parse(raw);
        memoryFallback[storeName] = parsed;
        return parsed;
      }
    } catch (_err) {}
    return memoryFallback[storeName] || {};
  }

  function lsWriteStore(storeName, map) {
    memoryFallback[storeName] = map;
    if (!usingFallback) return;
    try {
      let toSave = map;
      if (storeName === 'kv' && map && typeof map === 'object') {
        toSave = {};
        for (const [k, v] of Object.entries(map)) {
          if (!LARGE_KV_KEYS.has(k) && !String(k).startsWith('pdfAnnot:')) {
            toSave[k] = v;
          }
        }
      }
      global.localStorage.setItem(LS_FALLBACK_PREFIX + storeName, JSON.stringify(toSave));
    } catch (_err) {}
  }

  function mirrorWrite(storeName, value) {
    const kp = keyPropFor(storeName);
    if (!memoryFallback[storeName]) memoryFallback[storeName] = {};
    memoryFallback[storeName][value[kp]] = value;
    if (usingFallback) lsWriteStore(storeName, memoryFallback[storeName]);
  }

  function mirrorDelete(storeName, key) {
    if (memoryFallback[storeName]) delete memoryFallback[storeName][key];
    if (usingFallback) lsWriteStore(storeName, memoryFallback[storeName] || {});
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
          if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv', { keyPath: 'key' });
          if (!db.objectStoreNames.contains('attempts')) {
            const st = db.createObjectStore('attempts', { keyPath: 'id' });
            st.createIndex('byDate', 'dateKey', { unique: false });
            st.createIndex('byChapter', 'chapter', { unique: false });
          }
          if (!db.objectStoreNames.contains('mockExams')) {
            const st = db.createObjectStore('mockExams', { keyPath: 'id' });
            st.createIndex('bySubmittedAt', 'submittedAt', { unique: false });
          }
          if (!db.objectStoreNames.contains('mistakes')) db.createObjectStore('mistakes', { keyPath: 'questionId' });
          if (!db.objectStoreNames.contains('studyLog')) db.createObjectStore('studyLog', { keyPath: 'dateKey' });
          if (!db.objectStoreNames.contains('syncQueue')) db.createObjectStore('syncQueue', { keyPath: 'id' });
          if (!db.objectStoreNames.contains('aiNotes')) db.createObjectStore('aiNotes', { keyPath: 'chapterId' });
          if (!db.objectStoreNames.contains('vocabulary')) {
            const st = db.createObjectStore('vocabulary', { keyPath: 'wordId' });
            st.createIndex('byChapter', 'chapterId', { unique: false });
          }
          if (!db.objectStoreNames.contains('chapterPdfs')) {
            db.createObjectStore('chapterPdfs', { keyPath: 'chapterId' });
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
    if (!db || usingFallback) return lsReadStore(storeName)[key] || null;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(storeName, 'readonly');
        const req = tx.objectStore(storeName).get(key);
        req.onsuccess = () => resolve(req.result || lsReadStore(storeName)[key] || null);
        req.onerror = () => { activateFallback(); resolve(lsReadStore(storeName)[key] || null); };
      } catch (_err) {
        activateFallback();
        resolve(lsReadStore(storeName)[key] || null);
      }
    });
  }

  async function idbPut(storeName, value) {
    mirrorWrite(storeName, value);
    const db = await openDB();
    if (!db || usingFallback) return value;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(storeName, 'readwrite');
        tx.objectStore(storeName).put(value);
        tx.oncomplete = () => resolve(value);
        tx.onerror = () => { activateFallback(); resolve(value); };
        tx.onabort = () => { activateFallback(); resolve(value); };
      } catch (_err) {
        activateFallback();
        resolve(value);
      }
    });
  }

  async function idbPutMany(storeName, items, { clearFirst = false } = {}) {
    const list = Array.isArray(items) ? items : [];
    if (clearFirst) {
      lsWriteStore(storeName, {});
    }
    if (!memoryFallback[storeName]) memoryFallback[storeName] = {};
    const kp = keyPropFor(storeName);
    for (const item of list) {
      if (item && item[kp] !== undefined) memoryFallback[storeName][item[kp]] = item;
    }
    if (usingFallback) lsWriteStore(storeName, memoryFallback[storeName]);
    const db = await openDB();
    if (!db || usingFallback) return list;
    if (list.length === 0 && !clearFirst) return list;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(storeName, 'readwrite');
        const store = tx.objectStore(storeName);
        if (clearFirst) store.clear();
        for (const item of list) {
          if (item && item[kp] !== undefined) store.put(item);
        }
        tx.oncomplete = () => resolve(list);
        tx.onerror = () => { activateFallback(); resolve(list); };
        tx.onabort = () => { activateFallback(); resolve(list); };
      } catch (_err) {
        activateFallback();
        resolve(list);
      }
    });
  }

  async function idbGetAll(storeName) {
    const db = await openDB();
    if (!db || usingFallback) return Object.values(lsReadStore(storeName));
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
        req.onerror = () => { activateFallback(); resolve(Object.values(lsReadStore(storeName))); };
      } catch (_err) {
        activateFallback();
        resolve(Object.values(lsReadStore(storeName)));
      }
    });
  }

  async function idbClear(storeName) {
    lsWriteStore(storeName, {});
    const db = await openDB();
    if (!db || usingFallback) return true;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(storeName, 'readwrite');
        tx.objectStore(storeName).clear();
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => { activateFallback(); resolve(true); };
      } catch (_err) {
        activateFallback();
        resolve(true);
      }
    });
  }

  async function saveVocabTestResult(entry) {
    const rec = {
      id: entry.id || `vth_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      quizMode: entry.quizMode || 'quick',
      quizTitle: entry.quizTitle || 'Quick Vocab Test',
      chapterId: entry.chapterId || null,
      chapterTitle: entry.chapterTitle || '',
      total: Number(entry.total || 0),
      correct: Number(entry.correct || 0),
      wrongCount: Number(entry.wrongCount || 0),
      accuracy: Number(entry.accuracy || 0),
      wrongWords: Array.isArray(entry.wrongWords) ? entry.wrongWords.slice(0, 30) : [],
      submittedAt: Number(entry.submittedAt || Date.now()),
      dateKey: entry.dateKey || todayKey()
    };
    const existing = (await getKV('vocabTestHistory', [])) || [];
    const next = [rec, ...existing.filter((x) => x && x.id !== rec.id)].slice(0, 50);
    await setKV('vocabTestHistory', next);
    if (navigator.onLine && global.ARApi?.saveVocabTestHistory && global.ARAuth?.isStudent?.()) {
      trackRemoteSave(global.ARApi.saveVocabTestHistory(rec).catch(() => {}));
    }
    return rec;
  }

  async function getVocabTestHistory() {
    const list = (await getKV('vocabTestHistory', [])) || [];
    return [...list].sort((a, b) => (b.submittedAt || 0) - (a.submittedAt || 0));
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
    const d = new Date(date);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function validateQuestionObject(raw, validSubjectIds, validChapterIds) {
    const errors = [];
    if (!raw || typeof raw !== 'object') return { valid: false, errors: ['Question entry must be an object.'] };
    const questionText = String(raw.question || '').trim();
    if (questionText.length < 4) errors.push('Question text is missing or too short.');
    if (!Array.isArray(raw.options) || raw.options.length !== 4) {
      errors.push('Exactly 4 answer options are required.');
    } else if (raw.options.some((opt) => typeof opt !== 'string' || !opt.trim())) {
      errors.push('All 4 options must be non-empty text.');
    }

    let correctIndex = Number.isInteger(raw.correctIndex) ? raw.correctIndex : -1;
    if ((correctIndex < 0 || correctIndex > 3) && typeof raw.correctAnswer === 'string') {
      const trimmed = raw.correctAnswer.trim();
      const letterMap = { A: 0, B: 1, C: 2, D: 3 };
      if (Object.prototype.hasOwnProperty.call(letterMap, trimmed.toUpperCase())) {
        correctIndex = letterMap[trimmed.toUpperCase()];
      } else if (Array.isArray(raw.options)) {
        correctIndex = raw.options.findIndex((o) => String(o).trim() === trimmed);
      }
    }
    if (correctIndex < 0 || correctIndex > 3) errors.push('Valid correctIndex (0-3) is required.');

    const subject = String(raw.subject || raw.subjectId || '').trim();
    if (!subject || (validSubjectIds && !validSubjectIds.has(subject))) errors.push(`Unknown subject: "${subject}".`);
    const chapter = String(raw.chapter || raw.chapterId || '').trim();
    if (!chapter || (validChapterIds && !validChapterIds.has(chapter))) errors.push(`Unknown chapter: "${chapter}".`);

    const diffRaw = String(raw.difficulty || 'Moderate');
    const difficulty = diffRaw === 'Hard' || diffRaw === 'Difficult' ? 'Hard' : (diffRaw === 'Easy' ? 'Easy' : 'Moderate');

    return {
      valid: errors.length === 0,
      errors,
      question: {
        id: String(raw.id || `q-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`).trim(),
        subject,
        chapter,
        subjectId: subject,
        chapterId: chapter,
        topic: String(raw.topic || 'General Topic').trim(),
        difficulty,
        type: raw.type || 'conceptual',
        question: questionText,
        options: Array.isArray(raw.options) ? raw.options.map((o) => String(o).trim()) : [],
        correctIndex,
        explanation: String(raw.explanation || 'Review the chapter concept notes for this topic.').trim(),
        concept: String(raw.concept || '').trim(),
        source: String(raw.source || 'Verified Syllabus Bank').trim()
      }
    };
  }

  async function initSeedData() {
    await openDB();
    const existingSettings = await getKV('settings');
    if (!existingSettings) await setKV('settings', { ...DEFAULT_SETTINGS });

    let subjectsData = await getKV('subjects');
    const needsMasterUpgrade = !subjectsData || !Array.isArray(subjectsData.subjects) || subjectsData.subjects.length < 10;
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
    const savedVer = await getKV('questionBankVersion');
    if (!Array.isArray(questionsData) || questionsData.length === 0 || savedVer !== QUESTION_BANK_VERSION) {
      try {
        const res = await fetch('data/questions.json');
        if (res.ok) {
          const parsed = await res.json();
          const seedQuestions = Array.isArray(parsed.questions) ? parsed.questions : [];
          if (!Array.isArray(questionsData) || questionsData.length === 0) {
            questionsData = seedQuestions;
          } else {
            const seedById = new Map(seedQuestions.map((q) => [q.id, q]));
            const merged = new Map(seedQuestions.map((q) => [q.id, q]));
            for (const q of questionsData) {
              if (!seedById.has(q.id)) merged.set(q.id, q);
            }
            questionsData = Array.from(merged.values());
          }
          await setKV('questions', questionsData);
          await setKV('questionBankVersion', QUESTION_BANK_VERSION);
        }
      } catch (_err) {
        if (!Array.isArray(questionsData)) await setKV('questions', []);
      }
    }

    return {
      settings: await getSettings(),
      subjects: await getSubjects(),
      questions: await getQuestions()
    };
  }

  /**
   * Pull cloud state from MongoDB Atlas and merge safely into IndexedDB.
   */
  async function syncChaptersFromServer() {
    if (!navigator.onLine || !global.ARApi?.fetchChaptersOnly || !global.ARApi?.getCsrfToken?.()) return false;
    try {
      const chRes = await global.ARApi.fetchChaptersOnly();
      if (chRes && chRes.ok && Array.isArray(chRes.subjects) && chRes.subjects.length >= 10) {
        const existingMeta = (await getKV('subjects', { meta: {} })).meta || {};
        await setKV('subjects', { meta: existingMeta, subjects: chRes.subjects });
        return true;
      }
    } catch (err) {
      lastHydrateError = err?.message || 'Chapters sync failed';
    }
    return false;
  }

  let lastHydrateError = null;

  async function mergeRemoteChapterStates(remoteStates, queueItems = []) {
    if (!remoteStates) return;
    const localStates = await getAllChapterStates();
    const pendingChSet = new Set(
      (queueItems || [])
        .filter((q) => !q.synced && q.type === 'chapter_state' && q.payload?.chapterId)
        .map((q) => q.payload.chapterId)
    );
    const mergedStates = {};
    const allIds = new Set([...Object.keys(localStates), ...Object.keys(remoteStates)]);
    for (const chId of allIds) {
      const loc = localStates[chId] || null;
      const rem = remoteStates[chId] || null;
      if (!loc) {
        mergedStates[chId] = rem;
      } else if (!rem) {
        mergedStates[chId] = loc;
      } else if (Number(rem.parentUpdatedAt || 0) > Number(loc.parentUpdatedAt || 0)) {
        // Parent's explicit Book Matrix Mark/Unmark overrides older student flags
        mergedStates[chId] = {
          ...loc,
          ...rem,
          notesTimeSec: Math.max(Number(loc.notesTimeSec || 0), Number(rem.notesTimeSec || 0)),
          vocabTimeSec: Math.max(Number(loc.vocabTimeSec || 0), Number(rem.vocabTimeSec || 0)),
          ncertTimeSec: Math.max(Number(loc.ncertTimeSec || 0), Number(rem.ncertTimeSec || 0)),
          videoTimeSec: Math.max(Number(loc.videoTimeSec || 0), Number(rem.videoTimeSec || 0)),
          conceptTimeSec: Math.max(Number(loc.conceptTimeSec || 0), Number(rem.conceptTimeSec || 0))
        };
      } else if (pendingChSet.has(chId) || Number(loc.updatedAt || 0) > Number(rem.updatedAt || 0)) {
        mergedStates[chId] = { ...rem, ...loc };
      } else {
        mergedStates[chId] = { ...loc, ...rem };
      }
    }
    await setKV('chapterStates', mergedStates);
    try { global.localStorage?.setItem(CH_STATE_LS_BACKUP_KEY, JSON.stringify(mergedStates)); } catch (_e) {}
  }

  async function purgeDeletedExamAttemptsLocally(deletedIds = []) {
    if (!Array.isArray(deletedIds) || deletedIds.length === 0) return;
    const delSet = new Set(deletedIds.map((x) => String(x || '')).filter(Boolean));
    if (delSet.size === 0) return;
    try {
      const mocks = await idbGetAll('mockExams');
      for (const m of mocks || []) {
        const mid = String(m?.id || m?.attemptId || '');
        if (mid && delSet.has(mid)) await idbDelete('mockExams', m.id);
      }
      const ctests = (await getKV('chapterTests', [])) || [];
      const nextCtests = ctests.filter((x) => !delSet.has(String(x?.id || x?.attemptId || '')));
      if (nextCtests.length !== ctests.length) await setKV('chapterTests', nextCtests);

      const daily = (await getKV('dailyChapterExams', [])) || [];
      const nextDaily = daily.filter((x) => !delSet.has(String(x?.id || x?.attemptId || '')));
      if (nextDaily.length !== daily.length) await setKV('dailyChapterExams', nextDaily);
    } catch (_err) {}
  }

  async function applyLiveDeltaFields(data, queueItems = []) {
    if (data.settings) {
      await setKV('settings', { ...DEFAULT_SETTINGS, ...data.settings });
      if (Array.isArray(data.settings.deletedExamAttemptIds) && data.settings.deletedExamAttemptIds.length > 0) {
        await purgeDeletedExamAttemptsLocally(data.settings.deletedExamAttemptIds);
      }
    }
    if (data.chapterStates) {
      await mergeRemoteChapterStates(data.chapterStates, queueItems);
    }
    if (data.geminiLocks && typeof data.geminiLocks === 'object') {
      const localLocks = (await getKV('geminiLocks', {})) || {};
      await setKV('geminiLocks', { ...localLocks, ...data.geminiLocks });
    }
    if (data.studyPlan !== undefined) await setKV('studyPlan', data.studyPlan || null);
    if (data.dailyMission && data.dailyMission.dateKey && data.dailyMission.chapters) {
      await setKV('dailyMissionLock', data.dailyMission);
    } else if (data.settings?.parentTrackOverrides || data.studyPlan) {
      // Force recompute on next render from fresh server overrides/studyPlan instead of stale local lock
      await setKV('dailyMissionLock', {});
    }
    if (Array.isArray(data.parentAssignedTests)) {
      const pendingAssignedIds = new Set(
        (queueItems || [])
          .filter((q) => !q.synced && q.type === 'exam_attempt' && q.payload?.examType === 'parent_assigned_test' && q.payload?.assignedTestId)
          .map((q) => q.payload.assignedTestId)
      );
      const syncedAssigned = pendingAssignedIds.size > 0
        ? data.parentAssignedTests.map((t) => (t && pendingAssignedIds.has(t.testId) ? { ...t, status: 'completed' } : t))
        : data.parentAssignedTests;
      await setKV('parentAssignedTests', syncedAssigned);
    }
    if (data.syncPulse && typeof data.syncPulse === 'object') await setKV('syncPulse', data.syncPulse);
  }

  async function hydrateLiveDelta() {
    if (!navigator.onLine || !global.ARApi?.fetchLiveDelta || !global.ARApi?.getCsrfToken?.()) return false;
    try {
      await Promise.allSettled(Array.from(pendingRemoteSaves));
      const data = await global.ARApi.fetchLiveDelta();
      if (!data || !data.ok) return false;
      const queueItems = await idbGetAll('syncQueue');
      await applyLiveDeltaFields(data, queueItems);
      await setKV('lastSyncedAt', Date.now());
      return true;
    } catch (_err) {
      return false;
    }
  }

  async function applyParentActionLocally(payload = {}) {
    if (!payload || typeof payload !== 'object') return false;
    try {
      if (payload.settings) {
        await setKV('settings', { ...DEFAULT_SETTINGS, ...payload.settings });
      }
      if (payload.studyPlan !== undefined) {
        await setKV('studyPlan', payload.studyPlan || null);
      }
      const locksToMerge = [];
      if (payload.lock && payload.lock.scope) locksToMerge.push(payload.lock);
      if (Array.isArray(payload.unlockedGeminiLocks)) locksToMerge.push(...payload.unlockedGeminiLocks);
      if (locksToMerge.length > 0) {
        const localLocks = (await getKV('geminiLocks', {})) || {};
        const nextLocks = { ...localLocks };
        for (const lk of locksToMerge) {
          if (lk && lk.scope) nextLocks[lk.scope] = lk;
        }
        await setKV('geminiLocks', nextLocks);
      }
      return true;
    } catch (_err) {
      return false;
    }
  }

  async function applyContentPackData(data, queueItems = []) {
    if (!data || !data.ok) return false;
    if (Array.isArray(data.questions) && data.questions.length > 0) {
      await setKV('questions', data.questions);
    }
    if (Array.isArray(data.aiNotes)) {
      const validNotes = data.aiNotes
        .filter((note) => note && note.chapterId)
        .map((note) => ({ ...note, downloadedOffline: true }));
      await idbPutMany('aiNotes', validNotes, { clearFirst: true });
    }
    if (Array.isArray(data.mathConceptGuides)) {
      const guideMap = {};
      for (const g of data.mathConceptGuides) {
        if (g && g.chapterId) guideMap[g.chapterId] = g;
      }
      await setKV('mathConceptGuides', guideMap);
    }
    if (Array.isArray(data.vocabulary)) {
      const localWords = await idbGetAll('vocabulary');
      const localDictWords = (localWords || []).filter((w) => w && String(w.wordId || '').startsWith('dict_'));
      const serverWordIds = new Set(data.vocabulary.map((w) => w && w.wordId).filter(Boolean));
      const mergedVocab = [
        ...localDictWords.filter((lw) => !serverWordIds.has(lw.wordId)),
        ...data.vocabulary.filter((w) => w && w.wordId)
      ];
      const pendingVocabFlags = (queueItems || []).filter((q) => !q.synced && q.type === 'vocab_flag' && q.payload?.wordId && q.payload?.field);
      if (pendingVocabFlags.length > 0) {
        const vocabMap = new Map(mergedVocab.map((w) => [w.wordId, w]));
        const uid = global.ARAuth?.getCurrentUser?.()?.userId || 'ali.raja';
        for (const evt of pendingVocabFlags) {
          const p = evt.payload;
          const w = vocabMap.get(p.wordId);
          if (!w || !['savedByUsers', 'favouriteByUsers', 'masteredByUsers'].includes(p.field)) continue;
          const arr = Array.isArray(w[p.field]) ? [...w[p.field]] : [];
          const hasUid = arr.includes(uid);
          if (p.active && !hasUid) arr.push(uid);
          else if (!p.active && hasUid) arr.splice(arr.indexOf(uid), 1);
          vocabMap.set(p.wordId, { ...w, [p.field]: arr });
        }
        await idbPutMany('vocabulary', Array.from(vocabMap.values()), { clearFirst: true });
      } else {
        await idbPutMany('vocabulary', mergedVocab, { clearFirst: true });
      }
    }
    return true;
  }

  async function hydrateContentPackInBackground() {
    if (!navigator.onLine || !global.ARApi?.fetchContentPack || !global.ARApi?.getCsrfToken?.()) return false;
    try {
      const pack = await global.ARApi.fetchContentPack();
      if (!pack || !pack.ok) return false;
      const queueItems = await idbGetAll('syncQueue');
      await applyContentPackData(pack, queueItems);
      return true;
    } catch (_err) {
      return false;
    }
  }

  async function hydrateFastFirst() {
    if (!navigator.onLine || !global.ARApi?.fetchBootstrapLite || !global.ARApi?.getCsrfToken?.()) {
      return hydrateFromServer();
    }
    lastHydrateError = null;
    try {
      await Promise.allSettled(Array.from(pendingRemoteSaves));
      const data = await global.ARApi.fetchBootstrapLite();
      if (!data || !data.ok) return hydrateFromServer();

      if (Array.isArray(data.subjects) && data.subjects.length >= 10) {
        const existingMeta = (await getKV('subjects', { meta: {} })).meta || {};
        await setKV('subjects', { meta: existingMeta, subjects: data.subjects });
      }
      const queueItems = await idbGetAll('syncQueue');
      await applyLiveDeltaFields(data, queueItems);
      if (Array.isArray(data.mistakes)) {
        await idbPutMany('mistakes', data.mistakes.filter((m) => m && m.questionId));
      }
      if (Array.isArray(data.practiceAttempts)) {
        await idbPutMany('attempts', data.practiceAttempts.filter((pa) => pa && pa.id));
      }
      if (Array.isArray(data.studyLogs)) {
        await idbPutMany('studyLog', data.studyLogs.filter((log) => log && log.dateKey));
      }
      if (Array.isArray(data.examAttempts)) {
        const mocks = [];
        const ctestsMap = new Map();
        const dailyMap = new Map();
        for (const att of data.examAttempts) {
          const id = att.attemptId || att.id;
          if (!id) continue;
          const normalized = { ...att, id, syncStatus: 'synced' };
          if (att.examType === 'mock_exam') mocks.push(normalized);
          else if (att.examType === 'daily_chapter') dailyMap.set(id, normalized);
          else ctestsMap.set(id, normalized);
        }
        if (mocks.length > 0) await idbPutMany('mockExams', mocks);
        if (ctestsMap.size > 0) await setKV('chapterTests', Array.from(ctestsMap.values()));
        if (dailyMap.size > 0) await setKV('dailyChapterExams', Array.from(dailyMap.values()));
      }
      if (Array.isArray(data.vocabTestHistory)) await setKV('vocabTestHistory', data.vocabTestHistory);
      if (Array.isArray(data.achievements)) await setKV('achievements', data.achievements);
      if (Array.isArray(data.pyqPapers)) await setKV('pyqPapers', data.pyqPapers);
      await setKV('lastSyncedAt', Date.now());
      return true;
    } catch (_err) {
      return hydrateFromServer();
    }
  }
  async function hydrateFromServer() {
    if (!navigator.onLine || !global.ARApi || !global.ARApi.getCsrfToken()) return false;
    lastHydrateError = null;
    try {
      await Promise.allSettled(Array.from(pendingRemoteSaves));
      let data = null;
      try {
        data = await global.ARApi.fetchBootstrapData();
      } catch (fullErr) {
        // Fallback to lite bootstrap (all student progress/attempts/settings/subjects without heavy AI notes/questions)
        if (global.ARApi.fetchBootstrapLite) {
          data = await global.ARApi.fetchBootstrapLite();
        } else {
          throw fullErr;
        }
      }
      if (!data || !data.ok) return false;

      if (Array.isArray(data.subjects) && data.subjects.length >= 10) {
        const existingMeta = (await getKV('subjects', { meta: {} })).meta || {};
        await setKV('subjects', { meta: existingMeta, subjects: data.subjects });
      }
      if (Array.isArray(data.questions) && data.questions.length > 0) {
        await setKV('questions', data.questions);
      }
      const queueItems = await idbGetAll('syncQueue');
      await applyLiveDeltaFields(data, queueItems);
      if (Array.isArray(data.mistakes)) {
        const pendingMistakeUpdates = (queueItems || []).filter((q) => !q.synced && q.type === 'mistake_update' && q.payload?.questionId);
        const validMistakes = data.mistakes.filter((m) => m && m.questionId);
        if (pendingMistakeUpdates.length > 0) {
          const byQId = new Map(validMistakes.map((m) => [m.questionId, m]));
          for (const evt of pendingMistakeUpdates) {
            const p = evt.payload;
            const cur = byQId.get(p.questionId);
            if (!cur) continue;
            const prevHist = Array.isArray(cur.revisionHistory) ? cur.revisionHistory : [];
            const nextHist = p.historyEntry ? [...prevHist, p.historyEntry].slice(-20) : prevHist;
            byQId.set(p.questionId, {
              ...cur,
              revised: typeof p.revised === 'boolean' ? p.revised : cur.revised,
              revisedAt: typeof p.revised === 'boolean' ? (p.revised ? Number(p.revisedAt || Date.now()) : null) : cur.revisedAt,
              revisedSuccessCount: Math.max(Number(cur.revisedSuccessCount || 0), Number(p.revisedSuccessCount || 0)),
              ...(p.aiRemediation ? { aiRemediation: p.aiRemediation } : {}),
              revisionHistory: nextHist
            });
          }
          await idbPutMany('mistakes', Array.from(byQId.values()));
        } else {
          await idbPutMany('mistakes', validMistakes);
        }
      }
      if (Array.isArray(data.practiceAttempts)) {
        const validAttempts = data.practiceAttempts.filter((pa) => pa && pa.id);
        await idbPutMany('attempts', validAttempts);
      }
      if (Array.isArray(data.studyLogs)) {
        const validLogs = data.studyLogs.filter((log) => log && log.dateKey);
        await idbPutMany('studyLog', validLogs);
      }
      if (Array.isArray(data.examAttempts)) {
        const mocks = [];
        const ctestsMap = new Map();
        const dailyMap = new Map();
        const seenIds = new Set();

        const localCtests = (await getKV('chapterTests', [])) || [];
        for (const x of localCtests) {
          if (x && x.id) ctestsMap.set(x.id, x);
        }
        const localDaily = (await getKV('dailyChapterExams', [])) || [];
        for (const x of localDaily) {
          if (x && x.id) dailyMap.set(x.id, x);
        }

        for (const att of data.examAttempts) {
          const id = att.attemptId || att.id;
          if (!id) continue;
          seenIds.add(id);
          const normalized = { ...att, id, syncStatus: 'synced' };
          if (att.examType === 'mock_exam') {
            mocks.push(normalized);
          } else if (att.examType === 'daily_chapter') {
            dailyMap.set(id, normalized);
          } else {
            ctestsMap.set(id, normalized);
          }
        }
        if (mocks.length > 0) await idbPutMany('mockExams', mocks);
        if (ctestsMap.size > 0) await setKV('chapterTests', Array.from(ctestsMap.values()));
        if (dailyMap.size > 0) await setKV('dailyChapterExams', Array.from(dailyMap.values()));
      }
      if (Array.isArray(data.aiNotes)) {
        const validNotes = data.aiNotes
          .filter((note) => note && note.chapterId)
          .map((note) => ({ ...note, downloadedOffline: true }));
        await idbPutMany('aiNotes', validNotes, { clearFirst: true });
      }
      if (Array.isArray(data.mathConceptGuides)) {
        const guideMap = {};
        for (const g of data.mathConceptGuides) {
          if (g && g.chapterId) guideMap[g.chapterId] = g;
        }
        await setKV('mathConceptGuides', guideMap);
      }
      if (Array.isArray(data.vocabulary)) {
        const localWords = await idbGetAll('vocabulary');
        const localDictWords = (localWords || []).filter((w) => w && String(w.wordId || '').startsWith('dict_'));
        const serverWordIds = new Set(data.vocabulary.map((w) => w && w.wordId).filter(Boolean));
        const mergedVocab = [
          ...localDictWords.filter((lw) => !serverWordIds.has(lw.wordId)),
          ...data.vocabulary.filter((w) => w && w.wordId)
        ];
        const pendingVocabFlags = (queueItems || []).filter((q) => !q.synced && q.type === 'vocab_flag' && q.payload?.wordId && q.payload?.field);
        if (pendingVocabFlags.length > 0) {
          const vocabMap = new Map(mergedVocab.map((w) => [w.wordId, w]));
          const uid = global.ARAuth?.getCurrentUser?.()?.userId || 'ali.raja';
          for (const evt of pendingVocabFlags) {
            const p = evt.payload;
            const w = vocabMap.get(p.wordId);
            if (!w || !['savedByUsers', 'favouriteByUsers', 'masteredByUsers'].includes(p.field)) continue;
            const arr = Array.isArray(w[p.field]) ? [...w[p.field]] : [];
            const hasUid = arr.includes(uid);
            if (p.active && !hasUid) arr.push(uid);
            else if (!p.active && hasUid) arr.splice(arr.indexOf(uid), 1);
            vocabMap.set(p.wordId, { ...w, [p.field]: arr });
          }
          await idbPutMany('vocabulary', Array.from(vocabMap.values()), { clearFirst: true });
        } else {
          await idbPutMany('vocabulary', mergedVocab, { clearFirst: true });
        }
      }
      if (Array.isArray(data.vocabTestHistory)) await setKV('vocabTestHistory', data.vocabTestHistory);
      if (Array.isArray(data.achievements)) await setKV('achievements', data.achievements);
      if (Array.isArray(data.pyqPapers)) await setKV('pyqPapers', data.pyqPapers);

      await setKV('lastSyncedAt', Date.now());
      return true;
    } catch (err) {
      lastHydrateError = err?.message || 'Bootstrap sync failed';
      try {
        if (global.ARApi?.fetchChaptersOnly) {
          const chRes = await global.ARApi.fetchChaptersOnly();
          if (chRes && chRes.ok && Array.isArray(chRes.subjects) && chRes.subjects.length >= 10) {
            const existingMeta = (await getKV('subjects', { meta: {} })).meta || {};
            await setKV('subjects', { meta: existingMeta, subjects: chRes.subjects });
          }
        }
      } catch (_fallbackErr) {}
      return false;
    }
  }

  async function getSettings() {
    const saved = await getKV('settings', {});
    return { ...DEFAULT_SETTINGS, ...saved, negativeMarking: false, negativeMarkValue: 0 };
  }

  async function saveSettings(partial) {
    const current = await getSettings();
    const updated = { ...current, ...partial };
    await setKV('settings', updated);
    return updated;
  }

  async function getSubjects() {
    const data = await getKV('subjects', { meta: {}, subjects: [] });
    return data && Array.isArray(data.subjects) ? data.subjects : [];
  }

  async function saveSubjects(subjects) {
    const existing = await getKV('subjects', { meta: {} });
    await setKV('subjects', { meta: { ...(existing.meta || {}), lastUpdated: todayKey() }, subjects });
    return subjects;
  }

  async function getQuestions() {
    const list = await getKV('questions', []);
    return Array.isArray(list) ? list : [];
  }

  async function saveQuestions(questions) {
    await setKV('questions', questions);
    return questions;
  }

  async function mergeQuestions(newQuestions) {
    const existing = await getQuestions();
    const map = new Map(existing.map((q) => [q.id, q]));
    for (const q of newQuestions) map.set(q.id, q);
    const merged = Array.from(map.values());
    await setKV('questions', merged);
    return merged;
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
      dateKey: attempt.dateKey || todayKey(),
      questionSnapshot: attempt.questionSnapshot || null
    };
    await idbPut('attempts', entry);
    await addStudySeconds(Math.max(15, entry.timeSpentSec || 25), entry.dateKey, 1);

    if (!entry.isCorrect && attempt.questionSnapshot) {
      await upsertMistake(attempt.questionSnapshot, entry.selectedIndex, entry.dateKey, {
        sourceMode: entry.mode || 'practice',
        sourceTitle: attempt.questionSnapshot.sourceTitle || ''
      });
    } else if (entry.isCorrect && entry.questionId) {
      // Automatically mark an existing mistake as revised when student retries and answers it correctly
      try {
        const existingMistake = await idbGet('mistakes', entry.questionId);
        if (existingMistake && !existingMistake.revised) {
          await updateMistake(entry.questionId, {
            revised: true,
            revisedAt: Date.now(),
            lastAttemptDate: entry.dateKey,
            lastAttemptAt: Date.now(),
            revisedSuccessCount: (Number(existingMistake.revisedSuccessCount) || 0) + 1
          });
        }
      } catch (_err) {}
    }

    await enqueueSync('practice_attempt', entry);
    return entry;
  }

  async function getAllAttempts() {
    const all = await idbGetAll('attempts');
    return all.sort((a, b) => (a.timestamp || 0) - (b.timestamp || 0));
  }

  async function upsertMistake(question, selectedIndex, dateKey = todayKey(), meta = {}) {
    const qId = question.id || question.questionId;
    if (!qId) return null;
    const existing = await idbGet('mistakes', qId);
    const prevHist = Array.isArray(existing?.revisionHistory) ? existing.revisionHistory : [];
    const nowMs = Date.now();
    const sourceMode = meta.sourceMode || question.sourceMode || existing?.sourceMode || 'practice';
    const sourceTitle = meta.sourceTitle || question.sourceTitle || existing?.sourceTitle || '';
    const historyEntry = {
      action: 'missed',
      sourceMode,
      title: sourceTitle,
      selectedIndex,
      detail: meta.detail || '',
      at: nowMs,
      dateKey
    };
    const subId = question.subject || question.subjectId || (String(sourceMode).startsWith('vocab') ? 'vocab' : (existing?.subject || 'general'));
    const chId = question.chapter || question.chapterId || existing?.chapter || 'general';
    const entry = {
      questionId: qId,
      subject: subId,
      chapter: chId,
      topic: question.topic || existing?.topic || 'General Topic',
      difficulty: question.difficulty || existing?.difficulty || 'Moderate',
      question: question.question,
      options: Array.isArray(question.options) ? question.options : (existing?.options || []),
      correctIndex: Number.isInteger(question.correctIndex) ? question.correctIndex : (existing?.correctIndex ?? 0),
      explanation: question.explanation || existing?.explanation || '',
      concept: question.concept || existing?.concept || '',
      lastSelectedIndex: selectedIndex,
      lastAttemptDate: dateKey,
      lastAttemptAt: nowMs,
      wrongCount: (existing ? existing.wrongCount : 0) + 1,
      revised: false,
      revisedAt: null,
      revisedSuccessCount: existing ? (existing.revisedSuccessCount || 0) : 0,
      aiRemediation: existing ? existing.aiRemediation : null,
      sourceMode,
      sourceTitle,
      sourceAttemptId: meta.attemptId || existing?.sourceAttemptId || null,
      vocabWordId: question.vocabWordId || existing?.vocabWordId || null,
      vocabWord: question.vocabWord || existing?.vocabWord || null,
      vocabQuizMode: question.vocabQuizMode || existing?.vocabQuizMode || null,
      hindiMeaning: question.hindiMeaning || existing?.hindiMeaning || null,
      englishMeaning: question.englishMeaning || existing?.englishMeaning || null,
      typedAnswer: meta.typedAnswer || question.typedAnswer || existing?.typedAnswer || null,
      revisionHistory: [...prevHist, historyEntry].slice(-20)
    };
    await idbPut('mistakes', entry);
    if (meta.syncImmediate && navigator.onLine && global.ARApi?.getCsrfToken?.() && global.ARAuth?.isStudent?.()) {
      global.ARApi.updateMistake({
        questionId: entry.questionId,
        upsertMistake: { ...entry, historyEntry }
      }).catch(() => {});
    }
    return entry;
  }

  async function getAllMistakes() {
    const list = await idbGetAll('mistakes');
    return list.sort((a, b) => (b.lastAttemptAt || 0) - (a.lastAttemptAt || 0));
  }

  async function updateMistake(questionId, updates) {
    const existing = await idbGet('mistakes', questionId);
    if (!existing) return null;
    const prevHist = Array.isArray(existing.revisionHistory) ? existing.revisionHistory : [];
    const nowMs = Date.now();
    const dKey = todayKey();
    let historyEntry = updates.historyEntry || null;
    if (!historyEntry && typeof updates.revised === 'boolean') {
      historyEntry = {
        action: updates.revised ? (updates.incrementSuccess ? 'retried_pass' : 'marked_revised') : 'reopened',
        title: updates.sourceTitle || '',
        at: nowMs,
        dateKey: dKey
      };
    } else if (!historyEntry && updates.aiRemediation) {
      historyEntry = { action: 'ai_remedy', at: nowMs, dateKey: dKey };
    }
    const nextHist = historyEntry ? [...prevHist, historyEntry].slice(-20) : prevHist;
    const revisedAt = typeof updates.revised === 'boolean'
      ? (updates.revised ? (updates.revisedAt || nowMs) : null)
      : existing.revisedAt;
    const nextRevisedSuccessCount = updates.incrementSuccess
      ? (Number(existing.revisedSuccessCount) || 0) + 1
      : (typeof updates.revisedSuccessCount === 'number' ? updates.revisedSuccessCount : (existing.revisedSuccessCount || 0));
    const next = {
      ...existing,
      ...updates,
      revisedAt,
      revisedSuccessCount: nextRevisedSuccessCount,
      revisionHistory: nextHist,
      updatedAt: nowMs
    };
    delete next.historyEntry;
    delete next.incrementSuccess;
    await idbPut('mistakes', next);

    let syncedRemote = false;
    if (navigator.onLine && global.ARApi?.getCsrfToken?.() && global.ARAuth?.isStudent?.()) {
      try {
        await global.ARApi.updateMistake({
          questionId,
          revised: next.revised,
          revisedAt: next.revisedAt,
          revisedSuccessCount: next.revisedSuccessCount,
          incrementSuccess: Boolean(updates.incrementSuccess),
          aiRemediation: updates.aiRemediation || undefined,
          historyEntry: historyEntry || undefined
        });
        syncedRemote = true;
      } catch (_err) {
        syncedRemote = false;
      }
    }
    if (!syncedRemote) {
      await enqueueSync('mistake_update', {
        questionId,
        revised: next.revised,
        revisedAt: next.revisedAt,
        revisedSuccessCount: next.revisedSuccessCount,
        aiRemediation: updates.aiRemediation || undefined,
        historyEntry: historyEntry || undefined
      });
    }
    return next;
  }

  async function addStudySeconds(seconds, dateKey = todayKey(), questionsCount = 0) {
    const existing = (await idbGet('studyLog', dateKey)) || {
      dateKey,
      seconds: 0,
      questionsPracticed: 0,
      mockTestsCompleted: 0,
      activeAppSec: 0,
      idleAppSec: 0,
      focusSec: 0,
      focusSessions: 0,
      updatedAt: Date.now()
    };
    existing.seconds += Math.max(0, Math.round(seconds));
    existing.questionsPracticed += Math.max(0, questionsCount);
    existing.updatedAt = Date.now();
    await idbPut('studyLog', existing);
    return existing;
  }

  async function recordAppActivity({ activeSec = 0, idleSec = 0, focusSec = 0, focusSessions = 0, areaSecDeltas = null, dateKey = todayKey() } = {}) {
    const existing = (await idbGet('studyLog', dateKey)) || {
      dateKey,
      seconds: 0,
      questionsPracticed: 0,
      mockTestsCompleted: 0,
      activeAppSec: 0,
      idleAppSec: 0,
      focusSec: 0,
      focusSessions: 0,
      areaSeconds: {},
      updatedAt: Date.now()
    };
    const act = Math.max(0, Math.round(Number(activeSec) || 0));
    const idl = Math.max(0, Math.round(Number(idleSec) || 0));
    const foc = Math.max(0, Math.round(Number(focusSec) || 0));
    const fs = Math.max(0, Math.round(Number(focusSessions) || 0));
    const nextAreas = { ...(existing.areaSeconds && typeof existing.areaSeconds === 'object' ? existing.areaSeconds : {}) };
    if (areaSecDeltas && typeof areaSecDeltas === 'object') {
      for (const [k, v] of Object.entries(areaSecDeltas)) {
        const clean = String(k || '').trim();
        const d = Math.max(0, Math.round(Number(v) || 0));
        if (clean && d > 0) nextAreas[clean] = Number(nextAreas[clean] || 0) + d;
      }
    }
    existing.activeAppSec = Number(existing.activeAppSec || 0) + act;
    existing.idleAppSec = Number(existing.idleAppSec || 0) + idl;
    existing.focusSec = Number(existing.focusSec || 0) + foc;
    existing.focusSessions = Number(existing.focusSessions || 0) + fs;
    existing.areaSeconds = nextAreas;
    existing.seconds = Math.max(Number(existing.seconds || 0), existing.activeAppSec);
    existing.updatedAt = Date.now();
    await idbPut('studyLog', existing);
    return existing;
  }

  async function getAllStudyLogs() {
    const logs = await idbGetAll('studyLog');
    return logs.sort((a, b) => a.dateKey.localeCompare(b.dateKey));
  }

  async function saveActiveExam(examState) {
    const compact = { ...examState };
    try {
      global.localStorage.setItem(EXAM_BACKUP_KEY, JSON.stringify(compact));
    } catch (_err) {}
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
    } catch (_err) {}
    await setKV('activeExam', null);
  }

  async function saveMockResult(report, alreadySynced = false) {
    const rec = {
      ...report,
      id: report.attemptId || report.id,
      syncStatus: alreadySynced ? 'synced' : 'local_pending'
    };
    await idbPut('mockExams', rec);
    const dateKey = todayKey(new Date(rec.submittedAt || Date.now()));
    const log = (await idbGet('studyLog', dateKey)) || {
      dateKey,
      seconds: 0,
      questionsPracticed: 0,
      mockTestsCompleted: 0,
      updatedAt: Date.now()
    };
    log.seconds += Math.max(0, Math.round(rec.timeUsedSec || 0));
    log.questionsPracticed += (rec.attemptedCount || 0);
    log.mockTestsCompleted += 1;
    log.updatedAt = Date.now();
    await idbPut('studyLog', log);

    if (Array.isArray(rec.items)) {
      for (const item of rec.items) {
        if (item.selectedIndex !== null && item.selectedIndex !== undefined && !item.isCorrect && item.questionSnapshot) {
          await upsertMistake(item.questionSnapshot, item.selectedIndex, dateKey, {
            sourceMode: rec.examType || 'mock_exam',
            sourceTitle: rec.title || 'Mock Examination',
            attemptId: rec.id
          });
        }
      }
    }

    if (!alreadySynced) {
      await enqueueSync('exam_attempt', {
        attemptId: rec.id,
        clientAttemptId: rec.clientAttemptId || rec.id,
        examType: rec.examType || 'mock_exam',
        title: rec.title,
        startedAt: rec.startedAt,
        deadlineAt: rec.deadlineAt || (rec.startedAt + (rec.durationSec || 7200) * 1000),
        submittedAt: rec.submittedAt,
        autoSubmitted: rec.autoSubmitted,
        durationSec: rec.durationSec,
        marksPerQuestion: rec.marksPerQuestion || 1,
        negativeMarking: Boolean(rec.negativeMarkingApplied),
        negativeMarkValue: rec.negativeMarkValue || 0,
        answers: rec.rawAnswers || {},
        questionTimes: rec.rawQuestionTimes || {},
        markedReview: rec.rawMarkedReview || {},
        questionsSnapshot: (rec.items || []).map((it) => it.questionSnapshot).filter(Boolean)
      });
    }
    return rec;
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

  async function enqueueSync(type, payload) {
    const entry = {
      id: `sync-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      type,
      payload,
      createdAt: Date.now(),
      synced: false
    };
    await idbPut('syncQueue', entry);
    scheduleInstantSync(450);
    return entry;
  }

  let activeFlushPromise = null;

  async function flushSyncQueue() {
    if (!navigator.onLine || !global.ARApi || !global.ARApi.getCsrfToken()) return 0;
    if (global.ARAuth && !global.ARAuth.isStudent()) return 0;
    if (activeFlushPromise) return activeFlushPromise;

    activeFlushPromise = (async () => {
      const items = await idbGetAll('syncQueue');
      const pending = items.filter((i) => !i.synced);
      if (pending.length === 0) return 0;

      // Chunk events so large exam_attempt questionSnapshots never exceed the 2MB API limit
      const batches = [];
      let curBatch = [];
      for (const evt of pending) {
        if (evt.type === 'exam_attempt') {
          if (curBatch.length > 0) {
            batches.push(curBatch);
            curBatch = [];
          }
          batches.push([evt]);
        } else {
          curBatch.push(evt);
          if (curBatch.length >= 20) {
            batches.push(curBatch);
            curBatch = [];
          }
        }
      }
      if (curBatch.length > 0) batches.push(curBatch);

      let totalCount = 0;
      const allSyncedAttemptIds = new Set();

      try {
        for (const batch of batches) {
          const res = await global.ARApi.syncEvents(batch);
          const doneSet = new Set([...(res.syncedIds || []), ...(res.skippedDuplicateIds || [])]);
          const syncedQueueItems = [];
          for (const item of batch) {
            if (doneSet.has(item.id)) {
              item.synced = true;
              item.syncedAt = Date.now();
              syncedQueueItems.push(item);
              totalCount++;
              if (item.type === 'exam_attempt' && item.payload && item.payload.attemptId) {
                allSyncedAttemptIds.add(item.payload.attemptId);
              }
            }
          }
          if (syncedQueueItems.length > 0) await idbPutMany('syncQueue', syncedQueueItems);
        }

        if (allSyncedAttemptIds.size > 0) {
          for (const aid of allSyncedAttemptIds) {
            const mock = await idbGet('mockExams', aid);
            if (mock) {
              mock.syncStatus = 'synced';
              await idbPut('mockExams', mock);
            }
          }
          for (const kvKey of ['chapterTests', 'dailyChapterExams']) {
            const list = (await getKV(kvKey, [])) || [];
            let changed = false;
            const nextList = list.map((x) => {
              if (x && allSyncedAttemptIds.has(x.id) && x.syncStatus !== 'synced') {
                changed = true;
                return { ...x, syncStatus: 'synced' };
              }
              return x;
            });
            if (changed) await setKV(kvKey, nextList);
          }
        }
        if (totalCount > 0) await setKV('lastSyncedAt', Date.now());
        return totalCount;
      } catch (_err) {
        return totalCount;
      }
    })();

    try {
      return await activeFlushPromise;
    } finally {
      activeFlushPromise = null;
    }
  }

  async function flushAllPending() {
    if (instantSyncTimer) {
      global.clearTimeout(instantSyncTimer);
      instantSyncTimer = null;
    }
    if (pendingRemoteSaves.size > 0) {
      await Promise.allSettled(Array.from(pendingRemoteSaves));
    }
    const count = await flushSyncQueue();
    if (pendingRemoteSaves.size > 0) {
      await Promise.allSettled(Array.from(pendingRemoteSaves));
    }
    return count;
  }

  async function getSyncStatus() {
    const items = await idbGetAll('syncQueue');
    const pending = items.filter((i) => !i.synced).length;
    const lastSyncedAt = await getKV('lastSyncedAt', null);
    return { pending, totalEvents: items.length, lastSyncedAt, usingFallback };
  }

  async function getAllChapterStates() {
    const idbStates = (await getKV('chapterStates', {})) || {};
    try {
      const rawLs = global.localStorage?.getItem(CH_STATE_LS_BACKUP_KEY);
      if (rawLs) {
        const lsStates = JSON.parse(rawLs);
        if (lsStates && typeof lsStates === 'object') {
          let changed = false;
          const merged = { ...idbStates };
          for (const [cid, lsVal] of Object.entries(lsStates)) {
            const cur = merged[cid];
            if (!cur || Number(lsVal?.updatedAt || 0) > Number(cur.updatedAt || 0)) {
              merged[cid] = cur ? { ...cur, ...lsVal } : lsVal;
              changed = true;
            }
          }
          if (changed) return merged;
        }
      }
    } catch (_e) {}
    return idbStates;
  }

  async function getChapterState(chapterId) {
    const all = await getAllChapterStates();
    return all[chapterId] || {
      aiNotesDone: false,
      dailyMcqDone: false,
      chapterTestDone: false,
      revisionDone: false,
      vocabDone: false,
      ncertDone: false,
      videoDone: false,
      notesRead: false,
      conceptsReviewed: false,
      revisionMarked: false,
      notesTimeSec: 0,
      vocabTimeSec: 0,
      ncertTimeSec: 0,
      videoTimeSec: 0,
      conceptTimeSec: 0,
      conceptGuideDone: false,
      conceptQuizPassed: false,
      customNotes: '',
      lastVisitedAt: null
    };
  }

  async function saveChapterState(chapterId, partial) {
    const all = await getAllChapterStates();
    const current = all[chapterId] || {
      aiNotesDone: false,
      dailyMcqDone: false,
      chapterTestDone: false,
      revisionDone: false,
      vocabDone: false,
      ncertDone: false,
      videoDone: false,
      notesRead: false,
      conceptsReviewed: false,
      revisionMarked: false,
      notesTimeSec: 0,
      vocabTimeSec: 0,
      ncertTimeSec: 0,
      videoTimeSec: 0,
      conceptTimeSec: 0,
      conceptGuideDone: false,
      conceptQuizPassed: false,
      customNotes: '',
      lastVisitedAt: null
    };
    const nowMs = Date.now();
    const next = {
      ...current,
      ...partial,
      firstStartedAt: current.firstStartedAt || partial.lastVisitedAt || current.lastVisitedAt || nowMs,
      updatedAt: nowMs
    };
    if (typeof partial.aiNotesDone === 'boolean') next.notesRead = partial.aiNotesDone;
    if (typeof partial.revisionDone === 'boolean') next.revisionMarked = partial.revisionDone;
    all[chapterId] = next;
    await setKV('chapterStates', all);
    try { global.localStorage?.setItem(CH_STATE_LS_BACKUP_KEY, JSON.stringify(all)); } catch (_e) {}

    if (navigator.onLine && global.ARApi?.getCsrfToken() && global.ARAuth?.isStudent()) {
      trackRemoteSave(
        global.ARApi.saveChapterState({ chapterId, ...partial, lastVisitedAt: next.lastVisitedAt }).catch(async () => {
          await enqueueSync('chapter_state', { chapterId, ...partial, updatedAt: next.updatedAt });
        })
      );
    } else {
      await enqueueSync('chapter_state', { chapterId, ...partial, updatedAt: next.updatedAt });
    }
    return next;
  }

  async function getChapterTestResults(chapterId = null) {
    const all = (await getKV('chapterTests', [])) || [];
    const sorted = [...all].sort((a, b) => (b.submittedAt || 0) - (a.submittedAt || 0));
    return chapterId ? sorted.filter((t) => (t.chapterId === chapterId)) : sorted;
  }

  async function getDailyChapterExamResults(chapterId = null) {
    const all = (await getKV('dailyChapterExams', [])) || [];
    const sorted = [...all].sort((a, b) => (b.submittedAt || 0) - (a.submittedAt || 0));
    return chapterId ? sorted.filter((t) => t.chapterId === chapterId) : sorted;
  }

  async function saveChapterTestResult(result, alreadySynced = false) {
    const rec = {
      ...result,
      id: result.attemptId || result.id,
      syncStatus: alreadySynced ? 'synced' : 'local_pending'
    };
    const isDailyChapter = rec.examType === 'daily_chapter';
    const kvKey = isDailyChapter ? 'dailyChapterExams' : 'chapterTests';
    const all = (await getKV(kvKey, [])) || [];
    const filtered = all.filter((x) => x.id !== rec.id);
    filtered.push(rec);
    await setKV(kvKey, filtered);

    const dateKey = todayKey(new Date(rec.submittedAt || Date.now()));
    await addStudySeconds(Math.max(15, rec.timeUsedSec || 30), dateKey, rec.attemptedCount || 0);

    if (Array.isArray(rec.items)) {
      for (const item of rec.items) {
        if (item.selectedIndex !== null && item.selectedIndex !== undefined && !item.isCorrect && item.questionSnapshot) {
          await upsertMistake(item.questionSnapshot, item.selectedIndex, dateKey, {
            sourceMode: rec.examType || 'chapter_test',
            sourceTitle: rec.title || (isDailyChapter ? 'Daily 100-Q Exam' : 'Chapter Test'),
            attemptId: rec.id
          });
        }
      }
    }

    if (rec.chapterId && (rec.examType === 'daily_chapter' || rec.examType === 'chapter_test')) {
      await saveChapterState(rec.chapterId, isDailyChapter ? { dailyMcqDone: true } : { chapterTestDone: true });
      if (!rec.usedParentDoc && !rec.isWrongRetry) {
        await updateGeminiLock({
          examType: rec.examType,
          chapterId: rec.chapterId,
          attemptId: rec.id,
          title: rec.title,
          questionIds: (rec.items || []).map((it) => it.questionId).filter(Boolean),
          correctCount: rec.correctCount || 0,
          totalQuestions: rec.totalQuestions || (rec.items || []).length,
          usedGemini: Boolean(rec.usedGemini),
          isSubmission: true,
          skipRemote: alreadySynced
        });
      }
    }

    if (rec.examType === 'parent_assigned_test' && rec.assignedTestId) {
      const assignedList = (await getKV('parentAssignedTests', [])) || [];
      let changed = false;
      const nextAssigned = assignedList.map((t) => {
        if (t && t.testId === rec.assignedTestId) {
          changed = true;
          return {
            ...t,
            status: 'completed',
            completedAt: Date.now(),
            lastAttemptId: rec.id,
            lastScore: rec.correctCount,
            lastTotal: rec.totalQuestions,
            lastPercentage: rec.percentage
          };
        }
        return t;
      });
      if (changed) await setKV('parentAssignedTests', nextAssigned);
    }

    if (!alreadySynced) {
      await enqueueSync('exam_attempt', {
        attemptId: rec.id,
        clientAttemptId: rec.clientAttemptId || rec.id,
        examType: rec.examType || 'chapter_test',
        chapterId: rec.chapterId,
        subjectId: rec.subjectId,
        assignedTestId: rec.assignedTestId || null,
        usedGemini: Boolean(rec.usedGemini),
        title: rec.title,
        usedParentDoc: Boolean(rec.usedParentDoc),
        parentDocBatchId: rec.parentDocBatchId || null,
        parentDocSetIndex: Number.isInteger(rec.parentDocSetIndex) ? rec.parentDocSetIndex : null,
        parentDocAllInOne: Boolean(rec.parentDocAllInOne),
        startedAt: rec.startedAt,
        deadlineAt: rec.deadlineAt || (rec.startedAt + (rec.durationSec || 3600) * 1000),
        submittedAt: rec.submittedAt,
        autoSubmitted: rec.autoSubmitted,
        durationSec: rec.durationSec,
        marksPerQuestion: rec.marksPerQuestion || 1,
        negativeMarking: Boolean(rec.negativeMarkingApplied ?? rec.negativeMarking),
        negativeMarkValue: Number(rec.negativeMarkValue || 0),
        answers: rec.rawAnswers || {},
        questionTimes: rec.rawQuestionTimes || {},
        markedReview: rec.rawMarkedReview || {},
        questionsSnapshot: (rec.items || []).map((it) => it.questionSnapshot).filter(Boolean)
      });
    }
    return rec;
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
    return all[chapterId];
  }

  async function saveDownloadedAiNotes(chapterId, aiNotesDoc) {
    const rec = { ...aiNotesDoc, chapterId, downloadedOffline: true, savedAt: Date.now() };
    await idbPut('aiNotes', rec);
    return rec;
  }

  async function getDownloadedAiNotes(chapterId) {
    return idbGet('aiNotes', chapterId);
  }

  async function getAllDownloadedAiNotes() {
    return idbGetAll('aiNotes');
  }

  async function saveMathConceptGuide(chapterId, guideDoc) {
    if (!chapterId || !guideDoc) return null;
    const all = (await getKV('mathConceptGuides', {})) || {};
    all[chapterId] = guideDoc;
    await setKV('mathConceptGuides', all);
    return guideDoc;
  }

  async function getMathConceptGuide(chapterId) {
    const all = (await getKV('mathConceptGuides', {})) || {};
    return all[chapterId] || null;
  }

  async function getAllMathConceptGuides() {
    return (await getKV('mathConceptGuides', {})) || {};
  }

  async function clearLocalParentDocQuestions(chapterId) {
    if (!chapterId) return;
    const qs = await getQuestions();
    await setKV('questions', qs.filter((q) => !(q && q.chapterId === chapterId && q.isParentDoc)));
    const subs = await getSubjects();
    let patched = false;
    for (const s of subs) {
      const ch = (s.chapters || []).find((c) => c.id === chapterId);
      if (ch && ch.parentDocMeta) {
        ch.parentDocMeta = null;
        patched = true;
      }
    }
    if (patched) await saveSubjects(subs);
  }

  async function clearLocalChapterAiNotes(chapterId) {
    if (!chapterId) return;
    const allNotes = await idbGetAll('aiNotes');
    await idbPutMany('aiNotes', (allNotes || []).filter((n) => n && n.chapterId !== chapterId), { clearFirst: true });
  }

  async function clearLocalChapterVocab(chapterId) {
    if (!chapterId) return;
    const allVocab = await idbGetAll('vocabulary');
    await idbPutMany('vocabulary', (allVocab || []).filter((w) => w && w.chapterId !== chapterId), { clearFirst: true });
  }

  async function clearLocalMathConceptGuide(chapterId) {
    if (!chapterId) return;
    const all = (await getKV('mathConceptGuides', {})) || {};
    delete all[chapterId];
    await setKV('mathConceptGuides', all);
    const subs = await getSubjects();
    let patched = false;
    for (const s of subs) {
      const ch = (s.chapters || []).find((c) => c.id === chapterId);
      if (ch && ch.mathConceptGuideCount) {
        ch.mathConceptGuideCount = 0;
        patched = true;
      }
    }
    if (patched) await saveSubjects(subs);
  }

  async function syncVocabularyFlag(wordId, action, active, field) {
    if (navigator.onLine && global.ARApi?.getCsrfToken?.() && global.ARAuth?.isStudent?.()) {
      try {
        await global.ARApi.updateVocabularyFlag(wordId, action);
        return true;
      } catch (_err) {
        await enqueueSync('vocab_flag', { wordId, action, active: Boolean(active), field });
        return false;
      }
    }
    await enqueueSync('vocab_flag', { wordId, action, active: Boolean(active), field });
    return false;
  }

  async function saveVocabularyList(words) {
    const valid = (Array.isArray(words) ? words : []).filter((w) => w && w.wordId);
    if (valid.length > 0) await idbPutMany('vocabulary', valid);
    return words;
  }

  async function getAllVocabulary(chapterId = null) {
    const all = await idbGetAll('vocabulary');
    return chapterId ? all.filter((w) => w.chapterId === chapterId) : all;
  }

  async function getChapterPdf(chapterId) {
    const db = await openDB();
    if (!db || usingFallback) return memoryFallback.chapterPdfs?.[chapterId] || null;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction('chapterPdfs', 'readonly');
        const req = tx.objectStore('chapterPdfs').get(chapterId);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => resolve(memoryFallback.chapterPdfs?.[chapterId] || null);
      } catch (_err) {
        resolve(memoryFallback.chapterPdfs?.[chapterId] || null);
      }
    });
  }

  async function saveChapterPdf(chapterId, record) {
    const entry = { ...record, chapterId, cachedAt: Date.now() };
    memoryFallback.chapterPdfs = memoryFallback.chapterPdfs || {};
    memoryFallback.chapterPdfs[chapterId] = entry;
    const db = await openDB();
    if (!db || usingFallback) return entry;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction('chapterPdfs', 'readwrite');
        tx.objectStore('chapterPdfs').put(entry);
        tx.oncomplete = () => resolve(entry);
        tx.onerror = () => resolve(entry);
      } catch (_err) {
        resolve(entry);
      }
    });
  }

  async function deleteChapterPdf(chapterId) {
    if (memoryFallback.chapterPdfs) delete memoryFallback.chapterPdfs[chapterId];
    const db = await openDB();
    if (!db || usingFallback) return true;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction('chapterPdfs', 'readwrite');
        tx.objectStore('chapterPdfs').delete(chapterId);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(true);
      } catch (_err) {
        resolve(true);
      }
    });
  }

  async function getBookmarkedQuestionIds() {
    const ids = await getKV('bookmarkedQuestionIds', []);
    return Array.isArray(ids) ? ids : [];
  }

  async function toggleBookmarkedQuestion(questionId) {
    if (!questionId) return false;
    const ids = await getBookmarkedQuestionIds();
    const idx = ids.indexOf(questionId);
    let nextState;
    if (idx >= 0) {
      ids.splice(idx, 1);
      nextState = false;
    } else {
      ids.push(questionId);
      nextState = true;
    }
    await setKV('bookmarkedQuestionIds', ids);
    return nextState;
  }

  async function getStudyPlan() {
    return getKV('studyPlan', null);
  }

  async function getParentAssignedTests() {
    const list = await getKV('parentAssignedTests', []);
    return Array.isArray(list) ? list : [];
  }

  async function getGeminiLocks() {
    return (await getKV('geminiLocks', {})) || {};
  }

  async function getGeminiLock(examType, chapterId) {
    if (!examType || !chapterId) return null;
    const all = await getGeminiLocks();
    return all[`${examType}:${chapterId}`] || null;
  }

  async function updateGeminiLock({
    examType,
    chapterId,
    attemptId = null,
    title = '',
    questionIds = [],
    correctCount = 0,
    totalQuestions = 0,
    usedGemini = false,
    isSubmission = false,
    skipRemote = false
  }) {
    if (!examType || !chapterId) return null;
    if (!['daily_chapter', 'chapter_test', 'chapter_practice'].includes(examType)) return null;
    const scope = `${examType}:${chapterId}`;
    const all = await getGeminiLocks();
    const prev = all[scope] || null;
    const cleanIds = Array.isArray(questionIds) && questionIds.length > 0
      ? questionIds
      : (Array.isArray(prev?.questionIds) ? prev.questionIds : []);
    const total = Math.max(0, Number(totalQuestions || prev?.totalQuestions || cleanIds.length));
    const correct = Math.max(0, Number(correctCount || 0));

    let next = prev;
    if (!isSubmission) {
      if (prev && prev.locked) next = prev;
      else if (usedGemini && cleanIds.length > 0) {
        next = {
          scope,
          examType,
          chapterId,
          locked: true,
          attemptId: attemptId || prev?.attemptId || null,
          title: String(title || prev?.title || '').trim(),
          questionIds: cleanIds,
          totalQuestions: total,
          lastCorrectCount: 0,
          bestCorrectCount: 0,
          attemptsOnPaper: 0,
          lockedAt: Date.now(),
          unlockedAt: null
        };
      }
    } else if ((prev?.locked || usedGemini) && total > 0) {
      const isMastered = correct >= total;
      next = {
        scope,
        examType,
        chapterId,
        locked: !isMastered,
        attemptId: prev?.attemptId || attemptId || null,
        title: String(prev?.title || title || '').trim(),
        questionIds: cleanIds,
        totalQuestions: total,
        lastCorrectCount: correct,
        bestCorrectCount: Math.max(Number(prev?.bestCorrectCount || 0), correct),
        attemptsOnPaper: Number(prev?.attemptsOnPaper || 0) + 1,
        lockedAt: prev?.lockedAt || Date.now(),
        unlockedAt: isMastered ? Date.now() : null
      };
    }

    if (next) {
      all[scope] = next;
      await setKV('geminiLocks', all);
      if (!skipRemote && navigator.onLine && global.ARApi?.getCsrfToken() && global.ARAuth?.isStudent()) {
        trackRemoteSave(global.ARApi.saveGeminiLock({
          examType,
          chapterId,
          attemptId,
          title,
          questionIds: cleanIds,
          correctCount: correct,
          totalQuestions: total,
          usedGemini,
          isSubmission
        }).catch(() => {}));
      }
    }
    return next;
  }

  async function getAchievements() {
    return getKV('achievements', []);
  }

  async function getPyqPapers() {
    const list = await getKV('pyqPapers', []);
    return Array.isArray(list) ? list : [];
  }

  async function getPyqPdf(year) {
    return getChapterPdf(`pyq-${year}`);
  }

  async function savePyqPdf(year, record) {
    return saveChapterPdf(`pyq-${year}`, record);
  }

  async function deletePyqPdf(year) {
    return deleteChapterPdf(`pyq-${year}`);
  }

  async function exportFullBackup() {
    return {
      app: 'ALI RAJA | JMI Class 9 Entrance 2027',
      schemaVersion: 3,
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
      dailyChapterExams: await getDailyChapterExamResults(),
      aiNotes: await getAllDownloadedAiNotes(),
      vocabulary: await getAllVocabulary()
    };
  }

  async function importFullBackup(backup) {
    if (!backup || typeof backup !== 'object' || !Array.isArray(backup.questions) || !Array.isArray(backup.subjects)) {
      throw new Error('Invalid backup file format.');
    }
    if (backup.settings) await saveSettings(backup.settings);
    await saveSubjects(backup.subjects);
    await saveQuestions(backup.questions);
    for (const store of ['attempts', 'mockExams', 'mistakes', 'studyLog', 'aiNotes', 'vocabulary']) {
      await idbPutMany(store, Array.isArray(backup[store]) ? backup[store] : [], { clearFirst: true });
    }
    if (backup.dailyChallenges) await setKV('dailyChallenges', backup.dailyChallenges);
    if (backup.chapterStates) {
      await setKV('chapterStates', backup.chapterStates);
      try { global.localStorage?.setItem(CH_STATE_LS_BACKUP_KEY, JSON.stringify(backup.chapterStates)); } catch (_e) {}
    }
    if (Array.isArray(backup.chapterTests)) await setKV('chapterTests', backup.chapterTests);
    if (Array.isArray(backup.dailyChapterExams)) await setKV('dailyChapterExams', backup.dailyChapterExams);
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
    try { global.localStorage?.removeItem(CH_STATE_LS_BACKUP_KEY); } catch (_e) {}
    await setKV('chapterTests', []);
    await setKV('dailyChapterExams', []);
    return true;
  }

  global.ARStorage = {
    DEFAULT_SETTINGS,
    todayKey,
    initSeedData,
    hydrateFromServer,
    hydrateFastFirst,
    hydrateContentPackInBackground,
    hydrateLiveDelta,
    applyParentActionLocally,
    purgeDeletedExamAttemptsLocally,
    syncChaptersFromServer,
    getLastHydrateError: () => lastHydrateError,
    getSettings,
    saveSettings,
    getSubjects,
    saveSubjects,
    getQuestions,
    saveQuestions,
    mergeQuestions,
    validateQuestionObject,
    recordAttempt,
    getAllAttempts,
    getAllMistakes,
    updateMistake,
    upsertMistake,
    addStudySeconds,
    recordAppActivity,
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
    getDailyChapterExamResults,
    getChapterPracticeRotation,
    saveChapterPracticeRotation,
    saveChapterTestResult,
    saveDownloadedAiNotes,
    getDownloadedAiNotes,
    getAllDownloadedAiNotes,
    saveMathConceptGuide,
    getMathConceptGuide,
    getAllMathConceptGuides,
    clearLocalParentDocQuestions,
    clearLocalChapterAiNotes,
    clearLocalChapterVocab,
    clearLocalMathConceptGuide,
    saveVocabularyList,
    syncVocabularyFlag,
    getAllVocabulary,
    getChapterPdf,
    saveChapterPdf,
    deleteChapterPdf,
    getPyqPapers,
    getPyqPdf,
    savePyqPdf,
    deletePyqPdf,
    getBookmarkedQuestionIds,
    toggleBookmarkedQuestion,
    getStudyPlan,
    getParentAssignedTests,
    saveVocabTestResult,
    getVocabTestHistory,
    getGeminiLocks,
    getGeminiLock,
    updateGeminiLock,
    getAchievements,
    flushSyncQueue,
    flushAllPending,
    getSyncStatus,
    exportFullBackup,
    importFullBackup,
    resetStudentProgress,
    getKV,
    setKV
  };
})(window);
