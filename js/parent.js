/* =========================================================
   ALI RAJA | parent.js
   Protected Parent Portal (role === 'parent' only):
   - iPhone 15 Pro & PhysicsWallah-inspired native app UI
   - Crisp vector SVG icons, mobile bottom dock, sub-pill workflows,
     zero horizontal table clutter on mobile
   - 5 Core Categories:
     1. Today (Daily Q&A + Time Report, Speed Radar, Wake-Up Log, AI Brief, Kal Repeat)
     2. Tests (Exam History, Assign Special Test, Mastery Locks, Pending Mistakes)
     3. Syllabus (Videos & PDFs, Book Matrix, Add Custom MCQ, Covers & Checklist)
     4. PYQ (2016–2026 3D Square Shelf)
     5. Controls (Targets & Kal, Timetable & Strict Rule, iPad Alerts, Keys & Security)
   ========================================================= */

(function (global) {
  'use strict';

  const LETTERS = ['A', 'B', 'C', 'D'];

  const PAR_ICONS = {
    today: '<path d="M3 13h8V3H3v10zm0 8h8v-6H3v6zm10 0h8V11h-8v10zm0-18v6h8V3h-8z"/>',
    tests: '<path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/>',
    syllabus: '<path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20"/>',
    pyq: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/>',
    controls: '<line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/><line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/><line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/><line x1="1" y1="14" x2="7" y2="14"/><line x1="9" y1="8" x2="15" y2="8"/><line x1="17" y1="16" x2="23" y2="16"/>',
    clock: '<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>',
    check: '<path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/>',
    sparkles: '<path d="m12 3-1.912 5.813a2 2 0 0 1-1.275 1.275L3 12l5.813 1.912a2 2 0 0 1 1.275 1.275L12 21l1.912-5.813a2 2 0 0 1 1.275-1.275L21 12l-5.813-1.912a2 2 0 0 1-1.275-1.275L12 3Z"/>',
    zap: '<polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/>',
    repeat: '<polyline points="17 1 21 5 17 9"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><polyline points="7 23 3 19 7 15"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/>',
    lock: '<rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
    bell: '<path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/>',
    key: '<path d="m21 2-2 2m-7.61 7.61a5.5 5.5 0 1 1-7.778 7.778 5.5 5.5 0 0 1 7.777-7.777zm0 0L15.5 7.5m0 0 3 3L22 7l-3-3m-3.5 3.5L19 4"/>',
    shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
    printer: '<polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/>',
    refresh: '<polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/>',
    logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/>',
    video: '<polygon points="23 7 16 12 23 17 23 7"/><rect x="1" y="5" width="15" height="14" rx="2" ry="2"/>',
    plus: '<line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>',
    target: '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>',
    doctor: '<path d="M22 12h-4l-3 9L9 3l-3 9H2"/>',
    trash: '<polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
    upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/>'
  };

  function ico(name, size = 18) {
    const d = PAR_ICONS[name] || PAR_ICONS.today;
    return `<span class="par-ico" aria-hidden="true"><svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${d}</svg></span>`;
  }

  function buildGeminiKeysListHtml(geminiKeys, esc) {
    if (!Array.isArray(geminiKeys) || geminiKeys.length === 0) {
      return '<p class="small-note" style="margin:0;">No extra parent Gemini keys added yet. Add backup keys above so AI never stops on quota limits.</p>';
    }
    return `
      <div class="par-item-grid par-keys-grid">
        ${geminiKeys.map((k) => {
          const badgeCls = k.status === 'rate_limited' ? 'badge-danger' : (k.status === 'warning' ? 'badge-warning' : 'badge-success');
          const badgeLabel = k.status === 'rate_limited' ? 'Limit Reached' : (k.status === 'warning' ? 'Warning' : 'Active');
          const stateCls = k.status === 'rate_limited' ? 'is-key-dead' : (k.status === 'warning' ? 'is-key-warn' : 'is-key-ok');
          return `
            <div class="par-item-card par-key-card ${stateCls}">
              <div class="par-item-head" style="align-items:center;">
                <div style="min-width:0;">
                  <strong style="color:var(--navy-900);">${esc(k.label)}</strong>
                  <div class="small-note"><code>${esc(k.maskedKey)}</code></div>
                </div>
                <span class="badge ${badgeCls}">${badgeLabel}</span>
              </div>
              ${k.lastError ? `<div class="small-note par-key-err">${esc(k.lastError)}</div>` : ''}
              <div class="row-wrap" style="justify-content:flex-end;margin-top:auto;">
                <button type="button" class="btn btn-danger btn-sm" data-rem-gkey="${esc(k.id)}">Remove</button>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `;
  }

  function encodeBytesToBase64(uint8Arr) {
    let binary = '';
    const sliceSize = 8192;
    for (let i = 0; i < uint8Arr.length; i += sliceSize) {
      const slice = uint8Arr.subarray(i, i + sliceSize);
      binary += String.fromCharCode.apply(null, slice);
    }
    return btoa(binary);
  }

  function buildDateQuestionReport({ targetDateKey, attempts, allExams, chapterMap, subjectMap, questionMap }) {
    const entries = [];
    const seenExamItemKeys = new Set();

    for (const exam of allExams) {
      if (!exam || !exam.submittedAt) continue;
      if (global.ARStorage.todayKey(new Date(exam.submittedAt)) !== targetDateKey) continue;
      const items = Array.isArray(exam.items) ? exam.items : [];
      for (const it of items) {
        const snap = it.questionSnapshot || questionMap.get(it.questionId) || {};
        const chId = it.chapter || snap.chapterId || snap.chapter || exam.chapterId || '';
        const chObj = chapterMap.get(chId);
        const subId = it.subject || snap.subjectId || snap.subject || chObj?.subjectId || exam.subjectId || '';
        const subObj = subjectMap.get(subId);
        const qKey = `${exam.id || exam.attemptId}:${it.questionId}:${it.number || ''}`;
        if (seenExamItemKeys.has(qKey)) continue;
        seenExamItemKeys.add(qKey);

        const attempted = it.selectedIndex !== null && it.selectedIndex !== undefined;
        entries.push({
          source: exam.title || 'Timed Exam',
          examType: exam.examType || 'exam',
          timestamp: exam.submittedAt,
          chapterId: chId,
          chapterTitle: chObj?.title || 'Mixed / Syllabus',
          subjectName: subObj?.shortName || subObj?.name || 'General',
          questionId: it.questionId,
          questionText: snap.question || `(Question #${it.number || ''} — ID: ${it.questionId})`,
          options: Array.isArray(snap.options) ? snap.options : [],
          topic: it.topic || snap.topic || 'Core Concept',
          difficulty: it.difficulty || snap.difficulty || 'Moderate',
          selectedIndex: attempted ? Number(it.selectedIndex) : null,
          correctIndex: Number(it.correctIndex ?? snap.correctIndex ?? 0),
          isCorrect: Boolean(it.isCorrect),
          isAttempted: attempted,
          timeSpentSec: Math.max(0, Number(it.timeSpentSec || 0))
        });
      }
    }

    for (const att of attempts) {
      if (!att || att.dateKey !== targetDateKey) continue;
      const snap = att.questionSnapshot || questionMap.get(att.questionId) || {};
      const chId = att.chapter || snap.chapterId || snap.chapter || '';
      const chObj = chapterMap.get(chId);
      const subId = att.subject || snap.subjectId || snap.subject || chObj?.subjectId || '';
      const subObj = subjectMap.get(subId);
      const attempted = att.selectedIndex !== null && att.selectedIndex !== undefined;
      entries.push({
        source: att.mode ? `Practice (${att.mode})` : 'Practice',
        examType: 'practice',
        timestamp: att.timestamp || Date.now(),
        chapterId: chId,
        chapterTitle: chObj?.title || 'Chapter Practice',
        subjectName: subObj?.shortName || subObj?.name || 'General',
        questionId: att.questionId,
        questionText: snap.question || `(Question ID: ${att.questionId})`,
        options: Array.isArray(snap.options) ? snap.options : [],
        topic: att.topic || snap.topic || 'Core Concept',
        difficulty: snap.difficulty || 'Moderate',
        selectedIndex: attempted ? Number(att.selectedIndex) : null,
        correctIndex: Number(att.correctIndex ?? snap.correctIndex ?? 0),
        isCorrect: Boolean(att.isCorrect),
        isAttempted: attempted,
        timeSpentSec: Math.max(0, Number(att.timeSpentSec || 0))
      });
    }

    entries.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));

    const chapterAgg = new Map();
    let totalCorrect = 0;
    let totalWrong = 0;
    let totalSkipped = 0;
    let totalSec = 0;
    let fastWrongCount = 0;
    let slowWrongCount = 0;
    let slowRightCount = 0;

    for (const e of entries) {
      totalSec += e.timeSpentSec;
      const isFastGuess = Boolean(e.isAttempted && !e.isCorrect && e.timeSpentSec > 0 && e.timeSpentSec < 15);
      const isSlowWrong = Boolean(e.isAttempted && !e.isCorrect && e.timeSpentSec > 70);
      const isSlowRight = Boolean(e.isCorrect && e.timeSpentSec > 70);
      e.isFastGuess = isFastGuess;
      if (!e.isAttempted) totalSkipped++;
      else if (e.isCorrect) totalCorrect++;
      else totalWrong++;
      if (isFastGuess) fastWrongCount++;
      if (isSlowWrong) slowWrongCount++;
      if (isSlowRight) slowRightCount++;

      const key = e.chapterId || `sub:${e.subjectName}`;
      if (!chapterAgg.has(key)) {
        chapterAgg.set(key, {
          chapterId: e.chapterId,
          chapterTitle: e.chapterTitle,
          subjectName: e.subjectName,
          total: 0,
          correct: 0,
          wrong: 0,
          skipped: 0,
          timeSec: 0
        });
      }
      const c = chapterAgg.get(key);
      c.total++;
      c.timeSec += e.timeSpentSec;
      if (!e.isAttempted) c.skipped++;
      else if (e.isCorrect) c.correct++;
      else c.wrong++;
    }

    const attemptedTotal = totalCorrect + totalWrong;
    return {
      entries,
      chapterRows: Array.from(chapterAgg.values()).sort((a, b) => b.total - a.total),
      totalQuestions: entries.length,
      totalCorrect,
      totalWrong,
      totalSkipped,
      totalSec,
      fastWrongCount,
      slowWrongCount,
      slowRightCount,
      accuracy: attemptedTotal > 0 ? Math.round((totalCorrect / attemptedTotal) * 100) : 0
    };
  }

  function buildPeriodQuestionReport({ periodMode = 'today', targetDateKey, validDateSet = null, attempts, allExams, chapterMap, subjectMap, questionMap }) {
    const matchesDate = (dateKey, ts) => {
      if (periodMode === 'all') return true;
      const dKey = dateKey || (ts ? global.ARStorage.todayKey(new Date(ts)) : '');
      if (!dKey) return false;
      if (periodMode === '7d' && validDateSet) return validDateSet.has(dKey);
      return dKey === targetDateKey;
    };

    const entries = [];
    const seenExamItemKeys = new Set();
    const chapterSessionKeys = new Map();

    const addSessionKey = (chKey, sessKey) => {
      if (!chKey || !sessKey) return;
      if (!chapterSessionKeys.has(chKey)) chapterSessionKeys.set(chKey, new Set());
      chapterSessionKeys.get(chKey).add(sessKey);
    };

    for (const exam of allExams) {
      if (!exam || !exam.submittedAt) continue;
      const examDateKey = global.ARStorage.todayKey(new Date(exam.submittedAt));
      if (!matchesDate(examDateKey, exam.submittedAt)) continue;
      const items = Array.isArray(exam.items) ? exam.items : [];
      const examSessId = `ex:${exam.id || exam.attemptId || exam.submittedAt}`;
      for (const it of items) {
        const snap = it.questionSnapshot || questionMap.get(it.questionId) || {};
        const chId = it.chapter || snap.chapterId || snap.chapter || exam.chapterId || '';
        const chObj = chapterMap.get(chId);
        const subId = it.subject || snap.subjectId || snap.subject || chObj?.subjectId || exam.subjectId || '';
        const subObj = subjectMap.get(subId);
        const qKey = `${exam.id || exam.attemptId}:${it.questionId}:${it.number || ''}`;
        if (seenExamItemKeys.has(qKey)) continue;
        seenExamItemKeys.add(qKey);

        const attempted = it.selectedIndex !== null && it.selectedIndex !== undefined;
        const cAggKey = chId || `sub:${subObj?.shortName || subObj?.name || 'General'}`;
        addSessionKey(cAggKey, examSessId);
        entries.push({
          source: exam.title || 'Timed Exam',
          examType: exam.examType || 'exam',
          timestamp: exam.submittedAt,
          dateKey: examDateKey,
          chapterId: chId,
          chapterTitle: chObj?.title || 'Mixed / Syllabus',
          subjectName: subObj?.shortName || subObj?.name || 'General',
          questionId: it.questionId,
          questionText: snap.question || `(Question #${it.number || ''} — ID: ${it.questionId})`,
          options: Array.isArray(snap.options) ? snap.options : [],
          topic: it.topic || snap.topic || 'Core Concept',
          difficulty: it.difficulty || snap.difficulty || 'Moderate',
          selectedIndex: attempted ? Number(it.selectedIndex) : null,
          correctIndex: Number(it.correctIndex ?? snap.correctIndex ?? 0),
          isCorrect: Boolean(it.isCorrect),
          isAttempted: attempted,
          timeSpentSec: Math.max(0, Number(it.timeSpentSec || 0))
        });
      }
    }

    for (const att of attempts) {
      if (!att) continue;
      const attDateKey = att.dateKey || (att.timestamp ? global.ARStorage.todayKey(new Date(att.timestamp)) : '');
      if (!matchesDate(attDateKey, att.timestamp)) continue;
      const snap = att.questionSnapshot || questionMap.get(att.questionId) || {};
      const chId = att.chapter || snap.chapterId || snap.chapter || '';
      const chObj = chapterMap.get(chId);
      const subId = att.subject || snap.subjectId || snap.subject || chObj?.subjectId || '';
      const subObj = subjectMap.get(subId);
      const attempted = att.selectedIndex !== null && att.selectedIndex !== undefined;
      const cAggKey = chId || `sub:${subObj?.shortName || subObj?.name || 'General'}`;
      addSessionKey(cAggKey, `pr:${attDateKey}:${att.mode || 'practice'}`);
      entries.push({
        source: att.mode ? `Practice (${att.mode})` : 'Practice',
        examType: 'practice',
        timestamp: att.timestamp || Date.now(),
        dateKey: attDateKey,
        chapterId: chId,
        chapterTitle: chObj?.title || 'Chapter Practice',
        subjectName: subObj?.shortName || subObj?.name || 'General',
        questionId: att.questionId,
        questionText: snap.question || `(Question ID: ${att.questionId})`,
        options: Array.isArray(snap.options) ? snap.options : [],
        topic: att.topic || snap.topic || 'Core Concept',
        difficulty: snap.difficulty || 'Moderate',
        selectedIndex: attempted ? Number(att.selectedIndex) : null,
        correctIndex: Number(att.correctIndex ?? snap.correctIndex ?? 0),
        isCorrect: Boolean(att.isCorrect),
        isAttempted: attempted,
        timeSpentSec: Math.max(0, Number(att.timeSpentSec || 0))
      });
    }

    entries.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));

    const chapterAgg = new Map();
    let totalCorrect = 0;
    let totalWrong = 0;
    let totalSkipped = 0;
    let totalSec = 0;
    let fastWrongCount = 0;
    let slowWrongCount = 0;
    let slowRightCount = 0;

    for (const e of entries) {
      totalSec += e.timeSpentSec;
      const isFastGuess = Boolean(e.isAttempted && !e.isCorrect && e.timeSpentSec > 0 && e.timeSpentSec < 15);
      const isSlowWrong = Boolean(e.isAttempted && !e.isCorrect && e.timeSpentSec > 70);
      const isSlowRight = Boolean(e.isCorrect && e.timeSpentSec > 70);
      e.isFastGuess = isFastGuess;
      if (!e.isAttempted) totalSkipped++;
      else if (e.isCorrect) totalCorrect++;
      else totalWrong++;
      if (isFastGuess) fastWrongCount++;
      if (isSlowWrong) slowWrongCount++;
      if (isSlowRight) slowRightCount++;

      const key = e.chapterId || `sub:${e.subjectName}`;
      if (!chapterAgg.has(key)) {
        chapterAgg.set(key, {
          chapterId: e.chapterId,
          chapterTitle: e.chapterTitle,
          subjectName: e.subjectName,
          total: 0,
          correct: 0,
          wrong: 0,
          skipped: 0,
          timeSec: 0,
          sessionsCount: chapterSessionKeys.get(key)?.size || 1
        });
      }
      const c = chapterAgg.get(key);
      c.total++;
      c.timeSec += e.timeSpentSec;
      if (!e.isAttempted) c.skipped++;
      else if (e.isCorrect) c.correct++;
      else c.wrong++;
    }

    const attemptedTotal = totalCorrect + totalWrong;
    return {
      entries,
      chapterRows: Array.from(chapterAgg.values()).sort((a, b) => b.total - a.total),
      totalQuestions: entries.length,
      totalCorrect,
      totalWrong,
      totalSkipped,
      totalSec,
      fastWrongCount,
      slowWrongCount,
      slowRightCount,
      accuracy: attemptedTotal > 0 ? Math.round((totalCorrect / attemptedTotal) * 100) : 0
    };
  }

  function buildParentAppTimeBreakdown({ periodMode = 'today', targetDateKey, validDateSet = null, studyLogs = [], allExams = [], attempts = [], chapterStates = {} }) {
    const matchesKey = (dKey, ts) => {
      if (periodMode === 'all') return true;
      const k = dKey || (ts ? global.ARStorage.todayKey(new Date(ts)) : '');
      if (!k) return false;
      if (periodMode === '7d' && validDateSet) return validDateSet.has(k);
      return k === targetDateKey;
    };

    const buckets = {
      video: 0,
      notes: 0,
      ncert: 0,
      tests: 0,
      practice: 0,
      mockPyq: 0,
      vocabDict: 0,
      mistakesRev: 0,
      browseOther: 0
    };

    let hasLoggedAreaData = false;
    let totalActiveSec = 0;
    let totalIdleSec = 0;
    let totalFocusSec = 0;
    let totalFocusSessions = 0;

    for (const log of (studyLogs || [])) {
      if (!log || !matchesKey(log.dateKey)) continue;
      totalActiveSec += Math.max(0, Number(log.activeAppSec || log.seconds || 0));
      totalIdleSec += Math.max(0, Number(log.idleAppSec || 0));
      totalFocusSec += Math.max(0, Number(log.focusSec || 0));
      totalFocusSessions += Math.max(0, Number(log.focusSessions || 0));
      const area = log.areaSeconds && typeof log.areaSeconds === 'object' ? log.areaSeconds : null;
      if (!area) continue;
      for (const [k, rawSec] of Object.entries(area)) {
        const sec = Math.max(0, Number(rawSec || 0));
        if (sec <= 0) continue;
        hasLoggedAreaData = true;
        if (k === 'chapter:video') buckets.video += sec;
        else if (k === 'chapter:notes') buckets.notes += sec;
        else if (k === 'chapter:ncert') buckets.ncert += sec;
        else if (k === 'chapter:daily_mcq' || k === 'chapter:test') buckets.tests += sec;
        else if (k === 'practice' || k === 'sprint' || k === 'daily') buckets.practice += sec;
        else if (k === 'exam' || k === 'tests') buckets.mockPyq += sec;
        else if (k === 'chapter:vocab' || k === 'vocab' || k === 'dictionary') buckets.vocabDict += sec;
        else if (k === 'mistakes' || k === 'chapter:revision') buckets.mistakesRev += sec;
        else buckets.browseOther += sec;
      }
    }

    // Reconcile exam & practice timestamps when route telemetry wasn't yet captured
    let examTestsSec = 0;
    let examMockPyqSec = 0;
    for (const ex of (allExams || [])) {
      if (!ex || !ex.submittedAt) continue;
      if (!matchesKey(null, ex.submittedAt)) continue;
      const t = Math.max(0, Number(ex.timeUsedSec || 0));
      if (ex.examType === 'mock_exam' || ex.examType === 'pyq_paper') examMockPyqSec += t;
      else examTestsSec += t;
    }
    let attPracticeSec = 0;
    for (const att of (attempts || [])) {
      if (!att) continue;
      if (!matchesKey(att.dateKey, att.timestamp)) continue;
      attPracticeSec += Math.max(0, Number(att.timeSpentSec || 0));
    }

    buckets.tests = Math.max(buckets.tests, examTestsSec);
    buckets.mockPyq = Math.max(buckets.mockPyq, examMockPyqSec);
    buckets.practice = Math.max(buckets.practice, attPracticeSec);

    if (periodMode === 'all') {
      let chVid = 0; let chNotes = 0; let chNcert = 0; let chVocab = 0;
      for (const st of Object.values(chapterStates || {})) {
        if (!st) continue;
        chVid += Math.max(0, Number(st.videoTimeSec || 0));
        chNotes += Math.max(0, Number(st.notesTimeSec || 0));
        chNcert += Math.max(0, Number(st.ncertTimeSec || 0));
        chVocab += Math.max(0, Number(st.vocabTimeSec || 0));
      }
      buckets.video = Math.max(buckets.video, chVid);
      buckets.notes = Math.max(buckets.notes, chNotes);
      buckets.ncert = Math.max(buckets.ncert, chNcert);
      buckets.vocabDict = Math.max(buckets.vocabDict, chVocab);
    }

    const rows = [
      { key: 'video', label: 'Video Classes', sec: buckets.video, tone: 'is-sky' },
      { key: 'notes', label: 'AI Notes Reading', sec: buckets.notes, tone: 'is-indigo' },
      { key: 'ncert', label: 'NCERT Book PDF', sec: buckets.ncert, tone: 'is-green' },
      { key: 'tests', label: 'Chapter & Daily 100Q Tests', sec: buckets.tests, tone: 'is-navy' },
      { key: 'practice', label: 'Practice, Sprint & Daily Challenge', sec: buckets.practice, tone: 'is-teal' },
      { key: 'vocabDict', label: 'Vocabulary & Dictionary', sec: buckets.vocabDict, tone: 'is-amber' },
      { key: 'mistakesRev', label: 'Mistakes & Revision', sec: buckets.mistakesRev, tone: 'is-rose' },
      { key: 'mockPyq', label: 'PYQ & Mock Screen', sec: buckets.mockPyq, tone: 'is-navy' },
      { key: 'browseOther', label: 'Home, Formula Vault & Browse', sec: buckets.browseOther, tone: 'is-neutral' }
    ].filter((r) => r.sec > 0 || (periodMode === 'all' && ['video', 'notes', 'tests', 'practice'].includes(r.key)))
      .sort((a, b) => b.sec - a.sec);

    const accountedSec = rows.reduce((s, r) => s + r.sec, 0);
    return {
      rows,
      hasLoggedAreaData,
      totalActiveSec,
      totalIdleSec,
      totalFocusSec,
      totalFocusSessions,
      accountedSec
    };
  }

  function toEpochMs(val) {
    if (typeof val === 'number') return Number.isFinite(val) && val > 0 ? val : 0;
    if (typeof val === 'string' && val.trim()) {
      const n = Number(val);
      if (Number.isFinite(n) && n > 0) return n;
      const p = Date.parse(val);
      return Number.isFinite(p) && p > 0 ? p : 0;
    }
    if (val instanceof Date) return Number.isFinite(val.getTime()) ? val.getTime() : 0;
    return 0;
  }

  function buildParentChapterInsights({ allChapterEntries, chapterStats, chapterStates, questions, attempts, allExams, mistakes, geminiLocks, studyPlan }) {
    const nowMs = Date.now();
    const assignedSet = new Set(Array.isArray(studyPlan?.targetChapterIds) ? studyPlan.targetChapterIds : []);

    // Pre-index earliest/latest attempts & exams per chapter
    const attemptsByCh = new Map();
    for (const att of (attempts || [])) {
      const chId = att?.chapter || att?.chapterId;
      if (!chId) continue;
      if (!attemptsByCh.has(chId)) attemptsByCh.set(chId, { total: 0, correct: 0, earliestTs: Infinity, sessions: new Set() });
      const b = attemptsByCh.get(chId);
      b.total += 1;
      if (att.isCorrect) b.correct += 1;
      if (att.timestamp && att.timestamp < b.earliestTs) b.earliestTs = att.timestamp;
      b.sessions.add(`${att.dateKey || ''}:${att.mode || 'practice'}`);
    }

    const examsByCh = new Map();
    for (const ex of (allExams || [])) {
      const chIds = new Set([...(Array.isArray(ex.chapterIds) ? ex.chapterIds : []), ...(ex.chapterId ? [ex.chapterId] : [])]);
      for (const chId of chIds) {
        if (!chId) continue;
        if (!examsByCh.has(chId)) examsByCh.set(chId, { count: 0, earliestTs: Infinity, latestPct: null, bestPct: 0 });
        const b = examsByCh.get(chId);
        b.count += 1;
        const pct = Number(ex.accuracy ?? ex.percentage ?? 0);
        if (b.latestPct === null) b.latestPct = pct;
        if (pct > b.bestPct) b.bestPct = pct;
        if (ex.submittedAt && ex.submittedAt < b.earliestTs) b.earliestTs = ex.submittedAt;
      }
    }

    const parentQCountByCh = new Map();
    for (const q of (questions || [])) {
      if (!q || q.disabledByParent) continue;
      const chId = q.chapterId || q.chapter;
      if (!chId) continue;
      if (q.isParentDoc || q.isCustomByParent || String(q.id || '').startsWith('par_')) {
        parentQCountByCh.set(chId, (parentQCountByCh.get(chId) || 0) + 1);
      }
    }

    const locksByCh = new Map();
    for (const lk of Object.values(geminiLocks || {})) {
      if (!lk || !lk.chapterId) continue;
      const cur = locksByCh.get(lk.chapterId) || { locked: false, tries: 0, bestPct: 0, lastPct: 0 };
      const tot = Math.max(1, Number(lk.totalQuestions || 1));
      const bestP = Math.round((Number(lk.bestCorrectCount || 0) / tot) * 100);
      const lastP = Math.round((Number(lk.lastCorrectCount || 0) / tot) * 100);
      locksByCh.set(lk.chapterId, {
        locked: cur.locked || Boolean(lk.locked),
        tries: cur.tries + Number(lk.attemptsOnPaper || 0),
        bestPct: Math.max(cur.bestPct, bestP),
        lastPct: lastP
      });
    }

    const pendingChapters = [];
    const repeatLowAccChapters = [];

    for (const ch of (allChapterEntries || [])) {
      const stat = chapterStats?.[ch.id] || {};
      const cState = chapterStates?.[ch.id] || {};
      const attInfo = attemptsByCh.get(ch.id) || { total: 0, correct: 0, earliestTs: Infinity, sessions: new Set() };
      const exInfo = examsByCh.get(ch.id) || { count: 0, earliestTs: Infinity, latestPct: null, bestPct: 0 };
      const lockInfo = locksByCh.get(ch.id) || { locked: false, tries: 0, bestPct: 0, lastPct: 0 };
      const parentQs = Math.max(Number(ch.parentDocMeta?.count || 0), parentQCountByCh.get(ch.id) || 0);
      const hasNcertPdf = Boolean(ch.ncertPdf && ch.ncertPdf.uploadId);

      const missing = [];
      if (!stat.aiNotesDone) missing.push('AI Notes');
      if (!stat.dailyMcqDone) missing.push('Daily MCQ');
      if (!stat.chapterTestDone) missing.push('Chapter Test');
      if (!stat.revisionDone) missing.push('Revision');
      if (!stat.vocabDone) missing.push('Vocab');

      if (!stat.isCompleted) {
        const startCandidates = [
          toEpochMs(cState.firstStartedAt),
          toEpochMs(cState.lastVisitedAt),
          attInfo.earliestTs < Infinity ? attInfo.earliestTs : 0,
          exInfo.earliestTs < Infinity ? exInfo.earliestTs : 0
        ].filter((v) => v > 0);
        const startedAt = startCandidates.length > 0 ? Math.min(...startCandidates) : 0;
        const parentUploadedAt = Math.max(
          toEpochMs(ch.parentDocMeta?.updatedAt),
          toEpochMs(ch.ncertPdf?.uploadedAt)
        );
        const pendingSinceTs = startedAt || (assignedSet.has(ch.id) ? nowMs : parentUploadedAt);
        const pendingDays = pendingSinceTs > 0 ? Math.max(0, Math.floor((nowMs - pendingSinceTs) / 86400000)) : null;
        const lastVisitMs = toEpochMs(cState.lastVisitedAt);
        const lastVisitDays = lastVisitMs > 0 ? Math.max(0, Math.floor((nowMs - lastVisitMs) / 86400000)) : null;
        const inProgress = Boolean(startedAt > 0 || (stat.sectionsCompletedCount || 0) > 0);

        pendingChapters.push({
          chapterId: ch.id,
          title: ch.title,
          subjectName: ch.subjectName,
          completionPct: (stat.sectionsCompletedCount || 0) * 20,
          sectionsDone: stat.sectionsCompletedCount || 0,
          missing,
          inProgress,
          isAssigned: assignedSet.has(ch.id),
          hasParentContent: parentQs > 0 || hasNcertPdf,
          parentQs,
          pendingDays,
          lastVisitDays,
          lastVisitedAt: Number(cState.lastVisitedAt || 0),
          startedAt
        });
      }

      const sessionsCount = exInfo.count + attInfo.sessions.size + lockInfo.tries;
      const totalQAttempted = Number(stat.attemptsCount || 0);
      const overallAcc = Number(stat.accuracy || 0);
      const repeatedAndNotFull = (
        sessionsCount >= 2 ||
        totalQAttempted >= 20 ||
        lockInfo.tries >= 2 ||
        (parentQs > 0 && sessionsCount >= 1)
      ) && totalQAttempted > 0 && overallAcc < 100;

      if (repeatedAndNotFull) {
        repeatLowAccChapters.push({
          chapterId: ch.id,
          title: ch.title,
          subjectName: ch.subjectName,
          parentQs,
          hasParentContent: parentQs > 0 || hasNcertPdf,
          sessionsCount,
          examsCount: exInfo.count,
          practiceQCount: attInfo.total,
          totalQAttempted,
          overallAcc,
          latestExamAcc: exInfo.latestPct,
          bestExamAcc: exInfo.bestPct,
          lockTries: lockInfo.tries,
          isLocked: lockInfo.locked,
          completionPct: (stat.sectionsCompletedCount || 0) * 20
        });
      }
    }

    pendingChapters.sort((a, b) => {
      if (a.inProgress !== b.inProgress) return a.inProgress ? -1 : 1;
      const da = a.pendingDays ?? -1;
      const db = b.pendingDays ?? -1;
      if (db !== da) return db - da;
      return b.sectionsDone - a.sectionsDone;
    });

    repeatLowAccChapters.sort((a, b) => {
      if (a.hasParentContent !== b.hasParentContent) return a.hasParentContent ? -1 : 1;
      if (b.sessionsCount !== a.sessionsCount) return b.sessionsCount - a.sessionsCount;
      return a.overallAcc - b.overallAcc;
    });

    const mistakeByCh = new Map();
    for (const m of (mistakes || [])) {
      if (!m) continue;
      const chId = m.chapter || m.chapterId || 'general';
      const ch = allChapterEntries.find((c) => c.id === chId);
      if (!mistakeByCh.has(chId)) {
        mistakeByCh.set(chId, {
          chapterId: chId,
          title: ch?.title || m.sourceTitle || chId,
          subjectName: ch?.subjectName || m.subject || 'General',
          totalWrongEvents: 0,
          uniqueQuestions: 0,
          repeatedQuestions: 0,
          pendingCount: 0,
          revisedCount: 0,
          lastMistakeAt: 0
        });
      }
      const row = mistakeByCh.get(chId);
      const wc = Math.max(1, Number(m.wrongCount || 1));
      row.totalWrongEvents += wc;
      row.uniqueQuestions += 1;
      if (wc >= 2) row.repeatedQuestions += 1;
      if (m.revised) row.revisedCount += 1;
      else row.pendingCount += 1;
      if (Number(m.lastAttemptAt || 0) > row.lastMistakeAt) {
        row.lastMistakeAt = Number(m.lastAttemptAt || 0);
      }
    }
    const mistakeChapterRows = Array.from(mistakeByCh.values())
      .sort((a, b) => b.totalWrongEvents - a.totalWrongEvents || b.pendingCount - a.pendingCount);

    return { pendingChapters, repeatLowAccChapters, mistakeChapterRows };
  }

  function openExamInspectModal(exam, esc) {
    const items = Array.isArray(exam.items) ? exam.items : [];
    let filterMode = 'all';

    function renderItemsList() {
      const filtered = items.filter((it) => {
        if (filterMode === 'wrong') return it.selectedIndex !== null && it.selectedIndex !== undefined && !it.isCorrect;
        if (filterMode === 'slow') return Number(it.timeSpentSec || 0) > 70;
        if (filterMode === 'skipped') return it.selectedIndex === null || it.selectedIndex === undefined;
        return true;
      });
      if (filtered.length === 0) return '<p class="small-note">No questions match this filter.</p>';
      return filtered.slice(0, 100).map((it) => {
        const q = it.questionSnapshot || {};
        const attempted = it.selectedIndex !== null && it.selectedIndex !== undefined;
        const statusBadge = !attempted
          ? '<span class="badge badge-neutral">Skipped</span>'
          : (it.isCorrect ? '<span class="badge badge-success">Right ✓</span>' : '<span class="badge badge-danger">Wrong ✗</span>');
        const spent = Number(it.timeSpentSec || 0);
        return `
          <div class="par-item-card" style="margin-bottom:8px;">
            <div class="row-wrap" style="justify-content:space-between;gap:6px;">
              <div class="row-wrap" style="gap:6px;">
                <span class="badge badge-navy">Q${it.number || ''}</span>
                ${statusBadge}
                <span class="badge ${spent > 70 ? 'badge-warning' : 'badge-sky'}">${spent}s</span>
              </div>
              <span class="small-note">${esc(it.topic || '')}</span>
            </div>
            <div style="font-weight:700;color:var(--navy-900);">${esc(q.question || `(Question ID: ${it.questionId})`)}</div>
            <div class="small-note">
              Ali: <strong>${attempted ? `${LETTERS[it.selectedIndex]}. ${esc(q.options?.[it.selectedIndex] || '')}` : 'Not attempted'}</strong><br>
              Correct: <strong style="color:var(--success-text);">${LETTERS[it.correctIndex]}. ${esc(q.options?.[it.correctIndex] || '')}</strong>
            </div>
          </div>
        `;
      }).join('');
    }

    const dlg = global.ARApp.openCustomDialog(
      `${esc(exam.title || 'Examination Report')} (${exam.correctCount || 0}/${exam.totalQuestions || items.length})`,
      `
        <div class="stack" style="gap:10px;">
          <div class="par-item-metrics" style="padding:10px;background:var(--sky-50);border-radius:12px;">
            <span class="par-metric-chip">Score: ${exam.score}/${exam.maxScore} (${exam.percentage}%)</span>
            <span class="par-metric-chip is-right">Acc: ${exam.accuracy}%</span>
            <span class="par-metric-chip">${global.ARTimer.formatHumanDuration(exam.timeUsedSec || 0)}</span>
          </div>
          <div class="par-subpills">
            <button type="button" class="par-subpill active" data-par-insp-f="all">All (${items.length})</button>
            <button type="button" class="par-subpill" data-par-insp-f="wrong">Wrong (${exam.incorrectCount || 0})</button>
            <button type="button" class="par-subpill" data-par-insp-f="skipped">Skipped (${exam.unattemptedCount || 0})</button>
            <button type="button" class="par-subpill" data-par-insp-f="slow">Slow &gt;70s</button>
          </div>
          <div id="par-insp-list" style="max-height:56vh;overflow-y:auto;">${renderItemsList()}</div>
        </div>
      `,
      [{ label: 'Close', className: 'btn btn-secondary', close: true }]
    );

    const listEl = dlg.querySelector('#par-insp-list');
    dlg.querySelectorAll('[data-par-insp-f]').forEach((btn) => {
      btn.addEventListener('click', () => {
        filterMode = btn.getAttribute('data-par-insp-f') || 'all';
        dlg.querySelectorAll('[data-par-insp-f]').forEach((b) => b.classList.toggle('active', b === btn));
        if (listEl) listEl.innerHTML = renderItemsList();
      });
    });
  }

  let parentLiveTimerId = null;
  let parentLiveBound = false;
  let parentLiveInFlight = false;
  let lastParentPulseCheckMs = 0;
  let lastParentScrollMs = 0;
  let lastParentFullHydrateAt = 0;
  let knownStudentPulseAt = 0;
  let knownParentPulseAt = 0;
  let pendingParentLiveRefresh = false;
  let activeParentContainer = null;
  let activeParentChapterMap = null;

  let parentUploadInProgress = false;

  function canSafelyAutoRefreshParent(container) {
    if (parentUploadInProgress) return false;
    if (!global.ARAuth?.isParent?.() || !container || !container.isConnected) return false;
    // Never yank DOM while Parent recently scrolled or touched the page!
    if ((Date.now() - lastParentScrollMs) < 3000) return false;
    const dlg = document.getElementById('app-dialog');
    if (dlg && (dlg.open || dlg.hasAttribute('open'))) return false;
    const activeEl = document.activeElement;
    if (activeEl && container.contains(activeEl) && ['INPUT', 'TEXTAREA', 'SELECT', 'BUTTON'].includes(activeEl.tagName)) {
      return false;
    }
    const dirtyTextarea = [...container.querySelectorAll('textarea')].some((ta) => ta.value && ta.value.trim().length > 0);
    if (dirtyTextarea) return false;
    const dirtyFile = [...container.querySelectorAll('input[type="file"]')].some((inp) => inp.files && inp.files.length > 0);
    if (dirtyFile) return false;
    const hasCheckedSelection = [...container.querySelectorAll('[data-pat-ch], [data-wk-ch], [data-pt-ch]')].some((cb) => cb.checked);
    if (hasCheckedSelection) return false;
    return true;
  }

  function updateParentSyncPill(statusText, isPending = false) {
    const pill = document.getElementById('par-live-sync-pill');
    if (!pill) return;
    pill.classList.toggle('is-pending', Boolean(isPending));
    const txtEl = pill.querySelector('.par-live-txt');
    if (txtEl) txtEl.textContent = statusText;
  }

  function fmtLiveDurCompact(sec) {
    const s = Math.max(0, Math.round(Number(sec) || 0));
    if (s < 60) return `${s}s`;
    const m = Math.floor(s / 60);
    const h = Math.floor(m / 60);
    return h > 0 ? `${h}h ${m % 60}m` : `${m}m`;
  }

  function updateParentLivePresenceDom(container, pulse) {
    if (!container || !pulse) return;
    const log = pulse.todayStudyLog || {};
    const hb = pulse.heartbeat || null;
    const activeSec = Number(log.activeAppSec || 0);
    const idleSec = Number(log.idleAppSec || 0);
    const focusSec = Number(log.focusSec || 0);
    const focusSessions = Number(log.focusSessions || 0);

    const kpiVal = container.querySelector('#par-kpi-time-val');
    if (kpiVal) kpiVal.textContent = fmtLiveDurCompact(Math.max(Number(log.seconds || 0), activeSec));
    const kpiHint = container.querySelector('#par-kpi-time-hint');
    if (kpiHint) kpiHint.textContent = `Active: ${fmtLiveDurCompact(activeSec)} • Idle: ${fmtLiveDurCompact(idleSec)}`;

    const elAct = container.querySelector('#par-live-active-val');
    if (elAct) elAct.textContent = fmtLiveDurCompact(activeSec);
    const elIdle = container.querySelector('#par-live-idle-val');
    if (elIdle) elIdle.textContent = fmtLiveDurCompact(idleSec);
    const elFocus = container.querySelector('#par-live-focus-val');
    if (elFocus) elFocus.textContent = `${focusSessions}x (${fmtLiveDurCompact(focusSec)})`;

    const elBadge = container.querySelector('#par-live-status-badge');
    if (elBadge && hb?.activeAt) {
      const mins = Math.max(0, Math.round((Date.now() - Number(hb.activeAt)) / 60000));
      elBadge.className = `badge ${mins <= 15 ? 'badge-success' : 'badge-neutral'}`;
      elBadge.textContent = mins <= 15 ? '● Active Now' : `Last seen ${mins}m ago`;
    }
    const elScreen = container.querySelector('#par-live-screen-val');
    if (elScreen && hb) {
      const chObj = hb.chapterId && activeParentChapterMap ? activeParentChapterMap.get(hb.chapterId) : null;
      elScreen.textContent = chObj?.title || hb.chapterId || hb.route || 'Dashboard';
    }

    const delivEl = container.querySelector('#par-sync-delivery-badge');
    if (delivEl) {
      const pAt = Number(pulse.parentUpdatedAt || 0);
      const ackAt = Number(pulse.studentAckParentAt || 0);
      const delivered = pAt === 0 || ackAt >= pAt;
      delivEl.className = `badge ${delivered ? 'badge-success' : 'badge-warning'}`;
      delivEl.textContent = delivered ? '✓ Ali App Synced' : '🔄 Sending to Ali (≤5s)';
    }
  }

  let cachedServerMeta = null;

  async function rerenderParentPreservingScroll(container, opts = {}) {
    if (!container) return;
    const preserveScrollY = global.scrollY || 0;
    const openAccIndices = [...container.querySelectorAll('details.par-acc')].map((el) => el.hasAttribute('open'));
    const curHeight = container.offsetHeight || 0;
    if (curHeight > 0) container.style.minHeight = `${curHeight}px`;
    try {
      await renderParentDashboard(container, { preserveScrollY, openAccIndices, skipSync: true, skipOverview: Boolean(opts.skipOverview) });
    } finally {
      container.style.minHeight = '';
      if (preserveScrollY > 0) {
        global.requestAnimationFrame(() => global.scrollTo({ top: preserveScrollY, behavior: 'instant' }));
      }
    }
  }

  async function checkParentLiveSync(force = false) {
    if (parentLiveInFlight) return;
    if (!global.ARAuth?.isParent?.() || !navigator.onLine || !global.ARApi?.getCsrfToken?.()) return;
    if (document.visibilityState !== 'visible') return;
    if (!activeParentContainer || !activeParentContainer.isConnected) return;
    const now = Date.now();
    if (!force && (now - lastParentPulseCheckMs) < 1200) return;
    lastParentPulseCheckMs = now;
    parentLiveInFlight = true;
    try {
      const pulse = await global.ARApi.fetchSyncPulse();
      const sAt = Number(pulse?.studentUpdatedAt || 0);
      const pAt = Number(pulse?.parentUpdatedAt || 0);
      const hasNewStudent = knownStudentPulseAt > 0 && sAt > knownStudentPulseAt;
      const hasNewParent = knownParentPulseAt > 0 && pAt > knownParentPulseAt;
      if (knownStudentPulseAt === 0 && sAt > 0) knownStudentPulseAt = sAt;
      if (knownParentPulseAt === 0 && pAt > 0) knownParentPulseAt = pAt;

      updateParentLivePresenceDom(activeParentContainer, pulse);

      const actName = String(pulse?.lastStudentAction || '');
      const isLightweightTelemetry = Boolean(
        hasNewStudent && !hasNewParent &&
        !['exam_submit', 'chapterState', 'offline_sync', 'vocabulary', 'mistake', 'vocabTestHistory', 'studentDoubt'].some((tag) => actName.includes(tag))
      );

      if (hasNewStudent || hasNewParent || pendingParentLiveRefresh) {
        knownStudentPulseAt = Math.max(knownStudentPulseAt, sAt);
        knownParentPulseAt = Math.max(knownParentPulseAt, pAt);
        if (isLightweightTelemetry && (now - lastParentFullHydrateAt) < 45000) {
          // Only telemetry ping arrived — DOM counters already updated in-place above with zero scroll jump!
          updateParentSyncPill(`Live ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`, false);
        } else if (canSafelyAutoRefreshParent(activeParentContainer)) {
          pendingParentLiveRefresh = false;
          lastParentFullHydrateAt = now;
          const useFullSync = ['exam_submit', 'vocabTestHistory', 'studentDoubt'].some((tag) => actName.includes(tag));
          if (useFullSync || !global.ARStorage?.hydrateLiveDelta) {
            await global.ARStorage.hydrateFromServer();
          } else {
            await global.ARStorage.hydrateLiveDelta();
          }
          await rerenderParentPreservingScroll(activeParentContainer);
          updateParentSyncPill(`Synced ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}`, false);
        } else {
          pendingParentLiveRefresh = true;
          updateParentSyncPill('New Activity • Tap', true);
        }
      } else {
        updateParentSyncPill('LIVE SYNC', false);
      }
    } catch (_err) {
    } finally {
      parentLiveInFlight = false;
    }
  }

  function startParentLiveSync(container) {
    activeParentContainer = container;
    global.ARStorage?.getKV?.('syncPulse', {}).then((sp) => {
      if (sp?.studentUpdatedAt && knownStudentPulseAt === 0) knownStudentPulseAt = Number(sp.studentUpdatedAt);
      if (sp?.parentUpdatedAt && knownParentPulseAt === 0) knownParentPulseAt = Number(sp.parentUpdatedAt);
    }).catch(() => {});
    if (!parentLiveBound) {
      parentLiveBound = true;
      const markScroll = () => { lastParentScrollMs = Date.now(); };
      global.addEventListener('scroll', markScroll, { passive: true });
      global.addEventListener('touchmove', markScroll, { passive: true });
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') checkParentLiveSync(true);
      });
      global.addEventListener('focus', () => checkParentLiveSync(true));
      try {
        if (typeof BroadcastChannel !== 'undefined') {
          const ch = new BroadcastChannel('ali-raja-live-sync');
          ch.onmessage = (ev) => {
            if (ev?.data?.source === 'student') checkParentLiveSync(true);
          };
        }
      } catch (_bcErr) {}
    }
    if (!parentLiveTimerId) {
      parentLiveTimerId = global.setInterval(() => {
        if (!global.ARAuth?.isParent?.()) {
          global.clearInterval(parentLiveTimerId);
          parentLiveTimerId = null;
          return;
        }
        checkParentLiveSync(false);
      }, 5000);
    }
  }

  async function renderParentDashboard(container, renderOptions = {}) {
    if (!global.ARAuth.isParent()) {
      if (parentLiveTimerId) {
        global.clearInterval(parentLiveTimerId);
        parentLiveTimerId = null;
      }
      global.ARAuth.renderAuthGate(container, {
        defaultUsername: 'parent',
        onAuthenticated: () => global.ARApp.restartApp()
      });
      return;
    }

    const [
      settings,
      subjects,
      questions,
      attempts,
      mockExams,
      studyLogs,
      mistakes,
      chapterStates,
      chapterTests,
      dailyChapterExams,
      pyqPapersList,
      geminiLocks,
      aiNotesList,
      vocabWordsList
    ] = await Promise.all([
      global.ARStorage.getSettings(),
      global.ARStorage.getSubjects(),
      global.ARStorage.getQuestions(),
      global.ARStorage.getAllAttempts(),
      global.ARStorage.getAllMockResults(),
      global.ARStorage.getAllStudyLogs(),
      global.ARStorage.getAllMistakes(),
      global.ARStorage.getAllChapterStates(),
      global.ARStorage.getChapterTestResults(),
      global.ARStorage.getDailyChapterExamResults(),
      global.ARStorage.getPyqPapers ? global.ARStorage.getPyqPapers() : [],
      global.ARStorage.getGeminiLocks ? global.ARStorage.getGeminiLocks() : {},
      global.ARStorage.getAllDownloadedAiNotes ? global.ARStorage.getAllDownloadedAiNotes() : [],
      global.ARStorage.getAllVocabulary ? global.ARStorage.getAllVocabulary() : []
    ]);
    const aiNotesByChapter = new Map((aiNotesList || []).map((n) => [n.chapterId, n]));
    const vocabCountByChapter = new Map();
    (vocabWordsList || []).forEach((w) => {
      if (w?.chapterId) vocabCountByChapter.set(w.chapterId, (vocabCountByChapter.get(w.chapterId) || 0) + 1);
    });

    const pyqYears = global.ARApp?.PYQ_YEARS || [2016, 2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026];
    const pyqByYear = new Map((pyqPapersList || []).map((p) => [Number(p.year), p]));
    const pyqQsByYear = new Map();
    (questions || []).forEach((q) => {
      if (!q || q.disabledByParent || !(q.isPyq || String(q.chapterId || '').startsWith('pyq-'))) return;
      const yr = Number(q.pyqYear || String(q.chapterId || '').replace('pyq-', '')) || 0;
      if (yr >= 2016 && yr <= 2026) {
        if (!pyqQsByYear.has(yr)) pyqQsByYear.set(yr, []);
        pyqQsByYear.get(yr).push(q);
      }
    });
    const readyPyqCount = pyqYears.filter((yr) => (pyqQsByYear.get(yr)?.length || 0) > 0 || Boolean(pyqByYear.get(yr)?.uploadId)).length;
    const selectedPyqYear = Number(global._parentPyqYear) >= 2016 && Number(global._parentPyqYear) <= 2026 ? Number(global._parentPyqYear) : 2026;

    let serverMeta = cachedServerMeta ? { ...cachedServerMeta } : {
      sessions: [],
      studyPlan: null,
      tomorrowPlan: null,
      studentSettings: null,
      disciplineLog: { todayWakeup: null, recentWakeups: [], heartbeat: null, pushLog: {} },
      assignedTests: [],
      studentDoubts: [],
      recentAiLogs: [],
      geminiKeys: [],
      envGeminiKeyConfigured: false
    };
    if (navigator.onLine && !(renderOptions.skipOverview && cachedServerMeta)) {
      try {
        serverMeta = await global.ARApi.getParentOverview();
        cachedServerMeta = serverMeta;
      } catch (_err) {}
    }
    const effectiveSettings = serverMeta.studentSettings ? { ...settings, ...serverMeta.studentSettings } : settings;

    const allChapterEntries = subjects.flatMap((s) => (s.chapters || []).map((c) => ({
      ...c,
      subjectName: s.shortName || s.name
    })));
    const subjectMap = new Map(subjects.map((s) => [s.id, s]));
    const chapterMap = new Map(allChapterEntries.map((c) => [c.id, c]));
    activeParentChapterMap = chapterMap;
    const questionMap = new Map(questions.map((q) => [q.id, q]));

    // Merge freshest server todayStudyLog (activeAppSec, idleAppSec, focusSec, areaSeconds) into studyLogs
    const remoteTodayLog = serverMeta.disciplineLog?.todayStudyLog;
    const effectiveStudyLogs = (() => {
      const base = Array.isArray(studyLogs) ? studyLogs.map((l) => ({ ...l })) : [];
      if (!remoteTodayLog || !remoteTodayLog.dateKey) return base;
      const idx = base.findIndex((l) => l.dateKey === remoteTodayLog.dateKey);
      if (idx < 0) return [...base, remoteTodayLog];
      const cur = base[idx];
      const mergedAreas = { ...(cur.areaSeconds || {}) };
      for (const [ak, av] of Object.entries(remoteTodayLog.areaSeconds || {})) {
        mergedAreas[ak] = Math.max(Number(mergedAreas[ak] || 0), Number(av || 0));
      }
      base[idx] = {
        ...cur,
        ...remoteTodayLog,
        seconds: Math.max(Number(cur.seconds || 0), Number(remoteTodayLog.seconds || 0)),
        activeAppSec: Math.max(Number(cur.activeAppSec || 0), Number(remoteTodayLog.activeAppSec || 0)),
        idleAppSec: Math.max(Number(cur.idleAppSec || 0), Number(remoteTodayLog.idleAppSec || 0)),
        focusSec: Math.max(Number(cur.focusSec || 0), Number(remoteTodayLog.focusSec || 0)),
        focusSessions: Math.max(Number(cur.focusSessions || 0), Number(remoteTodayLog.focusSessions || 0)),
        areaSeconds: mergedAreas
      };
      return base;
    })();

    const selectedMediaChapterId = global._parentMediaChapterId && allChapterEntries.some((c) => c.id === global._parentMediaChapterId)
      ? global._parentMediaChapterId
      : (allChapterEntries[0]?.id || '');

    const esc = global.ARAnalytics.escapeHtml;
    const summaryCacheKey = [
      questions.length,
      attempts.length,
      mockExams.length,
      chapterTests.length,
      dailyChapterExams.length,
      mistakes.length,
      Object.keys(chapterStates || {}).length,
      effectiveSettings?.dailyQuestionGoal || 0,
      effectiveSettings?.dailyMinutesGoal || 0
    ].join(':');
    let summary;
    if (global._arParentSummaryCache && global._arParentSummaryCache.key === summaryCacheKey && renderOptions.skipOverview) {
      summary = global._arParentSummaryCache.value;
    } else {
      summary = global.ARAnalytics.computeDashboardSummary({
        subjects, questions, attempts, mockExams, studyLogs: effectiveStudyLogs, mistakes, settings: effectiveSettings, chapterStates, chapterTests, dailyChapterExams
      });
      global._arParentSummaryCache = { key: summaryCacheKey, value: summary };
    }
    const dailyMission = global.ARSchedule?.getDailyFourChapterMission
      ? await global.ARSchedule.getDailyFourChapterMission(subjects, summary.chapterStats, new Date(), {
          settings: effectiveSettings,
          studyPlan: serverMeta.studyPlan || null,
          chapterStates
        })
      : null;
    const allExams = [...mockExams, ...dailyChapterExams, ...chapterTests]
      .sort((a, b) => (b.submittedAt || 0) - (a.submittedAt || 0));
    const chapterInsights = buildParentChapterInsights({
      allChapterEntries,
      chapterStats: summary.chapterStats,
      chapterStates,
      questions,
      attempts,
      allExams,
      mistakes,
      geminiLocks,
      studyPlan: serverMeta.studyPlan || null
    });

    const todayTelemetry = effectiveStudyLogs.find((l) => l.dateKey === (serverMeta.todayDateKey || global.ARStorage.todayKey())) || serverMeta.disciplineLog?.todayStudyLog || {};
    const todayActiveSec = Number(todayTelemetry.activeAppSec || 0);
    const todayIdleSec = Number(todayTelemetry.idleAppSec || 0);
    const todayFocusSec = Number(todayTelemetry.focusSec || 0);
    const todayFocusSessions = Number(todayTelemetry.focusSessions || 0);
    const fmtCompactDur = (sec) => {
      const s = Math.max(0, Math.round(Number(sec) || 0));
      if (s < 60) return `${s}s`;
      const m = Math.floor(s / 60);
      const h = Math.floor(m / 60);
      return h > 0 ? `${h}h ${m % 60}m` : `${m}m`;
    };

    const getCurChId = () => (
      global._parentMediaChapterId && allChapterEntries.some((c) => c.id === global._parentMediaChapterId)
        ? global._parentMediaChapterId
        : (allChapterEntries[0]?.id || '')
    );
    const getCurSubFilter = () => {
      if (global._parentSubjectFilter && (global._parentSubjectFilter === 'all' || subjects.some((s) => s.id === global._parentSubjectFilter))) {
        return global._parentSubjectFilter;
      }
      const chId = getCurChId();
      return subjects.find((s) => (s.chapters || []).some((c) => c.id === chId))?.id || 'all';
    };

    function buildSubjectOptions(selSubId = 'all', includeAll = true) {
      const totalPdfs = allChapterEntries.filter((c) => c.ncertPdf && c.ncertPdf.uploadId).length;
      const allOpt = includeAll ? `<option value="all" ${selSubId === 'all' ? 'selected' : ''}>All Subjects (${subjects.length} • ${allChapterEntries.length} Ch • ${totalPdfs}/${allChapterEntries.length} PDF ✓)</option>` : '';
      return allOpt + subjects.map((s) => {
        const chs = s.chapters || [];
        const pdfCnt = chs.filter((c) => c.ncertPdf && c.ncertPdf.uploadId).length;
        return `<option value="${esc(s.id)}" ${s.id === selSubId ? 'selected' : ''}>${esc(s.name)} (${chs.length} Ch • ${pdfCnt}/${chs.length} PDF)</option>`;
      }).join('');
    }

    function buildCategorizedChapterOptions(selectedChId, subjectFilter = 'all', tagFn = null, includeNoneLabel = '') {
      const subs = subjectFilter && subjectFilter !== 'all'
        ? subjects.filter((s) => s.id === subjectFilter)
        : subjects;
      const head = includeNoneLabel ? `<option value="">${esc(includeNoneLabel)}</option>` : '';
      return head + subs.map((s) => {
        const chs = s.chapters || [];
        if (chs.length === 0) return '';
        return `
          <optgroup label="${esc(s.name)} (${chs.length})">
            ${chs.map((c) => {
              const tag = typeof tagFn === 'function' ? tagFn(c) : '';
              return `<option value="${esc(c.id)}" ${c.id === selectedChId ? 'selected' : ''}>${esc(c.title)}${tag ? ` (${esc(tag)})` : ''}</option>`;
            }).join('')}
          </optgroup>
        `;
      }).join('');
    }

    function getSubjectReadinessSummary(subjectFilter = 'all') {
      const pool = subjectFilter && subjectFilter !== 'all'
        ? (subjectMap.get(subjectFilter)?.chapters || [])
        : allChapterEntries;
      const total = pool.length || 1;
      const pdfs = pool.filter((c) => c.ncertPdf && c.ncertPdf.uploadId).length;
      const vids = pool.filter((c) => Array.isArray(c.youtubeVideos) && c.youtubeVideos.length > 0).length;
      const notes = pool.filter((c) => aiNotesByChapter.has(c.id)).length;
      const vocabs = pool.filter((c) => (vocabCountByChapter.get(c.id) || 0) > 0).length;
      const mcqs = pool.filter((c) => (Number(c.parentDocMeta?.count) || 0) > 0 || questions.some((q) => q.chapterId === c.id && q.isParentDoc && !q.disabledByParent)).length;
      const label = subjectFilter && subjectFilter !== 'all' ? (subjectMap.get(subjectFilter)?.shortName || 'Subject') : 'All Syllabus';
      return `${esc(label)} (${pool.length} Ch): PDF <strong>${pdfs}/${pool.length}</strong> • Vid <strong>${vids}/${pool.length}</strong> • Notes <strong>${notes}/${pool.length}</strong> • Vocab <strong>${vocabs}/${pool.length}</strong> • Doc MCQs <strong>${mcqs}/${pool.length}</strong>`;
    }

    function wireSubjectChapterPair(panelEl, subSelId, chSelId, tagFn, onChapterChange, statsHostId = '') {
      const subSel = panelEl.querySelector(`#${subSelId}`);
      const chSel = panelEl.querySelector(`#${chSelId}`);
      const statsEl = statsHostId ? panelEl.querySelector(`#${statsHostId}`) : null;
      if (!subSel || !chSel) return;
      if (statsEl) statsEl.innerHTML = getSubjectReadinessSummary(subSel.value);
      subSel.addEventListener('change', () => {
        const subVal = subSel.value || 'all';
        global._parentSubjectFilter = subVal;
        const allowed = subVal === 'all' ? allChapterEntries : (subjectMap.get(subVal)?.chapters || []);
        const keepCur = allowed.some((c) => c.id === chSel.value) ? chSel.value : (allowed[0]?.id || '');
        chSel.innerHTML = buildCategorizedChapterOptions(keepCur, subVal, tagFn);
        if (statsEl) statsEl.innerHTML = getSubjectReadinessSummary(subVal);
        if (typeof onChapterChange === 'function' && chSel.value) {
          onChapterChange(chSel.value);
        }
      });
    }

    const jmiReadiness = global.ARStudentTools?.computeJmiEntranceScoreboard
      ? global.ARStudentTools.computeJmiEntranceScoreboard(summary, effectiveSettings.targetExamDate || '2027-05-15')
      : null;

    const last7 = [];
    let weeklyQuestions = 0;
    let weeklySeconds = 0;
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const key = global.ARStorage.todayKey(d);
      const found = effectiveStudyLogs.find((l) => l.dateKey === key) || { questionsPracticed: 0, seconds: 0, mockTestsCompleted: 0 };
      weeklyQuestions += found.questionsPracticed || 0;
      weeklySeconds += found.seconds || 0;
      last7.push({
        dateKey: key,
        dayLabel: i === 0 ? `Today (${d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })})`
          : (i === 1 ? `Yesterday (${d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })})`
            : d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })),
        questionsPracticed: found.questionsPracticed || 0,
        seconds: found.seconds || 0,
        mockTestsCompleted: found.mockTestsCompleted || 0
      });
    }

    const weakSubjects = summary.subjectStats
      .filter((s) => s.attempted > 0 && s.accuracy < 75)
      .sort((a, b) => a.accuracy - b.accuracy);
    const weakChapters = Object.values(summary.chapterStats)
      .filter((c) => c.attemptsCount > 0 && c.accuracy < 75)
      .sort((a, b) => a.accuracy - b.accuracy);

    const subBarItems = summary.subjectStats.map((s) => ({
      name: s.shortName || s.name,
      percentage: s.accuracy !== null ? s.accuracy : 0
    }));

    let activeLocks = Object.values(geminiLocks || {}).filter((l) => l && l.locked);
    const missingVidChs = allChapterEntries.filter((c) => !Array.isArray(c.youtubeVideos) || c.youtubeVideos.length < 4).length;
    const pendingMistakeCount = mistakes.filter((m) => !m.revised).length;

    const validTabs = new Set(['overview', 'history', 'media', 'pyq', 'settings']);
    let activeTab = validTabs.has(global._parentActiveTab) ? global._parentActiveTab : 'overview';
    let selectedReportDateKey = global._parentReportDateKey || global.ARStorage.todayKey();
    let selectedReportPeriod = global._parentReportPeriod || 'today';
    let pendingChFilter = global._parentPendingFilter || 'started';
    let pendingChSearch = global._parentPendingSearch || '';
    let historyFilter = global._parentHistoryFilter || 'all';
    let historyDateMode = global._parentHistoryDateMode || 'all';
    let historyCustomDate = global._parentHistoryCustomDate || global.ARStorage.todayKey();
    let mistakeChapterId = global._parentMistakeChapterId || '';
    let mistakeStatusFilter = global._parentMistakeStatusFilter || 'pending';
    let mistakeSearch = global._parentMistakeSearch || '';
    let testsSubView = global._parentTestsSub || 'history';
    let mediaSubView = global._parentMediaSub || 'editor';
    let docImportKind = global._parentDocImportKind || 'mcq';
    let settingsSubView = global._parentSettingsSub || 'targets';

    const ctx = {
      settings: effectiveSettings,
      subjects,
      questions,
      attempts,
      mockExams,
      chapterTests,
      dailyChapterExams,
      allExams,
      studyLogs: effectiveStudyLogs,
      mistakes,
      chapterStates,
      allChapterEntries,
      subjectMap,
      chapterMap,
      questionMap,
      summary,
      dailyMission,
      chapterInsights,
      last7,
      weeklyQuestions,
      weeklySeconds,
      weakSubjects,
      weakChapters,
      subBarItems,
      serverMeta,
      pyqYears,
      pyqByYear,
      selectedPyqYear,
      selectedMediaChapterId
    };

    const initials = String(settings.studentName || 'Ali Raja')
      .split(/\s+/)
      .map((p) => p.charAt(0).toUpperCase())
      .slice(0, 2)
      .join('') || 'AR';

    container.innerHTML = `
      <div class="par-shell">
        <section class="par-app-hero">
          <div class="par-hero-left">
            <div class="par-avatar">${esc(initials)}</div>
            <div style="min-width:0;">
              <div class="row-wrap" style="gap:6px;margin-bottom:3px;align-items:center;">
                <span class="badge badge-sky" style="font-size:0.68rem;">PARENT PORTAL</span>
                <button type="button" class="par-live-pill" id="par-live-sync-pill" title="Auto-syncing live activity every 8s (Tap to sync now)">
                  <span class="par-live-dot" aria-hidden="true"></span>
                  <span class="par-live-txt">LIVE SYNC</span>
                </button>
                ${(() => {
                  const pAt = Number(serverMeta.syncPulse?.parentUpdatedAt || 0);
                  const ackAt = Number(serverMeta.syncPulse?.studentAckParentAt || 0);
                  const delivered = pAt === 0 || ackAt >= pAt;
                  return `<span id="par-sync-delivery-badge" class="badge ${delivered ? 'badge-success' : 'badge-warning'}" style="font-size:0.68rem;">${delivered ? '✓ Ali App Synced' : '🔄 Sending to Ali (≤5s)'}</span>`;
                })()}
                ${activeLocks.length > 0 ? `<span class="badge badge-warning" style="font-size:0.68rem;">${activeLocks.length} Lock</span>` : ''}
              </div>
              <h1 class="par-hero-title">${esc(settings.studentName)} &bull; Command Center</h1>
              <p class="par-hero-sub">
                Last login: ${serverMeta.student?.lastLoginAt ? new Date(serverMeta.student.lastLoginAt).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) : '—'}
              </p>
            </div>
          </div>
          <div class="par-hero-actions par-no-print">
            <button type="button" class="par-icon-pill is-vc" id="par-vc-call-btn" title="Video Call Ali's iPad" ${!navigator.onLine ? 'disabled' : ''}>${ico('video', 16)} <span class="par-pill-txt">Video Call</span></button>
            <button type="button" class="par-icon-pill" id="par-print-report" title="Print / PDF">${ico('printer', 16)} <span class="par-pill-txt">Print</span></button>
            <button type="button" class="par-icon-pill" id="par-refresh-btn" title="Sync latest data">${ico('refresh', 16)} <span class="par-pill-txt">Sync Now</span></button>
            <button type="button" class="par-icon-pill is-danger" id="par-logout-btn" title="Sign Out">${ico('logout', 16)} <span class="par-pill-txt">Sign Out</span></button>
          </div>
        </section>

        ${missingVidChs > 0 ? `
          <div class="notice-banner par-no-print" style="justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;border-radius:16px;">
            <div>
              <strong>${missingVidChs} Chapter(s) Need Videos:</strong>
              <span>1-tap mein sabhi missing chapters ke 3 JMI/AMU videos fill karein.</span>
            </div>
            <button type="button" class="btn btn-primary btn-sm" id="par-banner-autofill-all" ${!navigator.onLine ? 'disabled' : ''}>
              ${ico('video', 15)} Auto-Fill (${missingVidChs})
            </button>
          </div>
        ` : ''}

        <div class="par-kpi-grid">
          <div class="par-kpi-card is-kpi-syllabus">
            <div class="par-kpi-top">
              <span class="par-kpi-label">Syllabus</span>
              <span class="par-kpi-ico is-sky">${ico('syllabus', 18)}</span>
            </div>
            <div class="par-kpi-val">${summary.chaptersCompleted}/${summary.totalChapters}</div>
            <div class="par-kpi-bar"><span style="width:${Math.min(100, Math.max(0, summary.overallPrepPct || 0))}%;"></span></div>
            <div class="par-kpi-hint">${summary.overallPrepPct}% completed</div>
          </div>
          <div class="par-kpi-card is-kpi-time">
            <div class="par-kpi-top">
              <span class="par-kpi-label">Today App Time</span>
              <span class="par-kpi-ico is-green">${ico('clock', 18)}</span>
            </div>
            <div class="par-kpi-val" id="par-kpi-time-val">${fmtCompactDur(Math.max(Number(todayTelemetry.seconds || 0), todayActiveSec))}</div>
            <div class="par-kpi-bar is-green"><span style="width:${Math.min(100, Math.round((todayActiveSec / Math.max(1, (effectiveSettings.dailyMinutesGoal || 45) * 60)) * 100))}%;"></span></div>
            <div class="par-kpi-hint" id="par-kpi-time-hint">Active: ${fmtCompactDur(todayActiveSec)} • Idle: ${fmtCompactDur(todayIdleSec)}</div>
          </div>
          <div class="par-kpi-card is-kpi-questions">
            <div class="par-kpi-top">
              <span class="par-kpi-label">Questions</span>
              <span class="par-kpi-ico is-indigo">${ico('check', 18)}</span>
            </div>
            <div class="par-kpi-val">${summary.totalQuestionsPracticed}</div>
            <div class="par-kpi-bar is-indigo"><span style="width:${Math.min(100, Math.max(0, summary.averageAccuracy || 0))}%;"></span></div>
            <div class="par-kpi-hint">${summary.averageAccuracy}% acc • 7d: ${weeklyQuestions}</div>
          </div>
          <div class="par-kpi-card is-kpi-tests">
            <div class="par-kpi-top">
              <span class="par-kpi-label">Tests &amp; Mistakes</span>
              <span class="par-kpi-ico is-amber">${ico('tests', 18)}</span>
            </div>
            <div class="par-kpi-val">${allExams.length} Tests</div>
            <div class="par-kpi-bar is-amber"><span style="width:${pendingMistakeCount > 0 ? Math.min(100, Math.max(12, pendingMistakeCount * 5)) : 100}%;"></span></div>
            <div class="par-kpi-hint">${pendingMistakeCount} mistakes • ${activeLocks.length} locked</div>
          </div>
        </div>

        <nav class="par-desktop-tabs par-no-print" role="tablist" aria-label="Parent Portal Categories">
          <button type="button" class="par-dtab-btn" data-par-tab="overview">${ico('today', 17)} <span>Today</span></button>
          <button type="button" class="par-dtab-btn" data-par-tab="history">${ico('tests', 17)} <span>Tests (${allExams.length})</span></button>
          <button type="button" class="par-dtab-btn" data-par-tab="media">${ico('syllabus', 17)} <span>Syllabus</span></button>
          <button type="button" class="par-dtab-btn" data-par-tab="pyq">${ico('pyq', 17)} <span>PYQ (${readyPyqCount}/11)</span></button>
          <button type="button" class="par-dtab-btn" data-par-tab="settings">${ico('controls', 17)} <span>Controls</span></button>
        </nav>

        <div id="par-tab-panel"></div>

        <div class="card card-sky par-no-print" style="border-radius:16px;">
          <div class="par-refresh-card">
            <div>
              <strong style="color:var(--navy-900);display:inline-flex;align-items:center;gap:6px;">${ico('refresh', 15)} App Update &amp; Hard Refresh</strong>
              <div class="small-note" style="margin-top:2px;">Naye changes turant laane ke liye tap karein — baar-baar Add to Home Screen nahi karna padega.</div>
            </div>
            <button type="button" class="btn btn-primary btn-sm" id="par-hard-refresh-btn" ${!navigator.onLine ? 'disabled' : ''}>
              ${ico('refresh', 14)} Hard Refresh
            </button>
          </div>
        </div>

        <nav class="par-bottom-dock par-no-print" role="tablist" aria-label="Parent Mobile Navigation">
          <button type="button" class="par-dock-btn" data-par-tab="overview">
            ${ico('today', 21)}
            <span>Today</span>
          </button>
          <button type="button" class="par-dock-btn" data-par-tab="history">
            ${ico('tests', 21)}
            <span>Tests</span>
            ${activeLocks.length > 0 ? `<span class="par-dock-badge">${activeLocks.length}</span>` : ''}
          </button>
          <button type="button" class="par-dock-btn" data-par-tab="media">
            ${ico('syllabus', 21)}
            <span>Syllabus</span>
          </button>
          <button type="button" class="par-dock-btn" data-par-tab="pyq">
            ${ico('pyq', 21)}
            <span>PYQ</span>
          </button>
          <button type="button" class="par-dock-btn" data-par-tab="settings">
            ${ico('controls', 21)}
            <span>Controls</span>
          </button>
        </nav>
      </div>
    `;

    container.querySelector('#par-vc-call-btn')?.addEventListener('click', () => {
      global.ARVc?.startParentCall?.();
    });
    container.querySelector('#par-print-report')?.addEventListener('click', () => global.print());
    const triggerManualSync = async () => {
      pendingParentLiveRefresh = false;
      updateParentSyncPill('Syncing...', false);
      await global.ARStorage.hydrateFromServer();
      await rerenderParentPreservingScroll(container);
    };
    container.querySelector('#par-refresh-btn')?.addEventListener('click', triggerManualSync);
    container.querySelector('#par-live-sync-pill')?.addEventListener('click', triggerManualSync);
    container.querySelector('#par-hard-refresh-btn')?.addEventListener('click', () => {
      global.ARApp.hardRefreshApp?.();
    });
    container.querySelector('#par-logout-btn')?.addEventListener('click', async () => {
      if (parentLiveTimerId) {
        global.clearInterval(parentLiveTimerId);
        parentLiveTimerId = null;
      }
      await global.ARAuth.logout();
      global.ARApp.restartApp();
    });

    function switchParentTab(nextTab, opts = {}) {
      const prevTab = activeTab;
      activeTab = validTabs.has(nextTab) ? nextTab : 'overview';
      global._parentActiveTab = activeTab;
      container.querySelectorAll('[data-par-tab]').forEach((btn) => {
        btn.classList.toggle('active', btn.getAttribute('data-par-tab') === activeTab);
      });
      const panel = container.querySelector('#par-tab-panel');
      if (!panel) return;
      if (activeTab === 'overview') renderOverviewTab(panel, ctx);
      else if (activeTab === 'history') renderHistoryTab(panel, ctx);
      else if (activeTab === 'media') renderMediaTab(panel, ctx);
      else if (activeTab === 'pyq') renderPyqTab(panel, ctx);
      else renderSettingsTab(panel, ctx);
      if (opts.preserveScrollY !== undefined) {
        if (Array.isArray(opts.openAccIndices)) {
          const accs = [...container.querySelectorAll('details.par-acc')];
          accs.forEach((el, idx) => {
            if (typeof opts.openAccIndices[idx] === 'boolean') {
              el.toggleAttribute('open', opts.openAccIndices[idx]);
            }
          });
        }
        global.scrollTo({ top: opts.preserveScrollY, behavior: 'instant' });
      } else if (opts.scrollToTop && prevTab !== activeTab) {
        global.scrollTo({ top: 0, behavior: 'smooth' });
      }
    }

    container.querySelectorAll('[data-par-tab]').forEach((btn) => {
      btn.addEventListener('click', () => switchParentTab(btn.getAttribute('data-par-tab'), { scrollToTop: true }));
    });

    container.querySelector('#par-banner-autofill-all')?.addEventListener('click', () => {
      mediaSubView = 'covers';
      global._parentMediaSub = 'covers';
      switchParentTab('media');
      setTimeout(() => {
        const bulkBtn = container.querySelector('#par-yt-autofill-all');
        if (bulkBtn) bulkBtn.click();
      }, 60);
    });

    // =====================================================
    // TAB 1: Today's Report, App Time Map, Mission %, Pending Aging & Mistakes
    // =====================================================
    function renderOverviewTab(panel) {
      const openAccMap = (global._parentOpenAcc && typeof global._parentOpenAcc === 'object')
        ? global._parentOpenAcc
        : (global._parentOpenAcc = { mission: true });
      const accOpenAttr = (key, defaultOpen = false) => {
        const isOpen = Object.prototype.hasOwnProperty.call(openAccMap, key)
          ? Boolean(openAccMap[key])
          : defaultOpen;
        return isOpen ? 'open' : '';
      };

      const todayIso = global.ARStorage.todayKey();
      const yestDate = new Date();
      yestDate.setDate(yestDate.getDate() - 1);
      const yestIso = global.ARStorage.todayKey(yestDate);
      const valid7dSet = new Set(last7.map((d) => d.dateKey));

      const effectiveDateKey = selectedReportPeriod === 'yesterday'
        ? yestIso
        : (selectedReportPeriod === 'today' ? todayIso : selectedReportDateKey);

      const report = buildPeriodQuestionReport({
        periodMode: selectedReportPeriod,
        targetDateKey: effectiveDateKey,
        validDateSet: valid7dSet,
        attempts,
        allExams,
        chapterMap,
        subjectMap,
        questionMap
      });
      const todaySnap = buildPeriodQuestionReport({ periodMode: 'today', targetDateKey: todayIso, attempts, allExams, chapterMap, subjectMap, questionMap });
      const yestSnap = buildPeriodQuestionReport({ periodMode: 'yesterday', targetDateKey: yestIso, attempts, allExams, chapterMap, subjectMap, questionMap });
      const appTimeMap = buildParentAppTimeBreakdown({
        periodMode: selectedReportPeriod,
        targetDateKey: effectiveDateKey,
        validDateSet: valid7dSet,
        studyLogs: effectiveStudyLogs,
        allExams,
        attempts,
        chapterStates
      });

      // Weekly Mon-Sat completed/tested chapters & Accuracy-based Sunday revision plan
      const nowDt = new Date();
      const diffFromMon = (nowDt.getDay() + 6) % 7;
      const monKey = global.ARStorage.todayKey(new Date(nowDt.getTime() - (diffFromMon * 86400000)));
      const satMs = nowDt.getTime() + ((nowDt.getDay() === 0 ? -1 : (6 - nowDt.getDay())) * 86400000);
      const satKey = global.ARStorage.todayKey(new Date(satMs));
      const wkRowsMap = new Map();
      const wkSeenEx = new Set();
      [...(allExams || []), ...(attempts || [])].forEach((ex) => {
        if (!ex || !ex.submittedAt) return;
        const eid = ex.id || ex.attemptId || `${ex.examType}_${ex.chapterId}_${ex.submittedAt}`;
        if (wkSeenEx.has(eid)) return;
        wkSeenEx.add(eid);
        const exType = ex.examType || 'chapter_test';
        if (!['chapter_test', 'daily_chapter', 'parent_assigned_test'].includes(exType)) return;
        const dk = ex.dateKey || global.ARStorage.todayKey(new Date(ex.submittedAt));
        if (dk < monKey || dk > satKey) return;
        const cids = ex.chapterId ? [ex.chapterId] : (Array.isArray(ex.chapterIds) ? ex.chapterIds.slice(0, 1) : []);
        cids.forEach((cid) => {
          const ch = chapterMap.get(cid);
          if (!ch) return;
          const tot = Number(ex.totalQuestions ?? ex.maxScore ?? 0);
          const cor = Number(ex.correctCount ?? ex.score ?? 0);
          const inc = Number(ex.incorrectCount ?? Math.max(0, tot - cor));
          const acc = Number.isFinite(Number(ex.accuracy)) ? Number(ex.accuracy) : (tot > 0 ? Math.round((cor / tot) * 100) : 0);
          const cur = wkRowsMap.get(cid) || {
            chapterId: cid,
            title: ch.title || cid,
            subjectName: ch.subjectName || '',
            completionDateKey: dk,
            totalQuestions: 0,
            correctAnswers: 0,
            incorrectAnswers: 0,
            latestAccuracy: acc,
            attemptsCount: 0,
            lastAt: 0
          };
          cur.attemptsCount += 1;
          cur.totalQuestions += tot;
          cur.correctAnswers += cor;
          cur.incorrectAnswers += inc;
          const subMs = new Date(ex.submittedAt).getTime() || 0;
          if (subMs >= cur.lastAt) {
            cur.lastAt = subMs;
            cur.latestAccuracy = acc;
            cur.completionDateKey = dk;
          }
          wkRowsMap.set(cid, cur);
        });
      });
      const weeklyChapterRows = [...wkRowsMap.values()].map((r) => {
        const tier = r.latestAccuracy >= 90 ? 'parent_control' : (r.latestAccuracy >= 80 ? 'sunday_revision' : 'next_day_retry');
        const statusLabel = tier === 'parent_control' ? 'Parent Control (≥90%)' : (tier === 'sunday_revision' ? 'Sunday Rev (80–89%)' : 'Auto-Retry (<80%)');
        const badgeClass = tier === 'parent_control' ? 'badge-success' : (tier === 'sunday_revision' ? 'badge-warning' : 'badge-danger');
        return { ...r, tier, statusLabel, badgeClass };
      }).sort((a, b) => a.latestAccuracy - b.latestAccuracy || b.lastAt - a.lastAt);
      const sundayRevRows = weeklyChapterRows.filter((r) => r.tier !== 'parent_control');

      let qFilterStatus = 'all';
      let qFilterChapter = 'all';
      let visibleLimit = 20;

      const disc = serverMeta.disciplineLog || {};
      const tw = disc.todayWakeup;
      const hb = disc.heartbeat;
      const hbMins = hb?.activeAt ? Math.max(0, Math.round((Date.now() - hb.activeAt) / 60000)) : null;
      const pushEntries = Object.entries(disc.pushLog || {});
      const ttWake = effectiveSettings?.timetableConfig?.wakeupStart || '08:00';

      const tmIds = Array.isArray(serverMeta.tomorrowPlan?.targetChapterIds) ? serverMeta.tomorrowPlan.targetChapterIds : [];
      const tmSet = new Set(tmIds);
      const weakTodayIds = report.chapterRows
        .filter((c) => c.chapterId && (c.correct + c.wrong) > 0 && Math.round((c.correct / (c.correct + c.wrong)) * 100) < 75 && !tmSet.has(c.chapterId))
        .map((c) => c.chapterId);
      const allDoubts = Array.isArray(serverMeta.studentDoubts) ? serverMeta.studentDoubts : [];
      const pendingDoubts = allDoubts.filter((d) => !d.resolvedAt);

      const { pendingChapters, repeatLowAccChapters, mistakeChapterRows } = chapterInsights;
      const startedPendingCount = pendingChapters.filter((c) => c.inProgress).length;
      const parentWaitingCount = pendingChapters.filter((c) => c.hasParentContent).length;

      const missionAvgPct = dailyMission && dailyMission.items?.length > 0
        ? Math.round(dailyMission.items.reduce((acc, it) => acc + ((it.sectionsCompletedCount || 0) * 20), 0) / dailyMission.items.length)
        : 0;

      const periodLabelMap = {
        today: 'Aaj (Today)',
        yesterday: 'Kal (Yesterday)',
        '7d': 'Last 7 Days',
        all: 'All Time',
        custom: selectedReportDateKey
      };
      const periodHeadingLabel = periodLabelMap[selectedReportPeriod] || selectedReportDateKey;

      const assignChapterMistakeTest = async (chId, chTitle, countHint = 25) => {
        try {
          const res = await global.ARApi.parentAction('assign_custom_test', {
            title: `Mistake Fix: ${String(chTitle || chId).slice(0, 55)}`,
            questionCount: Math.min(25, Math.max(10, Number(countHint) || 10)),
            difficultyMode: 'Mixed',
            mistakesOnly: true,
            chapterIds: [chId]
          });
          if (res?.assignedTest) serverMeta.assignedTests = [res.assignedTest, ...(serverMeta.assignedTests || [])];
          global.ARApp.showToast(`Revision test assigned for "${chTitle}" ✓`, 'success');
        } catch (err) {
          global.ARApp.showToast(err.message || 'Could not assign test.', 'danger');
        }
      };

      const renderPendingChaptersListHtml = () => {
        const q = pendingChSearch.trim().toLowerCase();
        const filtered = pendingChapters.filter((c) => {
          if (pendingChFilter === 'started' && !c.inProgress) return false;
          if (pendingChFilter === 'parent_ready' && !c.hasParentContent) return false;
          if (q && !(`${c.subjectName} ${c.title}`.toLowerCase()).includes(q)) return false;
          return true;
        });
        if (filtered.length === 0) {
          return '<div class="notice-banner is-info">Is filter mein koi pending chapter nahi mila ✓</div>';
        }
        return `
          <div class="par-item-grid">
            ${filtered.slice(0, 24).map((c) => {
              const ageBadge = c.pendingDays !== null
                ? (c.pendingDays === 0 ? 'Today started' : `${c.pendingDays} din se pending`)
                : 'Abhi start nahi hua';
              const isQueued = tmSet.has(c.chapterId);
              const isPriority = effectiveSettings.priorityChapterId === c.chapterId;
              return `
                <div class="par-item-card">
                  <div class="par-item-head">
                    <div style="min-width:0;">
                      <div class="small-note" style="font-weight:700;">${esc(c.subjectName)}</div>
                      <strong style="color:var(--navy-900);">${esc(c.title)}</strong>
                    </div>
                    <span class="badge ${c.completionPct >= 60 ? 'badge-warning' : 'badge-danger'}">${c.completionPct}% (${c.sectionsDone}/5)</span>
                  </div>
                  <div class="progress-track" style="height:6px;margin:4px 0 6px;">
                    <div class="progress-fill" style="width:${c.completionPct}%;"></div>
                  </div>
                  <div class="par-item-metrics" style="margin-bottom:4px;">
                    <span class="par-metric-chip ${c.pendingDays >= 3 ? 'is-wrong' : 'is-warn'}">⏳ ${esc(ageBadge)}</span>
                    ${c.lastVisitDays !== null ? `<span class="par-metric-chip">Last seen: ${c.lastVisitDays === 0 ? 'Today' : `${c.lastVisitDays}d ago`}</span>` : ''}
                    ${c.parentQs > 0 ? `<span class="par-metric-chip is-right">Parent Qs: ${c.parentQs}</span>` : ''}
                  </div>
                  <div class="small-note" style="margin-bottom:6px;">Baaki: <strong>${esc(c.missing.join(', '))}</strong></div>
                  <div class="row-wrap" style="gap:6px;">
                    <button type="button" class="btn ${isPriority ? 'btn-success' : 'btn-secondary'} btn-sm" data-pin-priority="${esc(c.chapterId)}" ${!navigator.onLine ? 'disabled' : ''}>
                      ${isPriority ? '★ Priority ✓' : '★ Pin Priority'}
                    </button>
                    <button type="button" class="btn ${isQueued ? 'btn-success' : 'btn-subtle'} btn-sm" data-tm-toggle="${esc(c.chapterId)}" data-tm-queued="${isQueued}" ${!navigator.onLine ? 'disabled' : ''}>
                      ${isQueued ? 'Kal Queued ✓' : 'Repeat Kal'}
                    </button>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
          ${filtered.length > 24 ? `<div class="small-note" style="margin-top:8px;">Showing top 24 of ${filtered.length} chapters. Use search box to filter specific chapter.</div>` : ''}
        `;
      };

      // Build unified real-time activity feed (latest first)
      const activityEvents = [];
      const pushAct = (ts, kind, icon, title, detail, badgeHtml = '', inspectExamId = '') => {
        const t = Number(ts || 0) || (typeof ts === 'string' ? Date.parse(ts) : 0) || 0;
        if (!t) return;
        activityEvents.push({ ts: t, kind, icon, title, detail, badgeHtml, inspectExamId });
      };
      (allExams || []).slice(0, 25).forEach((ex) => {
        const pct = Number(ex.percentage || 0);
        const cls = pct >= 75 ? 'badge-success' : (pct >= 50 ? 'badge-warning' : 'badge-danger');
        pushAct(
          ex.submittedAt || ex.createdAt,
          'test',
          '📝',
          ex.title || 'Completed Test',
          `Score: ${ex.correctCount ?? ex.score}/${ex.totalQuestions ?? ex.maxScore} • ${global.ARTimer.formatHumanDuration(ex.timeUsedSec || 0)}`,
          `<span class="badge ${cls}">${pct}%</span>`,
          ex.id || ex.attemptId || ''
        );
      });
      (attempts || []).slice(-25).forEach((att) => {
        const ch = att.chapterId ? chapterMap.get(att.chapterId) : null;
        pushAct(
          att.timestamp,
          att.correct ? 'test' : 'wrong',
          att.correct ? '✅' : '❌',
          `Practice: ${ch?.title || att.chapterId || 'Question'}`,
          att.correct ? 'Correct answer solved' : 'Wrong answer (added to Mistakes)',
          `<span class="badge ${att.correct ? 'badge-success' : 'badge-danger'}">${att.correct ? 'Right' : 'Wrong'}</span>`
        );
      });
      Object.entries(chapterStates || {}).forEach(([cid, st]) => {
        if (!st || !st.updatedAt) return;
        const ch = chapterMap.get(cid);
        const doneParts = [
          st.aiNotesDone ? 'Notes' : '',
          st.videoDone ? 'Video' : '',
          st.ncertDone ? 'NCERT' : '',
          st.vocabDone ? 'Vocab' : '',
          st.revisionDone ? 'Revision' : ''
        ].filter(Boolean);
        pushAct(
          st.updatedAt,
          'study',
          '📖',
          ch?.title || cid,
          doneParts.length > 0 ? `Completed: ${doneParts.join(', ')}` : 'Chapter opened / studied',
          `<span class="badge badge-sky">${doneParts.length}/5</span>`
        );
      });
      (serverMeta.recentAiLogs || []).slice(0, 12).forEach((lg) => {
        pushAct(
          lg.createdAt,
          'ai',
          '✨',
          `AI ${lg.feature || 'Helper'}`,
          lg.promptPreview ? String(lg.promptPreview).slice(0, 75) : (lg.chapterId ? (chapterMap.get(lg.chapterId)?.title || lg.chapterId) : 'Used AI tutor'),
          `<span class="badge badge-navy">${esc(lg.status || 'ok')}</span>`
        );
      });
      (allDoubts || []).slice(0, 8).forEach((d) => {
        pushAct(
          d.createdAt,
          'wrong',
          '❓',
          `Doubt: ${d.chapterTitle || d.chapterId || 'Chapter'}`,
          String(d.questionText || d.note || 'Student asked a doubt').slice(0, 75),
          `<span class="badge ${d.resolvedAt ? 'badge-success' : 'badge-danger'}">${d.resolvedAt ? 'Resolved' : 'Pending'}</span>`
        );
      });
      activityEvents.sort((a, b) => b.ts - a.ts);
      const topActivities = activityEvents.slice(0, 20);

      const areaLabels = {
        notes: '📖 Notes',
        video: '🎬 Videos',
        practice: '🎯 Practice',
        tests: '📝 Tests',
        exam: '⏱️ Exams',
        ncert: '📚 NCERT Book',
        vocab: '🔤 Vocab',
        dictionary: '🔎 Dictionary',
        dashboard: '🏠 Dashboard'
      };
      const rawAreas = (appTimeMap && typeof appTimeMap === 'object') ? appTimeMap : (disc.todayStudyLog?.areaSeconds || {});
      const areaEntries = Object.entries(rawAreas)
        .map(([k, v]) => ({ key: k, label: areaLabels[k] || k, sec: Math.max(0, Number(v) || 0) }))
        .filter((x) => x.sec > 0)
        .sort((a, b) => b.sec - a.sec)
        .slice(0, 6);
      const maxAreaSec = areaEntries[0]?.sec || 1;

      panel.innerHTML = `
        <div class="stack" style="gap:14px;">
          <div class="par-cmd-bar">
            <button type="button" class="btn btn-success btn-sm" id="par-live-vc-btn" ${!navigator.onLine ? 'disabled' : ''}>${ico('video', 14)} Video Call Ali</button>
            <button type="button" class="btn btn-secondary btn-sm" id="par-award-star-btn" ${!navigator.onLine ? 'disabled' : ''}>⭐ ${Number(effectiveSettings.rewardStars || 0)} Stars (+1)</button>
            <button type="button" class="btn btn-primary btn-sm" data-par-jump-tab="media" data-par-jump-sub="matrix">🔒 Chapter Lock / Assign</button>
            <button type="button" class="btn btn-secondary btn-sm" data-par-jump-tab="history" data-par-jump-sub="assign">➕ Assign Test</button>
            <button type="button" class="btn btn-secondary btn-sm" data-par-jump-tab="history" data-par-jump-sub="history">📁 Test Folders (${allExams.length})</button>
            <button type="button" class="btn btn-secondary btn-sm" data-par-jump-tab="settings" data-par-jump-sub="alerts">🔔 Send Alert</button>
          </div>

          <div class="par-bento-grid">
            <div class="card par-mod-card is-mod-live" style="border-radius:18px;">
              <div class="row-wrap" style="justify-content:space-between;align-items:center;gap:8px;margin-bottom:10px;">
                <div>
                  <h2 class="section-heading" style="margin:0;display:inline-flex;align-items:center;gap:8px;"><span class="par-mod-ico is-live">${ico('clock', 16)}</span> Live Status &amp; Screen</h2>
                  <p class="small-note" style="margin:2px 0 0;">Ali abhi kya dekh raha hai aur kahan time laga</p>
                </div>
                <div class="row-wrap" style="gap:6px;align-items:center;">
                  <span id="par-live-status-badge" class="badge ${hbMins !== null && hbMins <= 15 ? 'badge-success' : 'badge-neutral'}">
                    ${hbMins !== null ? (hbMins <= 15 ? '● Active Now' : `Last seen ${hbMins}m ago`) : 'Offline'}
                  </span>
                  <span class="badge ${tw?.acknowledgedAt ? 'badge-success' : 'badge-warning'}">
                    ${tw?.acknowledgedAt ? `✓ Awake ${new Date(tw.acknowledgedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : `Wake-up ${esc(ttWake)}`}
                  </span>
                </div>
              </div>
              <div class="par-live-grid">
                <div class="par-live-stat is-green">
                  <span class="small-note">✓ Effective Study</span>
                  <strong id="par-live-active-val">${fmtCompactDur(todayActiveSec)}</strong>
                </div>
                <div class="par-live-stat is-amber">
                  <span class="small-note">⏸ App Idle Time</span>
                  <strong id="par-live-idle-val">${fmtCompactDur(todayIdleSec)}</strong>
                </div>
                <div class="par-live-stat is-sky">
                  <span class="small-note">🎯 Focus Timer</span>
                  <strong id="par-live-focus-val">${todayFocusSessions}x (${fmtCompactDur(todayFocusSec)})</strong>
                </div>
                <div class="par-live-stat">
                  <span class="small-note">📍 Current Screen</span>
                  <strong id="par-live-screen-val" style="font-size:0.86rem;">${esc(hb?.chapterId ? (chapterMap.get(hb.chapterId)?.title || hb.chapterId) : (hb?.route || 'Dashboard'))}</strong>
                </div>
              </div>
              ${areaEntries.length > 0 ? `
                <div style="margin-top:12px;">
                  <div class="small-note" style="font-weight:800;color:var(--navy-900);">Where Ali Spent Time (${esc(periodHeadingLabel)}):</div>
                  <div class="par-area-bars">
                    ${areaEntries.map((ae) => `
                      <div class="par-area-row">
                        <div class="row-wrap" style="justify-content:space-between;font-size:0.78rem;margin-bottom:4px;">
                          <strong>${esc(ae.label)}</strong>
                          <span>${fmtCompactDur(ae.sec)}</span>
                        </div>
                        <div class="progress-track" style="height:5px;">
                          <div class="progress-fill" style="width:${Math.max(8, Math.round((ae.sec / maxAreaSec) * 100))}%;"></div>
                        </div>
                      </div>
                    `).join('')}
                  </div>
                </div>
              ` : ''}
              ${pushEntries.length > 0 || (disc.recentWakeups || []).length > 0 ? `
                <details class="par-acc" style="margin-top:10px;">
                  <summary>Alerts &amp; Wake-Up History (${pushEntries.length} nags today)</summary>
                  <div class="par-acc-body">
                    <div class="row-wrap" style="gap:6px;">
                      ${pushEntries.length > 0
                        ? pushEntries.map(([slot, st]) => `<span class="badge badge-sky">${esc(slot)} #${Number(st) + 1}</span>`).join('')
                        : '<span class="small-note">No missed-slot nags today ✓</span>'}
                    </div>
                    ${(disc.recentWakeups || []).length > 0 ? `
                      <div class="row-wrap" style="gap:6px;margin-top:8px;">
                        <span class="small-note" style="font-weight:700;">Recent Wake-Ups:</span>
                        ${disc.recentWakeups.slice(0, 5).map((w) => `<span class="badge badge-success">${esc((w.dateKey || '').slice(5))}: ${new Date(w.acknowledgedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>`).join('')}
                      </div>
                    ` : ''}
                  </div>
                </details>
              ` : ''}
            </div>

            <div class="card par-mod-card is-mod-report" style="border-radius:18px;">
              <div class="row-wrap" style="justify-content:space-between;align-items:center;gap:8px;margin-bottom:10px;">
                <div>
                  <h2 class="section-heading" style="margin:0;display:inline-flex;align-items:center;gap:8px;"><span class="par-mod-ico is-report">${ico('zap', 16)}</span> Ali&rsquo;s Activity Feed</h2>
                  <p class="small-note" style="margin:2px 0 0;">Tests, Practice, Chapters, AI &amp; Doubts (Latest First)</p>
                </div>
                <span class="badge badge-navy">${topActivities.length} Recent</span>
              </div>
              ${topActivities.length > 0 ? `
                <div class="par-activity-feed">
                  ${topActivities.map((act) => {
                    const icoCls = act.kind === 'test' ? 'is-test' : (act.kind === 'wrong' ? 'is-wrong' : (act.kind === 'ai' ? 'is-ai' : 'is-study'));
                    const tLabel = new Date(act.ts).toLocaleString([], { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
                    return `
                      <div class="par-act-item">
                        <span class="par-act-ico ${icoCls}">${act.icon}</span>
                        <div style="flex:1;min-width:0;">
                          <div class="row-wrap" style="justify-content:space-between;gap:6px;align-items:center;">
                            <strong style="font-size:0.84rem;color:var(--navy-900);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:220px;">${esc(act.title)}</strong>
                            ${act.badgeHtml}
                          </div>
                          <div class="small-note" style="margin-top:2px;">${esc(act.detail)}</div>
                          <div class="row-wrap" style="justify-content:space-between;align-items:center;margin-top:3px;">
                            <span class="small-note" style="font-size:0.71rem;">🕒 ${esc(tLabel)}</span>
                            ${act.inspectExamId ? `<button type="button" class="btn btn-subtle btn-sm" style="padding:2px 8px;font-size:0.72rem;" data-par-feed-inspect="${esc(act.inspectExamId)}">View Qs &rarr;</button>` : ''}
                          </div>
                        </div>
                      </div>
                    `;
                  }).join('')}
                </div>
              ` : '<div class="notice-banner is-info">Abhi tak koi activity record nahi hui hai.</div>'}
            </div>
          </div>

          ${pendingDoubts.length > 0 ? `
            <details class="par-acc par-mod-card is-mod-alert" data-par-acc="doubts" ${accOpenAttr('doubts', false)}>
              <summary>
                <div class="par-acc-left">
                  <span class="par-mod-ico is-alert">${ico('zap', 16)}</span>
                  <div class="par-acc-title-wrap">
                    <span class="par-acc-title">Ali&rsquo;s Live Doubt Queue</span>
                    <span class="par-acc-sub">Shaam ko samjhane ke liye bheje gaye doubts</span>
                  </div>
                </div>
                <div class="par-acc-right">
                  <span class="badge badge-danger">${pendingDoubts.length} Pending</span>
                  <span class="par-acc-chevron">▾</span>
                </div>
              </summary>
              <div class="par-acc-body">
                <div class="par-item-grid">
                  ${pendingDoubts.slice(0, 8).map((d) => `
                    <div class="par-item-card">
                      <div class="par-item-head">
                        <div>
                          <span class="badge badge-sky">${esc(d.subjectName || 'Subject')}</span>
                          <strong style="color:var(--navy-900);display:block;margin-top:4px;">${esc(d.chapterTitle || d.chapterId || 'Chapter')}</strong>
                        </div>
                        <span class="small-note">${new Date(d.createdAt).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })}</span>
                      </div>
                      ${d.questionText ? `<div class="small-note" style="font-weight:700;color:var(--navy-900);">${esc(d.questionText)}</div>` : ''}
                      ${d.note ? `<div class="small-note">Note: ${esc(d.note)}</div>` : ''}
                      <div class="row-wrap" style="gap:6px;margin-top:4px;">
                        <button type="button" class="btn btn-primary btn-sm" data-resolve-doubt="${esc(d.doubtId)}" ${!navigator.onLine ? 'disabled' : ''}>✓ Mark Explained</button>
                        ${d.chapterId ? `<button type="button" class="btn btn-secondary btn-sm" data-pin-priority="${esc(d.chapterId)}" ${!navigator.onLine ? 'disabled' : ''}>Pin Priority</button>` : ''}
                      </div>
                    </div>
                  `).join('')}
                </div>
              </div>
            </details>
          ` : ''}

          ${dailyMission ? `
            <details class="par-acc par-mod-card is-mod-daily" data-par-acc="mission" ${accOpenAttr('mission', true)}>
              <summary>
                <div class="par-acc-left">
                  <span class="par-mod-ico is-daily">${ico('check', 16)}</span>
                  <div class="par-acc-title-wrap">
                    <span class="par-acc-title">${dailyMission.isSundayRevisionOnly ? 'Sunday Revision Day (No New Syllabus)' : 'Today&rsquo;s 4-Chapter Sequence Goal'}</span>
                    <span class="par-acc-sub">${dailyMission.isSundayRevisionOnly ? 'Sirf revision & weekly test' : '1. SST → 2. Science → 3. English → 4. Maths'} &bull; Avg ${missionAvgPct}%</span>
                  </div>
                </div>
                <div class="par-acc-right">
                  <span class="badge ${dailyMission.completedCount >= 4 ? 'badge-success' : 'badge-navy'}">${dailyMission.completedCount}/4 Done</span>
                  <span class="par-acc-chevron">▾</span>
                </div>
              </summary>
              <div class="par-acc-body">
                <div class="progress-track" style="height:8px;margin-bottom:12px;">
                  <div class="progress-fill" style="width:${missionAvgPct}%;"></div>
                </div>
                <div class="par-item-grid">
                  ${dailyMission.items.map((item, idx) => {
                    const ch = item.chapter;
                    const st = ch ? (summary.chapterStats[ch.id] || {}) : {};
                    const secCount = Number(item.sectionsCompletedCount || st.sectionsCompletedCount || 0);
                    const chPct = secCount * 20;
                    const chTodayRow = todaySnap.chapterRows.find((r) => r.chapterId === ch?.id);
                    const isLockedSeq = Boolean(item.locked && !dailyMission.isSundayRevisionOnly);
                    const overrideBadge = item.overrideReason === 'parent_override'
                      ? '<span class="badge badge-navy" style="font-size:0.65rem;margin-left:4px;">Parent Changed</span>'
                      : (item.overrideReason === 'weak_retry'
                        ? '<span class="badge badge-danger" style="font-size:0.65rem;margin-left:4px;">&lt;80% Auto-Retry</span>'
                        : (item.overrideReason === 'priority'
                          ? '<span class="badge badge-warning" style="font-size:0.65rem;margin-left:4px;">★ Priority</span>'
                          : (item.overrideReason === 'study_plan'
                            ? '<span class="badge badge-navy" style="font-size:0.65rem;margin-left:4px;">Parent Plan</span>'
                            : '')));
                    const trackSubMap = {
                      social: ['history', 'geography', 'civics', 'exploring-society'],
                      science: ['science-old', 'science-new'],
                      english: ['english-grammar', 'supplementary'],
                      math: ['math-old', 'math-new']
                    };
                    const trackSubs = trackSubMap[item.key] || [];
                    const trackChOptions = subjects
                      .filter((s) => trackSubs.includes(s.id))
                      .flatMap((s) => (s.chapters || []).map((c) => {
                        const cst = summary.chapterStats[c.id] || {};
                        const accTxt = cst.attemptsCount > 0 ? `${cst.accuracy}%` : 'New';
                        const doneTxt = cst.isCompleted ? ' • 5/5✓' : '';
                        return `<option value="${esc(c.id)}" ${c.id === ch?.id ? 'selected' : ''}>${esc(s.shortName || s.name)}: ${esc(c.title)} (${accTxt}${doneTxt})</option>`;
                      }))
                      .join('');
                    const statusBadge = isLockedSeq
                      ? '<span class="badge badge-neutral">Locked 🔒</span>'
                      : (item.completed
                        ? `<span class="badge badge-success">Done ✓ (${secCount}/5)</span>`
                        : `<span class="badge ${chPct > 0 ? 'badge-warning' : 'badge-sky'}">Active • ${chPct}%</span>`);
                    const secBadges = [
                      { label: 'Notes', done: Boolean(st.aiNotesDone) },
                      { label: 'Daily MCQ', done: Boolean(st.dailyMcqDone) },
                      { label: 'Test', done: Boolean(st.chapterTestDone) },
                      { label: 'Revision', done: Boolean(st.revisionDone) },
                      { label: 'Vocab', done: Boolean(st.vocabDone) }
                    ];
                    return `
                      <div class="par-item-card" style="${isLockedSeq ? 'opacity:0.78;border-style:dashed;' : ''}">
                        <div class="par-item-head">
                          <div>
                            <div class="small-note" style="font-weight:700;">${idx + 1}. ${esc(item.label)} &bull; ${esc(ch?.subjectName || '')}${overrideBadge}</div>
                            <strong style="color:var(--navy-900);">${esc(ch?.title || '—')}</strong>
                          </div>
                          ${statusBadge}
                        </div>
                        <div class="progress-track" style="height:6px;margin:4px 0 6px;">
                          <div class="progress-fill" style="width:${chPct}%;"></div>
                        </div>
                        <div class="row-wrap" style="gap:4px;margin-bottom:6px;">
                          ${secBadges.map((sb) => `<span class="badge ${sb.done ? 'badge-success' : 'badge-neutral'}" style="font-size:0.68rem;padding:2px 6px;">${sb.done ? '✓' : '○'} ${sb.label}</span>`).join('')}
                        </div>
                        <div class="small-note" style="margin-bottom:6px;">
                          ${isLockedSeq
                            ? `🔒 Locked — pehle ${esc(item.lockedByLabel)} complete hoga`
                            : (chTodayRow ? `Aaj: <strong>${chTodayRow.total} Qs</strong> (${chTodayRow.correct} ✓, ${chTodayRow.wrong} ✗)` : (item.completed ? 'Aaj ka chapter complete ✓' : `Baaki: ${esc(item.missing.join(', '))}`))}
                        </div>
                        ${ch?.id ? `
                          <div class="row-wrap" style="gap:6px;margin-bottom:6px;">
                            <button type="button" class="btn ${isLockedSeq ? 'btn-primary' : 'btn-warning'} btn-sm" data-par-lock-ch="${esc(ch.id)}" data-par-lock-next="${isLockedSeq ? 'unlock' : 'lock'}" ${!navigator.onLine ? 'disabled' : ''}>${isLockedSeq ? '🔓 Unlock' : '🔒 Lock'}</button>
                            <button type="button" class="btn btn-danger btn-sm" data-par-rm-today="${esc(ch.id)}" ${!navigator.onLine ? 'disabled' : ''}>× Remove</button>
                            <button type="button" class="btn btn-secondary btn-sm" data-par-pin-ch="${esc(ch.id)}" ${!navigator.onLine ? 'disabled' : ''}>★ Priority</button>
                          </div>
                        ` : ''}
                        ${trackChOptions && !dailyMission.isSundayRevisionOnly ? `
                          <div class="row-wrap" style="gap:5px;align-items:center;">
                            <select class="select" data-par-swap-sel="${esc(item.key)}" style="flex:1;min-width:140px;font-size:0.78rem;padding:5px 8px;">
                              ${trackChOptions}
                            </select>
                            <button type="button" class="btn btn-primary btn-sm" data-par-swap-btn="${esc(item.key)}" ${!navigator.onLine ? 'disabled' : ''}>↻ Change</button>
                          </div>
                        ` : ''}
                      </div>
                    `;
                  }).join('')}
                </div>
                ${dailyMission.items.length === 0 ? `
                  <div class="notice-banner is-info" style="margin-top:8px;">
                    ${dailyMission.isSundayRevisionOnly
                      ? 'Aaj Sunday hai — koi naya syllabus assign nahi hua hai (Pronoun/new chapters auto-blocked). Neeche se koi bhi revision ya custom chapter manually assign karein.'
                      : 'Aaj ke liye koi chapter assigned nahi hai.'}
                  </div>
                ` : ''}
                ${(() => {
                  const exRaw = effectiveSettings?.parentExcludedToday;
                  const exIds = (exRaw && exRaw.dateKey === global.ARStorage.todayKey() && Array.isArray(exRaw.chapterIds)) ? exRaw.chapterIds : [];
                  if (exIds.length === 0) return '';
                  return `
                    <div class="card card-compact" style="margin-top:10px;background:#fef2f2;border:1px solid #fecaca;">
                      <div class="row-wrap" style="justify-content:space-between;align-items:center;gap:6px;">
                        <span class="small-note" style="color:#991b1b;font-weight:700;">Removed Today (${exIds.length}): ${exIds.map((id) => esc(chapterMap.get(id)?.title || id)).join(', ')}</span>
                        <button type="button" class="btn btn-secondary btn-sm" id="par-restore-today-all" ${!navigator.onLine ? 'disabled' : ''}>Restore All</button>
                      </div>
                    </div>
                  `;
                })()}
              </div>
            </details>
          ` : ''}

          <div class="par-acc-toolbar">
            <span class="small-note" style="font-weight:700;color:var(--navy-900);">Detailed Reports &amp; Insights (Tap card to expand)</span>
            <div class="row-wrap" style="gap:6px;">
              <button type="button" class="btn btn-secondary btn-sm" id="par-acc-expand-all">Expand All</button>
              <button type="button" class="btn btn-subtle btn-sm" id="par-acc-collapse-all">Collapse All</button>
            </div>
          </div>

          <details class="par-acc par-mod-card is-mod-report" data-par-acc="activity" ${accOpenAttr('activity', false)}>
            <summary>
              <div class="par-acc-left">
                <span class="par-mod-ico is-report">${ico('tests', 16)}</span>
                <div class="par-acc-title-wrap">
                  <span class="par-acc-title">Question Activity, App Time &amp; AI Summary</span>
                  <span class="par-acc-sub">Aaj vs Kal, area-wise time &amp; chapter filter</span>
                </div>
              </div>
              <div class="par-acc-right">
                <span class="badge badge-sky">Aaj: ${todaySnap.totalQuestions} Qs &bull; ${todaySnap.accuracy}%</span>
                <span class="par-acc-chevron">▾</span>
              </div>
            </summary>
            <div class="par-acc-body">
            <div class="row-wrap" style="justify-content:space-between;align-items:center;gap:10px;margin-bottom:10px;">
              <div class="row-wrap" style="gap:8px;align-items:center;">
                <button type="button" class="btn btn-primary btn-sm" id="par-ai-report-btn" ${!navigator.onLine ? 'disabled' : ''}>
                  ${ico('sparkles', 15)} AI Summary
                </button>
                <select id="par-day-select" class="select" style="min-width:155px;background:var(--white);">
                  ${[...last7].reverse().map((d) => `
                    <option value="${esc(d.dateKey)}" ${d.dateKey === selectedReportDateKey ? 'selected' : ''}>${esc(d.dayLabel)}</option>
                  `).join('')}
                </select>
              </div>
            </div>

            <div class="par-item-card" style="margin-bottom:10px;padding:10px 12px;background:var(--sky-50);">
              <div class="row-wrap" style="justify-content:space-between;align-items:center;gap:8px;">
                <div class="row-wrap" style="gap:8px;align-items:center;">
                  <span class="badge badge-navy">Aaj (Today): ${todaySnap.totalQuestions} Qs (${todaySnap.accuracy}% acc)</span>
                  <span class="badge badge-sky">Kal (Yesterday): ${yestSnap.totalQuestions} Qs (${yestSnap.accuracy}% acc)</span>
                </div>
                <span class="small-note" style="font-weight:700;">
                  ${todaySnap.totalQuestions >= yestSnap.totalQuestions
                    ? `📈 Aaj +${todaySnap.totalQuestions - yestSnap.totalQuestions} zyada vs Kal`
                    : `📉 Aaj ${yestSnap.totalQuestions - todaySnap.totalQuestions} kam vs Kal`}
                </span>
              </div>
            </div>

            <div class="par-subpills" style="margin-bottom:12px;">
              <button type="button" class="par-subpill ${selectedReportPeriod === 'today' ? 'active' : ''}" data-par-period="today">Aaj (${todaySnap.totalQuestions} Qs)</button>
              <button type="button" class="par-subpill ${selectedReportPeriod === 'yesterday' ? 'active' : ''}" data-par-period="yesterday">Kal (${yestSnap.totalQuestions} Qs)</button>
              <button type="button" class="par-subpill ${selectedReportPeriod === '7d' ? 'active' : ''}" data-par-period="7d">Last 7 Days</button>
              <button type="button" class="par-subpill ${selectedReportPeriod === 'all' ? 'active' : ''}" data-par-period="all">All Time (${summary.totalQuestionsPracticed} Qs)</button>
              ${selectedReportPeriod === 'custom' ? `<span class="badge badge-navy">${esc(selectedReportDateKey)}</span>` : ''}
            </div>

            <div id="par-ai-report-box" class="hidden" style="margin-bottom:12px;"></div>

            <div class="par-item-metrics" style="margin-bottom:12px;">
              <span class="par-metric-chip">${ico('tests', 14)} ${esc(periodHeadingLabel)}: ${report.totalQuestions} Qs</span>
              <span class="par-metric-chip is-right">Right: ${report.totalCorrect}</span>
              <span class="par-metric-chip is-wrong">Wrong: ${report.totalWrong}</span>
              <span class="par-metric-chip">Acc: ${report.accuracy}%</span>
              <span class="par-metric-chip">${ico('clock', 14)} Q-Time: ${global.ARTimer.formatHumanDuration(report.totalSec)}</span>
            </div>

            ${appTimeMap.rows.length > 0 || appTimeMap.totalActiveSec > 0 ? `
              <div class="par-item-card" style="margin-bottom:12px;">
                <div class="row-wrap" style="justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px;">
                  <strong style="font-size:0.9rem;color:var(--navy-900);display:inline-flex;align-items:center;gap:6px;">${ico('clock', 15)} App Pe Kahan Kitna Time Diya (${esc(periodHeadingLabel)})</strong>
                  <div class="par-item-metrics">
                    <span class="par-metric-chip is-right">Active: ${fmtCompactDur(appTimeMap.totalActiveSec)}</span>
                    <span class="par-metric-chip is-warn">Idle: ${fmtCompactDur(appTimeMap.totalIdleSec)}</span>
                    <span class="par-metric-chip">Focus: ${appTimeMap.totalFocusSessions}x (${fmtCompactDur(appTimeMap.totalFocusSec)})</span>
                  </div>
                </div>
                ${appTimeMap.rows.length > 0 ? `
                  <div class="stack" style="gap:7px;">
                    ${appTimeMap.rows.map((r) => {
                      const base = Math.max(1, appTimeMap.accountedSec);
                      const pct = Math.max(2, Math.round((r.sec / base) * 100));
                      return `
                        <div>
                          <div class="row-wrap" style="justify-content:space-between;font-size:0.82rem;margin-bottom:3px;">
                            <span style="font-weight:700;color:var(--navy-900);">${esc(r.label)}</span>
                            <span class="small-note"><strong>${global.ARTimer.formatHumanDuration(r.sec)}</strong> (${pct}%)</span>
                          </div>
                          <div class="progress-track" style="height:6px;">
                            <div class="progress-fill" style="width:${pct}%;"></div>
                          </div>
                        </div>
                      `;
                    }).join('')}
                  </div>
                ` : '<div class="small-note">App sections open karne par live breakdown yahan dikhega.</div>'}
              </div>
            ` : ''}

            ${report.totalQuestions > 0 ? `
              <div class="par-item-card" style="margin-bottom:12px;">
                <div class="row-wrap" style="justify-content:space-between;align-items:center;gap:6px;">
                  <strong style="font-size:0.86rem;color:var(--navy-900);display:inline-flex;align-items:center;gap:6px;">${ico('zap', 15)} Speed &amp; Guessing Radar</strong>
                  <div class="par-item-metrics">
                    <span class="par-metric-chip ${report.fastWrongCount > 0 ? 'is-wrong' : 'is-right'}">Fast Guess &lt;15s: ${report.fastWrongCount}</span>
                    <span class="par-metric-chip ${report.slowWrongCount > 0 ? 'is-warn' : ''}">Slow &gt;70s Wrong: ${report.slowWrongCount}</span>
                    <span class="par-metric-chip">Slow Right: ${report.slowRightCount}</span>
                  </div>
                </div>
              </div>
            ` : ''}

            ${tmIds.length > 0 ? `
              <div class="par-item-card" style="margin-bottom:12px;border-left:4px solid var(--navy-900);">
                <div class="row-wrap" style="justify-content:space-between;gap:6px;">
                  <strong style="font-size:0.86rem;color:var(--navy-900);display:inline-flex;align-items:center;gap:6px;">${ico('repeat', 15)} Assigned for Tomorrow (${tmIds.length}/8)</strong>
                  ${serverMeta.tomorrowPlan?.focusNote ? `<span class="small-note">${esc(serverMeta.tomorrowPlan.focusNote)}</span>` : ''}
                </div>
                <div class="row-wrap" style="gap:6px;">
                  ${tmIds.map((id) => {
                    const ch = chapterMap.get(id);
                    return `
                      <span class="badge badge-navy" style="display:inline-flex;align-items:center;gap:6px;">
                        ${esc(ch ? `${ch.subjectName}: ${ch.title}` : id)}
                        <button type="button" data-rem-tm="${esc(id)}" style="background:none;border:none;color:#fff;cursor:pointer;font-weight:800;padding:0;" title="Remove">&times;</button>
                      </span>
                    `;
                  }).join('')}
                </div>
              </div>
            ` : ''}

            ${report.chapterRows.length > 0 ? `
              <div class="row-wrap" style="justify-content:space-between;align-items:center;margin:0 0 8px;gap:8px;">
                <h3 style="margin:0;font-size:0.95rem;color:var(--navy-900);">Chapter-Wise Attempts (${report.chapterRows.length} Chapters)</h3>
                ${weakTodayIds.length > 0 ? `
                  <button type="button" class="btn btn-warning btn-sm" id="par-assign-weak-tm" ${!navigator.onLine ? 'disabled' : ''}>
                    ${ico('repeat', 14)} Repeat All Weak Kal (${weakTodayIds.length})
                  </button>
                ` : ''}
              </div>

              <div class="par-item-grid" style="margin-bottom:14px;">
                ${report.chapterRows.map((c) => {
                  const att = c.correct + c.wrong;
                  const acc = att > 0 ? Math.round((c.correct / att) * 100) : 0;
                  const isWeak = att > 0 && acc < 75;
                  const isQueuedTm = Boolean(c.chapterId && tmSet.has(c.chapterId));
                  return `
                    <div class="par-item-card">
                      <div class="par-item-head">
                        <div style="min-width:0;">
                          <div class="small-note" style="font-weight:700;">${esc(c.subjectName)}</div>
                          <strong style="color:var(--navy-900);">${esc(c.chapterTitle)}</strong>
                        </div>
                        <span class="badge ${acc >= 75 ? 'badge-success' : (acc >= 50 ? 'badge-warning' : 'badge-danger')}">${att > 0 ? `${acc}%` : '—'}</span>
                      </div>
                      <div class="par-item-metrics">
                        <span class="par-metric-chip">${c.total} Qs</span>
                        <span class="par-metric-chip">${c.sessionsCount || 1}x Attempts</span>
                        <span class="par-metric-chip is-right">${c.correct} ✓</span>
                        <span class="par-metric-chip is-wrong">${c.wrong} ✗</span>
                        <span class="par-metric-chip">${ico('clock', 12)} ${global.ARTimer.formatHumanDuration(c.timeSec)}</span>
                      </div>
                      ${c.chapterId ? `
                        <button type="button" class="btn ${isQueuedTm ? 'btn-success' : (isWeak ? 'btn-warning' : 'btn-subtle')} btn-sm" data-tm-toggle="${esc(c.chapterId)}" data-tm-queued="${isQueuedTm}" ${!navigator.onLine ? 'disabled' : ''}>
                          ${ico('repeat', 14)} ${isQueuedTm ? 'Assigned Tomorrow ✓' : (isWeak ? 'Weak! Repeat Tomorrow' : 'Assign Tomorrow')}
                        </button>
                      ` : ''}
                    </div>
                  `;
                }).join('')}
              </div>

              <details class="par-acc">
                <summary>Question-by-Question Log (${report.totalQuestions} Qs — Tap to View)</summary>
                <div class="par-acc-body">
                  <div class="par-subpills" style="margin-bottom:8px;">
                    <button type="button" class="par-subpill active" data-par-qf="all">All (${report.totalQuestions})</button>
                    <button type="button" class="par-subpill" data-par-qf="wrong">Wrong (${report.totalWrong})</button>
                    <button type="button" class="par-subpill" data-par-qf="fast">Fast &lt;15s (${report.fastWrongCount})</button>
                    <button type="button" class="par-subpill" data-par-qf="right">Right (${report.totalCorrect})</button>
                    <button type="button" class="par-subpill" data-par-qf="slow">Slow &gt;70s</button>
                  </div>
                  <select id="par-qch-filter" class="select" style="background:var(--white);margin-bottom:10px;">
                    <option value="all">All Chapters (${report.chapterRows.length})</option>
                    ${report.chapterRows.map((c) => `<option value="${esc(c.chapterId || c.chapterTitle)}">${esc(c.subjectName)}: ${esc(c.chapterTitle)} (${c.total})</option>`).join('')}
                  </select>
                  <div id="par-day-q-list" class="stack" style="gap:8px;"></div>
                </div>
              </details>
            ` : `<div class="notice-banner is-info">${esc(periodHeadingLabel)} me Ali ne abhi tak koi question solve nahi kiya hai.</div>`}
            </div>
          </details>

          <details class="par-acc par-mod-card is-mod-locks" data-par-acc="repeat" ${accOpenAttr('repeat', false)}>
            <summary>
              <div class="par-acc-left">
                <span class="par-mod-ico is-locks">${ico('repeat', 16)}</span>
                <div class="par-acc-title-wrap">
                  <span class="par-acc-title">Repeated Attempts, Low Accuracy (&lt;100%)</span>
                  <span class="par-acc-sub">Jahan Ali baar-baar test de raha par 100% nahi aaya</span>
                </div>
              </div>
              <div class="par-acc-right">
                <span class="badge ${repeatLowAccChapters.length > 0 ? 'badge-warning' : 'badge-success'}">${repeatLowAccChapters.length} Ch</span>
                <span class="par-acc-chevron">▾</span>
              </div>
            </summary>
            <div class="par-acc-body">
              <p class="small-note" style="margin-top:0;">Wo chapters (khaaskar Parent-uploaded MCQs/PDF wale) jahan Ali baar-baar test/practice de raha hai par abhi tak 100% accuracy nahi laaya:</p>
              ${repeatLowAccChapters.length > 0 ? `
                <div class="par-item-grid">
                  ${repeatLowAccChapters.slice(0, 18).map((c) => `
                    <div class="par-item-card">
                      <div class="par-item-head">
                        <div style="min-width:0;">
                          <div class="small-note" style="font-weight:700;">
                            ${esc(c.subjectName)}
                            ${c.parentQs > 0 ? ` • <span style="color:var(--sky-700);">Parent Qs: ${c.parentQs}</span>` : ''}
                          </div>
                          <strong style="color:var(--navy-900);">${esc(c.title)}</strong>
                        </div>
                        <span class="badge ${c.overallAcc < 60 ? 'badge-danger' : 'badge-warning'}">${c.overallAcc}% Acc</span>
                      </div>
                      <div class="par-item-metrics">
                        <span class="par-metric-chip">${c.sessionsCount}x Sessions</span>
                        <span class="par-metric-chip">${c.totalQAttempted} Qs Tried</span>
                        ${c.latestExamAcc !== null ? `<span class="par-metric-chip">Latest: ${c.latestExamAcc}%</span>` : ''}
                        ${c.bestExamAcc > 0 ? `<span class="par-metric-chip is-right">Best: ${c.bestExamAcc}%</span>` : ''}
                        ${c.isLocked ? `<span class="par-metric-chip is-wrong">🔒 Lock (${c.lockTries}x)</span>` : ''}
                      </div>
                      <div class="row-wrap" style="gap:6px;">
                        <button type="button" class="btn btn-secondary btn-sm" data-pin-priority="${esc(c.chapterId)}" ${!navigator.onLine ? 'disabled' : ''}>★ Pin Priority</button>
                        <button type="button" class="btn btn-primary btn-sm" data-assign-ch-fix="${esc(c.chapterId)}" data-assign-ch-title="${esc(c.title)}" ${!navigator.onLine ? 'disabled' : ''}>Assign Revision Test</button>
                      </div>
                    </div>
                  `).join('')}
                </div>
              ` : '<div class="notice-banner is-info">Abhi koi aisa repeated low-accuracy chapter nahi mila ✓</div>'}
            </div>
          </details>

          <details class="par-acc par-mod-card is-mod-alert" data-par-acc="mistakes" ${accOpenAttr('mistakes', false)}>
            <summary>
              <div class="par-acc-left">
                <span class="par-mod-ico is-alert">${ico('zap', 16)}</span>
                <div class="par-acc-title-wrap">
                  <span class="par-acc-title">Chapter-Wise Mistakes Frequency</span>
                  <span class="par-acc-sub">Kis chapter mein kitni baar galtiyan hui hain</span>
                </div>
              </div>
              <div class="par-acc-right">
                <span class="badge ${pendingMistakeCount > 0 ? 'badge-danger' : 'badge-success'}">${pendingMistakeCount} Pending</span>
                <span class="par-acc-chevron">▾</span>
              </div>
            </summary>
            <div class="par-acc-body">
              <p class="small-note" style="margin-top:0;">Kis chapter me Ali ne kul kitni baar galtiyan ki hain, repeated wrong questions, aur pending vs revised count:</p>
              ${mistakeChapterRows.length > 0 ? `
                <div class="par-item-grid">
                  ${mistakeChapterRows.slice(0, 18).map((m) => `
                    <div class="par-item-card">
                      <div class="par-item-head">
                        <div style="min-width:0;">
                          <div class="small-note" style="font-weight:700;">${esc(m.subjectName)}</div>
                          <strong style="color:var(--navy-900);">${esc(m.title)}</strong>
                        </div>
                        <span class="badge ${m.pendingCount > 0 ? 'badge-danger' : 'badge-success'}">${m.totalWrongEvents}x Galtiyan</span>
                      </div>
                      <div class="par-item-metrics">
                        <span class="par-metric-chip is-wrong">${m.uniqueQuestions} Unique Qs</span>
                        ${m.repeatedQuestions > 0 ? `<span class="par-metric-chip is-warn">Repeated ≥2x: ${m.repeatedQuestions}</span>` : ''}
                        <span class="par-metric-chip">Pending: ${m.pendingCount}</span>
                        <span class="par-metric-chip is-right">Revised: ${m.revisedCount}</span>
                      </div>
                      <div class="row-wrap" style="justify-content:space-between;align-items:center;gap:6px;">
                        <span class="small-note">${m.lastMistakeAt ? `Last: ${new Date(m.lastMistakeAt).toLocaleDateString()}` : ''}</span>
                        ${m.pendingCount > 0 && chapterMap.has(m.chapterId) ? `
                          <button type="button" class="btn btn-warning btn-sm" data-assign-ch-mistakes="${esc(m.chapterId)}" data-assign-ch-title="${esc(m.title)}" data-assign-ch-cnt="${m.pendingCount}" ${!navigator.onLine ? 'disabled' : ''}>
                            Mistakes Test (${Math.min(25, m.pendingCount)})
                          </button>
                        ` : ''}
                      </div>
                    </div>
                  `).join('')}
                </div>
              ` : '<div class="notice-banner is-info">Abhi tak koi mistake record nahi hui hai ✓</div>'}
            </div>
          </details>

          <details class="par-acc par-mod-card is-mod-mission" data-par-acc="pending" ${accOpenAttr('pending', false)}>
            <summary>
              <div class="par-acc-left">
                <span class="par-mod-ico is-mission">${ico('clock', 16)}</span>
                <div class="par-acc-title-wrap">
                  <span class="par-acc-title">Pending Chapters Aging</span>
                  <span class="par-acc-sub">${pendingChapters.length}/${summary.totalChapters} chapters abhi complete nahi hue</span>
                </div>
              </div>
              <div class="par-acc-right">
                <span class="badge badge-warning">${startedPendingCount} Started</span>
                <span class="par-acc-chevron">▾</span>
              </div>
            </summary>
            <div class="par-acc-body">
              <div class="row-wrap" style="justify-content:space-between;gap:8px;margin-bottom:10px;align-items:center;">
                <div class="par-subpills" style="padding:0;">
                  <button type="button" class="par-subpill ${pendingChFilter === 'started' ? 'active' : ''}" data-pending-filter="started">Started &amp; Adhoora (${startedPendingCount})</button>
                  <button type="button" class="par-subpill ${pendingChFilter === 'parent_ready' ? 'active' : ''}" data-pending-filter="parent_ready">Parent Content Ready (${parentWaitingCount})</button>
                  <button type="button" class="par-subpill ${pendingChFilter === 'all' ? 'active' : ''}" data-pending-filter="all">All Pending (${pendingChapters.length})</button>
                </div>
                <input id="par-pending-search" type="search" class="input" style="max-width:220px;background:var(--white);" value="${esc(pendingChSearch)}" placeholder="Search chapter or book...">
              </div>
              <div id="par-pending-chapters-host">${renderPendingChaptersListHtml()}</div>
            </div>
          </details>

          <details class="par-acc par-mod-card is-mod-assign" data-par-acc="weekly_assign" ${accOpenAttr('weekly_assign', false)}>
            <summary>
              <div class="par-acc-left">
                <span class="par-mod-ico is-assign">${ico('calendar', 16)}</span>
                <div class="par-acc-title-wrap">
                  <span class="par-acc-title">Mon&ndash;Sat Completed Chapters &amp; Sunday Revision</span>
                  <span class="par-acc-sub">≥90% Parent Control &bull; 80&ndash;89% Sunday &bull; &lt;80% Next-Day Auto-Retry</span>
                </div>
              </div>
              <div class="par-acc-right">
                <span class="badge badge-navy">${weeklyChapterRows.length} Ch &bull; ${sundayRevRows.length} Rev</span>
                <span class="par-acc-chevron">▾</span>
              </div>
            </summary>
            <div class="par-acc-body">
              <div class="row-wrap" style="justify-content:space-between;align-items:center;gap:8px;margin-bottom:10px;">
                <span class="small-note">Week: <strong>${esc(monKey)}</strong> &rarr; <strong>${esc(satKey)}</strong> (No new syllabus on Sunday)</span>
                ${weeklyChapterRows.length > 0 ? `
                  <div class="row-wrap" style="gap:6px;">
                    <button type="button" class="btn btn-secondary btn-sm" id="par-wk-sel-weak">Select Weak (&lt;90%)</button>
                    <button type="button" class="btn btn-primary btn-sm" id="par-wk-assign-test" ${!navigator.onLine ? 'disabled' : ''}>Assign Combined Weekly Test</button>
                  </div>
                ` : ''}
              </div>
              ${(() => {
                const wkAssignedTests = (Array.isArray(serverMeta.assignedTests) ? serverMeta.assignedTests : []);
                const allChOpts = subjects.flatMap((s) => (s.chapters || []).map((c) => {
                  const cst = summary.chapterStats[c.id] || {};
                  const accTxt = cst.attemptsCount > 0 ? `${cst.accuracy}%` : 'New';
                  return `<option value="${esc(c.id)}">${esc(s.shortName || s.name)} — ${esc(c.title)} (${accTxt})</option>`;
                })).join('');
                return `
                  <div class="card card-compact" style="margin-bottom:10px;background:var(--bg-subtle);border:1px solid var(--border-light);">
                    <div class="row-wrap" style="gap:8px;align-items:center;">
                      <select id="par-wk-add-ch" class="select" style="flex:1;min-width:200px;background:var(--white);">
                        <option value="">+ Manually assign any chapter to Today / Sunday...</option>
                        ${allChOpts}
                      </select>
                      <button type="button" class="btn btn-primary btn-sm" id="par-wk-add-today-btn" ${!navigator.onLine ? 'disabled' : ''}>+ Add to Today</button>
                    </div>
                  </div>
                  ${wkAssignedTests.length > 0 ? `
                    <div class="card card-compact" style="margin-bottom:10px;background:#fffbeb;border:1px solid #fde68a;">
                      <strong style="font-size:0.84rem;color:var(--navy-900);display:block;margin-bottom:6px;">Active Assigned / Weekly Tests (${wkAssignedTests.length})</strong>
                      <div class="stack" style="gap:6px;">
                        ${wkAssignedTests.map((t) => `
                          <div class="row-wrap" style="justify-content:space-between;align-items:center;gap:8px;background:var(--white);padding:7px 10px;border-radius:10px;border:1px solid var(--border-light);">
                            <div style="min-width:0;flex:1;">
                              <strong style="font-size:0.84rem;color:var(--navy-900);">${esc(t.title)}</strong>
                              <span class="small-note" style="margin-left:6px;">${t.questionCount} Qs &bull; ${t.status === 'completed' ? `${t.lastScore}/${t.lastTotal}` : 'Pending'}</span>
                            </div>
                            <button type="button" class="btn btn-danger btn-sm" data-par-del-wk-test="${esc(t.testId)}" ${!navigator.onLine ? 'disabled' : ''}>× Remove</button>
                          </div>
                        `).join('')}
                      </div>
                    </div>
                  ` : ''}
                `;
              })()}
              ${weeklyChapterRows.length > 0 ? `
                <div class="par-compact-list">
                  ${weeklyChapterRows.map((r) => `
                    <label class="par-exam-row" style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 12px;cursor:pointer;">
                      <div class="row-wrap" style="gap:10px;align-items:center;min-width:0;flex:1;">
                        <input type="checkbox" data-wk-ch="${esc(r.chapterId)}" ${r.tier !== 'parent_control' ? 'checked' : ''}>
                        <div class="par-exam-row-main">
                          <div class="par-exam-row-title">${esc(r.title)}</div>
                          <div class="par-exam-row-meta">
                            <strong>${esc(r.subjectName)}</strong>
                            <span>${esc(r.completionDateKey)}</span>
                            <span>${r.totalQuestions} Qs (${r.correctAnswers}✓ / ${r.incorrectAnswers}✗)</span>
                          </div>
                        </div>
                      </div>
                      <div class="par-acc-right">
                        <span class="badge ${r.badgeClass}">${r.latestAccuracy}% &bull; ${esc(r.statusLabel)}</span>
                      </div>
                    </label>
                  `).join('')}
                </div>
                ${sundayRevRows.length > 0 ? `
                  <div class="card card-compact card-sky" style="margin-top:10px;">
                    <strong style="font-size:0.84rem;color:var(--navy-900);">Auto Sunday Revision Schedule (${sundayRevRows.length} Chapters)</strong>
                    <div class="par-item-metrics" style="margin-top:6px;">
                      ${sundayRevRows.map((s, idx) => {
                        const mins = s.latestAccuracy < 80 ? (sundayRevRows.length > 5 ? 30 : 40) : 25;
                        return `<span class="par-metric-chip ${s.latestAccuracy < 80 ? 'is-wrong' : 'is-warn'}">${idx + 1}. ${esc(s.title)} (${mins}m • ${s.latestAccuracy}%)</span>`;
                      }).join('')}
                    </div>
                  </div>
                ` : ''}
              ` : '<div class="notice-banner is-info">Is Mon&ndash;Sat week mein abhi koi chapter test complete nahi hua hai.</div>'}
            </div>
          </details>

          ${jmiReadiness ? `
            <details class="par-acc par-mod-card is-mod-mission" data-par-acc="jmi" ${accOpenAttr('jmi', false)}>
              <summary>
                <div class="par-acc-left">
                  <span class="par-mod-ico is-daily">${ico('target', 16)}</span>
                  <div class="par-acc-title-wrap">
                    <span class="par-acc-title">JMI Entrance 2027 Readiness</span>
                    <span class="par-acc-sub">${jmiReadiness.daysLeft} days left &bull; Subject-wise projected score</span>
                  </div>
                </div>
                <div class="par-acc-right">
                  <span class="badge ${jmiReadiness.totalProjected >= 75 ? 'badge-success' : 'badge-navy'}">${jmiReadiness.totalProjected}/100</span>
                  <span class="par-acc-chevron">▾</span>
                </div>
              </summary>
              <div class="par-acc-body">
                <div class="par-live-grid">
                  ${jmiReadiness.pillars.map((p) => `
                    <div class="par-live-stat ${p.pct >= 75 ? 'is-green' : (p.pct >= 45 ? 'is-sky' : 'is-amber')}">
                      <span class="small-note">${esc(p.label)}</span>
                      <strong>${p.projectedMarks}/${p.maxMarks} <span class="small-note">(${p.avgAcc}% acc)</span></strong>
                    </div>
                  `).join('')}
                </div>
              </div>
            </details>
          ` : ''}

          <details class="par-acc" data-par-acc="weekly" ${accOpenAttr('weekly', false)}>
            <summary>
              <div class="par-acc-left">
                <span class="par-mod-ico is-report">${ico('barChart', 16)}</span>
                <div class="par-acc-title-wrap">
                  <span class="par-acc-title">Weekly Report Card &amp; Weak Areas</span>
                  <span class="par-acc-sub">7d: ${weeklyQuestions} Qs &bull; ${global.ARTimer.formatHumanDuration(weeklySeconds)}</span>
                </div>
              </div>
              <div class="par-acc-right">
                <span class="badge badge-sky">Acc ${summary.averageAccuracy}%</span>
                <span class="par-acc-chevron">▾</span>
              </div>
            </summary>
            <div class="par-acc-body">
              <div class="row-wrap" style="gap:8px;margin-bottom:12px;">
                <button type="button" class="btn btn-secondary btn-sm" id="par-weekly-wa-btn">WhatsApp Weekly</button>
                <button type="button" class="btn btn-primary btn-sm" id="par-weekly-print-btn">${ico('printer', 14)} Report Card</button>
                <button type="button" class="btn btn-sky btn-sm" id="par-weekly-csv-btn">&#11015; Export CSV</button>
              </div>
              <div class="grid-2">
                <div class="stack" style="gap:6px;">
                  ${[...last7].reverse().map((d) => `
                    <div class="par-item-card" style="padding:10px 12px;">
                      <div class="row-wrap" style="justify-content:space-between;">
                        <strong>${esc(d.dayLabel)}</strong>
                        <div class="par-item-metrics">
                          <span class="par-metric-chip">${d.questionsPracticed} Qs</span>
                          <span class="par-metric-chip">${global.ARTimer.formatHumanDuration(d.seconds)}</span>
                          ${d.mockTestsCompleted > 0 ? `<span class="par-metric-chip is-right">${d.mockTestsCompleted} Mock</span>` : ''}
                        </div>
                      </div>
                    </div>
                  `).join('')}
                </div>
                <div>
                  <h3 style="margin:0 0 8px;font-size:0.95rem;color:var(--navy-900);">Subject Accuracy</h3>
                  ${summary.totalQuestionsPracticed > 0
                    ? global.ARAnalytics.renderBarList(subBarItems, 'percentage', 'name')
                    : '<p class="small-note">No practice or exam attempts yet.</p>'}
                  <div style="margin-top:12px;">
                    <strong class="small-note">Weak Subjects (&lt;75%):</strong>
                    <div class="row-wrap" style="margin-top:6px;gap:6px;">
                      ${weakSubjects.length ? weakSubjects.map((s) => `<span class="badge badge-warning">${esc(s.shortName)}: ${s.accuracy}%</span>`).join('') : '<span class="small-note">None flagged</span>'}
                    </div>
                  </div>
                  <div style="margin-top:10px;">
                    <strong class="small-note">Weak Chapters (&lt;75%):</strong>
                    <div class="row-wrap" style="margin-top:6px;gap:6px;">
                      ${weakChapters.length ? weakChapters.slice(0, 6).map((c) => `<span class="badge badge-danger">${esc(c.title)} (${c.accuracy}%)</span>`).join('') : '<span class="small-note">None flagged</span>'}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </details>
        </div>
      `;

      function drawFilteredDayQuestions() {
        const host = panel.querySelector('#par-day-q-list');
        if (!host) return;
        const filtered = report.entries.filter((e) => {
          if (qFilterChapter !== 'all' && (e.chapterId || e.chapterTitle) !== qFilterChapter) return false;
          if (qFilterStatus === 'wrong') return e.isAttempted && !e.isCorrect;
          if (qFilterStatus === 'fast') return e.isFastGuess;
          if (qFilterStatus === 'right') return e.isCorrect;
          if (qFilterStatus === 'slow') return e.timeSpentSec > 70;
          return true;
        });

        if (filtered.length === 0) {
          host.innerHTML = '<p class="small-note" style="margin:0;">Is filter mein koi question nahi mila.</p>';
          return;
        }
        const slice = filtered.slice(0, visibleLimit);
        host.innerHTML = `
          ${slice.map((e, i) => {
            const statusBadge = !e.isAttempted
              ? '<span class="badge badge-neutral">Skipped</span>'
              : (e.isCorrect ? '<span class="badge badge-success">Right ✓</span>' : '<span class="badge badge-danger">Wrong ✗</span>');
            return `
              <div class="par-item-card">
                <div class="row-wrap" style="justify-content:space-between;gap:6px;">
                  <div class="row-wrap" style="gap:5px;">
                    <span class="badge badge-navy">#${i + 1}</span>
                    ${statusBadge}
                    <span class="badge ${e.timeSpentSec > 70 ? 'badge-warning' : 'badge-sky'}">${e.timeSpentSec}s</span>
                    ${e.isFastGuess ? '<span class="badge badge-danger">Fast Guess</span>' : ''}
                  </div>
                  <span class="small-note">${esc(e.subjectName)} &bull; ${new Date(e.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                </div>
                <div class="small-note" style="font-weight:700;">${esc(e.chapterTitle)}</div>
                <div style="font-weight:700;color:var(--navy-900);">${esc(e.questionText)}</div>
                <div class="small-note">
                  Ali: <strong>${e.isAttempted ? `${LETTERS[e.selectedIndex]}. ${esc(e.options?.[e.selectedIndex] || '')}` : 'Skipped'}</strong><br>
                  Correct: <strong style="color:var(--success-text);">${LETTERS[e.correctIndex]}. ${esc(e.options?.[e.correctIndex] || '')}</strong>
                </div>
              </div>
            `;
          }).join('')}
          ${filtered.length > visibleLimit ? `
            <button type="button" class="btn btn-secondary btn-sm" id="par-day-q-more">
              Show More (${filtered.length - visibleLimit} remaining)
            </button>
          ` : ''}
        `;
        host.querySelector('#par-day-q-more')?.addEventListener('click', () => {
          visibleLimit += 20;
          drawFilteredDayQuestions();
        });
      }

      drawFilteredDayQuestions();

      panel.querySelectorAll('details[data-par-acc]').forEach((det) => {
        det.addEventListener('toggle', () => {
          const key = det.getAttribute('data-par-acc');
          if (!key) return;
          openAccMap[key] = Boolean(det.open);
        });
      });
      panel.querySelector('#par-acc-expand-all')?.addEventListener('click', () => {
        panel.querySelectorAll('details[data-par-acc]').forEach((det) => {
          det.open = true;
          const key = det.getAttribute('data-par-acc');
          if (key) openAccMap[key] = true;
        });
      });
      panel.querySelector('#par-acc-collapse-all')?.addEventListener('click', () => {
        panel.querySelectorAll('details[data-par-acc]').forEach((det) => {
          det.open = false;
          const key = det.getAttribute('data-par-acc');
          if (key) openAccMap[key] = false;
        });
      });

      panel.querySelectorAll('[data-par-jump-tab]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const targetTab = btn.getAttribute('data-par-jump-tab') || 'overview';
          const targetSub = btn.getAttribute('data-par-jump-sub') || '';
          if (targetTab === 'media' && targetSub) global._parentMediaSub = targetSub;
          if (targetTab === 'history' && targetSub) {
            testsSubView = targetSub;
            global._parentTestsSub = targetSub;
          }
          if (targetTab === 'settings' && targetSub) global._parentSettingsSub = targetSub;
          switchParentTab(targetTab, { scrollToTop: true });
        });
      });

      panel.querySelectorAll('[data-par-feed-inspect]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const eid = btn.getAttribute('data-par-feed-inspect');
          let ex = allExams.find((x) => (x.id === eid || x.attemptId === eid));
          if (!ex) return;
          if ((!ex.items || ex.items.length === 0) && navigator.onLine && global.ARApi?.getExamAttempt) {
            try {
              const res = await global.ARApi.getExamAttempt(eid);
              if (res?.exam) ex = res.exam;
            } catch (_e) {}
          }
          openExamInspectModal(ex, esc);
        });
      });

      panel.querySelectorAll('[data-par-lock-ch]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const chapterId = btn.getAttribute('data-par-lock-ch');
          const lockState = btn.getAttribute('data-par-lock-next') || 'lock';
          if (!chapterId) return;
          const prevText = btn.textContent;
          const prevClass = btn.className;
          btn.disabled = true;
          btn.textContent = lockState === 'unlock' ? '🔓 Unlocking...' : '🔒 Locking...';
          try {
            const res = await global.ARApi.parentAction('toggle_chapter_lock', { chapterId, lockState });
            await global.ARStorage?.applyParentActionLocally?.(res);
            if (res?.settings) {
              effectiveSettings = res.settings;
              if (cachedServerMeta) cachedServerMeta.studentSettings = res.settings;
            }
            const nextIsLocked = lockState === 'lock';
            btn.setAttribute('data-par-lock-next', nextIsLocked ? 'unlock' : 'lock');
            btn.className = `btn ${nextIsLocked ? 'btn-primary' : 'btn-warning'} btn-sm`;
            btn.textContent = nextIsLocked ? '🔓 Unlock' : '🔒 Lock';
            btn.disabled = !navigator.onLine;
            const chTitle = chapterMap.get(chapterId)?.title || chapterId;
            global.ARApp.showToast(`"${chTitle}" ${lockState === 'unlock' ? 'Unlocked 🔓' : 'Locked 🔒'} ✓`, 'success');
          } catch (err) {
            btn.className = prevClass;
            btn.textContent = prevText;
            btn.disabled = !navigator.onLine;
            global.ARApp.showToast(err.message || 'Could not update chapter lock.', 'danger');
          }
        });
      });

      panel.querySelectorAll('[data-par-swap-btn]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const trackKey = btn.getAttribute('data-par-swap-btn');
          const sel = panel.querySelector(`[data-par-swap-sel="${trackKey}"]`);
          const chapterId = sel?.value || '';
          if (!trackKey || !chapterId) return;
          btn.disabled = true;
          try {
            const res = await global.ARApi.parentAction('parent_manage_today_chapter', {
              mode: 'set_track',
              trackKey,
              chapterId
            });
            await global.ARStorage?.applyParentActionLocally?.(res);
            if (res?.settings) {
              effectiveSettings = res.settings;
              if (cachedServerMeta) cachedServerMeta.studentSettings = res.settings;
            }
            if (res?.studyPlan) {
              serverMeta.studyPlan = res.studyPlan;
              if (cachedServerMeta) cachedServerMeta.studyPlan = res.studyPlan;
            }
            const chTitle = chapterMap.get(chapterId)?.title || chapterId;
            global.ARApp.showToast(`${trackKey.toUpperCase()} chapter changed to "${chTitle}" ✓`, 'success');
            await rerenderParentPreservingScroll(container, { skipOverview: true });
          } catch (err) {
            btn.disabled = !navigator.onLine;
            global.ARApp.showToast(err.message || 'Could not change chapter.', 'danger');
          }
        });
      });
      panel.querySelectorAll('[data-par-rm-today]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const chapterId = btn.getAttribute('data-par-rm-today');
          if (!chapterId) return;
          btn.disabled = true;
          try {
            const res = await global.ARApi.parentAction('parent_manage_today_chapter', { mode: 'remove', chapterId });
            await global.ARStorage?.applyParentActionLocally?.(res);
            if (res?.settings) {
              effectiveSettings = res.settings;
              if (cachedServerMeta) cachedServerMeta.studentSettings = res.settings;
            }
            if (res?.studyPlan) {
              serverMeta.studyPlan = res.studyPlan;
              if (cachedServerMeta) cachedServerMeta.studyPlan = res.studyPlan;
            }
            global.ARApp.showToast('Chapter removed from Today ✓', 'success');
            await rerenderParentPreservingScroll(container, { skipOverview: true });
          } catch (err) {
            btn.disabled = !navigator.onLine;
            global.ARApp.showToast(err.message || 'Could not remove chapter.', 'danger');
          }
        });
      });
      panel.querySelectorAll('[data-par-pin-ch]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const chapterId = btn.getAttribute('data-par-pin-ch');
          if (!chapterId) return;
          btn.disabled = true;
          try {
            const res = await global.ARApi.parentAction('pin_priority_chapter', { chapterId });
            await global.ARStorage?.applyParentActionLocally?.(res);
            if (res?.settings) {
              effectiveSettings = res.settings;
              if (cachedServerMeta) cachedServerMeta.studentSettings = res.settings;
            }
            global.ARApp.showToast('Pinned as priority chapter ✓', 'success');
            await rerenderParentPreservingScroll(container, { skipOverview: true });
          } catch (err) {
            btn.disabled = !navigator.onLine;
            global.ARApp.showToast(err.message || 'Could not pin chapter.', 'danger');
          }
        });
      });
      panel.querySelector('#par-restore-today-all')?.addEventListener('click', async () => {
        const btn = panel.querySelector('#par-restore-today-all');
        if (btn) btn.disabled = true;
        try {
          const res = await global.ARApi.parentAction('parent_manage_today_chapter', { mode: 'clear_excluded' });
          await global.ARStorage?.applyParentActionLocally?.(res);
          if (res?.settings) {
            effectiveSettings = res.settings;
            if (cachedServerMeta) cachedServerMeta.studentSettings = res.settings;
          }
          if (res?.studyPlan) {
            serverMeta.studyPlan = res.studyPlan;
            if (cachedServerMeta) cachedServerMeta.studyPlan = res.studyPlan;
          }
          global.ARApp.showToast('All removed chapters restored for Today ✓', 'success');
          await rerenderParentPreservingScroll(container, { skipOverview: true });
        } catch (err) {
          if (btn) btn.disabled = !navigator.onLine;
          global.ARApp.showToast(err.message || 'Could not restore chapters.', 'danger');
        }
      });

      panel.querySelector('#par-wk-add-today-btn')?.addEventListener('click', async () => {
        const chId = panel.querySelector('#par-wk-add-ch')?.value || '';
        if (!chId) return global.ARApp.showToast('Pehle dropdown se koi chapter chunein.', 'warning');
        const btn = panel.querySelector('#par-wk-add-today-btn');
        if (btn) btn.disabled = true;
        try {
          const res = await global.ARApi.parentAction('parent_manage_today_chapter', { mode: 'add', chapterId: chId });
          await global.ARStorage?.applyParentActionLocally?.(res);
          if (res?.settings) {
            effectiveSettings = res.settings;
            if (cachedServerMeta) cachedServerMeta.studentSettings = res.settings;
          }
          if (res?.studyPlan) {
            serverMeta.studyPlan = res.studyPlan;
            if (cachedServerMeta) cachedServerMeta.studyPlan = res.studyPlan;
          }
          global.ARApp.showToast('Chapter added to Today / Sunday ✓', 'success');
          await rerenderParentPreservingScroll(container, { skipOverview: true });
        } catch (err) {
          if (btn) btn.disabled = !navigator.onLine;
          global.ARApp.showToast(err.message || 'Could not add chapter.', 'danger');
        }
      });
      panel.querySelectorAll('[data-par-del-wk-test]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const testId = btn.getAttribute('data-par-del-wk-test');
          if (!testId) return;
          btn.disabled = true;
          try {
            await global.ARApi.parentAction('delete_assigned_test', { testId });
            serverMeta.assignedTests = (serverMeta.assignedTests || []).filter((t) => t.testId !== testId);
            if (cachedServerMeta) cachedServerMeta.assignedTests = serverMeta.assignedTests;
            global.ARApp.showToast('Weekly / Assigned Test removed ✓', 'success');
            await rerenderParentPreservingScroll(container, { skipOverview: true });
          } catch (err) {
            btn.disabled = !navigator.onLine;
            global.ARApp.showToast(err.message || 'Could not remove test.', 'danger');
          }
        });
      });

      panel.querySelector('#par-wk-sel-weak')?.addEventListener('click', () => {
        const weakSet = new Set(weeklyChapterRows.filter((r) => r.tier !== 'parent_control').map((r) => r.chapterId));
        panel.querySelectorAll('[data-wk-ch]').forEach((cb) => { cb.checked = weakSet.has(cb.getAttribute('data-wk-ch')); });
      });
      panel.querySelector('#par-wk-assign-test')?.addEventListener('click', async () => {
        const selIds = [...panel.querySelectorAll('[data-wk-ch]')].filter((cb) => cb.checked).map((cb) => cb.getAttribute('data-wk-ch')).slice(0, 25);
        if (selIds.length === 0) return global.ARApp.showToast('Kam se kam 1 chapter select karein.', 'warning');
        const btn = panel.querySelector('#par-wk-assign-test');
        if (btn) btn.disabled = true;
        try {
          const res = await global.ARApi.parentAction('assign_custom_test', {
            title: `Weekly Combined Test (${selIds.length} Ch)`,
            questionCount: selIds.length <= 2 ? 25 : 50,
            difficultyMode: 'Mixed',
            mistakesOnly: false,
            chapterIds: selIds
          });
          if (res?.assignedTest) serverMeta.assignedTests = [res.assignedTest, ...(serverMeta.assignedTests || [])];
          global.ARApp.showToast('Combined Weekly Test assigned to Ali ✓ (Daily sequence untouched)', 'success');
          renderOverviewTab(panel);
        } catch (err) {
          global.ARApp.showToast(err.message || 'Could not assign weekly test.', 'danger');
          if (btn) btn.disabled = !navigator.onLine;
        }
      });

      panel.querySelector('#par-day-select')?.addEventListener('change', (ev) => {
        selectedReportDateKey = ev.target.value;
        global._parentReportDateKey = selectedReportDateKey;
        selectedReportPeriod = 'custom';
        global._parentReportPeriod = 'custom';
        const y = global.scrollY || 0;
        renderOverviewTab(panel);
        if (y > 0) global.requestAnimationFrame(() => global.scrollTo({ top: y, behavior: 'instant' }));
      });

      panel.querySelectorAll('[data-par-period]').forEach((btn) => {
        btn.addEventListener('click', () => {
          selectedReportPeriod = btn.getAttribute('data-par-period') || 'today';
          global._parentReportPeriod = selectedReportPeriod;
          const y = global.scrollY || 0;
          renderOverviewTab(panel);
          if (y > 0) global.requestAnimationFrame(() => global.scrollTo({ top: y, behavior: 'instant' }));
        });
      });

      panel.querySelectorAll('[data-pending-filter]').forEach((btn) => {
        btn.addEventListener('click', () => {
          pendingChFilter = btn.getAttribute('data-pending-filter') || 'started';
          global._parentPendingFilter = pendingChFilter;
          panel.querySelectorAll('[data-pending-filter]').forEach((b) => b.classList.toggle('active', b === btn));
          const host = panel.querySelector('#par-pending-chapters-host');
          if (host) {
            host.innerHTML = renderPendingChaptersListHtml();
            bindOverviewDynamicChapterButtons(host);
          }
        });
      });

      panel.querySelector('#par-pending-search')?.addEventListener('input', (ev) => {
        pendingChSearch = ev.target.value || '';
        global._parentPendingSearch = pendingChSearch;
        const host = panel.querySelector('#par-pending-chapters-host');
        if (host) {
          host.innerHTML = renderPendingChaptersListHtml();
          bindOverviewDynamicChapterButtons(host);
        }
      });

      panel.querySelector('#par-ai-report-btn')?.addEventListener('click', async () => {
        const btn = panel.querySelector('#par-ai-report-btn');
        const box = panel.querySelector('#par-ai-report-box');
        if (!btn || !box) return;
        btn.disabled = true;
        btn.textContent = 'Analyzing...';
        try {
          const statsSummary = {
            dateKey: selectedReportDateKey,
            todayQuestions: report.totalQuestions,
            todayAccuracy: report.accuracy,
            todayWrong: report.totalWrong,
            fastGuessCount: report.fastWrongCount,
            slowWrongCount: report.slowWrongCount,
            slowRightCount: report.slowRightCount,
            dailyMissionCompleted: dailyMission ? `${dailyMission.completedCount}/${dailyMission.totalCount}` : 'n/a',
            overallSyllabusCompleted: `${summary.chaptersCompleted}/${summary.totalChapters}`,
            chaptersStudiedToday: report.chapterRows.slice(0, 6).map((c) => ({
              chapter: c.chapterTitle,
              total: c.total,
              right: c.correct,
              wrong: c.wrong
            })),
            weakChapters: weakChapters.slice(0, 5).map((c) => `${c.title} (${c.accuracy}%)`),
            pendingMistakesCount: pendingMistakeCount
          };
          const res = await global.ARApi.aiRequest({ action: 'parent_report_summary', statsSummary });
          const sum = res?.summary || {};
          box.classList.remove('hidden');
          box.innerHTML = `
            <div class="par-item-card" style="border-left:4px solid var(--navy-900);">
              <div class="row-wrap" style="justify-content:space-between;align-items:center;">
                <strong style="color:var(--navy-900);">AI Mentor Brief (${esc(sum.model || 'Gemini')})</strong>
                <button type="button" class="btn btn-secondary btn-sm" id="par-wa-copy-btn">Copy WhatsApp</button>
              </div>
              ${sum.hindiSummary ? `<p style="margin:0;"><strong>हिन्दी:</strong> ${esc(sum.hindiSummary)}</p>` : ''}
              ${sum.englishSummary ? `<p class="small-note" style="margin:0;"><strong>English:</strong> ${esc(sum.englishSummary)}</p>` : ''}
              ${Array.isArray(sum.focusActionItems) && sum.focusActionItems.length > 0 ? `
                <ul class="clean-list" style="margin:0;">
                  ${sum.focusActionItems.map((it) => `<li>${esc(it)}</li>`).join('')}
                </ul>
              ` : ''}
            </div>
          `;
          box.querySelector('#par-wa-copy-btn')?.addEventListener('click', async () => {
            const txt = sum.whatsappMessage || `${sum.hindiSummary}\n\n${sum.englishSummary}`;
            try {
              await navigator.clipboard.writeText(txt);
              global.ARApp.showToast('WhatsApp summary copied!', 'success');
            } catch (_e) {
              global.ARApp.openCustomDialog('Copy WhatsApp Report', `<textarea class="textarea" rows="7" readonly>${esc(txt)}</textarea>`, [{ label: 'Close', className: 'btn btn-secondary', close: true }]);
            }
          });
        } catch (err) {
          global.ARApp.showToast(err.message || 'Could not generate AI report summary.', 'danger');
        } finally {
          btn.disabled = !navigator.onLine;
          btn.innerHTML = `${ico('sparkles', 15)} AI Summary`;
        }
      });

      const updateTomorrowChapters = async (chapterIds, mode, msg) => {
        try {
          const res = await global.ARApi.parentAction('assign_tomorrow', { chapterIds, mode });
          if (res?.tomorrowPlan) serverMeta.tomorrowPlan = res.tomorrowPlan;
          global.ARApp.showToast(msg, 'success');
          const y = global.scrollY || 0;
          renderOverviewTab(panel);
          if (y > 0) global.requestAnimationFrame(() => global.scrollTo({ top: y, behavior: 'instant' }));
        } catch (err) {
          global.ARApp.showToast(err.message || 'Could not update tomorrow plan.', 'danger');
        }
      };

      panel.querySelector('#par-assign-weak-tm')?.addEventListener('click', () => {
        if (weakTodayIds.length === 0) return;
        updateTomorrowChapters(weakTodayIds, 'append', `Assigned ${weakTodayIds.length} weak chapter(s) for tomorrow!`);
      });

      function bindOverviewDynamicChapterButtons(scopeEl) {
        scopeEl.querySelectorAll('[data-tm-toggle]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const chId = btn.getAttribute('data-tm-toggle');
            const queued = btn.getAttribute('data-tm-queued') === 'true';
            const chTitle = chapterMap.get(chId)?.title || 'Chapter';
            updateTomorrowChapters(
              [chId],
              queued ? 'remove' : 'append',
              queued ? `Removed "${chTitle}" from tomorrow.` : `Assigned "${chTitle}" for tomorrow!`
            );
          });
        });

        scopeEl.querySelectorAll('[data-pin-priority]').forEach((btn) => {
          btn.addEventListener('click', async () => {
            const chId = btn.getAttribute('data-pin-priority');
            if (!chId) return;
            btn.disabled = true;
            try {
              const res = await global.ARApi.parentAction('pin_priority_chapter', { chapterId: chId });
              if (res?.settings) {
                effectiveSettings.priorityChapterId = chId;
                await global.ARStorage.saveSettings(res.settings);
              }
              global.ARApp.showToast(`Pinned "${chapterMap.get(chId)?.title || chId}" as Priority Chapter!`, 'success');
              const y = global.scrollY || 0;
              renderOverviewTab(panel);
              if (y > 0) global.requestAnimationFrame(() => global.scrollTo({ top: y, behavior: 'instant' }));
            } catch (err) {
              global.ARApp.showToast(err.message || 'Could not pin chapter.', 'warning');
              btn.disabled = false;
            }
          });
        });

        scopeEl.querySelectorAll('[data-assign-ch-fix]').forEach((btn) => {
          btn.addEventListener('click', async () => {
            const chId = btn.getAttribute('data-assign-ch-fix');
            const chTitle = btn.getAttribute('data-assign-ch-title') || chId;
            if (!chId) return;
            btn.disabled = true;
            try {
              const res = await global.ARApi.parentAction('assign_custom_test', {
                title: `Repeat Practice: ${String(chTitle).slice(0, 55)}`,
                questionCount: 25,
                difficultyMode: 'Mixed',
                mistakesOnly: false,
                chapterIds: [chId]
              });
              if (res?.assignedTest) serverMeta.assignedTests = [res.assignedTest, ...(serverMeta.assignedTests || [])];
              global.ARApp.showToast(`25-Q Practice Test assigned for "${chTitle}" ✓`, 'success');
            } catch (err) {
              global.ARApp.showToast(err.message || 'Could not assign test.', 'danger');
            } finally {
              btn.disabled = !navigator.onLine;
            }
          });
        });

        scopeEl.querySelectorAll('[data-assign-ch-mistakes]').forEach((btn) => {
          btn.addEventListener('click', async () => {
            const chId = btn.getAttribute('data-assign-ch-mistakes');
            const chTitle = btn.getAttribute('data-assign-ch-title') || chId;
            const cnt = btn.getAttribute('data-assign-ch-cnt') || 25;
            if (!chId) return;
            btn.disabled = true;
            await assignChapterMistakeTest(chId, chTitle, cnt);
            btn.disabled = !navigator.onLine;
          });
        });
      }

      bindOverviewDynamicChapterButtons(panel);

      panel.querySelectorAll('[data-resolve-doubt]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const doubtId = btn.getAttribute('data-resolve-doubt');
          if (!doubtId) return;
          btn.disabled = true;
          try {
            await global.ARApi.parentAction('resolve_doubt', { doubtId, resolved: true });
            serverMeta.studentDoubts = (serverMeta.studentDoubts || []).map((d) => (d.doubtId === doubtId ? { ...d, resolvedAt: Date.now() } : d));
            global.ARApp.showToast('Doubt marked explained ✓', 'success');
            const y = global.scrollY || 0;
            renderOverviewTab(panel);
            if (y > 0) global.requestAnimationFrame(() => global.scrollTo({ top: y, behavior: 'instant' }));
          } catch (err) {
            btn.disabled = false;
            global.ARApp.showToast(err.message || 'Could not update doubt.', 'warning');
          }
        });
      });

      const buildWeeklyReportText = () => {
        const subLines = summary.subjectStats
          .filter((s) => s.attempted > 0 || s.completedChapters > 0)
          .slice(0, 10)
          .map((s) => `• ${s.shortName || s.name}: ${s.completedChapters}/${s.totalChapters} ch, Acc ${s.accuracy !== null ? s.accuracy + '%' : '—'}`)
          .join('\n');
        return [
          `*ALI RAJA — Weekly JMI Progress Report Card*`,
          `7-Day Total: ${weeklyQuestions} Qs • ${global.ARTimer.formatHumanDuration(weeklySeconds)}`,
          `Syllabus: ${summary.chaptersCompleted}/${summary.totalChapters} (${summary.overallPrepPct}%) | Overall Acc: ${summary.averageAccuracy}%`,
          `Pending Mistakes: ${pendingMistakeCount} | Wake-ups logged (7d): ${(disc.recentWakeups || []).length}`,
          '',
          subLines || 'No chapter scores yet.'
        ].join('\n');
      };

      panel.querySelector('#par-weekly-wa-btn')?.addEventListener('click', async () => {
        const txt = buildWeeklyReportText();
        try {
          await navigator.clipboard.writeText(txt);
          global.ARApp.showToast('Weekly Report Card WhatsApp text copied!', 'success');
        } catch (_e) {
          global.ARApp.openCustomDialog('Weekly WhatsApp Report', `<textarea class="textarea" rows="8" readonly>${esc(txt)}</textarea>`, [{ label: 'Close', className: 'btn btn-secondary', close: true }]);
        }
      });

      panel.querySelector('#par-live-vc-btn')?.addEventListener('click', () => {
        global.ARVc?.startParentCall?.();
      });

      panel.querySelector('#par-award-star-btn')?.addEventListener('click', () => {
        const bodyEl = global.ARApp.openCustomDialog(
          `⭐ Award Appreciation Star to ${settings.studentName}`,
          `
            <div class="stack" style="gap:10px;">
              <p class="small-note" style="margin:0;">Current Stars: <strong>⭐ ${Number(effectiveSettings.rewardStars || 0)}</strong>. Ali ko motivation dene ke liye star + shabashi message bhejein (Home screen par turant dikhega).</p>
              <div class="row-wrap" style="gap:6px;">
                <button type="button" class="btn btn-secondary btn-sm" data-star-preset="Shabash Ali! Aaj ki study superb rahi ★">👏 Shabash! +1</button>
                <button type="button" class="btn btn-secondary btn-sm" data-star-preset="Accuracy Champion! Keep shining ★">🎯 Accuracy Star +1</button>
                <button type="button" class="btn btn-secondary btn-sm" data-star-preset="Focus King! Pure dhyan se padhai ki ★">⚡ Focus Star +1</button>
              </div>
              <input id="par-star-note" type="text" class="input" maxlength="140" placeholder="Custom appreciation note (optional)...">
            </div>
          `,
          [
            { label: 'Cancel', className: 'btn btn-subtle', close: true },
            { label: '⭐ Send +1 Star', className: 'btn btn-primary', id: 'par-star-submit' }
          ]
        );
        const sendStar = async (delta, note) => {
          try {
            const res = await global.ARApi.parentAction('award_star', { delta, note });
            if (res?.settings) {
              effectiveSettings.rewardStars = res.rewardStars;
              effectiveSettings.latestRewardNote = res.settings.latestRewardNote || '';
              effectiveSettings.latestRewardAt = res.settings.latestRewardAt || Date.now();
            }
            global.ARApp.closeDialog();
            global.ARApp.showToast(`⭐ Star sent! Ali now has ${res?.rewardStars ?? 1} Stars!`, 'success');
            const y = global.scrollY || 0;
            renderOverviewTab(panel);
            if (y > 0) global.requestAnimationFrame(() => global.scrollTo({ top: y, behavior: 'instant' }));
          } catch (err) {
            global.ARApp.showToast(err.message || 'Could not send star.', 'danger');
          }
        };
        bodyEl?.querySelectorAll('[data-star-preset]').forEach((b) => {
          b.addEventListener('click', () => sendStar(1, b.getAttribute('data-star-preset')));
        });
        document.getElementById('par-star-submit')?.addEventListener('click', () => {
          const note = bodyEl?.querySelector('#par-star-note')?.value.trim() || 'Great effort today! Keep going ★';
          sendStar(1, note);
        });
      });

      panel.querySelector('#par-weekly-csv-btn')?.addEventListener('click', () => {
        const rows = [
          ['Date', 'Day', 'Questions', 'Total_Study_Min', 'Effective_Active_Min', 'Idle_Min', 'Focus_Sessions', 'Mock_Tests']
        ];
        [...last7].forEach((d) => {
          rows.push([
            d.dateKey,
            `"${String(d.dayLabel || '').replace(/"/g, '""')}"`,
            d.questionsPracticed || 0,
            Math.round((d.seconds || 0) / 60),
            Math.round((d.activeAppSec || 0) / 60),
            Math.round((d.idleAppSec || 0) / 60),
            d.focusSessions || 0,
            d.mockTestsCompleted || 0
          ]);
        });
        const csv = rows.map((r) => r.join(',')).join('\n');
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `ali-raja-weekly-${new Date().toISOString().slice(0, 10)}.csv`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        global.ARApp.showToast('Weekly CSV downloaded ✓', 'success');
      });

      panel.querySelector('#par-weekly-print-btn')?.addEventListener('click', () => {
        const txt = buildWeeklyReportText();
        global.ARApp.openCustomDialog(
          'Weekly JMI Progress Report Card',
          `<div class="stack" style="gap:10px;">
            <div class="par-item-metrics">
              <span class="par-metric-chip">7d Qs: ${weeklyQuestions}</span>
              <span class="par-metric-chip">Time: ${global.ARTimer.formatHumanDuration(weeklySeconds)}</span>
              <span class="par-metric-chip is-right">Acc: ${summary.averageAccuracy}%</span>
            </div>
            <pre style="white-space:pre-wrap;font-family:inherit;font-size:0.86rem;margin:0;background:var(--bg-subtle);padding:12px;border-radius:12px;">${esc(txt)}</pre>
          </div>`,
          [
            { label: 'Print Report', className: 'btn btn-primary', id: 'par-dlg-print' },
            { label: 'Close', className: 'btn btn-secondary', close: true }
          ]
        );
        document.getElementById('par-dlg-print')?.addEventListener('click', () => global.print());
      });

      panel.querySelectorAll('[data-rem-tm]').forEach((btn) => {
        btn.addEventListener('click', () => {
          updateTomorrowChapters([btn.getAttribute('data-rem-tm')], 'remove', 'Removed chapter from tomorrow.');
        });
      });

      panel.querySelectorAll('[data-par-qf]').forEach((btn) => {
        btn.addEventListener('click', () => {
          qFilterStatus = btn.getAttribute('data-par-qf') || 'all';
          visibleLimit = 20;
          panel.querySelectorAll('[data-par-qf]').forEach((b) => b.classList.toggle('active', b === btn));
          drawFilteredDayQuestions();
        });
      });

      panel.querySelector('#par-qch-filter')?.addEventListener('change', (ev) => {
        qFilterChapter = ev.target.value || 'all';
        visibleLimit = 20;
        drawFilteredDayQuestions();
      });
    }

    // =====================================================
    // TAB 2: Tests (History, Assign Test, Locks, Mistakes)
    // =====================================================
    function renderHistoryTab(panel) {
      const assignedTestsList = Array.isArray(serverMeta.assignedTests) ? serverMeta.assignedTests : [];
      const todayKeyVal = last7[0]?.dateKey || global.ARStorage.todayKey();
      const yesterdayKeyVal = last7[1]?.dateKey || global.ARStorage.todayKey(new Date(Date.now() - 86400000));
      const last7Set = new Set(last7.map((d) => d.dateKey));
      const exDateKey = (ex) => ex.dateKey || global.ARStorage.todayKey(new Date(ex.submittedAt || Date.now()));

      const matchesDateScope = (ex) => {
        const dk = exDateKey(ex);
        if (historyDateMode === 'today') return dk === todayKeyVal;
        if (historyDateMode === 'yesterday') return dk === yesterdayKeyVal;
        if (historyDateMode === '7d') return last7Set.has(dk);
        if (historyDateMode === 'custom') return dk === historyCustomDate;
        return true;
      };

      const dateScopedExams = (allExams || []).filter(matchesDateScope);
      const scopedMocks = dateScopedExams.filter((e) => e.examType === 'mock_exam');
      const scopedDaily = dateScopedExams.filter((e) => e.examType === 'daily_chapter');
      const scopedChapter = dateScopedExams.filter((e) => e.examType === 'chapter_test');
      const scopedParent = dateScopedExams.filter((e) => e.examType === 'parent_assigned_test');
      const scopedPyq = dateScopedExams.filter((e) => e.examType === 'pyq_paper');

      const scopedChapterBreakdownMap = new Map();
      dateScopedExams.forEach((ex) => {
        const cids = [...new Set([ex.chapterId, ...(Array.isArray(ex.chapterIds) ? ex.chapterIds : [])].filter(Boolean))];
        cids.forEach((cid) => {
          const ch = chapterMap.get(cid);
          const cur = scopedChapterBreakdownMap.get(cid) || {
            chapterId: cid,
            title: ch?.title || cid,
            subjectName: ch?.subjectName || '',
            count: 0,
            dailyCount: 0,
            chapterTestCount: 0,
            bestPct: 0
          };
          cur.count += 1;
          if (ex.examType === 'daily_chapter') cur.dailyCount += 1;
          if (ex.examType === 'chapter_test') cur.chapterTestCount += 1;
          if (Number(ex.percentage || 0) > cur.bestPct) cur.bestPct = Number(ex.percentage || 0);
          scopedChapterBreakdownMap.set(cid, cur);
        });
      });
      const scopedChapterBreakdown = [...scopedChapterBreakdownMap.values()]
        .sort((a, b) => b.count - a.count || b.bestPct - a.bestPct);

      // Group Mistakes Chapter-Wise for Drilldown
      const mistakeChapterGroups = new Map();
      (mistakes || []).forEach((m) => {
        const cid = m.chapter || 'general';
        const ch = chapterMap.get(cid);
        const cur = mistakeChapterGroups.get(cid) || {
          chapterId: cid,
          title: ch?.title || cid,
          subjectName: ch?.subjectName || m.subject || 'General',
          pendingCount: 0,
          revisedCount: 0,
          totalWrongHits: 0,
          lastAt: 0,
          items: []
        };
        if (m.revised) cur.revisedCount += 1;
        else cur.pendingCount += 1;
        cur.totalWrongHits += Math.max(1, Number(m.wrongCount || 1));
        cur.lastAt = Math.max(cur.lastAt, Number(m.lastAttemptAt || 0));
        cur.items.push(m);
        mistakeChapterGroups.set(cid, cur);
      });
      const sortedMistakeGroups = [...mistakeChapterGroups.values()]
        .filter((g) => (mistakeStatusFilter === 'pending' ? g.pendingCount > 0 : true))
        .filter((g) => {
          const q = mistakeSearch.trim().toLowerCase();
          if (!q) return true;
          return `${g.title} ${g.subjectName}`.toLowerCase().includes(q);
        })
        .sort((a, b) => b.pendingCount - a.pendingCount || b.totalWrongHits - a.totalWrongHits || b.lastAt - a.lastAt);

      const activeMistakeGroup = mistakeChapterId ? mistakeChapterGroups.get(mistakeChapterId) || null : null;
      const activeGroupItems = activeMistakeGroup
        ? [...activeMistakeGroup.items]
            .filter((m) => (mistakeStatusFilter === 'pending' ? !m.revised : true))
            .sort((a, b) => Number(Boolean(a.revised)) - Number(Boolean(b.revised)) || (b.wrongCount || 1) - (a.wrongCount || 1) || (b.lastAttemptAt || 0) - (a.lastAttemptAt || 0))
        : [];

      const pendingMistakesTop = [...(mistakes || [])]
        .filter((m) => !m.revised)
        .sort((a, b) => (b.wrongCount || 1) - (a.wrongCount || 1) || (b.lastAttemptAt || 0) - (a.lastAttemptAt || 0))
        .slice(0, 15);

      const typeLabel = (t) => {
        if (t === 'mock_exam') return '<span class="badge badge-navy">Full Mock</span>';
        if (t === 'daily_chapter') return '<span class="badge badge-sky">Daily 100-Q</span>';
        if (t === 'chapter_test') return '<span class="badge badge-success">Chapter Test</span>';
        if (t === 'parent_assigned_test') return '<span class="badge badge-warning">Parent Test</span>';
        if (t === 'pyq_paper') return '<span class="badge badge-warning">PYQ</span>';
        return '<span class="badge badge-neutral">Exam</span>';
      };

      const historyViewMode = global._parentHistoryViewMode === 'timeline' ? 'timeline' : 'folders';
      const historySearch = String(global._parentHistorySearch || '');
      const historySearchNorm = historySearch.trim().toLowerCase();

      const toMs = (v) => {
        if (!v) return 0;
        const n = Number(v);
        if (Number.isFinite(n) && n > 0) return n;
        const parsed = Date.parse(v);
        return Number.isFinite(parsed) ? parsed : 0;
      };
      const getExTs = (ex) => toMs(ex?.submittedAt) || toMs(ex?.createdAt) || toMs(ex?.updatedAt) || (ex?.dateKey ? toMs(`${ex.dateKey}T12:00:00`) : 0);

      const filteredExams = dateScopedExams
        .filter((ex) => {
          if (historyFilter !== 'all' && (ex.examType || 'chapter_test') !== historyFilter) return false;
          if (historySearchNorm) {
            const ch = ex.chapterId ? chapterMap.get(ex.chapterId) : null;
            const hay = `${ex.title || ''} ${ch?.title || ''} ${ch?.subjectName || ''}`.toLowerCase();
            if (!hay.includes(historySearchNorm)) return false;
          }
          return true;
        })
        .sort((a, b) => getExTs(b) - getExTs(a));

      const fmtTestWhen = (ts) => {
        if (!ts) return '—';
        const d = new Date(ts);
        const dk = global.ARStorage.todayKey(d);
        const timeStr = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        if (dk === todayKeyVal) return `Aaj • ${timeStr}`;
        if (dk === yesterdayKeyVal) return `Kal • ${timeStr}`;
        return `${d.toLocaleDateString([], { day: '2-digit', month: 'short' })} • ${timeStr}`;
      };

      const renderExamCardHtml = (ex) => {
        const pct = Number(ex.percentage || 0);
        const scoreCls = pct >= 75 ? 'badge-success' : (pct >= 50 ? 'badge-warning' : 'badge-danger');
        const ch = ex.chapterId ? chapterMap.get(ex.chapterId) : null;
        const exId = ex.id || ex.attemptId || '';
        return `
          <div class="par-item-card" style="padding:10px 12px;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;">
            <div style="min-width:190px;flex:1;">
              <div style="font-weight:700;font-size:0.88rem;color:var(--navy-900);margin-bottom:3px;">${esc(ex.title || ch?.title || 'Test')}</div>
              <div class="row-wrap" style="gap:6px;align-items:center;font-size:0.76rem;color:var(--text-muted);">
                ${typeLabel(ex.examType)}
                <span>🕒 ${esc(fmtTestWhen(getExTs(ex)))}</span>
                ${ch?.subjectName ? `<span>• ${esc(ch.subjectName)}</span>` : ''}
              </div>
            </div>
            <div class="row-wrap" style="gap:6px;align-items:center;">
              <span class="par-metric-chip is-right" style="font-weight:700;">${ex.correctCount ?? ex.score}/${ex.totalQuestions ?? ex.maxScore}</span>
              <span class="badge ${scoreCls}" style="font-size:0.8rem;padding:4px 8px;">${pct}%</span>
              <span class="par-metric-chip">${ico('clock', 12)} ${global.ARTimer.formatHumanDuration(ex.timeUsedSec || 0)}</span>
              <button type="button" class="btn btn-secondary btn-sm" data-par-inspect="${esc(exId)}">View Qs &rarr;</button>
              <button type="button" class="btn btn-danger btn-sm" data-par-del-exam="${esc(exId)}" ${!navigator.onLine ? 'disabled' : ''} title="Delete from Parent &amp; Student history">🗑️</button>
            </div>
          </div>
        `;
      };

      const folderMap = new Map();
      filteredExams.forEach((ex) => {
        const singleCid = ex.chapterId || (Array.isArray(ex.chapterIds) && ex.chapterIds.length === 1 ? ex.chapterIds[0] : '');
        let fKey = '';
        let fTitle = '';
        let fSub = '';
        let fIcon = '📁';
        if (singleCid) {
          const ch = chapterMap.get(singleCid);
          fKey = `ch:${singleCid}`;
          fTitle = ch?.title || singleCid;
          fSub = ch?.subjectName || 'Chapter';
          fIcon = '📁';
        } else if (ex.examType === 'mock_exam') {
          fKey = 'type:mock_exam';
          fTitle = 'Full Mock Exams';
          fSub = 'Complete Syllabus';
          fIcon = '📝';
        } else if (ex.examType === 'pyq_paper') {
          fKey = 'type:pyq_paper';
          fTitle = 'Previous Year Papers (PYQ)';
          fSub = 'JMI Past Papers';
          fIcon = '📄';
        } else {
          fKey = 'type:mixed';
          fTitle = 'Multi-Chapter / Parent Tests';
          fSub = 'Combined Practice';
          fIcon = '📂';
        }
        const cur = folderMap.get(fKey) || {
          key: fKey,
          title: fTitle,
          sub: fSub,
          icon: fIcon,
          latestAt: 0,
          bestPct: 0,
          latestPct: Number(ex.percentage || 0),
          exams: []
        };
        const ts = getExTs(ex);
        if (ts > cur.latestAt) {
          cur.latestAt = ts;
          cur.latestPct = Number(ex.percentage || 0);
        }
        if (Number(ex.percentage || 0) > cur.bestPct) cur.bestPct = Number(ex.percentage || 0);
        cur.exams.push(ex);
        folderMap.set(fKey, cur);
      });
      const chapterFolders = [...folderMap.values()].sort((a, b) => b.latestAt - a.latestAt);

      const dateGroupMap = new Map();
      filteredExams.forEach((ex) => {
        const dk = exDateKey(ex);
        const cur = dateGroupMap.get(dk) || { dateKey: dk, exams: [] };
        cur.exams.push(ex);
        dateGroupMap.set(dk, cur);
      });
      const dateGroups = [...dateGroupMap.values()].sort((a, b) => String(b.dateKey).localeCompare(String(a.dateKey)));
      const fmtDateGroupHeader = (dk) => {
        if (dk === todayKeyVal) return `Aaj (${dk})`;
        if (dk === yesterdayKeyVal) return `Kal (${dk})`;
        const d = new Date(`${dk}T00:00:00`);
        return Number.isNaN(d.getTime()) ? dk : d.toLocaleDateString([], { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' });
      };

      const dateFilterLabel = historyDateMode === 'today'
        ? `Aaj (${todayKeyVal})`
        : historyDateMode === 'yesterday'
          ? `Kal (${yesterdayKeyVal})`
          : historyDateMode === '7d'
            ? 'Last 7 Days'
            : historyDateMode === 'custom'
              ? `Date: ${historyCustomDate}`
              : 'All Dates';

      panel.innerHTML = `
        <div class="stack" style="gap:14px;">
          <div class="par-subpills">
            <button type="button" class="par-subpill ${testsSubView === 'history' ? 'active' : ''}" data-tsub="history">${ico('tests', 15)} History (${allExams.length})</button>
            <button type="button" class="par-subpill ${testsSubView === 'assign' ? 'active' : ''}" data-tsub="assign">${ico('plus', 15)} Assign Test (${assignedTestsList.length})</button>
            <button type="button" class="par-subpill ${testsSubView === 'locks' ? 'active' : ''}" data-tsub="locks">${ico('lock', 15)} Locks (${activeLocks.length})</button>
            <button type="button" class="par-subpill ${testsSubView === 'mistakes' ? 'active' : ''}" data-tsub="mistakes">${ico('zap', 15)} Mistakes (${pendingMistakeCount})</button>
          </div>

          ${testsSubView === 'assign' ? `
            <div class="card par-mod-card is-mod-assign" style="border-radius:18px;">
              <h2 class="section-heading" style="display:inline-flex;align-items:center;gap:8px;"><span class="par-mod-ico is-assign">${ico('plus', 16)}</span> Assign Special Test to Ali</h2>
              <p class="small-note" style="margin-top:0;">Weak ya selected chapters se custom test banakar seedhe Ali ke Home Dashboard par bhejein. Aap chaho to apna MCQ JSON bhi upload kar sakte hain.</p>
              <form id="par-assign-test-form" class="form-grid" style="margin-bottom:14px;">
                <div class="form-field">
                  <label class="form-label" for="pat-title">Test Title</label>
                  <input id="pat-title" type="text" class="input" maxlength="100" placeholder="e.g. Maths &amp; Science Revision" required>
                </div>
                <div class="form-field">
                  <label class="form-label" for="pat-count">Total Questions (70s/Q &bull; auto 100-Q parts)</label>
                  <select id="pat-count" class="select">
                    <option value="25">25 Qs (29m 10s)</option>
                    <option value="50">50 Qs (58m 20s)</option>
                    <option value="100" selected>100 Qs (1 test &bull; 116m 40s)</option>
                    <option value="150">150 Qs (2 parts: 100 + 50)</option>
                    <option value="200">200 Qs (2 parts: 100 + 100)</option>
                    <option value="250">250 Qs (3 parts: 100 + 100 + 50)</option>
                    <option value="300">300 Qs (3 parts: 100 &times; 3)</option>
                    <option value="400">400 Qs (4 parts: 100 &times; 4)</option>
                  </select>
                </div>
                <div class="form-field">
                  <label class="form-label" for="pat-diff">Difficulty</label>
                  <select id="pat-diff" class="select">
                    <option value="Mixed" selected>Mixed (Easy / Moderate / Hard)</option>
                    <option value="Easy">Easy</option>
                    <option value="Moderate">Moderate</option>
                    <option value="Hard">Hard</option>
                  </select>
                </div>
                <div class="form-field" style="justify-content:flex-end;">
                  <label class="row-wrap" style="gap:8px;font-size:0.86rem;font-weight:600;padding-top:12px;">
                    <input type="checkbox" id="pat-mistakes-only" checked>
                    Include Wrong Questions &amp; History in same test
                  </label>
                </div>
                <div class="form-field form-field-full">
                  <div class="row-wrap" style="justify-content:space-between;gap:8px;">
                    <label class="form-label" style="margin:0;">Select Chapters (1&ndash;25, Tick karte hi prompt ready) &bull; <span id="pat-sel-count" style="color:var(--sky-700);">0 selected</span></label>
                    <div class="row-wrap" style="gap:6px;">
                      <select id="pat-sub-filter" class="select" style="max-width:170px;">
                        ${buildSubjectOptions('all', true)}
                      </select>
                      <button type="button" class="btn btn-secondary btn-sm" id="pat-pick-weak">Auto-Pick Weak</button>
                    </div>
                  </div>
                  <div id="pat-chs" class="par-assign-box" style="margin-top:6px;">
                    ${subjects.map((s) => `
                      <div data-pat-group="${esc(s.id)}" style="margin-bottom:6px;">
                        <div style="font-size:0.75rem;font-weight:800;color:var(--sky-700);padding:4px 6px;background:var(--bg-subtle);border-radius:6px;margin-bottom:4px;">${esc(s.name)} (${(s.chapters || []).length})</div>
                        ${(s.chapters || []).map((c) => {
                          const cst = summary.chapterStats[c.id] || {};
                          const hasAtt = cst.attemptsCount > 0;
                          const accBadge = hasAtt
                            ? `<span class="badge ${cst.accuracy >= 90 ? 'badge-success' : (cst.accuracy >= 80 ? 'badge-warning' : 'badge-danger')}" style="font-size:0.68rem;padding:1px 6px;margin-left:auto;">${cst.accuracy}%${cst.isCompleted ? ' ✓' : ''}</span>`
                            : `<span class="badge badge-neutral" style="font-size:0.68rem;padding:1px 6px;margin-left:auto;">New</span>`;
                          return `
                          <label style="display:flex;align-items:center;gap:6px;">
                            <input type="checkbox" data-pat-ch value="${esc(c.id)}">
                            <span style="flex:1;">${esc(c.title)}</span>
                            ${accBadge}
                          </label>
                          `;
                        }).join('')}
                      </div>
                    `).join('')}
                  </div>
                </div>
                <div id="pat-live-prompt-wrap" class="form-field form-field-full hidden" style="background:#f0f9ff;border:1px solid #bae6fd;border-radius:14px;padding:12px;">
                  <div class="row-wrap" style="justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px;">
                    <div>
                      <strong style="font-size:0.88rem;color:var(--navy-900);">Auto-Generated NCERT Class 8 Prompt</strong>
                      <div class="small-note" id="pat-live-prompt-meta" style="margin:2px 0 0;">Easy / Moderate / Hard &bull; Detailed Exam Questions &bull; 100-100 Qs Auto-Split</div>
                    </div>
                    <button type="button" class="btn btn-primary btn-sm" id="pat-copy-json-prompt">Copy Prompt</button>
                  </div>
                  <textarea id="pat-live-prompt-box" class="textarea" rows="5" readonly style="background:var(--white);font-size:0.78rem;"></textarea>
                </div>
                <details class="form-field form-field-full par-acc" open style="border-style:dashed;border-color:rgba(14,165,233,0.45);">
                  <summary style="padding:10px 12px;">
                    <div class="par-acc-left">
                      <span class="par-mod-ico is-assign" style="width:28px;height:28px;">${ico('sparkles', 14)}</span>
                      <div class="par-acc-title-wrap">
                        <span class="par-acc-title" style="font-size:0.86rem;">Paste / Upload Generated JSON Questions (Auto 100-100 Qs Split)</span>
                        <span class="par-acc-sub">200/300/400 Qs dalne par 100-100 ke alag tests banenge &bull; 70s/Q &bull; Option Locked</span>
                      </div>
                    </div>
                    <div class="par-acc-right">
                      <span id="pat-json-status" class="small-note" style="font-weight:700;"></span>
                      <span class="par-acc-chevron">▾</span>
                    </div>
                  </summary>
                  <div class="par-acc-body" style="background:rgba(14,165,233,0.04);">
                    <div class="stack" style="gap:8px;">
                      <input id="pat-json-file" type="file" accept=".json,application/json" class="input" style="padding:7px;">
                      <textarea id="pat-json-paste" class="textarea" rows="3" placeholder='JSON paste karein: {"questions": [{"topic": "Concept", "difficulty": "Moderate", "question": "...", "options": ["A", "B", "C", "D"], "correctIndex": 0, "explanation": "..."}]}'></textarea>
                      <label class="row-wrap" style="gap:6px;font-size:0.82rem;font-weight:600;">
                        <input type="checkbox" id="pat-save-bank">
                        Also save JSON questions to 1st selected chapter&rsquo;s Q-Bank
                      </label>
                    </div>
                  </div>
                </details>
                <div class="form-field form-field-full">
                  <button type="submit" id="pat-submit-btn" class="btn btn-primary" ${!navigator.onLine ? 'disabled' : ''}>Assign Special Test to Ali</button>
                </div>
              </form>

              ${assignedTestsList.length > 0 ? `
                <h3 style="margin:0 0 8px;font-size:0.95rem;color:var(--navy-900);">Assigned Tests (${assignedTestsList.length})</h3>
                <div class="par-item-grid">
                  ${assignedTestsList.map((t) => {
                    const chIds = Array.isArray(t.chapterIds) ? t.chapterIds : [];
                    const chNames = Array.isArray(t.chapterNames) ? t.chapterNames : [];
                    const chLabels = chIds.map((cid, idx) => chapterMap.get(cid)?.title || chNames[idx] || cid);
                    const qCnt = t.customQuestionsCount || (Array.isArray(t.customQuestions) && t.customQuestions.length) || t.questionCount || 25;
                    return `
                    <div class="par-item-card">
                      <div class="par-item-head">
                        <strong>${esc(t.title)}</strong>
                        <span class="badge ${t.status === 'completed' ? 'badge-success' : 'badge-warning'}">${t.status === 'completed' ? `${t.lastScore}/${t.lastTotal}` : 'Pending'}</span>
                      </div>
                      <div class="small-note">${qCnt} Qs &bull; ${esc(t.difficultyMode || 'Mixed')}${t.hasCustomQuestions ? ' &bull; Custom JSON' : ''}${t.mistakesOnly ? ' &bull; Mistakes' : ''}</div>
                      ${chLabels.length > 0 ? `
                        <div class="row-wrap" style="gap:4px;margin-top:6px;">
                          ${chLabels.map((lbl) => `<span class="badge badge-navy" style="font-size:0.72rem;padding:2px 7px;">${esc(lbl)}</span>`).join('')}
                        </div>
                      ` : ''}
                      <div style="margin-top:8px;">
                        <button type="button" class="btn btn-danger btn-sm" data-pat-del="${esc(t.testId)}" ${!navigator.onLine ? 'disabled' : ''}>Remove</button>
                      </div>
                    </div>
                    `;
                  }).join('')}
                </div>
              ` : ''}
            </div>
          ` : testsSubView === 'locks' ? `
            <div class="card par-mod-card is-mod-locks" style="border-radius:18px;">
              <h2 class="section-heading" style="display:inline-flex;align-items:center;gap:8px;"><span class="par-mod-ico is-locks">${ico('lock', 16)}</span> Active 100%-Mastery Locks (${activeLocks.length})</h2>
              <p class="small-note" style="margin-top:0;">Jab tak Ali current generated questions mein 100% sahi nahi karta, naya Gemini set lock rehta hai. Parent chahe to manually unlock kar sakte hain:</p>
              ${activeLocks.length > 0 ? `
                <div class="par-item-grid">
                  ${activeLocks.map((lk) => {
                    const ch = chapterMap.get(lk.chapterId);
                    return `
                      <div class="par-item-card">
                        <div class="par-item-head">
                          <strong>${esc(ch?.title || lk.chapterId)}</strong>
                          <span class="badge badge-warning">${lk.examType === 'daily_chapter' ? 'Daily 100Q' : (lk.examType === 'chapter_test' ? 'Chapter Test' : 'AI Practice')}</span>
                        </div>
                        <div class="par-item-metrics">
                          <span class="par-metric-chip">Last: ${lk.lastCorrectCount}/${lk.totalQuestions}</span>
                          <span class="par-metric-chip is-right">Best: ${lk.bestCorrectCount}/${lk.totalQuestions}</span>
                          <span class="par-metric-chip">Tries: ${lk.attemptsOnPaper || 0}</span>
                        </div>
                        <button type="button" class="btn btn-secondary btn-sm" data-par-unlock="${esc(lk.scope)}" ${!navigator.onLine ? 'disabled' : ''}>Unlock by Parent</button>
                      </div>
                    `;
                  }).join('')}
                </div>
              ` : '<div class="notice-banner is-info">Koi mastery lock active nahi hai!</div>'}
            </div>
          ` : testsSubView === 'mistakes' ? `
            <div class="card par-mod-card is-mod-alert" style="border-radius:18px;">
              ${activeMistakeGroup ? `
                <div class="row-wrap" style="justify-content:space-between;align-items:center;gap:8px;margin-bottom:10px;">
                  <div class="row-wrap" style="align-items:center;gap:8px;">
                    <button type="button" class="btn btn-secondary btn-sm" id="par-mis-back">&larr; All Chapters</button>
                    <div>
                      <h2 class="section-heading" style="margin:0;">${esc(activeMistakeGroup.title)}</h2>
                      <p class="small-note" style="margin:2px 0 0;">${esc(activeMistakeGroup.subjectName)} &bull; Pending: <strong>${activeMistakeGroup.pendingCount}</strong> &bull; Revised: <strong>${activeMistakeGroup.revisedCount}</strong> &bull; Total Wrong Hits: <strong>${activeMistakeGroup.totalWrongHits}</strong></p>
                    </div>
                  </div>
                  <div class="row-wrap" style="gap:6px;align-items:center;">
                    <div class="par-subpills" style="padding:0;">
                      <button type="button" class="par-subpill ${mistakeStatusFilter === 'pending' ? 'active' : ''}" data-mis-status="pending">Pending (${activeMistakeGroup.pendingCount})</button>
                      <button type="button" class="par-subpill ${mistakeStatusFilter === 'all' ? 'active' : ''}" data-mis-status="all">All (${activeMistakeGroup.items.length})</button>
                    </div>
                    ${activeMistakeGroup.pendingCount > 0 ? `
                      <button type="button" class="btn btn-primary btn-sm" id="par-mis-ch-assign" ${!navigator.onLine ? 'disabled' : ''}>&#9889; Assign Chapter Mistakes Test</button>
                    ` : ''}
                  </div>
                </div>
                ${activeGroupItems.length > 0 ? `
                  <div class="par-compact-list">
                    ${activeGroupItems.map((m) => `
                      <details class="par-exam-row">
                        <summary>
                          <div class="par-exam-row-main">
                            <div style="font-weight:700;color:var(--navy-900);font-size:0.88rem;line-height:1.35;">${esc(m.question)}</div>
                            <div class="par-exam-row-meta">
                              <span class="badge badge-danger" style="font-size:0.68rem;">Wrong ${m.wrongCount || 1}x</span>
                              <span class="badge ${m.revised ? 'badge-success' : 'badge-warning'}" style="font-size:0.68rem;">${m.revised ? 'Revised ✓' : 'Pending'}</span>
                              <span>Correct: <strong style="color:var(--success-text);">${LETTERS[m.correctIndex] || ''}</strong></span>
                            </div>
                          </div>
                          <span class="par-acc-chevron">▾</span>
                        </summary>
                        <div class="par-exam-row-body">
                          <div class="row-wrap" style="gap:6px;">
                            <span class="badge badge-navy">${esc(m.difficulty || 'Moderate')}${m.topic ? ` &bull; ${esc(m.topic)}` : ''}</span>
                          </div>
                          ${Number.isInteger(m.lastSelectedIndex) && m.options?.[m.lastSelectedIndex] ? `
                            <div class="small-note" style="color:#b91c1c;">Ali Selected: <strong>${LETTERS[m.lastSelectedIndex] || ''}. ${esc(m.options[m.lastSelectedIndex])}</strong></div>
                          ` : ''}
                          <div class="small-note">Correct: <strong style="color:var(--success-text);">${LETTERS[m.correctIndex] || ''}. ${esc(m.options?.[m.correctIndex] || '')}</strong></div>
                          ${m.explanation ? `<div class="small-note" style="opacity:0.9;"><em>${esc(m.explanation)}</em></div>` : ''}
                        </div>
                      </details>
                    `).join('')}
                  </div>
                ` : '<div class="notice-banner is-info">Is chapter mein koi pending mistake nahi bachi!</div>'}
              ` : `
                <div class="row-wrap" style="justify-content:space-between;align-items:center;gap:8px;margin-bottom:10px;">
                  <div>
                    <h2 class="section-heading" style="margin:0;">Chapter-Wise Mistakes (${pendingMistakeCount} Pending)</h2>
                    <p class="small-note" style="margin:2px 0 0;">Kisi bhi chapter par tap karein taaki us chapter ke saare galat questions detail mein dikhein.</p>
                  </div>
                  ${pendingMistakesTop.length > 0 ? `
                    <button type="button" class="btn btn-primary btn-sm" id="par-assign-mistakes-btn" ${!navigator.onLine ? 'disabled' : ''}>
                      &#9889; 1-Tap Mistakes Cleanup Test
                    </button>
                  ` : ''}
                </div>
                <div class="row-wrap" style="justify-content:space-between;align-items:center;gap:8px;margin-bottom:12px;">
                  <div class="par-subpills" style="padding:0;">
                    <button type="button" class="par-subpill ${mistakeStatusFilter === 'pending' ? 'active' : ''}" data-mis-status="pending">Pending Chapters</button>
                    <button type="button" class="par-subpill ${mistakeStatusFilter === 'all' ? 'active' : ''}" data-mis-status="all">All Chapters (${mistakeChapterGroups.size})</button>
                  </div>
                  <input id="par-mis-search" type="search" class="input" style="max-width:260px;" value="${esc(mistakeSearch)}" placeholder="Search chapter or subject...">
                </div>
                ${sortedMistakeGroups.length > 0 ? `
                  <div class="par-item-grid">
                    ${sortedMistakeGroups.map((g) => `
                      <div class="par-item-card" data-mis-ch="${esc(g.chapterId)}" style="cursor:pointer;border:1px solid ${g.pendingCount > 0 ? 'rgba(239,68,68,0.28)' : 'var(--border)'};">
                        <div class="par-item-head">
                          <div>
                            <div class="small-note" style="font-weight:700;color:var(--sky-700);">${esc(g.subjectName)}</div>
                            <strong style="color:var(--navy-900);">${esc(g.title)}</strong>
                          </div>
                          <span class="badge ${g.pendingCount > 0 ? 'badge-danger' : 'badge-success'}">${g.pendingCount} Pending</span>
                        </div>
                        <div class="par-item-metrics">
                          <span class="par-metric-chip">Total Qs: ${g.items.length}</span>
                          <span class="par-metric-chip is-right">Revised: ${g.revisedCount}</span>
                          <span class="par-metric-chip">Wrong Hits: ${g.totalWrongHits}x</span>
                        </div>
                        <div style="margin-top:8px;">
                          <button type="button" class="btn btn-secondary btn-sm" data-mis-ch="${esc(g.chapterId)}">View Wrong Questions (${g.items.length}) &rarr;</button>
                        </div>
                      </div>
                    `).join('')}
                  </div>
                ` : '<div class="notice-banner is-info">Is filter mein koi chapter mistakes nahi mili!</div>'}
              `}
            </div>
          ` : `
            <div class="card par-mod-card is-mod-report" style="border-radius:18px;">
              <div class="row-wrap" style="justify-content:space-between;margin-bottom:10px;gap:8px;align-items:center;">
                <h2 class="section-heading" style="margin:0;display:inline-flex;align-items:center;gap:8px;"><span class="par-mod-ico is-report">${ico('tests', 16)}</span> Exam History (${filteredExams.length})</h2>
                <div class="row-wrap" style="gap:6px;align-items:center;">
                  <div class="par-subpills" style="padding:0;">
                    <button type="button" class="par-subpill ${historyDateMode === 'all' ? 'active' : ''}" data-par-hd="all">All Dates</button>
                    <button type="button" class="par-subpill ${historyDateMode === 'today' ? 'active' : ''}" data-par-hd="today">Aaj</button>
                    <button type="button" class="par-subpill ${historyDateMode === 'yesterday' ? 'active' : ''}" data-par-hd="yesterday">Kal</button>
                    <button type="button" class="par-subpill ${historyDateMode === '7d' ? 'active' : ''}" data-par-hd="7d">7 Days</button>
                  </div>
                  <input id="par-hist-date" type="date" class="input" style="max-width:165px;padding:6px 10px;" value="${esc(historyCustomDate)}" title="Pick specific date">
                </div>
              </div>

              <div class="par-summary-strip" style="margin-bottom:10px;justify-content:space-between;">
                <div class="row-wrap" style="gap:6px;align-items:center;">
                  <strong style="font-size:0.82rem;color:var(--navy-900);">${esc(dateFilterLabel)}</strong>
                  <span class="badge badge-navy">${dateScopedExams.length} Total</span>
                  <span class="par-metric-chip">Daily: ${scopedDaily.length}</span>
                  <span class="par-metric-chip">Ch: ${scopedChapter.length}</span>
                  <span class="par-metric-chip">Mock: ${scopedMocks.length}</span>
                  <span class="par-metric-chip">Parent: ${scopedParent.length}</span>
                  <span class="par-metric-chip">PYQ: ${scopedPyq.length}</span>
                </div>
              </div>

              ${scopedChapterBreakdown.length > 0 ? `
                <details class="par-acc" style="margin-bottom:10px;">
                  <summary style="padding:9px 12px;">
                    <span style="font-size:0.82rem;font-weight:800;color:var(--navy-900);">Chapters Tested (${scopedChapterBreakdown.length})</span>
                    <span class="par-acc-right">
                      <span class="small-note">Tap to expand</span>
                      <span class="par-acc-chevron">▾</span>
                    </span>
                  </summary>
                  <div class="par-acc-body" style="padding:10px 12px;">
                    <div class="row-wrap" style="gap:5px;">
                      ${scopedChapterBreakdown.slice(0, 20).map((c) => `
                        <span class="badge badge-neutral" style="background:var(--white);border:1px solid var(--border);font-size:0.74rem;">
                          ${esc(c.title)} &bull; ${c.count}x${c.dailyCount > 0 ? ` (${c.dailyCount} Daily)` : ''} &bull; Best ${c.bestPct}%
                        </span>
                      `).join('')}
                    </div>
                  </div>
                </details>
              ` : ''}

              <div class="par-subpills" style="padding:0;margin-bottom:10px;">
                <button type="button" class="par-subpill ${historyFilter === 'all' ? 'active' : ''}" data-par-hf="all">All (${dateScopedExams.length})</button>
                <button type="button" class="par-subpill ${historyFilter === 'mock_exam' ? 'active' : ''}" data-par-hf="mock_exam">Mocks (${scopedMocks.length})</button>
                <button type="button" class="par-subpill ${historyFilter === 'daily_chapter' ? 'active' : ''}" data-par-hf="daily_chapter">Daily 100Q (${scopedDaily.length})</button>
                <button type="button" class="par-subpill ${historyFilter === 'chapter_test' ? 'active' : ''}" data-par-hf="chapter_test">Chapter (${scopedChapter.length})</button>
                <button type="button" class="par-subpill ${historyFilter === 'parent_assigned_test' ? 'active' : ''}" data-par-hf="parent_assigned_test">Parent (${scopedParent.length})</button>
                <button type="button" class="par-subpill ${historyFilter === 'pyq_paper' ? 'active' : ''}" data-par-hf="pyq_paper">PYQs (${scopedPyq.length})</button>
              </div>

              <div class="row-wrap" style="justify-content:space-between;align-items:center;gap:8px;margin-bottom:10px;">
                <div class="par-subpills" style="padding:0;">
                  <button type="button" class="par-subpill ${historyViewMode === 'folders' ? 'active' : ''}" data-par-hview="folders">📁 Chapter Folders (${chapterFolders.length})</button>
                  <button type="button" class="par-subpill ${historyViewMode === 'timeline' ? 'active' : ''}" data-par-hview="timeline">📅 Latest Date View</button>
                </div>
                <input id="par-hist-search" type="search" class="input" style="max-width:220px;padding:6px 10px;" value="${esc(historySearch)}" placeholder="Search chapter / test...">
              </div>

              ${filteredExams.length > 0 ? (
                historyViewMode === 'folders' ? `
                  <div class="stack" style="gap:10px;">
                    ${chapterFolders.map((folder, idx) => {
                      const latestBadgeCls = folder.latestPct >= 75 ? 'badge-success' : (folder.latestPct >= 50 ? 'badge-warning' : 'badge-danger');
                      return `
                        <details class="par-acc" ${idx < 2 ? 'open' : ''}>
                          <summary style="padding:11px 14px;">
                            <div class="par-acc-left">
                              <span style="font-size:1.25rem;line-height:1;">${folder.icon}</span>
                              <div class="par-acc-title-wrap">
                                <span class="par-acc-title">${esc(folder.title)}</span>
                                <span class="par-acc-sub">${esc(folder.sub)} &bull; Latest: ${esc(fmtTestWhen(folder.latestAt))}</span>
                              </div>
                            </div>
                            <div class="par-acc-right" style="gap:6px;">
                              <span class="badge badge-navy">${folder.exams.length} ${folder.exams.length === 1 ? 'Test' : 'Tests'}</span>
                              <span class="badge ${latestBadgeCls}" title="Latest Test Score">Latest ${folder.latestPct}%</span>
                              <span class="par-metric-chip" style="font-size:0.72rem;">Best ${folder.bestPct}%</span>
                              <span class="par-acc-chevron">▾</span>
                            </div>
                          </summary>
                          <div class="par-acc-body" style="padding:10px 12px;background:var(--bg-subtle);">
                            <div class="stack" style="gap:8px;">
                              ${folder.exams.map((ex) => renderExamCardHtml(ex)).join('')}
                            </div>
                          </div>
                        </details>
                      `;
                    }).join('')}
                  </div>
                ` : `
                  <div class="stack" style="gap:12px;">
                    ${dateGroups.map((grp, idx) => `
                      <details class="par-acc" ${idx < 3 ? 'open' : ''}>
                        <summary style="padding:10px 14px;">
                          <div class="par-acc-left">
                            <span style="font-size:1.15rem;line-height:1;">📅</span>
                            <div class="par-acc-title-wrap">
                              <span class="par-acc-title">${esc(fmtDateGroupHeader(grp.dateKey))}</span>
                              <span class="par-acc-sub">${grp.exams.length} ${grp.exams.length === 1 ? 'Test' : 'Tests'} completed</span>
                            </div>
                          </div>
                          <div class="par-acc-right">
                            <span class="badge badge-navy">${grp.exams.length} Tests</span>
                            <span class="par-acc-chevron">▾</span>
                          </div>
                        </summary>
                        <div class="par-acc-body" style="padding:10px 12px;background:var(--bg-subtle);">
                          <div class="stack" style="gap:8px;">
                            ${grp.exams.map((ex) => renderExamCardHtml(ex)).join('')}
                          </div>
                        </div>
                      </details>
                    `).join('')}
                  </div>
                `
              ) : '<p class="small-note" style="margin:0;">Is date/category mein koi completed test nahi hai.</p>'}
            </div>
          `}
        </div>
      `;

      panel.querySelectorAll('[data-tsub]').forEach((btn) => {
        btn.addEventListener('click', () => {
          testsSubView = btn.getAttribute('data-tsub') || 'history';
          global._parentTestsSub = testsSubView;
          renderHistoryTab(panel);
        });
      });

      const patChecks = [...panel.querySelectorAll('[data-pat-ch]')];
      const buildLivePatPrompt = () => {
        const selIds = patChecks.filter((c) => c.checked).map((c) => c.value);
        const selNames = selIds.map((cid) => {
          const ch = chapterMap.get(cid);
          return ch ? `${ch.subjectName}: ${ch.title}` : cid;
        });
        const qCnt = Number(panel.querySelector('#pat-count')?.value || 100);
        const diffSel = panel.querySelector('#pat-diff')?.value || 'Mixed';
        const includeMis = Boolean(panel.querySelector('#pat-mistakes-only')?.checked);
        const easyCnt = diffSel === 'Easy' ? qCnt : (diffSel === 'Mixed' ? Math.round(qCnt * 0.35) : 0);
        const modCnt = diffSel === 'Moderate' ? qCnt : (diffSel === 'Mixed' ? Math.round(qCnt * 0.40) : 0);
        const hardCnt = diffSel === 'Hard' ? qCnt : (diffSel === 'Mixed' ? (qCnt - easyCnt - modCnt) : 0);
        const totalParts = Math.ceil(qCnt / 100);
        const lines = [
          `Generate EXACTLY ${qCnt} unique, exam-ready MCQs STRICTLY based on CLASS 8 NCERT TEXTBOOK ONLY (no out-of-syllabus facts) for JMI Class 9 Entrance:`,
          `Selected Chapters (${selNames.length}):`,
          ...selNames.map((n, i) => `  ${i + 1}. ${n}`),
          `Difficulty Split: ${easyCnt} "Easy", ${modCnt} "Moderate", ${hardCnt} "Hard" (strictly use only Easy, Moderate, Hard).`,
          `Question Style: Make questions slightly longer and exam-standard (2-3 line conceptual, application, assertion/statement, formula, or scenario-based stems — NOT one-line trivial trivia).`,
          ...(includeMis ? [`Include extra revision focus on tricky/frequently-missed NCERT concepts and historical/conceptual traps.`] : []),
          `Timer Rule: Student gets 70 seconds per question (total ${qCnt} x 70s = ${Math.round((qCnt * 70) / 60)} min). Answer locks immediately on select.`,
          `Delivery: System automatically splits into ${totalParts} test part(s) of max 100 questions each.`,
          `Return ONLY valid JSON matching this exact schema (no markdown text outside JSON):`,
          `{`,
          `  "questions": [`,
          `    {`,
          `      "topic": "Exact NCERT topic name",`,
          `      "difficulty": "Easy" | "Moderate" | "Hard",`,
          `      "question": "Clear, detailed Class 8 NCERT exam-style question (2-3 lines)",`,
          `      "options": ["Option A", "Option B", "Option C", "Option D"],`,
          `      "correctIndex": 0,`,
          `      "explanation": "Clear 2-line NCERT explanation"`,
          `    }`,
          `  ]`,
          `}`
        ];
        return { text: lines.join('\n'), selCount: selIds.length, qCnt, totalParts };
      };

      const updatePatSelectedCount = () => {
        const cntEl = panel.querySelector('#pat-sel-count');
        const cnt = patChecks.filter((c) => c.checked).length;
        if (cntEl) cntEl.textContent = `${cnt} selected`;
        const wrap = panel.querySelector('#pat-live-prompt-wrap');
        const box = panel.querySelector('#pat-live-prompt-box');
        const meta = panel.querySelector('#pat-live-prompt-meta');
        if (!wrap || !box) return;
        if (cnt === 0) {
          wrap.classList.add('hidden');
          box.value = '';
          return;
        }
        const info = buildLivePatPrompt();
        wrap.classList.remove('hidden');
        box.value = info.text;
        if (meta) {
          meta.textContent = `${info.qCnt} Qs (${info.totalParts} test part${info.totalParts > 1 ? 's' : ''} of 100) • 70s/Q (${Math.round((info.qCnt * 70) / 60)} min) • Option Locked`;
        }
      };
      patChecks.forEach((c) => c.addEventListener('change', updatePatSelectedCount));
      panel.querySelector('#pat-count')?.addEventListener('change', updatePatSelectedCount);
      panel.querySelector('#pat-diff')?.addEventListener('change', updatePatSelectedCount);
      panel.querySelector('#pat-mistakes-only')?.addEventListener('change', updatePatSelectedCount);

      panel.querySelector('#pat-sub-filter')?.addEventListener('change', (ev) => {
        const subVal = ev.target.value || 'all';
        panel.querySelectorAll('[data-pat-group]').forEach((grp) => {
          grp.hidden = subVal !== 'all' && grp.getAttribute('data-pat-group') !== subVal;
        });
      });
      panel.querySelector('#pat-pick-weak')?.addEventListener('click', () => {
        const weakSet = new Set(weakChapters.slice(0, 6).map((c) => c.id));
        if (weakSet.size === 0) return global.ARApp.showToast('No weak chapters (<75%) right now.', 'info');
        patChecks.forEach((c) => { c.checked = weakSet.has(c.value); });
        updatePatSelectedCount();
      });

      const updatePatJsonStatus = (rawStr) => {
        const stEl = panel.querySelector('#pat-json-status');
        if (!stEl) return;
        const clean = String(rawStr || '').replace(/^```(?:json)?\s*|\s*```$/gi, '').trim();
        if (!clean) { stEl.textContent = ''; return; }
        try {
          const parsed = JSON.parse(clean);
          const list = Array.isArray(parsed) ? parsed : (parsed?.questions || parsed?.mcqs || parsed?.data);
          if (Array.isArray(list) && list.length > 0) {
            stEl.style.color = 'var(--success-text)';
            stEl.textContent = `Valid JSON: ${list.length} Qs ready`;
          } else {
            stEl.style.color = '#b45309';
            stEl.textContent = 'JSON mein "questions" array chahiye';
          }
        } catch (_e) {
          stEl.style.color = '#b91c1c';
          stEl.textContent = 'Invalid JSON syntax';
        }
      };

      panel.querySelector('#pat-json-file')?.addEventListener('change', async (ev) => {
        const f = ev.target?.files?.[0];
        if (!f) { updatePatJsonStatus(panel.querySelector('#pat-json-paste')?.value || ''); return; }
        if (f.size > 3.1 * 1024 * 1024) {
          global.ARApp.showToast('JSON file 3 MB se chhoti rakhein.', 'warning');
          ev.target.value = '';
          return;
        }
        try {
          const txt = await f.text();
          updatePatJsonStatus(txt);
        } catch (_e) {}
      });
      panel.querySelector('#pat-json-paste')?.addEventListener('input', (ev) => {
        updatePatJsonStatus(ev.target.value);
      });
      panel.querySelector('#pat-copy-json-prompt')?.addEventListener('click', async () => {
        const info = buildLivePatPrompt();
        const promptText = info.text;
        try {
          if (navigator.clipboard?.writeText) {
            await navigator.clipboard.writeText(promptText);
            global.ARApp.showToast(`NCERT Class 8 (${info.qCnt} Qs) Prompt copied!`, 'success');
            return;
          }
        } catch (_e) {}
        const box = panel.querySelector('#pat-live-prompt-box') || panel.querySelector('#pat-json-paste');
        if (box) { box.value = promptText; box.focus(); box.select?.(); }
        global.ARApp.showToast('Clipboard blocked — prompt box mein select ho gaya hai.', 'info');
      });

      // Mistakes tab listeners (chapter drilldown + status/search + 1-tap cleanup)
      panel.querySelector('#par-mis-back')?.addEventListener('click', () => {
        mistakeChapterId = '';
        global._parentMistakeChapterId = '';
        renderHistoryTab(panel);
      });
      panel.querySelectorAll('[data-mis-status]').forEach((btn) => {
        btn.addEventListener('click', () => {
          mistakeStatusFilter = btn.getAttribute('data-mis-status') || 'pending';
          global._parentMistakeStatusFilter = mistakeStatusFilter;
          renderHistoryTab(panel);
        });
      });
      panel.querySelector('#par-mis-search')?.addEventListener('input', (ev) => {
        mistakeSearch = ev.target.value || '';
        global._parentMistakeSearch = mistakeSearch;
        renderHistoryTab(panel);
        const inp = panel.querySelector('#par-mis-search');
        if (inp) { inp.focus(); const len = inp.value.length; inp.setSelectionRange?.(len, len); }
      });
      panel.querySelectorAll('[data-mis-ch]').forEach((el) => {
        el.addEventListener('click', (ev) => {
          ev.stopPropagation();
          mistakeChapterId = el.getAttribute('data-mis-ch') || '';
          global._parentMistakeChapterId = mistakeChapterId;
          renderHistoryTab(panel);
        });
      });
      panel.querySelector('#par-mis-ch-assign')?.addEventListener('click', async () => {
        if (!activeMistakeGroup) return;
        const btn = panel.querySelector('#par-mis-ch-assign');
        if (btn) btn.disabled = true;
        try {
          const res = await global.ARApi.parentAction('assign_custom_test', {
            title: `${activeMistakeGroup.title} — Mistakes Test (${activeMistakeGroup.pendingCount})`,
            questionCount: activeMistakeGroup.pendingCount <= 10 ? 10 : (activeMistakeGroup.pendingCount <= 25 ? 25 : 50),
            difficultyMode: 'Mixed',
            mistakesOnly: true,
            chapterIds: [activeMistakeGroup.chapterId]
          });
          if (res?.assignedTest) serverMeta.assignedTests = [res.assignedTest, ...(serverMeta.assignedTests || [])];
          global.ARApp.showToast(`${activeMistakeGroup.title} Mistakes Test assigned to Ali ✓`, 'success');
          renderHistoryTab(panel);
        } catch (err) {
          global.ARApp.showToast(err.message || 'Could not assign chapter mistakes test.', 'danger');
          if (btn) btn.disabled = !navigator.onLine;
        }
      });

      panel.querySelector('#par-assign-mistakes-btn')?.addEventListener('click', async () => {
        const btn = panel.querySelector('#par-assign-mistakes-btn');
        const chIds = [...new Set(pendingMistakesTop.map((m) => m.chapter).filter(Boolean))].slice(0, 8);
        if (chIds.length === 0) return;
        if (btn) btn.disabled = true;
        try {
          const res = await global.ARApi.parentAction('assign_custom_test', {
            title: `Mistakes Cleanup (${Math.min(25, pendingMistakeCount)} Pending)`,
            questionCount: 25,
            difficultyMode: 'Mixed',
            mistakesOnly: true,
            chapterIds: chIds
          });
          if (res?.assignedTest) serverMeta.assignedTests = [res.assignedTest, ...(serverMeta.assignedTests || [])];
          global.ARApp.showToast('Mistakes Cleanup Test assigned to Ali ✓', 'success');
          renderHistoryTab(panel);
        } catch (err) {
          global.ARApp.showToast(err.message || 'Could not assign mistakes test.', 'danger');
          if (btn) btn.disabled = !navigator.onLine;
        }
      });

      panel.querySelector('#par-assign-test-form')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const chapterIds = patChecks.filter((c) => c.checked).map((c) => c.value).slice(0, 25);
        if (chapterIds.length === 0) return global.ARApp.showToast('Select at least 1 chapter.', 'warning');
        const file = panel.querySelector('#pat-json-file')?.files?.[0] || null;
        const pasted = panel.querySelector('#pat-json-paste')?.value.trim() || '';
        if (file && file.size > 3.1 * 1024 * 1024) {
          return global.ARApp.showToast('JSON file 3 MB se chhoti rakhein.', 'warning');
        }
        let rawJson = '';
        if (file) {
          rawJson = (await file.text()).trim();
        } else if (pasted) {
          rawJson = pasted;
        }
        const submitBtn = panel.querySelector('#pat-submit-btn');
        if (submitBtn) submitBtn.disabled = true;
        try {
          const includeMis = Boolean(panel.querySelector('#pat-mistakes-only')?.checked);
          const payload = {
            title: panel.querySelector('#pat-title')?.value.trim(),
            questionCount: Number(panel.querySelector('#pat-count')?.value || 100),
            difficultyMode: panel.querySelector('#pat-diff')?.value || 'Mixed',
            mistakesOnly: includeMis,
            includeHistory: includeMis,
            chapterIds
          };
          if (rawJson) {
            payload.rawJson = rawJson;
            payload.saveToChapterBank = Boolean(panel.querySelector('#pat-save-bank')?.checked);
          }
          const res = await global.ARApi.parentAction('assign_custom_test', payload);
          const added = Array.isArray(res?.assignedTests) && res.assignedTests.length > 0
            ? res.assignedTests
            : (res?.assignedTest ? [res.assignedTest] : []);
          if (added.length > 0) serverMeta.assignedTests = [...added, ...(serverMeta.assignedTests || [])];
          const extraMsg = res?.savedToBankCount > 0 ? ` (+${res.savedToBankCount} saved to Q-Bank)` : '';
          global.ARApp.showToast(`${added.length > 1 ? `${added.length} Tests (100-100 Qs)` : 'Special Test'} assigned to Ali!${extraMsg}`, 'success');
          renderHistoryTab(panel);
        } catch (err) {
          if (submitBtn) submitBtn.disabled = !navigator.onLine;
          global.ARApp.showToast(err.message || 'Could not assign test.', 'danger');
        }
      });

      panel.querySelectorAll('[data-pat-del]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const testId = btn.getAttribute('data-pat-del');
          try {
            await global.ARApi.parentAction('delete_assigned_test', { testId });
            serverMeta.assignedTests = (serverMeta.assignedTests || []).filter((t) => t.testId !== testId);
            global.ARApp.showToast('Removed assigned test.', 'success');
            renderHistoryTab(panel);
          } catch (err) {
            global.ARApp.showToast(err.message || 'Could not remove test.', 'danger');
          }
        });
      });

      panel.querySelectorAll('[data-par-unlock]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const scope = btn.getAttribute('data-par-unlock');
          const ok = await global.ARApp.confirmDialog('Unlock Gemini Lock?', 'Allow Ali to generate fresh Gemini questions for this chapter/mode?', 'Unlock');
          if (!ok) return;
          btn.disabled = true;
          try {
            await global.ARApi.parentAction('unlock_gemini_lock', { scope });
            activeLocks = activeLocks.filter((l) => l.scope !== scope);
            if (geminiLocks && geminiLocks[scope]) geminiLocks[scope].locked = false;
            global.ARApp.showToast('Unlocked! Fresh Gemini test available now.', 'success');
            renderHistoryTab(panel);
          } catch (err) {
            global.ARApp.showToast(err.message || 'Could not unlock.', 'danger');
            btn.disabled = !navigator.onLine;
          }
        });
      });

      panel.querySelectorAll('[data-par-hd]').forEach((btn) => {
        btn.addEventListener('click', () => {
          historyDateMode = btn.getAttribute('data-par-hd') || 'all';
          global._parentHistoryDateMode = historyDateMode;
          renderHistoryTab(panel);
        });
      });
      panel.querySelector('#par-hist-date')?.addEventListener('change', (ev) => {
        const val = ev.target.value;
        if (!val) return;
        historyCustomDate = val;
        historyDateMode = 'custom';
        global._parentHistoryCustomDate = historyCustomDate;
        global._parentHistoryDateMode = historyDateMode;
        renderHistoryTab(panel);
      });

      panel.querySelectorAll('[data-par-hf]').forEach((btn) => {
        btn.addEventListener('click', () => {
          historyFilter = btn.getAttribute('data-par-hf') || 'all';
          global._parentHistoryFilter = historyFilter;
          renderHistoryTab(panel);
        });
      });

      panel.querySelectorAll('[data-par-hview]').forEach((btn) => {
        btn.addEventListener('click', () => {
          global._parentHistoryViewMode = btn.getAttribute('data-par-hview') || 'folders';
          renderHistoryTab(panel);
        });
      });

      panel.querySelector('#par-hist-search')?.addEventListener('input', (ev) => {
        global._parentHistorySearch = ev.target.value || '';
        const val = global._parentHistorySearch;
        const pos = ev.target.selectionStart || val.length;
        renderHistoryTab(panel);
        const inp = panel.querySelector('#par-hist-search');
        if (inp) {
          inp.focus();
          try { inp.setSelectionRange(pos, pos); } catch (_e) {}
        }
      });

      panel.querySelectorAll('[data-par-inspect]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const eid = btn.getAttribute('data-par-inspect');
          let ex = allExams.find((x) => (x.id === eid || x.attemptId === eid));
          if (!ex) return;
          if ((!ex.items || ex.items.length === 0) && navigator.onLine && global.ARApi?.getExamAttempt) {
            try {
              const res = await global.ARApi.getExamAttempt(eid);
              if (res?.exam) ex = res.exam;
            } catch (_e) {}
          }
          openExamInspectModal(ex, esc);
        });
      });

      panel.querySelectorAll('[data-par-del-exam]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const attemptId = btn.getAttribute('data-par-del-exam');
          if (!attemptId) return;
          if (!global.confirm('Kya aap is test record ko Parent aur Student dono ke history se permanently delete karna chahte hain?')) return;
          btn.disabled = true;
          try {
            const res = await global.ARApi.parentAction('delete_exam_attempt', { attemptId });
            await global.ARStorage?.applyParentActionLocally?.(res);
            await global.ARStorage?.purgeDeletedExamAttemptsLocally?.([attemptId]);
            if (res?.settings) {
              effectiveSettings = res.settings;
              if (cachedServerMeta) cachedServerMeta.studentSettings = res.settings;
            }
            const idx = allExams.findIndex((x) => String(x.id || x.attemptId) === String(attemptId));
            if (idx >= 0) allExams.splice(idx, 1);
            global.ARApp.showToast('Test record Parent aur Student history se delete ho gaya ✓', 'success');
            renderHistoryTab(panel);
          } catch (err) {
            btn.disabled = !navigator.onLine;
            global.ARApp.showToast(err.message || 'Could not delete test record.', 'danger');
          }
        });
      });
    }

    // =====================================================
    // TAB 3: Syllabus (Sub-views: Videos/PDFs, Matrix, Add MCQ, Covers/Checklist)
    // =====================================================
    function renderMediaTab(panel) {
      const curChId = getCurChId();
      const curSubFilter = getCurSubFilter();
      panel.innerHTML = `
        <div class="stack par-no-print" style="gap:14px;">
          <div class="par-subpills">
            <button type="button" class="par-subpill ${mediaSubView === 'editor' ? 'active' : ''}" data-msub="editor">${ico('video', 15)} Videos &amp; PDFs</button>
            <button type="button" class="par-subpill ${mediaSubView === 'docimport' ? 'active' : ''}" data-msub="docimport">${ico('pyq', 15)} Doc / JSON Import</button>
            <button type="button" class="par-subpill ${mediaSubView === 'matrix' ? 'active' : ''}" data-msub="matrix">${ico('syllabus', 15)} Book Matrix</button>
            <button type="button" class="par-subpill ${mediaSubView === 'addq' ? 'active' : ''}" data-msub="addq">${ico('plus', 15)} Q-Bank Editor</button>
            <button type="button" class="par-subpill ${mediaSubView === 'covers' ? 'active' : ''}" data-msub="covers">${ico('check', 15)} Checklist &amp; Covers</button>
          </div>

          ${mediaSubView === 'docimport' ? `
            <div class="stack" style="gap:14px;">
              <div class="card par-mod-card is-mod-mission" style="border-radius:18px;">
                <h2 class="section-heading" style="margin:0 0 4px;display:inline-flex;align-items:center;gap:8px;"><span class="par-mod-ico is-mission">${ico('pyq', 16)}</span> Claude JSON &amp; Doc Importer (MCQs • AI Notes • Vocabulary)</h2>
                <p class="small-note" style="margin:0 0 12px;">
                  Claude se <strong>MCQs (100–500 Qs)</strong>, <strong>AI Notes JSON</strong>, ya <strong>Vocabulary JSON</strong> banwa kar upload/paste karein — Gemini AI par <strong>0% pressure</strong>, aur student me saare features proper work karenge!
                </p>

                <div class="grid-2" style="gap:10px;margin-bottom:8px;">
                  <div class="form-field" style="margin:0;">
                    <label class="form-label" for="pdoc-sub">1. Select Subject (Category)</label>
                    <select id="pdoc-sub" class="select" style="background:var(--white);">
                      ${buildSubjectOptions(curSubFilter, true)}
                    </select>
                  </div>
                  <div class="form-field" style="margin:0;">
                    <label class="form-label" for="pdoc-ch">2. Select Chapter</label>
                    <select id="pdoc-ch" class="select" style="background:var(--white);">
                      ${buildCategorizedChapterOptions(curChId, curSubFilter, (c) => {
                        const cnt = Number(c.parentDocMeta?.count) || questions.filter((q) => q.chapterId === c.id && q.isParentDoc && !q.disabledByParent).length;
                        const hasNotes = aiNotesByChapter.has(c.id);
                        const vCnt = vocabCountByChapter.get(c.id) || 0;
                        return [cnt > 0 ? `${cnt} Qs` : '', hasNotes ? 'Notes ✓' : '', vCnt > 0 ? `${vCnt} Vocab` : ''].filter(Boolean).join(' • ');
                      })}
                    </select>
                  </div>
                </div>
                <div id="pdoc-sub-stats" class="small-note" style="margin-bottom:10px;padding:7px 10px;background:var(--white);border-radius:10px;border:1px solid var(--border-light);">
                  ${getSubjectReadinessSummary(curSubFilter)}
                </div>

                <div id="pdoc-status-box" class="par-item-card" style="background:var(--white);margin-bottom:12px;"></div>

                <div class="par-subpills" style="margin-bottom:12px;">
                  <button type="button" class="par-subpill ${docImportKind === 'mcq' ? 'active' : ''}" data-pdoc-kind="mcq">1. MCQs (100–500 Qs)</button>
                  <button type="button" class="par-subpill ${docImportKind === 'notes' ? 'active' : ''}" data-pdoc-kind="notes">2. AI Notes (JSON)</button>
                  <button type="button" class="par-subpill ${docImportKind === 'vocab' ? 'active' : ''}" data-pdoc-kind="vocab">3. Vocabulary (JSON)</button>
                </div>

                ${docImportKind === 'notes' ? `
                  <div class="par-item-card" style="background:var(--white);margin-bottom:12px;border:1px solid var(--border-sky);">
                    <div class="par-item-head" style="flex-wrap:wrap;gap:8px;">
                      <div>
                        <strong style="color:var(--navy-900);">&#128221; Claude AI Notes &amp; Combined Notes+Vocab Prompt</strong>
                        <div class="small-note">Ek hi NCERT PDF se Notes + 40 Vocab ek saath banayein — paste karte hi dono alag-alag save ho jayenge!</div>
                      </div>
                      <div class="row-wrap" style="gap:6px;">
                        <button type="button" class="btn btn-primary btn-sm" id="pdoc-copy-notes-vocab-prompt">&#128218; Copy Notes + 40 Vocab Prompt</button>
                        <button type="button" class="btn btn-secondary btn-sm" id="pdoc-copy-notes-prompt">&#128203; Only Notes Prompt</button>
                      </div>
                    </div>
                  </div>
                  <form id="pdoc-notes-form" class="stack" style="gap:10px;">
                    <div class="form-field">
                      <label class="form-label" for="pdoc-notes-file">Upload AI Notes JSON File (.json)</label>
                      <input id="pdoc-notes-file" type="file" accept=".json,application/json" class="input" style="padding:8px;background:var(--white);">
                    </div>
                    <div class="form-field">
                      <label class="form-label" for="pdoc-notes-paste">Ya Claude ka Notes JSON Direct Paste Karein</label>
                      <textarea id="pdoc-notes-paste" class="textarea" rows="5" placeholder='{ "shortNotes": "...", "bulletPoints": [...], "easyHindiExplanation": [...] }'></textarea>
                    </div>
                    <div class="row-wrap" style="justify-content:flex-end;">
                      <button type="submit" class="btn btn-primary" id="pdoc-notes-save-btn" ${!navigator.onLine ? 'disabled' : ''}>Import AI Notes JSON (0% AI Load)</button>
                    </div>
                  </form>
                ` : docImportKind === 'vocab' ? `
                  <div class="par-item-card" style="background:var(--white);margin-bottom:12px;border:1px solid var(--border-sky);">
                    <div class="par-item-head">
                      <div>
                        <strong style="color:var(--navy-900);">&#128218; Claude Vocabulary Prompt</strong>
                        <div class="small-note">4 Hindi/English meanings, 3 Synonyms, 3 Antonyms, NCERT line, Hindi definition &amp; example — Vocabulary + A–Z Dictionary sab me chalega!</div>
                      </div>
                    </div>
                    <div class="row-wrap" style="gap:8px;align-items:center;">
                      <select id="pdoc-vocab-count" class="select" style="max-width:130px;">
                        <option value="25">25 Words</option>
                        <option value="40" selected>40 Words</option>
                        <option value="60">60 Words</option>
                        <option value="100">100 Words</option>
                      </select>
                      <button type="button" class="btn btn-secondary btn-sm" id="pdoc-copy-vocab-prompt">&#128203; Copy Vocab Prompt</button>
                    </div>
                  </div>
                  <form id="pdoc-vocab-form" class="stack" style="gap:10px;">
                    <div class="form-field">
                      <label class="form-label" for="pdoc-vocab-file">Upload Vocabulary JSON File (.json)</label>
                      <input id="pdoc-vocab-file" type="file" accept=".json,application/json" class="input" style="padding:8px;background:var(--white);">
                    </div>
                    <div class="form-field">
                      <label class="form-label" for="pdoc-vocab-paste">Ya Claude ka Vocabulary JSON Direct Paste Karein</label>
                      <textarea id="pdoc-vocab-paste" class="textarea" rows="5" placeholder='{ "words": [ { "word": "...", "hindiMeaning": "...", "meanings": [...] } ] }'></textarea>
                    </div>
                    <label class="row-wrap" style="gap:8px;font-size:0.86rem;font-weight:600;">
                      <input type="checkbox" id="pdoc-vocab-replace">
                      Is chapter ki purani vocabulary replace karein (uncheck karne par naye words merge/add honge)
                    </label>
                    <div class="row-wrap" style="justify-content:flex-end;">
                      <button type="submit" class="btn btn-primary" id="pdoc-vocab-save-btn" ${!navigator.onLine ? 'disabled' : ''}>Import Vocabulary JSON (0% AI Load)</button>
                    </div>
                  </form>
                ` : `
                  <div class="par-item-card" style="background:var(--white);margin-bottom:12px;border:1px solid var(--border-sky);">
                    <div class="par-item-head">
                      <div>
                        <strong style="color:var(--navy-900);">&#9889; Fastest Method (0% AI Pressure): Claude MCQ JSON</strong>
                        <div class="small-note">100, 130, 250 ya 500 Qs JSON me banwa kar upload/paste karein! Daily MCQ me 100-100 sets me divide hokar dikhega aur Chapter Test me Easy/Moderate/Hard classified dikhega.</div>
                      </div>
                    </div>
                    <div class="row-wrap" style="gap:8px;align-items:center;">
                      <select id="pdoc-claude-count" class="select" style="max-width:130px;">
                        <option value="100">100 Qs</option>
                        <option value="130">130 Qs</option>
                        <option value="150">150 Qs</option>
                        <option value="200">200 Qs</option>
                        <option value="250" selected>250 Qs</option>
                        <option value="500">500 Qs</option>
                      </select>
                      <button type="button" class="btn btn-secondary btn-sm" id="pdoc-copy-claude-prompt">&#128203; Copy Claude MCQ Prompt</button>
                      <button type="button" class="btn btn-primary btn-sm" id="pdoc-copy-math-concept-prompt">&#129518; Copy 50-Concept + Test Prompt</button>
                    </div>
                  </div>

                  <form id="pdoc-import-form" class="stack" style="gap:10px;">
                    <div class="form-field">
                      <label class="form-label" for="pdoc-file">Option 1: Upload File (.json Recommended, .docx, .md, .txt, .pdf — max 3 MB)</label>
                      <input id="pdoc-file" type="file" accept=".json,.docx,.pdf,.txt,.md,application/json,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/pdf,text/plain" class="input" style="padding:8px;background:var(--white);">
                    </div>
                    <div class="form-field">
                      <label class="form-label" for="pdoc-paste">Option 2: Ya JSON / Questions Text Direct Paste Karein</label>
                      <textarea id="pdoc-paste" class="textarea" rows="5" placeholder='Claude ka JSON { "questions": [...] } ya plain questions paste karein...'></textarea>
                    </div>
                    <label class="row-wrap" style="gap:8px;font-size:0.86rem;font-weight:600;">
                      <input type="checkbox" id="pdoc-replace" checked>
                      Is chapter ke purane Parent Doc questions replace karein (uncheck karne par naye add honge)
                    </label>
                    <div id="pdoc-prog-wrap" class="card card-compact hidden" style="background:var(--white);gap:6px;">
                      <div class="row-wrap" style="justify-content:space-between;align-items:center;">
                        <span class="small-note" id="pdoc-prog-text" style="font-weight:700;color:var(--navy-900);">Preparing batches...</span>
                        <button type="button" class="btn btn-danger btn-sm" id="pdoc-stop-btn">Stop</button>
                      </div>
                      <div class="progress-track"><div class="progress-fill" id="pdoc-prog-bar" style="width:0%;"></div></div>
                    </div>
                    <div class="row-wrap" style="justify-content:flex-end;">
                      <button type="submit" class="btn btn-primary" id="pdoc-run-btn" ${!navigator.onLine ? 'disabled' : ''}>
                        Import &amp; Divide (Easy / Moderate / Hard)
                      </button>
                    </div>
                  </form>
                `}
              </div>
            </div>
          ` : mediaSubView === 'editor' ? `
            <div class="card par-mod-card is-mod-report" id="par-media-manager" style="border-radius:18px;">
              <h2 class="section-heading" style="display:inline-flex;align-items:center;gap:8px;"><span class="par-mod-ico is-report">${ico('video', 16)}</span> Chapter Videos, NCERT PDF &amp; Pre-Generate</h2>
              <div class="grid-2" style="gap:10px;margin-bottom:8px;">
                <div class="form-field" style="margin:0;">
                  <label class="form-label" for="par-media-sub">Subject Category</label>
                  <select id="par-media-sub" class="select">
                    ${buildSubjectOptions(curSubFilter, true)}
                  </select>
                </div>
                <div class="form-field" style="margin:0;">
                  <label class="form-label" for="par-media-ch">Select Chapter</label>
                  <select id="par-media-ch" class="select">
                    ${buildCategorizedChapterOptions(curChId, curSubFilter, (c) => {
                      const vCount = Array.isArray(c.youtubeVideos) ? c.youtubeVideos.length : 0;
                      const pdfTag = (c.ncertPdf && c.ncertPdf.uploadId) ? 'PDF ✓' : '';
                      const vidTag = vCount > 0 ? `${vCount} Vid` : '';
                      return [vidTag, pdfTag].filter(Boolean).join(' • ');
                    })}
                  </select>
                </div>
              </div>
              <div id="par-media-sub-stats" class="small-note" style="margin-bottom:12px;padding:7px 10px;background:var(--bg-subtle);border-radius:10px;">
                ${getSubjectReadinessSummary(curSubFilter)}
              </div>

              <div class="card card-compact card-sky" style="margin-bottom:12px;">
                <label class="form-label" for="par-ch-note">Parent Guidance Note for Ali</label>
                <div class="row-wrap" style="gap:8px;align-items:center;">
                  <input id="par-ch-note" type="text" maxlength="400" class="input" style="flex:1;min-width:180px;" placeholder="e.g. Revise NCERT tables first">
                  <button type="button" class="btn btn-secondary btn-sm" id="par-ch-note-save" ${!navigator.onLine ? 'disabled' : ''}>Save Note</button>
                </div>
              </div>

              <div class="grid-2" style="align-items:start;">
                <form id="par-videos-form" class="card card-sky stack" style="gap:10px;">
                  <div class="row-wrap" style="justify-content:space-between;gap:8px;">
                    <strong style="color:var(--navy-900);">YouTube Videos (Max 30 &bull; Systematic Order)</strong>
                    <span class="badge badge-navy" id="par-vid-count-badge">0 / 30</span>
                  </div>
                  <div class="card card-compact stack" style="gap:6px;background:var(--white);border:1px dashed var(--sky-600);">
                    <div class="small-note" style="font-weight:700;color:var(--navy-900);">&#128220; Paste YouTube Playlist Link (Auto-Extract All Videos 1, 2, 3...)</div>
                    <div class="row-wrap" style="gap:6px;">
                      <input type="url" class="input" id="par-yt-playlist-url" style="flex:1;min-width:170px;" placeholder="https://www.youtube.com/playlist?list=PL...">
                      <button type="button" class="btn btn-primary btn-sm" id="par-yt-playlist-import-btn" ${!navigator.onLine ? 'disabled' : ''}>Extract &amp; Save</button>
                    </div>
                  </div>
                  <button type="button" class="btn btn-secondary btn-sm" id="par-yt-autofill-one" ${!navigator.onLine ? 'disabled' : ''}>
                    Auto-Find 3 JMI/AMU + NCERT Tutorial 6,7,8
                  </button>
                  <div id="par-yt-slots-wrap" class="stack" style="gap:8px;max-height:460px;overflow-y:auto;padding-right:4px;">
                  ${Array.from({ length: 30 }, (_, slot) => `
                    <div class="card card-compact stack ${slot >= 4 ? 'hidden' : ''}" data-yt-slot-row="${slot}" style="gap:6px;background:var(--white);">
                      <div class="row-wrap" style="justify-content:space-between;align-items:center;gap:6px;">
                        <div class="small-note" style="font-weight:700;color:var(--navy-900);">${slot === 3 ? 'Video #4 (NCERT TUTORIAL 6,7 &amp; 8)' : `Video #${slot + 1}`}</div>
                        <div class="row-wrap" style="gap:4px;">
                          <button type="button" class="btn btn-subtle btn-sm" style="padding:2px 7px;font-size:0.74rem;" data-yt-move="${slot}" data-yt-dir="-1" title="Move Up" ${slot === 0 ? 'disabled' : ''}>&uarr;</button>
                          <button type="button" class="btn btn-subtle btn-sm" style="padding:2px 7px;font-size:0.74rem;" data-yt-move="${slot}" data-yt-dir="1" title="Move Down" ${slot === 29 ? 'disabled' : ''}>&darr;</button>
                          <button type="button" class="btn btn-ghost btn-sm" style="padding:2px 7px;font-size:0.74rem;" data-yt-clear-slot="${slot}" title="Clear this slot">&times;</button>
                        </div>
                      </div>
                      <input type="text" class="input" id="par-yt-title-${slot}" maxlength="140" placeholder="Video title">
                      <input type="url" class="input" id="par-yt-url-${slot}" placeholder="https://www.youtube.com/watch?v=... or playlist?list=...">
                    </div>
                  `).join('')}
                  </div>
                  <div class="row-wrap" style="justify-content:space-between;gap:6px;">
                    <div class="row-wrap" style="gap:6px;">
                      <button type="button" class="btn btn-secondary btn-sm" id="par-yt-add-slot">+ Add Video Slot</button>
                      <button type="button" class="btn btn-danger btn-sm" id="par-yt-clear" ${!navigator.onLine ? 'disabled' : ''}>Clear All</button>
                    </div>
                    <button type="submit" class="btn btn-primary btn-sm" ${!navigator.onLine ? 'disabled' : ''}>Save Videos</button>
                  </div>
                </form>

                <div class="card card-sky stack" style="gap:12px;">
                  <div class="row-wrap" style="justify-content:space-between;">
                    <strong style="color:var(--navy-900);">NCERT Book PDF</strong>
                    <span class="badge badge-neutral" id="par-pdf-status-badge">No PDF</span>
                  </div>
                  <a id="par-pdf-search-link" href="https://www.google.com/search?q=class+8th+ncert+pdf" target="_blank" rel="noopener noreferrer" class="btn btn-secondary btn-sm" style="justify-content:space-between;text-align:left;background:var(--white);border:1px dashed var(--sky-600);color:var(--navy-900);">
                    <span id="par-pdf-search-label">&#128269; Class 8th NCERT PDF</span>
                    <span>Search &nearr;</span>
                  </a>
                  <div id="par-pdf-current-info" class="small-note">No NCERT PDF uploaded yet.</div>
                  <div class="form-field">
                    <label class="form-label" for="par-pdf-file">Upload Chapter PDF (max 25 MB)</label>
                    <input id="par-pdf-file" type="file" accept="application/pdf,.pdf" class="input" style="padding:8px;">
                  </div>
                  <div id="par-pdf-progress-wrap" class="hidden">
                    <div class="small-note" id="par-pdf-progress-text" style="margin-bottom:4px;">Uploading PDF...</div>
                    <div class="progress-track"><div class="progress-fill" id="par-pdf-progress-bar" style="width:0%;"></div></div>
                  </div>
                  <div class="row-wrap" style="justify-content:space-between;">
                    <button type="button" class="btn btn-danger btn-sm" id="par-pdf-delete" disabled>Remove</button>
                    <button type="button" class="btn btn-primary btn-sm" id="par-pdf-upload" ${!navigator.onLine ? 'disabled' : ''}>Upload PDF</button>
                  </div>
                  <div style="border-top:1px solid var(--border-light);padding-top:10px;">
                    <button type="button" class="btn btn-secondary btn-sm" id="par-pregen-ch" style="width:100%;" disabled>
                      Pre-Generate AI Notes &amp; 25+ Vocab
                    </button>
                    <div id="par-pregen-status" class="small-note" style="margin-top:6px;"></div>
                  </div>
                </div>
              </div>

              <div class="card card-sky stack" style="gap:10px;margin-top:14px;">
                <div class="row-wrap" style="justify-content:space-between;align-items:center;gap:8px;">
                  <strong style="color:var(--navy-900);">Bulk Upload Subject PDFs</strong>
                  <a href="https://ncert.nic.in/textbook.php" target="_blank" rel="noopener noreferrer" class="btn btn-secondary btn-sm">NCERT Site &nearr;</a>
                </div>
                <div class="form-grid">
                  <div class="form-field">
                    <label class="form-label" for="par-bulk-pdf-sub">Target Subject</label>
                    <select id="par-bulk-pdf-sub" class="select" style="background:var(--white);">
                      ${subjects.map((s) => {
                        const missing = (s.chapters || []).filter((c) => !(c.ncertPdf && c.ncertPdf.uploadId)).length;
                        return `<option value="${esc(s.id)}">${esc(s.name)} (${missing} missing)</option>`;
                      }).join('')}
                    </select>
                  </div>
                  <div class="form-field">
                    <label class="form-label" for="par-pdf-bulk-files">Select Multiple PDFs</label>
                    <input id="par-pdf-bulk-files" type="file" multiple accept="application/pdf,.pdf" class="input" style="padding:8px;background:var(--white);">
                  </div>
                </div>
                <div id="par-pdf-bulk-preview" class="hidden stack" style="gap:8px;"></div>
                <div id="par-pdf-bulk-prog-wrap" class="hidden">
                  <div class="small-note" id="par-pdf-bulk-prog-text" style="margin-bottom:4px;">Preparing...</div>
                  <div class="progress-track"><div class="progress-fill" id="par-pdf-bulk-prog-bar" style="width:0%;"></div></div>
                </div>
              </div>
            </div>
          ` : mediaSubView === 'matrix' ? `
            <div class="card" style="border-radius:18px;">
              <div class="row-wrap" style="justify-content:space-between;align-items:center;margin-bottom:10px;gap:8px;">
                <div>
                  <h2 class="section-heading" style="margin:0;">110-Chapter Book Coverage</h2>
                  <p class="small-note" style="margin:3px 0 0;">Har chapter mein kaunse section complete ya pending hain</p>
                </div>
                <div class="row-wrap" style="gap:6px;width:100%;">
                  <select id="par-mtx-sub" class="select" style="flex:1;min-width:150px;">
                    ${subjects.map((s) => `<option value="${esc(s.id)}" ${s.id === (global._parentMtxSub || subjects[0]?.id) ? 'selected' : ''}>${esc(s.shortName || s.name)} (${(s.chapters || []).length})</option>`).join('')}
                  </select>
                  <select id="par-mtx-status" class="select" style="flex:1;min-width:140px;">
                    ${[
                      ['all', 'All Status'],
                      ['untouched', 'Untouched (0/5)'],
                      ['progress', 'In Progress'],
                      ['done', 'Complete (5/5)'],
                      ['locked', 'Mastery Locked']
                    ].map(([val, label]) => `<option value="${val}" ${(global._parentMtxStatus || 'all') === val ? 'selected' : ''}>${label}</option>`).join('')}
                  </select>
                </div>
              </div>
              <div id="par-mtx-body"></div>
            </div>
          ` : mediaSubView === 'addq' ? `
            <div class="stack" style="gap:14px;">
              <div class="card" style="border-radius:18px;">
                <div class="row-wrap" style="justify-content:space-between;align-items:center;gap:8px;">
                  <div>
                    <h2 class="section-heading" id="pmq-form-heading" style="margin:0;">Add / Edit Chapter MCQ</h2>
                    <p class="small-note" style="margin:2px 0 0;">Bina code chhedhe naya MCQ daalein ya kisi existing question ko fix karein.</p>
                  </div>
                  <button type="button" class="btn btn-subtle btn-sm hidden" id="pmq-cancel-edit">Cancel Edit</button>
                </div>
                <form id="par-add-mcq-form" class="form-grid" style="margin-top:10px;">
                  <input type="hidden" id="pmq-edit-id" value="">
                  <div class="form-field">
                    <label class="form-label" for="pmq-sub">Subject &amp; Target Chapter</label>
                    <div class="row-wrap" style="gap:6px;">
                      <select id="pmq-sub" class="select" style="max-width:155px;">
                        ${buildSubjectOptions(curSubFilter, true)}
                      </select>
                      <select id="pmq-ch" class="select" style="flex:1;">
                        ${buildCategorizedChapterOptions(curChId, curSubFilter)}
                      </select>
                    </div>
                  </div>
                  <div class="form-field">
                    <label class="form-label" for="pmq-diff">Difficulty &amp; Topic</label>
                    <div class="row-wrap" style="gap:6px;">
                      <select id="pmq-diff" class="select" style="max-width:130px;">
                        <option value="Easy">Easy</option>
                        <option value="Moderate" selected>Moderate</option>
                        <option value="Hard">Hard</option>
                      </select>
                      <input id="pmq-topic" type="text" class="input" maxlength="80" placeholder="Topic name" style="flex:1;" required>
                    </div>
                  </div>
                  <div class="form-field form-field-full">
                    <label class="form-label" for="pmq-q">Question Text</label>
                    <textarea id="pmq-q" class="textarea" rows="2" placeholder="Enter question clearly..." required></textarea>
                  </div>
                  <div class="form-field"><label class="form-label" for="pmq-o0">Option A</label><input id="pmq-o0" type="text" class="input" required></div>
                  <div class="form-field"><label class="form-label" for="pmq-o1">Option B</label><input id="pmq-o1" type="text" class="input" required></div>
                  <div class="form-field"><label class="form-label" for="pmq-o2">Option C</label><input id="pmq-o2" type="text" class="input" required></div>
                  <div class="form-field"><label class="form-label" for="pmq-o3">Option D</label><input id="pmq-o3" type="text" class="input" required></div>
                  <div class="form-field">
                    <label class="form-label" for="pmq-ans">Correct Option</label>
                    <select id="pmq-ans" class="select">
                      <option value="0">Option A</option>
                      <option value="1">Option B</option>
                      <option value="2">Option C</option>
                      <option value="3">Option D</option>
                    </select>
                  </div>
                  <div class="form-field">
                    <label class="form-label" for="pmq-exp">Short Explanation</label>
                    <input id="pmq-exp" type="text" class="input" maxlength="300" placeholder="Why this option is right..." required>
                  </div>
                  <div class="form-field form-field-full">
                    <button type="submit" class="btn btn-primary" id="pmq-submit-btn" ${!navigator.onLine ? 'disabled' : ''}>Save Custom MCQ</button>
                  </div>
                </form>
              </div>

              <div class="card" style="border-radius:18px;">
                <div class="row-wrap" style="justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px;">
                  <div>
                    <h2 class="section-heading" style="margin:0;">Manage Chapter Questions</h2>
                    <p class="small-note" style="margin:2px 0 0;">Galat question ko Edit karein, Hide karein, ya Custom question delete karein.</p>
                  </div>
                  <button type="button" class="btn btn-secondary btn-sm" id="pmq-load-bank" ${!navigator.onLine ? 'disabled' : ''}>Load Chapter Bank</button>
                </div>
                <input id="pmq-bank-search" type="search" class="input" style="margin-bottom:10px;" placeholder="Filter loaded questions...">
                <div id="pmq-bank-list" class="stack" style="gap:8px;">
                  <p class="small-note" style="margin:0;">Selected chapter ke questions dekhne ke liye &ldquo;Load Chapter Bank&rdquo; tap karein.</p>
                </div>
              </div>
            </div>
          ` : `
            <div class="stack" style="gap:14px;">
              <div class="card" style="border-radius:18px;">
                <div class="row-wrap" style="justify-content:space-between;margin-bottom:10px;gap:8px;">
                  <div>
                    <h2 class="section-heading" style="margin:0;">110-Chapter PDF &amp; Video Checklist</h2>
                    <p class="small-note" style="margin:3px 0 0;">
                      PDF: <strong>${allChapterEntries.filter((c) => c.ncertPdf && c.ncertPdf.uploadId).length}/${allChapterEntries.length}</strong> •
                      Video: <strong>${allChapterEntries.filter((c) => Array.isArray(c.youtubeVideos) && c.youtubeVideos.length > 0).length}/${allChapterEntries.length}</strong>
                    </p>
                  </div>
                  <button type="button" class="btn btn-primary btn-sm" id="par-yt-autofill-all" ${!navigator.onLine ? 'disabled' : ''}>
                    Auto-Fill Missing Videos
                  </button>
                </div>
                <div id="par-yt-bulk-wrap" class="card card-compact card-sky hidden" style="margin-bottom:10px;">
                  <div class="row-wrap" style="justify-content:space-between;margin-bottom:6px;">
                    <span class="small-note" id="par-yt-bulk-text" style="font-weight:700;color:var(--navy-900);">Searching videos...</span>
                    <button type="button" class="btn btn-danger btn-sm" id="par-yt-bulk-stop">Stop</button>
                  </div>
                  <div class="progress-track"><div class="progress-fill" id="par-yt-bulk-bar" style="width:0%;"></div></div>
                </div>
                <input id="par-chk-search" type="search" class="input" style="margin-bottom:8px;" placeholder="Filter chapters...">
                <div class="par-subpills" style="margin-bottom:10px;">
                  <button type="button" class="par-subpill active" data-chk-filter="all">All (${allChapterEntries.length})</button>
                  <button type="button" class="par-subpill" data-chk-filter="missing-pdf">No PDF</button>
                  <button type="button" class="par-subpill" data-chk-filter="missing-video">No Video</button>
                  <button type="button" class="par-subpill" data-chk-filter="ready">Ready ✓</button>
                </div>
                <div class="par-item-grid" style="max-height:460px;overflow-y:auto;">
                  ${allChapterEntries.map((c) => {
                    const hasPdf = !!(c.ncertPdf && c.ncertPdf.uploadId);
                    const vCount = Array.isArray(c.youtubeVideos) ? c.youtubeVideos.length : 0;
                    return `
                      <div class="par-item-card" data-chk-row data-has-pdf="${hasPdf}" data-has-vid="${vCount > 0}" data-chk-text="${esc(`${c.subjectName} ${c.title}`.toLowerCase())}">
                        <div class="par-item-head">
                          <div>
                            <div class="small-note" style="font-weight:700;">${esc(c.subjectName)}</div>
                            <strong>${esc(c.title)}</strong>
                          </div>
                          <button type="button" class="btn btn-secondary btn-sm" data-jump-media="${esc(c.id)}">Manage</button>
                        </div>
                        <div class="par-item-metrics">
                          <span class="par-metric-chip ${hasPdf ? 'is-right' : 'is-warn'}">${hasPdf ? 'PDF ✓' : 'No PDF'}</span>
                          <span class="par-metric-chip ${vCount > 0 ? 'is-right' : ''}">${vCount}/4 Videos</span>
                        </div>
                      </div>
                    `;
                  }).join('')}
                </div>
              </div>

              <div class="card" style="border-radius:18px;">
                <h2 class="section-heading">Syllabus Book Cover (A4) &amp; Importance</h2>
                <div class="grid-2" style="align-items:start;">
                  <div class="stack" style="gap:10px;">
                    <div class="form-field">
                      <label class="form-label" for="par-cover-sub">Select Subject</label>
                      <select id="par-cover-sub" class="select">
                        ${subjects.map((s) => `<option value="${esc(s.id)}" ${s.id === (global._parentCoverSubjectId || subjects[0]?.id) ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}
                      </select>
                    </div>
                    <input id="par-cover-file" type="file" accept="image/*" class="input" style="padding:8px;">
                    <div class="row-wrap" style="justify-content:space-between;">
                      <button type="button" class="btn btn-secondary btn-sm" id="par-cover-reset" ${!navigator.onLine ? 'disabled' : ''}>Reset Default</button>
                      <button type="button" class="btn btn-primary btn-sm" id="par-cover-upload" ${!navigator.onLine ? 'disabled' : ''}>Save A4 Cover</button>
                    </div>
                  </div>
                  <div class="card card-sky" style="display:flex;flex-direction:column;align-items:center;gap:8px;padding:12px;">
                    <div class="small-note" style="font-weight:700;">A4 Cover Preview</div>
                    <div id="par-cover-preview" class="par-cover-preview-box"></div>
                  </div>
                </div>
                <div class="row-wrap" style="gap:8px;margin-top:14px;">
                  <select id="par-imp-sub" class="select" style="max-width:170px;">
                    ${buildSubjectOptions(curSubFilter, true)}
                  </select>
                  <select id="par-imp-ch" class="select" style="flex:1;min-width:180px;">
                    ${buildCategorizedChapterOptions(curChId, curSubFilter, (c) => c.examImportance || 'unverified')}
                  </select>
                  <select id="par-imp-val" class="select" style="max-width:150px;">
                    <option value="unverified">Unverified</option>
                    <option value="high">High (PYQ)</option>
                    <option value="moderate">Moderate</option>
                    <option value="low">Low</option>
                  </select>
                  <button type="button" class="btn btn-primary btn-sm" id="par-imp-save" ${!navigator.onLine ? 'disabled' : ''}>Save Importance</button>
                </div>
              </div>
            </div>
          `}
        </div>
      `;

      panel.querySelectorAll('[data-msub]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const activeSel = panel.querySelector('#pdoc-ch') || panel.querySelector('#par-media-ch') || panel.querySelector('#pmq-ch') || panel.querySelector('#par-imp-ch');
          if (activeSel?.value) global._parentMediaChapterId = activeSel.value;
          mediaSubView = btn.getAttribute('data-msub') || 'editor';
          global._parentMediaSub = mediaSubView;
          renderMediaTab(panel);
        });
      });

      bindMediaTabHandlers(panel);
    }

    function bindMediaTabHandlers(panel) {
      const mediaChapterSelect = panel.querySelector('#par-media-ch');
      function syncMediaEditorForChapter(chId) {
        global._parentMediaChapterId = chId;
        const ch = allChapterEntries.find((c) => c.id === chId) || {};
        const noteInput = panel.querySelector('#par-ch-note');
        if (noteInput) noteInput.value = ch.parentNote || '';
        const pregenBtn = panel.querySelector('#par-pregen-ch');
        const pregenStatus = panel.querySelector('#par-pregen-status');
        if (pregenStatus) pregenStatus.textContent = '';
        if (pregenBtn) pregenBtn.disabled = !(ch.ncertPdf && ch.ncertPdf.uploadId && navigator.onLine);
        const vids = Array.isArray(ch.youtubeVideos) ? ch.youtubeVideos.slice(0, 30) : [];
        const countBadge = panel.querySelector('#par-vid-count-badge');
        if (countBadge) countBadge.textContent = `${vids.length} / 30`;
        const visibleSlotCount = Math.max(4, vids.length);
        for (let slot = 0; slot < 30; slot++) {
          const rowEl = panel.querySelector(`[data-yt-slot-row="${slot}"]`);
          if (rowEl) rowEl.classList.toggle('hidden', slot >= visibleSlotCount);
          const titleEl = panel.querySelector(`#par-yt-title-${slot}`);
          const urlEl = panel.querySelector(`#par-yt-url-${slot}`);
          if (titleEl) titleEl.value = vids[slot]?.title || '';
          if (urlEl) urlEl.value = vids[slot]?.url || '';
        }

        const pdfBadge = panel.querySelector('#par-pdf-status-badge');
        const pdfInfo = panel.querySelector('#par-pdf-current-info');
        const pdfDelBtn = panel.querySelector('#par-pdf-delete');
        const pdfSearchLink = panel.querySelector('#par-pdf-search-link');
        const pdfSearchLabel = panel.querySelector('#par-pdf-search-label');
        const cleanChName = String(ch.title || chId || 'Chapter')
          .replace(/^Chapter\s+\d+\s*:\s*/i, '')
          .replace(/\([^)]*\)/g, ' ')
          .replace(/\s+/g, ' ')
          .trim();
        const searchQuery = `${cleanChName} class 8th ncert pdf`;
        if (pdfSearchLink) {
          pdfSearchLink.href = `https://www.google.com/search?q=${encodeURIComponent(searchQuery)}`;
        }
        if (pdfSearchLabel) {
          pdfSearchLabel.textContent = `🔍 ${searchQuery}`;
        }
        if (ch.ncertPdf && ch.ncertPdf.uploadId) {
          const sizeMb = (Number(ch.ncertPdf.fileSize || 0) / (1024 * 1024)).toFixed(2);
          if (pdfBadge) { pdfBadge.className = 'badge badge-success'; pdfBadge.textContent = 'PDF ✓'; }
          if (pdfInfo) pdfInfo.innerHTML = `<strong>${esc(ch.ncertPdf.fileName)}</strong> (${sizeMb} MB)`;
          if (pdfDelBtn) pdfDelBtn.disabled = !navigator.onLine;
        } else {
          if (pdfBadge) { pdfBadge.className = 'badge badge-neutral'; pdfBadge.textContent = 'No PDF'; }
          if (pdfInfo) pdfInfo.textContent = 'No NCERT PDF uploaded for this chapter yet.';
          if (pdfDelBtn) pdfDelBtn.disabled = true;
        }
      }

      if (mediaChapterSelect) {
        syncMediaEditorForChapter(mediaChapterSelect.value);
        mediaChapterSelect.addEventListener('change', () => syncMediaEditorForChapter(mediaChapterSelect.value));
        wireSubjectChapterPair(panel, 'par-media-sub', 'par-media-ch', (c) => {
          const vCount = Array.isArray(c.youtubeVideos) ? c.youtubeVideos.length : 0;
          return [vCount > 0 ? `${vCount} Vid` : '', (c.ncertPdf && c.ncertPdf.uploadId) ? 'PDF ✓' : ''].filter(Boolean).join(' • ');
        }, (newChId) => syncMediaEditorForChapter(newChId), 'par-media-sub-stats');
      }
      wireSubjectChapterPair(panel, 'pmq-sub', 'pmq-ch', null);
      wireSubjectChapterPair(panel, 'par-imp-sub', 'par-imp-ch', (c) => c.examImportance || 'unverified');

      panel.querySelector('#par-ch-note-save')?.addEventListener('click', async () => {
        const chapterId = mediaChapterSelect?.value;
        const parentNote = panel.querySelector('#par-ch-note')?.value.trim() || '';
        if (!chapterId) return;
        try {
          await global.ARApi.parentAction('update_chapter_meta', { chapterId, parentNote });
          await global.ARStorage.hydrateFromServer();
          global.ARApp.showToast('Parent guidance note saved!', 'success');
          rerenderParentPreservingScroll(container);
        } catch (err) {
          global.ARApp.showToast(err.message || 'Could not save chapter note.', 'danger');
        }
      });

      panel.querySelector('#par-pregen-ch')?.addEventListener('click', async () => {
        const chapterId = mediaChapterSelect?.value;
        if (!chapterId) return;
        const btn = panel.querySelector('#par-pregen-ch');
        const statusEl = panel.querySelector('#par-pregen-status');
        btn.disabled = true;
        if (statusEl) statusEl.textContent = 'Generating AI Notes & 25+ Vocab from NCERT PDF...';
        try {
          const res = await global.ARApi.parentAction('pregenerate_chapter_ai', { chapterId });
          await global.ARStorage.hydrateFromServer();
          if (statusEl) statusEl.textContent = `AI Notes & ${res.vocabCount || '25+'} Vocabulary ready ✓`;
          global.ARApp.showToast('Chapter AI Notes & Vocabulary pre-generated!', 'success');
        } catch (err) {
          if (statusEl) statusEl.textContent = `Failed: ${err.message || 'Could not pre-generate.'}`;
          global.ARApp.showToast(err.message || 'Pre-generation failed.', 'danger');
        } finally {
          btn.disabled = !navigator.onLine;
        }
      });

      let activeChkFilter = 'all';
      const applyChecklistFilters = () => {
        const q = (panel.querySelector('#par-chk-search')?.value || '').trim().toLowerCase();
        panel.querySelectorAll('[data-chk-row]').forEach((row) => {
          const hasPdf = row.getAttribute('data-has-pdf') === 'true';
          const hasVid = row.getAttribute('data-has-vid') === 'true';
          const textMatch = !q || (row.getAttribute('data-chk-text') || '').includes(q);
          let filterMatch = true;
          if (activeChkFilter === 'missing-pdf') filterMatch = !hasPdf;
          else if (activeChkFilter === 'missing-video') filterMatch = !hasVid;
          else if (activeChkFilter === 'ready') filterMatch = hasPdf && hasVid;
          row.hidden = !(textMatch && filterMatch);
        });
      };
      panel.querySelector('#par-chk-search')?.addEventListener('input', applyChecklistFilters);
      panel.querySelectorAll('[data-chk-filter]').forEach((chip) => {
        chip.addEventListener('click', () => {
          activeChkFilter = chip.getAttribute('data-chk-filter') || 'all';
          panel.querySelectorAll('[data-chk-filter]').forEach((b) => b.classList.toggle('active', b === chip));
          applyChecklistFilters();
        });
      });
      panel.querySelectorAll('[data-jump-media]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const chId = btn.getAttribute('data-jump-media');
          if (chId) {
            global._parentMediaChapterId = chId;
            mediaSubView = 'editor';
            global._parentMediaSub = 'editor';
            renderMediaTab(panel);
          }
        });
      });

      panel.querySelector('#par-yt-autofill-one')?.addEventListener('click', async () => {
        const chapterId = mediaChapterSelect?.value;
        if (!chapterId) return;
        const btn = panel.querySelector('#par-yt-autofill-one');
        btn.disabled = true;
        btn.textContent = 'Finding top 3 videos...';
        try {
          const res = await global.ARApi.parentAction('autofill_chapter_videos', { chapterId, save: true });
          await global.ARStorage.hydrateFromServer();
          global.ARApp.showToast(`Added ${(res.videos || []).length} best 1-Shot video(s)!`, 'success');
          rerenderParentPreservingScroll(container);
        } catch (err) {
          global.ARApp.showToast(err.message || 'Could not auto-find YouTube videos.', 'danger');
          btn.disabled = !navigator.onLine;
          btn.textContent = 'Auto-Find Best 3 JMI/AMU 1-Shot Videos';
        }
      });

      panel.querySelector('#par-yt-autofill-all')?.addEventListener('click', async () => {
        const targetChapters = allChapterEntries.filter((c) => !Array.isArray(c.youtubeVideos) || c.youtubeVideos.length < 4);
        if (targetChapters.length === 0) return global.ARApp.showToast('All 110 chapters already have 3 videos!', 'success');
        const startBtn = panel.querySelector('#par-yt-autofill-all');
        const wrap = panel.querySelector('#par-yt-bulk-wrap');
        const txt = panel.querySelector('#par-yt-bulk-text');
        const bar = panel.querySelector('#par-yt-bulk-bar');
        const stopBtn = panel.querySelector('#par-yt-bulk-stop');
        let stopRequested = false;

        if (startBtn) startBtn.disabled = true;
        wrap?.classList.remove('hidden');
        stopBtn?.addEventListener('click', () => {
          stopRequested = true;
          if (txt) txt.textContent = 'Stopping after current batch...';
        }, { once: true });

        let processed = 0;
        let updatedChapters = 0;
        try {
          for (let i = 0; i < targetChapters.length; i += 3) {
            if (stopRequested) break;
            const batch = targetChapters.slice(i, i + 3);
            if (txt) txt.textContent = `Finding videos: ${processed}/${targetChapters.length} (${batch[0].title})...`;
            const res = await global.ARApi.parentAction('autofill_batch_videos', { chapterIds: batch.map((c) => c.id) });
            processed += batch.length;
            updatedChapters += Number(res.updatedCount || 0);
            if (bar) bar.style.width = `${Math.round((processed / targetChapters.length) * 100)}%`;
          }
          await global.ARStorage.hydrateFromServer();
          global.ARApp.showToast(`Auto-filled videos for ${updatedChapters} chapter(s)!`, updatedChapters > 0 ? 'success' : 'warning');
          rerenderParentPreservingScroll(container);
        } catch (err) {
          global.ARApp.showToast(err.message || 'Auto-fill paused.', 'danger');
          if (startBtn) startBtn.disabled = !navigator.onLine;
        }
      });

      panel.querySelector('#par-yt-playlist-import-btn')?.addEventListener('click', async () => {
        const chapterId = mediaChapterSelect?.value;
        const playlistUrl = panel.querySelector('#par-yt-playlist-url')?.value.trim() || '';
        if (!chapterId) return;
        if (!playlistUrl) {
          return global.ARApp.showToast('Pehle YouTube Playlist link paste karein.', 'warning');
        }
        const btn = panel.querySelector('#par-yt-playlist-import-btn');
        if (btn) { btn.disabled = true; btn.textContent = 'Extracting...'; }
        try {
          const res = await global.ARApi.parentAction('import_youtube_playlist', { chapterId, playlistUrl });
          await global.ARStorage.hydrateFromServer();
          global.ARApp.showToast(`Playlist se ${res.count || res.youtubeVideos?.length || 0} videos exact order me save ho gaye ✓`, 'success');
          rerenderParentPreservingScroll(container);
        } catch (err) {
          if (btn) { btn.disabled = !navigator.onLine; btn.textContent = 'Extract & Save'; }
          global.ARApp.showToast(err.message || 'Playlist extract nahi ho payi.', 'danger');
        }
      });

      panel.querySelector('#par-yt-add-slot')?.addEventListener('click', () => {
        for (let slot = 0; slot < 30; slot++) {
          const rowEl = panel.querySelector(`[data-yt-slot-row="${slot}"]`);
          if (rowEl && rowEl.classList.contains('hidden')) {
            rowEl.classList.remove('hidden');
            panel.querySelector(`#par-yt-title-${slot}`)?.focus();
            return;
          }
        }
        global.ARApp.showToast('Maximum 30 video slots allowed per chapter.', 'info');
      });

      panel.querySelectorAll('[data-yt-move]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const idx = Number(btn.getAttribute('data-yt-move'));
          const dir = Number(btn.getAttribute('data-yt-dir'));
          const target = idx + dir;
          if (target < 0 || target >= 30) return;
          const targetRow = panel.querySelector(`[data-yt-slot-row="${target}"]`);
          if (targetRow && targetRow.classList.contains('hidden')) targetRow.classList.remove('hidden');
          const tA = panel.querySelector(`#par-yt-title-${idx}`);
          const uA = panel.querySelector(`#par-yt-url-${idx}`);
          const tB = panel.querySelector(`#par-yt-title-${target}`);
          const uB = panel.querySelector(`#par-yt-url-${target}`);
          if (!tA || !uA || !tB || !uB) return;
          [tA.value, tB.value] = [tB.value, tA.value];
          [uA.value, uB.value] = [uB.value, uA.value];
        });
      });

      panel.querySelectorAll('[data-yt-clear-slot]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const idx = Number(btn.getAttribute('data-yt-clear-slot'));
          const t = panel.querySelector(`#par-yt-title-${idx}`);
          const u = panel.querySelector(`#par-yt-url-${idx}`);
          if (t) t.value = '';
          if (u) u.value = '';
        });
      });

      panel.querySelector('#par-videos-form')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const chapterId = mediaChapterSelect?.value;
        if (!chapterId) return;
        const videos = Array.from({ length: 30 }, (_, slot) => ({
          title: panel.querySelector(`#par-yt-title-${slot}`)?.value.trim() || '',
          url: panel.querySelector(`#par-yt-url-${slot}`)?.value.trim() || ''
        })).filter((v) => v.url);
        try {
          await global.ARApi.parentAction('set_chapter_videos', { chapterId, videos });
          await global.ARStorage.hydrateFromServer();
          global.ARApp.showToast(`Saved ${videos.length} video(s)!`, 'success');
          rerenderParentPreservingScroll(container);
        } catch (err) {
          global.ARApp.showToast(err.message || 'Could not save chapter videos.', 'danger');
        }
      });

      panel.querySelector('#par-yt-clear')?.addEventListener('click', async () => {
        const chapterId = mediaChapterSelect?.value;
        if (!chapterId) return;
        try {
          await global.ARApi.parentAction('set_chapter_videos', { chapterId, videos: [] });
          await global.ARStorage.hydrateFromServer();
          global.ARApp.showToast('Videos cleared.', 'success');
          rerenderParentPreservingScroll(container);
        } catch (err) {
          global.ARApp.showToast(err.message || 'Could not clear videos.', 'danger');
        }
      });

      async function uploadSingleChapterPdf(chapterId, file, onProgress = () => {}) {
        parentUploadInProgress = true;
        try {
          const buffer = await file.arrayBuffer();
          const bytes = new Uint8Array(buffer);
          const chunkSize = 650 * 1024;
          const totalChunks = Math.max(1, Math.ceil(bytes.length / chunkSize));
          const safeFileName = /\.pdf$/i.test(file.name) ? file.name : `${file.name}.pdf`;
          const mimeType = file.type || 'application/pdf';
          const uploadId = `pdf_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;

          let activeStorageDb = null;
          let lastRes = null;
          for (let idx = 0; idx < totalChunks; idx++) {
            const dataBase64 = encodeBytesToBase64(bytes.subarray(idx * chunkSize, Math.min(bytes.length, (idx + 1) * chunkSize)));
            onProgress(idx + 1, totalChunks);
            const res = await global.ARApi.parentAction('upload_chapter_pdf_chunk', {
              chapterId, uploadId, fileName: safeFileName, mimeType, fileSize: file.size, chunkIndex: idx, totalChunks, dataBase64,
              ...(activeStorageDb ? { storageDb: activeStorageDb } : {})
            });
            if (res && res.storageDb) activeStorageDb = res.storageDb;
            lastRes = res;
          }
          if (!lastRes || !lastRes.completed || !lastRes.ncertPdf) {
            const info = lastRes
              ? `completed=${Boolean(lastRes.completed)}, chunks=${lastRes.uploadedCount ?? '?'}/${lastRes.totalChunks ?? totalChunks}, db=${lastRes.storageDb || activeStorageDb || '?'}`
              : 'empty response';
            throw new Error(`Server did not confirm PDF upload completion (${info}). Please try again.`);
          }
          const localCh = allChapterEntries.find((c) => c.id === chapterId);
          if (localCh) localCh.ncertPdf = lastRes.ncertPdf;
          try {
            const storedSubs = await global.ARStorage.getSubjects();
            let patched = false;
            for (const sub of storedSubs) {
              const target = (sub.chapters || []).find((c) => c.id === chapterId);
              if (target) {
                target.ncertPdf = lastRes.ncertPdf;
                patched = true;
              }
            }
            if (patched && global.ARStorage.saveSubjects) {
              await global.ARStorage.saveSubjects(storedSubs);
            }
          } catch (_patchErr) {}
          await global.ARStorage.deleteChapterPdf(chapterId);
        } finally {
          parentUploadInProgress = false;
        }
      }

      panel.querySelector('#par-pdf-upload')?.addEventListener('click', async () => {
        const chapterId = mediaChapterSelect?.value;
        const file = panel.querySelector('#par-pdf-file')?.files?.[0];
        if (!chapterId || !file) return global.ARApp.showToast('Choose a PDF file first.', 'warning');
        if (!navigator.onLine) return global.ARApp.showToast('You are offline. Connect to internet before uploading PDF.', 'warning');
        if (!/\.pdf$/i.test(file.name) && file.type !== 'application/pdf') return global.ARApp.showToast('Select a valid .pdf file.', 'warning');
        if (file.size > 25 * 1024 * 1024) return global.ARApp.showToast('PDF size must be 25 MB or less.', 'warning');

        const uploadBtn = panel.querySelector('#par-pdf-upload');
        const progWrap = panel.querySelector('#par-pdf-progress-wrap');
        const progText = panel.querySelector('#par-pdf-progress-text');
        const progBar = panel.querySelector('#par-pdf-progress-bar');
        uploadBtn.disabled = true;
        progWrap?.classList.remove('hidden');
        if (progText) progText.textContent = 'Preparing PDF upload...';
        if (progBar) progBar.style.width = '0%';
        try {
          await uploadSingleChapterPdf(chapterId, file, (done, total) => {
            if (progText) progText.textContent = `Uploading part ${done} of ${total}...`;
            if (progBar) progBar.style.width = `${Math.round((done / total) * 100)}%`;
          });
          const syncedOk = await (global.ARStorage.syncChaptersFromServer
            ? global.ARStorage.syncChaptersFromServer()
            : global.ARStorage.hydrateFromServer());
          if (!syncedOk) {
            global.ARApp.showToast('NCERT Chapter PDF uploaded! (Saved locally — refresh if needed)', 'success');
          } else {
            global.ARApp.showToast('NCERT Chapter PDF uploaded!', 'success');
          }
          rerenderParentPreservingScroll(container);
        } catch (err) {
          const errMsg = err?.message || 'PDF upload failed.';
          if (progText) progText.textContent = `Upload failed: ${errMsg}`;
          if (progBar) progBar.style.width = '0%';
          global.ARApp.showToast(errMsg, 'danger');
          uploadBtn.disabled = false;
        }
      });

      const bulkSubSelect = panel.querySelector('#par-bulk-pdf-sub');
      const bulkFilesInput = panel.querySelector('#par-pdf-bulk-files');
      const bulkPreviewBox = panel.querySelector('#par-pdf-bulk-preview');
      let bulkSelectedFiles = [];

      function extractOrderHint(fileName) {
        const base = String(fileName || '').replace(/\.pdf$/i, '');
        const ncertCode = base.match(/(?:^|[^\d])(?:1|2|3|4|5|6|7|8)(\d{2})(?:[^\d]|$)/);
        if (ncertCode) return Number(ncertCode[1]);
        const chMatch = base.match(/(?:ch(?:apter)?[\s_-]*|^)(\d{1,2})/i);
        if (chMatch) return Number(chMatch[1]);
        const anyNum = base.match(/(\d{1,2})/);
        return anyNum ? Number(anyNum[1]) : null;
      }

      function autoMatchChapterForFile(file, subChapters, idx) {
        if (!subChapters.length) return '';
        const baseLower = file.name.replace(/\.pdf$/i, '').toLowerCase();
        let bestWordScore = 0;
        let bestWordCh = null;
        for (const ch of subChapters) {
          const words = ch.title.replace(/^Chapter\s+\d+\s*:\s*/i, '').toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length >= 4);
          const hits = words.filter((w) => baseLower.includes(w)).length;
          if (hits > bestWordScore) { bestWordScore = hits; bestWordCh = ch; }
        }
        if (bestWordCh && bestWordScore >= 1) return bestWordCh.id;
        const hintNum = extractOrderHint(file.name);
        if (hintNum && hintNum >= 1 && hintNum <= subChapters.length) return subChapters[hintNum - 1].id;
        return subChapters[Math.min(idx, subChapters.length - 1)].id;
      }

      function renderBulkPreview() {
        if (!bulkPreviewBox) return;
        if (bulkSelectedFiles.length === 0) {
          bulkPreviewBox.classList.add('hidden');
          bulkPreviewBox.innerHTML = '';
          return;
        }
        const sub = subjects.find((s) => s.id === bulkSubSelect?.value) || subjects[0];
        const subChapters = sub?.chapters || [];
        bulkPreviewBox.classList.remove('hidden');
        bulkPreviewBox.innerHTML = `
          <div class="stack" style="gap:6px;max-height:240px;overflow-y:auto;">
            ${bulkSelectedFiles.map((f, idx) => {
              const matchedId = autoMatchChapterForFile(f, subChapters, idx);
              return `
                <div class="par-item-card" style="padding:8px 10px;">
                  <strong>${esc(f.name)}</strong>
                  <select class="select" data-bulk-map-idx="${idx}">
                    ${buildCategorizedChapterOptions(matchedId, 'all')}
                  </select>
                </div>
              `;
            }).join('')}
          </div>
          <button type="button" class="btn btn-primary btn-sm" id="par-pdf-bulk-start" ${!navigator.onLine ? 'disabled' : ''}>
            Upload All ${bulkSelectedFiles.length} PDF(s)
          </button>
        `;
        bulkPreviewBox.querySelector('#par-pdf-bulk-start')?.addEventListener('click', async () => {
          const startBtn = bulkPreviewBox.querySelector('#par-pdf-bulk-start');
          const pWrap = panel.querySelector('#par-pdf-bulk-prog-wrap');
          const pText = panel.querySelector('#par-pdf-bulk-prog-text');
          const pBar = panel.querySelector('#par-pdf-bulk-prog-bar');
          startBtn.disabled = true;
          pWrap?.classList.remove('hidden');
          const pairs = bulkSelectedFiles.map((file, idx) => ({
            file,
            chapterId: bulkPreviewBox.querySelector(`[data-bulk-map-idx="${idx}"]`)?.value || ''
          })).filter((p) => p.chapterId && (/\.pdf$/i.test(p.file.name) || p.file.type === 'application/pdf') && p.file.size <= 25 * 1024 * 1024);

          if (pairs.length === 0) {
            if (pText) pText.textContent = 'No valid PDFs (max 25 MB each) selected for upload.';
            startBtn.disabled = !navigator.onLine;
            return global.ARApp.showToast('No valid PDFs (<= 25 MB) to upload.', 'warning');
          }

          let uploaded = 0;
          try {
            for (const pair of pairs) {
              await uploadSingleChapterPdf(pair.chapterId, pair.file, (done, total) => {
                if (pText) pText.textContent = `Uploading ${uploaded + 1}/${pairs.length}: ${pair.file.name} (${done}/${total})...`;
              });
              uploaded++;
              if (pBar) pBar.style.width = `${Math.round((uploaded / pairs.length) * 100)}%`;
            }
            const syncedOk = await (global.ARStorage.syncChaptersFromServer
              ? global.ARStorage.syncChaptersFromServer()
              : global.ARStorage.hydrateFromServer());
            if (!syncedOk) {
              global.ARApp.showToast(`Uploaded ${uploaded} PDF(s)! (Saved locally)`, 'success');
            } else {
              global.ARApp.showToast(`Uploaded ${uploaded} chapter PDF(s)!`, 'success');
            }
            rerenderParentPreservingScroll(container);
          } catch (err) {
            const errMsg = err?.message || `Uploaded ${uploaded} PDFs before error.`;
            if (pText) pText.textContent = `Upload failed after ${uploaded}/${pairs.length}: ${errMsg}`;
            global.ARApp.showToast(errMsg, 'danger');
            startBtn.disabled = !navigator.onLine;
          }
        });
      }

      bulkFilesInput?.addEventListener('change', () => {
        bulkSelectedFiles = [...(bulkFilesInput.files || [])]
          .filter((f) => (/\.pdf$/i.test(f.name) || f.type === 'application/pdf'))
          .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
        renderBulkPreview();
      });
      bulkSubSelect?.addEventListener('change', renderBulkPreview);

      panel.querySelector('#par-pdf-delete')?.addEventListener('click', async () => {
        const chapterId = mediaChapterSelect?.value;
        if (!chapterId) return;
        const ok = await global.ARApp.confirmDialog('Remove NCERT PDF?', 'Delete the uploaded NCERT PDF for this chapter?', 'Remove');
        if (!ok) return;
        try {
          await global.ARApi.parentAction('delete_chapter_pdf', { chapterId });
          await global.ARStorage.deleteChapterPdf(chapterId);
          await global.ARStorage.hydrateFromServer();
          global.ARApp.showToast('NCERT PDF removed.', 'success');
          rerenderParentPreservingScroll(container);
        } catch (err) {
          global.ARApp.showToast(err.message || 'Could not remove PDF.', 'danger');
        }
      });

      async function processImageToA4DataUrl(file) {
        const targetW = 700;
        const targetH = 990;
        let imgSource;
        let objectUrl = null;
        if (typeof global.createImageBitmap === 'function') {
          imgSource = await global.createImageBitmap(file);
        } else {
          objectUrl = URL.createObjectURL(file);
          imgSource = await new Promise((resolve, reject) => {
            const img = new Image();
            img.onload = () => resolve(img);
            img.onerror = () => reject(new Error('Could not decode selected image.'));
            img.src = objectUrl;
          });
        }
        try {
          const srcW = imgSource.width || imgSource.naturalWidth;
          const srcH = imgSource.height || imgSource.naturalHeight;
          if (!srcW || !srcH) throw new Error('Invalid image dimensions.');
          const canvas = document.createElement('canvas');
          canvas.width = targetW;
          canvas.height = targetH;
          const ctx2d = canvas.getContext('2d');
          ctx2d.fillStyle = '#FFFFFF';
          ctx2d.fillRect(0, 0, targetW, targetH);
          const scale = Math.max(targetW / srcW, targetH / srcH);
          ctx2d.drawImage(imgSource, (targetW - srcW * scale) / 2, (targetH - srcH * scale) / 2, srcW * scale, srcH * scale);
          let dataUrl = canvas.toDataURL('image/jpeg', 0.86);
          if (dataUrl.length > 650 * 1024) dataUrl = canvas.toDataURL('image/jpeg', 0.72);
          return dataUrl;
        } finally {
          if (imgSource && typeof imgSource.close === 'function') imgSource.close();
          if (objectUrl) URL.revokeObjectURL(objectUrl);
        }
      }

      const coverSubSelect = panel.querySelector('#par-cover-sub');
      const coverPreviewEl = panel.querySelector('#par-cover-preview');
      const coverResetBtn = panel.querySelector('#par-cover-reset');
      function syncCoverPreview(subId) {
        global._parentCoverSubjectId = subId;
        const sub = subjects.find((s) => s.id === subId);
        if (!coverPreviewEl || !sub) return;
        if (sub.coverImage) {
          coverPreviewEl.innerHTML = `<img src="${esc(sub.coverImage)}" alt="${esc(sub.name)} A4 cover" class="par-cover-preview-img">`;
          if (coverResetBtn) coverResetBtn.disabled = !navigator.onLine;
        } else {
          coverPreviewEl.innerHTML = `<div class="par-cover-preview-empty">${esc(sub.shortName || sub.name)}<br><span>Default Book Cover</span></div>`;
          if (coverResetBtn) coverResetBtn.disabled = true;
        }
      }
      if (coverSubSelect) {
        syncCoverPreview(coverSubSelect.value);
        coverSubSelect.addEventListener('change', () => syncCoverPreview(coverSubSelect.value));
      }
      panel.querySelector('#par-cover-file')?.addEventListener('change', async (e) => {
        const file = e.target.files?.[0];
        if (!file || !coverPreviewEl) return;
        try {
          const previewDataUrl = await processImageToA4DataUrl(file);
          coverPreviewEl.innerHTML = `<img src="${previewDataUrl}" alt="A4 cover preview" class="par-cover-preview-img">`;
        } catch (_err) {}
      });
      panel.querySelector('#par-cover-upload')?.addEventListener('click', async () => {
        const subjectId = coverSubSelect?.value;
        const file = panel.querySelector('#par-cover-file')?.files?.[0];
        if (!subjectId || !file) return global.ARApp.showToast('Please select an image first.', 'warning');
        if (!file.type.startsWith('image/')) return global.ARApp.showToast('Select a valid image.', 'warning');
        const btn = panel.querySelector('#par-cover-upload');
        btn.disabled = true;
        btn.textContent = 'Processing...';
        try {
          const coverImage = await processImageToA4DataUrl(file);
          await global.ARApi.parentAction('set_subject_cover', { subjectId, coverImage });
          await global.ARStorage.hydrateFromServer();
          global.ARApp.showToast('A4 Syllabus cover updated!', 'success');
          rerenderParentPreservingScroll(container);
        } catch (err) {
          global.ARApp.showToast(err.message || 'Could not upload cover.', 'danger');
          btn.disabled = false;
          btn.textContent = 'Save A4 Cover';
        }
      });
      panel.querySelector('#par-cover-reset')?.addEventListener('click', async () => {
        const subjectId = coverSubSelect?.value;
        if (!subjectId) return;
        try {
          await global.ARApi.parentAction('reset_subject_cover', { subjectId });
          await global.ARStorage.hydrateFromServer();
          global.ARApp.showToast('Reverted to default book cover.', 'success');
          rerenderParentPreservingScroll(container);
        } catch (err) {
          global.ARApp.showToast(err.message || 'Could not reset cover.', 'danger');
        }
      });
      panel.querySelector('#par-imp-save')?.addEventListener('click', async () => {
        const chapterId = panel.querySelector('#par-imp-ch').value;
        const examImportance = panel.querySelector('#par-imp-val').value;
        try {
          await global.ARApi.parentAction('update_chapter_meta', { chapterId, examImportance });
          await global.ARStorage.hydrateFromServer();
          global.ARApp.showToast('Chapter importance updated!', 'success');
          rerenderParentPreservingScroll(container);
        } catch (err) {
          global.ARApp.showToast(err.message || 'Could not update importance.', 'danger');
        }
      });

      const mtxSub = panel.querySelector('#par-mtx-sub');
      const mtxStatus = panel.querySelector('#par-mtx-status');
      const mtxBody = panel.querySelector('#par-mtx-body');
      function drawChapterMatrix() {
        if (!mtxBody || !mtxSub) return;
        const subId = mtxSub.value;
        const stFilter = mtxStatus?.value || 'all';
        global._parentMtxSub = subId;
        global._parentMtxStatus = stFilter;
        const subObj = subjectMap.get(subId);
        const parentLockedSet = new Set(Array.isArray(effectiveSettings?.parentLockedChapters) ? effectiveSettings.parentLockedChapters : []);
        const parentUnlockedSet = new Set(Array.isArray(effectiveSettings?.parentUnlockedChapters) ? effectiveSettings.parentUnlockedChapters : []);
        const todayAssignedSet = new Set(Array.isArray(serverMeta?.studyPlan?.targetChapterIds) ? serverMeta.studyPlan.targetChapterIds : []);
        const tomorrowAssignedSet = new Set(Array.isArray(serverMeta?.tomorrowPlan?.targetChapterIds) ? serverMeta.tomorrowPlan.targetChapterIds : []);
        const list = (subObj?.chapters || []).filter((ch) => {
          const stat = summary.chapterStats[ch.id] || {};
          const done = stat.sectionsCompletedCount || 0;
          const isGeminiLocked = Boolean(geminiLocks?.[`daily_chapter:${ch.id}`]?.locked || geminiLocks?.[`chapter_test:${ch.id}`]?.locked);
          const isLocked = parentLockedSet.has(ch.id) || isGeminiLocked;
          if (stFilter === 'untouched') return done === 0;
          if (stFilter === 'progress') return done > 0 && done < 5;
          if (stFilter === 'done') return done === 5;
          if (stFilter === 'locked') return isLocked;
          return true;
        });
        if (list.length === 0) {
          mtxBody.innerHTML = '<p class="small-note" style="margin:0;">Is filter mein koi chapter nahi hai.</p>';
          return;
        }
        const notesReqMin = Math.max(0, Number(effectiveSettings?.notesMinMinutes ?? 35));
        const vocabSecPerWord = Math.max(0, Number(effectiveSettings?.vocabSecPerWord ?? 60));
        const ncertReqMin = Math.max(0, Number(effectiveSettings?.ncertMinMinutes ?? 30));
        const fmtSpent = (sec) => {
          const s = Math.max(0, Math.round(Number(sec) || 0));
          return s >= 60 ? `${Math.round(s / 60)}m` : `${s}s`;
        };
        mtxBody.innerHTML = `
          <div class="par-item-grid">
            ${list.map((ch) => {
              const st = summary.chapterStats[ch.id] || {};
              const chState = chapterStates[ch.id] || {};
              const hasVid = Boolean(chState.videoDone || chState.videoDoneByParent || (chState.watchedVideos && Object.values(chState.watchedVideos).some(Boolean)));
              const isGeminiLocked = Boolean(geminiLocks?.[`daily_chapter:${ch.id}`]?.locked || geminiLocks?.[`chapter_test:${ch.id}`]?.locked);
              const isParentLocked = parentLockedSet.has(ch.id);
              const isParentUnlocked = parentUnlockedSet.has(ch.id);
              const isLocked = isParentLocked || isGeminiLocked;
              const isTodayAssigned = todayAssignedSet.has(ch.id);
              const isTmrwAssigned = tomorrowAssignedSet.has(ch.id);
              const wordsCount = vocabCountByChapter.get(ch.id) || 0;
              const vocabReqMin = Math.round((wordsCount * vocabSecPerWord) / 60);
              const ncertDone = Boolean(chState.ncertDone || chState.ncertDoneByParent);
              const chipBtn = (label, field, ok) => `
                <button type="button" class="par-metric-chip ${ok ? 'is-right' : ''}" data-mtx-toggle="${esc(ch.id)}" data-mtx-field="${field}" data-mtx-next="${ok ? '0' : '1'}" style="cursor:pointer;border:1px solid var(--border);font:inherit;" title="Tap to ${ok ? 'Unmark' : 'Mark Complete'}" ${!navigator.onLine ? 'disabled' : ''}>
                  ${label} ${ok ? '✓' : '—'}
                </button>
              `;
              const hasChapterPdf = Boolean(ch.ncertPdf && ch.ncertPdf.uploadId);
              return `
                <div class="par-item-card" style="${isParentLocked ? 'border-color:#f59e0b;background:#fffbeb;' : ''}">
                  <div class="par-item-head">
                    <strong>${esc(ch.title)}</strong>
                    <div class="row-wrap" style="gap:4px;">
                      <span class="badge ${hasChapterPdf ? 'badge-success' : 'badge-neutral'}">${hasChapterPdf ? 'PDF ✓' : 'No PDF'}</span>
                      ${isParentLocked
                        ? '<span class="badge badge-danger">🔒 Parent Locked</span>'
                        : (isGeminiLocked
                          ? '<span class="badge badge-warning">🔒 Test Locked</span>'
                          : (isParentUnlocked
                            ? '<span class="badge badge-success">🔓 Unlocked</span>'
                            : `<span class="badge ${st.isCompleted ? 'badge-success' : 'badge-navy'}">${st.sectionsCompletedCount || 0}/5</span>`))}
                    </div>
                  </div>
                  <div class="row-wrap" style="gap:5px;margin-bottom:6px;">
                    <button type="button" class="btn ${isLocked ? 'btn-primary' : 'btn-warning'} btn-sm" data-mtx-lock="${esc(ch.id)}" data-mtx-lock-next="${isLocked ? 'unlock' : 'lock'}" ${!navigator.onLine ? 'disabled' : ''}>
                      ${isLocked ? '🔓 Unlock' : '🔒 Lock'}
                    </button>
                    <button type="button" class="btn ${isTodayAssigned ? 'btn-success' : 'btn-secondary'} btn-sm" data-mtx-assign-today="${esc(ch.id)}" data-mtx-assign-mode="${isTodayAssigned ? 'remove' : 'add'}" ${!navigator.onLine ? 'disabled' : ''}>
                      ${isTodayAssigned ? '✓ Today' : '+ Today'}
                    </button>
                    <button type="button" class="btn ${isTmrwAssigned ? 'btn-success' : 'btn-secondary'} btn-sm" data-mtx-assign-tmrw="${esc(ch.id)}" data-mtx-assign-mode="${isTmrwAssigned ? 'remove' : 'append'}" ${!navigator.onLine ? 'disabled' : ''}>
                      ${isTmrwAssigned ? '✓ Kal' : '+ Kal'}
                    </button>
                  </div>
                  <div class="par-item-metrics">
                    ${chipBtn('Vid', 'videoDone', hasVid)}
                    ${chipBtn('Notes', 'aiNotesDone', st.aiNotesDone)}
                    ${chipBtn('Vocab', 'vocabDone', st.vocabDone)}
                    ${chipBtn('Book', 'ncertDone', ncertDone)}
                    ${chipBtn('Test', 'chapterTestDone', st.chapterTestDone)}
                    ${chipBtn('Rev', 'revisionDone', st.revisionDone)}
                    ${chipBtn('100Q', 'dailyMcqDone', st.dailyMcqDone)}
                    ${chipBtn('Concept', 'conceptGuideDone', Boolean(chState.conceptGuideDone))}
                  </div>
                  <div class="small-note" style="margin-top:6px;font-size:0.75rem;">
                    ⏱ Notes: <strong>${fmtSpent(chState.notesTimeSec)}</strong>/${notesReqMin}m •
                    Vocab: <strong>${fmtSpent(chState.vocabTimeSec)}</strong>/${vocabReqMin}m (${wordsCount}w) •
                    Book: <strong>${fmtSpent(chState.ncertTimeSec)}</strong>/${ncertReqMin}m
                    ${(ch.mathConceptGuideCount > 0 || chState.conceptTimeSec > 0 || chState.conceptGuideDone) ? `• Concept: <strong>${fmtSpent(chState.conceptTimeSec)}</strong>${chState.conceptGuideDone ? ' ✓' : ''}` : ''}
                    • Tap any chip to Mark/Unmark
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        `;

        mtxBody.querySelectorAll('[data-mtx-toggle]').forEach((btn) => {
          btn.addEventListener('click', async () => {
            const chapterId = btn.getAttribute('data-mtx-toggle');
            const field = btn.getAttribute('data-mtx-field');
            const value = btn.getAttribute('data-mtx-next') === '1';
            btn.disabled = true;
            try {
              const res = await global.ARApi.parentAction('parent_set_chapter_section', { chapterId, field, value });
              if (res?.chapterState) chapterStates[chapterId] = res.chapterState;
              await (global.ARStorage.hydrateLiveDelta ? global.ARStorage.hydrateLiveDelta() : global.ARStorage.hydrateFromServer());
              global.ARApp.showToast(`${field.replace('Done', '')} ${value ? 'marked complete ✓' : 'unmarked'}.`, 'success');
              rerenderParentPreservingScroll(container, { skipOverview: true });
            } catch (err) {
              btn.disabled = false;
              global.ARApp.showToast(err.message || 'Could not update section.', 'danger');
            }
          });
        });

        mtxBody.querySelectorAll('[data-mtx-lock]').forEach((btn) => {
          btn.addEventListener('click', async () => {
            const chapterId = btn.getAttribute('data-mtx-lock');
            const lockState = btn.getAttribute('data-mtx-lock-next') || 'lock';
            const prevText = btn.textContent;
            const prevClass = btn.className;
            btn.disabled = true;
            btn.textContent = lockState === 'unlock' ? '🔓 Unlocking...' : '🔒 Locking...';
            try {
              const res = await global.ARApi.parentAction('toggle_chapter_lock', { chapterId, lockState });
              await global.ARStorage?.applyParentActionLocally?.(res);
              if (res?.settings) {
                effectiveSettings = res.settings;
                if (cachedServerMeta) cachedServerMeta.studentSettings = res.settings;
              }
              const nextIsLocked = lockState === 'lock';
              btn.setAttribute('data-mtx-lock-next', nextIsLocked ? 'unlock' : 'lock');
              btn.className = `btn ${nextIsLocked ? 'btn-primary' : 'btn-warning'} btn-sm`;
              btn.textContent = nextIsLocked ? '🔓 Unlock' : '🔒 Lock';
              btn.disabled = !navigator.onLine;
              global.ARApp.showToast(`Chapter ${lockState === 'unlock' ? 'Unlocked 🔓' : 'Locked 🔒'} ✓`, 'success');
            } catch (err) {
              btn.className = prevClass;
              btn.textContent = prevText;
              btn.disabled = !navigator.onLine;
              global.ARApp.showToast(err.message || 'Could not update lock.', 'danger');
            }
          });
        });

        mtxBody.querySelectorAll('[data-mtx-assign-today]').forEach((btn) => {
          btn.addEventListener('click', async () => {
            const chapterId = btn.getAttribute('data-mtx-assign-today');
            const mode = btn.getAttribute('data-mtx-assign-mode') || 'add';
            btn.disabled = true;
            try {
              const res = await global.ARApi.parentAction('parent_manage_today_chapter', { mode, chapterId });
              await global.ARStorage?.applyParentActionLocally?.(res);
              if (res?.settings) {
                effectiveSettings = res.settings;
                if (cachedServerMeta) cachedServerMeta.studentSettings = res.settings;
              }
              if (res?.studyPlan) {
                serverMeta.studyPlan = res.studyPlan;
                if (cachedServerMeta) cachedServerMeta.studyPlan = res.studyPlan;
              }
              global.ARApp.showToast(mode === 'remove' ? 'Today plan se remove kiya ✓' : 'Today ke liye Assign kiya ✓', 'success');
              rerenderParentPreservingScroll(container, { skipOverview: true });
            } catch (err) {
              btn.disabled = !navigator.onLine;
              global.ARApp.showToast(err.message || 'Could not update Today plan.', 'danger');
            }
          });
        });

        mtxBody.querySelectorAll('[data-mtx-assign-tmrw]').forEach((btn) => {
          btn.addEventListener('click', async () => {
            const chapterId = btn.getAttribute('data-mtx-assign-tmrw');
            const mode = btn.getAttribute('data-mtx-assign-mode') || 'append';
            btn.disabled = true;
            try {
              const res = await global.ARApi.parentAction('assign_tomorrow', { mode, chapterId, targetDate: 'tomorrow' });
              if (res?.tomorrowPlan) {
                serverMeta.tomorrowPlan = res.tomorrowPlan;
                if (cachedServerMeta) cachedServerMeta.tomorrowPlan = res.tomorrowPlan;
              }
              global.ARApp.showToast(mode === 'remove' ? 'Kal ke plan se remove kiya ✓' : 'Kal ke liye Assign kiya ✓', 'success');
              rerenderParentPreservingScroll(container, { skipOverview: true });
            } catch (err) {
              btn.disabled = !navigator.onLine;
              global.ARApp.showToast(err.message || 'Could not update Kal plan.', 'danger');
            }
          });
        });
      }
      drawChapterMatrix();
      mtxSub?.addEventListener('change', drawChapterMatrix);
      mtxStatus?.addEventListener('change', drawChapterMatrix);

      let loadedChapterQuestions = [];
      const bankListEl = panel.querySelector('#pmq-bank-list');
      const bankSearchEl = panel.querySelector('#pmq-bank-search');

      function drawChapterBankList() {
        if (!bankListEl) return;
        const qFilter = (bankSearchEl?.value || '').trim().toLowerCase();
        const filtered = qFilter
          ? loadedChapterQuestions.filter((item) => `${item.question} ${item.topic}`.toLowerCase().includes(qFilter))
          : loadedChapterQuestions;
        if (loadedChapterQuestions.length === 0) {
          bankListEl.innerHTML = '<p class="small-note" style="margin:0;">Is chapter me abhi koi question load nahi hua.</p>';
          return;
        }
        if (filtered.length === 0) {
          bankListEl.innerHTML = '<p class="small-note" style="margin:0;">Filter se koi question match nahi hua.</p>';
          return;
        }
        bankListEl.innerHTML = filtered.slice(0, 60).map((item, idx) => {
          const isHidden = Boolean(item.disabledByParent);
          const isCustom = Boolean(item.isCustomByParent || item.isAIGenerated || String(item.id || '').startsWith('par_q_') || String(item.id || '').startsWith('parent_'));
          return `
            <div class="par-item-card" style="${isHidden ? 'opacity:0.62;' : ''}">
              <div class="par-item-head">
                <div class="row-wrap" style="gap:6px;">
                  <span class="badge badge-navy">#${idx + 1}</span>
                  <span class="badge badge-sky">${esc(item.difficulty || 'Moderate')}</span>
                  ${item.isAIGenerated ? '<span class="badge badge-neutral">AI</span>' : ''}
                  ${isHidden ? '<span class="badge badge-warning">Hidden</span>' : ''}
                </div>
                <div class="row-wrap" style="gap:5px;">
                  <button type="button" class="btn btn-subtle btn-sm" data-pmq-edit="${esc(item.id)}">Edit</button>
                  <button type="button" class="btn btn-secondary btn-sm" data-pmq-hide="${esc(item.id)}" data-pmq-next="${isHidden ? '0' : '1'}">${isHidden ? 'Show' : 'Hide'}</button>
                  ${isCustom ? `<button type="button" class="btn btn-danger btn-sm" data-pmq-del="${esc(item.id)}">Delete</button>` : ''}
                </div>
              </div>
              <div style="font-size:0.86rem;font-weight:700;color:var(--navy-900);">${esc(item.question)}</div>
              <div class="small-note">Ans: <strong>${LETTERS[item.correctIndex] || 'A'}.</strong> ${esc(item.options?.[item.correctIndex] || '')}</div>
            </div>
          `;
        }).join('') + (filtered.length > 60 ? `<p class="small-note">Showing first 60 of ${filtered.length} questions — use filter box above to narrow.</p>` : '');

        bankListEl.querySelectorAll('[data-pmq-edit]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const qObj = loadedChapterQuestions.find((x) => x.id === btn.getAttribute('data-pmq-edit'));
            if (!qObj) return;
            panel.querySelector('#pmq-edit-id').value = qObj.id;
            panel.querySelector('#pmq-ch').value = qObj.chapterId;
            panel.querySelector('#pmq-diff').value = qObj.difficulty || 'Moderate';
            panel.querySelector('#pmq-topic').value = qObj.topic || '';
            panel.querySelector('#pmq-q').value = qObj.question || '';
            (qObj.options || []).forEach((opt, i) => {
              const el = panel.querySelector(`#pmq-o${i}`);
              if (el) el.value = opt || '';
            });
            panel.querySelector('#pmq-ans').value = String(Number(qObj.correctIndex) || 0);
            panel.querySelector('#pmq-exp').value = qObj.explanation || '';
            const hd = panel.querySelector('#pmq-form-heading');
            if (hd) hd.textContent = 'Edit Existing Question';
            const sb = panel.querySelector('#pmq-submit-btn');
            if (sb) sb.textContent = 'Update Question';
            panel.querySelector('#pmq-cancel-edit')?.classList.remove('hidden');
            panel.querySelector('#par-add-mcq-form')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
          });
        });

        bankListEl.querySelectorAll('[data-pmq-hide]').forEach((btn) => {
          btn.addEventListener('click', async () => {
            const qid = btn.getAttribute('data-pmq-hide');
            const disabled = btn.getAttribute('data-pmq-next') === '1';
            try {
              await global.ARApi.parentAction('toggle_question_disabled', { questionId: qid, disabled });
              const found = loadedChapterQuestions.find((x) => x.id === qid);
              if (found) found.disabledByParent = disabled;
              await global.ARStorage.hydrateFromServer();
              drawChapterBankList();
              global.ARApp.showToast(disabled ? 'Question hidden from student tests.' : 'Question restored.', 'success');
            } catch (err) {
              global.ARApp.showToast(err.message || 'Action failed.', 'danger');
            }
          });
        });

        bankListEl.querySelectorAll('[data-pmq-del]').forEach((btn) => {
          btn.addEventListener('click', async () => {
            const qid = btn.getAttribute('data-pmq-del');
            try {
              await global.ARApi.parentAction('delete_custom_question', { questionId: qid });
              loadedChapterQuestions = loadedChapterQuestions.filter((x) => x.id !== qid);
              await global.ARStorage.hydrateFromServer();
              drawChapterBankList();
              global.ARApp.showToast('Custom question deleted.', 'success');
            } catch (err) {
              global.ARApp.showToast(err.message || 'Could not delete question.', 'danger');
            }
          });
        });
      }

      async function loadChapterBankForEditor() {
        const chId = panel.querySelector('#pmq-ch')?.value;
        if (!chId || !navigator.onLine) return;
        if (bankListEl) bankListEl.innerHTML = '<p class="small-note">Loading chapter questions...</p>';
        try {
          const res = await global.ARApi.fetchParentChapterQuestions(chId);
          loadedChapterQuestions = Array.isArray(res?.questions) ? res.questions : [];
          drawChapterBankList();
        } catch (err) {
          if (bankListEl) bankListEl.innerHTML = `<div class="notice-banner is-warning">${esc(err.message || 'Could not load questions.')}</div>`;
        }
      }

      panel.querySelector('#pmq-load-bank')?.addEventListener('click', loadChapterBankForEditor);
      bankSearchEl?.addEventListener('input', drawChapterBankList);
      panel.querySelector('#pmq-cancel-edit')?.addEventListener('click', () => {
        panel.querySelector('#pmq-edit-id').value = '';
        panel.querySelector('#par-add-mcq-form')?.reset();
        const hd = panel.querySelector('#pmq-form-heading');
        if (hd) hd.textContent = 'Add / Edit Chapter MCQ';
        const sb = panel.querySelector('#pmq-submit-btn');
        if (sb) sb.textContent = 'Save Custom MCQ';
        panel.querySelector('#pmq-cancel-edit')?.classList.add('hidden');
      });

      panel.querySelector('#par-add-mcq-form')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const chId = panel.querySelector('#pmq-ch')?.value;
        const chObj = chapterMap.get(chId);
        if (!chObj) return;
        const editingId = panel.querySelector('#pmq-edit-id')?.value.trim() || '';
        const newQ = {
          id: editingId || `par_q_${chId}_${Date.now().toString(36)}`,
          subjectId: chObj.subjectId,
          chapterId: chId,
          subject: chObj.subjectId,
          chapter: chId,
          topic: panel.querySelector('#pmq-topic')?.value.trim() || 'Parent Question',
          difficulty: panel.querySelector('#pmq-diff')?.value || 'Moderate',
          type: 'conceptual',
          isCustomByParent: !editingId ? true : undefined,
          question: panel.querySelector('#pmq-q')?.value.trim(),
          options: [
            panel.querySelector('#pmq-o0')?.value.trim(),
            panel.querySelector('#pmq-o1')?.value.trim(),
            panel.querySelector('#pmq-o2')?.value.trim(),
            panel.querySelector('#pmq-o3')?.value.trim()
          ],
          correctIndex: Number(panel.querySelector('#pmq-ans')?.value || 0),
          explanation: panel.querySelector('#pmq-exp')?.value.trim() || 'Review chapter concepts.'
        };
        try {
          const res = await global.ARApi.saveQuestions([newQ]);
          if (Array.isArray(res?.questions)) await global.ARStorage.mergeQuestions(res.questions);
          global.ARApp.showToast(editingId ? 'Question updated!' : `Custom MCQ saved to "${chObj.title}"!`, 'success');
          panel.querySelector('#pmq-cancel-edit')?.click();
          if (loadedChapterQuestions.length > 0) await loadChapterBankForEditor();
        } catch (err) {
          global.ARApp.showToast(err.message || 'Could not save custom MCQ.', 'danger');
        }
      });

      const pdocChSel = panel.querySelector('#pdoc-ch');
      const pdocStatusBox = panel.querySelector('#pdoc-status-box');
      let pdocCancelled = false;

      panel.querySelectorAll('[data-pdoc-kind]').forEach((btn) => {
        btn.addEventListener('click', () => {
          if (pdocChSel?.value) global._parentMediaChapterId = pdocChSel.value;
          const pdocSubSel = panel.querySelector('#pdoc-sub');
          if (pdocSubSel?.value) global._parentSubjectFilter = pdocSubSel.value;
          docImportKind = btn.getAttribute('data-pdoc-kind') || 'mcq';
          global._parentDocImportKind = docImportKind;
          renderMediaTab(panel);
        });
      });

      async function copyPromptWithFallback(promptText, fallbackBoxSelector, successToast) {
        try {
          await navigator.clipboard.writeText(promptText);
          global.ARApp.showToast(successToast, 'success');
        } catch (_err) {
          const box = fallbackBoxSelector ? panel.querySelector(fallbackBoxSelector) : null;
          if (box) {
            box.value = promptText;
            box.focus();
            box.select();
          }
          global.ARApp.showToast('Prompt box me aa gaya — Copy kar lein!', 'info');
        }
      }

      function syncDocImportStatus(chId) {
        if (!pdocStatusBox || !chId) return;
        global._parentMediaChapterId = chId;
        const ch = chapterMap.get(chId);
        const docQs = questions.filter((q) => q.chapterId === chId && q.isParentDoc && !q.disabledByParent);
        const count = docQs.length || Number(ch?.parentDocMeta?.count) || 0;
        let easy = 0;
        let moderate = 0;
        let hard = 0;
        if (docQs.length > 0) {
          docQs.forEach((q) => {
            const d = String(q.difficulty || 'Moderate').toLowerCase();
            if (d === 'easy') easy += 1;
            else if (d === 'hard' || d === 'difficult') hard += 1;
            else moderate += 1;
          });
        } else if (ch?.parentDocMeta) {
          easy = Number(ch.parentDocMeta.easy) || 0;
          moderate = Number(ch.parentDocMeta.moderate) || 0;
          hard = Number(ch.parentDocMeta.hard) || 0;
        }
        const batchId = ch?.parentDocMeta?.docBatchId || docQs[0]?.docBatchId || 'parent_doc';
        const totalSets = count > 0 ? Math.max(1, Math.ceil(count / 100)) : 0;
        const st = chapterStates[chId] || {};
        const doneArr = st.parentDocDailySetsBatch === batchId && Array.isArray(st.parentDocCompletedSets) ? st.parentDocCompletedSets : [];
        const ctDone = count > 0 && st.parentDocChapterTestDoneFor === batchId;
        const dtDone = count > 0 && (
          st.parentDocDailyTestDoneFor === batchId ||
          (totalSets > 0 && Array.from({ length: totalSets }, (_, i) => i).every((idx) => doneArr.includes(idx)))
        );
        const unlocked = count === 0 || (ctDone && dtDone);
        const hasNotes = aiNotesByChapter.has(chId);
        const vocabCnt = vocabCountByChapter.get(chId) || 0;
        const cgCnt = Number(ch?.mathConceptGuideCount || 0);

        pdocStatusBox.innerHTML = `
          <div class="par-item-head">
            <strong>${count > 0 ? `Assigned MCQs: ${count} Qs (${totalSets} Daily Set${totalSets > 1 ? 's' : ''})` : 'No Parent Doc MCQs Yet'}</strong>
            <span class="badge ${unlocked ? 'badge-success' : 'badge-warning'}">${count === 0 ? 'AI Generate Open ✓' : (unlocked ? 'AI Unlocked ✓' : 'AI Generate Locked 🔒')}</span>
          </div>
          <div class="par-item-metrics">
            ${count > 0 ? `
              <span class="par-metric-chip is-right">Easy: ${easy}</span>
              <span class="par-metric-chip">Moderate: ${moderate}</span>
              <span class="par-metric-chip is-warn">Hard: ${hard}</span>
              <span class="par-metric-chip ${ctDone ? 'is-right' : 'is-warn'}">Chapter Test: ${ctDone ? 'Done ✓' : 'Pending'}</span>
              <span class="par-metric-chip ${dtDone ? 'is-right' : 'is-warn'}">Daily Sets: ${dtDone ? totalSets : doneArr.length}/${totalSets}</span>
            ` : ''}
            <span class="par-metric-chip ${hasNotes ? 'is-right' : ''}">AI Notes: ${hasNotes ? 'Ready ✓' : 'None'}</span>
            <span class="par-metric-chip ${vocabCnt >= 25 ? 'is-right' : ''}">Vocabulary: ${vocabCnt} Words</span>
            ${cgCnt > 0 ? `<span class="par-metric-chip is-right">50-Q Concept Guide: ${cgCnt} Qs ✓</span>` : ''}
          </div>
          <div class="row-wrap" style="gap:6px;margin-top:4px;">
            ${count > 0 ? `<button type="button" class="btn btn-secondary btn-sm" id="pdoc-view-bank">View / Edit MCQs</button>` : ''}
            ${count > 0 && !unlocked ? `<button type="button" class="btn btn-subtle btn-sm" id="pdoc-unlock-ai" ${!navigator.onLine ? 'disabled' : ''}>Unlock AI Early</button>` : ''}
            ${count > 0 ? `<button type="button" class="btn btn-danger btn-sm" id="pdoc-clear-doc" ${!navigator.onLine ? 'disabled' : ''}>Clear MCQs</button>` : ''}
            ${hasNotes ? `<button type="button" class="btn btn-danger btn-sm" id="pdoc-clear-notes" ${!navigator.onLine ? 'disabled' : ''}>Clear Notes</button>` : ''}
            ${vocabCnt > 0 ? `<button type="button" class="btn btn-danger btn-sm" id="pdoc-clear-vocab" ${!navigator.onLine ? 'disabled' : ''}>Clear Vocab</button>` : ''}
            ${cgCnt > 0 ? `<button type="button" class="btn btn-danger btn-sm" id="pdoc-clear-concept" ${!navigator.onLine ? 'disabled' : ''}>Clear Concept Guide</button>` : ''}
          </div>
        `;

        pdocStatusBox.querySelector('#pdoc-view-bank')?.addEventListener('click', () => {
          global._parentMediaChapterId = chId;
          mediaSubView = 'addq';
          global._parentMediaSub = 'addq';
          renderMediaTab(panel);
          setTimeout(() => panel.querySelector('#pmq-load-bank')?.click(), 40);
        });

        pdocStatusBox.querySelector('#pdoc-unlock-ai')?.addEventListener('click', async () => {
          try {
            await global.ARApi.parentAction('unlock_parent_doc_ai', { chapterId: chId });
            await global.ARStorage.hydrateFromServer();
            global.ARApp.showToast('AI Question Generator unlocked early for this chapter!', 'success');
            rerenderParentPreservingScroll(container);
          } catch (err) {
            global.ARApp.showToast(err.message || 'Could not unlock AI.', 'danger');
          }
        });

        pdocStatusBox.querySelector('#pdoc-clear-doc')?.addEventListener('click', async (ev) => {
          const btn = ev.currentTarget;
          btn.disabled = true;
          btn.textContent = 'Clearing...';
          try {
            const res = await global.ARApi.parentAction('clear_parent_doc_questions', { chapterId: chId });
            await global.ARStorage.clearLocalParentDocQuestions?.(chId);
            global.ARStorage.hydrateFromServer().catch(() => {});
            global.ARApp.showToast(`Cleared ${res.deletedCount || 0} Parent Doc question(s). AI Generate is now open!`, 'success');
            rerenderParentPreservingScroll(container);
          } catch (err) {
            btn.disabled = false;
            btn.textContent = 'Clear MCQs';
            global.ARApp.showToast(err.message || 'Could not clear Doc questions.', 'danger');
          }
        });

        pdocStatusBox.querySelector('#pdoc-clear-notes')?.addEventListener('click', async (ev) => {
          const btn = ev.currentTarget;
          btn.disabled = true;
          btn.textContent = 'Clearing...';
          try {
            await global.ARApi.parentAction('clear_chapter_ai_notes', { chapterId: chId });
            await global.ARStorage.clearLocalChapterAiNotes?.(chId);
            global.ARStorage.hydrateFromServer().catch(() => {});
            global.ARApp.showToast('Chapter AI Notes cleared.', 'success');
            rerenderParentPreservingScroll(container);
          } catch (err) {
            btn.disabled = false;
            btn.textContent = 'Clear Notes';
            global.ARApp.showToast(err.message || 'Could not clear AI Notes.', 'danger');
          }
        });

        pdocStatusBox.querySelector('#pdoc-clear-vocab')?.addEventListener('click', async (ev) => {
          const btn = ev.currentTarget;
          btn.disabled = true;
          btn.textContent = 'Clearing...';
          try {
            const res = await global.ARApi.parentAction('clear_chapter_vocab', { chapterId: chId });
            await global.ARStorage.clearLocalChapterVocab?.(chId);
            global.ARStorage.hydrateFromServer().catch(() => {});
            global.ARApp.showToast(`Cleared ${res.deletedCount || 0} vocabulary word(s).`, 'success');
            rerenderParentPreservingScroll(container);
          } catch (err) {
            btn.disabled = false;
            btn.textContent = 'Clear Vocab';
            global.ARApp.showToast(err.message || 'Could not clear vocabulary.', 'danger');
          }
        });

        pdocStatusBox.querySelector('#pdoc-clear-concept')?.addEventListener('click', async (ev) => {
          const btn = ev.currentTarget;
          btn.disabled = true;
          btn.textContent = 'Clearing...';
          try {
            await global.ARApi.parentAction('clear_math_concept_guide', { chapterId: chId });
            await global.ARStorage.clearLocalMathConceptGuide?.(chId);
            global.ARStorage.hydrateFromServer().catch(() => {});
            global.ARApp.showToast('50-Q Concept Guide cleared.', 'success');
            rerenderParentPreservingScroll(container);
          } catch (err) {
            btn.disabled = false;
            btn.textContent = 'Clear Concept Guide';
            global.ARApp.showToast(err.message || 'Could not clear Concept Guide.', 'danger');
          }
        });
      }

      if (pdocChSel) {
        syncDocImportStatus(pdocChSel.value);
        pdocChSel.addEventListener('change', () => {
          global._parentMediaChapterId = pdocChSel.value;
          syncDocImportStatus(pdocChSel.value);
        });
        wireSubjectChapterPair(panel, 'pdoc-sub', 'pdoc-ch', (c) => {
          const cnt = Number(c.parentDocMeta?.count) || questions.filter((q) => q.chapterId === c.id && q.isParentDoc && !q.disabledByParent).length;
          const hasNotes = aiNotesByChapter.has(c.id);
          const vCnt = vocabCountByChapter.get(c.id) || 0;
          return [cnt > 0 ? `${cnt} Qs` : '', hasNotes ? 'Notes ✓' : '', vCnt > 0 ? `${vCnt} Vocab` : ''].filter(Boolean).join(' • ');
        }, (newChId) => {
          global._parentMediaChapterId = newChId;
          syncDocImportStatus(newChId);
        }, 'pdoc-sub-stats');
      }

      panel.querySelector('#pdoc-stop-btn')?.addEventListener('click', () => {
        pdocCancelled = true;
      });

      panel.querySelector('#pdoc-copy-notes-vocab-prompt')?.addEventListener('click', () => {
        const chId = pdocChSel?.value;
        const ch = chapterMap.get(chId);
        const sub = ch ? subjectMap.get(ch.subjectId) : null;
        const vCnt = Number(panel.querySelector('#pdoc-vocab-count')?.value || 40);
        const promptText = [
          `Read the attached Class 8 NCERT chapter PDF carefully and create ONE combined JSON containing BOTH (1) complete exam-ready Study Notes AND (2) ${vCnt} Chapter Vocabulary entries STRICTLY from this NCERT PDF for JMI Class 9 Entrance:`,
          `Subject: ${sub?.name || ch?.subjectName || 'Subject'}`,
          `Chapter: ${ch?.title || 'Selected Chapter'}`,
          ``,
          `PART 1 (Study Notes): Cover EVERY NCERT heading, sub-topic, box ("Did You Know"), table, activity/experiment, definition, formula/rule, and high-yield JMI entrance twist so the student understands the whole chapter without missing anything.`,
          `PART 2 ("words"): Extract EXACTLY ${vCnt} important chapter keywords, scientific/SST terms, and difficult English words directly from this NCERT chapter PDF.`,
          ``,
          `Return ONLY valid JSON with EXACT keys:`,
          `{`,
          `  "shortNotes": "4-6 sentence crisp chapter summary",`,
          `  "detailedNotes": ["Detailed paragraph 1 (NCERT section 1)", "Detailed paragraph 2", "Detailed paragraph 3", "Detailed paragraph 4"],`,
          `  "bulletPoints": ["Crisp exam point 1", "Point 2", "... (10 to 15 high-yield points)"],`,
          `  "easyHindiExplanation": ["सरल हिंदी बिंदु 1 (with English terms in brackets)", "... (6 to 10 clear Devanagari Hindi points)"],`,
          `  "importantDefinitions": [{"term": "...", "definition": "..."}],`,
          `  "importantConcepts": ["Core Concept / Date / Rule 1", "Core Concept 2", "... (8 to 12)"],`,
          `  "examples": [{"title": "...", "problem": "...", "solution": "..."}],`,
          `  "formulas": [{"name": "...", "formula": "...", "explanation": "..."}],`,
          `  "examOrientedPoints": ["High-yield JMI entrance tip / trap 1", "..."],`,
          `  "lastMinuteRevision": ["Quick 1-line recall point 1", "..."],`,
          `  "words": [`,
          `    {`,
          `      "word": "Chapter keyword or difficult English word",`,
          `      "pronunciation": "phonetic guide e.g. reh-shuh-nuhl",`,
          `      "englishMeaning": "Clear Class 8 English definition",`,
          `      "hindiMeaning": "सरल हिंदी शब्द/अर्थ",`,
          `      "hindiDefinition": "आसान हिंदी में 1 वाक्य की परिभाषा",`,
          `      "hindiMeanings": ["1. पहला हिंदी अर्थ", "2. दूसरा आसान हिंदी अर्थ", "3. परीक्षा से जुड़ा हिंदी अर्थ", "4. दैनिक बोलचाल का हिंदी अर्थ"],`,
          `      "meanings": ["1. Core NCERT meaning", "2. Simple everyday meaning", "3. Contextual meaning", "4. Bilingual easy meaning"],`,
          `      "synonyms": ["syn1", "syn2", "syn3"],`,
          `      "antonyms": ["ant1", "ant2", "ant3"],`,
          `      "ncertLine": "Faithful Class 8 NCERT sentence showing how this word is used",`,
          `      "exampleSentence": "Short educational English example sentence",`,
          `      "hindiExample": "सरल हिंदी उदाहरण वाक्य"`,
          `    }`,
          `  ]`,
          `}`,
          `Rules: Every word in "words" MUST have 4 meanings, 4 hindiMeanings, 3 synonyms, 3 antonyms, ncertLine, and examples. Return ONLY valid JSON.`
        ].join('\n');
        copyPromptWithFallback(promptText, '#pdoc-notes-paste', `Combined Notes + ${vCnt}-Word Vocab Prompt copied! Paste karne par dono alag-alag save honge.`);
      });

      panel.querySelector('#pdoc-copy-notes-prompt')?.addEventListener('click', () => {
        const chId = pdocChSel?.value;
        const ch = chapterMap.get(chId);
        const sub = ch ? subjectMap.get(ch.subjectId) : null;
        const promptText = [
          `Read the attached Class 8 NCERT chapter PDF carefully and create complete, exam-ready Study Notes JSON STRICTLY from this NCERT PDF (covering every heading, definition, box, table, activity, and key point):`,
          `Subject: ${sub?.name || ch?.subjectName || 'Subject'}`,
          `Chapter: ${ch?.title || 'Selected Chapter'}`,
          `Return ONLY valid JSON with EXACT keys:`,
          `{`,
          `  "shortNotes": "4-6 sentence crisp summary",`,
          `  "detailedNotes": ["Detailed paragraph 1", "Detailed paragraph 2", "Detailed paragraph 3"],`,
          `  "bulletPoints": ["Point 1", "Point 2", "... (8 to 12 crisp points)"],`,
          `  "easyHindiExplanation": ["सरल हिंदी बिंदु 1 (with English terms in brackets)", "... (5 to 8 clear Devanagari Hindi points)"],`,
          `  "importantDefinitions": [{"term": "...", "definition": "..."}],`,
          `  "importantConcepts": ["Concept 1", "Concept 2", "..."],`,
          `  "examples": [{"title": "...", "problem": "...", "solution": "..."}],`,
          `  "formulas": [{"name": "...", "formula": "...", "explanation": "..."}],`,
          `  "examOrientedPoints": ["High-yield JMI entrance tip 1", "..."],`,
          `  "lastMinuteRevision": ["Quick 1-line recall point 1", "..."],`,
          `  "glossaryWords": [`,
          `    {`,
          `      "word": "Key term",`,
          `      "pronunciation": "phonetic",`,
          `      "englishMeaning": "Clear English definition",`,
          `      "hindiMeaning": "सरल हिंदी शब्द",`,
          `      "hindiDefinition": "आसान हिंदी परिभाषा",`,
          `      "hindiMeanings": ["अर्थ 1", "अर्थ 2", "अर्थ 3", "अर्थ 4"],`,
          `      "meanings": ["1. Core meaning", "2. Everyday sense", "3. NCERT context", "4. Bilingual meaning"],`,
          `      "synonyms": ["syn1", "syn2", "syn3"],`,
          `      "antonyms": ["ant1", "ant2", "ant3"],`,
          `      "ncertLine": "NCERT textbook sentence using this term",`,
          `      "exampleSentence": "Short Class 8 example sentence",`,
          `      "hindiExample": "आसान हिंदी उदाहरण वाक्य"`,
          `    }`,
          `  ]`,
          `}`,
          `Include 10-12 key glossaryWords inside glossaryWords. Return ONLY valid JSON.`
        ].join('\n');
        copyPromptWithFallback(promptText, '#pdoc-notes-paste', 'Claude NCERT PDF Notes Prompt copied! Chapter ke NCERT PDF ke saath Claude me paste karein.');
      });

      panel.querySelector('#pdoc-copy-vocab-prompt')?.addEventListener('click', () => {
        const chId = pdocChSel?.value;
        const ch = chapterMap.get(chId);
        const sub = ch ? subjectMap.get(ch.subjectId) : null;
        const vCnt = Number(panel.querySelector('#pdoc-vocab-count')?.value || 40);
        const promptText = [
          `Read the attached Class 8 NCERT chapter PDF carefully and extract EXACTLY ${vCnt} important chapter vocabulary / key terminology entries STRICTLY from this NCERT PDF for JMI Class 9 Entrance:`,
          `Subject: ${sub?.name || ch?.subjectName || 'Subject'}`,
          `Chapter: ${ch?.title || 'Selected Chapter'}`,
          `Return ONLY valid JSON with EXACT keys:`,
          `{`,
          `  "words": [`,
          `    {`,
          `      "word": "Chapter keyword or difficult English word",`,
          `      "pronunciation": "phonetic guide e.g. reh-shuh-nuhl",`,
          `      "englishMeaning": "Clear Class 8 English definition",`,
          `      "hindiMeaning": "सरल हिंदी शब्द/अर्थ",`,
          `      "hindiDefinition": "आसान हिंदी में 1 वाक्य की परिभाषा",`,
          `      "hindiMeanings": ["1. पहला हिंदी अर्थ", "2. दूसरा आसान हिंदी अर्थ", "3. परीक्षा से जुड़ा हिंदी अर्थ", "4. दैनिक बोलचाल का हिंदी अर्थ"],`,
          `      "meanings": ["1. Core NCERT meaning", "2. Simple everyday meaning", "3. Contextual meaning", "4. Bilingual easy meaning"],`,
          `      "synonyms": ["syn1", "syn2", "syn3"],`,
          `      "antonyms": ["ant1", "ant2", "ant3"],`,
          `      "ncertLine": "Faithful Class 8 NCERT sentence showing how this word is used",`,
          `      "exampleSentence": "Short educational English example sentence",`,
          `      "hindiExample": "सरल हिंदी उदाहरण वाक्य"`,
          `    }`,
          `  ]`,
          `}`,
          `Rules: Every word MUST have 4 meanings, 4 hindiMeanings, 3 synonyms, 3 antonyms, ncertLine, and examples. Return ONLY valid JSON.`
        ].join('\n');
        copyPromptWithFallback(promptText, '#pdoc-vocab-paste', `Claude ${vCnt}-Word Vocab JSON Prompt copied!`);
      });

      panel.querySelector('#pdoc-notes-form')?.addEventListener('submit', async (ev) => {
        ev.preventDefault();
        const chId = pdocChSel?.value;
        if (!chId) return;
        const file = panel.querySelector('#pdoc-notes-file')?.files?.[0] || null;
        const pasted = panel.querySelector('#pdoc-notes-paste')?.value.trim() || '';
        if (!file && pasted.length < 15) {
          global.ARApp.showToast('Pehle AI Notes .json file chunein ya paste karein.', 'warning');
          return;
        }
        const btn = panel.querySelector('#pdoc-notes-save-btn');
        if (btn) { btn.disabled = true; btn.textContent = 'Saving Notes JSON...'; }
        try {
          const rawJson = file ? await file.text() : pasted;
          let parsedCombo = null;
          try {
            const cleaned = rawJson.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/i, '').trim();
            parsedCombo = JSON.parse(cleaned);
          } catch (_pErr) {}

          const hasNotes = Boolean(parsedCombo && (parsedCombo.shortNotes || parsedCombo.detailedNotes || parsedCombo.bulletPoints || parsedCombo.easyHindiExplanation));
          const hasWordsArr = Boolean(parsedCombo && Array.isArray(parsedCombo.words) && parsedCombo.words.length > 0);

          let notesRes = null;
          let vocabRes = null;
          if (!parsedCombo || hasNotes) {
            notesRes = await global.ARApi.parentAction('import_notes_json', { chapterId: chId, rawJson });
          }
          if (hasWordsArr) {
            vocabRes = await global.ARApi.parentAction('import_vocab_json', {
              chapterId: chId,
              rawJson: parsedCombo.words,
              replaceExisting: false
            });
          }
          await global.ARStorage.hydrateFromServer();
          const vocabSaved = Number(vocabRes?.savedCount || notesRes?.savedGlossaryCount || 0);
          global.ARApp.showToast(
            hasWordsArr && hasNotes
              ? `Notes + ${vocabSaved} Vocab Words dono alag-alag save ho gaye ✓`
              : (hasWordsArr ? `${vocabSaved} Vocab Words imported ✓` : `AI Notes imported!${vocabSaved ? ` (+${vocabSaved} glossary words)` : ''}`),
            'success'
          );
          rerenderParentPreservingScroll(container);
        } catch (err) {
          global.ARApp.showToast(err.message || 'Invalid AI Notes JSON.', 'danger');
          if (btn) { btn.disabled = !navigator.onLine; btn.textContent = 'Import AI Notes JSON (0% AI Load)'; }
        }
      });

      panel.querySelector('#pdoc-vocab-form')?.addEventListener('submit', async (ev) => {
        ev.preventDefault();
        const chId = pdocChSel?.value;
        if (!chId) return;
        const file = panel.querySelector('#pdoc-vocab-file')?.files?.[0] || null;
        const pasted = panel.querySelector('#pdoc-vocab-paste')?.value.trim() || '';
        const replaceExisting = Boolean(panel.querySelector('#pdoc-vocab-replace')?.checked);
        if (!file && pasted.length < 15) {
          global.ARApp.showToast('Pehle Vocabulary .json file chunein ya paste karein.', 'warning');
          return;
        }
        const btn = panel.querySelector('#pdoc-vocab-save-btn');
        if (btn) { btn.disabled = true; btn.textContent = 'Saving Vocab JSON...'; }
        try {
          const rawJson = file ? await file.text() : pasted;
          const res = await global.ARApi.parentAction('import_vocab_json', { chapterId: chId, rawJson, replaceExisting });
          await global.ARStorage.hydrateFromServer();
          global.ARApp.showToast(
            `Saved ${res.savedCount || 0} words! (Chapter Total: ${res.totalChapterVocab || res.savedCount})`,
            'success'
          );
          rerenderParentPreservingScroll(container);
        } catch (err) {
          global.ARApp.showToast(err.message || 'Invalid Vocabulary JSON.', 'danger');
          if (btn) { btn.disabled = !navigator.onLine; btn.textContent = 'Import Vocabulary JSON (0% AI Load)'; }
        }
      });

      panel.querySelector('#pdoc-copy-claude-prompt')?.addEventListener('click', async () => {
        const chId = pdocChSel?.value;
        const ch = chapterMap.get(chId);
        const sub = ch ? subjectMap.get(ch.subjectId) : null;
        const qCnt = Number(panel.querySelector('#pdoc-claude-count')?.value || 250);
        const easyCnt = Math.round(qCnt * 0.4);
        const modCnt = Math.round(qCnt * 0.4);
        const hardCnt = qCnt - easyCnt - modCnt;
        const promptText = [
          `Read the attached Class 8 NCERT chapter PDF carefully and generate EXACTLY ${qCnt} unique, exam-ready MCQs STRICTLY based on this NCERT PDF (every paragraph, table, box, activity, and exercise) for JMI Class 9 Entrance:`,
          `Subject: ${sub?.name || ch?.subjectName || 'Subject'}`,
          `Chapter: ${ch?.title || 'Selected Chapter'}`,
          `Difficulty Split: ${easyCnt} "Easy", ${modCnt} "Moderate", ${hardCnt} "Hard".`,
          `Return ONLY valid JSON matching this exact schema (no extra commentary):`,
          `{`,
          `  "questions": [`,
          `    {`,
          `      "topic": "Specific concept name",`,
          `      "difficulty": "Easy" | "Moderate" | "Hard",`,
          `      "question": "Clear Class 8 level question text",`,
          `      "options": ["Option A", "Option B", "Option C", "Option D"],`,
          `      "correctIndex": 0,`,
          `      "explanation": "Clear 1-2 line solution/explanation for student revision"`,
          `    }`,
          `  ]`,
          `}`,
          `Rules: correctIndex must be 0, 1, 2, or 3. All 4 options must be distinct. Include NCERT conceptual, formula, and JMI entrance twist questions.`
        ].join('\n');
        copyPromptWithFallback(promptText, '#pdoc-paste', `Claude ${qCnt}-Q NCERT PDF MCQ Prompt copied! Chapter ke NCERT PDF ke saath Claude me paste karein.`);
      });

      const getSubjectPromptSpec = (sub, _ch) => {
        const sid = String(sub?.id || '').toLowerCase();
        const grp = String(sub?.examSubjectGroup || sid).toLowerCase();
        if (grp.includes('math')) {
          return {
            btnLabel: '🧮 Copy Math 50-Concept + Test Prompt',
            focus: 'Mathematics: include exact formulas, step-by-step arithmetic calculations without skipping steps, 30-sec exam shortcuts, and common calculation traps.',
            summaryHint: '"a² - b² = (a-b)(a+b) — Difference of squares"',
            part1Desc: 'EXACTLY 50 solved concept-building Math problems covering ALL 8-12 concept types ("C1".."C10") of this chapter.',
            typeEx: 'Type 1: Linear Equation Word Problem',
            formulaEx: 'Exact algebraic/arithmetic formula used',
            expEx: 'Step 1: Given values...\\nStep 2: Apply formula...\\nStep 3: Full calculation...\\nStep 4: Final Answer',
            trickEx: 'Fast 30-sec mental math shortcut',
            mistakeEx: 'Sign/fraction/unit calculation trap to avoid',
            toastLabel: 'Math 50-Concept'
          };
        }
        if (grp.includes('sci')) {
          return {
            btnLabel: '🔬 Copy Science Concept + Test Prompt',
            focus: 'Science: include exact scientific laws, chemical equations/reactions, NCERT activities/experiments, diagrams/tables facts, and exceptions.',
            summaryHint: '"Law / Reaction / Unit — e.g. Force = Mass × Acceleration (SI Unit: Newton)"',
            part1Desc: 'EXACTLY 50 solved Science concept questions covering ALL laws, NCERT activities, diagrams, and exceptions ("C1".."C10") of this chapter.',
            typeEx: 'Type 1: NCERT Activity / Experiment Concept',
            formulaEx: 'Exact scientific law / chemical equation / definition',
            expEx: 'Step 1: Scientific principle...\\nStep 2: Activity/Observation...\\nStep 3: Why it happens (cause & effect)...\\nStep 4: Conclusion',
            trickEx: 'Memory mnemonic or quick elimination rule',
            mistakeEx: 'Common Science misconception / exception trap',
            toastLabel: 'Science Concept'
          };
        }
        if (sid === 'history' || sid === 'exploring-society') {
          return {
            btnLabel: '🏛️ Copy History Timeline & Facts + Test Prompt',
            focus: 'History & Exploring Society: include exact Timeline dates/years, Personalities, Books/Newspapers, Treaties/Acts, Movements, and chronological order traps.',
            summaryHint: '"1857 — Revolt started at Meerut (10 May) | Key Leader: Mangal Pandey / Rani Lakshmibai"',
            part1Desc: 'EXACTLY 50 solved Timeline, Dates, Personalities & Key-Event questions covering ALL chronological phases ("C1".."C10") of this chapter.',
            typeEx: 'Type 1: Timeline & Key Date / Personality',
            formulaEx: 'Exact Year/Date + Event + Key Personality/Book/Act',
            expEx: 'Step 1: Exact Year & Context...\\nStep 2: Key Personality / Movement...\\nStep 3: Cause & Historical Impact...\\nStep 4: Key Exam Takeaway',
            trickEx: 'Chronological memory anchor / date association trick',
            mistakeEx: 'Confusing similar years, Viceroys, or acts',
            toastLabel: 'History Timeline & Facts'
          };
        }
        if (sid === 'geography') {
          return {
            btnLabel: '🗺️ Copy Geography Map & Comparison + Test Prompt',
            focus: 'Geography: include Map locations (States, Rivers, Crops, Minerals, Industries, National Parks), Soil/Resource comparisons, and climatic distribution facts.',
            summaryHint: '"Black Soil (Regur) — Best for Cotton | Found in Deccan Plateau (Maharashtra, MP, Gujarat)"',
            part1Desc: 'EXACTLY 50 solved Map-Location, Resource & Comparison questions covering ALL geographical concepts ("C1".."C10") of this chapter.',
            typeEx: 'Type 1: Map Location / State ↔ Resource',
            formulaEx: 'Exact State / Region / Resource / Soil / Crop rule',
            expEx: 'Step 1: Location / Resource...\\nStep 2: Key Climatic/Soil condition...\\nStep 3: Comparison with other types...\\nStep 4: Exam Fact',
            trickEx: 'State-to-Resource map memory trick',
            mistakeEx: 'Confusing Rabi vs Kharif or State/Mineral pairs',
            toastLabel: 'Geography Map & Comparison'
          };
        }
        if (sid === 'civics') {
          return {
            btnLabel: '⚖️ Copy Civics Articles & Guide + Test Prompt',
            focus: 'Civics: include Constitution Articles, Fundamental Rights & Duties, Parliament/Judiciary powers, and real-life Indian governance examples.',
            summaryHint: '"Article 17 — Abolition of Untouchability (Right to Equality, Articles 14–18)"',
            part1Desc: 'EXACTLY 50 solved Constitution Articles, Rights & Governance questions covering ALL Civics concepts ("C1".."C10") of this chapter.',
            typeEx: 'Type 1: Fundamental Right / Article / Institution',
            formulaEx: 'Exact Constitution Article / Provision / Legal Rule',
            expEx: 'Step 1: Constitutional Article / Rule...\\nStep 2: Meaning in simple words...\\nStep 3: Real-life Indian governance example...\\nStep 4: Key Distinction',
            trickEx: 'Article number / Lok Sabha vs Rajya Sabha memory trick',
            mistakeEx: 'Confusing Fundamental Rights vs Directive Principles / Powers',
            toastLabel: 'Civics Articles & Guide'
          };
        }
        return {
          btnLabel: '✍️ Copy English Grammar & Error-Lab + Test Prompt',
          focus: 'English Grammar & Usage: include exact Grammar Rules, Wrong vs Right sentence pairs, Spot-the-Error traps, and Tense/Voice/Narration/Preposition exceptions.',
          summaryHint: '"Rule: Since = Point of time (since 2020) | For = Period of time (for 3 years)"',
          part1Desc: 'EXACTLY 50 solved Grammar Rule & Spot-the-Error questions covering ALL rules and exceptions ("C1".."C10") of this chapter.',
          typeEx: 'Type 1: Grammar Rule & Spot-the-Error',
          formulaEx: 'Exact Grammar Structure / Formula (e.g. Subject + had + V3)',
          expEx: 'Step 1: Grammar Rule...\\nStep 2: Wrong Sentence: "..."\\nStep 3: Right Sentence: "..."\\nStep 4: Why & Exception',
          trickEx: '30-sec Spot-the-Error shortcut',
          mistakeEx: 'Common preposition/tense/subject-verb agreement trap',
          toastLabel: 'English Grammar & Error-Lab'
        };
      };

      const syncConceptPromptButtonLabel = () => {
        const btn = panel.querySelector('#pdoc-copy-math-concept-prompt');
        if (!btn) return;
        const ch = chapterMap.get(pdocChSel?.value);
        const sub = ch ? subjectMap.get(ch.subjectId) : null;
        btn.textContent = getSubjectPromptSpec(sub, ch).btnLabel;
      };
      syncConceptPromptButtonLabel();
      pdocChSel?.addEventListener('change', syncConceptPromptButtonLabel);
      panel.querySelector('#pdoc-sub')?.addEventListener('change', () => global.setTimeout(syncConceptPromptButtonLabel, 0));

      panel.querySelector('#pdoc-copy-math-concept-prompt')?.addEventListener('click', () => {
        const chId = pdocChSel?.value;
        const ch = chapterMap.get(chId);
        const sub = ch ? subjectMap.get(ch.subjectId) : null;
        const qCnt = Number(panel.querySelector('#pdoc-claude-count')?.value || 250);
        const easyCnt = Math.round(qCnt * 0.4);
        const modCnt = Math.round(qCnt * 0.4);
        const hardCnt = qCnt - easyCnt - modCnt;
        const spec = getSubjectPromptSpec(sub, ch);
        const promptText = [
          `Read the attached Class 8 NCERT chapter PDF carefully and create a complete 2-part JSON STRICTLY from this NCERT PDF for JMI Class 9 Entrance:`,
          `Subject: ${sub?.name || ch?.subjectName || 'Subject'}`,
          `Chapter: ${ch?.title || 'Selected Chapter'}`,
          `Subject Focus: ${spec.focus}`,
          ``,
          `PART 1 ("conceptGuide"): ${spec.part1Desc}`,
          `IMPORTANT FOR PART 1: Do NOT skip details. Write clear line-by-line steps (Step 1, Step 2, Step 3, Step 4) separated by \\n so a Class 8 student has zero confusion. For "hindiExplain", give a clear Hindi/Hinglish voice explanation covering ONLY the question (sawaal) and its clear answer/explanation.`,
          `PART 2 ("questions"): EXACTLY ${qCnt} unique test MCQs (${easyCnt} "Easy", ${modCnt} "Moderate", ${hardCnt} "Hard") based on those SAME concepts ("C1".."C10") with DIFFERENT variations so the student solves each in under 70 seconds.`,
          ``,
          `Return ONLY valid JSON:`,
          `{`,
          `  "formulasSummary": [${spec.summaryHint}],`,
          `  "conceptGuide": [`,
          `    {`,
          `      "conceptKey": "C1",`,
          `      "conceptType": "${spec.typeEx}",`,
          `      "question": "Clear solved example / MCQ question",`,
          `      "options": ["Option A", "Option B", "Option C", "Option D"],`,
          `      "correctIndex": 0,`,
          `      "formula": "${spec.formulaEx}",`,
          `      "explanation": "${spec.expEx}",`,
          `      "hindiExplain": "सवाल: ... और इसका आसान जवाब है: ...",`,
          `      "shortcutTrick": "${spec.trickEx}",`,
          `      "commonMistake": "${spec.mistakeEx}"`,
          `    }`,
          `  ],`,
          `  "questions": [`,
          `    {`,
          `      "conceptKey": "C1",`,
          `      "topic": "${spec.typeEx}",`,
          `      "difficulty": "Easy" | "Moderate" | "Hard",`,
          `      "question": "Fresh variation question from NCERT PDF",`,
          `      "options": ["Option A", "Option B", "Option C", "Option D"],`,
          `      "correctIndex": 0,`,
          `      "explanation": "Clear explanation + exam trick",`,
          `      "shortcutTrick": "${spec.trickEx}"`,
          `    }`,
          `  ]`,
          `}`,
          `Rules: correctIndex must be 0, 1, 2, or 3. All 4 options must be distinct. Strictly Class 8 NCERT + JMI Class 9 Entrance level.`
        ].join('\n');
        copyPromptWithFallback(promptText, '#pdoc-paste', `${spec.toastLabel} + ${qCnt}-Q Test Prompt copied! Chapter ke NCERT PDF ke saath Claude me paste karein.`);
      });

      panel.querySelector('#pdoc-import-form')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const chId = pdocChSel?.value;
        if (!chId) return;
        const file = panel.querySelector('#pdoc-file')?.files?.[0] || null;
        const pasted = panel.querySelector('#pdoc-paste')?.value.trim() || '';
        if (!file && pasted.length < 15) {
          global.ARApp.showToast('Pehle .json/.docx/.pdf/.txt file chunein ya paste karein.', 'warning');
          return;
        }
        if (file && file.size > 3.1 * 1024 * 1024) {
          global.ARApp.showToast('File 3 MB se chhoti rakhein (ya text copy-paste karein).', 'warning');
          return;
        }

        const runBtn = panel.querySelector('#pdoc-run-btn');
        const progWrap = panel.querySelector('#pdoc-prog-wrap');
        const progText = panel.querySelector('#pdoc-prog-text');
        const progBar = panel.querySelector('#pdoc-prog-bar');
        const replaceExisting = Boolean(panel.querySelector('#pdoc-replace')?.checked);

        pdocCancelled = false;
        if (runBtn) runBtn.disabled = true;
        if (progWrap) progWrap.classList.remove('hidden');
        if (progBar) progBar.style.width = '12%';
        if (progText) progText.textContent = file ? `Reading "${file.name}"...` : 'Preparing questions...';

        try {
          const isJsonFile = Boolean(file && file.name.toLowerCase().endsWith('.json'));
          const strippedPaste = pasted.replace(/^```(?:json)?\s*|\s*```$/gi, '').trim();
          const isJsonPaste = !file && (strippedPaste.startsWith('{') || strippedPaste.startsWith('['));

          let extractPayload = { kind: 'txt', text: pasted, fileName: 'pasted.txt' };

          if (isJsonFile || isJsonPaste) {
            const rawJsonText = isJsonFile ? await file.text() : strippedPaste;
            let parsedPreview = null;
            try { parsedPreview = JSON.parse(rawJsonText); } catch (_e) {}
            const conceptGuideList = Array.isArray(parsedPreview?.conceptGuide)
              ? parsedPreview.conceptGuide
              : (Array.isArray(parsedPreview?.concept_guide)
                ? parsedPreview.concept_guide
                : (Array.isArray(parsedPreview?.guide) ? parsedPreview.guide : (Array.isArray(parsedPreview?.conceptQuestions) ? parsedPreview.conceptQuestions : null)));
            const hasConceptGuide = Array.isArray(conceptGuideList) && conceptGuideList.length > 0;
            const list = Array.isArray(parsedPreview) ? parsedPreview : (parsedPreview?.questions || parsedPreview?.mcqs || parsedPreview?.data);
            const hasQuestionsList = Array.isArray(list) && list.length > 0;
            const missingAnswers = hasQuestionsList && list.some((q) =>
              q && q.correctIndex === undefined && q.correctAnswer === undefined && q.answer === undefined && q.ans === undefined && q.correctOption === undefined
            );
            if ((hasConceptGuide || hasQuestionsList) && !missingAnswers) {
              if (progText) progText.textContent = 'Zero-AI Instant JSON Import chal raha hai (< 1 sec)...';
              if (progBar) progBar.style.width = '45%';
              let cgCount = 0;
              if (hasConceptGuide) {
                const cgRes = await global.ARApi.parentAction('import_math_concept_guide', {
                  chapterId: chId,
                  rawJson: parsedPreview
                });
                cgCount = Number(cgRes?.count || conceptGuideList.length || 0);
              }
              if (progBar) progBar.style.width = '75%';
              let jRes = null;
              if (hasQuestionsList) {
                jRes = await global.ARApi.parentAction('import_doc_json', {
                  chapterId: chId,
                  rawJson: Array.isArray(parsedPreview) ? rawJsonText : JSON.stringify({ questions: list }),
                  replaceExisting
                });
              }
              if (progBar) progBar.style.width = '100%';
              await global.ARStorage.hydrateFromServer();
              const m = jRes?.parentDocMeta;
              const parts = [];
              if (cgCount > 0) parts.push(`${cgCount} Solved Concept Qs ✓`);
              if (m) parts.push(`${m.count} Test Qs (Easy: ${m.easy} • Mod: ${m.moderate} • Hard: ${m.hard})`);
              else if (jRes?.savedCount) parts.push(`${jRes.savedCount} Test Qs`);
              global.ARApp.showToast(parts.join(' + ') || 'JSON Imported!', 'success');
              rerenderParentPreservingScroll(container);
              return;
            }
            const formattedText = list.map((q, idx) => {
              const opts = Array.isArray(q.options)
                ? q.options.map((o, oi) => `${['A', 'B', 'C', 'D'][oi] || oi + 1}) ${o}`).join('\n')
                : (q.options && typeof q.options === 'object' ? ['A', 'B', 'C', 'D'].map((k) => `${k}) ${q.options[k] || ''}`).join('\n') : '');
              return `${idx + 1}. ${q.question || q.q || ''}\n${opts}`;
            }).join('\n\n');
            extractPayload = { kind: 'txt', text: formattedText, fileName: 'json_questions.txt' };
            if (progText) progText.textContent = 'Answers missing in JSON — AI solving answers & Easy/Moderate/Hard...';
          } else if (file) {
            const nameLower = file.name.toLowerCase();
            if (nameLower.endsWith('.docx')) {
              const bytes = new Uint8Array(await file.arrayBuffer());
              extractPayload = { kind: 'docx', fileName: file.name, dataBase64: encodeBytesToBase64(bytes) };
            } else if (nameLower.endsWith('.pdf')) {
              const bytes = new Uint8Array(await file.arrayBuffer());
              extractPayload = { kind: 'pdf', fileName: file.name, dataBase64: encodeBytesToBase64(bytes) };
            } else if (nameLower.endsWith('.doc')) {
              throw new Error('Legacy .doc binary format supported nahi hai — kripya Word me .json / .docx save karein ya paste karein.');
            } else {
              extractPayload = { kind: 'txt', fileName: file.name, text: await file.text() };
            }
          }

          const extracted = await global.ARApi.parentAction('extract_doc_text', extractPayload);
          const batches = Array.isArray(extracted?.batches) ? extracted.batches : [];
          const answerKeyHint = extracted?.answerKeyHint || '';
          if (batches.length === 0) {
            throw new Error('Document me koi questions nahi mile.');
          }

          const docBatchId = `doc_${Date.now().toString(36)}`;
          let totalSaved = 0;
          let latestMeta = null;

          for (let i = 0; i < batches.length; i++) {
            if (pdocCancelled) break;
            if (progText) {
              progText.textContent = `Batch ${i + 1}/${batches.length} — AI Easy/Moderate/Hard divide kar raha hai... (${totalSaved} saved)`;
            }
            const res = await global.ARApi.parentAction('import_doc_questions_batch', {
              chapterId: chId,
              batchText: batches[i],
              answerKeyHint,
              batchIndex: i,
              docBatchId,
              replaceExisting
            });
            totalSaved += Number(res?.savedCount || 0);
            if (res?.parentDocMeta) latestMeta = res.parentDocMeta;
            const pct = Math.round(((i + 1) / batches.length) * 100);
            if (progBar) progBar.style.width = `${pct}%`;
          }

          await global.ARStorage.hydrateFromServer();
          const summaryMsg = latestMeta
            ? `${latestMeta.count} Questions Saved! (Easy: ${latestMeta.easy} • Mod: ${latestMeta.moderate} • Hard: ${latestMeta.hard})`
            : `${totalSaved} Questions Saved & Divided!`;
          global.ARApp.showToast(summaryMsg, 'success');
          rerenderParentPreservingScroll(container);
        } catch (err) {
          if (progText) progText.textContent = `Error: ${err.message || 'Import failed.'}`;
          global.ARApp.showToast(err.message || 'Doc import failed.', 'danger');
          if (runBtn) runBtn.disabled = !navigator.onLine;
        }
      });
    }

    // =====================================================
    // TAB 4: PYQ Papers (2016–2026 • PDF + Classified JSON Booklet Side-by-Side)
    // =====================================================
    function renderPyqTab(panel) {
      panel.innerHTML = `
        <div class="stack par-no-print" style="gap:14px;">
          <div class="card par-mod-card is-mod-pyq" id="par-pyq-section" style="border-radius:18px;">
            <div class="row-wrap" style="justify-content:space-between;margin-bottom:10px;gap:8px;">
              <div>
                <h2 class="section-heading" style="margin:0;display:inline-flex;align-items:center;gap:8px;"><span class="par-mod-ico is-pyq">${ico('pyq', 16)}</span> Previous 10 Years Papers (2016–2026 • PDF + JSON)</h2>
                <p class="small-note" style="margin:3px 0 0;">Left side Question Paper PDF (3D cover ke saath) aur Right side Classified JSON Booklet upload karein.</p>
              </div>
              <span class="badge badge-navy">${readyPyqCount} / ${pyqYears.length} Ready</span>
            </div>

            <div class="pyq-square-grid par-pyq-grid" style="margin-bottom:16px;">
              ${pyqYears.map((yr) => {
                const pMeta = pyqByYear.get(yr);
                const yrQs = pyqQsByYear.get(yr) || [];
                const hasPdf = Boolean(pMeta && pMeta.uploadId);
                const hasJson = yrQs.length > 0;
                const isSel = yr === selectedPyqYear;
                return `
                  <button type="button" class="pyq-square-card ${isSel ? 'is-selected' : ''} ${(hasPdf || hasJson) ? 'is-uploaded' : ''}" data-par-pyq-pick="${yr}">
                    <div class="pyq-sq-head">
                      <strong class="pyq-sq-year">${yr}</strong>
                      <div class="row-wrap" style="gap:3px;">
                        ${hasPdf ? '<span class="badge badge-success" style="font-size:0.65rem;">PDF ✓</span>' : ''}
                        ${hasJson ? `<span class="badge badge-sky" style="font-size:0.65rem;">${yrQs.length}Q ✓</span>` : (!hasPdf ? '<span class="badge badge-neutral" style="font-size:0.65rem;">Empty</span>' : '')}
                      </div>
                    </div>
                    ${global.ARApp.buildPyq3dBookHtml(yr, pMeta, esc)}
                    <div class="pyq-sq-foot small-note">${hasPdf ? esc(pMeta.fileName || `JMI_${yr}.pdf`) : (hasJson ? `${yrQs.length} JSON Qs` : 'Tap to manage')}</div>
                  </button>
                `;
              }).join('')}
            </div>

            <div class="row-wrap card card-compact card-sky" style="justify-content:space-between;align-items:center;gap:8px;margin-bottom:14px;">
              <div class="row-wrap" style="gap:8px;align-items:center;">
                <label class="form-label" for="par-pyq-year" style="margin:0;">Selected Year:</label>
                <select id="par-pyq-year" class="select" style="width:auto;min-width:185px;background:var(--white);">
                  ${pyqYears.map((yr) => {
                    const pMeta = pyqByYear.get(yr);
                    const cnt = (pyqQsByYear.get(yr) || []).length;
                    const tags = [pMeta?.uploadId ? 'PDF ✓' : '', cnt > 0 ? `${cnt}Q ✓` : ''].filter(Boolean).join(' • ');
                    return `<option value="${yr}" ${yr === selectedPyqYear ? 'selected' : ''}>JMI ${yr}${tags ? ` (${tags})` : ''}</option>`;
                  }).join('')}
                </select>
              </div>
              <span class="badge badge-neutral" id="par-pyq-badge">Checking...</span>
            </div>

            <div class="grid-2" style="align-items:start;gap:14px;">
              <!-- LEFT: PYQ PDF UPLOAD + 3D PREVIEW -->
              <div class="card card-sky stack" style="gap:10px;">
                <div class="row-wrap" style="justify-content:space-between;align-items:center;">
                  <strong style="color:var(--navy-900);">&#128196; Question Paper PDF (3D View)</strong>
                  <span class="badge badge-neutral" id="par-pyq-pdf-badge">No PDF</span>
                </div>
                <div id="par-pyq-pdf-info" class="small-note">No PDF uploaded for this year yet.</div>
                <div style="display:flex;justify-content:center;padding:6px 0;" id="par-pyq-live-3d" class="par-pyq-3d-host"></div>
                <input id="par-pyq-pdf-file" type="file" accept="application/pdf,.pdf" class="input" style="padding:8px;background:var(--white);">
                <div id="par-pyq-prog-wrap" class="hidden">
                  <div class="small-note" id="par-pyq-prog-text" style="margin-bottom:4px;">Uploading PDF...</div>
                  <div class="progress-track"><div class="progress-fill" id="par-pyq-prog-bar" style="width:0%;"></div></div>
                </div>
                <div class="row-wrap" style="gap:6px;justify-content:space-between;">
                  <div class="row-wrap" style="gap:6px;">
                    <button type="button" class="btn btn-danger btn-sm" id="par-pyq-pdf-delete" disabled>Remove PDF</button>
                    <button type="button" class="btn btn-secondary btn-sm" id="par-pyq-pdf-view" disabled>Read PDF</button>
                  </div>
                  <button type="button" class="btn btn-primary btn-sm" id="par-pyq-pdf-upload" ${!navigator.onLine ? 'disabled' : ''}>Upload PDF</button>
                </div>
              </div>

              <!-- RIGHT: PYQ CLASSIFIED JSON IMPORTER -->
              <div class="card card-sky stack" style="gap:10px;">
                <div class="row-wrap" style="justify-content:space-between;align-items:center;">
                  <strong style="color:var(--navy-900);">&#128221; PYQ JSON Booklet &amp; Weightage</strong>
                  <span class="badge badge-neutral" id="par-pyq-json-badge">0 Qs</span>
                </div>
                <div id="par-pyq-info" class="small-note">Upload JSON to enable Subject-wise PYQ Test &amp; Chapter Weightage.</div>
                <div class="par-item-card" style="background:var(--white);border:1px solid var(--border-sky);padding:10px;">
                  <div class="par-item-head">
                    <div class="small-note">Claude se Subject + Chapter tagged JSON banwane ke liye prompt copy karein:</div>
                    <button type="button" class="btn btn-secondary btn-sm" id="par-pyq-copy-prompt">&#128203; Copy Prompt</button>
                  </div>
                </div>
                <form id="par-pyq-json-form" class="stack" style="gap:8px;">
                  <input id="par-pyq-file" type="file" accept=".json,application/json" class="input" style="padding:8px;background:var(--white);">
                  <textarea id="par-pyq-paste" class="textarea" rows="4" placeholder='{ "examTitle": "JMI Class IX Entrance 2024", "questions": [ { "questionNumber": 1, "subject": "History", "chapter": "hist-01", "difficulty": "Easy", "question": "...", "options": ["...","...","...","..."], "correctAnswer": "A", "explanation": "..." } ] }'></textarea>
                  <label class="row-wrap" style="gap:8px;font-size:0.82rem;font-weight:600;">
                    <input type="checkbox" id="par-pyq-replace" checked>
                    Replace existing JSON questions for this year
                  </label>
                  <div class="row-wrap" style="gap:6px;justify-content:space-between;">
                    <button type="button" class="btn btn-danger btn-sm" id="par-pyq-delete" disabled>Clear JSON Qs</button>
                    <button type="submit" class="btn btn-primary btn-sm" id="par-pyq-upload" ${!navigator.onLine ? 'disabled' : ''}>Import PYQ JSON</button>
                  </div>
                </form>
                <div id="par-pyq-weightage-box" class="stack" style="gap:6px;"></div>
              </div>
            </div>
            ${(() => {
              const allPyqQs = questions.filter((q) => q && (q.isPyq || String(q.chapterId || '').startsWith('pyq-')) && !q.disabledByParent);
              if (allPyqQs.length === 0) return '';
              const combChMap = new Map();
              for (const q of allPyqQs) {
                const sName = q.syllabusSubjectName || q.syllabusSubjectId || 'General';
                const cTitle = q.syllabusChapterTitle || q.topic || 'General';
                const key = `${sName}::${cTitle}`;
                const cur = combChMap.get(key) || { subjectName: sName, chapterTitle: cTitle, count: 0, years: {} };
                cur.count += 1;
                if (q.pyqYear) cur.years[q.pyqYear] = (cur.years[q.pyqYear] || 0) + 1;
                combChMap.set(key, cur);
              }
              const combList = [...combChMap.values()].sort((a, b) => b.count - a.count);
              return `
                <details class="par-acc" style="margin-top:14px;">
                  <summary style="padding:11px 14px;">
                    <div class="par-acc-left">
                      <span class="par-mod-ico is-pyq">${ico('barChart', 16)}</span>
                      <div class="par-acc-title-wrap">
                        <span class="par-acc-title">All Uploaded Papers Combined Chapter Weightage (${allPyqQs.length} Qs)</span>
                        <span class="par-acc-sub">Saare PDFs/JSONs mila kar kis chapter se kitne sawaal aaye</span>
                      </div>
                    </div>
                    <div class="par-acc-right">
                      <span class="badge badge-navy">${combList.length} Chapters</span>
                      <span class="par-acc-chevron">▾</span>
                    </div>
                  </summary>
                  <div class="par-acc-body">
                    <div class="par-item-grid">
                      ${combList.map((cw) => `
                        <div class="par-item-card" style="padding:10px 12px;">
                          <div class="par-item-head">
                            <div>
                              <div class="small-note" style="font-weight:700;color:var(--sky-700);">${esc(cw.subjectName)}</div>
                              <strong style="font-size:0.86rem;color:var(--navy-900);">${esc(cw.chapterTitle)}</strong>
                            </div>
                            <span class="badge badge-navy">${cw.count} Qs</span>
                          </div>
                          <div class="small-note">${Object.entries(cw.years).sort((a, b) => Number(b[0]) - Number(a[0])).map(([y, c]) => `${y}: ${c}Q`).join(' • ')}</div>
                        </div>
                      `).join('')}
                    </div>
                  </div>
                </details>
              `;
            })()}
          </div>
        </div>
      `;

      const pyqYearSelect = panel.querySelector('#par-pyq-year');
      const pyqLive3dHost = panel.querySelector('#par-pyq-live-3d');
      const pyqPdfInput = panel.querySelector('#par-pyq-pdf-file');
      let pendingPyqPreviewUrl = null;
      let pendingPyqBlobUrl = null;

      function syncPyqEditor(yearVal) {
        const yr = Number(yearVal);
        global._parentPyqYear = yr;
        const yrQs = (pyqQsByYear.get(yr) || []).sort((a, b) => (Number(a.questionNumber) || 999) - (Number(b.questionNumber) || 999));
        const meta = pyqByYear.get(yr) || null;
        const hasPdf = Boolean(meta && meta.uploadId);
        const hasJson = yrQs.length > 0;

        const badgeEl = panel.querySelector('#par-pyq-badge');
        const pdfBadge = panel.querySelector('#par-pyq-pdf-badge');
        const pdfInfo = panel.querySelector('#par-pyq-pdf-info');
        const pdfDelBtn = panel.querySelector('#par-pyq-pdf-delete');
        const pdfViewBtn = panel.querySelector('#par-pyq-pdf-view');

        const jsonBadge = panel.querySelector('#par-pyq-json-badge');
        const infoEl = panel.querySelector('#par-pyq-info');
        const delBtn = panel.querySelector('#par-pyq-delete');
        const wBox = panel.querySelector('#par-pyq-weightage-box');

        panel.querySelectorAll('[data-par-pyq-pick]').forEach((btn) => {
          btn.classList.toggle('is-selected', Number(btn.getAttribute('data-par-pyq-pick')) === yr);
        });

        if (badgeEl) {
          const tags = [hasPdf ? 'PDF ✓' : '', hasJson ? `${yrQs.length}Q ✓` : ''].filter(Boolean);
          badgeEl.className = `badge ${tags.length > 0 ? 'badge-success' : 'badge-neutral'}`;
          badgeEl.textContent = tags.length > 0 ? `${yr} • ${tags.join(' • ')}` : `${yr} • Empty`;
        }

        if (hasPdf) {
          const sizeMb = (Number(meta.fileSize || 0) / (1024 * 1024)).toFixed(2);
          if (pdfBadge) { pdfBadge.className = 'badge badge-success'; pdfBadge.textContent = 'PDF ✓'; }
          if (pdfInfo) pdfInfo.innerHTML = `<strong>${esc(meta.fileName)}</strong> (${sizeMb} MB)`;
          if (pdfDelBtn) pdfDelBtn.disabled = !navigator.onLine;
          if (pdfViewBtn) pdfViewBtn.disabled = false;
        } else {
          if (pdfBadge) { pdfBadge.className = 'badge badge-neutral'; pdfBadge.textContent = 'No PDF'; }
          if (pdfInfo) pdfInfo.textContent = `No PDF uploaded for JMI ${yr} yet.`;
          if (pdfDelBtn) pdfDelBtn.disabled = true;
          if (pdfViewBtn) pdfViewBtn.disabled = true;
        }
        if (pyqLive3dHost) pyqLive3dHost.innerHTML = global.ARApp.buildPyq3dBookHtml(yr, meta, esc);

        if (hasJson) {
          if (jsonBadge) { jsonBadge.className = 'badge badge-success'; jsonBadge.textContent = `${yrQs.length} Qs ✓`; }
          if (infoEl) infoEl.innerHTML = `<strong>${esc(meta?.bookletMeta?.examTitle || `JMI Class IX Entrance (${yr})`)}</strong> — ${yrQs.length} classified questions saved.`;
          if (delBtn) delBtn.disabled = !navigator.onLine;
          if (wBox) {
            const subMap = new Map();
            const chMap = new Map();
            for (const q of yrQs) {
              const sName = q.syllabusSubjectName || q.syllabusSubjectId || 'General';
              subMap.set(sName, (subMap.get(sName) || 0) + 1);
              const cName = `${sName}: ${q.syllabusChapterTitle || q.topic || 'General'}`;
              chMap.set(cName, (chMap.get(cName) || 0) + 1);
            }
            wBox.innerHTML = `
              <div class="par-item-card" style="background:var(--white);">
                <strong style="color:var(--navy-900);font-size:0.86rem;">JMI ${yr} Subject &amp; Chapter Weightage</strong>
                <div class="par-item-metrics">
                  ${[...subMap.entries()].sort((a, b) => b[1] - a[1]).map(([sn, cnt]) => `<span class="par-metric-chip is-right">${esc(sn)}: ${cnt} Qs</span>`).join('')}
                </div>
                <div class="small-note" style="margin-top:4px;max-height:190px;overflow-y:auto;">
                  ${[...chMap.entries()].sort((a, b) => b[1] - a[1]).map(([cn, cnt]) => `• ${esc(cn)} (<strong>${cnt}</strong>)`).join('<br>')}
                </div>
              </div>
            `;
          }
        } else {
          if (jsonBadge) { jsonBadge.className = 'badge badge-neutral'; jsonBadge.textContent = '0 Qs'; }
          if (infoEl) infoEl.textContent = `JMI ${yr} ke classified JSON questions abhi upload nahi hue hain.`;
          if (delBtn) delBtn.disabled = true;
          if (wBox) wBox.innerHTML = '';
        }
      }

      if (pyqYearSelect) {
        syncPyqEditor(pyqYearSelect.value);
        pyqYearSelect.addEventListener('change', () => {
          pendingPyqPreviewUrl = null;
          if (pendingPyqBlobUrl) { try { URL.revokeObjectURL(pendingPyqBlobUrl); } catch (_e) {} pendingPyqBlobUrl = null; }
          syncPyqEditor(pyqYearSelect.value);
        });
      }
      panel.querySelectorAll('[data-par-pyq-pick]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const yr = btn.getAttribute('data-par-pyq-pick');
          if (pyqYearSelect && yr) { pyqYearSelect.value = yr; syncPyqEditor(yr); }
        });
      });

      pyqPdfInput?.addEventListener('change', async () => {
        const file = pyqPdfInput.files?.[0];
        const yr = Number(pyqYearSelect?.value || 2026);
        if (!file || !pyqLive3dHost) return;
        pendingPyqPreviewUrl = null;
        if (pendingPyqBlobUrl) { try { URL.revokeObjectURL(pendingPyqBlobUrl); } catch (_e) {} pendingPyqBlobUrl = null; }
        if (file.size <= 25 * 1024 * 1024) {
          try {
            const bytes = new Uint8Array(await file.arrayBuffer());
            pendingPyqBlobUrl = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
            pyqLive3dHost.innerHTML = global.ARApp.buildPyq3dBookHtml(yr, { liveBlobPdfUrl: pendingPyqBlobUrl }, esc);
            const renderedUrl = await global.ARApp.renderPdfFirstPagePreview(bytes);
            if (renderedUrl) {
              pendingPyqPreviewUrl = renderedUrl;
              pyqLive3dHost.innerHTML = global.ARApp.buildPyq3dBookHtml(yr, { livePreviewUrl: renderedUrl }, esc);
            }
          } catch (_err) {}
        }
      });

      panel.querySelector('#par-pyq-pdf-view')?.addEventListener('click', () => {
        const yr = Number(pyqYearSelect?.value);
        const meta = pyqByYear.get(yr);
        if (meta && meta.uploadId) global.ARApp.openPyqPdfReaderDialog(yr, meta);
      });

      panel.querySelector('#par-pyq-pdf-upload')?.addEventListener('click', async () => {
        const yr = Number(pyqYearSelect?.value);
        const file = pyqPdfInput?.files?.[0];
        if (!yr || !file) return global.ARApp.showToast('Choose a PDF first.', 'warning');
        if (!/\.pdf$/i.test(file.name) && file.type !== 'application/pdf') return global.ARApp.showToast('Choose a valid .pdf file.', 'warning');
        if (file.size > 25 * 1024 * 1024) return global.ARApp.showToast('Max size 25 MB.', 'warning');
        const upBtn = panel.querySelector('#par-pyq-pdf-upload');
        const progWrap = panel.querySelector('#par-pyq-prog-wrap');
        const progText = panel.querySelector('#par-pyq-prog-text');
        const progBar = panel.querySelector('#par-pyq-prog-bar');
        upBtn.disabled = true;
        progWrap?.classList.remove('hidden');
        try {
          const bytes = new Uint8Array(await file.arrayBuffer());
          if (!pendingPyqPreviewUrl) {
            if (progText) progText.textContent = 'Rendering 1st page preview...';
            pendingPyqPreviewUrl = await global.ARApp.renderPdfFirstPagePreview(bytes);
          }
          const chunkSize = 1500 * 1024;
          const totalChunks = Math.max(1, Math.ceil(bytes.length / chunkSize));
          const uploadId = `pyq_${yr}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
          let activeStorageDb = null;
          for (let idx = 0; idx < totalChunks; idx++) {
            const dataBase64 = encodeBytesToBase64(bytes.subarray(idx * chunkSize, Math.min(bytes.length, (idx + 1) * chunkSize)));
            if (progText) progText.textContent = `Uploading JMI ${yr} PDF: ${idx + 1}/${totalChunks}...`;
            if (progBar) progBar.style.width = `${Math.round(((idx + 1) / totalChunks) * 100)}%`;
            const res = await global.ARApi.parentAction('upload_pyq_pdf_chunk', {
              year: yr, uploadId, fileName: file.name, fileSize: file.size, chunkIndex: idx, totalChunks, dataBase64,
              ...(activeStorageDb ? { storageDb: activeStorageDb } : {}),
              ...(idx === totalChunks - 1 && pendingPyqPreviewUrl ? { coverPreviewDataUrl: pendingPyqPreviewUrl } : {})
            });
            if (res && res.storageDb) activeStorageDb = res.storageDb;
          }
          await global.ARStorage.deletePyqPdf(yr);
          await global.ARStorage.hydrateFromServer();
          global.ARApp.showToast(`JMI ${yr} PDF uploaded!`, 'success');
          rerenderParentPreservingScroll(container);
        } catch (err) {
          global.ARApp.showToast(err.message || 'PDF upload failed.', 'danger');
          upBtn.disabled = !navigator.onLine;
        }
      });

      panel.querySelector('#par-pyq-pdf-delete')?.addEventListener('click', async () => {
        const yr = Number(pyqYearSelect?.value);
        const ok = await global.ARApp.confirmDialog(`Remove JMI ${yr} PDF?`, `Delete uploaded PDF for ${yr}? (JSON questions safe rahenge)`, 'Remove PDF');
        if (!ok) return;
        try {
          await global.ARApi.parentAction('delete_pyq_pdf', { year: yr });
          await global.ARStorage.deletePyqPdf(yr);
          await global.ARStorage.hydrateFromServer();
          global.ARApp.showToast(`Removed JMI ${yr} PDF.`, 'success');
          rerenderParentPreservingScroll(container);
        } catch (err) {
          global.ARApp.showToast(err.message || 'Could not remove PDF.', 'danger');
        }
      });

      panel.querySelector('#par-pyq-copy-prompt')?.addEventListener('click', async () => {
        const yr = Number(pyqYearSelect?.value || 2024);
        const subLines = subjects.map((s) => `- ${s.id} (${s.name}): ${(s.chapters || []).map((c) => `${c.id} "${c.title}"`).join(', ')}`).join('\n');
        const prompt = [
          `Read the attached JMI (Jamia Millia Islamia) Class 9 Entrance Question Paper (${yr}) PDF carefully and convert ALL questions into structured JSON, strictly divided & tagged by our Class 8 NCERT Syllabus chapters below.`,
          `Allowed Subject IDs & Chapters (use exact chapterId in "chapter"):`,
          subLines,
          `Rules:`,
          `- Include every question from the PDF in order (questionNumber 1..N).`,
          `- Map each question to its exact "subject" ID and exact "chapter" ID from the list above so the student can practice chapter-wise (e.g. Rational Numbers, How When and Where, etc.).`,
          `- Provide a clear 1-2 line "explanation" so the student sees the full solution after answering.`,
          `- Return ONLY valid JSON (no extra markdown/text):`,
          `{`,
          `  "examTitle": "JAMIA MILLIA ISLAMIA — CLASS IX ENTRANCE (${yr})",`,
          `  "bookletCode": "SET-A",`,
          `  "questions": [`,
          `    {`,
          `      "questionNumber": 1,`,
          `      "subject": "Exact subjectId from list above e.g. history, math-old, math-new, science-old, science-new, english-grammar",`,
          `      "chapter": "Exact chapterId from list above e.g. math-old-01 or hist-01",`,
          `      "topic": "Short topic",`,
          `      "difficulty": "Easy" | "Moderate" | "Hard",`,
          `      "question": "Full exact question text",`,
          `      "options": ["Option A", "Option B", "Option C", "Option D"],`,
          `      "correctAnswer": "A",`,
          `      "explanation": "Clear step-by-step solution explanation"`,
          `    }`,
          `  ]`,
          `}`
        ].join('\n');
        try {
          await navigator.clipboard.writeText(prompt);
          global.ARApp.showToast(`Claude PYQ (${yr}) Prompt copied!`, 'success');
        } catch (_e) {
          const pasteBox = panel.querySelector('#par-pyq-paste');
          if (pasteBox) pasteBox.value = prompt;
          global.ARApp.showToast('Prompt pasted in box — copy manually.', 'info');
        }
      });

      panel.querySelector('#par-pyq-json-form')?.addEventListener('submit', async (ev) => {
        ev.preventDefault();
        const yr = Number(pyqYearSelect?.value);
        const file = panel.querySelector('#par-pyq-file')?.files?.[0];
        let rawJson = panel.querySelector('#par-pyq-paste')?.value.trim() || '';
        if (file) rawJson = await file.text();
        if (!yr || !rawJson) return global.ARApp.showToast('Upload a .json file or paste PYQ JSON first.', 'warning');
        const upBtn = panel.querySelector('#par-pyq-upload');
        const replaceExisting = Boolean(panel.querySelector('#par-pyq-replace')?.checked);
        if (upBtn) { upBtn.disabled = true; upBtn.textContent = 'Importing...'; }
        try {
          const res = await global.ARApi.parentAction('import_pyq_json', { year: yr, rawJson, replaceExisting });
          await global.ARStorage.hydrateFromServer();
          global.ARApp.showToast(`JMI ${yr}: ${res.savedCount} classified Qs imported!`, 'success');
          rerenderParentPreservingScroll(container);
        } catch (err) {
          global.ARApp.showToast(err.message || 'PYQ JSON import failed.', 'danger');
          if (upBtn) { upBtn.disabled = !navigator.onLine; upBtn.textContent = 'Import PYQ JSON'; }
        }
      });

      panel.querySelector('#par-pyq-delete')?.addEventListener('click', async () => {
        const yr = Number(pyqYearSelect?.value);
        const ok = await global.ARApp.confirmDialog(`Clear JMI ${yr} JSON Questions?`, `Remove imported JSON questions for ${yr}? (PDF safe rahega)`, 'Clear JSON');
        if (!ok) return;
        try {
          await global.ARApi.parentAction('delete_pyq_paper', { year: yr });
          await global.ARStorage.hydrateFromServer();
          global.ARApp.showToast(`Cleared JMI ${yr} JSON questions.`, 'success');
          rerenderParentPreservingScroll(container);
        } catch (err) {
          global.ARApp.showToast(err.message || 'Could not clear JSON questions.', 'danger');
        }
      });
    }

    // =====================================================
    // TAB 5: Controls (Targets, Timetable & Strict, iPad Alerts, Keys & Security)
    // =====================================================
    function renderSettingsTab(panel) {
      let planDateTarget = 'today';
      const planForMode = (mode) => (mode === 'tomorrow' ? serverMeta.tomorrowPlan : serverMeta.studyPlan);
      const activePlanObj = planForMode(planDateTarget);

      panel.innerHTML = `
        <div class="stack par-no-print" style="gap:14px;">
          <div class="par-subpills">
            <button type="button" class="par-subpill ${settingsSubView === 'targets' ? 'active' : ''}" data-ssub="targets">${ico('target', 15)} Targets &amp; Rules</button>
            <button type="button" class="par-subpill ${settingsSubView === 'alerts' ? 'active' : ''}" data-ssub="alerts">${ico('bell', 15)} iPad Alerts</button>
            <button type="button" class="par-subpill ${settingsSubView === 'keys' ? 'active' : ''}" data-ssub="keys">${ico('key', 15)} Gemini Keys</button>
            <button type="button" class="par-subpill ${settingsSubView === 'doctor' ? 'active' : ''}" data-ssub="doctor">${ico('doctor', 15)} Doctor &amp; Help</button>
            <button type="button" class="par-subpill ${settingsSubView === 'security' ? 'active' : ''}" data-ssub="security">${ico('shield', 15)} Password &amp; Logs</button>
          </div>

          ${settingsSubView === 'alerts' ? `
            <div class="card par-mod-card is-mod-alerts" id="par-push-section" style="border-radius:18px;">
              <div class="row-wrap" style="justify-content:space-between;margin-bottom:8px;">
                <div>
                  <h2 class="section-heading" style="margin:0;display:inline-flex;align-items:center;gap:8px;"><span class="par-mod-ico is-alerts">${ico('bell', 16)}</span> Ali&rsquo;s iPad Push Alerts</h2>
                  <p class="small-note" style="margin:3px 0 0;">Yahan se bheja gaya alert Ali ke device par notification me likha aayega aur voice me bolega bhi.</p>
                </div>
                <span class="badge badge-neutral" id="par-push-devices-badge">Checking...</span>
              </div>
              <div class="row-wrap" style="gap:8px;margin-bottom:12px;">
                <button type="button" class="btn btn-primary btn-sm" id="par-push-tick" ${!navigator.onLine ? 'disabled' : ''}>Check Timetable &amp; Remind Now</button>
                <button type="button" class="btn btn-secondary btn-sm" id="par-push-test" ${!navigator.onLine ? 'disabled' : ''}>Send Test Alert</button>
              </div>
              <div class="par-item-card" style="background:var(--white);margin-bottom:12px;">
                <strong style="color:var(--navy-900);font-size:0.86rem;">⚡ 1-Tap Quick Voice &amp; Banner Alerts</strong>
                <div class="row-wrap" style="gap:6px;">
                  <button type="button" class="btn btn-secondary btn-sm" data-quick-push="Shabash Ali! Bahut achhi padhai chal rahi hai, aise hi lagaa reh!" ${!navigator.onLine ? 'disabled' : ''}>👏 Shabash!</button>
                  <button type="button" class="btn btn-secondary btn-sm" data-quick-push="Ali beta, aaj ka weak chapter aur mistakes zaroor revise kar lena." ${!navigator.onLine ? 'disabled' : ''}>📖 Revise Weak</button>
                  <button type="button" class="btn btn-secondary btn-sm" data-quick-push="Ali, 30 minute Focus Timer on karke dhyan se padhai karo!" ${!navigator.onLine ? 'disabled' : ''}>🎯 Start 30m Focus</button>
                  <button type="button" class="btn btn-secondary btn-sm" data-quick-push="Ali beta, aaj ka target complete karke time par so jaana!" ${!navigator.onLine ? 'disabled' : ''}>🛏 Bedtime Study Check</button>
                </div>
              </div>
              <form id="par-custom-push-form" class="par-item-card">
                <strong style="color:var(--navy-900);">Send Custom Message to iPad</strong>
                <input id="par-cp-title" type="text" class="input" maxlength="80" value="Parent Reminder — ALI RAJA">
                <input id="par-cp-body" type="text" class="input" maxlength="250" placeholder="e.g. Ali beta, Maths Chapter 2 revise karo!" required>
                <button type="submit" class="btn btn-primary" id="par-cp-send" ${!navigator.onLine ? 'disabled' : ''}>Send Alert Now</button>
              </form>
              <div class="small-note" style="margin-top:8px;">
                Note: iPad lock hone par Apple sirf written banner + notification chime dikhata hai; jaise hi Ali notification tap karega ya app kholega, message likha dikhega aur voice me bolega. (Lock screen par Siri voice ke liye iPad Settings &gt; Notifications &gt; Announce Notifications ON kar sakte hain.)
              </div>
              <div id="par-push-feedback" class="small-note" style="margin-top:6px;"></div>
            </div>

            <div class="card par-mod-card is-mod-live" id="par-vc-settings-card" style="border-radius:18px;">
              <div class="row-wrap" style="justify-content:space-between;align-items:center;margin-bottom:8px;gap:8px;">
                <div>
                  <h2 class="section-heading" style="margin:0;display:inline-flex;align-items:center;gap:8px;"><span class="par-mod-ico is-live">${ico('video', 16)}</span> Video Call (STUN + Optional TURN Relay)</h2>
                  <p class="small-note" style="margin:3px 0 0;">App open hone par Ali ka call auto-answer hota hai aur Student Camera + Mic locked ON rehte hain. Same Wi-Fi par STUN free kaam karta hai; Mobile 4G/5G ke liye free TURN Relay add karein.</p>
                </div>
                <div class="row-wrap" style="gap:6px;">
                  <span class="badge badge-success">Google STUN ✓</span>
                  <span class="badge badge-neutral" id="par-turn-badge">Checking TURN...</span>
                </div>
              </div>
              <div class="notice-banner is-info" style="margin-bottom:12px;">
                <div>
                  <strong>Free 4G/5G TURN Setup (1 Min, Free 50GB/mo):</strong><br>
                  <span class="small-note">1. <strong>metered.ca</strong> par free TURN account banayein &rarr; <strong>API Key / Credentials URL</strong> (<code>https://&lt;app&gt;.metered.live/api/v1/turn/credentials?apiKey=...</code>) ya ICE JSON array neeche paste karke <strong>Save TURN</strong> dabayein! (Manual TURN URL me Username/Credential bhi daal sakte hain.)</span>
                </div>
              </div>
              <div class="row-wrap" style="gap:8px;margin-bottom:12px;">
                <button type="button" class="btn btn-success btn-sm" id="par-alerts-vc-btn" ${!navigator.onLine ? 'disabled' : ''}>${ico('video', 14)} Start Video Call Now</button>
              </div>
              <form id="par-turn-form" class="form-grid" style="margin-bottom:12px;">
                <div class="form-field form-field-full">
                  <label class="form-label" for="par-turn-url">Metered API URL, ICE Servers JSON, ya TURN URL(s)</label>
                  <input id="par-turn-url" type="text" class="input" placeholder="https://yourapp.metered.live/api/v1/turn/credentials?apiKey=... OR [{urls:...}] OR turn:...">
                </div>
                <div class="form-field">
                  <label class="form-label" for="par-turn-user">TURN Username (Manual URL ke liye)</label>
                  <input id="par-turn-user" type="text" class="input" placeholder="Blank if using Metered URL / JSON">
                </div>
                <div class="form-field">
                  <label class="form-label" for="par-turn-cred">TURN Credential / Password</label>
                  <input id="par-turn-cred" type="password" class="input" placeholder="Blank if using Metered URL / JSON">
                </div>
                <div class="form-field form-field-full row-wrap" style="justify-content:space-between;gap:8px;">
                  <button type="button" class="btn btn-danger btn-sm" id="par-turn-clear" ${!navigator.onLine ? 'disabled' : ''}>Remove TURN (Use STUN Only)</button>
                  <button type="submit" class="btn btn-primary btn-sm" id="par-turn-save" ${!navigator.onLine ? 'disabled' : ''}>Save &amp; Verify TURN</button>
                </div>
              </form>
              <div id="par-vc-history-host" class="small-note">Loading call history...</div>
            </div>
          ` : settingsSubView === 'keys' ? `
            <div class="card par-mod-card is-mod-locks" style="border-radius:18px;">
              <div class="row-wrap" style="justify-content:space-between;margin-bottom:10px;">
                <div>
                  <h2 class="section-heading" style="margin:0;display:inline-flex;align-items:center;gap:8px;"><span class="par-mod-ico is-locks">${ico('key', 16)}</span> Gemini AI API Keys</h2>
                  <p class="small-note" style="margin:3px 0 0;">Auto-fallback across active keys.</p>
                </div>
                <span class="badge badge-sky" id="par-gem-active-badge">
                  ${(serverMeta.geminiKeys || []).filter((k) => k.status !== 'rate_limited').length} Active / ${(serverMeta.geminiKeys || []).length}
                </span>
              </div>
              <form id="par-gemini-add-form" class="form-grid" style="margin-bottom:14px;">
                <div class="form-field">
                  <label class="form-label" for="par-gem-label">Key Label</label>
                  <input id="par-gem-label" type="text" class="input" maxlength="60" placeholder="e.g. Backup Key 1">
                </div>
                <div class="form-field">
                  <label class="form-label" for="par-gem-keys">Gemini API Key(s)</label>
                  <textarea id="par-gem-keys" class="textarea" rows="2" placeholder="AIzaSy... (one per line)" required></textarea>
                </div>
                <div class="form-field form-field-full row-wrap" style="justify-content:space-between;gap:8px;">
                  <div class="row-wrap" style="gap:6px;">
                    <button type="button" class="btn btn-secondary btn-sm" id="par-gem-reset-cd" ${(serverMeta.geminiKeys || []).length === 0 || !navigator.onLine ? 'disabled' : ''}>Reset Cooldowns</button>
                    <button type="button" class="btn btn-secondary btn-sm" id="par-gem-test-all" ${((serverMeta.geminiKeys || []).length === 0 && !serverMeta.envGeminiKeyConfigured) || !navigator.onLine ? 'disabled' : ''}>Test Keys</button>
                    <button type="button" class="btn btn-danger btn-sm" id="par-gem-clean-dead" ${(serverMeta.geminiKeys || []).length === 0 || !navigator.onLine ? 'disabled' : ''}>Remove Dead (403) Keys</button>
                  </div>
                  <button type="submit" class="btn btn-primary btn-sm" ${!navigator.onLine ? 'disabled' : ''}>Add Key(s)</button>
                </div>
              </form>
              <div class="notice-banner is-info" style="margin-bottom:12px;font-size:0.8rem;">
                <div>
                  <strong>Nayi Free Gemini Key Kaise Banayein (Bina Developer Help Ke):</strong>
                  <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener noreferrer" style="font-weight:700;text-decoration:underline;">aistudio.google.com/apikey &nearr;</a> par Google account se login karein &rarr; <em>Create API Key</em> dabayein &rarr; upar paste karke <strong>Add Key(s)</strong> dabayein. Agar kisi key par <code>403 free tier not available</code> dikhe toh <strong>Remove Dead (403) Keys</strong> se 1 click me hata dein!
                </div>
              </div>
              <div id="par-gem-test-results" class="hidden" style="margin-bottom:12px;"></div>
              <div id="par-gem-keys-list">${buildGeminiKeysListHtml(serverMeta.geminiKeys || [], esc)}</div>
            </div>
          ` : settingsSubView === 'doctor' ? `
            <div class="stack" style="gap:14px;">
              <div class="card card-sky" style="border-radius:18px;">
                <div class="row-wrap" style="justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px;">
                  <div>
                    <h2 class="section-heading" style="margin:0;display:inline-flex;align-items:center;gap:6px;">${ico('doctor', 18)} App Doctor (1-Tap Self Diagnostics)</h2>
                    <p class="small-note" style="margin:3px 0 0;">Bina kisi developer help ke Database, Gemini Keys, iPad Push aur Syllabus health check karein.</p>
                  </div>
                  <button type="button" class="btn btn-primary btn-sm" id="par-run-doctor" ${!navigator.onLine ? 'disabled' : ''}>Run Full Health Check</button>
                </div>
                <div id="par-doctor-results" class="stack" style="gap:8px;">
                  <div class="par-item-card">
                    <div class="small-note">App ko check karne aur automatic fix suggestions dekhne ke liye upar <strong>Run Full Health Check</strong> tap karein.</div>
                  </div>
                </div>
              </div>

              <div class="card" style="border-radius:18px;border:1px solid var(--border-sky);">
                <div class="row-wrap" style="justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px;">
                  <div>
                    <h2 class="section-heading" style="margin:0;">&#128666; Free Primary DB Space (512 MB Quota Fix)</h2>
                    <p class="small-note" style="margin:3px 0 0;">Purane 64+ PDFs ko primary DB se extra PDF database (<code>ALIRAJA_MONGODB_URI</code>) me move karein taaki writes kabhi block na hon.</p>
                  </div>
                  <div class="row-wrap" style="gap:6px;">
                    <button type="button" class="btn btn-secondary btn-sm" id="par-migrate-25-pdfs-btn" ${!navigator.onLine ? 'disabled' : ''}>Shift 25 PDFs</button>
                    <button type="button" class="btn btn-primary btn-sm" id="par-migrate-pdfs-btn" ${!navigator.onLine ? 'disabled' : ''}>Shift All Old PDFs</button>
                  </div>
                </div>
                <div id="par-migrate-pdfs-status" class="small-note"></div>
              </div>

              <div class="card" style="border-radius:18px;">
                <h2 class="section-heading" style="margin-bottom:4px;">Full Backup &amp; Restore</h2>
                <p class="small-note" style="margin-top:0;">Apna poora data JSON file me save rakhein, ya purani backup file se Settings &amp; Custom MCQs turant restore karein.</p>
                <div class="row-wrap" style="gap:8px;margin-bottom:10px;">
                  <button type="button" class="btn btn-secondary btn-sm" id="par-export-backup">Download Full JSON Backup</button>
                  <button type="button" class="btn btn-danger btn-sm" id="par-force-cache-reset">Clear App Cache &amp; Reload</button>
                </div>
                <div class="par-item-card card-sky">
                  <label class="form-label" for="par-restore-file" style="margin:0;">Restore from Backup (.json)</label>
                  <div class="row-wrap" style="gap:8px;align-items:center;">
                    <input id="par-restore-file" type="file" accept="application/json,.json" class="input" style="flex:1;min-width:190px;padding:7px;background:var(--white);">
                    <button type="button" class="btn btn-primary btn-sm" id="par-restore-btn">${ico('upload', 14)} Restore Backup</button>
                  </div>
                </div>
              </div>

              <div class="card" style="border-radius:18px;">
                <h2 class="section-heading" style="margin-bottom:6px;">Self-Help Guide (Bina Help Ke Kaise Fix Karein)</h2>
                <div class="stack" style="gap:8px;">
                  <div class="par-item-card">
                    <div class="par-item-head">
                      <strong>1. AI Notes / Daily MCQ 500 ya Quota Error de raha hai?</strong>
                      <button type="button" class="btn btn-secondary btn-sm" data-doc-jump="keys">Open Keys</button>
                    </div>
                    <div class="small-note"><strong>Gemini Keys</strong> me jaakar <em>Test Keys</em> dabayein &rarr; <em>Remove Dead (403) Keys</em> dabayein &rarr; nayi free key add karein.</div>
                  </div>
                  <div class="par-item-card">
                    <div class="par-item-head">
                      <strong>2. Naye changes iPad ya Phone me nahi dikh rahe?</strong>
                      <button type="button" class="btn btn-secondary btn-sm" id="par-guide-hard-refresh">Hard Refresh</button>
                    </div>
                    <div class="small-note">Upar ya niche <strong>Hard Refresh</strong> button tap karein — app bina uninstall kiye latest code fetch kar lega.</div>
                  </div>
                  <div class="par-item-card">
                    <div class="par-item-head">
                      <strong>3. iPad par Alarm / Notification nahi aa raha?</strong>
                      <button type="button" class="btn btn-secondary btn-sm" data-doc-jump="alerts">iPad Alerts</button>
                    </div>
                    <div class="small-note"><em>Holiday Mode</em> band ho check karein, <strong>Send Test Alert</strong> chalayein, aur Ali ke iPad ki Profile me <em>Enable iPad Alerts</em> ON rakhein.</div>
                  </div>
                  <div class="par-item-card">
                    <div class="par-item-head">
                      <strong>4. Ali 100 MCQ Mastery Lock me atak gaya hai?</strong>
                      <button type="button" class="btn btn-secondary btn-sm" id="par-guide-go-tests">Open Tests</button>
                    </div>
                    <div class="small-note"><strong>Tests</strong> tab me upar red Locked Tests box dikhega — wahan se aap 1 tap me unlock kar sakte hain.</div>
                  </div>
                  <div class="par-item-card">
                    <div class="par-item-head">
                      <strong>5. Kisi chapter ka MCQ galat hai ya naya MCQ daalna hai?</strong>
                      <button type="button" class="btn btn-secondary btn-sm" id="par-guide-go-qbank">Q-Bank Editor</button>
                    </div>
                    <div class="small-note"><strong>Syllabus &rarr; Q-Bank Editor</strong> me jaakar koi bhi question Edit, Hide ya Delete karein — developer ki zaroorat nahi!</div>
                  </div>
                </div>
              </div>
            </div>
          ` : settingsSubView === 'security' ? `
            <div class="stack" style="gap:14px;">
              <div class="card" style="border-radius:18px;">
                <h2 class="section-heading">Student Password &amp; Active Sessions</h2>
                <form id="par-reset-pw-form" class="stack" style="gap:10px;margin-bottom:16px;">
                  <div class="form-field">
                    <label class="form-label" for="par-stu-pw">New Password for <code>ali.raja</code></label>
                    <input id="par-stu-pw" type="password" minlength="8" class="input" required placeholder="Min 8 characters">
                  </div>
                  <button type="submit" class="btn btn-primary btn-sm" ${!navigator.onLine ? 'disabled' : ''}>Update Password &amp; Sign Out Old Devices</button>
                </form>

                <h3 style="margin:0 0 8px;font-size:0.95rem;color:var(--navy-900);">Active Sessions (${(serverMeta.sessions || []).length})</h3>
                ${(serverMeta.sessions || []).length > 0 ? `
                  <div class="par-item-grid" style="margin-bottom:12px;">
                    ${serverMeta.sessions.map((s) => `
                      <div class="par-item-card">
                        <div class="small-note"><strong>${esc((s.userAgent || '').slice(0, 50))}</strong></div>
                        <div class="small-note">Active: ${new Date(s.lastSeenAt).toLocaleString()}</div>
                        <button type="button" class="btn btn-danger btn-sm" data-revoke-sess="${esc(s.sessionId)}">Revoke</button>
                      </div>
                    `).join('')}
                  </div>
                ` : '<p class="small-note">No active student sessions on server.</p>'}
                <button type="button" class="btn btn-secondary btn-sm" id="par-export-backup">Export Full JSON Backup</button>
              </div>

              <div class="card" style="border-radius:18px;">
                <h2 class="section-heading">Recent AI Activity (${(serverMeta.recentAiLogs || []).length})</h2>
                ${(serverMeta.recentAiLogs || []).length > 0 ? `
                  <div class="par-item-grid">
                    ${(serverMeta.recentAiLogs || []).slice(0, 10).map((log) => `
                      <div class="par-item-card">
                        <div class="row-wrap" style="justify-content:space-between;">
                          <span class="badge badge-sky">${esc(log.action || 'ai')}</span>
                          <span class="small-note">${new Date(log.createdAt).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })}</span>
                        </div>
                        <div class="small-note"><strong>${esc(chapterMap.get(log.chapterId)?.title || log.chapterId || 'General')}</strong> &bull; <code>${esc(log.model || 'gemini')}</code></div>
                      </div>
                    `).join('')}
                  </div>
                ` : '<p class="small-note" style="margin:0;">No recent AI logs.</p>'}
              </div>
            </div>
          ` : `
            <div class="card par-mod-card is-mod-live" style="border-radius:18px;">
              <div class="row-wrap" style="justify-content:space-between;align-items:center;margin-bottom:10px;gap:8px;">
                <h2 class="section-heading" style="margin:0;display:inline-flex;align-items:center;gap:8px;"><span class="par-mod-ico is-live">${ico('target', 16)}</span> Targets, Timetable &amp; Study Rules</h2>
                <div class="par-subpills" style="padding:0;">
                  <button type="button" class="par-subpill active" data-pt-day="today">Today</button>
                  <button type="button" class="par-subpill" data-pt-day="tomorrow">Tomorrow (Kal)</button>
                </div>
              </div>
              <form id="par-targets-form" class="form-grid">
                <div class="form-field">
                  <label class="form-label" for="pt-qgoal">Daily Questions Goal</label>
                  <input id="pt-qgoal" type="number" min="5" max="300" class="input" value="${effectiveSettings.dailyQuestionGoal}" required>
                </div>
                <div class="form-field">
                  <label class="form-label" for="pt-mgoal">Daily Minutes Goal</label>
                  <input id="pt-mgoal" type="number" min="10" max="480" class="input" value="${effectiveSettings.dailyMinutesGoal || 45}" required>
                </div>
                <div class="form-field form-field-full">
                  <label class="form-label" for="pt-note" id="pt-note-lbl">Today&rsquo;s Focus Note for Ali</label>
                  <input id="pt-note" type="text" class="input" maxlength="250" value="${esc(activePlanObj?.focusNote || '')}" placeholder="e.g. Complete Linear Equations Notes + 25 Qs">
                </div>
                <div class="form-field form-field-full">
                  <div class="row-wrap" style="justify-content:space-between;">
                    <label class="form-label" style="margin:0;" id="pt-assign-lbl">Assign Today&rsquo;s Chapters (Max 8)</label>
                    <span class="small-note" id="pt-assigned-count">${(activePlanObj?.targetChapterIds || []).length} / 8 selected</span>
                  </div>
                  <input id="pt-assigned-search" type="search" class="input" placeholder="Search chapter..." style="margin:6px 0;">
                  <div id="pt-assigned-chs" class="par-assign-box">
                    ${subjects.map((s) => `
                      <div style="margin-bottom:6px;">
                        <div style="font-size:0.75rem;font-weight:800;color:var(--sky-700);padding:4px 6px;background:var(--bg-subtle);border-radius:6px;margin-bottom:4px;">${esc(s.name)} (${(s.chapters || []).length})</div>
                        ${(s.chapters || []).map((c) => {
                          const isAssigned = (activePlanObj?.targetChapterIds || []).includes(c.id);
                          return `
                            <label data-assign-label="${esc(`${s.shortName || s.name} ${c.title}`.toLowerCase())}">
                              <input type="checkbox" data-assign-ch value="${esc(c.id)}" ${isAssigned ? 'checked' : ''}>
                              <span>${esc(c.title)}</span>
                            </label>
                          `;
                        }).join('')}
                      </div>
                    `).join('')}
                  </div>
                </div>
                <div class="form-field">
                  <label class="form-label" for="pt-mockq">Mock Questions</label>
                  <input id="pt-mockq" type="number" min="10" max="200" class="input" value="${effectiveSettings.examTotalQuestions}" required>
                </div>
                <div class="form-field">
                  <label class="form-label" for="pt-mockmin">Mock Minutes</label>
                  <input id="pt-mockmin" type="number" min="10" max="240" class="input" value="${effectiveSettings.examDurationMinutes}" required>
                </div>
                <div class="form-field">
                  <label class="form-label">JMI Negative Marking Rule</label>
                  <div class="notice-banner is-info" style="padding:8px 12px;margin:0;font-size:0.82rem;">
                    No Minus Marking (JMI Class 9 me negative marking nahi hoti — 0 cut)
                  </div>
                </div>
                <div class="form-field">
                  <label class="form-label" for="pt-examdate">Target JMI Exam Date</label>
                  <input id="pt-examdate" type="date" class="input" value="${esc(effectiveSettings.targetExamDate || '2027-05-15')}">
                </div>
                <div class="form-field form-field-full">
                  <label class="form-label" for="pt-priority-ch">Priority Pin Chapter (&ldquo;Complete First&rdquo; Banner on Ali&rsquo;s Home)</label>
                  <select id="pt-priority-ch" class="select">
                    ${buildCategorizedChapterOptions(effectiveSettings.priorityChapterId || '', 'all', null, 'None (Normal Order)')}
                  </select>
                </div>
                <div class="form-field form-field-full">
                  <label class="row-wrap" style="gap:8px;font-size:0.86rem;font-weight:700;padding:10px 12px;background:var(--sky-50);border-radius:12px;">
                    <input type="checkbox" id="pt-strict-order" ${effectiveSettings.strictStudyOrder ? 'checked' : ''}>
                    Strict Study Rule: Pehle Video ya AI Notes complete hon, tabhi Chapter/Daily Test start hoga
                  </label>
                </div>
                <div class="form-field form-field-full">
                  <div class="row-wrap" style="gap:8px;align-items:center;justify-content:space-between;padding:10px 12px;background:var(--warning-bg);border-radius:12px;">
                    <label class="row-wrap" style="gap:8px;font-size:0.86rem;font-weight:700;">
                      <input type="checkbox" id="pt-mistakes-lock-on" ${effectiveSettings.mistakesLockEnabled ? 'checked' : ''}>
                      Mistakes-First Lock: Jab pending mistakes limit se zyada hon, Full Mock lock rahe
                    </label>
                    <input id="pt-mistakes-lock-limit" type="number" min="1" max="50" class="input" style="max-width:78px;" value="${Number(effectiveSettings.mistakesLockLimit || 5)}" title="Max pending mistakes allowed before lock">
                  </div>
                </div>
                <div class="form-field form-field-full">
                  <div class="row-wrap" style="gap:8px;align-items:center;justify-content:space-between;padding:10px 12px;background:var(--sky-50);border-radius:12px;">
                    <label class="row-wrap" style="gap:8px;font-size:0.86rem;font-weight:700;">
                      <input type="checkbox" id="pt-auto-reassign-on" ${effectiveSettings.autoReassignEnabled ? 'checked' : ''}>
                      Auto-Pilot: Agar aaj kisi chapter me accuracy is % se kam ho toh kal ke liye khud assign ho jaaye
                    </label>
                    <input id="pt-auto-reassign-thr" type="number" min="20" max="90" class="input" style="max-width:78px;" value="${Number(effectiveSettings.autoReassignThreshold || 60)}" title="Accuracy % threshold">
                  </div>
                </div>
                <div class="form-field form-field-full card card-compact card-sky" style="gap:8px;">
                  <strong style="font-size:0.88rem;color:var(--navy-900);">Subject Study Guides (Student Interactive Features 1&ndash;4)</strong>
                  <div class="grid-2" style="gap:8px;margin-top:4px;">
                    <label class="row-wrap" style="gap:8px;font-size:0.84rem;font-weight:700;">
                      <input type="checkbox" id="pt-sg-history" ${effectiveSettings.subjectGuideControls?.historyTimeline !== false ? 'checked' : ''}>
                      &#127963; History &amp; SST: Timeline &amp; Key Facts
                    </label>
                    <label class="row-wrap" style="gap:8px;font-size:0.84rem;font-weight:700;">
                      <input type="checkbox" id="pt-sg-geo" ${effectiveSettings.subjectGuideControls?.geoMapCards !== false ? 'checked' : ''}>
                      &#128506; Geography: Map &amp; Comparison Cards
                    </label>
                    <label class="row-wrap" style="gap:8px;font-size:0.84rem;font-weight:700;">
                      <input type="checkbox" id="pt-sg-civics" ${effectiveSettings.subjectGuideControls?.civicsArticles !== false ? 'checked' : ''}>
                      &#9878; Civics: Articles &amp; Pocket Guide
                    </label>
                    <label class="row-wrap" style="gap:8px;font-size:0.84rem;font-weight:700;">
                      <input type="checkbox" id="pt-sg-eng" ${effectiveSettings.subjectGuideControls?.englishGrammarLab !== false ? 'checked' : ''}>
                      &#9997; English: Grammar Rules &amp; Error Lab
                    </label>
                  </div>
                </div>
                <div class="form-field form-field-full card card-compact card-sky" style="gap:8px;">
                  <strong style="font-size:0.88rem;color:var(--navy-900);">Active Study Time Gates (Unlock Mark Complete)</strong>
                  <div class="grid-3" style="gap:8px;margin-top:4px;">
                    <div>
                      <label class="small-note" for="pt-notes-min">AI Notes Min (min)</label>
                      <input id="pt-notes-min" type="number" min="0" max="120" class="input" value="${Number(effectiveSettings.notesMinMinutes ?? 35)}">
                    </div>
                    <div>
                      <label class="small-note" for="pt-vocab-sec">Vocab Sec / Word</label>
                      <input id="pt-vocab-sec" type="number" min="0" max="180" class="input" value="${Number(effectiveSettings.vocabSecPerWord ?? 60)}" title="60 sec = 1 min per word">
                    </div>
                    <div>
                      <label class="small-note" for="pt-ncert-min">NCERT Book Min (min)</label>
                      <input id="pt-ncert-min" type="number" min="0" max="120" class="input" value="${Number(effectiveSettings.ncertMinMinutes ?? 30)}">
                    </div>
                  </div>
                </div>
                <div class="form-field form-field-full card card-compact card-sky" style="gap:8px;">
                  <div class="row-wrap" style="justify-content:space-between;align-items:center;gap:8px;">
                    <div>
                      <strong style="font-size:0.88rem;color:var(--navy-900);">Timetable &amp; Wake-Up Schedule (IST)</strong>
                      <div class="small-note">Class: 10:00 AM – 1:30 PM (Silent) • Lunch 1:30–2:15 PM</div>
                    </div>
                    <div class="row-wrap" style="gap:8px;align-items:center;">
                      <button type="button" class="btn btn-subtle btn-sm" id="pt-preset-10am">10:00–1:30 Class Preset</button>
                      <label class="row-wrap" style="gap:6px;font-size:0.84rem;font-weight:600;">
                        <input type="checkbox" id="pt-alerts-on" ${effectiveSettings.timetableConfig?.alertsEnabled !== false ? 'checked' : ''}>
                        Alerts Active
                      </label>
                      <label class="row-wrap" style="gap:6px;font-size:0.84rem;font-weight:700;color:var(--warning-text);">
                        <input type="checkbox" id="pt-holiday-mode" ${effectiveSettings.timetableConfig?.holidayMode ? 'checked' : ''}>
                        Holiday / Exam Pause
                      </label>
                    </div>
                  </div>
                  ${(() => {
                    const tt = effectiveSettings.timetableConfig || {};
                    const isLegacy = tt.wakeupStart === '08:00' && tt.mathStart === '13:15' && tt.scienceStart === '15:00' && tt.socialStart === '17:00' && tt.englishStart === '19:15';
                    const isOldSeq = tt.mathStart === '14:15' && tt.scienceStart === '16:00' && tt.socialStart === '18:00' && tt.englishStart === '20:15';
                    const wVal = (isLegacy || isOldSeq) ? '07:30' : (tt.wakeupStart || '07:30');
                    const sstVal = (isLegacy || isOldSeq) ? '14:15' : (tt.socialStart || '14:15');
                    const sVal = (isLegacy || isOldSeq) ? '16:00' : (tt.scienceStart || '16:00');
                    const eVal = (isLegacy || isOldSeq) ? '18:00' : (tt.englishStart || '18:00');
                    const mVal = (isLegacy || isOldSeq) ? '20:05' : (tt.mathStart || '20:05');
                    return `
                      <div class="grid-3" style="gap:8px;margin-top:6px;">
                        <div><label class="small-note" for="pt-tt-wake">Wake-Up</label><input id="pt-tt-wake" type="time" class="input" value="${esc(wVal)}"></div>
                        <div><label class="small-note" for="pt-tt-sst">1. SST (90m)</label><input id="pt-tt-sst" type="time" class="input" value="${esc(sstVal)}"></div>
                        <div><label class="small-note" for="pt-tt-sci">2. Science (90m)</label><input id="pt-tt-sci" type="time" class="input" value="${esc(sVal)}"></div>
                        <div><label class="small-note" for="pt-tt-eng">3. English (80m)</label><input id="pt-tt-eng" type="time" class="input" value="${esc(eVal)}"></div>
                        <div><label class="small-note" for="pt-tt-math">4. Maths (90m)</label><input id="pt-tt-math" type="time" class="input" value="${esc(mVal)}"></div>
                      </div>
                    `;
                  })()}
                </div>
                <div class="form-field form-field-full">
                  <button type="submit" class="btn btn-primary" id="pt-save-btn" ${!navigator.onLine ? 'disabled' : ''}>Save Today&rsquo;s Targets &amp; Rules</button>
                </div>
              </form>
            </div>
          `}
        </div>
      `;

      panel.querySelectorAll('[data-ssub]').forEach((btn) => {
        btn.addEventListener('click', () => {
          settingsSubView = btn.getAttribute('data-ssub') || 'targets';
          global._parentSettingsSub = settingsSubView;
          renderSettingsTab(panel);
        });
      });

      const assignChecks = [...panel.querySelectorAll('[data-assign-ch]')];
      const assignCountEl = panel.querySelector('#pt-assigned-count');
      const updateAssignCount = () => {
        const checked = assignChecks.filter((c) => c.checked).length;
        if (assignCountEl) assignCountEl.textContent = `${checked} / 8 selected`;
      };
      assignChecks.forEach((chk) => chk.addEventListener('change', () => {
        if (chk.checked && assignChecks.filter((c) => c.checked).length > 8) {
          chk.checked = false;
          global.ARApp.showToast('Assign up to 8 chapters.', 'warning');
        }
        updateAssignCount();
      }));
      panel.querySelectorAll('[data-pt-day]').forEach((btn) => {
        btn.addEventListener('click', () => {
          planDateTarget = btn.getAttribute('data-pt-day') || 'today';
          panel.querySelectorAll('[data-pt-day]').forEach((b) => b.classList.toggle('active', b === btn));
          const planObj = planForMode(planDateTarget);
          const idSet = new Set(planObj?.targetChapterIds || []);
          assignChecks.forEach((c) => { c.checked = idSet.has(c.value); });
          const noteEl = panel.querySelector('#pt-note');
          if (noteEl) noteEl.value = planObj?.focusNote || '';
          const noteLbl = panel.querySelector('#pt-note-lbl');
          if (noteLbl) noteLbl.textContent = planDateTarget === 'tomorrow' ? "Tomorrow's Focus Note" : "Today's Focus Note for Ali";
          const assignLbl = panel.querySelector('#pt-assign-lbl');
          if (assignLbl) assignLbl.textContent = planDateTarget === 'tomorrow' ? "Assign Tomorrow's Chapters (Max 8)" : "Assign Today's Chapters (Max 8)";
          const saveBtn = panel.querySelector('#pt-save-btn');
          if (saveBtn) saveBtn.textContent = planDateTarget === 'tomorrow' ? "Save Tomorrow's Targets & Rules" : "Save Today's Targets & Rules";
          updateAssignCount();
        });
      });
      panel.querySelector('#pt-assigned-search')?.addEventListener('input', (ev) => {
        const q = ev.target.value.trim().toLowerCase();
        panel.querySelectorAll('[data-assign-label]').forEach((lbl) => {
          lbl.hidden = q.length > 0 && !lbl.getAttribute('data-assign-label').includes(q);
        });
      });

      panel.querySelector('#pt-preset-10am')?.addEventListener('click', () => {
        const setVal = (id, v) => { const el = panel.querySelector(id); if (el) el.value = v; };
        setVal('#pt-tt-wake', '07:30');
        setVal('#pt-tt-math', '14:15');
        setVal('#pt-tt-sci', '16:00');
        setVal('#pt-tt-sst', '18:00');
        setVal('#pt-tt-eng', '20:15');
        global.ARApp.showToast('10:00 AM–1:30 PM Class Preset filled! Click Save below.', 'info');
      });

      panel.querySelector('#par-targets-form')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const targetChapterIds = assignChecks.filter((c) => c.checked).map((c) => c.value).slice(0, 8);
        try {
          const res = await global.ARApi.parentAction('set_targets', {
            targetDate: planDateTarget,
            dailyQuestionGoal: Number(panel.querySelector('#pt-qgoal').value),
            dailyMinutesGoal: Number(panel.querySelector('#pt-mgoal').value),
            focusNote: panel.querySelector('#pt-note').value,
            targetChapterIds,
            examTotalQuestions: Number(panel.querySelector('#pt-mockq').value),
            examDurationMinutes: Number(panel.querySelector('#pt-mockmin').value),
            negativeMarking: false,
            negativeMarkValue: 0,
            targetExamDate: panel.querySelector('#pt-examdate')?.value || '2027-05-15',
            priorityChapterId: panel.querySelector('#pt-priority-ch')?.value || '',
            strictStudyOrder: Boolean(panel.querySelector('#pt-strict-order')?.checked),
            mistakesLockEnabled: Boolean(panel.querySelector('#pt-mistakes-lock-on')?.checked),
            mistakesLockLimit: Number(panel.querySelector('#pt-mistakes-lock-limit')?.value || 5),
            autoReassignEnabled: Boolean(panel.querySelector('#pt-auto-reassign-on')?.checked),
            autoReassignThreshold: Number(panel.querySelector('#pt-auto-reassign-thr')?.value || 60),
            notesMinMinutes: Number(panel.querySelector('#pt-notes-min')?.value ?? 35),
            vocabSecPerWord: Number(panel.querySelector('#pt-vocab-sec')?.value ?? 60),
            ncertMinMinutes: Number(panel.querySelector('#pt-ncert-min')?.value ?? 30),
            subjectGuideControls: {
              historyTimeline: Boolean(panel.querySelector('#pt-sg-history')?.checked),
              geoMapCards: Boolean(panel.querySelector('#pt-sg-geo')?.checked),
              civicsArticles: Boolean(panel.querySelector('#pt-sg-civics')?.checked),
              englishGrammarLab: Boolean(panel.querySelector('#pt-sg-eng')?.checked)
            },
            timetableConfig: {
              alertsEnabled: Boolean(panel.querySelector('#pt-alerts-on')?.checked),
              holidayMode: Boolean(panel.querySelector('#pt-holiday-mode')?.checked),
              wakeupStart: panel.querySelector('#pt-tt-wake')?.value || '07:30',
              socialStart: panel.querySelector('#pt-tt-sst')?.value || '14:15',
              scienceStart: panel.querySelector('#pt-tt-sci')?.value || '16:00',
              englishStart: panel.querySelector('#pt-tt-eng')?.value || '18:00',
              mathStart: panel.querySelector('#pt-tt-math')?.value || '20:05'
            }
          });
          await global.ARStorage?.applyParentActionLocally?.(res);
          if (res.settings && cachedServerMeta) cachedServerMeta.studentSettings = res.settings;
          if (res.studyPlan) {
            serverMeta.studyPlan = res.studyPlan;
            if (cachedServerMeta) cachedServerMeta.studyPlan = res.studyPlan;
          }
          if (res.tomorrowPlan) {
            serverMeta.tomorrowPlan = res.tomorrowPlan;
            if (cachedServerMeta) cachedServerMeta.tomorrowPlan = res.tomorrowPlan;
          }
          global.ARApp.showToast(planDateTarget === 'tomorrow' ? "Tomorrow's plan & rules saved!" : "Today's targets & rules saved!", 'success');
          rerenderParentPreservingScroll(container, { skipOverview: true });
        } catch (err) {
          global.ARApp.showToast(err.message || 'Could not update targets.', 'danger');
        }
      });

      panel.querySelector('#par-reset-pw-form')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const newPassword = panel.querySelector('#par-stu-pw').value;
        try {
          await global.ARApi.parentAction('reset_student_password', { newPassword, revokeSessions: true });
          global.ARApp.showToast('Student password reset securely!', 'success');
          rerenderParentPreservingScroll(container);
        } catch (err) {
          global.ARApp.showToast(err.message || 'Password reset failed.', 'danger');
        }
      });

      panel.querySelectorAll('[data-revoke-sess]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          await global.ARApi.parentAction('revoke_session', { sessionId: btn.getAttribute('data-revoke-sess') });
          global.ARApp.showToast('Session revoked.', 'success');
          rerenderParentPreservingScroll(container);
        });
      });

      panel.querySelector('#par-export-backup')?.addEventListener('click', async () => {
        const backup = await global.ARStorage.exportFullBackup();
        const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `ali-raja-backup-${global.ARStorage.todayKey()}.json`;
        a.click();
        URL.revokeObjectURL(url);
        global.ARApp.showToast('Full JSON backup downloaded.', 'success');
      });

      panel.querySelector('#par-force-cache-reset')?.addEventListener('click', () => {
        global.ARApp.hardRefreshApp?.();
      });

      panel.querySelector('#par-restore-btn')?.addEventListener('click', async () => {
        const fileEl = panel.querySelector('#par-restore-file');
        const file = fileEl?.files?.[0];
        if (!file) {
          global.ARApp.showToast('Pehle backup .json file select karein.', 'warning');
          return;
        }
        try {
          const text = await file.text();
          const parsed = JSON.parse(text);
          await global.ARStorage.importFullBackup(parsed);
          if (navigator.onLine) {
            await global.ARApi.parentAction('restore_backup', { backup: parsed });
            await global.ARStorage.hydrateFromServer();
          }
          global.ARApp.showToast('Backup restored successfully!', 'success');
          rerenderParentPreservingScroll(container);
        } catch (err) {
          global.ARApp.showToast(err.message || 'Invalid backup JSON file.', 'danger');
        }
      });

      panel.querySelectorAll('[data-doc-jump]').forEach((btn) => {
        btn.addEventListener('click', () => {
          settingsSubView = btn.getAttribute('data-doc-jump') || 'targets';
          global._parentSettingsSub = settingsSubView;
          renderSettingsTab(panel);
        });
      });
      panel.querySelector('#par-guide-hard-refresh')?.addEventListener('click', () => {
        global.ARApp.hardRefreshApp?.();
      });
      panel.querySelector('#par-guide-go-tests')?.addEventListener('click', () => switchParentTab('history'));
      panel.querySelector('#par-guide-go-qbank')?.addEventListener('click', () => {
        mediaSubView = 'addq';
        global._parentMediaSub = 'addq';
        switchParentTab('media');
      });

      panel.querySelector('#par-run-doctor')?.addEventListener('click', async () => {
        const btn = panel.querySelector('#par-run-doctor');
        const out = panel.querySelector('#par-doctor-results');
        if (btn) { btn.disabled = true; btn.textContent = 'Checking...'; }
        if (out) out.innerHTML = '<div class="notice-banner is-info">Checking Server, Database, Gemini Keys, iPad Push &amp; Cache...</div>';
        try {
          const [healthRes, diagRes] = await Promise.all([
            global.ARApi.getHealth(),
            global.ARApi.parentAction('system_diagnostics', {})
          ]);
          const d = diagRes?.diagnostics || {};
          const keysHealthy = Number(d.healthyKeysCount || 0) + (d.envGeminiConfigured ? 1 : 0);
          const deadKeys = Number(d.deadKeysCount || 0);
          const pushDevices = Number(d.pushSubscribedDevices || 0);
          const dbOk = Boolean(healthRes?.dbConnected && d.dbConnected);

          if (out) {
            out.innerHTML = `
              <div class="par-item-grid">
                <div class="par-item-card">
                  <div class="par-item-head">
                    <strong>Server &amp; Database</strong>
                    <span class="badge ${dbOk ? 'badge-success' : 'badge-danger'}">${dbOk ? 'Healthy ✓' : 'Error'}</span>
                  </div>
                  <div class="small-note">MongoDB: ${dbOk ? 'Connected' : (healthRes?.dbError || 'Disconnected')} &bull; Subjects: ${d.subjectsCount || 0} &bull; Questions: ${d.questionsCount || 0}</div>
                </div>
                <div class="par-item-card">
                  <div class="par-item-head">
                    <strong>Gemini AI Keys</strong>
                    <span class="badge ${keysHealthy > 0 && deadKeys === 0 ? 'badge-success' : (keysHealthy > 0 ? 'badge-warning' : 'badge-danger')}">${keysHealthy} Ready</span>
                  </div>
                  <div class="small-note">Healthy: ${d.healthyKeysCount || 0} • Cooldown: ${d.rateLimitedCount || 0} • Dead (403): ${deadKeys}</div>
                  ${deadKeys > 0 ? `<button type="button" class="btn btn-danger btn-sm" id="doc-clean-dead">Remove ${deadKeys} Dead Key(s)</button>` : ''}
                </div>
                <div class="par-item-card">
                  <div class="par-item-head">
                    <strong>iPad Push Alerts</strong>
                    <span class="badge ${pushDevices > 0 ? 'badge-success' : 'badge-warning'}">${pushDevices} Device(s)</span>
                  </div>
                  <div class="small-note">${d.lastPushAt ? `Last Push (${d.lastPushSlot || 'alert'}): ${new Date(d.lastPushAt).toLocaleString([], { timeStyle: 'short', dateStyle: 'short' })}` : 'Aaj abhi push nahi bheja gaya.'}</div>
                  <button type="button" class="btn btn-secondary btn-sm" id="doc-send-test-push">Send Test Alert</button>
                </div>
                <div class="par-item-card">
                  <div class="par-item-head">
                    <strong>NCERT Content &amp; Notes</strong>
                    <span class="badge badge-sky">${d.ncertUploadedCount || 0}/${d.chaptersCount || 0} PDFs</span>
                  </div>
                  <div class="small-note">AI Notes Cached: ${d.aiNotesCount || 0} &bull; Vocab Words: ${d.vocabCount || 0} &bull; PYQs: ${d.pyqCount || 0}/11</div>
                </div>
              </div>
            `;
            out.querySelector('#doc-clean-dead')?.addEventListener('click', async () => {
              const cleanRes = await global.ARApi.parentAction('remove_dead_gemini_keys', {});
              global.ARApp.showToast(`Removed ${cleanRes.removedCount || 0} dead key(s)!`, 'success');
              panel.querySelector('#par-run-doctor')?.click();
            });
            out.querySelector('#doc-send-test-push')?.addEventListener('click', async () => {
              const pRes = await global.ARApi.sendTestPush();
              global.ARApp.showToast(`Test alert sent to ${pRes.sent || 0} device(s)!`, 'success');
            });
          }
          global.ARApp.showToast('App Doctor health check complete!', 'success');
        } catch (err) {
          if (out) out.innerHTML = `<div class="notice-banner is-warning">${esc(err.message || 'Doctor check failed.')}</div>`;
          global.ARApp.showToast(err.message || 'Health check failed.', 'danger');
        } finally {
          if (btn) { btn.disabled = !navigator.onLine; btn.textContent = 'Run Full Health Check'; }
        }
      });

      panel.querySelector('#par-gemini-add-form')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const label = panel.querySelector('#par-gem-label')?.value.trim() || '';
        const keysText = panel.querySelector('#par-gem-keys')?.value.trim() || '';
        try {
          const res = await global.ARApi.parentAction('add_gemini_keys', { label, keysText });
          global.ARApp.showToast(`Added ${res.addedCount || 0} Gemini key(s)!`, 'success');
          rerenderParentPreservingScroll(container);
        } catch (err) {
          global.ARApp.showToast(err.message || 'Could not add keys.', 'danger');
        }
      });

      function bindRemoveGeminiKeyButtons() {
        panel.querySelectorAll('[data-rem-gkey]').forEach((btn) => {
          btn.addEventListener('click', async () => {
            try {
              await global.ARApi.parentAction('remove_gemini_key', { keyId: btn.getAttribute('data-rem-gkey') });
              global.ARApp.showToast('Key removed.', 'success');
              rerenderParentPreservingScroll(container);
            } catch (err) {
              global.ARApp.showToast(err.message || 'Could not remove key.', 'danger');
            }
          });
        });
      }
      bindRemoveGeminiKeyButtons();

      async function runPdfMigration(maxChunks = 2000) {
        const btnAll = panel.querySelector('#par-migrate-pdfs-btn');
        const btn25 = panel.querySelector('#par-migrate-25-pdfs-btn');
        const statusEl = panel.querySelector('#par-migrate-pdfs-status');
        if (btnAll) btnAll.disabled = true;
        if (btn25) btn25.disabled = true;
        let totalChunks = 0;
        try {
          for (let round = 0; round < 1200; round++) {
            if (totalChunks >= maxChunks) break;
            if (statusEl) statusEl.textContent = `Migrating chunk ${round + 1}... (${totalChunks} shifted so far)`;
            const res = await global.ARApi.parentAction('migrate_pdfs_to_pool', { chunkLimit: 1 });
            const movedNow = Number(res.migratedChunks || 0);
            totalChunks += movedNow;
            const remTotal = Number(res.remainingPrimaryChunks || 0) + Number(res.remainingPyqChunks || 0);
            if (statusEl) {
              statusEl.textContent = `Shifted ${totalChunks} chunks to ${res.targetSlot} • Remaining in primary: ${remTotal} chunks${res.droppedPrimaryCollection ? ' • Primary PDF collection dropped ✓' : ''}${res.stoppedOnTargetQuota ? ' • Extra DB full' : ''}`;
            }
            if (res.stoppedOnTargetQuota || remTotal === 0 || movedNow === 0) break;
          }
          await global.ARStorage.syncChaptersFromServer?.();
          global.ARApp.showToast(`Shifted ${totalChunks} PDF chunk(s) to extra DB!`, 'success');
        } catch (err) {
          if (statusEl) statusEl.textContent = `Migration error: ${err?.message || 'Failed'}`;
          global.ARApp.showToast(err?.message || 'Migration failed.', 'danger');
        } finally {
          if (btnAll) btnAll.disabled = !navigator.onLine;
          if (btn25) btn25.disabled = !navigator.onLine;
        }
      }
      panel.querySelector('#par-migrate-25-pdfs-btn')?.addEventListener('click', () => runPdfMigration(120));
      panel.querySelector('#par-migrate-pdfs-btn')?.addEventListener('click', () => runPdfMigration(2000));

      panel.querySelector('#par-gem-reset-cd')?.addEventListener('click', async () => {
        try {
          await global.ARApi.parentAction('reset_gemini_cooldowns', {});
          global.ARApp.showToast('Cooldowns reset.', 'success');
          rerenderParentPreservingScroll(container);
        } catch (err) {
          global.ARApp.showToast(err.message || 'Could not reset cooldowns.', 'danger');
        }
      });

      panel.querySelector('#par-gem-clean-dead')?.addEventListener('click', async () => {
        try {
          const res = await global.ARApi.parentAction('remove_dead_gemini_keys', {});
          global.ARApp.showToast(
            res.removedCount > 0
              ? `Removed ${res.removedCount} dead/403 key(s)!`
              : 'Koi permanent dead (403) key nahi mili (pehle Test Keys dabayein).',
            res.removedCount > 0 ? 'success' : 'info'
          );
          if (res.removedCount > 0) rerenderParentPreservingScroll(container);
        } catch (err) {
          global.ARApp.showToast(err.message || 'Could not clean keys.', 'danger');
        }
      });

      panel.querySelector('#par-gem-test-all')?.addEventListener('click', async () => {
        const btn = panel.querySelector('#par-gem-test-all');
        const box = panel.querySelector('#par-gem-test-results');
        if (btn) { btn.disabled = true; btn.textContent = 'Testing...'; }
        if (box) { box.classList.remove('hidden'); box.innerHTML = '<div class="notice-banner is-info">Testing saved Gemini keys...</div>'; }
        try {
          const res = await global.ARApi.parentAction('test_gemini_keys', {});
          const list = Array.isArray(res.results) ? res.results : [];
          if (Array.isArray(res.geminiKeys)) {
            const listEl = panel.querySelector('#par-gem-keys-list');
            const badgeEl = panel.querySelector('#par-gem-active-badge');
            if (listEl) { listEl.innerHTML = buildGeminiKeysListHtml(res.geminiKeys, esc); bindRemoveGeminiKeyButtons(); }
            if (badgeEl) badgeEl.textContent = `${res.geminiKeys.filter((k) => k.status !== 'rate_limited').length} Active / ${res.geminiKeys.length}`;
          }
          if (box) {
            box.innerHTML = `
              <div class="par-item-card card-sky">
                <strong style="color:var(--navy-900);">Health Check: ${res.healthyCount || 0} / ${res.totalTested || list.length} Healthy</strong>
                <div class="stack" style="gap:6px;">
                  ${list.map((r) => `
                    <div class="row-wrap" style="justify-content:space-between;gap:6px;">
                      <div><strong>${esc(r.label)}</strong> <code>${esc(r.maskedKey)}</code></div>
                      <span class="badge ${r.ok ? 'badge-success' : (r.transientError ? 'badge-warning' : 'badge-danger')}">${r.ok ? 'Healthy ✓' : esc((r.error || 'Error').slice(0, 45))}</span>
                    </div>
                  `).join('')}
                </div>
              </div>
            `;
          }
          global.ARApp.showToast(`Tested ${res.totalTested || list.length} keys: ${res.healthyCount || 0} healthy!`, (res.healthyCount || 0) > 0 ? 'success' : 'warning');
        } catch (err) {
          if (box) box.innerHTML = `<div class="notice-banner is-warning">${esc(err.message || 'Could not test keys.')}</div>`;
          global.ARApp.showToast(err.message || 'Key test failed.', 'danger');
        } finally {
          if (btn) { btn.disabled = !navigator.onLine; btn.textContent = 'Test Keys'; }
        }
      });

      if (settingsSubView === 'alerts') {
        const badgeEl = panel.querySelector('#par-push-devices-badge');
        const tickBtn = panel.querySelector('#par-push-tick');
        const testBtn = panel.querySelector('#par-push-test');
        const feedbackEl = panel.querySelector('#par-push-feedback');
        if (navigator.onLine && badgeEl) {
          global.ARApi.getPushStatus().then((st) => {
            const cnt = Number(st?.subscribedDevices) || 0;
            badgeEl.className = `badge ${cnt > 0 ? 'badge-success' : 'badge-warning'}`;
            badgeEl.textContent = cnt > 0 ? `${cnt} Device(s)` : 'No Device';
          }).catch(() => { badgeEl.textContent = 'Offline'; });
        }
        tickBtn?.addEventListener('click', async () => {
          tickBtn.disabled = true;
          try {
            const res = await global.ARApi.triggerPushTick();
            if (feedbackEl) {
              feedbackEl.textContent = res.sent > 0
                ? `Sent reminder for "${res.slot}" to ${res.sent} device(s).`
                : `Checked (${res.slot || 'off-hours'}): ${res.skipped || 'no alert needed'}.`;
            }
            global.ARApp.showToast(res.sent > 0 ? 'Reminder sent!' : `Checked: ${res.skipped || 'No reminder needed'}`, res.sent > 0 ? 'success' : 'info');
          } catch (err) {
            global.ARApp.showToast(err.message || 'Check failed.', 'danger');
          } finally {
            tickBtn.disabled = !navigator.onLine;
          }
        });
        testBtn?.addEventListener('click', async () => {
          testBtn.disabled = true;
          try {
            const res = await global.ARApi.sendTestPush();
            if (feedbackEl) feedbackEl.textContent = `Test alert delivered to ${res.sent || 0} device(s).`;
            global.ARApp.showToast(`Sent to ${res.sent || 0} device(s)!`, 'success');
          } catch (err) {
            if (feedbackEl) feedbackEl.textContent = err.message || 'Failed.';
            global.ARApp.showToast(err.message || 'Test alert failed.', 'warning');
          } finally {
            testBtn.disabled = !navigator.onLine;
          }
        });
        panel.querySelectorAll('[data-quick-push]').forEach((btn) => {
          btn.addEventListener('click', async () => {
            const msgBody = btn.getAttribute('data-quick-push');
            if (!msgBody) return;
            btn.disabled = true;
            try {
              const res = await global.ARApi.parentAction('send_custom_push', { title: 'Parent Message — ALI RAJA', body: msgBody });
              if (feedbackEl) feedbackEl.textContent = `Sent: "${msgBody}"`;
              global.ARApp.showToast(res.noPushDevice ? 'Alert saved for Ali app ✓' : 'Alert sent to Ali iPad ✓', 'success');
            } catch (err) {
              global.ARApp.showToast(err.message || 'Alert failed.', 'warning');
            } finally {
              btn.disabled = !navigator.onLine;
            }
          });
        });

        panel.querySelector('#par-custom-push-form')?.addEventListener('submit', async (ev) => {
          ev.preventDefault();
          const sendBtn = panel.querySelector('#par-cp-send');
          const title = panel.querySelector('#par-cp-title')?.value.trim() || 'Parent Reminder — ALI RAJA';
          const body = panel.querySelector('#par-cp-body')?.value.trim() || '';
          if (!body) return;
          if (sendBtn) sendBtn.disabled = true;
          try {
            const res = await global.ARApi.parentAction('send_custom_push', { title, body });
            if (res.noPushDevice) {
              if (feedbackEl) feedbackEl.textContent = 'Message saved! Ali ke app me likh ke aur bol ke alert dikhega (lock-screen push ke liye Ali ki Profile me iPad Alerts ON karein).';
              global.ARApp.showToast('Alert saved — Ali ke app me likha aur bola jaayega!', 'success');
            } else {
              if (feedbackEl) feedbackEl.textContent = `Alert sent to ${res.sent || 0} device(s) — Ali ke device par notification likha aur voice me bola jaayega!`;
              global.ARApp.showToast(`Alert sent (${res.sent || 0} device) — written + voice!`, 'success');
            }
            if (panel.querySelector('#par-cp-body')) panel.querySelector('#par-cp-body').value = '';
          } catch (err) {
            if (feedbackEl) feedbackEl.textContent = err.message || 'Failed.';
            global.ARApp.showToast(err.message || 'Custom alert failed.', 'warning');
          } finally {
            if (sendBtn) sendBtn.disabled = !navigator.onLine;
          }
        });

        panel.querySelector('#par-alerts-vc-btn')?.addEventListener('click', () => {
          global.ARVc?.startParentCall?.();
        });

        const loadVcMeta = async () => {
          const turnBadge = panel.querySelector('#par-turn-badge');
          const histHost = panel.querySelector('#par-vc-history-host');
          if (!navigator.onLine || !global.ARApi?.getVcState) return;
          try {
            const vcRes = await global.ARApi.getVcState();
            if (turnBadge) {
              turnBadge.className = `badge ${vcRes.turnConfigured ? 'badge-success' : 'badge-sky'}`;
              turnBadge.textContent = vcRes.turnConfigured ? 'TURN Relay Active ✓' : 'STUN Ready (TURN Optional)';
            }
            if (vcRes.turnSummary) {
              const uEl = panel.querySelector('#par-turn-url');
              const usrEl = panel.querySelector('#par-turn-user');
              if (uEl && !uEl.value) uEl.value = vcRes.turnSummary.urls || '';
              if (usrEl && !usrEl.value) usrEl.value = vcRes.turnSummary.username || '';
            }
            if (histHost) {
              const list = Array.isArray(vcRes.history) ? vcRes.history : [];
              histHost.innerHTML = list.length === 0
                ? 'Abhi koi video call history nahi hai.'
                : `
                  <strong style="color:var(--navy-900);display:block;margin-bottom:6px;">Recent Video Calls (${list.length})</strong>
                  <div class="par-item-grid">
                    ${list.slice(0, 8).map((c) => `
                      <div class="par-item-card" style="padding:8px 10px;">
                        <div class="row-wrap" style="justify-content:space-between;">
                          <span class="badge ${c.status === 'answered' ? 'badge-success' : 'badge-warning'}">${c.status === 'answered' ? `Answered (${c.durationSec}s)` : 'Missed'}</span>
                          <span class="small-note">${new Date(c.startedAt).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })}</span>
                        </div>
                      </div>
                    `).join('')}
                  </div>
                `;
            }
          } catch (_e) {}
        };
        loadVcMeta();

        panel.querySelector('#par-turn-form')?.addEventListener('submit', async (ev) => {
          ev.preventDefault();
          const urls = panel.querySelector('#par-turn-url')?.value.trim() || '';
          const username = panel.querySelector('#par-turn-user')?.value.trim() || '';
          const credential = panel.querySelector('#par-turn-cred')?.value.trim() || '';
          try {
            await global.ARApi.saveVcTurnConfig({ urls, username, credential });
            global.ARApp.showToast('TURN relay config saved ✓', 'success');
            loadVcMeta();
          } catch (err) {
            global.ARApp.showToast(err.message || 'Could not save TURN config.', 'danger');
          }
        });

        panel.querySelector('#par-turn-clear')?.addEventListener('click', async () => {
          try {
            await global.ARApi.saveVcTurnConfig({ clear: true });
            if (panel.querySelector('#par-turn-url')) panel.querySelector('#par-turn-url').value = '';
            if (panel.querySelector('#par-turn-user')) panel.querySelector('#par-turn-user').value = '';
            if (panel.querySelector('#par-turn-cred')) panel.querySelector('#par-turn-cred').value = '';
            global.ARApp.showToast('TURN cleared — using default STUN.', 'info');
            loadVcMeta();
          } catch (err) {
            global.ARApp.showToast(err.message || 'Could not clear TURN.', 'warning');
          }
        });
      }
    }

    switchParentTab(activeTab, {
      preserveScrollY: renderOptions?.preserveScrollY,
      openAccIndices: renderOptions?.openAccIndices,
      skipSync: true
    });
    startParentLiveSync(container);
  }

  function openVcTurnSetup() {
    global._parentActiveTab = 'settings';
    global._parentSettingsSub = 'alerts';
    const host = activeParentContainer || document.getElementById('main-content');
    if (!host) return;
    renderParentDashboard(host).then(() => {
      setTimeout(() => {
        document.getElementById('par-vc-settings-card')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        document.getElementById('par-turn-url')?.focus();
      }, 120);
    });
  }

  global.ARParent = { renderParentDashboard, openVcTurnSetup };
})(window);
