/* =========================================================
   ALI RAJA | parent.js
   Protected Parent Portal (role === 'parent' only):
   - Categorized into 5 fast tabs so only active view renders:
     1. Today & Overview (Today's chapter/question/time breakdown)
     2. Exams, History & Locks (Mocks, Daily 100Q, Chapter Tests + Inspector)
     3. Syllabus, PDFs & Videos (YouTube, NCERT PDFs, Bulk Upload, Covers)
     4. PYQ Papers (2016–2026 3D Shelf)
     5. Targets, Keys & Alerts (Study Goals, Passwords, Gemini Keys, iPad Push)
   ========================================================= */

(function (global) {
  'use strict';

  const LETTERS = ['A', 'B', 'C', 'D'];

  function buildGeminiKeysListHtml(geminiKeys, esc) {
    if (!Array.isArray(geminiKeys) || geminiKeys.length === 0) {
      return '<p class="small-note" style="margin:0;">No extra parent Gemini keys added yet. Add backup keys above so AI never stops on quota limits.</p>';
    }
    return `
      <div class="stack" style="gap:8px;">
        ${geminiKeys.map((k) => {
          const badgeCls = k.status === 'rate_limited' ? 'badge-danger' : (k.status === 'warning' ? 'badge-warning' : 'badge-success');
          const badgeLabel = k.status === 'rate_limited' ? 'Limit Reached (Cooldown)' : (k.status === 'warning' ? 'Warning' : 'Active');
          return `
            <div class="card card-compact" style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
              <div>
                <div class="row-wrap" style="gap:8px;">
                  <strong>${esc(k.label)}</strong>
                  <code>${esc(k.maskedKey)}</code>
                  <span class="badge ${badgeCls}">${badgeLabel}</span>
                </div>
                ${k.lastError ? `<div class="small-note" style="color:var(--danger-text);margin-top:4px;">Last error: ${esc(k.lastError)}</div>` : ''}
              </div>
              <button type="button" class="btn btn-danger btn-sm" data-rem-gkey="${esc(k.id)}">Remove</button>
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

    // 1. Timed Exams submitted on targetDateKey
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

    // 2. Untimed practice attempts recorded on targetDateKey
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

    // Chapter summary aggregation + Speed/Guessing radar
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
      if (filtered.length === 0) {
        return '<p class="small-note">No questions match this filter.</p>';
      }
      return filtered.slice(0, 100).map((it) => {
        const q = it.questionSnapshot || {};
        const attempted = it.selectedIndex !== null && it.selectedIndex !== undefined;
        const statusBadge = !attempted
          ? '<span class="badge badge-neutral">Skipped</span>'
          : (it.isCorrect ? '<span class="badge badge-success">Right ✓</span>' : '<span class="badge badge-danger">Wrong ✗</span>');
        const spent = Number(it.timeSpentSec || 0);
        return `
          <div class="card card-compact" style="margin-bottom:8px;">
            <div class="row-wrap" style="justify-content:space-between;margin-bottom:6px;gap:6px;">
              <div class="row-wrap" style="gap:6px;">
                <span class="badge badge-navy">Q${it.number || ''}</span>
                ${statusBadge}
                <span class="badge ${spent > 70 ? 'badge-warning' : 'badge-neutral'}">${spent}s</span>
                <span class="small-note">${esc(it.difficulty || q.difficulty || 'Moderate')}</span>
              </div>
              <span class="small-note">${esc(it.topic || '')}</span>
            </div>
            <div style="font-weight:700;color:var(--navy-900);margin-bottom:6px;">${esc(q.question || `(Question ID: ${it.questionId})`)}</div>
            <div class="small-note">
              Ali&rsquo;s Answer: <strong>${attempted ? `${LETTERS[it.selectedIndex]}. ${esc(q.options?.[it.selectedIndex] || '')}` : 'Not attempted'}</strong><br>
              Correct Answer: <strong style="color:var(--success-text);">${LETTERS[it.correctIndex]}. ${esc(q.options?.[it.correctIndex] || '')}</strong>
            </div>
          </div>
        `;
      }).join('');
    }

    const dlg = global.ARApp.openCustomDialog(
      `${esc(exam.title || 'Examination Report')} (${exam.correctCount || 0}/${exam.totalQuestions || items.length})`,
      `
        <div class="stack" style="gap:10px;">
          <div class="row-wrap" style="justify-content:space-between;gap:8px;padding:10px;background:var(--sky-50);border-radius:10px;">
            <div class="small-note">
              <strong>Date:</strong> ${new Date(exam.submittedAt).toLocaleString()} •
              <strong>Score:</strong> ${exam.score}/${exam.maxScore} (${exam.percentage}%) •
              <strong>Accuracy:</strong> ${exam.accuracy}% •
              <strong>Time:</strong> ${global.ARTimer.formatHumanDuration(exam.timeUsedSec || 0)}
            </div>
          </div>
          <div class="row-wrap" style="gap:6px;">
            <button type="button" class="filter-chip active" data-par-insp-f="all">All (${items.length})</button>
            <button type="button" class="filter-chip" data-par-insp-f="wrong">Wrong (${exam.incorrectCount || 0})</button>
            <button type="button" class="filter-chip" data-par-insp-f="skipped">Skipped (${exam.unattemptedCount || 0})</button>
            <button type="button" class="filter-chip" data-par-insp-f="slow">Slow &gt;70s</button>
          </div>
          <div id="par-insp-list" style="max-height:58vh;overflow-y:auto;">${renderItemsList()}</div>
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

  async function renderParentDashboard(container) {
    if (!global.ARAuth.isParent()) {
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
      geminiLocks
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
      global.ARStorage.getGeminiLocks ? global.ARStorage.getGeminiLocks() : {}
    ]);

    const pyqYears = global.ARApp?.PYQ_YEARS || [2016, 2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026];
    const pyqByYear = new Map((pyqPapersList || []).map((p) => [Number(p.year), p]));
    const selectedPyqYear = Number(global._parentPyqYear) >= 2016 && Number(global._parentPyqYear) <= 2026 ? Number(global._parentPyqYear) : 2026;

    let serverMeta = {
      sessions: [],
      studyPlan: null,
      tomorrowPlan: null,
      studentSettings: null,
      disciplineLog: { todayWakeup: null, recentWakeups: [], heartbeat: null, pushLog: {} },
      assignedTests: [],
      recentAiLogs: [],
      geminiKeys: [],
      envGeminiKeyConfigured: false
    };
    if (navigator.onLine) {
      try {
        serverMeta = await global.ARApi.getParentOverview();
      } catch (_err) {}
    }
    const effectiveSettings = serverMeta.studentSettings ? { ...settings, ...serverMeta.studentSettings } : settings;

    const allChapterEntries = subjects.flatMap((s) => (s.chapters || []).map((c) => ({
      ...c,
      subjectName: s.shortName || s.name
    })));
    const subjectMap = new Map(subjects.map((s) => [s.id, s]));
    const chapterMap = new Map(allChapterEntries.map((c) => [c.id, c]));
    const questionMap = new Map(questions.map((q) => [q.id, q]));

    const selectedMediaChapterId = global._parentMediaChapterId && allChapterEntries.some((c) => c.id === global._parentMediaChapterId)
      ? global._parentMediaChapterId
      : (allChapterEntries[0]?.id || '');

    const esc = global.ARAnalytics.escapeHtml;
    const summary = global.ARAnalytics.computeDashboardSummary({
      subjects, questions, attempts, mockExams, studyLogs, mistakes, settings, chapterStates, chapterTests, dailyChapterExams
    });
    const dailyMission = global.ARSchedule?.getDailyFourChapterMission
      ? await global.ARSchedule.getDailyFourChapterMission(subjects, summary.chapterStats)
      : null;

    const allExams = [...mockExams, ...dailyChapterExams, ...chapterTests]
      .sort((a, b) => (b.submittedAt || 0) - (a.submittedAt || 0));

    const last7 = [];
    let weeklyQuestions = 0;
    let weeklySeconds = 0;
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const key = global.ARStorage.todayKey(d);
      const found = studyLogs.find((l) => l.dateKey === key) || { questionsPracticed: 0, seconds: 0, mockTestsCompleted: 0 };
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
    const missingVidChs = allChapterEntries.filter((c) => !Array.isArray(c.youtubeVideos) || c.youtubeVideos.length < 3).length;

    const validTabs = new Set(['overview', 'history', 'media', 'pyq', 'settings']);
    let activeTab = validTabs.has(global._parentActiveTab) ? global._parentActiveTab : 'overview';
    let selectedReportDateKey = global._parentReportDateKey || global.ARStorage.todayKey();
    let historyFilter = 'all';

    const ctx = {
      settings,
      subjects,
      questions,
      attempts,
      mockExams,
      chapterTests,
      dailyChapterExams,
      allExams,
      studyLogs,
      mistakes,
      chapterStates,
      allChapterEntries,
      subjectMap,
      chapterMap,
      questionMap,
      summary,
      dailyMission,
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
      selectedMediaChapterId,
      activeLocks
    };

    container.innerHTML = `
      <div class="page-header">
        <div>
          <span class="badge badge-navy">Parent Monitoring &amp; Control Portal</span>
          <h1 class="page-title" style="margin-top:6px;">${esc(settings.studentName)} — Study Report</h1>
          <p class="page-subtitle">Categorized controls &amp; live question-by-question progress. Last login: ${serverMeta.student?.lastLoginAt ? new Date(serverMeta.student.lastLoginAt).toLocaleString() : '—'}</p>
        </div>
        <div class="row-wrap par-no-print">
          <button type="button" class="btn btn-primary btn-sm" id="par-print-report">Print / PDF</button>
          <button type="button" class="btn btn-secondary btn-sm" id="par-refresh-btn">Refresh</button>
          <button type="button" class="btn btn-danger btn-sm" id="par-logout-btn">Sign Out</button>
        </div>
      </div>

      ${missingVidChs > 0 ? `
        <div class="notice-banner par-no-print" style="margin-bottom:14px;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;">
          <div>
            <strong>${missingVidChs} Chapter(s) Need YouTube Videos:</strong>
            <span>1-click mein saare missing chapters ke best 3 videos save karein.</span>
          </div>
          <button type="button" class="btn btn-primary btn-sm" id="par-banner-autofill-all" ${!navigator.onLine ? 'disabled' : ''}>
            Auto-Fill Videos (${missingVidChs} Ch)
          </button>
        </div>
      ` : ''}

      <div class="grid-4" style="margin-bottom:16px;">
        <div class="stat-tile">
          <div class="stat-label">Syllabus Done</div>
          <div class="stat-val">${summary.chaptersCompleted}/${summary.totalChapters}</div>
          <div class="stat-hint">${summary.overallPrepPct}% overall</div>
        </div>
        <div class="stat-tile">
          <div class="stat-label">Time Spent</div>
          <div class="stat-val">${global.ARTimer.formatHumanDuration(summary.totalStudyMinutes * 60)}</div>
          <div class="stat-hint">Today: ${summary.todayMinutes}m • 7d: ${global.ARTimer.formatHumanDuration(weeklySeconds)}</div>
        </div>
        <div class="stat-tile">
          <div class="stat-label">Questions Solved</div>
          <div class="stat-val">${summary.totalQuestionsPracticed}</div>
          <div class="stat-hint">${summary.averageAccuracy}% accuracy • 7d: ${weeklyQuestions} Qs</div>
        </div>
        <div class="stat-tile">
          <div class="stat-label">Tests &amp; Locks</div>
          <div class="stat-val" style="font-size:1.1rem;">${allExams.length} Tests</div>
          <div class="stat-hint">${activeLocks.length} locked &bull; ${summary.totalMistakes} mistakes</div>
        </div>
      </div>

      <div class="chapter-tabs par-no-print" role="tablist" aria-label="Parent Portal Categories" style="margin-bottom:16px;">
        <button type="button" class="chapter-tab-btn" data-par-tab="overview">1. Today &amp; Overview</button>
        <button type="button" class="chapter-tab-btn" data-par-tab="history">2. Exam History (${allExams.length})</button>
        <button type="button" class="chapter-tab-btn" data-par-tab="media">3. Syllabus, PDFs &amp; Videos</button>
        <button type="button" class="chapter-tab-btn" data-par-tab="pyq">4. PYQ Papers (${pyqByYear.size}/11)</button>
        <button type="button" class="chapter-tab-btn" data-par-tab="settings">5. Targets, Keys &amp; Alerts</button>
      </div>

      <div id="par-tab-panel"></div>
    `;

    container.querySelector('#par-print-report')?.addEventListener('click', () => global.print());
    container.querySelector('#par-refresh-btn')?.addEventListener('click', async () => {
      await global.ARStorage.hydrateFromServer();
      renderParentDashboard(container);
    });
    container.querySelector('#par-logout-btn')?.addEventListener('click', async () => {
      await global.ARAuth.logout();
      global.ARApp.restartApp();
    });

    function switchParentTab(nextTab) {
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
    }

    container.querySelectorAll('[data-par-tab]').forEach((btn) => {
      btn.addEventListener('click', () => switchParentTab(btn.getAttribute('data-par-tab')));
    });

    container.querySelector('#par-banner-autofill-all')?.addEventListener('click', () => {
      switchParentTab('media');
      setTimeout(() => {
        const bulkBtn = container.querySelector('#par-yt-autofill-all');
        if (bulkBtn) {
          container.querySelector('#par-yt-bulk-wrap')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
          bulkBtn.click();
        }
      }, 40);
    });

    // =====================================================
    // TAB 1: Today's Question/Time Report + Overview
    // =====================================================
    function renderOverviewTab(panel) {
      const report = buildDateQuestionReport({
        targetDateKey: selectedReportDateKey,
        attempts,
        allExams,
        chapterMap,
        subjectMap,
        questionMap
      });
      let qFilterStatus = 'all';
      let qFilterChapter = 'all';
      let visibleLimit = 25;

      panel.innerHTML = `
        <div class="stack" style="gap:18px;">
          <div class="card card-sky">
            <div class="row-wrap" style="justify-content:space-between;align-items:flex-end;gap:10px;margin-bottom:12px;">
              <div>
                <h2 class="section-heading" style="margin:0;">Daily Question-by-Question Study Report</h2>
                <p class="small-note" style="margin:4px 0 0;">
                  Dekhein Ali ne aaj kis chapter mein kitne question sahi/galat kiye, kaunsa question tha, aur har question par kitna time liya.
                </p>
              </div>
              <div class="row-wrap" style="gap:8px;align-items:center;">
                <button type="button" class="btn btn-primary btn-sm" id="par-ai-report-btn" ${!navigator.onLine ? 'disabled' : ''}>
                  &#10024; AI Summary &amp; WhatsApp
                </button>
                <select id="par-day-select" class="select" style="min-width:190px;background:var(--white);">
                  ${[...last7].reverse().map((d) => `
                    <option value="${esc(d.dateKey)}" ${d.dateKey === selectedReportDateKey ? 'selected' : ''}>${esc(d.dayLabel)}</option>
                  `).join('')}
                </select>
              </div>
            </div>
            <div id="par-ai-report-box" class="hidden" style="margin-bottom:14px;"></div>

            <div class="grid-4" style="gap:10px;margin-bottom:10px;">
              <div class="stat-tile"><div class="stat-label">Questions Solved</div><div class="stat-val">${report.totalQuestions}</div></div>
              <div class="stat-tile"><div class="stat-label">Right / Wrong</div><div class="stat-val"><span style="color:var(--success-text);">${report.totalCorrect}</span> / <span style="color:var(--danger-text);">${report.totalWrong}</span></div><div class="stat-hint">${report.totalSkipped} skipped</div></div>
              <div class="stat-tile"><div class="stat-label">Accuracy</div><div class="stat-val">${report.accuracy}%</div></div>
              <div class="stat-tile"><div class="stat-label">Total Question Time</div><div class="stat-val">${global.ARTimer.formatHumanDuration(report.totalSec)}</div></div>
            </div>

            ${report.totalQuestions > 0 ? `
              <div class="card card-compact" style="background:var(--white);margin-bottom:12px;">
                <div class="row-wrap" style="justify-content:space-between;align-items:center;gap:8px;">
                  <strong style="font-size:0.88rem;color:var(--navy-900);">Study Behavior Radar (Guessing vs Concept Speed)</strong>
                  <div class="row-wrap" style="gap:6px;">
                    <span class="badge ${report.fastWrongCount > 0 ? 'badge-danger' : 'badge-success'}">&#9889; Fast Guess (&lt;15s Wrong): ${report.fastWrongCount}</span>
                    <span class="badge ${report.slowWrongCount > 0 ? 'badge-warning' : 'badge-neutral'}">&#128034; Slow Concept (&gt;70s Wrong): ${report.slowWrongCount}</span>
                    <span class="badge badge-sky">&#9201; Slow Right (&gt;70s): ${report.slowRightCount}</span>
                  </div>
                </div>
              </div>
            ` : ''}

            ${(() => {
              const tmIds = Array.isArray(serverMeta.tomorrowPlan?.targetChapterIds) ? serverMeta.tomorrowPlan.targetChapterIds : [];
              const tmSet = new Set(tmIds);
              const weakTodayIds = report.chapterRows
                .filter((c) => c.chapterId && (c.correct + c.wrong) > 0 && Math.round((c.correct / (c.correct + c.wrong)) * 100) < 75 && !tmSet.has(c.chapterId))
                .map((c) => c.chapterId);
              return `
                ${tmIds.length > 0 ? `
                  <div class="card card-compact" style="background:var(--white);margin-bottom:12px;border-left:4px solid var(--navy-900);">
                    <div class="row-wrap" style="justify-content:space-between;margin-bottom:6px;">
                      <strong style="color:var(--navy-900);">&#128197; Kal ke liye Assigned Chapters (${tmIds.length}/8):</strong>
                      ${serverMeta.tomorrowPlan?.focusNote ? `<span class="small-note">${esc(serverMeta.tomorrowPlan.focusNote)}</span>` : ''}
                    </div>
                    <div class="row-wrap" style="gap:6px;">
                      ${tmIds.map((id) => {
                        const ch = chapterMap.get(id);
                        return `
                          <span class="badge badge-navy" style="display:inline-flex;align-items:center;gap:6px;">
                            ${esc(ch ? `${ch.subjectName}: ${ch.title}` : id)}
                            <button type="button" data-rem-tm="${esc(id)}" style="background:none;border:none;color:#fff;cursor:pointer;font-weight:800;padding:0;" title="Remove from tomorrow">&times;</button>
                          </span>
                        `;
                      }).join('')}
                    </div>
                  </div>
                ` : ''}

                ${report.chapterRows.length > 0 ? `
                  <div class="row-wrap" style="justify-content:space-between;align-items:center;margin:0 0 8px;gap:8px;">
                    <h3 style="margin:0;font-size:0.95rem;color:var(--navy-900);">Chapters Studied (${report.chapterRows.length})</h3>
                    ${weakTodayIds.length > 0 ? `
                      <button type="button" class="btn btn-warning btn-sm" id="par-assign-weak-tm" ${!navigator.onLine ? 'disabled' : ''}>
                        Assign All Weak (&lt;75%) for Tomorrow (${weakTodayIds.length}) &rarr;
                      </button>
                    ` : ''}
                  </div>
                  <div class="table-wrap" style="background:var(--white);margin-bottom:14px;">
                    <table class="data-table">
                      <thead><tr><th>Chapter</th><th>Total Qs</th><th>Right ✓</th><th>Wrong ✗</th><th>Skipped</th><th>Time Taken</th><th>Accuracy</th><th>Tomorrow</th></tr></thead>
                      <tbody>
                        ${report.chapterRows.map((c) => {
                          const att = c.correct + c.wrong;
                          const acc = att > 0 ? Math.round((c.correct / att) * 100) : 0;
                          const isWeak = att > 0 && acc < 75;
                          const isQueuedTm = Boolean(c.chapterId && tmSet.has(c.chapterId));
                          return `
                            <tr>
                              <td><strong>${esc(c.chapterTitle)}</strong><div class="small-note">${esc(c.subjectName)}</div></td>
                              <td><strong>${c.total}</strong></td>
                              <td style="color:var(--success-text);font-weight:700;">${c.correct}</td>
                              <td style="color:var(--danger-text);font-weight:700;">${c.wrong}</td>
                              <td>${c.skipped}</td>
                              <td>${global.ARTimer.formatHumanDuration(c.timeSec)}</td>
                              <td><span class="badge ${acc >= 75 ? 'badge-success' : (acc >= 50 ? 'badge-warning' : 'badge-danger')}">${att > 0 ? `${acc}%` : '—'}</span></td>
                              <td>
                                ${c.chapterId ? `
                                  <button type="button" class="btn ${isQueuedTm ? 'btn-success' : (isWeak ? 'btn-warning' : 'btn-subtle')} btn-sm" data-tm-toggle="${esc(c.chapterId)}" data-tm-queued="${isQueuedTm}" ${!navigator.onLine ? 'disabled' : ''}>
                                    ${isQueuedTm ? '✓ Assigned Kal' : (isWeak ? '↻ Repeat Kal' : '+ Assign Kal')}
                                  </button>
                                ` : '<span class="small-note">—</span>'}
                              </td>
                            </tr>
                          `;
                        }).join('')}
                      </tbody>
                    </table>
                  </div>

                  <div class="row-wrap" style="justify-content:space-between;align-items:center;gap:8px;margin-bottom:10px;">
                    <div class="row-wrap" style="gap:6px;">
                      <button type="button" class="filter-chip active" data-par-qf="all">All (${report.totalQuestions})</button>
                      <button type="button" class="filter-chip" data-par-qf="wrong">Wrong (${report.totalWrong})</button>
                      <button type="button" class="filter-chip" data-par-qf="fast">Fast Guess &lt;15s (${report.fastWrongCount})</button>
                      <button type="button" class="filter-chip" data-par-qf="right">Right (${report.totalCorrect})</button>
                      <button type="button" class="filter-chip" data-par-qf="slow">Slow &gt;70s</button>
                    </div>
                    <select id="par-qch-filter" class="select" style="max-width:260px;background:var(--white);">
                      <option value="all">All Chapters</option>
                      ${report.chapterRows.map((c) => `<option value="${esc(c.chapterId || c.chapterTitle)}">${esc(c.subjectName)}: ${esc(c.chapterTitle)} (${c.total})</option>`).join('')}
                    </select>
                  </div>
                  <div id="par-day-q-list" class="stack" style="gap:8px;"></div>
                ` : '<div class="notice-banner is-info">Is din Ali ne abhi tak koi question solve nahi kiya hai.</div>'}
              `;
            })()}
          </div>

            ${(() => {
              const disc = serverMeta.disciplineLog || {};
              const tw = disc.todayWakeup;
              const hb = disc.heartbeat;
              const hbMins = hb?.activeAt ? Math.max(0, Math.round((Date.now() - hb.activeAt) / 60000)) : null;
              const pushEntries = Object.entries(disc.pushLog || {});
              const ttWake = effectiveSettings?.timetableConfig?.wakeupStart || '08:00';
              return `
                <div class="card">
                  <div class="row-wrap" style="justify-content:space-between;margin-bottom:10px;gap:8px;">
                    <div>
                      <h2 class="section-heading" style="margin:0;">Wake-Up (${esc(ttWake)}) &amp; Timetable Discipline Log</h2>
                      <p class="small-note" style="margin:4px 0 0;">Subah alarm acknowledgment, live active study heartbeat, aur aaj bheje gaye push reminders.</p>
                    </div>
                    <span class="badge ${tw?.acknowledgedAt ? 'badge-success' : 'badge-warning'}">
                      ${tw?.acknowledgedAt ? `Woke Up ✓ ${new Date(tw.acknowledgedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : 'Wake-Up Pending'}
                    </span>
                  </div>
                  <div class="grid-3" style="gap:10px;">
                    <div class="card card-compact">
                      <div class="small-note">Live Active Study</div>
                      <strong>${hbMins !== null ? (hbMins <= 35 ? `Active (${hbMins}m ago)` : `Last seen ${hbMins}m ago`) : 'No heartbeat yet'}</strong>
                      <div class="small-note">${esc(hb?.chapterId ? (chapterMap.get(hb.chapterId)?.title || hb.chapterId) : 'Dashboard / Home')}</div>
                    </div>
                    <div class="card card-compact">
                      <div class="small-note">Alerts Sent Today (${pushEntries.length})</div>
                      <div class="row-wrap" style="gap:4px;margin-top:4px;">
                        ${pushEntries.length > 0
                          ? pushEntries.map(([slot, st]) => `<span class="badge badge-sky">${esc(slot)} (nag #${Number(st) + 1})</span>`).join('')
                          : '<span class="small-note">No nag alerts needed today ✓</span>'}
                      </div>
                    </div>
                    <div class="card card-compact">
                      <div class="small-note">Recent Wake-Ups (Last 7d)</div>
                      <div class="row-wrap" style="gap:4px;margin-top:4px;">
                        ${(disc.recentWakeups || []).length > 0
                          ? disc.recentWakeups.slice(0, 5).map((w) => `<span class="badge badge-success">${esc((w.dateKey || '').slice(5))}: ${new Date(w.acknowledgedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>`).join('')
                          : '<span class="small-note">No wake-up ack recorded yet</span>'}
                      </div>
                    </div>
                  </div>
                </div>
              `;
            })()}

          ${dailyMission ? `
            <div class="card card-sky">
              <div class="row-wrap" style="justify-content:space-between;margin-bottom:10px;">
                <div>
                  <h2 class="section-heading" style="margin:0;">Ali&rsquo;s Daily 4-Chapter Mission (${dailyMission.completedCount}/4 Completed Today)</h2>
                  <p class="small-note" style="margin:4px 0 0;">Sequential rollover: Maths (Old&rarr;New), Science (Old&rarr;New), SST (History&rarr;Geography&rarr;Civics&rarr;Exploring), English (Grammar&rarr;Supplementary).</p>
                </div>
                <span class="badge ${dailyMission.completedCount >= 4 ? 'badge-success' : 'badge-navy'}">${dailyMission.completedCount}/4 Done</span>
              </div>
              <div class="grid-2" style="gap:10px;">
                ${dailyMission.items.map((item) => `
                  <div class="card card-compact" style="display:flex;justify-content:space-between;align-items:center;gap:10px;">
                    <div>
                      <div class="small-note" style="font-weight:700;">${esc(item.label)} &bull; ${esc(item.chapter?.subjectName || '')} (${item.trackCompletedCount}/${item.trackTotalChapters})</div>
                      <strong style="color:var(--navy-900);">${esc(item.chapter?.title || '—')}</strong>
                      <div class="small-note">${item.completed ? 'All 5/5 sections done ✓' : `${item.sectionsCompletedCount}/5 done • Left: ${esc(item.missing.join(', '))}`}</div>
                    </div>
                    <span class="badge ${item.completed ? 'badge-success' : 'badge-warning'}">${item.completed ? 'Done ✓' : `${item.sectionsCompletedCount}/5`}</span>
                  </div>
                `).join('')}
              </div>
            </div>
          ` : ''}

          <div class="grid-2">
            <div class="card card-sky">
              <h2 class="section-heading">Weekly Study Activity (Last 7 Days)</h2>
              <div class="table-wrap" style="background:var(--white);">
                <table class="data-table">
                  <thead><tr><th>Day</th><th>Questions</th><th>Study Time</th><th>Mocks</th></tr></thead>
                  <tbody>
                    ${last7.map((d) => `
                      <tr>
                        <td>${esc(d.dayLabel)}</td>
                        <td><strong>${d.questionsPracticed}</strong></td>
                        <td>${global.ARTimer.formatHumanDuration(d.seconds)}</td>
                        <td>${d.mockTestsCompleted}</td>
                      </tr>
                    `).join('')}
                  </tbody>
                </table>
              </div>
            </div>

            <div class="card">
              <h2 class="section-heading">Subject Accuracy &amp; Weak Areas</h2>
              ${summary.totalQuestionsPracticed > 0
                ? global.ARAnalytics.renderBarList(subBarItems, 'percentage', 'name')
                : '<p class="small-note">No practice or exam attempts yet.</p>'}
              <div style="margin-top:14px;">
                <strong class="small-note">Weak Subjects (&lt;75%):</strong>
                <div class="row-wrap" style="margin-top:6px;gap:6px;">
                  ${weakSubjects.length ? weakSubjects.map((s) => `<span class="badge badge-warning">${esc(s.shortName)}: ${s.accuracy}%</span>`).join('') : '<span class="small-note">None flagged</span>'}
                </div>
              </div>
              <div style="margin-top:12px;">
                <strong class="small-note">Weak Chapters (&lt;75%):</strong>
                <div class="row-wrap" style="margin-top:6px;gap:6px;">
                  ${weakChapters.length ? weakChapters.slice(0, 6).map((c) => `<span class="badge badge-danger">${esc(c.title)} (${c.accuracy}%)</span>`).join('') : '<span class="small-note">None flagged</span>'}
                </div>
              </div>
            </div>
          </div>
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
              <div class="card card-compact" style="background:var(--white);">
                <div class="row-wrap" style="justify-content:space-between;gap:6px;margin-bottom:6px;">
                  <div class="row-wrap" style="gap:6px;">
                    <span class="badge badge-navy">#${i + 1}</span>
                    ${statusBadge}
                    <span class="badge ${e.timeSpentSec > 70 ? 'badge-warning' : 'badge-sky'}">&#9201; ${e.timeSpentSec}s</span>
                    <span class="badge badge-neutral">${esc(e.subjectName)} &bull; ${esc(e.chapterTitle)}</span>
                  </div>
                  <span class="small-note">${esc(e.source)} • ${new Date(e.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                </div>
                <div style="font-weight:700;color:var(--navy-900);margin-bottom:6px;">${esc(e.questionText)}</div>
                <div class="small-note">
                  Ali&rsquo;s Answer: <strong>${e.isAttempted ? `${LETTERS[e.selectedIndex]}. ${esc(e.options?.[e.selectedIndex] || '')}` : 'Not Answered'}</strong>
                  &nbsp;&bull;&nbsp;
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
          visibleLimit += 25;
          drawFilteredDayQuestions();
        });
      }

      drawFilteredDayQuestions();

      panel.querySelector('#par-day-select')?.addEventListener('change', (ev) => {
        selectedReportDateKey = ev.target.value;
        global._parentReportDateKey = selectedReportDateKey;
        renderOverviewTab(panel);
      });

      panel.querySelector('#par-ai-report-btn')?.addEventListener('click', async () => {
        const btn = panel.querySelector('#par-ai-report-btn');
        const box = panel.querySelector('#par-ai-report-box');
        if (!btn || !box) return;
        btn.disabled = true;
        btn.textContent = 'Generating AI Summary...';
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
            pendingMistakesCount: mistakes.filter((m) => !m.revised).length
          };
          const res = await global.ARApi.aiRequest({ action: 'parent_report_summary', statsSummary });
          const sum = res?.summary || {};
          box.classList.remove('hidden');
          box.innerHTML = `
            <div class="card card-compact" style="background:var(--white);border-left:4px solid var(--navy-900);">
              <div class="row-wrap" style="justify-content:space-between;align-items:center;margin-bottom:8px;">
                <strong style="color:var(--navy-900);">AI Mentor Brief (${esc(sum.model || 'Gemini')})</strong>
                <button type="button" class="btn btn-secondary btn-sm" id="par-wa-copy-btn">&#128203; Copy for WhatsApp</button>
              </div>
              ${sum.hindiSummary ? `<p style="margin:0 0 8px;"><strong>हिन्दी सारांश:</strong> ${esc(sum.hindiSummary)}</p>` : ''}
              ${sum.englishSummary ? `<p class="small-note" style="margin:0 0 8px;"><strong>English:</strong> ${esc(sum.englishSummary)}</p>` : ''}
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
          btn.innerHTML = '&#10024; AI Summary &amp; WhatsApp';
        }
      });

      const updateTomorrowChapters = async (chapterIds, mode, msg) => {
        try {
          const res = await global.ARApi.parentAction('assign_tomorrow', { chapterIds, mode });
          if (res?.tomorrowPlan) serverMeta.tomorrowPlan = res.tomorrowPlan;
          global.ARApp.showToast(msg, 'success');
          renderOverviewTab(panel);
        } catch (err) {
          global.ARApp.showToast(err.message || 'Could not update tomorrow plan.', 'danger');
        }
      };

      panel.querySelector('#par-assign-weak-tm')?.addEventListener('click', () => {
        const tmSet = new Set(serverMeta.tomorrowPlan?.targetChapterIds || []);
        const weakIds = report.chapterRows
          .filter((c) => c.chapterId && (c.correct + c.wrong) > 0 && Math.round((c.correct / (c.correct + c.wrong)) * 100) < 75 && !tmSet.has(c.chapterId))
          .map((c) => c.chapterId);
        if (weakIds.length === 0) return;
        updateTomorrowChapters(weakIds, 'append', `Assigned ${weakIds.length} weak chapter(s) for tomorrow!`);
      });

      panel.querySelectorAll('[data-tm-toggle]').forEach((btn) => {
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

      panel.querySelectorAll('[data-rem-tm]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const chId = btn.getAttribute('data-rem-tm');
          updateTomorrowChapters([chId], 'remove', 'Removed chapter from tomorrow.');
        });
      });
      panel.querySelectorAll('[data-par-qf]').forEach((btn) => {
        btn.addEventListener('click', () => {
          qFilterStatus = btn.getAttribute('data-par-qf') || 'all';
          visibleLimit = 25;
          panel.querySelectorAll('[data-par-qf]').forEach((b) => b.classList.toggle('active', b === btn));
          drawFilteredDayQuestions();
        });
      });
      panel.querySelector('#par-qch-filter')?.addEventListener('change', (ev) => {
        qFilterChapter = ev.target.value || 'all';
        visibleLimit = 25;
        drawFilteredDayQuestions();
      });
    }

    // =====================================================
    // TAB 2: Full Exam History & Active 100%-Mastery Locks
    // =====================================================
    function renderHistoryTab(panel) {
      const filteredExams = allExams.filter((ex) => {
        if (historyFilter === 'all') return true;
        return (ex.examType || 'chapter_test') === historyFilter;
      });
      const typeLabel = (t) => {
        if (t === 'mock_exam') return '<span class="badge badge-navy">Full Mock</span>';
        if (t === 'daily_chapter') return '<span class="badge badge-sky">Daily 100-Q</span>';
        if (t === 'chapter_test') return '<span class="badge badge-success">Chapter Test</span>';
        if (t === 'pyq_paper') return '<span class="badge badge-warning">PYQ Paper</span>';
        return '<span class="badge badge-neutral">Practice Exam</span>';
      };

      const pendingMistakesTop = [...(mistakes || [])]
        .filter((m) => !m.revised)
        .sort((a, b) => (b.wrongCount || 1) - (a.wrongCount || 1) || (b.lastAttemptAt || 0) - (a.lastAttemptAt || 0))
        .slice(0, 12);

      const assignedTestsList = Array.isArray(serverMeta.assignedTests) ? serverMeta.assignedTests : [];

      panel.innerHTML = `
        <div class="stack" style="gap:18px;">
          <div class="card card-sky">
            <h2 class="section-heading">Assign Special Test to Ali (Custom Chapters)</h2>
            <p class="small-note" style="margin-top:0;">
              Koi bhi weak chapters chun kar Ali ke Dashboard par direct test bhejein (10, 25 ya 50 Qs).
            </p>
            <form id="par-assign-test-form" class="form-grid" style="margin-bottom:14px;">
              <div class="form-field">
                <label class="form-label" for="pat-title">Test Title</label>
                <input id="pat-title" type="text" class="input" maxlength="100" placeholder="e.g. Maths & Science Revision Test" required>
              </div>
              <div class="form-field">
                <label class="form-label" for="pat-count">Questions</label>
                <select id="pat-count" class="select">
                  <option value="10">10 Questions (11m 40s)</option>
                  <option value="25" selected>25 Questions (29m 10s)</option>
                  <option value="50">50 Questions (58m 20s)</option>
                </select>
              </div>
              <div class="form-field">
                <label class="form-label" for="pat-diff">Difficulty</label>
                <select id="pat-diff" class="select">
                  <option value="Mixed" selected>Mixed (40E / 40M / 20H)</option>
                  <option value="Easy">Easy</option>
                  <option value="Moderate">Moderate</option>
                  <option value="Hard">Hard</option>
                </select>
              </div>
              <div class="form-field" style="justify-content:flex-end;">
                <label class="row-wrap" style="gap:8px;font-size:0.86rem;font-weight:600;padding-top:22px;">
                  <input type="checkbox" id="pat-mistakes-only">
                  Prioritize Ali&rsquo;s Pending Mistakes
                </label>
              </div>
              <div class="form-field form-field-full">
                <div class="row-wrap" style="justify-content:space-between;">
                  <label class="form-label" style="margin:0;">Select Chapters (1–8)</label>
                  <button type="button" class="btn btn-secondary btn-sm" id="pat-pick-weak">Auto-Pick Weak Chapters</button>
                </div>
                <div class="par-assign-box" style="margin-top:6px;">
                  ${allChapterEntries.map((c) => `
                    <label>
                      <input type="checkbox" data-pat-ch value="${esc(c.id)}">
                      <span><strong>${esc(c.subjectName)}:</strong> ${esc(c.title)}</span>
                    </label>
                  `).join('')}
                </div>
              </div>
              <div class="form-field form-field-full">
                <button type="submit" class="btn btn-primary btn-sm" ${!navigator.onLine ? 'disabled' : ''}>Assign Special Test to Ali</button>
              </div>
            </form>

            ${assignedTestsList.length > 0 ? `
              <h3 style="margin:0 0 8px;font-size:0.95rem;color:var(--navy-900);">Parent Assigned Tests (${assignedTestsList.length})</h3>
              <div class="stack" style="gap:8px;">
                ${assignedTestsList.map((t) => `
                  <div class="card card-compact" style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;background:var(--white);">
                    <div>
                      <strong>${esc(t.title)}</strong>
                      <div class="small-note">
                        ${t.questionCount} Qs • ${esc(t.difficultyMode)} •
                        ${t.status === 'completed'
                          ? `<strong style="color:var(--success-text);">Completed: ${t.lastScore}/${t.lastTotal} (${t.lastPercentage}%)</strong>`
                          : '<span style="color:var(--warning-text);font-weight:700;">Pending on Ali&rsquo;s Dashboard</span>'}
                      </div>
                    </div>
                    <button type="button" class="btn btn-danger btn-sm" data-pat-del="${esc(t.testId)}" ${!navigator.onLine ? 'disabled' : ''}>Remove</button>
                  </div>
                `).join('')}
              </div>
            ` : ''}
          </div>

          ${activeLocks.length > 0 ? `
            <div class="card" style="border-left:4px solid var(--warning-text);">
              <h2 class="section-heading">Active Gemini 100%-Mastery Locks (${activeLocks.length})</h2>
              <p class="small-note" style="margin-top:0;">Jab tak Ali current generated questions mein 100% sahi nahi karta, naya Gemini paper lock rahega. Parent chahe to manually unlock kar sakte hain:</p>
              <div class="grid-2" style="gap:10px;">
                ${activeLocks.map((lk) => {
                  const ch = chapterMap.get(lk.chapterId);
                  return `
                    <div class="card card-compact">
                      <div class="row-wrap" style="justify-content:space-between;gap:8px;">
                        <strong>${esc(ch?.title || lk.chapterId)}</strong>
                        <span class="badge badge-warning">${lk.examType === 'daily_chapter' ? 'Daily 100Q' : (lk.examType === 'chapter_test' ? 'Chapter Test' : 'AI Practice')}</span>
                      </div>
                      <div class="row-wrap" style="justify-content:space-between;align-items:center;margin-top:6px;gap:8px;">
                        <span class="small-note">
                          Last: <strong>${lk.lastCorrectCount}/${lk.totalQuestions}</strong> • Best: <strong>${lk.bestCorrectCount}/${lk.totalQuestions}</strong> • Tries: ${lk.attemptsOnPaper || 0}
                        </span>
                        <button type="button" class="btn btn-secondary btn-sm" data-par-unlock="${esc(lk.scope)}" ${!navigator.onLine ? 'disabled' : ''}>Unlock (Parent)</button>
                      </div>
                    </div>
                  `;
                }).join('')}
              </div>
            </div>
          ` : ''}

          <div class="card">
            <div class="row-wrap" style="justify-content:space-between;margin-bottom:12px;">
              <div>
                <h2 class="section-heading" style="margin:0;">Complete Examination History (${allExams.length})</h2>
                <p class="small-note" style="margin:4px 0 0;">Mock Tests, Daily 100-Q MCQ Exams, Chapter Tests &amp; PYQ Papers — kisi bhi test par click karke poora Q&amp;A + timing dekhein.</p>
              </div>
              <div class="row-wrap" style="gap:6px;">
                <button type="button" class="filter-chip ${historyFilter === 'all' ? 'active' : ''}" data-par-hf="all">All (${allExams.length})</button>
                <button type="button" class="filter-chip ${historyFilter === 'mock_exam' ? 'active' : ''}" data-par-hf="mock_exam">Mocks (${mockExams.length})</button>
                <button type="button" class="filter-chip ${historyFilter === 'daily_chapter' ? 'active' : ''}" data-par-hf="daily_chapter">Daily 100Q (${dailyChapterExams.length})</button>
                <button type="button" class="filter-chip ${historyFilter === 'chapter_test' ? 'active' : ''}" data-par-hf="chapter_test">Chapter Tests (${chapterTests.length})</button>
              </div>
            </div>

            ${filteredExams.length > 0 ? `
              <div class="table-wrap">
                <table class="data-table">
                  <thead><tr><th>Date</th><th>Type</th><th>Title</th><th>Score</th><th>Accuracy</th><th>Time</th><th>Inspect</th></tr></thead>
                  <tbody>
                    ${filteredExams.slice(0, 40).map((ex) => `
                      <tr>
                        <td>${new Date(ex.submittedAt).toLocaleString()}</td>
                        <td>${typeLabel(ex.examType)}</td>
                        <td><strong>${esc(ex.title)}</strong></td>
                        <td><strong>${ex.correctCount ?? ex.score}/${ex.totalQuestions ?? ex.maxScore} (${ex.percentage}%)</strong></td>
                        <td>${ex.accuracy}%</td>
                        <td>${global.ARTimer.formatHumanDuration(ex.timeUsedSec || 0)}</td>
                        <td><button type="button" class="btn btn-secondary btn-sm" data-par-inspect="${esc(ex.id || ex.attemptId)}">Questions &amp; Time</button></td>
                      </tr>
                    `).join('')}
                  </tbody>
                </table>
              </div>
            ` : '<p class="small-note" style="margin:0;">Is category mein koi completed test nahi hai.</p>'}
          </div>

          <div class="card">
            <div class="row-wrap" style="justify-content:space-between;margin-bottom:10px;">
              <div>
                <h2 class="section-heading" style="margin:0;">Top Pending Mistakes (${mistakes.filter((m) => !m.revised).length} Pending)</h2>
                <p class="small-note" style="margin:4px 0 0;">Sabse zyada baar galat hue questions — in chapters ko kal ke liye repeat karwa sakte hain.</p>
              </div>
            </div>
            ${pendingMistakesTop.length > 0 ? `
              <div class="stack" style="gap:8px;">
                ${pendingMistakesTop.map((m) => {
                  const ch = chapterMap.get(m.chapter);
                  return `
                    <div class="card card-compact">
                      <div class="row-wrap" style="justify-content:space-between;gap:6px;margin-bottom:4px;">
                        <div class="row-wrap" style="gap:6px;">
                          <span class="badge badge-danger">Wrong ${m.wrongCount || 1}x</span>
                          <span class="badge badge-navy">${esc(ch ? `${ch.subjectName}: ${ch.title}` : m.chapter)}</span>
                        </div>
                        <span class="small-note">${esc(m.topic || '')}</span>
                      </div>
                      <div style="font-weight:700;color:var(--navy-900);margin-bottom:4px;">${esc(m.question)}</div>
                      <div class="small-note">Correct: <strong style="color:var(--success-text);">${LETTERS[m.correctIndex]}. ${esc(m.options?.[m.correctIndex] || '')}</strong></div>
                    </div>
                  `;
                }).join('')}
              </div>
            ` : '<p class="small-note" style="margin:0;">No pending mistakes right now!</p>'}
          </div>
        </div>
      `;

      const patChecks = [...panel.querySelectorAll('[data-pat-ch]')];
      panel.querySelector('#pat-pick-weak')?.addEventListener('click', () => {
        const weakSet = new Set(weakChapters.slice(0, 6).map((c) => c.id));
        if (weakSet.size === 0) {
          global.ARApp.showToast('No weak chapters (<75%) detected right now.', 'info');
          return;
        }
        patChecks.forEach((c) => { c.checked = weakSet.has(c.value); });
      });

      panel.querySelector('#par-assign-test-form')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const chapterIds = patChecks.filter((c) => c.checked).map((c) => c.value).slice(0, 8);
        if (chapterIds.length === 0) {
          global.ARApp.showToast('Select at least 1 chapter for the special test.', 'warning');
          return;
        }
        try {
          const res = await global.ARApi.parentAction('assign_custom_test', {
            title: panel.querySelector('#pat-title')?.value.trim(),
            questionCount: Number(panel.querySelector('#pat-count')?.value || 25),
            difficultyMode: panel.querySelector('#pat-diff')?.value || 'Mixed',
            mistakesOnly: Boolean(panel.querySelector('#pat-mistakes-only')?.checked),
            chapterIds
          });
          if (res?.assignedTest) {
            serverMeta.assignedTests = [res.assignedTest, ...(serverMeta.assignedTests || [])];
          }
          global.ARApp.showToast('Special Test assigned to Ali! Visible on his Dashboard.', 'success');
          renderHistoryTab(panel);
        } catch (err) {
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
          const ok = await global.ARApp.confirmDialog('Unlock Gemini Lock?', 'Allow Ali to generate a fresh Gemini question paper for this chapter/mode before reaching 100%?', 'Unlock');
          if (!ok) return;
          btn.disabled = true;
          try {
            await global.ARApi.parentAction('unlock_gemini_lock', { scope });
            activeLocks = activeLocks.filter((l) => l.scope !== scope);
            if (geminiLocks && geminiLocks[scope]) geminiLocks[scope].locked = false;
            global.ARApp.showToast('Unlocked! Ali can now generate fresh Gemini questions.', 'success');
            renderHistoryTab(panel);
          } catch (err) {
            global.ARApp.showToast(err.message || 'Could not unlock.', 'danger');
            btn.disabled = !navigator.onLine;
          }
        });
      });

      panel.querySelectorAll('[data-par-hf]').forEach((btn) => {
        btn.addEventListener('click', () => {
          historyFilter = btn.getAttribute('data-par-hf') || 'all';
          renderHistoryTab(panel);
        });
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
    }

    // =====================================================
    // TAB 3: Syllabus, PDFs, Videos & Book Covers
    // =====================================================
    function renderMediaTab(panel) {
      panel.innerHTML = `
        <div class="stack" style="gap:18px;">
          <div class="card par-no-print" id="par-media-manager">
            <h2 class="section-heading">Chapter Videos (YouTube), NCERT PDF &amp; Pre-Generate</h2>
            <p class="small-note" style="margin-top:0;">
              Add up to <strong>3 YouTube video links</strong> per chapter, upload the chapter&rsquo;s <strong>NCERT PDF</strong>, leave a guidance note for Ali, or pre-generate AI Notes &amp; 25+ Vocabulary.
            </p>

            <div class="form-field" style="margin-bottom:12px;">
              <label class="form-label" for="par-media-ch">Select Chapter</label>
              <select id="par-media-ch" class="select">
                ${allChapterEntries.map((c) => {
                  const vCount = Array.isArray(c.youtubeVideos) ? c.youtubeVideos.length : 0;
                  const pdfTag = c.ncertPdf ? ' • PDF ✓' : '';
                  const vidTag = vCount > 0 ? ` • ${vCount} Video${vCount > 1 ? 's' : ''}` : '';
                  return `<option value="${esc(c.id)}" ${c.id === selectedMediaChapterId ? 'selected' : ''}>${esc(c.subjectName)} — ${esc(c.title)}${vidTag}${pdfTag}</option>`;
                }).join('')}
              </select>
            </div>

            <div class="card card-compact card-sky" style="margin-bottom:14px;">
              <label class="form-label" for="par-ch-note">Parent Guidance Note for Ali (shown inside this chapter)</label>
              <div class="row-wrap" style="gap:8px;align-items:center;">
                <input id="par-ch-note" type="text" maxlength="400" class="input" style="flex:1;min-width:220px;" placeholder="e.g. Revise NCERT tables on page 5 first, then attempt 25 Qs">
                <button type="button" class="btn btn-secondary btn-sm" id="par-ch-note-save" ${!navigator.onLine ? 'disabled' : ''}>Save Note</button>
              </div>
            </div>

            <div class="grid-2" style="align-items:start;">
              <form id="par-videos-form" class="card card-sky stack" style="gap:10px;">
                <div class="row-wrap" style="justify-content:space-between;gap:8px;">
                  <strong style="color:var(--navy-900);">YouTube Videos (Max 3)</strong>
                  <span class="badge badge-navy" id="par-vid-count-badge">0 / 3</span>
                </div>
                <button type="button" class="btn btn-secondary btn-sm" id="par-yt-autofill-one" ${!navigator.onLine ? 'disabled' : ''}>
                  Auto-Find Best 3 JMI/AMU 1-Shot Videos
                </button>
                ${[0, 1, 2].map((slot) => `
                  <div class="card card-compact stack" style="gap:6px;background:var(--white);">
                    <div class="small-note" style="font-weight:700;color:var(--navy-900);">Video #${slot + 1}</div>
                    <input type="text" class="input" id="par-yt-title-${slot}" maxlength="140" placeholder="Video title (e.g. Part ${slot + 1}: Concept Explanation)">
                    <input type="url" class="input" id="par-yt-url-${slot}" placeholder="https://www.youtube.com/watch?v=... or youtu.be/...">
                  </div>
                `).join('')}
                <div class="row-wrap" style="justify-content:space-between;">
                  <button type="button" class="btn btn-danger btn-sm" id="par-yt-clear" ${!navigator.onLine ? 'disabled' : ''}>Clear All Videos</button>
                  <button type="submit" class="btn btn-primary btn-sm" ${!navigator.onLine ? 'disabled' : ''}>Save Chapter Videos</button>
                </div>
              </form>

              <div class="card card-sky stack" style="gap:12px;">
                <div class="row-wrap" style="justify-content:space-between;">
                  <strong style="color:var(--navy-900);">NCERT Book PDF</strong>
                  <span class="badge badge-neutral" id="par-pdf-status-badge">No PDF</span>
                </div>
                <div id="par-pdf-current-info" class="small-note">No NCERT PDF uploaded for this chapter yet.</div>
                <div class="form-field">
                  <label class="form-label" for="par-pdf-file">Upload Chapter NCERT PDF (max 25 MB)</label>
                  <input id="par-pdf-file" type="file" accept="application/pdf,.pdf" class="input" style="padding:8px;">
                </div>
                <div id="par-pdf-progress-wrap" class="hidden">
                  <div class="small-note" id="par-pdf-progress-text" style="margin-bottom:4px;">Uploading PDF...</div>
                  <div class="progress-track"><div class="progress-fill" id="par-pdf-progress-bar" style="width:0%;"></div></div>
                </div>
                <div class="row-wrap" style="justify-content:space-between;">
                  <button type="button" class="btn btn-danger btn-sm" id="par-pdf-delete" disabled>Remove PDF</button>
                  <button type="button" class="btn btn-primary btn-sm" id="par-pdf-upload" ${!navigator.onLine ? 'disabled' : ''}>Upload NCERT PDF</button>
                </div>
                <div style="border-top:1px solid var(--border-light);padding-top:10px;">
                  <div class="small-note" style="margin-bottom:8px;">Pre-warm AI Notes &amp; 25+ Vocab words from the uploaded PDF so Ali gets instant access:</div>
                  <button type="button" class="btn btn-secondary btn-sm" id="par-pregen-ch" style="width:100%;" disabled>
                    Pre-Generate AI Notes &amp; 25+ Vocab
                  </button>
                  <div id="par-pregen-status" class="small-note" style="margin-top:6px;"></div>
                </div>
              </div>
            </div>

            <div class="card card-sky stack" style="gap:12px;margin-top:14px;">
              <div class="row-wrap" style="justify-content:space-between;align-items:center;gap:8px;">
                <div>
                  <strong style="color:var(--navy-900);">Bulk Upload Multiple Chapter PDFs (1 Subject Together)</strong>
                  <div class="small-note">Ek sath ek subject ki saari NCERT PDFs select karein — app khud chapter match kar dega!</div>
                </div>
                <a href="https://ncert.nic.in/textbook.php" target="_blank" rel="noopener noreferrer" class="btn btn-secondary btn-sm">Download Official NCERT PDFs &nearr;</a>
              </div>
              <div class="form-grid">
                <div class="form-field">
                  <label class="form-label" for="par-bulk-pdf-sub">Target Subject</label>
                  <select id="par-bulk-pdf-sub" class="select" style="background:var(--white);">
                    ${subjects.map((s) => {
                      const missing = (s.chapters || []).filter((c) => !(c.ncertPdf && c.ncertPdf.uploadId)).length;
                      return `<option value="${esc(s.id)}">${esc(s.name)} (${missing} missing / ${(s.chapters || []).length})</option>`;
                    }).join('')}
                  </select>
                </div>
                <div class="form-field">
                  <label class="form-label" for="par-pdf-bulk-files">Select Multiple PDF Files Together</label>
                  <input id="par-pdf-bulk-files" type="file" multiple accept="application/pdf,.pdf" class="input" style="padding:8px;background:var(--white);">
                </div>
              </div>
              <div id="par-pdf-bulk-preview" class="hidden stack" style="gap:8px;"></div>
              <div id="par-pdf-bulk-prog-wrap" class="hidden">
                <div class="small-note" id="par-pdf-bulk-prog-text" style="margin-bottom:4px;">Preparing bulk upload...</div>
                <div class="progress-track"><div class="progress-fill" id="par-pdf-bulk-prog-bar" style="width:0%;"></div></div>
              </div>
            </div>
          </div>

          <div class="card par-no-print">
            <div class="row-wrap" style="justify-content:space-between;margin-bottom:10px;">
              <div>
                <h2 class="section-heading" style="margin:0;">110-Chapter PDF &amp; Video Checklist</h2>
                <p class="small-note" style="margin:4px 0 0;">
                  PDF Ready: <strong>${allChapterEntries.filter((c) => c.ncertPdf && c.ncertPdf.uploadId).length}/${allChapterEntries.length}</strong> •
                  Video Added: <strong>${allChapterEntries.filter((c) => Array.isArray(c.youtubeVideos) && c.youtubeVideos.length > 0).length}/${allChapterEntries.length}</strong> •
                  Both Ready: <strong>${allChapterEntries.filter((c) => c.ncertPdf && c.ncertPdf.uploadId && Array.isArray(c.youtubeVideos) && c.youtubeVideos.length > 0).length}/${allChapterEntries.length}</strong>
                </p>
              </div>
              <div class="row-wrap" style="gap:8px;">
                <button type="button" class="btn btn-primary btn-sm" id="par-yt-autofill-all" ${!navigator.onLine ? 'disabled' : ''}>
                  Auto-Fill Best 3 Videos (Missing)
                </button>
                <input id="par-chk-search" type="search" class="input" style="max-width:220px;" placeholder="Filter chapters...">
              </div>
            </div>
            <div id="par-yt-bulk-wrap" class="card card-compact card-sky hidden" style="margin-bottom:12px;">
              <div class="row-wrap" style="justify-content:space-between;margin-bottom:6px;">
                <span class="small-note" id="par-yt-bulk-text" style="font-weight:700;color:var(--navy-900);">Searching best JMI/AMU 1-Shot YouTube videos...</span>
                <button type="button" class="btn btn-danger btn-sm" id="par-yt-bulk-stop">Stop</button>
              </div>
              <div class="progress-track"><div class="progress-fill" id="par-yt-bulk-bar" style="width:0%;"></div></div>
            </div>
            <div class="row-wrap" style="gap:6px;margin-bottom:12px;">
              <button type="button" class="filter-chip active" data-chk-filter="all">All (${allChapterEntries.length})</button>
              <button type="button" class="filter-chip" data-chk-filter="missing-pdf">Missing PDF (${allChapterEntries.filter((c) => !(c.ncertPdf && c.ncertPdf.uploadId)).length})</button>
              <button type="button" class="filter-chip" data-chk-filter="missing-video">Missing Video (${allChapterEntries.filter((c) => !(Array.isArray(c.youtubeVideos) && c.youtubeVideos.length > 0)).length})</button>
              <button type="button" class="filter-chip" data-chk-filter="ready">Ready ✓ (${allChapterEntries.filter((c) => c.ncertPdf && c.ncertPdf.uploadId && Array.isArray(c.youtubeVideos) && c.youtubeVideos.length > 0).length})</button>
            </div>
            <div class="checklist-table-wrap">
              <table class="data-table">
                <thead><tr><th>Chapter</th><th>NCERT PDF</th><th>Videos</th><th>Action</th></tr></thead>
                <tbody id="par-chk-tbody">
                  ${allChapterEntries.map((c) => {
                    const hasPdf = !!(c.ncertPdf && c.ncertPdf.uploadId);
                    const vCount = Array.isArray(c.youtubeVideos) ? c.youtubeVideos.length : 0;
                    return `
                      <tr data-chk-row data-has-pdf="${hasPdf}" data-has-vid="${vCount > 0}" data-chk-text="${esc(`${c.subjectName} ${c.title}`.toLowerCase())}">
                        <td><strong>${esc(c.title)}</strong><div class="small-note">${esc(c.subjectName)}</div></td>
                        <td><span class="badge ${hasPdf ? 'badge-success' : 'badge-warning'}">${hasPdf ? 'PDF ✓' : 'Missing'}</span></td>
                        <td><span class="badge ${vCount > 0 ? 'badge-sky' : 'badge-neutral'}">${vCount} / 3</span></td>
                        <td><button type="button" class="btn btn-secondary btn-sm" data-jump-media="${esc(c.id)}">Manage &rarr;</button></td>
                      </tr>
                    `;
                  }).join('')}
                </tbody>
              </table>
            </div>
          </div>

          <div class="card par-no-print">
            <h2 class="section-heading">Syllabus Book Cover Photo (A4 Size)</h2>
            <p class="small-note" style="margin-top:0;">Change any syllabus book&rsquo;s cover photo on the student shelf (210:297 A4 fit).</p>
            <div class="grid-2" style="align-items:start;">
              <div class="stack" style="gap:12px;">
                <div class="form-field">
                  <label class="form-label" for="par-cover-sub">Select Syllabus / Subject</label>
                  <select id="par-cover-sub" class="select">
                    ${subjects.map((s) => `
                      <option value="${esc(s.id)}" ${s.id === (global._parentCoverSubjectId || subjects[0]?.id) ? 'selected' : ''}>
                        ${esc(s.name)}${s.coverImage ? ' (Custom Cover ✓)' : ''}
                      </option>
                    `).join('')}
                  </select>
                </div>
                <div class="form-field">
                  <label class="form-label" for="par-cover-file">Upload A4 Cover Image (JPG, PNG, WebP)</label>
                  <input id="par-cover-file" type="file" accept="image/*" class="input" style="padding:8px;">
                </div>
                <div class="row-wrap" style="justify-content:space-between;">
                  <button type="button" class="btn btn-secondary btn-sm" id="par-cover-reset" ${!navigator.onLine ? 'disabled' : ''}>Reset Default Cover</button>
                  <button type="button" class="btn btn-primary btn-sm" id="par-cover-upload" ${!navigator.onLine ? 'disabled' : ''}>Save A4 Cover Photo</button>
                </div>
              </div>
              <div class="card card-sky" style="display:flex;flex-direction:column;align-items:center;gap:8px;padding:14px;">
                <div class="small-note" style="font-weight:700;color:var(--navy-900);">Live A4 Cover Preview</div>
                <div id="par-cover-preview" class="par-cover-preview-box"></div>
              </div>
            </div>
          </div>

          <div class="card par-no-print">
            <div class="row-wrap" style="justify-content:space-between;align-items:center;margin-bottom:10px;gap:8px;">
              <div>
                <h2 class="section-heading" style="margin:0;">110-Chapter Book-Wise Coverage Matrix</h2>
                <p class="small-note" style="margin:4px 0 0;">Har kitab ke sabhi chapters mein kaunse sections hue aur kaunse chhoote hain — filter karke dekhein.</p>
              </div>
              <div class="row-wrap" style="gap:6px;">
                <select id="par-mtx-sub" class="select" style="max-width:210px;">
                  ${subjects.map((s) => `<option value="${esc(s.id)}">${esc(s.shortName || s.name)} (${(s.chapters || []).length})</option>`).join('')}
                </select>
                <select id="par-mtx-status" class="select" style="max-width:155px;">
                  <option value="all">All Status</option>
                  <option value="untouched">Untouched (0/5)</option>
                  <option value="progress">In Progress</option>
                  <option value="done">Complete (5/5)</option>
                  <option value="locked">Mastery Locked</option>
                </select>
              </div>
            </div>
            <div id="par-mtx-body"></div>
          </div>

          <div class="card par-no-print">
            <h2 class="section-heading">Add Custom MCQ Question (Parent Question Bank)</h2>
            <p class="small-note" style="margin-top:0;">Tuition ya practice book ka koi extra Class 8 MCQ seedhe kisi bhi chapter mein add karein:</p>
            <form id="par-add-mcq-form" class="form-grid">
              <div class="form-field">
                <label class="form-label" for="pmq-ch">Target Chapter</label>
                <select id="pmq-ch" class="select">
                  ${allChapterEntries.map((c) => `<option value="${esc(c.id)}">${esc(c.subjectName)} — ${esc(c.title)}</option>`).join('')}
                </select>
              </div>
              <div class="form-field">
                <label class="form-label" for="pmq-diff">Difficulty &amp; Topic</label>
                <div class="row-wrap" style="gap:6px;">
                  <select id="pmq-diff" class="select" style="max-width:130px;">
                    <option value="Easy">Easy</option>
                    <option value="Moderate" selected>Moderate</option>
                    <option value="Hard">Hard</option>
                  </select>
                  <input id="pmq-topic" type="text" class="input" maxlength="80" placeholder="Topic name (e.g. Linear Eq.)" style="flex:1;" required>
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
                <button type="submit" class="btn btn-primary btn-sm" ${!navigator.onLine ? 'disabled' : ''}>Save Custom MCQ to Question Bank</button>
              </div>
            </form>
          </div>

          <div class="card par-no-print">
            <h2 class="section-heading">Syllabus Weightage &amp; Backup</h2>
            <div class="row-wrap" style="gap:10px;">
              <select id="par-imp-ch" class="select" style="max-width:340px;">
                ${allChapterEntries.map((c) => `<option value="${esc(c.id)}">${esc(c.subjectName)} — ${esc(c.title)} (${esc(c.examImportance || 'unverified')})</option>`).join('')}
              </select>
              <select id="par-imp-val" class="select" style="max-width:180px;">
                <option value="unverified">Unverified</option>
                <option value="high">High (PYQ)</option>
                <option value="moderate">Moderate (PYQ)</option>
                <option value="low">Low (PYQ)</option>
              </select>
              <button type="button" class="btn btn-primary btn-sm" id="par-imp-save" ${!navigator.onLine ? 'disabled' : ''}>Save Importance</button>
            </div>
          </div>
        </div>
      `;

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
        const vids = Array.isArray(ch.youtubeVideos) ? ch.youtubeVideos.slice(0, 3) : [];
        const countBadge = panel.querySelector('#par-vid-count-badge');
        if (countBadge) countBadge.textContent = `${vids.length} / 3`;
        [0, 1, 2].forEach((slot) => {
          const titleEl = panel.querySelector(`#par-yt-title-${slot}`);
          const urlEl = panel.querySelector(`#par-yt-url-${slot}`);
          if (titleEl) titleEl.value = vids[slot]?.title || '';
          if (urlEl) urlEl.value = vids[slot]?.url || '';
        });

        const pdfBadge = panel.querySelector('#par-pdf-status-badge');
        const pdfInfo = panel.querySelector('#par-pdf-current-info');
        const pdfDelBtn = panel.querySelector('#par-pdf-delete');
        if (ch.ncertPdf && ch.ncertPdf.uploadId) {
          const sizeMb = (Number(ch.ncertPdf.fileSize || 0) / (1024 * 1024)).toFixed(2);
          if (pdfBadge) { pdfBadge.className = 'badge badge-success'; pdfBadge.textContent = 'PDF Uploaded'; }
          if (pdfInfo) pdfInfo.innerHTML = `<strong>${esc(ch.ncertPdf.fileName)}</strong> (${sizeMb} MB) • Uploaded ${ch.ncertPdf.uploadedAt ? new Date(ch.ncertPdf.uploadedAt).toLocaleString() : ''}`;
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
      }

      panel.querySelector('#par-ch-note-save')?.addEventListener('click', async () => {
        const chapterId = mediaChapterSelect?.value;
        const parentNote = panel.querySelector('#par-ch-note')?.value.trim() || '';
        if (!chapterId) return;
        try {
          await global.ARApi.parentAction('update_chapter_meta', { chapterId, parentNote });
          await global.ARStorage.hydrateFromServer();
          global.ARApp.showToast('Parent guidance note saved!', 'success');
          renderParentDashboard(container);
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
        if (statusEl) statusEl.textContent = 'Generating AI Notes from NCERT PDF...';
        try {
          await global.ARApi.aiRequest({ action: 'notes', chapterId });
          if (statusEl) statusEl.textContent = 'Notes ready ✓ Now generating 25+ NCERT Vocabulary words...';
          await global.ARApi.aiRequest({ action: 'vocabulary', chapterId });
          await global.ARStorage.hydrateFromServer();
          if (statusEl) statusEl.textContent = 'AI Notes & 25+ Vocabulary pre-generated and saved ✓';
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
          if (mediaChapterSelect && chId) {
            mediaChapterSelect.value = chId;
            syncMediaEditorForChapter(chId);
            panel.querySelector('#par-media-manager')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }
        });
      });

      panel.querySelector('#par-yt-autofill-one')?.addEventListener('click', async () => {
        const chapterId = mediaChapterSelect?.value;
        if (!chapterId) return;
        const btn = panel.querySelector('#par-yt-autofill-one');
        btn.disabled = true;
        btn.textContent = 'Finding top 3 JMI/AMU 1-Shot videos...';
        try {
          const res = await global.ARApi.parentAction('autofill_chapter_videos', { chapterId, save: true });
          await global.ARStorage.hydrateFromServer();
          global.ARApp.showToast(`Added ${(res.videos || []).length} best 1-Shot video(s)!`, 'success');
          renderParentDashboard(container);
        } catch (err) {
          global.ARApp.showToast(err.message || 'Could not auto-find YouTube videos.', 'danger');
          btn.disabled = !navigator.onLine;
          btn.textContent = 'Auto-Find Best 3 JMI/AMU 1-Shot Videos';
        }
      });

      panel.querySelector('#par-yt-autofill-all')?.addEventListener('click', async () => {
        const targetChapters = allChapterEntries.filter((c) => !Array.isArray(c.youtubeVideos) || c.youtubeVideos.length < 3);
        if (targetChapters.length === 0) {
          global.ARApp.showToast('All 110 chapters already have 3 videos!', 'success');
          return;
        }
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
            if (txt) txt.textContent = `Finding JMI/AMU 1-Shot videos: ${processed}/${targetChapters.length} (${batch[0].title})...`;
            const res = await global.ARApi.parentAction('autofill_batch_videos', { chapterIds: batch.map((c) => c.id) });
            processed += batch.length;
            updatedChapters += Number(res.updatedCount || 0);
            if (bar) bar.style.width = `${Math.round((processed / targetChapters.length) * 100)}%`;
          }
          await global.ARStorage.hydrateFromServer();
          global.ARApp.showToast(`Auto-filled best 1-Shot videos for ${updatedChapters} chapter(s)!`, updatedChapters > 0 ? 'success' : 'warning');
          renderParentDashboard(container);
        } catch (err) {
          global.ARApp.showToast(err.message || 'Auto-fill paused due to network error.', 'danger');
          if (startBtn) startBtn.disabled = !navigator.onLine;
        }
      });

      panel.querySelector('#par-videos-form')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const chapterId = mediaChapterSelect?.value;
        if (!chapterId) return;
        const videos = [0, 1, 2].map((slot) => ({
          title: panel.querySelector(`#par-yt-title-${slot}`)?.value.trim() || '',
          url: panel.querySelector(`#par-yt-url-${slot}`)?.value.trim() || ''
        })).filter((v) => v.url);
        try {
          await global.ARApi.parentAction('set_chapter_videos', { chapterId, videos });
          await global.ARStorage.hydrateFromServer();
          global.ARApp.showToast(`Saved ${videos.length} video(s) for chapter!`, 'success');
          renderParentDashboard(container);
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
          global.ARApp.showToast('Chapter videos cleared.', 'success');
          renderParentDashboard(container);
        } catch (err) {
          global.ARApp.showToast(err.message || 'Could not clear videos.', 'danger');
        }
      });

      async function uploadSingleChapterPdf(chapterId, file, onProgress = () => {}) {
        const buffer = await file.arrayBuffer();
        const bytes = new Uint8Array(buffer);
        const chunkSize = 1500 * 1024;
        const totalChunks = Math.max(1, Math.ceil(bytes.length / chunkSize));
        const uploadId = `pdf_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;

        for (let idx = 0; idx < totalChunks; idx++) {
          const start = idx * chunkSize;
          const end = Math.min(bytes.length, start + chunkSize);
          const dataBase64 = encodeBytesToBase64(bytes.subarray(start, end));
          onProgress(idx + 1, totalChunks);
          await global.ARApi.parentAction('upload_chapter_pdf_chunk', {
            chapterId,
            uploadId,
            fileName: file.name,
            fileSize: file.size,
            chunkIndex: idx,
            totalChunks,
            dataBase64
          });
        }
        await global.ARStorage.deleteChapterPdf(chapterId);
      }

      panel.querySelector('#par-pdf-upload')?.addEventListener('click', async () => {
        const chapterId = mediaChapterSelect?.value;
        const file = panel.querySelector('#par-pdf-file')?.files?.[0];
        if (!chapterId || !file) return global.ARApp.showToast('Choose a PDF file first.', 'warning');
        if (!/\.pdf$/i.test(file.name) && file.type !== 'application/pdf') return global.ARApp.showToast('Select a valid .pdf file.', 'warning');
        if (file.size > 25 * 1024 * 1024) return global.ARApp.showToast('PDF size must be 25 MB or less.', 'warning');

        const uploadBtn = panel.querySelector('#par-pdf-upload');
        const progWrap = panel.querySelector('#par-pdf-progress-wrap');
        const progText = panel.querySelector('#par-pdf-progress-text');
        const progBar = panel.querySelector('#par-pdf-progress-bar');
        uploadBtn.disabled = true;
        progWrap?.classList.remove('hidden');
        try {
          await uploadSingleChapterPdf(chapterId, file, (done, total) => {
            if (progText) progText.textContent = `Uploading part ${done} of ${total}...`;
            if (progBar) progBar.style.width = `${Math.round((done / total) * 100)}%`;
          });
          await global.ARStorage.hydrateFromServer();
          global.ARApp.showToast('NCERT Chapter PDF uploaded!', 'success');
          renderParentDashboard(container);
        } catch (err) {
          global.ARApp.showToast(err.message || 'PDF upload failed.', 'danger');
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
          <div class="checklist-table-wrap" style="background:var(--white);max-height:240px;">
            <table class="data-table">
              <thead><tr><th>Selected PDF File</th><th>Matched Chapter</th></tr></thead>
              <tbody>
                ${bulkSelectedFiles.map((f, idx) => {
                  const matchedId = autoMatchChapterForFile(f, subChapters, idx);
                  return `
                    <tr>
                      <td><strong>${esc(f.name)}</strong><div class="small-note">${(f.size / (1024 * 1024)).toFixed(2)} MB</div></td>
                      <td>
                        <select class="select" data-bulk-map-idx="${idx}" style="font-size:0.84rem;padding:6px 8px;">
                          ${allChapterEntries.map((c) => `<option value="${esc(c.id)}" ${c.id === matchedId ? 'selected' : ''}>${esc(c.subjectName)} — ${esc(c.title)}</option>`).join('')}
                        </select>
                      </td>
                    </tr>
                  `;
                }).join('')}
              </tbody>
            </table>
          </div>
          <div class="row-wrap" style="justify-content:flex-end;">
            <button type="button" class="btn btn-primary btn-sm" id="par-pdf-bulk-start" ${!navigator.onLine ? 'disabled' : ''}>
              Upload All ${bulkSelectedFiles.length} PDF(s)
            </button>
          </div>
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

          let uploaded = 0;
          try {
            for (const pair of pairs) {
              await uploadSingleChapterPdf(pair.chapterId, pair.file, (done, total) => {
                if (pText) pText.textContent = `Uploading ${uploaded + 1}/${pairs.length}: ${pair.file.name} (${done}/${total})...`;
              });
              uploaded++;
              if (pBar) pBar.style.width = `${Math.round((uploaded / pairs.length) * 100)}%`;
            }
            await global.ARStorage.hydrateFromServer();
            global.ARApp.showToast(`Uploaded ${uploaded} chapter PDF(s) successfully!`, 'success');
            renderParentDashboard(container);
          } catch (err) {
            global.ARApp.showToast(err.message || `Uploaded ${uploaded} PDFs before error.`, 'danger');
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
          renderParentDashboard(container);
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
        if (!file.type.startsWith('image/')) return global.ARApp.showToast('Please choose a valid image file.', 'warning');
        const btn = panel.querySelector('#par-cover-upload');
        btn.disabled = true;
        btn.textContent = 'Processing A4 Cover...';
        try {
          const coverImage = await processImageToA4DataUrl(file);
          await global.ARApi.parentAction('set_subject_cover', { subjectId, coverImage });
          await global.ARStorage.hydrateFromServer();
          global.ARApp.showToast('A4 Syllabus cover updated!', 'success');
          renderParentDashboard(container);
        } catch (err) {
          global.ARApp.showToast(err.message || 'Could not upload cover photo.', 'danger');
          btn.disabled = false;
          btn.textContent = 'Save A4 Cover Photo';
        }
      });
      panel.querySelector('#par-cover-reset')?.addEventListener('click', async () => {
        const subjectId = coverSubSelect?.value;
        if (!subjectId) return;
        try {
          await global.ARApi.parentAction('reset_subject_cover', { subjectId });
          await global.ARStorage.hydrateFromServer();
          global.ARApp.showToast('Reverted to default book cover.', 'success');
          renderParentDashboard(container);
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
          renderParentDashboard(container);
        } catch (err) {
          global.ARApp.showToast(err.message || 'Could not update chapter importance.', 'danger');
        }
      });

      const mtxSub = panel.querySelector('#par-mtx-sub');
      const mtxStatus = panel.querySelector('#par-mtx-status');
      const mtxBody = panel.querySelector('#par-mtx-body');
      function drawChapterMatrix() {
        if (!mtxBody || !mtxSub) return;
        const subId = mtxSub.value;
        const stFilter = mtxStatus?.value || 'all';
        const subObj = subjectMap.get(subId);
        const list = (subObj?.chapters || []).filter((ch) => {
          const stat = summary.chapterStats[ch.id] || {};
          const done = stat.sectionsCompletedCount || 0;
          const isLocked = Boolean(geminiLocks?.[`daily_chapter:${ch.id}`]?.locked || geminiLocks?.[`chapter_test:${ch.id}`]?.locked);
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
        mtxBody.innerHTML = `
          <div class="table-wrap">
            <table class="data-table">
              <thead><tr><th>Chapter</th><th>Video</th><th>Notes</th><th>Test</th><th>Rev</th><th>Vocab</th><th>100Q</th><th>Lock</th></tr></thead>
              <tbody>
                ${list.map((ch) => {
                  const st = summary.chapterStats[ch.id] || {};
                  const chState = chapterStates[ch.id] || {};
                  const hasVid = Boolean(chState.watchedVideos && Object.values(chState.watchedVideos).some(Boolean));
                  const isLocked = Boolean(geminiLocks?.[`daily_chapter:${ch.id}`]?.locked || geminiLocks?.[`chapter_test:${ch.id}`]?.locked);
                  const dot = (ok) => `<span class="badge ${ok ? 'badge-success' : 'badge-neutral'}">${ok ? '✓' : '—'}</span>`;
                  return `
                    <tr>
                      <td><strong>${esc(ch.title)}</strong></td>
                      <td>${dot(hasVid)}</td>
                      <td>${dot(st.aiNotesDone)}</td>
                      <td>${dot(st.chapterTestDone)}</td>
                      <td>${dot(st.revisionDone)}</td>
                      <td>${dot(st.vocabDone)}</td>
                      <td>${dot(st.dailyMcqDone)}</td>
                      <td>${isLocked ? '<span class="badge badge-warning">🔒 Locked</span>' : '<span class="small-note">—</span>'}</td>
                    </tr>
                  `;
                }).join('')}
              </tbody>
            </table>
          </div>
        `;
      }
      drawChapterMatrix();
      mtxSub?.addEventListener('change', drawChapterMatrix);
      mtxStatus?.addEventListener('change', drawChapterMatrix);

      panel.querySelector('#par-add-mcq-form')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const chId = panel.querySelector('#pmq-ch')?.value;
        const chObj = chapterMap.get(chId);
        if (!chObj) return;
        const newQ = {
          id: `parent_${chId}_${Date.now().toString(36)}`,
          subjectId: chObj.subjectId,
          chapterId: chId,
          subject: chObj.subjectId,
          chapter: chId,
          topic: panel.querySelector('#pmq-topic')?.value.trim() || 'Parent Question',
          difficulty: panel.querySelector('#pmq-diff')?.value || 'Moderate',
          type: 'conceptual',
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
          global.ARApp.showToast(`Custom MCQ saved to "${chObj.title}"!`, 'success');
          panel.querySelector('#par-add-mcq-form').reset();
        } catch (err) {
          global.ARApp.showToast(err.message || 'Could not save custom MCQ.', 'danger');
        }
      });
    }

    // =====================================================
    // TAB 4: Previous 10 Years Papers (2016–2026)
    // =====================================================
    function renderPyqTab(panel) {
      panel.innerHTML = `
        <div class="card par-no-print" id="par-pyq-section">
          <div class="row-wrap" style="justify-content:space-between;margin-bottom:10px;">
            <div>
              <h2 class="section-heading" style="margin:0;">Previous 10 Years Question Papers (2016–2026) — 3D Square Shelf</h2>
              <p class="small-note" style="margin:4px 0 0;">
                Har saal ka JMI Question Paper PDF upload karein. Select ya upload karte hi <strong>PDF ka 1st page 3D square preview</strong> mein dikhega!
              </p>
            </div>
            <span class="badge badge-navy">${pyqByYear.size} / ${pyqYears.length} Uploaded</span>
          </div>

          <div class="pyq-square-grid par-pyq-grid" style="margin-bottom:18px;">
            ${pyqYears.map((yr) => {
              const pMeta = pyqByYear.get(yr);
              const isSel = yr === selectedPyqYear;
              return `
                <button type="button" class="pyq-square-card ${isSel ? 'is-selected' : ''} ${pMeta ? 'is-uploaded' : ''}" data-par-pyq-pick="${yr}">
                  <div class="pyq-sq-head">
                    <strong class="pyq-sq-year">${yr}</strong>
                    <span class="badge ${pMeta ? 'badge-success' : 'badge-neutral'}">${pMeta ? 'PDF ✓' : 'Empty'}</span>
                  </div>
                  ${global.ARApp.buildPyq3dBookHtml(yr, pMeta, esc)}
                  <div class="pyq-sq-foot small-note">${pMeta ? esc(pMeta.fileName || `JMI_${yr}.pdf`) : 'Click to upload PDF'}</div>
                </button>
              `;
            }).join('')}
          </div>

          <div class="grid-2 card card-sky" style="align-items:center;">
            <div class="stack" style="gap:10px;">
              <div class="row-wrap" style="justify-content:space-between;">
                <label class="form-label" for="par-pyq-year" style="margin:0;">Selected Year Paper</label>
                <span class="badge badge-neutral" id="par-pyq-badge">Checking...</span>
              </div>
              <select id="par-pyq-year" class="select">
                ${pyqYears.map((yr) => `
                  <option value="${yr}" ${yr === selectedPyqYear ? 'selected' : ''}>JMI Class 9 Paper — ${yr}${pyqByYear.has(yr) ? ' (PDF ✓)' : ''}</option>
                `).join('')}
              </select>
              <div id="par-pyq-info" class="small-note">Select a year above and choose a PDF file.</div>
              <div class="form-field">
                <label class="form-label" for="par-pyq-file">Choose Question Paper PDF (max 25 MB)</label>
                <input id="par-pyq-file" type="file" accept="application/pdf,.pdf" class="input" style="padding:8px;background:var(--white);">
              </div>
              <div id="par-pyq-prog-wrap" class="hidden">
                <div class="small-note" id="par-pyq-prog-text" style="margin-bottom:4px;">Uploading PDF...</div>
                <div class="progress-track"><div class="progress-fill" id="par-pyq-prog-bar" style="width:0%;"></div></div>
              </div>
              <div class="row-wrap" style="gap:8px;justify-content:space-between;">
                <div class="row-wrap" style="gap:8px;">
                  <button type="button" class="btn btn-danger btn-sm" id="par-pyq-delete" disabled>Remove</button>
                  <button type="button" class="btn btn-secondary btn-sm" id="par-pyq-view" disabled>Read PDF</button>
                </div>
                <button type="button" class="btn btn-primary btn-sm" id="par-pyq-upload" ${!navigator.onLine ? 'disabled' : ''}>Upload Paper PDF</button>
              </div>
            </div>

            <div class="stack" style="align-items:center;gap:8px;padding:10px;">
              <div class="small-note" style="font-weight:700;color:var(--navy-900);">Live 3D PDF First-Page Preview</div>
              <div id="par-pyq-live-3d" class="par-pyq-3d-host"></div>
            </div>
          </div>
        </div>
      `;

      const pyqYearSelect = panel.querySelector('#par-pyq-year');
      const pyqLive3dHost = panel.querySelector('#par-pyq-live-3d');
      const pyqFileInput = panel.querySelector('#par-pyq-file');
      let pendingPyqPreviewUrl = null;
      let pendingPyqBlobUrl = null;

      function syncPyqEditor(yearVal) {
        const yr = Number(yearVal);
        global._parentPyqYear = yr;
        const meta = pyqByYear.get(yr) || null;
        const badgeEl = panel.querySelector('#par-pyq-badge');
        const infoEl = panel.querySelector('#par-pyq-info');
        const delBtn = panel.querySelector('#par-pyq-delete');
        const viewBtn = panel.querySelector('#par-pyq-view');
        panel.querySelectorAll('[data-par-pyq-pick]').forEach((btn) => {
          btn.classList.toggle('is-selected', Number(btn.getAttribute('data-par-pyq-pick')) === yr);
        });
        if (meta && meta.uploadId) {
          const sizeMb = (Number(meta.fileSize || 0) / (1024 * 1024)).toFixed(2);
          if (badgeEl) { badgeEl.className = 'badge badge-success'; badgeEl.textContent = `${yr} PDF ✓`; }
          if (infoEl) infoEl.innerHTML = `<strong>${esc(meta.fileName)}</strong> (${sizeMb} MB) • Uploaded ${meta.uploadedAt ? new Date(meta.uploadedAt).toLocaleDateString() : ''}`;
          if (delBtn) delBtn.disabled = !navigator.onLine;
          if (viewBtn) viewBtn.disabled = false;
        } else {
          if (badgeEl) { badgeEl.className = 'badge badge-neutral'; badgeEl.textContent = 'Not Uploaded'; }
          if (infoEl) infoEl.textContent = `No Question Paper uploaded for JMI ${yr} yet.`;
          if (delBtn) delBtn.disabled = true;
          if (viewBtn) viewBtn.disabled = true;
        }
        if (pyqLive3dHost) pyqLive3dHost.innerHTML = global.ARApp.buildPyq3dBookHtml(yr, meta, esc);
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
      pyqFileInput?.addEventListener('change', async () => {
        const file = pyqFileInput.files?.[0];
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
      panel.querySelector('#par-pyq-view')?.addEventListener('click', () => {
        const yr = Number(pyqYearSelect?.value);
        const meta = pyqByYear.get(yr);
        if (meta) global.ARApp.openPyqPdfReaderDialog(yr, meta);
      });
      panel.querySelector('#par-pyq-upload')?.addEventListener('click', async () => {
        const yr = Number(pyqYearSelect?.value);
        const file = pyqFileInput?.files?.[0];
        if (!yr || !file) return global.ARApp.showToast('Choose a Question Paper PDF first.', 'warning');
        if (!/\.pdf$/i.test(file.name) && file.type !== 'application/pdf') return global.ARApp.showToast('Choose a valid .pdf file.', 'warning');
        if (file.size > 25 * 1024 * 1024) return global.ARApp.showToast('PDF size must be 25 MB or less.', 'warning');
        const upBtn = panel.querySelector('#par-pyq-upload');
        const progWrap = panel.querySelector('#par-pyq-prog-wrap');
        const progText = panel.querySelector('#par-pyq-prog-text');
        const progBar = panel.querySelector('#par-pyq-prog-bar');
        upBtn.disabled = true;
        progWrap?.classList.remove('hidden');
        try {
          const bytes = new Uint8Array(await file.arrayBuffer());
          if (!pendingPyqPreviewUrl) {
            if (progText) progText.textContent = 'Rendering 3D First Page preview...';
            pendingPyqPreviewUrl = await global.ARApp.renderPdfFirstPagePreview(bytes);
          }
          const chunkSize = 1500 * 1024;
          const totalChunks = Math.max(1, Math.ceil(bytes.length / chunkSize));
          const uploadId = `pyq_${yr}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
          for (let idx = 0; idx < totalChunks; idx++) {
            const dataBase64 = encodeBytesToBase64(bytes.subarray(idx * chunkSize, Math.min(bytes.length, (idx + 1) * chunkSize)));
            if (progText) progText.textContent = `Uploading JMI ${yr} Paper: part ${idx + 1}/${totalChunks}...`;
            if (progBar) progBar.style.width = `${Math.round(((idx + 1) / totalChunks) * 100)}%`;
            await global.ARApi.parentAction('upload_pyq_pdf_chunk', {
              year: yr,
              uploadId,
              fileName: file.name,
              fileSize: file.size,
              chunkIndex: idx,
              totalChunks,
              dataBase64,
              ...(idx === totalChunks - 1 && pendingPyqPreviewUrl ? { coverPreviewDataUrl: pendingPyqPreviewUrl } : {})
            });
          }
          await global.ARStorage.deletePyqPdf(yr);
          await global.ARStorage.hydrateFromServer();
          global.ARApp.showToast(`JMI ${yr} Question Paper uploaded with 3D cover!`, 'success');
          renderParentDashboard(container);
        } catch (err) {
          global.ARApp.showToast(err.message || 'Could not upload PYQ PDF.', 'danger');
          upBtn.disabled = !navigator.onLine;
        }
      });
      panel.querySelector('#par-pyq-delete')?.addEventListener('click', async () => {
        const yr = Number(pyqYearSelect?.value);
        const ok = await global.ARApp.confirmDialog(`Remove JMI ${yr} Paper?`, `Delete uploaded Question Paper PDF for ${yr}?`, 'Remove');
        if (!ok) return;
        try {
          await global.ARApi.parentAction('delete_pyq_pdf', { year: yr });
          await global.ARStorage.deletePyqPdf(yr);
          await global.ARStorage.hydrateFromServer();
          global.ARApp.showToast(`Removed JMI ${yr} Paper PDF.`, 'success');
          renderParentDashboard(container);
        } catch (err) {
          global.ARApp.showToast(err.message || 'Could not remove PYQ PDF.', 'danger');
        }
      });
    }

    // =====================================================
    // TAB 5: Targets, Security, Gemini Keys & iPad Alerts
    // =====================================================
    function renderSettingsTab(panel) {
      let planDateTarget = 'today';
      const planForMode = (mode) => (mode === 'tomorrow' ? serverMeta.tomorrowPlan : serverMeta.studyPlan);
      const activePlanObj = planForMode(planDateTarget);

      panel.innerHTML = `
        <div class="stack par-no-print" style="gap:18px;">
          <div class="grid-2">
            <div class="card">
              <div class="row-wrap" style="justify-content:space-between;align-items:center;margin-bottom:10px;gap:8px;">
                <h2 class="section-heading" style="margin:0;">Set Daily Targets &amp; Assigned Chapters</h2>
                <div class="row-wrap" style="gap:6px;">
                  <button type="button" class="filter-chip active" data-pt-day="today">Today</button>
                  <button type="button" class="filter-chip" data-pt-day="tomorrow">Tomorrow (Kal)</button>
                </div>
              </div>
              <form id="par-targets-form" class="form-grid">
                <div class="form-field">
                  <label class="form-label" for="pt-qgoal">Daily Question Target</label>
                  <input id="pt-qgoal" type="number" min="5" max="300" class="input" value="${settings.dailyQuestionGoal}" required>
                </div>
                <div class="form-field">
                  <label class="form-label" for="pt-mgoal">Daily Minutes Target</label>
                  <input id="pt-mgoal" type="number" min="10" max="480" class="input" value="${settings.dailyMinutesGoal || 45}" required>
                </div>
                <div class="form-field form-field-full">
                  <label class="form-label" for="pt-note" id="pt-note-lbl">Today&rsquo;s Study Focus Note for Ali</label>
                  <input id="pt-note" type="text" class="input" maxlength="250" value="${esc(activePlanObj?.focusNote || '')}" placeholder="e.g. Complete Linear Equations Notes + 25 Qs">
                </div>
                <div class="form-field form-field-full">
                  <div class="row-wrap" style="justify-content:space-between;">
                    <label class="form-label" style="margin:0;" id="pt-assign-lbl">Assign Today&rsquo;s Chapters (Max 8)</label>
                    <span class="small-note" id="pt-assigned-count">${(activePlanObj?.targetChapterIds || []).length} / 8 selected</span>
                  </div>
                  <input id="pt-assigned-search" type="search" class="input" placeholder="Search chapter to assign..." style="margin:6px 0;">
                  <div id="pt-assigned-chs" class="par-assign-box">
                    ${allChapterEntries.map((c) => {
                      const isAssigned = (activePlanObj?.targetChapterIds || []).includes(c.id);
                      return `
                        <label data-assign-label="${esc(`${c.subjectName} ${c.title}`.toLowerCase())}">
                          <input type="checkbox" data-assign-ch value="${esc(c.id)}" ${isAssigned ? 'checked' : ''}>
                          <span><strong>${esc(c.subjectName)}:</strong> ${esc(c.title)}</span>
                        </label>
                      `;
                    }).join('')}
                  </div>
                </div>
                <div class="form-field">
                  <label class="form-label" for="pt-mockq">Mock Questions</label>
                  <input id="pt-mockq" type="number" min="10" max="200" class="input" value="${settings.examTotalQuestions}" required>
                </div>
                <div class="form-field">
                  <label class="form-label" for="pt-mockmin">Mock Duration (Min)</label>
                  <input id="pt-mockmin" type="number" min="10" max="240" class="input" value="${settings.examDurationMinutes}" required>
                </div>
                <div class="form-field">
                  <label class="form-label" for="pt-neg-val">Mock Negative Mark / Wrong</label>
                  <div class="row-wrap" style="gap:8px;align-items:center;">
                    <label class="row-wrap" style="gap:6px;font-size:0.86rem;font-weight:600;">
                      <input type="checkbox" id="pt-neg-on" ${settings.negativeMarking ? 'checked' : ''}> Enable
                    </label>
                    <input id="pt-neg-val" type="number" step="0.05" min="0" max="2" class="input" style="max-width:95px;" value="${Number(settings.negativeMarkValue || 0.25)}">
                  </div>
                </div>
                <div class="form-field">
                  <label class="form-label" for="pt-examdate">Target JMI Exam Date</label>
                  <input id="pt-examdate" type="date" class="input" value="${esc(effectiveSettings.targetExamDate || '2027-05-15')}">
                </div>
                <div class="form-field form-field-full">
                  <label class="row-wrap" style="gap:8px;font-size:0.86rem;font-weight:700;padding:8px 10px;background:var(--sky-50);border-radius:8px;">
                    <input type="checkbox" id="pt-strict-order" ${effectiveSettings.strictStudyOrder ? 'checked' : ''}>
                    Strict Study Rule: Require Chapter Video or AI Notes BEFORE starting Chapter/Daily Test
                  </label>
                </div>
                <div class="form-field form-field-full card card-compact card-sky" style="gap:8px;">
                  <div class="row-wrap" style="justify-content:space-between;align-items:center;">
                    <strong style="font-size:0.88rem;color:var(--navy-900);">Timetable &amp; Wake-Up Alarm Schedule (IST)</strong>
                    <label class="row-wrap" style="gap:6px;font-size:0.84rem;font-weight:600;">
                      <input type="checkbox" id="pt-alerts-on" ${effectiveSettings.timetableConfig?.alertsEnabled !== false ? 'checked' : ''}>
                      Alerts Active
                    </label>
                  </div>
                  <div class="grid-3" style="gap:8px;margin-top:6px;">
                    <div><label class="small-note" for="pt-tt-wake">Wake-Up</label><input id="pt-tt-wake" type="time" class="input" value="${esc(effectiveSettings.timetableConfig?.wakeupStart || '08:00')}"></div>
                    <div><label class="small-note" for="pt-tt-math">Maths</label><input id="pt-tt-math" type="time" class="input" value="${esc(effectiveSettings.timetableConfig?.mathStart || '13:15')}"></div>
                    <div><label class="small-note" for="pt-tt-sci">Science</label><input id="pt-tt-sci" type="time" class="input" value="${esc(effectiveSettings.timetableConfig?.scienceStart || '15:00')}"></div>
                    <div><label class="small-note" for="pt-tt-sst">SST</label><input id="pt-tt-sst" type="time" class="input" value="${esc(effectiveSettings.timetableConfig?.socialStart || '17:00')}"></div>
                    <div><label class="small-note" for="pt-tt-eng">English</label><input id="pt-tt-eng" type="time" class="input" value="${esc(effectiveSettings.timetableConfig?.englishStart || '19:15')}"></div>
                  </div>
                </div>
                <div class="form-field form-field-full">
                  <button type="submit" class="btn btn-primary" id="pt-save-btn" ${!navigator.onLine ? 'disabled' : ''}>Save Today&rsquo;s Targets &amp; Assigned Chapters</button>
                </div>
              </form>
            </div>

            <div class="card">
              <h2 class="section-heading">Student Security &amp; Session Management</h2>
              <form id="par-reset-pw-form" class="stack" style="gap:10px;margin-bottom:18px;">
                <div class="form-field">
                  <label class="form-label" for="par-stu-pw">Reset Student Password (<code>ali.raja</code>)</label>
                  <input id="par-stu-pw" type="password" minlength="8" class="input" required placeholder="New password (min 8 characters)">
                </div>
                <button type="submit" class="btn btn-primary btn-sm" ${!navigator.onLine ? 'disabled' : ''}>Update Student Password &amp; Sign Out Old Sessions</button>
              </form>

              <h3 style="margin:0 0 8px;font-size:0.95rem;color:var(--navy-900);">Active Student Sessions (${(serverMeta.sessions || []).length})</h3>
              ${(serverMeta.sessions || []).length > 0 ? `
                <div class="stack" style="gap:8px;margin-bottom:14px;">
                  ${serverMeta.sessions.map((s) => `
                    <div class="card card-compact" style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
                      <div>
                        <div class="small-note"><strong>${esc((s.userAgent || '').slice(0, 55))}</strong></div>
                        <div class="small-note">Last active: ${new Date(s.lastSeenAt).toLocaleString()}</div>
                      </div>
                      <button type="button" class="btn btn-danger btn-sm" data-revoke-sess="${esc(s.sessionId)}">Revoke</button>
                    </div>
                  `).join('')}
                </div>
              ` : '<p class="small-note">No active student sessions on server.</p>'}
              <button type="button" class="btn btn-secondary btn-sm" id="par-export-backup">Export Full JSON Backup</button>
            </div>
          </div>

          <div class="card">
            <div class="row-wrap" style="justify-content:space-between;margin-bottom:10px;">
              <div>
                <h2 class="section-heading" style="margin:0;">Gemini AI API Keys (Auto-Fallback Pool)</h2>
                <p class="small-note" style="margin:4px 0 0;">Load-balanced automatically across active keys.</p>
              </div>
              <span class="badge badge-sky" id="par-gem-active-badge">
                ${(serverMeta.geminiKeys || []).filter((k) => k.status !== 'rate_limited').length} Active / ${(serverMeta.geminiKeys || []).length} Saved${serverMeta.envGeminiKeyConfigured ? ' + Env' : ''}
              </span>
            </div>
            <form id="par-gemini-add-form" class="form-grid" style="margin-bottom:16px;">
              <div class="form-field">
                <label class="form-label" for="par-gem-label">Key Label (Optional)</label>
                <input id="par-gem-label" type="text" class="input" maxlength="60" placeholder="e.g. Backup Key 1">
              </div>
              <div class="form-field">
                <label class="form-label" for="par-gem-keys">Gemini API Key(s)</label>
                <textarea id="par-gem-keys" class="textarea" style="min-height:48px;" placeholder="AIzaSy... (one or multiple lines)" required></textarea>
              </div>
              <div class="form-field form-field-full row-wrap" style="justify-content:space-between;gap:8px;">
                <div class="row-wrap" style="gap:8px;">
                  <button type="button" class="btn btn-secondary btn-sm" id="par-gem-reset-cd" ${(serverMeta.geminiKeys || []).length === 0 || !navigator.onLine ? 'disabled' : ''}>Reset Cooldowns</button>
                  <button type="button" class="btn btn-secondary btn-sm" id="par-gem-test-all" ${((serverMeta.geminiKeys || []).length === 0 && !serverMeta.envGeminiKeyConfigured) || !navigator.onLine ? 'disabled' : ''}>Test All Keys Live</button>
                </div>
                <button type="submit" class="btn btn-primary btn-sm" ${!navigator.onLine ? 'disabled' : ''}>Add Gemini API Key(s)</button>
              </div>
            </form>
            <div id="par-gem-test-results" class="hidden" style="margin-bottom:14px;"></div>
            <div id="par-gem-keys-list">${buildGeminiKeysListHtml(serverMeta.geminiKeys || [], esc)}</div>
          </div>

          <div class="card card-sky" id="par-push-section">
            <div class="row-wrap" style="justify-content:space-between;margin-bottom:8px;">
              <div>
                <h2 class="section-heading" style="margin:0;">Ali&rsquo;s iPad Study Alerts &amp; Custom Parent Message</h2>
                <p class="small-note" style="margin:4px 0 0;">Check timetable &amp; push reminder, test notification, ya direct custom message bhejein Ali ke iPad par.</p>
              </div>
              <span class="badge badge-neutral" id="par-push-devices-badge">Checking devices...</span>
            </div>
            <div class="row-wrap" style="gap:8px;margin-bottom:12px;">
              <button type="button" class="btn btn-primary btn-sm" id="par-push-tick" ${!navigator.onLine ? 'disabled' : ''}>Check Timetable &amp; Remind Ali Now</button>
              <button type="button" class="btn btn-secondary btn-sm" id="par-push-test" ${!navigator.onLine ? 'disabled' : ''}>Send Test Alert to iPad</button>
            </div>
            <form id="par-custom-push-form" class="card card-compact stack" style="gap:8px;background:var(--white);">
              <strong style="font-size:0.88rem;color:var(--navy-900);">Send Custom Alert Message to Ali&rsquo;s iPad</strong>
              <div class="row-wrap" style="gap:8px;align-items:center;">
                <input id="par-cp-title" type="text" class="input" maxlength="80" value="Parent Reminder — ALI RAJA" style="max-width:240px;">
                <input id="par-cp-body" type="text" class="input" maxlength="250" placeholder="e.g. Ali beta, Maths Chapter 2 ka Revision complete karo!" style="flex:1;min-width:200px;" required>
                <button type="submit" class="btn btn-primary btn-sm" id="par-cp-send" ${!navigator.onLine ? 'disabled' : ''}>Send to iPad</button>
              </div>
            </form>
            <div id="par-push-feedback" class="small-note" style="margin-top:8px;"></div>
          </div>

          <div class="card">
            <h2 class="section-heading">Recent AI Activity Monitor (${(serverMeta.recentAiLogs || []).length})</h2>
            ${(serverMeta.recentAiLogs || []).length > 0 ? `
              <div class="table-wrap">
                <table class="data-table">
                  <thead><tr><th>Time</th><th>Action</th><th>Model</th><th>Chapter</th></tr></thead>
                  <tbody>
                    ${(serverMeta.recentAiLogs || []).slice(0, 12).map((log) => `
                      <tr>
                        <td>${new Date(log.createdAt).toLocaleString()}</td>
                        <td><span class="badge badge-sky">${esc(log.action || 'ai')}</span></td>
                        <td><code>${esc(log.model || 'gemini')}</code></td>
                        <td>${esc(chapterMap.get(log.chapterId)?.title || log.chapterId || '—')}</td>
                      </tr>
                    `).join('')}
                  </tbody>
                </table>
              </div>
            ` : '<p class="small-note" style="margin:0;">No recent AI generation logs.</p>'}
          </div>
        </div>
      `;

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
          if (noteLbl) noteLbl.textContent = planDateTarget === 'tomorrow' ? "Tomorrow's (Kal) Study Focus Note for Ali" : "Today's Study Focus Note for Ali";
          const assignLbl = panel.querySelector('#pt-assign-lbl');
          if (assignLbl) assignLbl.textContent = planDateTarget === 'tomorrow' ? "Assign Tomorrow's Chapters (Max 8)" : "Assign Today's Chapters (Max 8)";
          const saveBtn = panel.querySelector('#pt-save-btn');
          if (saveBtn) saveBtn.textContent = planDateTarget === 'tomorrow' ? "Save Tomorrow's Targets & Chapters" : "Save Today's Targets & Chapters";
          updateAssignCount();
        });
      });
      panel.querySelector('#pt-assigned-search')?.addEventListener('input', (ev) => {
        const q = ev.target.value.trim().toLowerCase();
        panel.querySelectorAll('[data-assign-label]').forEach((lbl) => {
          lbl.hidden = q.length > 0 && !lbl.getAttribute('data-assign-label').includes(q);
        });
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
            negativeMarking: Boolean(panel.querySelector('#pt-neg-on')?.checked),
            negativeMarkValue: Number(panel.querySelector('#pt-neg-val')?.value || 0.25),
            targetExamDate: panel.querySelector('#pt-examdate')?.value || '2027-05-15',
            strictStudyOrder: Boolean(panel.querySelector('#pt-strict-order')?.checked),
            timetableConfig: {
              alertsEnabled: Boolean(panel.querySelector('#pt-alerts-on')?.checked),
              wakeupStart: panel.querySelector('#pt-tt-wake')?.value || '08:00',
              mathStart: panel.querySelector('#pt-tt-math')?.value || '13:15',
              scienceStart: panel.querySelector('#pt-tt-sci')?.value || '15:00',
              socialStart: panel.querySelector('#pt-tt-sst')?.value || '17:00',
              englishStart: panel.querySelector('#pt-tt-eng')?.value || '19:15'
            }
          });
          if (res.settings) await global.ARStorage.saveSettings(res.settings);
          if (res.studyPlan) serverMeta.studyPlan = res.studyPlan;
          if (res.tomorrowPlan) serverMeta.tomorrowPlan = res.tomorrowPlan;
          global.ARApp.showToast(
            planDateTarget === 'tomorrow'
              ? "Tomorrow's targets & chapters saved for Ali!"
              : "Today's targets & assigned chapters saved for Ali!",
            'success'
          );
          renderParentDashboard(container);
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
          renderParentDashboard(container);
        } catch (err) {
          global.ARApp.showToast(err.message || 'Password reset failed.', 'danger');
        }
      });

      panel.querySelectorAll('[data-revoke-sess]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          await global.ARApi.parentAction('revoke_session', { sessionId: btn.getAttribute('data-revoke-sess') });
          global.ARApp.showToast('Student session revoked.', 'success');
          renderParentDashboard(container);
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

      panel.querySelector('#par-gemini-add-form')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const label = panel.querySelector('#par-gem-label')?.value.trim() || '';
        const keysText = panel.querySelector('#par-gem-keys')?.value.trim() || '';
        try {
          const res = await global.ARApi.parentAction('add_gemini_keys', { label, keysText });
          global.ARApp.showToast(`Added ${res.addedCount || 0} Gemini API key(s)!`, 'success');
          renderParentDashboard(container);
        } catch (err) {
          global.ARApp.showToast(err.message || 'Could not add Gemini API key(s).', 'danger');
        }
      });

      function bindRemoveGeminiKeyButtons() {
        panel.querySelectorAll('[data-rem-gkey]').forEach((btn) => {
          btn.addEventListener('click', async () => {
            try {
              await global.ARApi.parentAction('remove_gemini_key', { keyId: btn.getAttribute('data-rem-gkey') });
              global.ARApp.showToast('Gemini API key removed.', 'success');
              renderParentDashboard(container);
            } catch (err) {
              global.ARApp.showToast(err.message || 'Could not remove key.', 'danger');
            }
          });
        });
      }
      bindRemoveGeminiKeyButtons();

      panel.querySelector('#par-gem-reset-cd')?.addEventListener('click', async () => {
        try {
          await global.ARApi.parentAction('reset_gemini_cooldowns', {});
          global.ARApp.showToast('All Gemini key cooldowns reset.', 'success');
          renderParentDashboard(container);
        } catch (err) {
          global.ARApp.showToast(err.message || 'Could not reset cooldowns.', 'danger');
        }
      });

      panel.querySelector('#par-gem-test-all')?.addEventListener('click', async () => {
        const btn = panel.querySelector('#par-gem-test-all');
        const box = panel.querySelector('#par-gem-test-results');
        if (btn) { btn.disabled = true; btn.textContent = 'Testing Keys Live...'; }
        if (box) { box.classList.remove('hidden'); box.innerHTML = '<div class="notice-banner is-info">Testing saved Gemini API keys...</div>'; }
        try {
          const res = await global.ARApi.parentAction('test_gemini_keys', {});
          const list = Array.isArray(res.results) ? res.results : [];
          if (Array.isArray(res.geminiKeys)) {
            const listEl = panel.querySelector('#par-gem-keys-list');
            const badgeEl = panel.querySelector('#par-gem-active-badge');
            if (listEl) { listEl.innerHTML = buildGeminiKeysListHtml(res.geminiKeys, esc); bindRemoveGeminiKeyButtons(); }
            if (badgeEl) badgeEl.textContent = `${res.geminiKeys.filter((k) => k.status !== 'rate_limited').length} Active / ${res.geminiKeys.length} Saved${serverMeta.envGeminiKeyConfigured ? ' + Env' : ''}`;
          }
          if (box) {
            box.innerHTML = `
              <div class="card card-compact card-sky">
                <div style="font-weight:700;color:var(--navy-900);margin-bottom:8px;">Live API Health Check: ${res.healthyCount || 0} / ${res.totalTested || list.length} Keys Healthy</div>
                <div class="stack" style="gap:6px;">
                  ${list.map((r) => `
                    <div class="row-wrap" style="justify-content:space-between;gap:8px;padding:6px 8px;background:var(--white);border-radius:6px;border:1px solid var(--border-light);">
                      <div><strong>${esc(r.label)}</strong> <code>${esc(r.maskedKey)}</code></div>
                      <span class="badge ${r.ok ? 'badge-success' : (r.transientError ? 'badge-warning' : 'badge-danger')}">${r.ok ? 'Healthy ✓' : esc((r.error || 'Error').slice(0, 60))}</span>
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
          if (btn) { btn.disabled = !navigator.onLine; btn.textContent = 'Test All Keys Live'; }
        }
      });

      (async () => {
        const badgeEl = panel.querySelector('#par-push-devices-badge');
        const tickBtn = panel.querySelector('#par-push-tick');
        const testBtn = panel.querySelector('#par-push-test');
        const feedbackEl = panel.querySelector('#par-push-feedback');
        if (navigator.onLine && badgeEl) {
          try {
            const st = await global.ARApi.getPushStatus();
            const cnt = Number(st?.subscribedDevices) || 0;
            badgeEl.className = `badge ${cnt > 0 ? 'badge-success' : 'badge-warning'}`;
            badgeEl.textContent = cnt > 0 ? `${cnt} iPad / Device Subscribed` : 'No Device Subscribed Yet';
          } catch (_err) {
            badgeEl.textContent = 'Status Unavailable';
          }
        }
        tickBtn?.addEventListener('click', async () => {
          tickBtn.disabled = true;
          try {
            const res = await global.ARApi.triggerPushTick();
            if (feedbackEl) {
              feedbackEl.textContent = res.sent > 0
                ? `Sent reminder for slot "${res.slot}" (stage ${(res.stage || 0) + 1}) to ${res.sent} device(s).`
                : `Checked timetable (${res.slot || 'off-hours'}): ${res.skipped || 'no alert needed right now'}.`;
            }
            global.ARApp.showToast(res.sent > 0 ? 'Reminder sent to Ali’s iPad!' : `Checked: ${res.skipped || 'No reminder needed'}`, res.sent > 0 ? 'success' : 'info');
          } catch (err) {
            global.ARApp.showToast(err.message || 'Could not run timetable push check.', 'danger');
          } finally {
            tickBtn.disabled = !navigator.onLine;
          }
        });
        testBtn?.addEventListener('click', async () => {
          testBtn.disabled = true;
          try {
            const res = await global.ARApi.sendTestPush();
            if (feedbackEl) feedbackEl.textContent = `Test alert delivered to ${res.sent || 0} device(s).`;
            global.ARApp.showToast(`Test alert sent to ${res.sent || 0} device(s)!`, 'success');
          } catch (err) {
            if (feedbackEl) feedbackEl.textContent = err.message || 'Could not send test alert.';
            global.ARApp.showToast(err.message || 'Test alert failed.', 'warning');
          } finally {
            testBtn.disabled = !navigator.onLine;
          }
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
            if (feedbackEl) feedbackEl.textContent = `Custom alert delivered to ${res.sent || 0} device(s).`;
            global.ARApp.showToast(`Message sent to ${res.sent || 0} device(s)!`, 'success');
            if (panel.querySelector('#par-cp-body')) panel.querySelector('#par-cp-body').value = '';
          } catch (err) {
            if (feedbackEl) feedbackEl.textContent = err.message || 'Could not send message.';
            global.ARApp.showToast(err.message || 'Custom alert failed.', 'warning');
          } finally {
            if (sendBtn) sendBtn.disabled = !navigator.onLine;
          }
        });
      })();
    }

    switchParentTab(activeTab);
  }

  global.ARParent = { renderParentDashboard };
})(window);
