/* =========================================================
   ALI RAJA | practice.js
   10 Independent Sections (110 Exact Chapters/Topics)
   5 Independent Chapter Sections:
   1. AI Notes | 2. Daily MCQ Exam | 3. Chapter Test |
   4. Revision & Mistakes | 5. Vocabulary Builder
   ========================================================= */

(function (global) {
  'use strict';

  const LETTERS = ['A', 'B', 'C', 'D'];
  const PRACTICE_BATCH_SIZE = 20;
  const TARGET_ROTATION_POOL_SIZE = 500;
  let activeSession = null;
  let currentSectionFilter = 'all';
  let currentChapterSearch = '';
  let activePdfBlobUrl = null;
  let subjectsRenderSeq = 0;
  let activeChapterCtx = null;
  let activeSectionTimerCleanup = null;
  const chapterRemoteSyncAt = new Map();
  const chapterVisitRecordedAt = new Map();
  const CHAPTER_REMOTE_SYNC_TTL_MS = 45000;
  const CHAPTER_VISIT_SYNC_TTL_MS = 30000;

  function revokeActivePdfUrl() {
    if (activePdfBlobUrl) {
      try { URL.revokeObjectURL(activePdfBlobUrl); } catch (_err) {}
      activePdfBlobUrl = null;
    }
  }

  function stopActiveSectionTimer() {
    if (typeof activeSectionTimerCleanup === 'function') {
      try { activeSectionTimerCleanup(); } catch (_err) {}
      activeSectionTimerCleanup = null;
    }
  }

  function fmtStudyDuration(totalSec) {
    const s = Math.max(0, Math.floor(Number(totalSec) || 0));
    const hrs = Math.floor(s / 3600);
    const mins = Math.floor((s % 3600) / 60);
    const secs = s % 60;
    const pad = (n) => String(n).padStart(2, '0');
    if (hrs > 0) return `${hrs}h ${pad(mins)}m ${pad(secs)}s`;
    return `${pad(mins)}m ${pad(secs)}s`;
  }

  function attachSectionStudyTimer({
    panel,
    chapterId,
    timeField,
    doneField,
    parentOverrideField,
    chState,
    requiredSeconds,
    toggleBtnSelector,
    hostSelector,
    label,
    subHint,
    doneLabel,
    idleLabel,
    isDone
  }) {
    stopActiveSectionTimer();
    const esc = global.ARAnalytics.escapeHtml;
    const reqSec = Math.max(0, Math.round(Number(requiredSeconds) || 0));
    let totalSec = Math.max(0, Math.floor(Number(chState?.[timeField] || 0)));
    let unsavedSec = 0;
    let lastActivityMs = Date.now();
    let cleaned = false;

    const host = hostSelector ? panel.querySelector(hostSelector) : null;
    if (host) {
      host.innerHTML = `
        <div class="sec-timer-box" style="padding:10px 12px;border-radius:12px;border:1px solid var(--border);background:var(--surface-2, var(--white));margin-top:8px;">
          <div class="row-wrap" style="justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px;">
            <div class="row-wrap" style="gap:8px;align-items:center;">
              <span class="badge badge-sky" data-timer-state>● Active Reading</span>
              <strong style="font-size:0.86rem;color:var(--navy-900);" data-timer-readout>00m 00s</strong>
            </div>
            <span class="small-note" data-timer-goal></span>
          </div>
          <div class="progress-track" style="height:6px;">
            <div class="progress-fill" data-timer-fill style="width:0%;"></div>
          </div>
          ${subHint ? `<div class="small-note" style="margin-top:6px;">${esc(subHint)}</div>` : ''}
        </div>
      `;
    }

    const stateBadge = host?.querySelector('[data-timer-state]');
    const readoutEl = host?.querySelector('[data-timer-readout]');
    const goalEl = host?.querySelector('[data-timer-goal]');
    const fillEl = host?.querySelector('[data-timer-fill]');

    function isSectionDoneNow() {
      if (typeof isDone === 'function') return Boolean(isDone());
      if (doneField === 'aiNotesDone') return Boolean(chState?.aiNotesDone || chState?.notesRead);
      return Boolean(chState?.[doneField]);
    }

    function syncUi() {
      const done = isSectionDoneNow();
      const byParent = Boolean(parentOverrideField && chState?.[parentOverrideField]);
      const metTarget = reqSec === 0 || totalSec >= reqSec;
      const unlocked = metTarget || byParent || done || Boolean(chState?.[doneField]);
      const remSec = Math.max(0, reqSec - totalSec);
      const pct = reqSec > 0 ? Math.min(100, Math.round((totalSec / reqSec) * 100)) : 100;

      if (readoutEl) {
        readoutEl.textContent = reqSec > 0
          ? `${fmtStudyDuration(totalSec)} / ${fmtStudyDuration(reqSec)}`
          : fmtStudyDuration(totalSec);
      }
      if (fillEl) fillEl.style.width = `${pct}%`;
      if (goalEl) {
        if (done && byParent && !metTarget) goalEl.textContent = '✓ Marked by Parent';
        else if (metTarget) goalEl.textContent = '✓ Target Reached — Mark/Unmark Unlocked';
        else goalEl.textContent = `${fmtStudyDuration(remSec)} left to unlock Mark Complete`;
      }

      const btn = toggleBtnSelector ? panel.querySelector(toggleBtnSelector) : null;
      if (btn) {
        btn.disabled = !unlocked;
        if (done) {
          btn.className = 'btn btn-success btn-sm';
          btn.textContent = byParent && !metTarget ? `${doneLabel} (Parent)` : doneLabel;
        } else if (unlocked) {
          btn.className = 'btn btn-primary btn-sm';
          btn.textContent = idleLabel;
        } else {
          btn.className = 'btn btn-subtle btn-sm';
          btn.textContent = `🔒 ${fmtStudyDuration(remSec)} left`;
          btn.title = `${label} complete karne ke liye ${fmtStudyDuration(reqSec)} active reading zaroori hai`;
        }
      }
    }

    function updateActiveBadge(active) {
      if (!stateBadge) return;
      if (document.visibilityState !== 'visible') {
        stateBadge.className = 'badge badge-neutral';
        stateBadge.textContent = '⏸ Paused (Tab Hidden)';
      } else if (!active) {
        stateBadge.className = 'badge badge-warning';
        stateBadge.textContent = '⏸ Idle (>90s) — Scroll/Tap to Resume';
      } else {
        stateBadge.className = 'badge badge-success';
        stateBadge.textContent = '● Active Reading';
      }
    }

    function flushTime() {
      if (unsavedSec <= 0) return;
      const toSave = totalSec;
      unsavedSec = 0;
      if (chState) chState[timeField] = toSave;
      global.ARStorage.saveChapterState(chapterId, { [timeField]: toSave }).catch(() => {});
    }

    function markActivity() {
      lastActivityMs = Date.now();
    }

    const activityEvents = ['pointerdown', 'keydown', 'touchstart', 'wheel', 'scroll'];
    activityEvents.forEach((ev) => window.addEventListener(ev, markActivity, { passive: true }));
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') flushTime();
      else lastActivityMs = Date.now();
      updateActiveBadge(document.visibilityState === 'visible' && (Date.now() - lastActivityMs <= 90000));
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', flushTime);

    syncUi();
    updateActiveBadge(document.visibilityState === 'visible');

    const intervalId = window.setInterval(() => {
      if (cleaned || !document.body.contains(panel)) {
        cleanup();
        return;
      }
      const isVisible = document.visibilityState === 'visible';
      const isInteracting = (Date.now() - lastActivityMs) <= 90000;
      const isActive = isVisible && isInteracting;
      updateActiveBadge(isActive);
      if (isActive) {
        totalSec += 1;
        unsavedSec += 1;
        if (chState) chState[timeField] = totalSec;
        if (unsavedSec >= 15 || (reqSec > 0 && totalSec === reqSec)) {
          flushTime();
        }
        syncUi();
      }
    }, 1000);

    function cleanup() {
      if (cleaned) return;
      cleaned = true;
      window.clearInterval(intervalId);
      activityEvents.forEach((ev) => window.removeEventListener(ev, markActivity));
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', flushTime);
      flushTime();
      if (activeSectionTimerCleanup === cleanup) activeSectionTimerCleanup = null;
    }

    activeSectionTimerCleanup = cleanup;
    return {
      getTotalSec: () => totalSec,
      isUnlocked: () => reqSec === 0 || totalSec >= reqSec || Boolean(parentOverrideField && chState?.[parentOverrideField]) || isSectionDoneNow(),
      refreshUi: syncUi,
      flush: flushTime,
      stop: cleanup
    };
  }

  function syllabusBadge(status) {
    if (status === 'verified_official') return '<span class="badge badge-success">Verified JMI Syllabus</span>';
    return '<span class="badge badge-sky">Reference Book Syllabus</span>';
  }

  function importanceBadge(imp) {
    if (imp === 'high') return '<span class="badge badge-danger">High Exam Weight</span>';
    if (imp === 'moderate') return '<span class="badge badge-warning">Moderate Weight</span>';
    if (imp === 'low') return '<span class="badge badge-neutral">Low Weight</span>';
    return '<span class="badge badge-neutral">Weight: Unverified</span>';
  }

  function difficultyBadge(diff) {
    if (diff === 'Easy') return '<span class="badge badge-success">Easy</span>';
    if (diff === 'Hard' || diff === 'Difficult') return '<span class="badge badge-warning">Hard</span>';
    return '<span class="badge badge-navy">Moderate</span>';
  }

  function revisionBadge(status) {
    if (status === 'Completed' || status === 'Revised') return `<span class="badge badge-success">${status}</span>`;
    if (status === 'Weak — Needs Revision') return '<span class="badge badge-danger">Weak — Needs Revision</span>';
    if (status === 'In Progress') return '<span class="badge badge-sky">In Progress</span>';
    return '<span class="badge badge-neutral">Not Started</span>';
  }

  function getChapterFullPool(chapterId, subjectId, curatedQuestions) {
    const activeQuestions = (curatedQuestions || []).filter((q) => !q || !q.disabledByParent);
    if (global.ARGenerator && typeof global.ARGenerator.buildChapterRotationalPool === 'function') {
      return global.ARGenerator.buildChapterRotationalPool(chapterId, subjectId, activeQuestions, TARGET_ROTATION_POOL_SIZE);
    }
    return activeQuestions.filter((q) => (q.chapter || q.chapterId) === chapterId);
  }

  function shuffleArray(items) {
    const shuffled = [...items];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    return shuffled;
  }

  function renderSubjectCover(subject, index, esc) {
    const themes = [
      ['#145B75', '#29A79B'], ['#304B86', '#7185C5'], ['#126A66', '#78B966'],
      ['#1D7185', '#55B7C0'], ['#8C4E55', '#E28F72'], ['#8B562C', '#D6A14B'],
      ['#176B8A', '#4FA7C2'], ['#5C4B84', '#A579B8'], ['#46705C', '#A4B96A'],
      ['#A04E57', '#E9A15F']
    ];
    const motifs = [
      '<path d="M28 52h44v44H28zM38 62h24v24H38z"/><circle cx="50" cy="74" r="6"/>',
      '<path d="M27 86 51 38l24 48H27zM39 70h24"/><circle cx="51" cy="62" r="8"/>',
      '<circle cx="51" cy="64" r="9"/><ellipse cx="51" cy="64" rx="33" ry="13"/><ellipse cx="51" cy="64" rx="13" ry="33"/>',
      '<path d="M51 92c-24-14-26-38-2-53 20 16 21 38 2 53zM49 85 60 56M49 74l-10-12"/>',
      '<path d="M27 45h17c9 0 14 5 14 14v34c0-9-5-14-14-14H27zM75 45H58v48c0-9 5-14 17-14h17V45z"/>',
      '<path d="M51 39v50M33 48h36M29 48l-9 23h18L29 48zM73 48 64 71h18L73 48zM36 91h30"/>',
      '<circle cx="51" cy="65" r="31"/><path d="M20 65h62M51 34c12 13 12 49 0 62M51 34c-12 13-12 49 0 62M27 48h48M27 82h48"/>',
      '<path d="M51 37v51M33 47h36M29 47l-9 23h18L29 47zM73 47l-9 23h18L73 47zM35 92h32"/><circle cx="51" cy="37" r="5"/>',
      '<circle cx="34" cy="53" r="11"/><circle cx="68" cy="53" r="11"/><circle cx="51" cy="83" r="11"/><path d="m43 59 7 15 10-15M34 42V32M68 42V32"/>',
      '<path d="M26 48h18c8 0 13 5 13 13v31c0-8-5-13-13-13H26zM76 48H58v44c0-8 5-13 18-13h16V48z"/><path d="m51 31 3 8 8 1-6 5 2 8-7-4-7 4 2-8-6-5 8-1z"/>'
    ];
    const [start, end] = themes[index % themes.length];
    const chapterCount = (subject.chapters || []).length;

    if (subject.coverImage) {
      return `
        <div class="subject-cover subject-cover-custom">
          <img class="subject-cover-photo" src="${esc(subject.coverImage)}" alt="${esc(subject.name)} cover" loading="lazy">
          <span class="subject-cover-photo-badge">${chapterCount} CH</span>
        </div>
      `;
    }

    return `
      <div class="subject-cover" style="--cover-start:${start};--cover-end:${end};">
        <span class="subject-cover-brand">ALI RAJA <span>LEARNING SERIES</span></span>
        <svg class="subject-cover-art" viewBox="0 0 102 112" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${motifs[index % motifs.length]}</svg>
        <span class="subject-cover-title">${esc(subject.shortName || subject.name)}</span>
        <span class="subject-cover-footer">CLASS 8 <span>${chapterCount} CHAPTERS</span></span>
      </div>
    `;
  }

  async function renderSubjectsAndChapters(container, options = {}) {
    const renderToken = ++subjectsRenderSeq;
    const mode = options.mode || 'learn';
    if (Object.prototype.hasOwnProperty.call(options, 'subjectFilter')) {
      const nextFilter = options.subjectFilter || 'all';
      if (nextFilter !== currentSectionFilter) currentChapterSearch = '';
      currentSectionFilter = nextFilter;
    }

    if (options.chapterId) {
      if (options.customQuestions) {
        await startChapterPractice(container, options.chapterId, options.difficulty || 'All', options.customQuestions, options.customTitle, options.onReassessComplete);
        return;
      }
      await renderChapterPage(container, options.chapterId, options.tab || 'video');
      return;
    }

    const [subjects, questions, attempts, mockExams, mistakes, chapterStates, chapterTests, dailyChapterExams, settings] = await Promise.all([
      global.ARStorage.getSubjects(),
      global.ARStorage.getQuestions(),
      global.ARStorage.getAllAttempts(),
      global.ARStorage.getAllMockResults(),
      global.ARStorage.getAllMistakes(),
      global.ARStorage.getAllChapterStates(),
      global.ARStorage.getChapterTestResults(),
      global.ARStorage.getDailyChapterExamResults(),
      global.ARStorage.getSettings()
    ]);

    if (renderToken !== subjectsRenderSeq) return;

    const stats = global.ARAnalytics.buildChapterAndSubjectStats({
      subjects, questions, attempts, mockExams, mistakes, chapterStates, chapterTests, dailyChapterExams
    });
    let dailyMission = null;
    try {
      if (global.ARSchedule?.getDailyFourChapterMission) {
        dailyMission = await global.ARSchedule.getDailyFourChapterMission(subjects, stats.chapterStats, new Date(), { settings, chapterStates });
      }
    } catch (_dmErr) {}

    const esc = global.ARAnalytics.escapeHtml;
    const selectedSubject = currentSectionFilter === 'all' ? null : subjects.find((subject) => subject.id === currentSectionFilter) || null;
    const showBookShelf = mode === 'learn' && !selectedSubject;
    const filteredSections = showBookShelf
      ? []
      : (currentSectionFilter === 'all' ? subjects : subjects.filter((s) => s.id === currentSectionFilter));

    const tabsHtml = mode === 'practice' ? `
      <div class="subject-tabs" role="tablist" aria-label="Filter by Independent Section">
        <button type="button" class="filter-chip ${currentSectionFilter === 'all' ? 'active' : ''}" data-sub="all">
          All 10 Sections (${stats.totalChapters})
        </button>
        ${subjects.map((s) => `
          <button type="button" class="filter-chip ${currentSectionFilter === s.id ? 'active' : ''}" data-sub="${esc(s.id)}">
            ${esc(s.shortName || s.name)} (${(s.chapters || []).length})
          </button>
        `).join('')}
      </div>
    ` : '';

    const searchTerm = currentChapterSearch.trim().toLowerCase();
    const subjectShelfHtml = showBookShelf ? `
      <div class="subject-shelf">
        ${subjects.map((subject, index) => {
          const subjectStat = stats.subjectStats.find((item) => item.id === subject.id) || { completedChapters: 0, totalChapters: (subject.chapters || []).length, accuracy: null };
          const progressPct = subjectStat.totalChapters > 0 ? Math.round((subjectStat.completedChapters / subjectStat.totalChapters) * 100) : 0;
          const subjectLabel = subject.shortName || subject.name;
          const searchable = `${subject.name} ${subjectLabel}`.toLowerCase();
          if (searchTerm && !searchable.includes(searchTerm)) return '';
          return `
            <button type="button" class="subject-book-card" data-select-subject="${esc(subject.id)}" aria-label="Open ${esc(subjectLabel)}, ${(subject.chapters || []).length} chapters">
              ${renderSubjectCover(subject, index, esc)}
              <span class="subject-book-info">
                <span class="subject-book-kicker">${esc(subject.shortName || subject.name)}</span>
                <strong>${esc(subject.name)}</strong>
                <span class="subject-book-meta">${subjectStat.totalChapters} chapters · ${subjectStat.completedChapters} completed</span>
                <span class="progress-track subject-book-progress"><span class="progress-fill" style="width:${progressPct}%;"></span></span>
                <span class="subject-book-open">Open chapters <span aria-hidden="true">&rarr;</span></span>
              </span>
            </button>
          `;
        }).join('')}
      </div>
    ` : '';

    const sectionsHtml = filteredSections.map((sub) => {
      const subStat = stats.subjectStats.find((st) => st.id === sub.id) || { completedChapters: 0, totalChapters: (sub.chapters || []).length };
      const qTerm = currentChapterSearch.trim().toLowerCase();
      const visibleChapters = (sub.chapters || []).filter((ch) => !qTerm || `${ch.bookCode || ''} ${ch.title} ${ch.pages || ''}`.toLowerCase().includes(qTerm));
      if (visibleChapters.length === 0) return '';

      const chaptersHtml = visibleChapters.map((ch) => {
        const chStat = stats.chapterStats[ch.id] || {
          totalQuestionsInBank: 0, attemptsCount: 0, accuracy: 0, progressPct: 0, revisionStatus: 'Not Started', sectionsCompletedCount: 0
        };
        const lockCheck = global.ARSchedule?.isChapterLockedByDailySequence?.(ch.id, subjects, dailyMission, settings);
        const isLocked = Boolean(lockCheck && lockCheck.locked);
        const lockBadgeHtml = isLocked
          ? `<span class="badge ${lockCheck.lockedByParent ? 'badge-danger' : 'badge-warning'}">🔒 ${lockCheck.lockedByParent ? 'Parent Locked' : 'Locked'}</span>`
          : '';
        return `
          <article class="card chapter-card" style="${isLocked ? 'border:1.5px dashed #f59e0b;opacity:0.88;' : ''}">
            <div class="row-wrap" style="justify-content:space-between;">
              <span class="small-note" style="font-weight:700;color:var(--sky-700);">
                ${esc(ch.bookCode || '')} ${ch.pages ? `• pp. ${esc(ch.pages)}` : ''}
              </span>
              <div class="row-wrap" style="gap:6px;">
                ${lockBadgeHtml}
                ${difficultyBadge(ch.difficulty)}
                ${revisionBadge(chStat.revisionStatus)}
              </div>
            </div>

            <div>
              <h3 class="chapter-title">${esc(ch.title)}</h3>
              <p class="small-note" style="margin:5px 0 0;">${esc(sub.name)}</p>
            </div>

            <div class="row-wrap" style="gap:6px;">
              ${syllabusBadge(ch.syllabusStatus)}
              ${importanceBadge(ch.examImportance)}
              <span class="badge badge-neutral">${chStat.sectionsCompletedCount}/5 Sections</span>
              ${(ch.youtubeVideos || []).length > 0 ? `<span class="badge badge-sky">${ch.youtubeVideos.length} Video${ch.youtubeVideos.length > 1 ? 's' : ''}</span>` : ''}
              ${ch.ncertPdf ? '<span class="badge badge-success">NCERT PDF</span>' : ''}
            </div>

            <div>
              <div class="bar-chart-label" style="font-size:0.82rem;margin-bottom:6px;">
                <span>Completion: ${chStat.progressPct}%</span>
                <span>Accuracy: ${chStat.attemptsCount > 0 ? chStat.accuracy + '%' : '—'}</span>
              </div>
              <div class="progress-track">
                <div class="progress-fill" style="width:${chStat.progressPct}%;"></div>
              </div>
            </div>

            <div class="row-wrap" style="margin-top:auto;padding-top:4px;gap:6px;">
              ${mode === 'practice' ? `
                <button type="button" class="btn btn-primary btn-sm" data-prac-ch="${esc(ch.id)}">Practice 20 Qs</button>
                <button type="button" class="btn btn-secondary btn-sm" data-open-chapter="${esc(ch.id)}" data-open-tab="daily_mcq">Daily MCQ</button>
                <button type="button" class="btn btn-subtle btn-sm" data-open-chapter="${esc(ch.id)}" data-open-tab="test">Test</button>
              ` : `
                <button type="button" class="btn btn-primary btn-sm" data-open-chapter="${esc(ch.id)}" data-open-tab="video">Open Chapter</button>
                <button type="button" class="btn btn-secondary btn-sm" data-open-chapter="${esc(ch.id)}" data-open-tab="daily_mcq">Daily MCQ</button>
                <button type="button" class="btn btn-subtle btn-sm" data-open-chapter="${esc(ch.id)}" data-open-tab="test">Test</button>
              `}
            </div>
          </article>
        `;
      }).join('');

      return `
        <section class="learn-subject-group" style="margin-bottom:28px;">
          <div class="section-heading" style="flex-wrap:wrap;">
            <span>${esc(sub.shortName || sub.name)} • ${subStat.totalChapters} chapters</span>
            <span class="badge badge-navy">${subStat.completedChapters}/${subStat.totalChapters} Done</span>
          </div>
          <div class="grid-2">${chaptersHtml}</div>
        </section>
      `;
    }).join('');

    container.innerHTML = `
      <div class="page-header learn-hero">
        <div>
          <span class="learn-kicker">${mode === 'practice' ? 'CHAPTER PRACTICE LIBRARY' : 'YOUR LEARNING LIBRARY'}</span>
          <h1 class="page-title">${showBookShelf ? 'Choose a subject' : (selectedSubject ? esc(selectedSubject.shortName || selectedSubject.name) : (mode === 'practice' ? 'Chapter Practice' : 'Chapters'))}</h1>
          <p class="page-subtitle">${showBookShelf ? 'Open a book to see its chapters and start learning.' : (mode === 'practice' ? 'Launch untimed 20-Q chapter drills, Daily MCQ, or Chapter Test.' : 'Choose a chapter to read, practise, or take a test.')}</p>
        </div>
        <div class="learn-hero-side">
          <div class="learn-unit-count"><strong>${selectedSubject ? (selectedSubject.chapters || []).length : stats.totalChapters}</strong><span>${mode === 'practice' ? 'chapters to practice' : 'chapters to explore'}</span></div>
          ${selectedSubject ? `
            <button type="button" class="btn btn-secondary btn-sm" data-back-subjects>
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 12H5"/><path d="m12 19-7-7 7-7"/></svg>
              All subjects
            </button>
          ` : `
            <button type="button" class="btn btn-secondary btn-sm" data-back-${mode === 'practice' ? 'practice' : 'dash'}>
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 12H5"/><path d="m12 19-7-7 7-7"/></svg>
            ${mode === 'practice' ? 'Practice Hub' : 'Home'}
            </button>
          `}
        </div>
      </div>

      <div class="learn-tools">
        <label class="learn-search-wrap" for="chap-search-input">
          <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/></svg>
          <input id="chap-search-input" type="search" class="input" placeholder="${showBookShelf ? 'Find a subject...' : 'Find a chapter...'}" value="${esc(currentChapterSearch)}">
        </label>
        <span class="learn-progress-count"><strong>${selectedSubject ? (stats.subjectStats.find((item) => item.id === selectedSubject.id)?.completedChapters || 0) : stats.chaptersCompleted}</strong> of ${selectedSubject ? (selectedSubject.chapters || []).length : stats.totalChapters} chapters completed</span>
      </div>

      ${showBookShelf
        ? (subjectShelfHtml || '<div class="card empty-state"><h3>No matching subjects</h3><p>Try another subject name.</p></div>')
        : `${tabsHtml}${sectionsHtml || '<div class="card empty-state"><h3>No matching chapters</h3><p>Clear the search box or switch sections above.</p></div>'}`}
    `;

    container.querySelector('[data-back-dash]')?.addEventListener('click', () => global.ARApp.navigate('dashboard'));
    container.querySelector('[data-back-practice]')?.addEventListener('click', () => global.ARApp.navigate('practice'));
    container.querySelector('[data-back-subjects]')?.addEventListener('click', () => global.ARApp.navigate('learn', { subjectFilter: 'all' }));
    container.querySelector('#chap-search-input').addEventListener('input', async (e) => {
      currentChapterSearch = e.target.value;
      const cursorPosition = e.target.selectionStart;
      await renderSubjectsAndChapters(container, { mode, subjectFilter: currentSectionFilter });
      const searchInput = container.querySelector('#chap-search-input');
      if (searchInput) {
        searchInput.focus({ preventScroll: true });
        if (typeof cursorPosition === 'number') searchInput.setSelectionRange(cursorPosition, cursorPosition);
      }
    });
    container.querySelectorAll('[data-select-subject]').forEach((btn) => {
      btn.addEventListener('click', () => global.ARApp.navigate('learn', { subjectFilter: btn.getAttribute('data-select-subject') }));
    });
    container.querySelectorAll('[data-sub]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const subjectFilter = btn.getAttribute('data-sub');
        if (mode === 'learn') global.ARApp.navigate('learn', { subjectFilter });
        else renderSubjectsAndChapters(container, { mode, subjectFilter });
      });
    });
    container.querySelectorAll('[data-prac-ch]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const chId = btn.getAttribute('data-prac-ch');
        if (!chId) return;
        const chPool = getChapterFullPool(chId, '', questions);
        const easyC = chPool.filter((q) => q.difficulty === 'Easy').length;
        const modC = chPool.filter((q) => q.difficulty === 'Moderate').length;
        const hardC = chPool.filter((q) => q.difficulty === 'Hard' || q.difficulty === 'Difficult').length;
        const dlg = global.ARApp.openCustomDialog(
          'Select Practice Difficulty',
          `
            <div class="stack" style="gap:8px;">
              <button type="button" class="btn btn-primary" data-pick-diff="All">Mixed Practice (${chPool.length} Qs available)</button>
              <button type="button" class="btn btn-secondary" data-pick-diff="Easy" ${easyC === 0 ? 'disabled' : ''}>Easy Level (${easyC} Qs)</button>
              <button type="button" class="btn btn-secondary" data-pick-diff="Moderate" ${modC === 0 ? 'disabled' : ''}>Moderate Level (${modC} Qs)</button>
              <button type="button" class="btn btn-secondary" data-pick-diff="Hard" ${hardC === 0 ? 'disabled' : ''}>Hard Level (${hardC} Qs)</button>
            </div>
          `,
          [{ label: 'Cancel', className: 'btn btn-subtle', close: true }]
        );
        dlg.querySelectorAll('[data-pick-diff]').forEach((dBtn) => {
          dBtn.addEventListener('click', () => {
            const diff = dBtn.getAttribute('data-pick-diff') || 'All';
            global.ARApp.closeDialog();
            startChapterPractice(container, chId, diff, null, null, null, { returnRoute: 'practice' });
          });
        });
      });
    });
    container.querySelectorAll('[data-open-chapter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        global.ARApp.navigate('chapter', {
          chapterId: btn.getAttribute('data-open-chapter'),
          tab: btn.getAttribute('data-open-tab') || 'video'
        });
      });
    });
  }

  async function findChapterAndSection(chapterId) {
    const subjects = await global.ARStorage.getSubjects();
    for (const s of subjects) {
      const ch = (s.chapters || []).find((c) => c.id === chapterId);
      if (ch) return { section: s, chapter: ch, subjects };
    }
    return { section: null, chapter: null, subjects };
  }

  const CHAPTER_FLOW_TABS = [
    { key: 'video', label: '1. Chapter Video', hint: 'Concept video dekhein aur Watch Complete mark karein' },
    { key: 'notes', label: '2. AI Notes', hint: 'Short notes, Hindi summary & formulas revise karein' },
    { key: 'test', label: '3. Chapter Test', hint: 'Topic mastery test se apna level check karein' },
    { key: 'revision', label: '4. Revision & Mistakes', hint: 'Galat sawal & flashcards revise karein' },
    { key: 'vocab', label: '5. Vocabulary', hint: 'Chapter ke English-Hindi keywords yaad karein' },
    { key: 'ncert', label: '6. NCERT Book', hint: 'Textbook pages padhein (dictionary floating ready)' },
    { key: 'daily_mcq', label: '7. Daily MCQ Exam', hint: 'Final exam-style timed MCQ challenge complete karein' }
  ];

  function recomputeStrictBlocked(ctx) {
    if (!ctx) return false;
    const st = ctx.chState || {};
    const stat = ctx.chStat || {};
    const hasWatchedAnyVideo = Boolean(
      st.videoDone ||
      st.videoDoneByParent ||
      (st.watchedVideos && Object.values(st.watchedVideos).some(Boolean))
    );
    const notesDone = Boolean(stat.aiNotesDone || st.aiNotesDone || st.notesRead);
    ctx.strictBlocked = Boolean(ctx.settings?.strictStudyOrder && !notesDone && !hasWatchedAnyVideo);
    return ctx.strictBlocked;
  }

  function buildChapterStepFooterHtml(activeTab, strictBlocked, esc) {
    const idx = CHAPTER_FLOW_TABS.findIndex((t) => t.key === activeTab);
    if (idx < 0) return '';
    const prevTab = idx > 0 ? CHAPTER_FLOW_TABS[idx - 1] : null;
    const nextTab = idx < CHAPTER_FLOW_TABS.length - 1 ? CHAPTER_FLOW_TABS[idx + 1] : null;
    const curTab = CHAPTER_FLOW_TABS[idx];
    return `
      <div class="card card-compact" style="margin-top:14px;border:1px solid var(--border-light);background:var(--bg-soft, var(--white));">
        <div class="row-wrap" style="justify-content:space-between;align-items:center;gap:10px;">
          <div class="small-note" style="margin:0;">
            <strong>Step ${idx + 1} of ${CHAPTER_FLOW_TABS.length}:</strong> ${esc(curTab.hint)}
            ${(activeTab === 'video' || activeTab === 'notes')
              ? (strictBlocked
                ? ' <span class="badge badge-warning" style="margin-left:6px;">🔒 Test abhi locked — Video ya Notes complete karein</span>'
                : ' <span class="badge badge-success" style="margin-left:6px;">🔓 Tests Unlocked!</span>')
              : ''}
          </div>
          <div class="row-wrap" style="gap:8px;">
            ${prevTab ? `<button type="button" class="btn btn-secondary btn-sm" data-step-go="${esc(prevTab.key)}">&larr; ${esc(prevTab.label)}</button>` : ''}
            ${nextTab
              ? `<button type="button" class="btn btn-primary btn-sm" data-step-go="${esc(nextTab.key)}">Next: ${esc(nextTab.label)} &rarr;</button>`
              : `<button type="button" class="btn btn-success btn-sm" data-step-go="revision">Review Progress Summary &rarr;</button>`}
          </div>
        </div>
      </div>
    `;
  }

  function refreshChapterHeaderIndicators(ctx) {
    if (!ctx || !ctx.container) return;
    const { container, chapter, chState, chStat } = ctx;
    const stat = chStat || {};
    const watchedMap = chState?.watchedVideos || {};
    const videoDoneNow = Boolean(chState?.videoDone || chState?.videoDoneByParent || Object.values(watchedMap).some(Boolean));
    const notesDoneNow = Boolean(stat.aiNotesDone || chState?.aiNotesDone || chState?.notesRead);
    const ncertDoneNow = Boolean(chState?.ncertDone || chState?.ncertDoneByParent);
    const coreDoneCount = [notesDoneNow, Boolean(stat.chapterTestDone), Boolean(stat.revisionDone), Boolean(stat.vocabDone), Boolean(stat.dailyMcqDone)].filter(Boolean).length;
    const corePct = Math.round((coreDoneCount / 5) * 100);
    const all7Count = [videoDoneNow, notesDoneNow, Boolean(stat.chapterTestDone), Boolean(stat.revisionDone), Boolean(stat.vocabDone), ncertDoneNow, Boolean(stat.dailyMcqDone)].filter(Boolean).length;
    const all7Pct = Math.round((all7Count / 7) * 100);

    const subEl = container.querySelector('#cp-header-subtitle');
    if (subEl) {
      subEl.innerHTML = `
        Core: <strong>${coreDoneCount}/5 (${corePct}%)</strong> &bull;
        All Steps: <strong>${all7Count}/7 (${all7Pct}%)</strong> &bull;
        Accuracy: <strong>${stat.attemptsCount > 0 ? stat.accuracy + '%' : '—'}</strong> &bull;
        ${global.ARAnalytics.escapeHtml(stat.revisionStatus || '')}
      `;
    }
    const fillEl = container.querySelector('#cp-header-progress');
    if (fillEl) fillEl.style.width = `${corePct}%`;

    const vids = Array.isArray(chapter?.youtubeVideos) ? chapter.youtubeVideos.filter((v) => v && v.videoId).slice(0, 12) : [];
    const tabMap = {
      video: `${videoDoneNow ? '✓ ' : ''}1. Chapter Video${vids.length > 0 ? ` (${vids.length})` : ''}`,
      notes: `${notesDoneNow ? '✓ ' : ''}2. AI Notes`,
      test: `${stat.chapterTestDone ? '✓ ' : ''}3. Chapter Test`,
      revision: `${stat.revisionDone ? '✓ ' : ''}4. Revision & Mistakes`,
      vocab: `${stat.vocabDone ? '✓ ' : ''}5. Vocabulary (${(ctx.glossaryWords || []).length})`,
      ncert: `${ncertDoneNow ? '✓ ' : ''}6. NCERT Book${chapter?.ncertPdf && !ncertDoneNow ? ' 📄' : ''}`,
      daily_mcq: `${stat.dailyMcqDone ? '✓ ' : ''}7. Daily MCQ Exam`,
      concept_guide: `${chState?.conceptGuideDone ? '✓ ' : ''}8. 50-Q Concept Guide`
    };
    container.querySelectorAll('[data-cp-tab]').forEach((btn) => {
      const k = btn.getAttribute('data-cp-tab');
      if (tabMap[k]) btn.textContent = tabMap[k];
    });
  }

  function computeDifficultyBreakdownHtml(attempt, esc) {
    const items = Array.isArray(attempt?.items) ? attempt.items : [];
    if (items.length === 0) return '';
    const buckets = {
      Easy: { ok: 0, total: 0 },
      Moderate: { ok: 0, total: 0 },
      Hard: { ok: 0, total: 0 }
    };
    for (const it of items) {
      const raw = String(it?.questionSnapshot?.difficulty || 'Moderate');
      const key = raw === 'Easy' ? 'Easy' : (raw === 'Hard' || raw === 'Difficult' ? 'Hard' : 'Moderate');
      buckets[key].total += 1;
      if (it?.isCorrect) buckets[key].ok += 1;
    }
    const chips = Object.entries(buckets)
      .filter(([, v]) => v.total > 0)
      .map(([k, v]) => {
        const pct = Math.round((v.ok / v.total) * 100);
        const cls = pct >= 80 ? 'badge-success' : pct >= 50 ? 'badge-sky' : 'badge-warning';
        return `<span class="badge ${cls}">${esc(k)}: ${v.ok}/${v.total}</span>`;
      });
    return chips.length > 0 ? `<div class="row-wrap" style="gap:6px;margin-top:6px;">${chips.join('')}</div>` : '';
  }

  function getWrongDetailsFromAttempt(attempt, chMistakes = []) {
    const items = Array.isArray(attempt?.items) ? attempt.items : [];
    const mistakeById = new Map();
    for (const m of (chMistakes || [])) {
      if (m?.questionId) mistakeById.set(m.questionId, m);
      if (m?.id) mistakeById.set(m.id, m);
    }
    const seen = new Set();
    const entries = [];
    for (const it of items) {
      if (!it || it.isCorrect || !it.questionSnapshot) continue;
      const snap = it.questionSnapshot;
      if (!snap.question || !Array.isArray(snap.options) || snap.options.length < 2) continue;
      const qid = snap.id || it.questionId || snap.question;
      if (seen.has(qid)) continue;
      seen.add(qid);
      const mRec = mistakeById.get(snap.id) || mistakeById.get(it.questionId) || null;
      const isRevised = Boolean(mRec?.revised);
      entries.push({
        question: snap,
        selectedIndex: Number.isInteger(it.selectedIndex) ? it.selectedIndex : null,
        mistakeRecord: mRec,
        isRevised
      });
    }
    return {
      entries,
      wrongQs: entries.map((e) => e.question),
      pendingWrongQs: entries.filter((e) => !e.isRevised).map((e) => e.question),
      revisedWrongQs: entries.filter((e) => e.isRevised).map((e) => e.question)
    };
  }

  function renderChapterExamHistoryCards({ items, mode, emptyText, chMistakes = [], esc }) {
    if (!Array.isArray(items) || items.length === 0) {
      return emptyText ? `<p class="small-note" style="margin:0;">${esc(emptyText)}</p>` : '';
    }
    return `
      <div class="stack" style="gap:10px;">
        ${items.map((item) => {
          const eid = item.id || item.attemptId || '';
          const pct = Number(item.percentage || 0);
          const acc = Number(item.accuracy || 0);
          const wrongInfo = getWrongDetailsFromAttempt(item, chMistakes);
          const totalWrong = wrongInfo.entries.length;
          const pendingLen = wrongInfo.pendingWrongQs.length;
          const revisedLen = wrongInfo.revisedWrongQs.length;
          const jmiSafe = acc >= 80 || pct >= 80;
          const timeText = global.ARTimer?.formatHumanDuration
            ? global.ARTimer.formatHumanDuration(item.timeUsedSec || 0)
            : `${Math.round(Number(item.timeUsedSec || 0))}s`;
          return `
            <div class="card card-compact" style="border:1px solid var(--border-light);">
              <div class="row-wrap" style="justify-content:space-between;align-items:flex-start;gap:8px;">
                <div>
                  <div class="small-note" style="margin:0 0 4px;">${new Date(item.submittedAt).toLocaleString()}</div>
                  <div class="row-wrap" style="gap:6px;align-items:center;">
                    <strong style="color:var(--navy-900);font-size:0.98rem;">${item.correctCount}/${item.totalQuestions} (${pct}%)</strong>
                    <span class="badge ${jmiSafe ? 'badge-success' : 'badge-sky'}">${jmiSafe ? '★ JMI Safe Zone (80%+)' : `Accuracy ${acc}%`}</span>
                    <span class="badge badge-subtle">⏱ ${esc(timeText)}</span>
                    <span class="badge ${item.syncStatus === 'synced' ? 'badge-success' : 'badge-warning'}">${item.syncStatus === 'synced' ? 'Synced' : 'Local'}</span>
                    ${totalWrong > 0 && pendingLen === 0 ? `<span class="badge badge-success">✓ All ${revisedLen} Revised</span>` : ''}
                    ${pendingLen > 0 && revisedLen > 0 ? `<span class="badge badge-sky">✓ ${revisedLen} Revised • ${pendingLen} Pending</span>` : ''}
                  </div>
                  ${computeDifficultyBreakdownHtml(item, esc)}
                </div>
                <div class="row-wrap" style="gap:6px;">
                  ${pendingLen > 0 ? `<button type="button" class="btn btn-warning btn-sm" data-hist-retry="${esc(eid)}" data-hist-mode="${esc(mode)}">Retry ${pendingLen} Wrong (70s/Q)</button>` : ''}
                  ${totalWrong > 0 ? `
                    <button type="button" class="btn ${pendingLen === 0 ? 'btn-success' : 'btn-secondary'} btn-sm" data-hist-view-wrong="${esc(eid)}">
                      ${pendingLen === 0 ? `✓ ${revisedLen} Revised (View)` : `📋 Wrong History (${totalWrong})`}
                    </button>
                  ` : ''}
                  <button type="button" class="btn btn-subtle btn-sm" data-hist-report="${esc(eid)}">Report</button>
                  <button type="button" class="btn btn-primary btn-sm" data-hist-retake="${esc(eid)}" data-hist-mode="${esc(mode)}">Retake</button>
                </div>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `;
  }

  function bindChapterExamHistoryCardActions(panel, rootContainer, chapter, items, emptyTargetTab = 'test', chMistakes = []) {
    const esc = global.ARAnalytics.escapeHtml;

    panel.querySelectorAll('[data-hist-report]').forEach((btn) => {
      btn.addEventListener('click', () => {
        global.ARApp.navigate('results', { reportId: btn.getAttribute('data-hist-report') });
      });
    });

    panel.querySelectorAll('[data-hist-retake]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const eid = btn.getAttribute('data-hist-retake');
        const target = items.find((it) => (it.id === eid || it.attemptId === eid));
        if (!target) return;
        btn.disabled = true;
        btn.textContent = 'Starting...';
        try {
          await global.ARExamination.launchRetakeExam(rootContainer, target);
        } catch (err) {
          global.ARApp.showToast(err.message || 'Could not retake this exam.', 'danger');
          btn.disabled = false;
          btn.textContent = 'Retake';
        }
      });
    });

    const launchWrongPractice = async (qsToRun, labelSuffix, sourceItem = null) => {
      if (!Array.isArray(qsToRun) || qsToRun.length === 0) return;
      // Launch timed 70s/Q Retry Wrong exam when source attempt items are available (updates accuracy & shows full report!)
      if (sourceItem && Array.isArray(sourceItem.items) && sourceItem.items.length > 0 && global.ARExamination?.launchWrongRetryExam) {
        try {
          const pendingIdSet = new Set(qsToRun.map((q) => q.id).filter(Boolean));
          const filteredReport = {
            ...sourceItem,
            items: sourceItem.items.filter((it) => it && !it.isCorrect && (pendingIdSet.size === 0 || pendingIdSet.has(it.questionId)))
          };
          if (filteredReport.items.length > 0) {
            await global.ARExamination.launchWrongRetryExam(rootContainer, filteredReport);
            return;
          }
        } catch (_err) {}
      }
      startChapterPractice(
        rootContainer,
        chapter.id,
        'Mixed',
        qsToRun,
        `${chapter.title} — ${labelSuffix}`,
        async (_passed, info) => {
          const resolvedIds = Array.isArray(info?.correctQuestionIds) ? info.correctQuestionIds : [];
          if (resolvedIds.length > 0 && global.ARStorage?.updateMistake) {
            const solvedSet = new Set(resolvedIds);
            for (const qid of resolvedIds) {
              await global.ARStorage.updateMistake(qid, { revised: true }).catch(() => {});
            }
            if (activeChapterCtx && Array.isArray(activeChapterCtx.chMistakes)) {
              activeChapterCtx.chMistakes = activeChapterCtx.chMistakes.map((m) => (
                (solvedSet.has(m.questionId) || solvedSet.has(m.id)) ? { ...m, revised: true } : m
              ));
            }
            global.ARApp.showToast(`${resolvedIds.length} solved Q(s) marked Revised ✓`, 'success');
          }
        },
        { returnRoute: 'chapter', returnTab: emptyTargetTab }
      );
    };

    panel.querySelectorAll('[data-hist-retry]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const eid = btn.getAttribute('data-hist-retry');
        const target = items.find((it) => (it.id === eid || it.attemptId === eid));
        if (!target) return;
        const wrongInfo = getWrongDetailsFromAttempt(target, chMistakes);
        if (wrongInfo.pendingWrongQs.length === 0) {
          global.ARApp.showToast('Is attempt ke saare wrong questions already Revised ho chuke hain!', 'success');
          return;
        }
        launchWrongPractice(
          wrongInfo.pendingWrongQs,
          `Retry ${wrongInfo.pendingWrongQs.length} Pending (${emptyTargetTab === 'daily_mcq' ? 'Daily MCQ' : 'Chapter Test'})`,
          target
        );
      });
    });

    panel.querySelectorAll('[data-hist-view-wrong]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const eid = btn.getAttribute('data-hist-view-wrong');
        const target = items.find((it) => (it.id === eid || it.attemptId === eid));
        if (!target) return;
        const wrongInfo = getWrongDetailsFromAttempt(target, chMistakes);
        const entries = wrongInfo.entries;
        if (entries.length === 0) {
          global.ARApp.showToast('Is attempt me koi wrong snapshot nahi mila.', 'info');
          return;
        }
        const dlg = global.ARApp.openCustomDialog(
          `Wrong & Revised History (${entries.length} Qs)`,
          `
            <div class="stack" style="gap:10px;">
              <div class="row-wrap" style="justify-content:space-between;align-items:center;gap:8px;">
                <span class="small-note" style="margin:0;">${new Date(target.submittedAt).toLocaleString()} • Score: <strong>${target.correctCount}/${target.totalQuestions} (${target.percentage}%)</strong></span>
                <div class="row-wrap" style="gap:6px;">
                  <span class="badge badge-success">✓ ${wrongInfo.revisedWrongQs.length} Revised</span>
                  ${wrongInfo.pendingWrongQs.length > 0 ? `<span class="badge badge-warning">${wrongInfo.pendingWrongQs.length} Pending</span>` : ''}
                </div>
              </div>
              <div class="stack" style="gap:8px;max-height:56vh;overflow-y:auto;">
                ${entries.map((e, idx) => {
                  const q = e.question;
                  const chosenTxt = e.selectedIndex !== null ? `${LETTERS[e.selectedIndex] || '?'}. ${q.options?.[e.selectedIndex] || ''}` : 'Unattempted';
                  const corrTxt = `${LETTERS[q.correctIndex] || 'A'}. ${q.options?.[q.correctIndex] || ''}`;
                  const histEvents = Array.isArray(e.mistakeRecord?.revisionHistory) ? e.mistakeRecord.revisionHistory.slice(-3) : [];
                  return `
                    <div class="card card-compact" style="border-left:4px solid ${e.isRevised ? 'var(--success-border, #16a34a)' : 'var(--warning-border, #d97706)'};">
                      <div class="row-wrap" style="justify-content:space-between;gap:6px;margin-bottom:4px;">
                        <span class="badge badge-navy">Q${idx + 1}${q.difficulty ? ` • ${esc(q.difficulty)}` : ''}</span>
                        <span class="badge ${e.isRevised ? 'badge-success' : 'badge-warning'}">${e.isRevised ? '✓ Revised' : 'Pending Revision'}</span>
                      </div>
                      <div style="font-weight:700;color:var(--navy-900);margin-bottom:6px;">${esc(q.question)}</div>
                      <div class="small-note">Your pick: <strong style="color:var(--danger-text);">${esc(chosenTxt)}</strong> &bull; Correct: <strong style="color:var(--success-text);">${esc(corrTxt)}</strong></div>
                      ${q.explanation ? `<div class="small-note" style="margin-top:4px;">${esc(q.explanation)}</div>` : ''}
                      ${histEvents.length > 0 ? `
                        <div class="row-wrap" style="gap:6px;margin-top:6px;">
                          ${histEvents.map((ev) => {
                            const lbl = ev.action === 'retried_pass'
                              ? '✓ Retried & Solved'
                              : (ev.action === 'marked_revised'
                                ? '✓ Marked Revised'
                                : (ev.action === 'ai_remedy'
                                  ? '✨ AI Remedy'
                                  : (ev.action === 'reopened' ? '↺ Reopened' : 'Missed')));
                            const badgeCls = ev.action === 'missed'
                              ? 'badge-danger'
                              : (ev.action === 'ai_remedy' ? 'badge-sky' : (ev.action === 'reopened' ? 'badge-warning' : 'badge-success'));
                            const dt = ev.at ? new Date(ev.at).toLocaleDateString() : '';
                            return `<span class="badge ${badgeCls}" style="font-size:0.7rem;">${lbl}${dt ? ` (${dt})` : ''}</span>`;
                          }).join('')}
                        </div>
                      ` : ''}
                    </div>
                  `;
                }).join('')}
              </div>
              <div class="row-wrap" style="justify-content:flex-end;gap:8px;">
                ${wrongInfo.pendingWrongQs.length > 0 ? `<button type="button" class="btn btn-warning btn-sm" id="hist-dlg-retry-pending">Retry ${wrongInfo.pendingWrongQs.length} Pending</button>` : ''}
                <button type="button" class="btn btn-primary btn-sm" id="hist-dlg-practice-all">Practice All ${entries.length} Again</button>
              </div>
            </div>
          `,
          [{ label: 'Close', className: 'btn btn-secondary', close: true }],
          { wide: true }
        );
        dlg?.querySelector('#hist-dlg-retry-pending')?.addEventListener('click', () => {
          global.ARApp.closeDialog();
          launchWrongPractice(wrongInfo.pendingWrongQs, `Retry ${wrongInfo.pendingWrongQs.length} Pending`, target);
        });
        dlg?.querySelector('#hist-dlg-practice-all')?.addEventListener('click', () => {
          global.ARApp.closeDialog();
          launchWrongPractice(wrongInfo.wrongQs, `Re-Practice ${entries.length} Wrong History`, target);
        });
      });
    });
  }

  function renderActiveChapterTabPanel(ctx, activeTab) {
    const { container, section, chapter, chStat, chState, aiNotesDoc, glossaryWords, dailyChapterExams, practiceRotation, chMistakes, settings } = ctx;
    const esc = global.ARAnalytics.escapeHtml;
    const ensureChQuestions = () => {
      if (!ctx.chQuestions) {
        ctx.chQuestions = getChapterFullPool(chapter.id, section.id, ctx.curatedQuestions);
      }
      return ctx.chQuestions;
    };
    const panel = container.querySelector('#cp-tab-panel');
    if (!panel) return;
    ctx.activeTab = activeTab;
    recomputeStrictBlocked(ctx);
    revokeActivePdfUrl();
    stopActiveSectionTimer();

    panel.innerHTML = `<div id="cp-tab-inner"></div><div id="cp-step-footer">${buildChapterStepFooterHtml(activeTab, ctx.strictBlocked, esc)}</div>`;
    const innerPanel = panel.querySelector('#cp-tab-inner');
    const footerEl = panel.querySelector('#cp-step-footer');

    container.querySelectorAll('[data-cp-tab]').forEach((btn) => {
      const isAct = btn.getAttribute('data-cp-tab') === activeTab;
      btn.classList.toggle('active', isAct);
      if (isAct && typeof btn.scrollIntoView === 'function') {
        try { btn.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' }); } catch (_e) {}
      }
    });
    container.querySelectorAll('[data-jump-ch]').forEach((btn) => {
      const targetId = btn.getAttribute('data-jump-ch');
      btn.onclick = () => global.ARApp.navigate('chapter', { chapterId: targetId, tab: activeTab });
    });

    footerEl?.querySelectorAll('[data-step-go]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextStep = btn.getAttribute('data-step-go');
        if (nextStep) {
          global.ARApp.navigate('chapter', { chapterId: chapter.id, tab: nextStep });
        }
      });
    });

    if (activeTab === 'video') {
      renderChapterVideoTab(innerPanel, container, section, chapter, chState, ctx, ensureChQuestions());
    } else if (activeTab === 'notes') {
      renderAiNotesTab(innerPanel, container, section, chapter, chState, aiNotesDoc, glossaryWords, ensureChQuestions(), settings, ctx);
    } else if (activeTab === 'daily_mcq') {
      renderDailyMcqExamTab(innerPanel, container, section, chapter, ensureChQuestions(), dailyChapterExams, practiceRotation, ctx.geminiLocks || {}, ctx.strictBlocked, chState, ctx.chMistakes, ctx.mathConceptGuide);
    } else if (activeTab === 'test') {
      renderChapterTestTab(innerPanel, container, section, chapter, ensureChQuestions(), chStat.testHistory, ctx.chMistakes, ctx.geminiLocks || {}, ctx.strictBlocked, chState, ctx.mathConceptGuide);
    } else if (activeTab === 'concept_guide') {
      renderMathConceptGuideTab(innerPanel, container, section, chapter, chState, ctx.mathConceptGuide, ensureChQuestions(), ctx.settings);
    } else if (activeTab === 'revision') {
      renderRevisionTab(innerPanel, container, chapter, chStat, chState, ctx.chMistakes, aiNotesDoc, glossaryWords, section);
    } else if (activeTab === 'ncert') {
      renderNcertBookTab(innerPanel, container, section, chapter, chState, settings);
    } else {
      global.ARVocab.renderChapterVocabTab(innerPanel, container, chapter, chState, () => renderChapterPage(container, chapter.id, 'vocab', { skipRemoteSync: true, forceFullRender: true }));
    }

    if (activeTab === 'revision' || activeTab === 'test' || activeTab === 'daily_mcq') {
      Promise.all([
        global.ARStorage.getAllMistakes(),
        global.ARStorage.getAllChapterStates()
      ]).then(([freshMistakes, freshStates]) => {
        if (!activeChapterCtx || activeChapterCtx !== ctx || ctx.activeTab !== activeTab) return;
        const freshChState = freshStates[chapter.id] || ctx.chState || {};
        const vocabIdSet = new Set((ctx.glossaryWords || []).map((w) => w.wordId).filter(Boolean));
        const nextMistakes = freshMistakes.filter((m) => (
          m.chapter === chapter.id || (m.vocabWordId && vocabIdSet.has(m.vocabWordId))
        ));
        const prevSig = `${(ctx.chMistakes || []).length}:${(ctx.chMistakes || []).filter((m) => m.revised).length}`;
        const nextSig = `${nextMistakes.length}:${nextMistakes.filter((m) => m.revised).length}`;
        const normState = (s) => JSON.stringify({
          ...(s || {}),
          lastVisitedAt: 0,
          updatedAt: 0
        });
        const stateSig = normState(freshChState) !== normState(ctx.chState);
        if (prevSig !== nextSig || stateSig) {
          ctx.chMistakes = nextMistakes;
          ctx.chState = { ...ctx.chState, ...freshChState };
          refreshChapterHeaderIndicators(ctx);
          renderActiveChapterTabPanel(ctx, activeTab);
        }
      }).catch(() => {});
    }
  }

  function trySwitchChapterTab(container, chapterId, tab = 'video') {
    const validTabs = new Set(['video', 'notes', 'daily_mcq', 'test', 'revision', 'vocab', 'ncert', 'concept_guide']);
    const nextTab = validTabs.has(tab) ? tab : 'video';
    if (!activeChapterCtx || activeChapterCtx.container !== container || activeChapterCtx.chapter.id !== chapterId) {
      return false;
    }
    if (!container.querySelector('#cp-tab-panel')) {
      activeChapterCtx = null;
      return false;
    }
    renderActiveChapterTabPanel(activeChapterCtx, nextTab);
    return true;
  }

  function syncChapterDetailInBackground(container, chapterId, snapshot) {
    if (!navigator.onLine || !global.ARApi?.getCsrfToken()) return;
    const nowMs = Date.now();
    const lastSync = chapterRemoteSyncAt.get(chapterId) || 0;
    if (nowMs - lastSync < CHAPTER_REMOTE_SYNC_TTL_MS) return;
    chapterRemoteSyncAt.set(chapterId, nowMs);

    global.ARApi.fetchChapterDetail(chapterId).then(async (detail) => {
      if (!detail) return;
      let changed = false;

      if (detail.chapter) {
        const prevCh = snapshot.chapter;
        const nextCh = { ...prevCh, ...detail.chapter };
        const prevKey = JSON.stringify({
          v: prevCh.youtubeVideos || [],
          p: prevCh.ncertPdf?.uploadId || null,
          n: prevCh.parentNote || '',
          d: prevCh.parentDocMeta?.updatedAt || null
        });
        const nextKey = JSON.stringify({
          v: nextCh.youtubeVideos || [],
          p: nextCh.ncertPdf?.uploadId || null,
          n: nextCh.parentNote || '',
          d: nextCh.parentDocMeta?.updatedAt || null
        });
        if (prevKey !== nextKey) changed = true;
        const updatedSubjects = snapshot.subjects.map((s) => (
          s.id === snapshot.section.id
            ? { ...s, chapters: (s.chapters || []).map((c) => (c.id === chapterId ? nextCh : c)) }
            : s
        ));
        await global.ARStorage.saveSubjects(updatedSubjects);
      }

      if (detail.aiNotes) {
        const nextSig = JSON.stringify({
          u: detail.aiNotes.updatedAt || '',
          m: detail.aiNotes.model || '',
          p: detail.aiNotes.promptVersion || '',
          s: detail.aiNotes.source || ''
        });
        const prevSig = snapshot.aiNotesDoc
          ? JSON.stringify({
              u: snapshot.aiNotesDoc.updatedAt || '',
              m: snapshot.aiNotesDoc.model || '',
              p: snapshot.aiNotesDoc.promptVersion || '',
              s: snapshot.aiNotesDoc.source || ''
            })
          : '';
        if (nextSig !== prevSig) {
          await global.ARStorage.saveDownloadedAiNotes(chapterId, detail.aiNotes);
          changed = true;
        }
      }

      if (detail.mathConceptGuide && Array.isArray(detail.mathConceptGuide.items)) {
        const nextCgSig = `${detail.mathConceptGuide.items.length}:${detail.mathConceptGuide.updatedAt || ''}`;
        const prevCgSig = snapshot.mathConceptGuide && Array.isArray(snapshot.mathConceptGuide.items)
          ? `${snapshot.mathConceptGuide.items.length}:${snapshot.mathConceptGuide.updatedAt || ''}`
          : '';
        if (nextCgSig !== prevCgSig) {
          await global.ARStorage.saveMathConceptGuide?.(chapterId, detail.mathConceptGuide);
          changed = true;
        }
      }

      if (Array.isArray(detail.glossary) && detail.glossary.length > 0) {
        const nextVocabSig = `${detail.glossary.length}:${detail.glossary[0]?.wordId || ''}:${detail.glossary[detail.glossary.length - 1]?.wordId || ''}`;
        const prevVocabSig = `${snapshot.glossaryWords.length}:${snapshot.glossaryWords[0]?.wordId || ''}:${snapshot.glossaryWords[snapshot.glossaryWords.length - 1]?.wordId || ''}`;
        if (nextVocabSig !== prevVocabSig) {
          await global.ARStorage.saveVocabularyList(detail.glossary);
          changed = true;
        }
      }

      if (changed && activeChapterCtx && activeChapterCtx.container === container && activeChapterCtx.chapter.id === chapterId) {
        const activeEl = document.activeElement;
        const isTyping = activeEl && (activeEl.id === 'cp-custom-notes' || activeEl.id === 'vb-search');
        if (!isTyping && container.querySelector('#cp-tab-panel')) {
          renderChapterPage(container, chapterId, activeChapterCtx.activeTab, { skipRemoteSync: true, forceFullRender: true });
        }
      }
    }).catch(() => {});
  }

  async function renderChapterPage(container, chapterId, activeTab = 'video', options = {}) {
    const validTabs = new Set(['video', 'notes', 'daily_mcq', 'test', 'revision', 'vocab', 'ncert', 'concept_guide']);
    if (!validTabs.has(activeTab)) activeTab = 'video';

    if (!options.forceFullRender && trySwitchChapterTab(container, chapterId, activeTab)) {
      return;
    }

    revokeActivePdfUrl();
    const [
      { section, chapter, subjects },
      questions,
      attempts,
      mockExams,
      mistakes,
      chapterStates,
      chapterTests,
      dailyChapterExams,
      aiNotesDoc,
      glossaryWords,
      practiceRotation,
      geminiLocks,
      mathConceptGuide,
      settings
    ] = await Promise.all([
      findChapterAndSection(chapterId),
      global.ARStorage.getQuestions(),
      global.ARStorage.getAllAttempts(),
      global.ARStorage.getAllMockResults(),
      global.ARStorage.getAllMistakes(),
      global.ARStorage.getAllChapterStates(),
      global.ARStorage.getChapterTestResults(chapterId),
      global.ARStorage.getDailyChapterExamResults(chapterId),
      global.ARStorage.getDownloadedAiNotes(chapterId),
      global.ARStorage.getAllVocabulary(chapterId),
      global.ARStorage.getChapterPracticeRotation(chapterId),
      global.ARStorage.getGeminiLocks ? global.ARStorage.getGeminiLocks() : {},
      global.ARStorage.getMathConceptGuide ? global.ARStorage.getMathConceptGuide(chapterId) : null,
      global.ARStorage.getSettings()
    ]);

    if (!chapter || !section) {
      activeChapterCtx = null;
      global.ARApp.showToast('Chapter not found.', 'warning');
      return renderSubjectsAndChapters(container, { mode: 'learn' });
    }

    const nowMs = Date.now();
    const updatedStates = {
      ...chapterStates,
      [chapterId]: {
        ...(chapterStates[chapterId] || {}),
        lastVisitedAt: nowMs
      }
    };
    const lastVisitSync = chapterVisitRecordedAt.get(chapterId) || 0;
    if (nowMs - lastVisitSync >= CHAPTER_VISIT_SYNC_TTL_MS) {
      chapterVisitRecordedAt.set(chapterId, nowMs);
      global.ARStorage.saveChapterState(chapterId, { lastVisitedAt: nowMs }).catch(() => {});
    }

    const stats = global.ARAnalytics.buildChapterAndSubjectStats({
      subjects, questions, attempts, mockExams, mistakes, chapterStates: updatedStates, chapterTests, dailyChapterExams
    });

    // Enforce mandatory daily sequence lock (SST -> Science -> English -> Maths)
    if (global.ARSchedule?.getDailyFourChapterMission && global.ARSchedule?.isChapterLockedByDailySequence) {
      try {
        const dailyMission = await global.ARSchedule.getDailyFourChapterMission(subjects, stats.chapterStats, new Date(), { settings, chapterStates: updatedStates });
        const lockCheck = global.ARSchedule.isChapterLockedByDailySequence(chapterId, subjects, dailyMission, settings);
        if (lockCheck && lockCheck.locked) {
          const active = dailyMission.activeTrack;
          global.ARSchedule.announceVoiceEvent?.('sequence_locked', {
            label: lockCheck.trackItem?.label || section.shortName || section.name,
            lockedByLabel: lockCheck.lockedByLabel
          });
          container.innerHTML = `
            <div class="card" style="max-width:560px;margin:28px auto;text-align:center;border:2px dashed #f59e0b;background:#fffbeb;">
              <div style="font-size:2.4rem;margin-bottom:8px;">🔒</div>
              <h2 class="section-heading" style="color:var(--navy-900);margin-bottom:6px;">
                ${global.ARAnalytics.escapeHtml(lockCheck.trackItem?.label || 'Subject')} Abhi Locked Hai
              </h2>
              <p style="color:#92400e;font-weight:600;margin:0 0 14px;">
                ${global.ARAnalytics.escapeHtml(lockCheck.message || 'Pehle wala subject complete karo.')}
              </p>
              <div class="row-wrap" style="justify-content:center;gap:8px;">
                ${active?.chapter ? `<button type="button" class="btn btn-primary" id="seq-jump-active">Go to ${global.ARAnalytics.escapeHtml(active.label)}: ${global.ARAnalytics.escapeHtml(active.chapter.title)} &rarr;</button>` : ''}
                <button type="button" class="btn btn-secondary" id="seq-back-dash">Back to Dashboard</button>
              </div>
            </div>
          `;
          container.querySelector('#seq-jump-active')?.addEventListener('click', () => {
            global.ARApp.navigate('chapter', { chapterId: active.chapter.id, tab: active.nextTab || 'notes' });
          });
          container.querySelector('#seq-back-dash')?.addEventListener('click', () => {
            global.ARApp.navigate('dashboard');
          });
          return;
        }
      } catch (_seqErr) {}
    }

    const chStat = stats.chapterStats[chapterId];
    const curatedQuestions = questions.filter((q) => (q.chapter || q.chapterId) === chapterId);
    const vocabIdSet = new Set((glossaryWords || []).map((w) => w.wordId).filter(Boolean));
    const chMistakes = mistakes.filter((m) => m.chapter === chapterId || (m.vocabWordId && vocabIdSet.has(m.vocabWordId)));
    const chState = updatedStates[chapterId] || {};
    const esc = global.ARAnalytics.escapeHtml;
    const videos = Array.isArray(chapter.youtubeVideos) ? chapter.youtubeVideos.filter((v) => v && v.videoId).slice(0, 12) : [];
    const videoDoneNow = Boolean(chState.videoDone || chState.videoDoneByParent || (chState.watchedVideos && Object.values(chState.watchedVideos).some(Boolean)));
    const all7Count = Number(chStat.allTabsCompletedCount ?? (chStat.sectionsCompletedCount + (videoDoneNow ? 1 : 0) + (chState.ncertDone ? 1 : 0)));
    const all7Pct = Number(chStat.allTabsProgressPct ?? Math.round((all7Count / 7) * 100));

    const sectionChapters = section.chapters || [];
    const curPos = sectionChapters.findIndex((c) => c.id === chapterId);
    const prevChapter = curPos > 0 ? sectionChapters[curPos - 1] : null;
    const nextChapter = curPos >= 0 && curPos < sectionChapters.length - 1 ? sectionChapters[curPos + 1] : null;

    container.innerHTML = `
      <div class="page-header">
        <div>
          <div class="row-wrap" style="gap:6px;margin-bottom:8px;">
            <span class="badge badge-navy">${esc(section.name)}</span>
            ${chapter.bookCode ? `<span class="badge badge-sky">${esc(chapter.bookCode)}${chapter.pages ? ` • pp. ${esc(chapter.pages)}` : ''}</span>` : ''}
            ${difficultyBadge(chapter.difficulty)}
            ${importanceBadge(chapter.examImportance)}
          </div>
          <h1 class="page-title">${esc(chapter.title)}</h1>
          <p class="page-subtitle" id="cp-header-subtitle">
            Core: <strong>${chStat.sectionsCompletedCount}/5 (${chStat.progressPct}%)</strong> •
            All Steps: <strong>${all7Count}/7 (${all7Pct}%)</strong> •
            Accuracy: <strong>${chStat.attemptsCount > 0 ? chStat.accuracy + '%' : '—'}</strong> •
            ${esc(chStat.revisionStatus)}
          </p>
        </div>
        <div class="row-wrap" style="gap:8px;">
          <button type="button" class="btn btn-sky btn-sm" id="cp-buddy-btn">Ask AI Buddy</button>
          <button type="button" class="btn btn-secondary btn-sm" id="cp-back-section">&larr; ${esc(section.shortName || section.name)}</button>
        </div>
      </div>

      <div class="progress-track" style="margin-bottom:16px;">
        <div class="progress-fill" id="cp-header-progress" style="width:${chStat.progressPct}%;"></div>
      </div>

      ${chapter.parentNote ? `
        <div class="notice-banner" style="margin-bottom:16px;">
          <div>
            <strong>Parent Guidance Note:</strong> ${esc(chapter.parentNote)}
          </div>
        </div>
      ` : ''}

      <div class="chapter-tabs" role="tablist" aria-label="Chapter Sections">
        <button type="button" class="chapter-tab-btn ${activeTab === 'video' ? 'active' : ''}" data-cp-tab="video">
          ${videoDoneNow ? '✓ ' : ''}1. Chapter Video ${videos.length > 0 ? `(${videos.length})` : ''}
        </button>
        <button type="button" class="chapter-tab-btn ${activeTab === 'notes' ? 'active' : ''}" data-cp-tab="notes">
          ${chStat.aiNotesDone ? '✓ ' : ''}2. AI Notes
        </button>
        <button type="button" class="chapter-tab-btn ${activeTab === 'test' ? 'active' : ''}" data-cp-tab="test">
          ${chStat.chapterTestDone ? '✓ ' : ''}3. Chapter Test
        </button>
        <button type="button" class="chapter-tab-btn ${activeTab === 'revision' ? 'active' : ''}" data-cp-tab="revision">
          ${chStat.revisionDone ? '✓ ' : ''}4. Revision &amp; Mistakes
        </button>
        <button type="button" class="chapter-tab-btn ${activeTab === 'vocab' ? 'active' : ''}" data-cp-tab="vocab">
          ${chStat.vocabDone ? '✓ ' : ''}5. Vocabulary (${glossaryWords.length})
        </button>
        <button type="button" class="chapter-tab-btn ${activeTab === 'ncert' ? 'active' : ''}" data-cp-tab="ncert">
          ${chState.ncertDone ? '✓ ' : ''}6. NCERT Book ${chapter.ncertPdf && !chState.ncertDone ? '📄' : ''}
        </button>
        <button type="button" class="chapter-tab-btn ${activeTab === 'daily_mcq' ? 'active' : ''}" data-cp-tab="daily_mcq">
          ${chStat.dailyMcqDone ? '✓ ' : ''}7. Daily MCQ Exam
        </button>
        ${supportsConceptGuide(section, chapter, mathConceptGuide, settings) ? `
          <button type="button" class="chapter-tab-btn ${activeTab === 'concept_guide' ? 'active' : ''}" data-cp-tab="concept_guide">
            ${chState.conceptGuideDone ? '✓ ' : ''}${global.ARAnalytics.escapeHtml(getSubjectGuideProfile(section, chapter, settings)?.tabLabel || '8. 50-Q Concept Guide')} ${mathConceptGuide?.items?.length ? `(${mathConceptGuide.items.length})` : ''}
          </button>
        ` : ''}
      </div>

      <div id="cp-tab-panel"></div>

      <div class="row-wrap" style="justify-content:space-between;margin-top:20px;">
        ${prevChapter ? `<button type="button" class="btn btn-secondary btn-sm" data-jump-ch="${esc(prevChapter.id)}">&larr; ${esc(prevChapter.title)}</button>` : '<span></span>'}
        ${nextChapter ? `<button type="button" class="btn btn-secondary btn-sm" data-jump-ch="${esc(nextChapter.id)}">${esc(nextChapter.title)} &rarr;</button>` : '<span></span>'}
      </div>
    `;

    container.querySelector('#cp-back-section').addEventListener('click', () => {
      global.ARApp.goBack('learn', { subjectFilter: section.id });
    });
    container.querySelector('#cp-buddy-btn').addEventListener('click', () => {
      global.ARStudyBuddy.openStudyBuddy({ chapter });
    });
    container.querySelectorAll('[data-cp-tab]').forEach((btn) => {
      btn.addEventListener('click', () => global.ARApp.navigate('chapter', {
        chapterId,
        tab: btn.getAttribute('data-cp-tab')
      }));
    });

    const hasWatchedAnyVideo = Boolean(
      chState?.videoDone ||
      chState?.videoDoneByParent ||
      (chState?.watchedVideos && Object.values(chState.watchedVideos).some(Boolean))
    );
    const strictBlocked = Boolean(settings?.strictStudyOrder && !chStat.aiNotesDone && !hasWatchedAnyVideo);

    activeChapterCtx = {
      container,
      section,
      chapter,
      subjects,
      curatedQuestions,
      chQuestions: null,
      chStat,
      chState,
      aiNotesDoc,
      glossaryWords,
      dailyChapterExams,
      practiceRotation,
      geminiLocks,
      strictBlocked,
      chMistakes,
      mathConceptGuide,
      settings,
      activeTab
    };

    renderActiveChapterTabPanel(activeChapterCtx, activeTab);

    if (!options.skipRemoteSync) {
      syncChapterDetailInBackground(container, chapterId, {
        chapter,
        section,
        subjects,
        aiNotesDoc,
        mathConceptGuide,
        glossaryWords
      });
    }
  }

  function renderChapterVideoTab(panel, rootContainer, section, chapter, chState = {}, ctx = null, chQuestions = []) {
    const esc = global.ARAnalytics.escapeHtml;
    const videos = Array.isArray(chapter.youtubeVideos)
      ? chapter.youtubeVideos.filter((v) => v && v.videoId).slice(0, 12)
      : [];

    if (videos.length === 0) {
      panel.innerHTML = `
        <div class="card empty-state">
          <span class="badge badge-warning">Parent Controlled</span>
          <h3>No Chapter Video Added Yet</h3>
          <p class="small-note" style="max-width:460px;margin:8px auto 16px;">
            Only videos added by Parent for <strong>${esc(chapter.title)}</strong> can be opened and watched here inside the app.
          </p>
          <button type="button" class="btn btn-primary btn-sm" id="cv-go-notes">Go to 2. AI Notes &rarr;</button>
        </div>
      `;
      panel.querySelector('#cv-go-notes')?.addEventListener('click', () => {
        global.ARApp.navigate('chapter', { chapterId: chapter.id, tab: 'notes' });
      });
      return;
    }

    let selectedIdx = 0;
    const watchedMap = { ...(chState.watchedVideos || {}) };
    const videoNotesMap = { ...(chState.videoNotes || {}) };
    const videoReqSec = Math.max(0, Number(ctx?.settings?.videoMinSeconds ?? 180));

    panel.innerHTML = `
      <div class="stack">
        <div id="cv-timer-host"></div>
        <div id="cv-player-body"></div>
      </div>
    `;

    const bodyEl = panel.querySelector('#cv-player-body');
    const videoTimerCtrl = attachSectionStudyTimer({
      panel,
      chapterId: chapter.id,
      timeField: 'videoTimeSec',
      doneField: 'videoDone',
      parentOverrideField: 'videoDoneByParent',
      chState,
      requiredSeconds: videoReqSec,
      toggleBtnSelector: '#cv-mark-watched',
      hostSelector: '#cv-timer-host',
      label: 'Chapter Video',
      subHint: videoReqSec > 0
        ? `Video dhyaan se dekhein — ${Math.round(videoReqSec / 60)} min active watch ke baad Mark Watched ✓ unlock hoga (tab switch/90s idle par pause).`
        : '',
      doneLabel: '✓ Watched',
      idleLabel: 'Mark Watched ✓',
      isDone: () => {
        const cur = videos[selectedIdx] || videos[0];
        return Boolean(cur && watchedMap[cur.videoId]);
      }
    });

    function fmtMmSs(totalSec) {
      const s = Math.max(0, Math.floor(Number(totalSec) || 0));
      const mm = String(Math.floor(s / 60)).padStart(2, '0');
      const ss = String(s % 60).padStart(2, '0');
      return `${mm}:${ss}`;
    }

    let autoPlayNext = true;
    let ytMsgHandler = null;

    function drawPlayer(autoplay = false) {
      if (ytMsgHandler) {
        window.removeEventListener('message', ytMsgHandler);
        ytMsgHandler = null;
      }
      const current = videos[selectedIdx] || videos[0];
      const isPurePlaylist = Boolean(current.playlistId && String(current.videoId || '').startsWith('pl_'));
      const originParam = `&enablejsapi=1&origin=${encodeURIComponent(window.location.origin)}`;
      const embedUrl = isPurePlaylist
        ? `https://www.youtube-nocookie.com/embed/videoseries?list=${encodeURIComponent(current.playlistId)}&rel=0&modestbranding=1&playsinline=1${originParam}${autoplay ? '&autoplay=1' : ''}`
        : `https://www.youtube-nocookie.com/embed/${encodeURIComponent(current.videoId)}?${current.playlistId ? `list=${encodeURIComponent(current.playlistId)}&` : ''}rel=0&modestbranding=1&playsinline=1&iv_load_policy=3${originParam}${autoplay ? '&autoplay=1' : ''}`;
      const isWatched = Boolean(watchedMap[current.videoId]);
      const curNotes = Array.isArray(videoNotesMap[current.videoId]) ? videoNotesMap[current.videoId] : [];
      const watchedTotal = videos.filter((v) => watchedMap[v.videoId]).length;
      const unlockedNow = videoTimerCtrl.isUnlocked() || isWatched;

      bodyEl.innerHTML = `
        <div class="stack">
          ${!navigator.onLine ? `
            <div class="notice-banner is-warning">
              <div><strong>Offline Mode:</strong> Connect to the internet to stream YouTube chapter videos inside the app.</div>
            </div>
          ` : ''}

          <div class="yt-watch-shell">
            <div class="yt-primary-col">
              <div class="yt-player-frame">
                ${navigator.onLine ? `
                  <iframe
                    id="cv-yt-iframe"
                    src="${embedUrl}"
                    title="${esc(current.title || chapter.title)}"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                    referrerpolicy="strict-origin-when-cross-origin"
                    allowfullscreen
                  ></iframe>
                ` : `
                  <div class="yt-offline-placeholder">
                    <img src="https://i.ytimg.com/vi/${encodeURIComponent(current.videoId)}/hqdefault.jpg" alt="${esc(current.title)}">
                    <div class="yt-offline-overlay">Internet connection required to play video</div>
                  </div>
                `}
              </div>

              <div class="yt-video-meta card card-compact">
                <div class="row-wrap" style="justify-content:space-between;align-items:flex-start;gap:10px;">
                  <div>
                    <h2 class="yt-video-title">${esc(current.title || `Chapter Video ${selectedIdx + 1}`)}</h2>
                    <div class="yt-channel-row">
                      <span class="yt-channel-avatar">AR</span>
                      <div>
                        <div class="yt-channel-name">${esc(section.shortName || section.name)} • ${esc(chapter.title)}</div>
                        <div class="small-note">Video ${selectedIdx + 1} of ${videos.length} (${watchedTotal}/${videos.length} Watched) • Plays inside ALI RAJA</div>
                      </div>
                    </div>
                  </div>
                  <div class="row-wrap" style="gap:6px;">
                    <button type="button" class="btn ${isWatched ? 'btn-success' : 'btn-primary'} btn-sm" id="cv-mark-watched" ${!unlockedNow ? 'disabled' : ''}>
                      ${isWatched ? '✓ Watched' : 'Mark Watched ✓'}
                    </button>
                    ${videos.length > 1 ? `<button type="button" class="btn btn-secondary btn-sm" id="cv-next-vid">Next Video &rarr;</button>` : ''}
                    ${chQuestions.length > 0 ? `<button type="button" class="btn btn-sky btn-sm" id="cv-recall-btn" title="Quick 3-Question recall check">🧠 Quick Recall (3 Qs)</button>` : ''}
                    <button type="button" class="btn btn-subtle btn-sm" id="cv-ask-ai" ${!navigator.onLine ? 'disabled' : ''}>Ask AI Doubt</button>
                  </div>
                </div>
              </div>

              <div class="card card-compact card-sky">
                <strong style="color:var(--navy-900);display:block;margin-bottom:6px;">Timestamp Video Notes</strong>
                <form id="cv-note-form" class="row-wrap" style="gap:8px;margin-bottom:${curNotes.length > 0 ? '10px' : '0'};">
                  <div class="row-wrap" style="gap:4px;align-items:center;">
                    <input id="cv-note-time" type="text" class="input" style="max-width:92px;" maxlength="15" placeholder="${fmtMmSs(videoTimerCtrl.getTotalSec())}">
                    <button type="button" class="btn btn-subtle btn-sm" id="cv-fill-time" title="Fill current timer timestamp">⏱</button>
                  </div>
                  <input id="cv-note-text" type="text" class="input" style="flex:1;min-width:180px;" maxlength="280" placeholder="Write key formula or point from this timestamp..." required>
                  <button type="submit" class="btn btn-primary btn-sm">Save Note</button>
                </form>
                ${curNotes.length > 0 ? `
                  <div class="stack" style="gap:6px;">
                    ${curNotes.map((n, nIdx) => `
                      <div class="row-wrap" style="justify-content:space-between;gap:8px;padding:6px 8px;background:var(--white);border-radius:6px;border:1px solid var(--border-light);">
                        <div class="small-note" style="margin:0;">
                          ${n.time ? `<span class="badge badge-navy" style="margin-right:6px;">${esc(n.time)}</span>` : ''}
                          <span>${esc(n.note)}</span>
                        </div>
                        <button type="button" class="btn btn-ghost btn-sm" data-cv-del-note="${nIdx}" aria-label="Delete video note">&times;</button>
                      </div>
                    `).join('')}
                  </div>
                ` : ''}
              </div>
            </div>

            <aside class="yt-playlist-panel card card-compact" aria-label="Chapter Video Playlist">
              <div class="row-wrap" style="justify-content:space-between;margin-bottom:8px;">
                <strong style="color:var(--navy-900);">Chapter Videos</strong>
                <span class="badge badge-navy">${watchedTotal}/${videos.length} Watched</span>
              </div>
              ${videos.length > 1 ? `
                <label class="row-wrap" style="gap:6px;font-size:0.78rem;font-weight:700;margin-bottom:8px;cursor:pointer;">
                  <input type="checkbox" id="cv-autoplay-next" ${autoPlayNext ? 'checked' : ''}>
                  Auto-Play Next Video (1 &rarr; 2 &rarr; 3 &rarr; 4)
                </label>
              ` : ''}
              <div class="yt-playlist-list">
                ${videos.map((vid, idx) => `
                  <button type="button" class="yt-playlist-item ${idx === selectedIdx ? 'is-active' : ''}" data-yt-idx="${idx}">
                    <div class="yt-thumb-wrap">
                      ${String(vid.videoId || '').startsWith('pl_')
                        ? '<div style="width:100%;height:100%;display:flex;align-items:center;justify-content:center;background:#0f172a;color:#38bdf8;font-weight:800;font-size:0.78rem;">📃 Playlist</div>'
                        : `<img src="https://i.ytimg.com/vi/${encodeURIComponent(vid.videoId)}/hqdefault.jpg" alt="" loading="lazy">`}
                      <span class="yt-thumb-badge">${idx === selectedIdx ? 'Playing' : (watchedMap[vid.videoId] ? '✓' : `#${idx + 1}`)}</span>
                    </div>
                    <div class="yt-item-info">
                      <div class="yt-item-title">${watchedMap[vid.videoId] ? '✓ ' : ''}${esc(vid.title || `Chapter Video ${idx + 1}`)}</div>
                      <div class="yt-item-sub">${esc(chapter.title)}</div>
                    </div>
                  </button>
                `).join('')}
              </div>
            </aside>
          </div>
        </div>
      `;

      bodyEl.querySelector('#cv-autoplay-next')?.addEventListener('change', (ev) => {
        autoPlayNext = Boolean(ev.target.checked);
      });

      const ytFrame = bodyEl.querySelector('#cv-yt-iframe');
      if (ytFrame && videos.length > 1) {
        const sendYtListen = () => {
          try {
            ytFrame.contentWindow?.postMessage(JSON.stringify({ event: 'listening', id: 'cv-yt-iframe' }), '*');
          } catch (_e) {}
        };
        ytFrame.addEventListener('load', sendYtListen);
        ytMsgHandler = (ev) => {
          if (!ev || !ev.origin || !ev.origin.includes('youtube')) return;
          let msg = null;
          try {
            msg = typeof ev.data === 'string' ? JSON.parse(ev.data) : ev.data;
          } catch (_e) { return; }
          if (msg && msg.event === 'infoDelivery' && msg.info && msg.info.playerState === 0) {
            if (!autoPlayNext) return;
            if (selectedIdx + 1 < videos.length) {
              watchedMap[current.videoId] = true;
              const allDoneNow = videos.every((v) => watchedMap[v.videoId]);
              global.ARStorage.saveChapterState(chapter.id, {
                watchedVideos: watchedMap,
                videoDone: allDoneNow || Object.values(watchedMap).some(Boolean)
              }).catch(() => {});
              selectedIdx += 1;
              global.ARApp.showToast(`Video #${selectedIdx} finished — Next Video #${selectedIdx + 1} shuru ho raha hai ▶`, 'info');
              drawPlayer(true);
            }
          }
        };
        window.addEventListener('message', ytMsgHandler);
      }

      bodyEl.querySelectorAll('[data-yt-idx]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const nextIdx = Number(btn.getAttribute('data-yt-idx'));
          if (nextIdx !== selectedIdx) {
            selectedIdx = nextIdx;
            drawPlayer(true);
          }
        });
      });

      bodyEl.querySelector('#cv-mark-watched')?.addEventListener('click', async () => {
        if (!watchedMap[current.videoId] && !videoTimerCtrl.isUnlocked()) return;
        videoTimerCtrl.flush();
        watchedMap[current.videoId] = !watchedMap[current.videoId];
        const anyWatched = Object.values(watchedMap).some(Boolean);
        chState.watchedVideos = watchedMap;
        chState.videoDone = anyWatched;
        chState.videoTimeSec = videoTimerCtrl.getTotalSec();
        await global.ARStorage.saveChapterState(chapter.id, {
          watchedVideos: watchedMap,
          videoDone: anyWatched,
          videoTimeSec: chState.videoTimeSec
        });
        if (ctx) {
          recomputeStrictBlocked(ctx);
          refreshChapterHeaderIndicators(ctx);
          const footerEl = rootContainer.querySelector('#cp-step-footer');
          if (footerEl) {
            footerEl.innerHTML = buildChapterStepFooterHtml('video', ctx.strictBlocked, esc);
            footerEl.querySelectorAll('[data-step-go]').forEach((b) => {
              b.addEventListener('click', () => global.ARApp.navigate('chapter', { chapterId: chapter.id, tab: b.getAttribute('data-step-go') }));
            });
          }
        }
        global.ARApp.showToast(watchedMap[current.videoId] ? 'Video marked as watched ✓ Tests Unlocked!' : 'Unmarked watched.', 'success');
        drawPlayer(false);
      });

      bodyEl.querySelector('#cv-next-vid')?.addEventListener('click', () => {
        selectedIdx = (selectedIdx + 1) % videos.length;
        drawPlayer(true);
      });

      bodyEl.querySelector('#cv-recall-btn')?.addEventListener('click', () => {
        const easyFirst = chQuestions.filter((q) => q.difficulty === 'Easy');
        const modFirst = chQuestions.filter((q) => q.difficulty !== 'Easy');
        const recallPool = shuffleArray([...shuffleArray(easyFirst), ...shuffleArray(modFirst)]).slice(0, 3);
        if (recallPool.length === 0) return;
        startChapterPractice(
          rootContainer,
          chapter.id,
          'Mixed',
          recallPool,
          `${chapter.title} — Quick Video Recall (${recallPool.length} Qs)`
        );
      });

      bodyEl.querySelector('#cv-ask-ai')?.addEventListener('click', () => {
        global.ARStudyBuddy?.openStudyBuddy({
          chapter,
          initialPrompt: `Explain the key concepts of "${current.title || chapter.title}" in simple Hindi with 1 example.`
        });
      });

      bodyEl.querySelector('#cv-fill-time')?.addEventListener('click', () => {
        const inp = bodyEl.querySelector('#cv-note-time');
        if (inp) {
          inp.value = fmtMmSs(videoTimerCtrl.getTotalSec());
          bodyEl.querySelector('#cv-note-text')?.focus();
        }
      });

      bodyEl.querySelector('#cv-note-form')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const tVal = bodyEl.querySelector('#cv-note-time')?.value.trim() || fmtMmSs(videoTimerCtrl.getTotalSec());
        const nVal = bodyEl.querySelector('#cv-note-text')?.value.trim() || '';
        if (!nVal) return;
        const nextList = [...(videoNotesMap[current.videoId] || []), { time: tVal, note: nVal, createdAt: Date.now() }];
        videoNotesMap[current.videoId] = nextList.slice(-30);
        chState.videoNotes = videoNotesMap;
        await global.ARStorage.saveChapterState(chapter.id, { videoNotes: videoNotesMap });
        global.ARApp.showToast('Video timestamp note saved!', 'success');
        drawPlayer(false);
      });

      bodyEl.querySelectorAll('[data-cv-del-note]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const idx = Number(btn.getAttribute('data-cv-del-note'));
          const nextList = (videoNotesMap[current.videoId] || []).filter((_, i) => i !== idx);
          videoNotesMap[current.videoId] = nextList;
          chState.videoNotes = videoNotesMap;
          await global.ARStorage.saveChapterState(chapter.id, { videoNotes: videoNotesMap });
          drawPlayer(false);
        });
      });
    }

    drawPlayer(false);
  }

  function decodeBase64ToBytes(b64) {
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
      bytes[i] = bin.charCodeAt(i);
    }
    return bytes;
  }

  async function renderNcertBookTab(panel, rootContainer, section, chapter, chState = {}, settings = {}) {
    const esc = global.ARAnalytics.escapeHtml;
    const pdfMeta = chapter.ncertPdf || null;

    if (!pdfMeta || !pdfMeta.uploadId) {
      panel.innerHTML = `
        <div class="card empty-state">
          <span class="badge badge-sky">NCERT Book</span>
          <h3>No NCERT Chapter PDF Uploaded Yet</h3>
          <p class="small-note" style="max-width:460px;margin:8px auto 0;">
            Ask Parent to upload the NCERT PDF for <strong>${esc(chapter.title)}</strong> from the Parent Portal. Once uploaded, you can read it right here.
          </p>
        </div>
      `;
      return;
    }

    const sizeMb = (Number(pdfMeta.fileSize || 0) / (1024 * 1024)).toFixed(2);
    const ncertReqSec = Math.max(0, Number(settings?.ncertMinMinutes ?? 30)) * 60;
    const cleanChTitle = String(chapter.title || 'Chapter')
      .replace(/^Chapter\s+\d+\s*:\s*/i, '')
      .replace(/\s+/g, ' ')
      .trim();
    const displayBookTitle = `${cleanChTitle} NCERT Book`;
    panel.innerHTML = `
      <div class="stack">
        <div class="card card-sky">
          <div class="row-wrap" style="justify-content:space-between;gap:12px;">
            <div>
              <span class="badge badge-navy">NCERT Book PDF</span>
              <h2 class="section-heading" style="margin:8px 0 4px;">${esc(displayBookTitle)}</h2>
              <p class="small-note" style="margin:0;">
                ${pdfMeta.fileName ? `File: ${esc(pdfMeta.fileName)} &bull; ` : ''}Size: ${sizeMb} MB &bull; Uploaded ${pdfMeta.uploadedAt ? new Date(pdfMeta.uploadedAt).toLocaleDateString() : 'by Parent'}
              </p>
            </div>
            <div class="row-wrap" style="gap:8px;">
              <button type="button" class="btn btn-secondary btn-sm" id="ncert-reload-btn">Reload PDF</button>
              <button type="button" class="btn btn-primary btn-sm" id="ncert-fullscreen-btn" disabled>Open Fullscreen Reader</button>
              <button type="button" class="btn ${chState.ncertDone ? 'btn-success' : 'btn-subtle'} btn-sm" id="ncert-toggle-done">
                ${chState.ncertDone ? '✓ NCERT Book Complete' : 'Mark NCERT Book Complete'}
              </button>
            </div>
          </div>
          <div id="ncert-timer-host"></div>
        </div>

        <div id="ncert-viewer-host" class="card" style="padding:14px;">
          <div class="empty-state" style="padding:28px 16px;">
            <strong id="ncert-load-status">Loading NCERT Book PDF...</strong>
            <p class="small-note" id="ncert-load-sub" style="margin:6px 0 0;">Checking offline cache...</p>
          </div>
        </div>
      </div>
    `;

    const host = panel.querySelector('#ncert-viewer-host');
    const fullBtn = panel.querySelector('#ncert-fullscreen-btn');
    const reloadBtn = panel.querySelector('#ncert-reload-btn');

    async function loadPdf(forceNetwork = false) {
      revokeActivePdfUrl();
      if (fullBtn) fullBtn.disabled = true;
      host.innerHTML = `
        <div class="empty-state" style="padding:28px 16px;">
          <strong id="ncert-load-status">Loading NCERT Book PDF...</strong>
          <p class="small-note" id="ncert-load-sub" style="margin:6px 0 0;">Checking offline cache...</p>
        </div>
      `;

      try {
        let bytes = null;
        if (!forceNetwork) {
          const cached = await global.ARStorage.getChapterPdf(chapter.id);
          if (cached && cached.uploadId === pdfMeta.uploadId && cached.bytes) {
            bytes = cached.bytes instanceof Uint8Array ? cached.bytes : new Uint8Array(cached.bytes);
          }
        }

        if (!bytes) {
          if (!navigator.onLine) {
            throw new Error('You are offline and this NCERT PDF is not cached yet. Connect once to download it.');
          }
          const totalChunks = Math.max(1, Number(pdfMeta.totalChunks) || 1);
          const chunkArrays = [];
          let totalLen = 0;

          for (let idx = 0; idx < totalChunks; idx++) {
            const subEl = host.querySelector('#ncert-load-sub');
            if (subEl) subEl.textContent = `Downloading part ${idx + 1} of ${totalChunks}...`;
            const res = await global.ARApi.fetchChapterPdfChunk(chapter.id, idx);
            const arr = decodeBase64ToBytes(res.dataBase64);
            chunkArrays.push(arr);
            totalLen += arr.length;
          }

          bytes = new Uint8Array(totalLen);
          let offset = 0;
          for (const arr of chunkArrays) {
            bytes.set(arr, offset);
            offset += arr.length;
          }

          await global.ARStorage.saveChapterPdf(chapter.id, {
            uploadId: pdfMeta.uploadId,
            fileName: pdfMeta.fileName,
            fileSize: pdfMeta.fileSize,
            mimeType: pdfMeta.mimeType || 'application/pdf',
            bytes
          });
        }

        const blob = new Blob([bytes], { type: 'application/pdf' });
        activePdfBlobUrl = URL.createObjectURL(blob);

        await global.ARApp.mountPdfReader(host, {
          bytes,
          blobUrl: activePdfBlobUrl,
          title: chapter.title,
          docKey: `chapter:${chapter.id}`,
          externalFullBtn: fullBtn
        });
      } catch (err) {
        host.innerHTML = `
          <div class="empty-state" style="padding:24px 16px;">
            <h3>Could Not Load NCERT PDF</h3>
            <p class="small-note">${esc(err && err.message ? err.message : 'Unable to open PDF.')}</p>
          </div>
        `;
      }
    }

    const timerCtrl = attachSectionStudyTimer({
      panel,
      chapterId: chapter.id,
      timeField: 'ncertTimeSec',
      doneField: 'ncertDone',
      parentOverrideField: 'ncertDoneByParent',
      chState,
      requiredSeconds: ncertReqSec,
      toggleBtnSelector: '#ncert-toggle-done',
      hostSelector: '#ncert-timer-host',
      label: 'NCERT Book',
      subHint: ncertReqSec > 0
        ? `Book ko dhyan se padhein — ${Math.round(ncertReqSec / 60)} min active reading poora hone par Mark Complete unlock hoga (tab switch/90s idle par pause).`
        : '',
      doneLabel: '✓ NCERT Book Complete',
      idleLabel: 'Mark NCERT Book Complete'
    });

    panel.querySelector('#ncert-toggle-done')?.addEventListener('click', async () => {
      if (!timerCtrl.isUnlocked()) return;
      timerCtrl.flush();
      const next = !Boolean(chState.ncertDone);
      await global.ARStorage.saveChapterState(chapter.id, {
        ncertDone: next,
        ncertTimeSec: timerCtrl.getTotalSec()
      });
      global.ARApp.showToast(next ? 'NCERT Book marked complete!' : 'NCERT Book unmarked.', 'success');
      renderChapterPage(rootContainer, chapter.id, 'ncert', { skipRemoteSync: true, forceFullRender: true });
    });

    reloadBtn?.addEventListener('click', () => loadPdf(true));
    loadPdf(false);
  }

  function renderAiNotesTab(panel, rootContainer, section, chapter, chState, aiNotesDoc, glossaryWords, chQuestions, settings = {}, ctx = null) {
    const esc = global.ARAnalytics.escapeHtml;
    const linkify = (txt) => (global.ARVocab ? global.ARVocab.linkifyText(txt, glossaryWords) : esc(txt));
    const c = aiNotesDoc && aiNotesDoc.content ? aiNotesDoc.content : null;
    const hasNcertPdf = Boolean(chapter.ncertPdf && chapter.ncertPdf.uploadId);
    const notesReqSec = Math.max(0, Number(settings?.notesMinMinutes ?? 35)) * 60;
    const revisedSet = new Set(Array.isArray(chState?.revisedFormulaKeys) ? chState.revisedFormulaKeys : []);
    const defsList = c && Array.isArray(c.importantDefinitions) ? c.importantDefinitions : [];
    const frmsList = c && Array.isArray(c.formulas) ? c.formulas : [];
    const totalRevItems = defsList.length + frmsList.length;
    const countRevisedItems = () => {
      let n = 0;
      defsList.forEach((_, idx) => { if (revisedSet.has(`def_${idx}`)) n++; });
      frmsList.forEach((_, idx) => { if (revisedSet.has(`frm_${idx}`)) n++; });
      return n;
    };

    panel.innerHTML = `
      <div class="stack">
        ${!hasNcertPdf && !c ? `
          <div class="notice-banner is-warning">
            <div>
              <strong>NCERT Book PDF Upload Nahi Hai:</strong> AI Notes generate karne ke liye pehle Parent Portal se is chapter ka NCERT Book PDF (ya Claude JSON Notes) upload karein.
            </div>
          </div>
        ` : ''}
        <div class="card card-sky">
          <div class="row-wrap" style="justify-content:space-between;margin-bottom:10px;">
            <div>
              <h2 class="section-heading" style="margin:0;">Gemini AI Teacher &amp; Reference Notes</h2>
              <p class="small-note" style="margin:4px 0 0;">
                ${c ? 'Saved offline on this device. Tap highlighted words for English &amp; Hindi meanings.' : 'Generate comprehensive notes, Hindi explanations, formulas, and examples with Gemini AI.'}
              </p>
            </div>
            <div class="row-wrap" style="gap:8px;">
              <button type="button" class="btn btn-primary btn-sm" id="cp-gen-ai-notes" ${!navigator.onLine ? 'disabled' : ''}>
                ${!navigator.onLine ? 'Offline (AI Needs Internet)' : (c ? 'Refresh AI Notes' : 'Generate AI Notes')}
              </button>
              <button type="button" class="btn btn-sky btn-sm" id="cp-flashcards-btn">
                🃏 Flashcards
              </button>
              <button type="button" class="btn btn-secondary btn-sm" id="cp-print-notes" title="Print Cheat Sheet">
                🖨 Cheat Sheet
              </button>
              <button type="button" class="btn btn-subtle btn-sm" id="cp-listen-all" title="Play Full English + Hindi Chapter Audio">
                🔊 Play Full Audio
              </button>
              <button type="button" class="btn btn-subtle btn-sm" id="cp-listen-en" title="Listen English notes">
                🔊 Listen English
              </button>
              ${c && (c.easyHindiExplanation || []).length > 0 ? `
                <button type="button" class="btn btn-subtle btn-sm" id="cp-listen-hi" title="Listen Hindi explanation">
                  🔊 Listen Hindi
                </button>
              ` : ''}
              <button type="button" class="btn ${chState.notesBookmarked ? 'btn-warning' : 'btn-subtle'} btn-sm" id="cp-bookmark-notes">
                ${chState.notesBookmarked ? '★ Starred' : '☆ Star Notes'}
              </button>
              <button type="button" class="btn btn-secondary btn-sm" id="cp-download-offline">
                ${aiNotesDoc?.downloadedOffline ? '✓ Saved Offline' : 'Save Offline'}
              </button>
              <button type="button" class="btn ${chState.aiNotesDone || chState.notesRead ? 'btn-success' : 'btn-subtle'} btn-sm" id="cp-toggle-notes">
                ${chState.aiNotesDone || chState.notesRead ? '✓ Notes Complete' : 'Mark Notes Complete'}
              </button>
            </div>
          </div>
          <div id="notes-timer-host"></div>
        </div>

        <div class="card">
          <div class="row-wrap" style="justify-content:space-between;margin-bottom:8px;">
            <h3 style="margin:0;color:var(--navy-900);">Textbook Summary (${esc(chapter.bookCode || '')} ${chapter.pages ? `pp. ${esc(chapter.pages)}` : ''})</h3>
            ${syllabusBadge(chapter.syllabusStatus)}
          </div>
          <p style="margin:0 0 10px;color:var(--text-secondary);">${linkify(chapter.notes || chapter.introduction)}</p>
          ${(chapter.importantConcepts || []).length > 0 ? `
            <ul class="concept-list" style="margin:0;">
              ${chapter.importantConcepts.map((pt) => `<li>${linkify(pt)}</li>`).join('')}
            </ul>
          ` : ''}
        </div>

        ${c ? `
          <div class="card">
            <h3 style="margin:0 0 8px;color:var(--navy-900);">Short Notes</h3>
            <p style="margin:0;">${linkify(c.shortNotes)}</p>
          </div>

          ${(c.detailedNotes || []).length > 0 ? `
            <div class="card">
              <h3 style="margin:0 0 8px;color:var(--navy-900);">Detailed Explanation</h3>
              ${c.detailedNotes.map((p) => `<p style="margin:0 0 10px;">${linkify(p)}</p>`).join('')}
            </div>
          ` : ''}

          <div class="grid-2">
            ${(c.bulletPoints || []).length > 0 ? `
              <div class="card">
                <h3 style="margin:0 0 8px;color:var(--navy-900);">Bullet-Point Key Notes</h3>
                <ul class="concept-list" style="margin:0;">${c.bulletPoints.map((b) => `<li>${linkify(b)}</li>`).join('')}</ul>
              </div>
            ` : ''}

            ${(c.easyHindiExplanation || []).length > 0 ? `
              <div class="card card-sky">
                <h3 style="margin:0 0 8px;color:var(--navy-900);">Easy Hindi Explanation (आसान हिंदी में)</h3>
                <ul class="concept-list" style="margin:0;">${c.easyHindiExplanation.map((h) => `<li>${esc(h)}</li>`).join('')}</ul>
              </div>
            ` : ''}
          </div>

          ${(c.importantDefinitions || []).length > 0 ? `
            <div class="card">
              <div class="row-wrap" style="justify-content:space-between;align-items:center;margin-bottom:8px;">
                <h3 style="margin:0;color:var(--navy-900);">Important Definitions</h3>
                <span class="badge badge-sky cp-rev-count-badge">Mastered: ${countRevisedItems()}/${totalRevItems}</span>
              </div>
              <div class="stack" style="gap:8px;">
                ${c.importantDefinitions.map((d, idx) => {
                  const key = `def_${idx}`;
                  const checked = revisedSet.has(key);
                  return `
                    <div class="card card-compact" style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;${checked ? 'border-color:var(--success-border, #22c55e);' : ''}">
                      <label style="display:flex;align-items:flex-start;gap:8px;cursor:pointer;flex:1;">
                        <input type="checkbox" class="cp-rev-check" data-rev-key="${key}" ${checked ? 'checked' : ''} style="margin-top:4px;width:16px;height:16px;">
                        <span><strong>${esc(d.term)}:</strong> ${linkify(d.definition)}</span>
                      </label>
                      <button type="button" class="btn btn-subtle btn-sm" data-ask-concept="${esc(`Explain "${d.term}" (${d.definition}) simply in Hindi with 1 Class 8 example.`)}" ${!navigator.onLine ? 'disabled' : ''}>Ask AI</button>
                    </div>
                  `;
                }).join('')}
              </div>
            </div>
          ` : ''}

          ${(c.formulas || []).length > 0 ? `
            <div class="card">
              <div class="row-wrap" style="justify-content:space-between;align-items:center;margin-bottom:8px;">
                <h3 style="margin:0;color:var(--navy-900);">Formulas &amp; Rules</h3>
                ${(c.importantDefinitions || []).length === 0 ? `<span class="badge badge-sky cp-rev-count-badge">Mastered: ${countRevisedItems()}/${totalRevItems}</span>` : ''}
              </div>
              <div class="stack" style="gap:8px;">
                ${c.formulas.map((f, idx) => {
                  const key = `frm_${idx}`;
                  const checked = revisedSet.has(key);
                  return `
                    <div class="card card-compact" style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;${checked ? 'border-color:var(--success-border, #22c55e);' : ''}">
                      <label style="display:flex;align-items:flex-start;gap:8px;cursor:pointer;flex:1;">
                        <input type="checkbox" class="cp-rev-check" data-rev-key="${key}" ${checked ? 'checked' : ''} style="margin-top:4px;width:16px;height:16px;">
                        <span>
                          <strong>${esc(f.name)}:</strong> <code>${esc(f.formula)}</code>
                          <div class="small-note" style="margin-top:4px;">${esc(f.explanation)}</div>
                        </span>
                      </label>
                      <button type="button" class="btn btn-subtle btn-sm" data-ask-concept="${esc(`Explain formula "${f.name}: ${f.formula}" in easy Hindi with 1 solved Class 8 example.`)}" ${!navigator.onLine ? 'disabled' : ''}>Ask AI</button>
                    </div>
                  `;
                }).join('')}
              </div>
            </div>
          ` : ''}

          ${(c.examples || []).length > 0 ? `
            <div class="card">
              <h3 style="margin:0 0 8px;color:var(--navy-900);">Solved Examples</h3>
              <div class="stack" style="gap:10px;">
                ${c.examples.map((ex) => `
                  <div class="card card-compact">
                    <strong>${esc(ex.title)}</strong>
                    <div style="margin:4px 0;"><em>Q:</em> ${esc(ex.problem)}</div>
                    <div class="small-note"><em>Solution:</em> ${esc(ex.solution)}</div>
                  </div>
                `).join('')}
              </div>
            </div>
          ` : ''}

          ${(c.importantConcepts || []).length > 0 ? `
            <div class="card">
              <h3 style="margin:0 0 8px;color:var(--navy-900);">Important Concepts &amp; Key Points</h3>
              <ul class="concept-list" style="margin:0;">${c.importantConcepts.map((ic) => `<li>${linkify(ic)}</li>`).join('')}</ul>
            </div>
          ` : ''}

          <div class="grid-2">
            ${(c.examOrientedPoints || []).length > 0 ? `
              <div class="card">
                <h3 style="margin:0 0 8px;color:var(--navy-900);">Exam-Oriented Points</h3>
                <ul class="concept-list" style="margin:0;">${c.examOrientedPoints.map((p) => `<li>${linkify(p)}</li>`).join('')}</ul>
              </div>
            ` : ''}
            ${(c.lastMinuteRevision || []).length > 0 ? `
              <div class="card card-sky">
                <h3 style="margin:0 0 8px;color:var(--navy-900);">Last-Minute Revision</h3>
                <ul class="concept-list" style="margin:0;">${c.lastMinuteRevision.map((r) => `<li>${linkify(r)}</li>`).join('')}</ul>
              </div>
            ` : ''}
          </div>

          ${(c.extraSections || []).length > 0 ? `
            <div class="stack" style="gap:10px;">
              ${c.extraSections.map((sec) => `
                <div class="card">
                  <h3 style="margin:0 0 8px;color:var(--navy-900);">${esc(sec.title || 'Additional Notes')}</h3>
                  <ul class="concept-list" style="margin:0;">
                    ${(sec.items || []).map((item) => `<li>${linkify(item)}</li>`).join('')}
                  </ul>
                </div>
              `).join('')}
            </div>
          ` : ''}
        ` : ''}

        <div class="card card-sky">
          <h3 style="margin:0 0 8px;color:var(--navy-900);">My Personal Notes (Saved Offline &amp; Cloud Synced)</h3>
          <textarea id="cp-custom-notes" class="textarea" placeholder="Write shortcuts, formulas, or book highlights here...">${esc(chState.customNotes || '')}</textarea>
          <div class="row-wrap" style="margin-top:10px;justify-content:flex-end;">
            <button type="button" class="btn btn-primary btn-sm" id="cp-save-notes">Save Personal Notes</button>
          </div>
        </div>
      </div>
    `;

    if (global.ARVocab) global.ARVocab.bindGlossaryTaps(panel, glossaryWords);

    panel.querySelectorAll('.cp-rev-check').forEach((chk) => {
      chk.addEventListener('change', async () => {
        const k = chk.getAttribute('data-rev-key');
        if (!k) return;
        if (chk.checked) revisedSet.add(k);
        else revisedSet.delete(k);
        const cardEl = chk.closest('.card');
        if (cardEl) cardEl.style.borderColor = chk.checked ? 'var(--success-border, #22c55e)' : '';
        const nextArr = Array.from(revisedSet);
        chState.revisedFormulaKeys = nextArr;
        if (ctx?.chState) ctx.chState.revisedFormulaKeys = nextArr;
        panel.querySelectorAll('.cp-rev-count-badge').forEach((b) => {
          b.textContent = `Mastered: ${countRevisedItems()}/${totalRevItems}`;
        });
        await global.ARStorage.saveChapterState(chapter.id, { revisedFormulaKeys: nextArr });
      });
    });

    let playingAllNotes = false;
    panel.querySelector('#cp-listen-all')?.addEventListener('click', () => {
      const btn = panel.querySelector('#cp-listen-all');
      if (playingAllNotes) {
        playingAllNotes = false;
        global.ARSpeech?.stop?.();
        if (btn) btn.textContent = '🔊 Play Full Audio';
        return;
      }
      const enFull = [
        chapter.title,
        c ? c.shortNotes : (chapter.notes || chapter.introduction || ''),
        ...(c && Array.isArray(c.bulletPoints) ? c.bulletPoints.slice(0, 6) : (chapter.importantConcepts || []).slice(0, 6)),
        ...defsList.slice(0, 4).map((d) => `${d.term}: ${d.definition}`),
        ...frmsList.slice(0, 4).map((f) => `${f.name}: ${f.formula}`),
        ...(c && Array.isArray(c.lastMinuteRevision) ? c.lastMinuteRevision.slice(0, 4) : [])
      ].filter(Boolean).join('. ');
      const hiFull = (c && Array.isArray(c.easyHindiExplanation) ? c.easyHindiExplanation.slice(0, 6) : []).join('. ');
      playingAllNotes = true;
      if (btn) btn.textContent = '⏹ Stop Audio';
      if (global.ARSpeech?.speakBilingual) {
        global.ARSpeech.speakBilingual(enFull, hiFull);
      } else {
        global.ARSpeech?.speak([enFull, hiFull].filter(Boolean).join('. '), hiFull ? 'hi-IN' : 'en-IN');
      }
    });

    panel.querySelector('#cp-listen-en')?.addEventListener('click', () => {
      const parts = [
        chapter.title,
        c ? c.shortNotes : (chapter.notes || chapter.introduction || ''),
        ...(c && Array.isArray(c.bulletPoints) ? c.bulletPoints : (chapter.importantConcepts || []))
      ].filter(Boolean).join('. ');
      global.ARSpeech?.speak(parts, 'en-IN');
    });

    panel.querySelector('#cp-listen-hi')?.addEventListener('click', () => {
      const parts = (c && Array.isArray(c.easyHindiExplanation) ? c.easyHindiExplanation : []).join('. ');
      global.ARSpeech?.speak(parts, 'hi-IN');
    });

    panel.querySelector('#cp-bookmark-notes')?.addEventListener('click', async () => {
      const next = !chState.notesBookmarked;
      await global.ARStorage.saveChapterState(chapter.id, { notesBookmarked: next });
      global.ARApp.showToast(next ? 'Chapter notes starred for quick revision!' : 'Removed star.', 'success');
      renderChapterPage(rootContainer, chapter.id, 'notes', { skipRemoteSync: true, forceFullRender: true });
    });

    panel.querySelector('#cp-flashcards-btn')?.addEventListener('click', () => {
      openChapterFlashcardsModal(chapter, c, glossaryWords);
    });

    panel.querySelectorAll('[data-ask-concept]').forEach((btn) => {
      btn.addEventListener('click', () => {
        global.ARStudyBuddy?.openStudyBuddy({
          chapter,
          initialPrompt: btn.getAttribute('data-ask-concept')
        });
      });
    });

    panel.querySelector('#cp-print-notes')?.addEventListener('click', () => {
      const defs = (c && Array.isArray(c.importantDefinitions) ? c.importantDefinitions : []);
      const frms = (c && Array.isArray(c.formulas) ? c.formulas : []);
      const rev = (c && Array.isArray(c.lastMinuteRevision) ? c.lastMinuteRevision : (chapter.importantConcepts || []));
      const cheatHtml = `
        <div class="stack" style="gap:10px;">
          <p class="small-note" style="margin:0;"><strong>${esc(section.name)}</strong> &bull; ${esc(chapter.title)}</p>
          ${c && c.shortNotes ? `<div class="card card-compact"><strong>Quick Summary</strong><div class="small-note" style="margin-top:4px;">${esc(c.shortNotes)}</div></div>` : ''}
          ${frms.length > 0 ? `<div class="card card-compact"><strong>Formulas &amp; Rules</strong><ul class="concept-list" style="margin:6px 0 0;">${frms.map((f) => `<li><strong>${esc(f.name)}:</strong> <code>${esc(f.formula)}</code></li>`).join('')}</ul></div>` : ''}
          ${defs.length > 0 ? `<div class="card card-compact"><strong>Key Definitions</strong><ul class="concept-list" style="margin:6px 0 0;">${defs.map((d) => `<li><strong>${esc(d.term)}:</strong> ${esc(d.definition)}</li>`).join('')}</ul></div>` : ''}
          ${rev.length > 0 ? `<div class="card card-compact"><strong>Last-Minute Revision</strong><ul class="concept-list" style="margin:6px 0 0;">${rev.map((r) => `<li>${esc(r)}</li>`).join('')}</ul></div>` : ''}
        </div>
      `;
      global.ARApp.openCustomDialog(
        `Cheat Sheet • ${chapter.title}`,
        cheatHtml,
        [
          { label: 'Close', className: 'btn btn-secondary', close: true },
          { label: '🖨 Print / Save PDF', className: 'btn btn-primary', id: 'cp-print-trigger' }
        ],
        { wide: true }
      );
      document.getElementById('cp-print-trigger')?.addEventListener('click', () => global.print());
    });

    const notesTimerCtrl = attachSectionStudyTimer({
      panel,
      chapterId: chapter.id,
      timeField: 'notesTimeSec',
      doneField: 'aiNotesDone',
      parentOverrideField: 'notesDoneByParent',
      chState,
      requiredSeconds: notesReqSec,
      toggleBtnSelector: '#cp-toggle-notes',
      hostSelector: '#notes-timer-host',
      label: 'AI Notes',
      subHint: notesReqSec > 0
        ? `Notes ko samajh kar padhein — ${Math.round(notesReqSec / 60)} min active study ke baad Mark Notes Complete unlock hoga (tab switch/90s idle par pause).`
        : '',
      doneLabel: '✓ Notes Complete',
      idleLabel: 'Mark Notes Complete'
    });

    panel.querySelector('#cp-toggle-notes').addEventListener('click', async () => {
      if (!notesTimerCtrl.isUnlocked()) return;
      notesTimerCtrl.flush();
      const next = !(chState.aiNotesDone || chState.notesRead);
      await global.ARStorage.saveChapterState(chapter.id, {
        aiNotesDone: next,
        notesRead: next,
        notesTimeSec: notesTimerCtrl.getTotalSec()
      });
      global.ARApp.showToast(next ? 'AI Notes marked complete!' : 'AI Notes unmarked.', 'success');
      renderChapterPage(rootContainer, chapter.id, 'notes', { skipRemoteSync: true, forceFullRender: true });
    });

    panel.querySelector('#cp-save-notes').addEventListener('click', async () => {
      const val = panel.querySelector('#cp-custom-notes').value;
      await global.ARStorage.saveChapterState(chapter.id, { customNotes: val });
      global.ARApp.showToast('Personal notes saved!', 'success');
    });

    panel.querySelector('#cp-download-offline').addEventListener('click', async () => {
      if (aiNotesDoc) {
        await global.ARStorage.saveDownloadedAiNotes(chapter.id, aiNotesDoc);
      } else {
        await global.ARStorage.saveDownloadedAiNotes(chapter.id, {
          id: `localnotes_${chapter.id}`,
          chapterId: chapter.id,
          subjectId: section.id,
          content: {
            shortNotes: chapter.notes || chapter.introduction || '',
            bulletPoints: chapter.importantConcepts || []
          }
        });
      }
      if (chQuestions.length > 0) await global.ARStorage.mergeQuestions(chQuestions.slice(0, 100));
      global.ARApp.showToast('Chapter notes & questions cached for offline study!', 'success');
      renderChapterPage(rootContainer, chapter.id, 'notes', { skipRemoteSync: true, forceFullRender: true });
    });

    panel.querySelector('#cp-gen-ai-notes')?.addEventListener('click', async () => {
      if (!chapter.ncertPdf || !chapter.ncertPdf.uploadId) {
        global.ARApp.showNcertRequiredPopup([chapter], { chapterId: chapter.id });
        return;
      }
      const btn = panel.querySelector('#cp-gen-ai-notes');
      btn.disabled = true;
      btn.textContent = 'Generating AI Notes...';
      try {
        const res = await global.ARApi.aiRequest({
          action: 'notes',
          chapterId: chapter.id,
          forceRefresh: Boolean(c)
        });
        if (res.aiNotes) await global.ARStorage.saveDownloadedAiNotes(chapter.id, res.aiNotes);
        if (Array.isArray(res.glossary)) await global.ARStorage.saveVocabularyList(res.glossary);
        global.ARApp.showToast('Gemini AI Notes & Glossary saved offline!', 'success');
        renderChapterPage(rootContainer, chapter.id, 'notes', { skipRemoteSync: true, forceFullRender: true });
      } catch (err) {
        if (err && err.code === 'NCERT_PDF_REQUIRED') {
          global.ARApp.showNcertRequiredPopup([chapter], { chapterId: chapter.id });
        } else {
          global.ARApp.showToast(err.message || 'Could not generate AI notes.', 'danger');
        }
        btn.disabled = false;
        btn.textContent = c ? 'Refresh AI Notes' : 'Generate AI Notes';
      }
    });
  }

  function openFlashcardsDeck(title, cards) {
    const esc = global.ARAnalytics.escapeHtml;
    if (!Array.isArray(cards) || cards.length === 0) {
      global.ARApp.showToast('Generate AI Notes, Vocabulary, ya kuch Mistakes hone par Flashcards banenge!', 'warning');
      return;
    }

    let idx = 0;
    let flipped = false;

    function drawCard(bodyEl) {
      const card = cards[idx];
      const speechReady = global.ARSpeech && global.ARSpeech.isSupported();
      bodyEl.innerHTML = `
        <div class="stack" style="gap:12px;">
          <div class="row-wrap" style="justify-content:space-between;align-items:center;gap:8px;">
            <span class="badge badge-sky">${esc(card.tag)}</span>
            <div class="row-wrap" style="gap:6px;align-items:center;">
              ${speechReady ? `<button type="button" class="btn btn-secondary btn-sm" id="fc-speak-btn">&#128266; Listen</button>` : ''}
              <span class="small-note">Card ${idx + 1} / ${cards.length}</span>
            </div>
          </div>
          <button type="button" class="flashcard-surface ${flipped ? 'is-flipped' : ''}" id="fc-flip-surface">
            <span class="small-note" style="text-transform:uppercase;letter-spacing:0.06em;font-weight:700;">
              ${flipped ? 'Answer / Explanation (Tap to flip)' : 'Prompt / Term (Tap to reveal)'}
            </span>
            <div class="flashcard-text">${esc(flipped ? card.back : card.front).replace(/\n/g, '<br>')}</div>
          </button>
          <div class="row-wrap" style="justify-content:space-between;">
            <button type="button" class="btn btn-secondary btn-sm" id="fc-prev" ${idx === 0 ? 'disabled' : ''}>&larr; Prev</button>
            <button type="button" class="btn btn-subtle btn-sm" id="fc-flip-btn">${flipped ? 'Show Front' : 'Flip Card'}</button>
            <button type="button" class="btn btn-primary btn-sm" id="fc-next" ${idx >= cards.length - 1 ? 'disabled' : ''}>Next &rarr;</button>
          </div>
        </div>
      `;
      const toggle = () => { flipped = !flipped; drawCard(bodyEl); };
      bodyEl.querySelector('#fc-flip-surface')?.addEventListener('click', toggle);
      bodyEl.querySelector('#fc-flip-btn')?.addEventListener('click', toggle);
      bodyEl.querySelector('#fc-speak-btn')?.addEventListener('click', () => {
        global.ARSpeech?.primeForGesture?.();
        const text = flipped ? card.back : `${card.front}. ${card.back}`;
        const hasHindi = /[\u0900-\u097F]/.test(text);
        global.ARSpeech?.speak(text, hasHindi ? 'hi-IN' : 'en-IN', 0.96, { voiceName: 'Aoede' });
      });
      bodyEl.querySelector('#fc-prev')?.addEventListener('click', () => { if (idx > 0) { idx--; flipped = false; drawCard(bodyEl); } });
      bodyEl.querySelector('#fc-next')?.addEventListener('click', () => { if (idx < cards.length - 1) { idx++; flipped = false; drawCard(bodyEl); } });
    }

    const bodyEl = global.ARApp.openCustomDialog(title, '<div></div>', [
      { label: 'Close', className: 'btn btn-secondary', close: true }
    ]);
    drawCard(bodyEl);
  }

  function openChapterFlashcardsModal(chapter, content, glossaryWords) {
    const cards = [];
    if (content) {
      for (const f of (content.formulas || [])) {
        cards.push({ tag: 'Formula / Rule', front: f.name || 'Formula', back: `${f.formula || ''}${f.explanation ? '\n' + f.explanation : ''}` });
      }
      for (const d of (content.importantDefinitions || [])) {
        cards.push({ tag: 'Definition', front: d.term || 'Key Term', back: d.definition || '' });
      }
      for (const pt of (content.lastMinuteRevision || []).slice(0, 6)) {
        cards.push({ tag: 'Quick Recall', front: `${chapter.title} — Key Fact`, back: pt });
      }
    }
    for (const w of (glossaryWords || []).slice(0, 10)) {
      cards.push({
        tag: 'Vocabulary Card',
        front: w.word,
        back: `${w.englishMeaning || ''}${w.hindiMeaning ? ` (${w.hindiMeaning})` : ''}${w.ncertLine ? `\nNCERT: "${w.ncertLine}"` : ''}`
      });
    }
    for (const pt of (chapter.importantConcepts || []).slice(0, 6)) {
      if (cards.length < 18) cards.push({ tag: 'Concept', front: chapter.title, back: pt });
    }
    openFlashcardsDeck(`Flashcards — ${chapter.title}`, cards);
  }

  function getParentDocSummary(chapter, chQuestions, chState = {}) {
    const docQs = (chQuestions || []).filter((q) => q && q.isParentDoc && !q.disabledByParent);
    const meta = chapter?.parentDocMeta || null;
    const docCount = docQs.length || Number(meta?.count) || 0;
    let easyCount = 0;
    let moderateCount = 0;
    let hardCount = 0;
    if (docQs.length > 0) {
      for (const q of docQs) {
        const d = String(q.difficulty || 'Moderate').toLowerCase();
        if (d === 'easy') easyCount += 1;
        else if (d === 'hard' || d === 'difficult') hardCount += 1;
        else moderateCount += 1;
      }
    } else if (meta) {
      easyCount = Number(meta.easy) || 0;
      moderateCount = Number(meta.moderate) || 0;
      hardCount = Number(meta.hard) || 0;
    }
    const batchId = meta?.docBatchId || docQs[0]?.docBatchId || 'parent_doc';
    const sets = docQs.length > 0 && global.ARGenerator?.buildBalancedParentDocSets
      ? global.ARGenerator.buildBalancedParentDocSets(docQs, 100)
      : (docCount > 0 ? Array.from({ length: Math.max(1, Math.ceil(docCount / 100)) }, (_, i) => ({
          setIndex: i,
          startNum: i * 100 + 1,
          endNum: Math.min(docCount, (i + 1) * 100),
          questions: []
        })) : []);
    const totalSets = sets.length;
    const completedSetsArr = chState?.parentDocDailySetsBatch === batchId && Array.isArray(chState?.parentDocCompletedSets)
      ? chState.parentDocCompletedSets
      : [];
    const ctDone = docCount > 0 && chState?.parentDocChapterTestDoneFor === batchId;
    const dtDone = docCount > 0 && (
      chState?.parentDocDailyTestDoneFor === batchId ||
      (totalSets > 0 && Array.from({ length: totalSets }, (_, i) => i).every((idx) => completedSetsArr.includes(idx)))
    );
    return {
      docCount,
      easyCount,
      moderateCount,
      hardCount,
      batchId,
      sets,
      totalSets,
      completedSets: completedSetsArr,
      ctDone,
      dtDone,
      isLockedByDoc: docCount > 0 && !(ctDone && dtDone)
    };
  }

  function isMathSection(section) {
    return Boolean(section && (section.examSubjectGroup === 'maths' || String(section.id || '').startsWith('math')));
  }

  function getSubjectGuideProfile(section, chapter = null, settings = null) {
    if (!section) return null;
    const sid = String(section.id || '');
    const sg = settings?.subjectGuideControls || {};
    if (isMathSection(section) || section.examSubjectGroup === 'science' || sid.startsWith('sci')) {
      return {
        key: 'stem',
        enabled: true,
        tabLabel: '8. 50-Q Concept Guide',
        badge: isMathSection(section) ? 'Math Concept Guide' : 'Science Concept Guide',
        title: isMathSection(section) ? '50-Q Math Concept Guide' : 'Science Concept & Formula Guide',
        drillTitle: '5-Minute Mental Math Warmup'
      };
    }
    if (sid === 'history' || sid === 'exploring-society') {
      return {
        key: 'history',
        enabled: sg.historyTimeline !== false,
        tabLabel: '8. Timeline & Key Facts',
        badge: 'History & SST Interactive',
        title: 'Timeline, Dates & Personalities Lab',
        drillTitle: '5-Q Timeline & Fact Recall Drill'
      };
    }
    if (sid === 'geography') {
      return {
        key: 'geography',
        enabled: sg.geoMapCards !== false,
        tabLabel: '8. Map & Comparison Guide',
        badge: 'Geography Interactive',
        title: 'Map, Resources & Comparison Lab',
        drillTitle: '5-Q Map & Resource Quick Match'
      };
    }
    if (sid === 'civics') {
      return {
        key: 'civics',
        enabled: sg.civicsArticles !== false,
        tabLabel: '8. Articles & Pocket Guide',
        badge: 'Civics Interactive',
        title: 'Constitution Articles & Pocket Guide',
        drillTitle: '5-Q Civics & Articles Quick Check'
      };
    }
    if (sid === 'english-grammar' || sid === 'supplementary' || /grammar|tense|voice|narration|modal|preposition|clause|article|determiner/i.test(chapter?.title || '')) {
      return {
        key: 'english',
        enabled: sg.englishGrammarLab !== false,
        tabLabel: '8. Grammar Rules & Error Lab',
        badge: 'English Grammar Lab',
        title: 'Grammar Rules & Spot-the-Error Lab',
        drillTitle: '5-Q Spot-the-Error Lab'
      };
    }
    return null;
  }

  function supportsConceptGuide(section, chapter = null, mathConceptGuide = null, settings = null) {
    if (!section) return false;
    const profile = getSubjectGuideProfile(section, chapter, settings);
    if (profile) return profile.enabled || Boolean(mathConceptGuide?.items?.length > 0);
    return Boolean(mathConceptGuide?.items?.length > 0);
  }

  function buildMathPreTestRecapHtml(section, chapter, chState, mathConceptGuide, esc) {
    if (!supportsConceptGuide(section, chapter, mathConceptGuide)) return '';
    const items = Array.isArray(mathConceptGuide?.items) ? mathConceptGuide.items : [];
    const formulas = Array.isArray(mathConceptGuide?.formulasSummary) && mathConceptGuide.formulasSummary.length > 0
      ? mathConceptGuide.formulasSummary
      : (Array.isArray(chapter?.importantConcepts) ? chapter.importantConcepts.slice(0, 10) : []);
    const recommendedBanner = items.length > 0 && !chState?.conceptGuideDone ? `
      <div class="notice-banner is-warning" style="justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;">
        <div>
          <strong>&#128274; Concept Rule Active (Required Before Test):</strong>
          Pehle <strong>${items.length} Solved Concept Guide</strong> padhein aur <strong>15–20 Q Formula &amp; Concept Check Test</strong> pass karein — tabhi Chapter Test aur Daily MCQ unlock honge!
        </div>
        <button type="button" class="btn btn-primary btn-sm" data-strict-go="concept_guide">Open ${items.length}-Q Concept Guide &rarr;</button>
      </div>
    ` : '';
    const formulaCard = formulas.length > 0 ? `
      <details class="card card-compact card-sky">
        <summary style="cursor:pointer;font-weight:700;color:var(--navy-900);">&#9889; 60-Second Formula &amp; Rule Recap (${formulas.length})</summary>
        <ul style="margin:8px 0 0 18px;padding:0;font-size:0.88rem;line-height:1.5;">
          ${formulas.map((f) => `<li>${esc(f)}</li>`).join('')}
        </ul>
      </details>
    ` : '';
    return `${recommendedBanner}${formulaCard}`;
  }

  function buildMentalMathDrillQuestions() {
    const qs = [];
    const sqBase = 12 + Math.floor(Math.random() * 14);
    qs.push({ q: `${sqBase}² = ?`, ans: String(sqBase * sqBase), opts: [sqBase * sqBase, sqBase * sqBase + 10, sqBase * sqBase - 12, (sqBase + 1) * (sqBase + 1)], hint: 'Squares 1-30 yaad rakhein (5 sec)' });
    const cbBase = 4 + Math.floor(Math.random() * 8);
    qs.push({ q: `${cbBase}³ = ?`, ans: String(cbBase * cbBase * cbBase), opts: [cbBase * cbBase * cbBase, cbBase * cbBase * (cbBase - 1), cbBase * cbBase * cbBase + 18, cbBase * cbBase], hint: 'Cubes 1-15 yaad rakhein' });
    const pctPairs = [
      ['12.5% of 640 = ?', 80, [80, 64, 96, 72], '12.5% = 1/8 → 640/8 = 80'],
      ['16.66% of 360 ≈ ?', 60, [60, 48, 72, 54], '16.66% = 1/6 → 360/6 = 60'],
      ['25% of 480 = ?', 120, [120, 96, 140, 110], '25% = 1/4 → 480/4 = 120'],
      ['37.5% of 240 = ?', 90, [90, 80, 100, 75], '37.5% = 3/8 → 3 × 30 = 90']
    ];
    const p1 = pctPairs[Math.floor(Math.random() * pctPairs.length)];
    qs.push({ q: p1[0], ans: String(p1[1]), opts: p1[2], hint: p1[3] });
    const a = 13 + Math.floor(Math.random() * 9);
    const b = 6 + Math.floor(Math.random() * 7);
    qs.push({ q: `${a} × ${b} = ?`, ans: String(a * b), opts: [a * b, a * b + a, a * b - b, a * b + 10], hint: `Table of ${a} ya ${a}×(${b}) mental split` });
    const x = 15 + Math.floor(Math.random() * 10);
    const y = 5 + Math.floor(Math.random() * 5);
    qs.push({ q: `${x}² − ${y}² = ?`, ans: String((x - y) * (x + y)), opts: [(x - y) * (x + y), (x - y) * (x - y), x * x + y * y, (x + y) * 2], hint: `a² − b² = (a−b)(a+b) = ${x - y} × ${x + y}` });
    return qs.map((item) => {
      const uniq = [...new Set(item.opts.map(String))];
      while (uniq.length < 4) uniq.push(String(Number(item.ans) + uniq.length * 7));
      const shuffled = uniq.slice(0, 4).sort(() => Math.random() - 0.5);
      return { ...item, opts: shuffled, correctIndex: shuffled.indexOf(item.ans) };
    });
  }

  function renderMathConceptGuideTab(panel, rootContainer, section, chapter, chState = {}, mathConceptGuide = null, chQuestions = [], settings = null) {
    const esc = global.ARAnalytics.escapeHtml;
    const items = Array.isArray(mathConceptGuide?.items) ? mathConceptGuide.items : [];
    const formulas = Array.isArray(mathConceptGuide?.formulasSummary) ? mathConceptGuide.formulasSummary : [];
    const conceptTypes = [...new Set(items.map((it) => it.conceptType).filter(Boolean))];
    const profile = getSubjectGuideProfile(section, chapter, settings) || {
      key: 'stem',
      badge: 'Concept Guide',
      title: '50-Q Concept Guide',
      drillTitle: '5-Q Quick Concept Drill'
    };
    const isSubjectInteractive = profile.key !== 'stem';
    const syllabusFacts = [
      ...(Array.isArray(chapter?.importantConcepts) ? chapter.importantConcepts : []),
      ...(Array.isArray(chapter?.topics) ? chapter.topics.map((t) => `Topic Focus: ${t}`) : [])
    ].filter(Boolean).slice(0, 14);
    const drillPool = (Array.isArray(chQuestions) ? chQuestions : []).filter((q) => q && Array.isArray(q.options) && q.options.length >= 2);

    panel.innerHTML = `
      <div class="stack">
        ${isMathSection(section) ? `
          <div class="card card-navy">
            <div class="row-wrap" style="justify-content:space-between;align-items:center;gap:10px;">
              <div>
                <span class="badge badge-sky">Math 70-Second Speed Booster</span>
                <h2 style="margin:8px 0 4px;">5-Minute Mental Math Warmup</h2>
                <p style="margin:0;color:rgba(255,255,255,0.9);font-size:0.9rem;">
                  Squares, Cubes, % ↔ Fractions, Tables &amp; Identities (15 sec/Q) — basic calculation fast hogi to main question 70 sec me easily banega!
                </p>
              </div>
              <button type="button" class="btn btn-sky" id="mm-start-btn">&#9889; Start 5-Min Warmup</button>
            </div>
            <div id="mm-host" class="hidden" style="margin-top:12px;background:var(--white);color:var(--navy-900);border-radius:12px;padding:12px;"></div>
          </div>
        ` : ''}

        ${isSubjectInteractive ? `
          <div class="card card-navy">
            <div class="row-wrap" style="justify-content:space-between;align-items:center;gap:10px;">
              <div>
                <span class="badge badge-sky">${esc(profile.badge)}</span>
                <h2 style="margin:8px 0 4px;">${esc(profile.title)}</h2>
                <p style="margin:0;color:rgba(255,255,255,0.9);font-size:0.9rem;">
                  ${profile.key === 'history'
                    ? 'Dates, Personalities, Events &amp; NCERT Key Facts — interactive flashcards aur 5-Q rapid recall se pakka yaad karein!'
                    : (profile.key === 'geography'
                      ? 'States, Crops, Minerals, Rivers &amp; Comparison Cards — quick match aur interactive drill ke saath!'
                      : (profile.key === 'civics'
                        ? 'Constitution Articles, Rights, Parliament &amp; Real-Life Examples — pocket cards me yaad karein!'
                        : 'Grammar Rules, Wrong vs Right Sentences &amp; Spot-the-Error Lab — 1-tap interactive practice!'))}
                </p>
              </div>
              ${drillPool.length > 0 ? `<button type="button" class="btn btn-sky" id="sg-drill-start-btn">&#9889; ${esc(profile.drillTitle)}</button>` : ''}
            </div>
            <div id="sg-drill-host" class="hidden" style="margin-top:12px;background:var(--white);color:var(--navy-900);border-radius:12px;padding:12px;"></div>
          </div>

          ${syllabusFacts.length > 0 ? `
            <div class="card card-sky">
              <div class="row-wrap" style="justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px;">
                <h3 class="section-heading" style="margin:0;">&#128161; Key Facts &amp; Interactive Cards (${syllabusFacts.length})</h3>
                <span class="small-note">Tap any card to hear Hindi explanation</span>
              </div>
              <div class="grid-2" style="gap:10px;">
                ${syllabusFacts.map((fact, idx) => `
                  <div class="card card-compact" style="border-left:4px solid var(--sky-600);">
                    <div class="row-wrap" style="justify-content:space-between;align-items:center;gap:6px;margin-bottom:4px;">
                      <span class="badge badge-sky">#${idx + 1}</span>
                      <button type="button" class="btn btn-subtle btn-sm" data-sg-speak="${idx}">&#128266; Samjhao</button>
                    </div>
                    <div style="font-weight:700;color:var(--navy-900);font-size:0.9rem;line-height:1.45;">${esc(fact)}</div>
                  </div>
                `).join('')}
              </div>
            </div>
          ` : ''}
        ` : ''}

        ${formulas.length > 0 ? `
          <div class="card card-sky">
            <h3 class="section-heading" style="margin-top:0;">&#128218; 60-Second Chapter Formulas &amp; Rules (${formulas.length})</h3>
            <div class="grid-2" id="cg-formulas-grid" style="gap:10px;margin-top:8px;">
              ${formulas.map((f, fIdx) => `
                <div class="card card-compact" style="background:var(--white);border:1px solid var(--border-sky);border-left:4px solid var(--sky-600);">
                  <div class="row-wrap" style="justify-content:space-between;align-items:center;gap:6px;margin-bottom:6px;">
                    <span class="badge badge-sky">Rule #${fIdx + 1}</span>
                    <button type="button" class="btn btn-secondary btn-sm" data-cg-formula-speak="${fIdx}">&#128266; Samjhao</button>
                  </div>
                  <div style="font-weight:700;color:var(--navy-900);line-height:1.5;">${esc(f)}</div>
                </div>
              `).join('')}
            </div>
          </div>
        ` : ''}

        ${items.length === 0 ? `
          <div class="card empty-state">
            <span class="badge badge-sky">${esc(profile.badge)}</span>
            <h3>${isSubjectInteractive ? 'Extra Custom Guide Cards Abhi Upload Nahi Hue Hain' : 'Is Chapter Ka 50-Q Concept Guide Abhi Upload Nahi Hua Hai'}</h3>
            <p class="small-note" style="max-width:500px;margin:8px auto 0;">
              Parent Portal &rarr; <strong>Syllabus &rarr; Doc / JSON Import</strong> me jakar <strong>&ldquo;Copy Subject Guide + Test Prompt&rdquo;</strong> se extra solved cards upload kar sakte hain.
            </p>
          </div>
        ` : `
          <div class="card card-sky" id="cg-quiz-card">
            <div class="row-wrap" style="justify-content:space-between;align-items:center;gap:10px;">
              <div>
                <span class="badge ${chState.conceptQuizPassed ? 'badge-success' : 'badge-navy'}">${chState.conceptQuizPassed ? `✓ Formula + Concept Check Passed (${chState.conceptQuizBestPct || 100}%)` : 'Required to Unlock Chapter Test & Daily MCQ'}</span>
                <h2 class="section-heading" style="margin:6px 0 2px;">&#128221; Formula &amp; Concept Check Test (15–20 Qs)</h2>
                <p class="small-note" style="margin:0;">50 Concept Guide padhne ke baad ye 15–20 Q test (70%+ score) pass karein — tabhi Chapter Test aur Daily MCQ khulega.</p>
              </div>
              <button type="button" class="btn btn-primary btn-sm" id="cg-quiz-start">${chState.conceptQuizPassed ? 'Retake 15–20 Q Check' : 'Start 15–20 Q Test &rarr;'}</button>
            </div>
            <div id="cg-quiz-host" class="hidden" style="margin-top:12px;background:var(--white);border-radius:12px;padding:12px;"></div>
          </div>

          <div class="card">
            <div id="cg-timer-host" style="margin-bottom:10px;"></div>
            <div class="row-wrap" style="justify-content:space-between;align-items:center;gap:10px;margin-bottom:10px;">
              <div>
                <h2 class="section-heading" style="margin:0;">${items.length} Solved Concept Questions (${esc(chapter.title)})</h2>
                <p class="small-note" style="margin:3px 0 0;">Har concept + formula + 30-sec shortcut samjhein, phir upar wala 15–20 Q test pass karke Complete mark karein.</p>
              </div>
              <button type="button" class="btn ${chState.conceptGuideDone ? 'btn-success' : 'btn-primary'} btn-sm" id="cg-mark-done">
                ${chState.conceptGuideDone ? '✓ Concept Guide Complete' : 'Mark as Complete ✓'}
              </button>
            </div>
            <div class="row-wrap" style="gap:8px;margin-bottom:10px;">
              <select id="cg-type-filter" class="select" style="max-width:260px;">
                <option value="all">All Concept Types (${items.length})</option>
                ${conceptTypes.map((ct) => `<option value="${esc(ct)}">${esc(ct)}</option>`).join('')}
              </select>
              <input id="cg-search" type="search" class="input" style="flex:1;min-width:180px;" placeholder="Search formula, concept, or question...">
            </div>
            <div id="cg-list" class="stack" style="gap:10px;"></div>
          </div>
        `}
      </div>
    `;

    panel.querySelectorAll('[data-sg-speak]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.getAttribute('data-sg-speak'));
        const factText = syllabusFacts[idx];
        if (!factText) return;
        global.ARSpeech?.speak?.(factText, { lang: 'en-IN', rate: 0.94 });
      });
    });

    panel.querySelector('#sg-drill-start-btn')?.addEventListener('click', () => {
      const host = panel.querySelector('#sg-drill-host');
      if (!host || drillPool.length === 0) return;
      const sample = [...drillPool].sort(() => Math.random() - 0.5).slice(0, 5);
      let idx = 0;
      let score = 0;
      host.classList.remove('hidden');
      const renderSgQ = () => {
        if (idx >= sample.length) {
          host.innerHTML = `
            <div class="row-wrap" style="justify-content:space-between;align-items:center;">
              <div><strong>&#9889; ${esc(profile.drillTitle)} Complete!</strong> Score: <strong>${score}/${sample.length}</strong></div>
              <button type="button" class="btn btn-primary btn-sm" id="sg-again">Play Again</button>
            </div>
          `;
          host.querySelector('#sg-again')?.addEventListener('click', () => panel.querySelector('#sg-drill-start-btn')?.click());
          return;
        }
        const cur = sample[idx];
        const cIdx = Number.isFinite(Number(cur.correctIndex)) ? Number(cur.correctIndex) : 0;
        host.innerHTML = `
          <div class="small-note" style="font-weight:700;">Quick Drill ${idx + 1}/${sample.length}</div>
          <div style="font-size:1.02rem;font-weight:800;margin:6px 0 10px;">${esc(cur.question)}</div>
          <div class="stack" style="gap:6px;">
            ${cur.options.map((o, oi) => `<button type="button" class="btn btn-secondary btn-sm" style="justify-content:flex-start;text-align:left;" data-sg-opt="${oi}">${esc(o)}</button>`).join('')}
          </div>
          <div id="sg-fb" class="small-note" style="margin-top:8px;"></div>
        `;
        host.querySelectorAll('[data-sg-opt]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const picked = Number(btn.getAttribute('data-sg-opt'));
            const ok = picked === cIdx;
            if (ok) score += 1;
            const fb = host.querySelector('#sg-fb');
            if (fb) fb.innerHTML = `<strong style="color:${ok ? 'var(--success)' : 'var(--danger)'};">${ok ? '✓ Correct!' : `✗ Ans: ${esc(cur.options[cIdx] || '')}`}</strong>${cur.explanation ? ` • ${esc(cur.explanation)}` : ''}`;
            host.querySelectorAll('[data-sg-opt]').forEach((b) => { b.disabled = true; });
            global.setTimeout(() => { idx += 1; renderSgQ(); }, 1200);
          });
        });
      };
      renderSgQ();
    });

    panel.querySelector('#mm-start-btn')?.addEventListener('click', () => {
      const host = panel.querySelector('#mm-host');
      if (!host) return;
      const drillQs = buildMentalMathDrillQuestions();
      let idx = 0;
      let score = 0;
      host.classList.remove('hidden');
      const renderDrillQ = () => {
        if (idx >= drillQs.length) {
          host.innerHTML = `
            <div class="row-wrap" style="justify-content:space-between;align-items:center;">
              <div><strong>&#9889; Warmup Complete!</strong> Score: <strong>${score}/${drillQs.length}</strong></div>
              <button type="button" class="btn btn-primary btn-sm" id="mm-again">Run Again</button>
            </div>
          `;
          host.querySelector('#mm-again')?.addEventListener('click', () => panel.querySelector('#mm-start-btn')?.click());
          return;
        }
        const cur = drillQs[idx];
        host.innerHTML = `
          <div class="small-note" style="font-weight:700;">Drill ${idx + 1}/${drillQs.length}</div>
          <div style="font-size:1.15rem;font-weight:800;margin:6px 0 10px;">${esc(cur.q)}</div>
          <div class="row-wrap" style="gap:8px;">
            ${cur.opts.map((o, oi) => `<button type="button" class="btn btn-secondary btn-sm" data-mm-opt="${oi}">${esc(o)}</button>`).join('')}
          </div>
          <div id="mm-fb" class="small-note" style="margin-top:8px;"></div>
        `;
        host.querySelectorAll('[data-mm-opt]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const picked = Number(btn.getAttribute('data-mm-opt'));
            const ok = picked === cur.correctIndex;
            if (ok) score += 1;
            const fb = host.querySelector('#mm-fb');
            if (fb) fb.innerHTML = `<strong style="color:${ok ? 'var(--success)' : 'var(--danger)'};">${ok ? '✓ Fast & Correct!' : `✗ Ans: ${esc(cur.ans)}`}</strong> • ${esc(cur.hint)}`;
            host.querySelectorAll('[data-mm-opt]').forEach((b) => { b.disabled = true; });
            setTimeout(() => { idx += 1; renderDrillQ(); }, 850);
          });
        });
      };
      renderDrillQ();
    });

    if (formulas.length > 0) {
      let speakingFormulaIdx = null;
      let loadingFormulaIdx = null;
      const buildFormulaSpeech = (fText, fIdx) => `Formula number ${fIdx + 1}. ${fText}. Is formula ko achhe se yaad rakho taaki question 70 second mein solve ho jaaye.`;
      const updateFormulaBtns = () => {
        panel.querySelectorAll('[data-cg-formula-speak]').forEach((btn) => {
          const i = Number(btn.getAttribute('data-cg-formula-speak'));
          const isLoad = loadingFormulaIdx === i;
          const isPlay = speakingFormulaIdx === i;
          btn.className = `btn ${isPlay ? 'btn-danger' : 'btn-secondary'} btn-sm`;
          btn.innerHTML = isLoad ? '&#9203; Loading...' : (isPlay ? '&#9209; Stop Voice' : '&#128266; Formula Samjhao');
        });
      };
      panel.querySelectorAll('[data-cg-formula-speak]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const fIdx = Number(btn.getAttribute('data-cg-formula-speak'));
          const fText = formulas[fIdx];
          if (!fText) return;
          if (speakingFormulaIdx === fIdx) {
            speakingFormulaIdx = null;
            loadingFormulaIdx = null;
            global.ARSpeech?.stop?.();
            updateFormulaBtns();
            return;
          }
          if (!global.ARSpeech?.isSupported?.()) {
            return global.ARApp.showToast('Voice playback is device par supported nahi hai.', 'warning');
          }
          global.ARSpeech.primeForGesture?.();
          speakingFormulaIdx = fIdx;
          loadingFormulaIdx = null;
          updateFormulaBtns();
          global.ARSpeech.speak(buildFormulaSpeech(fText, fIdx), 'hi-IN', 0.94, {
            preferAi: true,
            onLoading: () => {
              if (speakingFormulaIdx === fIdx) {
                loadingFormulaIdx = fIdx;
                updateFormulaBtns();
              }
            },
            onStart: () => {
              if (loadingFormulaIdx === fIdx) {
                loadingFormulaIdx = null;
                updateFormulaBtns();
              }
            },
            onEnd: () => {
              if (speakingFormulaIdx === fIdx) {
                speakingFormulaIdx = null;
                loadingFormulaIdx = null;
                updateFormulaBtns();
              }
            }
          });
        });
      });
      if (global.ARSpeech?.prefetch && navigator.onLine) {
        global.ARSpeech.prefetch(formulas.slice(0, 4).map((f, i) => buildFormulaSpeech(f, i)), 'hi-IN', 'Aoede');
      }
    }

    if (items.length > 0) {
      const listEl = panel.querySelector('#cg-list');
      const typeSel = panel.querySelector('#cg-type-filter');
      const searchEl = panel.querySelector('#cg-search');
      let speakingOrder = null;
      let loadingOrder = null;
      const buildHindiConceptSpeech = (it) => {
        if (it.hindiExplain && String(it.hindiExplain).trim()) {
          return String(it.hindiExplain).trim();
        }
        const parts = [
          it.question ? `Sawaal ${it.order}: ${it.question}.` : '',
          it.explanation ? `Iska hal aur jawab: ${it.explanation}.` : '',
          it.answerText ? `Sahi answer hai: ${it.answerText}.` : ''
        ];
        return parts.filter(Boolean).join(' ');
      };
      const prefetchSlice = (startIdx = 0, count = 5) => {
        if (!global.ARSpeech?.prefetch || !navigator.onLine) return;
        const slice = items.slice(startIdx, startIdx + count).map(buildHindiConceptSpeech);
        if (slice.length > 0) global.ARSpeech.prefetch(slice, 'hi-IN', 'Aoede');
      };
      const drawItems = () => {
        if (!listEl) return;
        const tVal = typeSel?.value || 'all';
        const qStr = (searchEl?.value || '').trim().toLowerCase();
        const filtered = items.filter((it) => {
          if (tVal !== 'all' && it.conceptType !== tVal) return false;
          if (!qStr) return true;
          return `${it.conceptType} ${it.question} ${it.formula} ${it.explanation} ${it.shortcutTrick}`.toLowerCase().includes(qStr);
        });
        listEl.innerHTML = filtered.map((it) => `
          <div class="card card-compact" style="border-left:4px solid var(--navy-700);">
            <div class="row-wrap" style="justify-content:space-between;gap:6px;margin-bottom:6px;align-items:center;">
              <div class="row-wrap" style="gap:6px;">
                <span class="badge badge-navy">Q${it.order} • ${esc(it.conceptKey)}</span>
                <span class="badge badge-sky">${esc(it.conceptType)}</span>
              </div>
              <button type="button" class="btn ${speakingOrder === it.order ? 'btn-danger' : 'btn-secondary'} btn-sm" data-cg-speak="${it.order}">
                ${loadingOrder === it.order ? '&#9203; Loading Gemini Voice...' : (speakingOrder === it.order ? '&#9209; Stop Voice' : '&#128266; Hindi Voice Samjhao')}
              </button>
            </div>
            <div style="font-weight:700;margin-bottom:6px;">${esc(it.question)}</div>
            ${Array.isArray(it.options) && it.options.length > 0 ? `
              <div class="row-wrap" style="gap:6px;margin-bottom:8px;">
                ${it.options.map((opt, oi) => `
                  <span class="badge ${oi === it.correctIndex ? 'badge-success' : 'badge-neutral'}">
                    ${['A', 'B', 'C', 'D'][oi]}. ${esc(opt)}${oi === it.correctIndex ? ' ✓' : ''}
                  </span>
                `).join('')}
              </div>
            ` : (it.answerText ? `<div class="small-note" style="margin-bottom:6px;"><strong>Answer:</strong> ${esc(it.answerText)}</div>` : '')}
            ${it.formula ? `<div class="small-note" style="margin-bottom:4px;"><strong>&#128208; Formula:</strong> ${esc(it.formula)}</div>` : ''}
            <div class="small-note" style="margin-bottom:4px;line-height:1.55;"><strong>&#128221; Step-by-Step:</strong><br>${esc(it.explanation).replace(/\n/g, '<br>')}</div>
            ${it.shortcutTrick ? `<div class="small-note" style="color:var(--success);font-weight:700;margin-bottom:4px;">&#9889; 30-Sec Shortcut: ${esc(it.shortcutTrick)}</div>` : ''}
            ${it.commonMistake ? `<div class="small-note" style="color:var(--warning-text);">&#9888; Common Mistake: ${esc(it.commonMistake)}</div>` : ''}
          </div>
        `).join('') || '<p class="small-note">Koi matching concept question nahi mila.</p>';

        listEl.querySelectorAll('[data-cg-speak]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const ord = Number(btn.getAttribute('data-cg-speak'));
            const itemIdx = items.findIndex((x) => Number(x.order) === ord);
            const item = itemIdx >= 0 ? items[itemIdx] : null;
            if (!item) return;
            if (speakingOrder === ord) {
              speakingOrder = null;
              loadingOrder = null;
              global.ARSpeech?.stop?.();
              drawItems();
              return;
            }
            if (!global.ARSpeech?.isSupported?.()) {
              return global.ARApp.showToast('Voice playback is device par supported nahi hai.', 'warning');
            }
            global.ARSpeech.primeForGesture?.();
            speakingOrder = ord;
            loadingOrder = null;
            drawItems();
            global.ARSpeech.speak(buildHindiConceptSpeech(item), 'hi-IN', 0.96, {
              preferAi: true,
              onLoading: () => {
                if (speakingOrder === ord) {
                  loadingOrder = ord;
                  if (panel.isConnected) drawItems();
                }
              },
              onStart: () => {
                if (loadingOrder === ord) {
                  loadingOrder = null;
                  if (panel.isConnected) drawItems();
                }
              },
              onEnd: () => {
                if (speakingOrder === ord) {
                  speakingOrder = null;
                  loadingOrder = null;
                  if (panel.isConnected) drawItems();
                }
              }
            });
            prefetchSlice(itemIdx + 1, 3);
          });
        });
      };
      drawItems();
      prefetchSlice(0, 5);
      typeSel?.addEventListener('change', drawItems);
      searchEl?.addEventListener('input', drawItems);

      const cgTimerCtrl = attachSectionStudyTimer({
        panel,
        chapterId: chapter.id,
        timeField: 'conceptTimeSec',
        doneField: 'conceptGuideDone',
        parentOverrideField: null,
        chState,
        requiredSeconds: 10 * 60,
        toggleBtnSelector: '#cg-mark-done',
        statusHostSelector: '#cg-timer-host',
        sectionLabel: 'Concept Guide'
      });

      const buildConceptQuizPool = () => {
        const withOpts = items.filter((it) => Array.isArray(it.options) && it.options.length === 4 && Number.isInteger(it.correctIndex) && it.correctIndex >= 0 && it.correctIndex <= 3);
        const formulaItems = withOpts.filter((it) => it.formula && String(it.formula).trim().length > 2);
        const nonFormulaItems = withOpts.filter((it) => !formulaItems.includes(it));
        const picked = [];
        const usedIds = new Set();
        const shuffleCopy = (arr) => [...arr].sort(() => Math.random() - 0.5);
        for (const it of shuffleCopy(formulaItems).slice(0, 5)) {
          usedIds.add(it.id);
          picked.push({ ...it, quizTag: 'Formula Check' });
        }
        for (const it of shuffleCopy([...nonFormulaItems, ...formulaItems])) {
          if (picked.length >= 20) break;
          if (usedIds.has(it.id)) continue;
          usedIds.add(it.id);
          picked.push({ ...it, quizTag: it.conceptType || 'Concept Check' });
        }
        if (picked.length < 15 && formulas.length >= 4) {
          for (let fi = 0; fi < formulas.length && picked.length < 18; fi++) {
            const targetF = formulas[fi];
            const distractors = shuffleCopy(formulas.filter((_, idx) => idx !== fi)).slice(0, 3);
            if (distractors.length === 3) {
              const opts = shuffleCopy([targetF, ...distractors]);
              picked.push({
                id: `fchk_${fi}`,
                quizTag: 'Formula Recall',
                question: `Is chapter (${chapter.title}) ka sahi Formula #${fi + 1} kaunsa hai?`,
                options: opts,
                correctIndex: opts.indexOf(targetF),
                explanation: targetF
              });
            }
          }
        }
        return picked.slice(0, 20);
      };

      panel.querySelector('#cg-quiz-start')?.addEventListener('click', () => {
        const host = panel.querySelector('#cg-quiz-host');
        if (!host) return;
        const quizQs = buildConceptQuizPool();
        if (quizQs.length === 0) {
          return global.ARApp.showToast('Is Concept Guide me MCQ options nahi hain.', 'warning');
        }
        let qIdx = 0;
        let correctCnt = 0;
        host.classList.remove('hidden');
        const renderQuizStep = () => {
          if (qIdx >= quizQs.length) {
            const pct = Math.round((correctCnt / quizQs.length) * 100);
            const passed = pct >= 70;
            if (passed) {
              cgTimerCtrl.flush();
              const bestPct = Math.max(Number(chState.conceptQuizBestPct || 0), pct);
              global.ARStorage.saveChapterState(chapter.id, {
                conceptQuizPassed: true,
                conceptGuideDone: true,
                conceptQuizBestPct: bestPct,
                conceptTimeSec: cgTimerCtrl.getTotalSec()
              }).then(() => {
                chState.conceptQuizPassed = true;
                chState.conceptGuideDone = true;
                chState.conceptQuizBestPct = bestPct;
                if (activeChapterCtx) {
                  activeChapterCtx.chState.conceptQuizPassed = true;
                  activeChapterCtx.chState.conceptGuideDone = true;
                  refreshChapterHeaderIndicators(activeChapterCtx);
                }
                global.ARApp.showToast(`Awesome! ${correctCnt}/${quizQs.length} (${pct}%) — Chapter Test & Daily MCQ ab unlock ho gaye!`, 'success');
              });
            }
            host.innerHTML = `
              <div class="stack" style="gap:8px;">
                <div>
                  <span class="badge ${passed ? 'badge-success' : 'badge-warning'}">${passed ? 'PASSED ✓' : 'Try Again (70%+ Required)'}</span>
                  <h3 style="margin:6px 0 4px;">Score: ${correctCnt}/${quizQs.length} (${pct}%)</h3>
                  <p class="small-note" style="margin:0;">${passed ? 'Concept Guide complete ho gaya! Ab aap Chapter Test aur Daily MCQ Exam de sakte hain.' : '70% ya usse zyada laane par Chapter Test aur Daily MCQ unlock honge.'}</p>
                </div>
                <div class="row-wrap" style="gap:8px;">
                  <button type="button" class="btn btn-secondary btn-sm" id="cg-quiz-retry">Retake Test</button>
                  ${passed ? `<button type="button" class="btn btn-primary btn-sm" id="cg-go-test">Open Chapter Test &rarr;</button>` : ''}
                </div>
              </div>
            `;
            host.querySelector('#cg-quiz-retry')?.addEventListener('click', () => panel.querySelector('#cg-quiz-start')?.click());
            host.querySelector('#cg-go-test')?.addEventListener('click', () => global.ARApp.navigate('chapter', { chapterId: chapter.id, tab: 'test' }));
            return;
          }
          const cur = quizQs[qIdx];
          host.innerHTML = `
            <div class="row-wrap" style="justify-content:space-between;margin-bottom:6px;">
              <span class="badge badge-navy">Q${qIdx + 1} / ${quizQs.length}</span>
              <span class="badge badge-sky">${esc(cur.quizTag || 'Concept Check')}</span>
            </div>
            <div style="font-weight:700;margin-bottom:8px;">${esc(cur.question)}</div>
            <div class="stack" style="gap:6px;">
              ${cur.options.map((opt, oi) => `<button type="button" class="btn btn-secondary btn-sm" style="text-align:left;justify-content:flex-start;" data-cgq-opt="${oi}">${['A', 'B', 'C', 'D'][oi]}. ${esc(opt)}</button>`).join('')}
            </div>
            <div id="cgq-fb" class="small-note" style="margin-top:8px;"></div>
          `;
          host.querySelectorAll('[data-cgq-opt]').forEach((b) => {
            b.addEventListener('click', () => {
              const picked = Number(b.getAttribute('data-cgq-opt'));
              const ok = picked === cur.correctIndex;
              if (ok) correctCnt += 1;
              const fb = host.querySelector('#cgq-fb');
              if (fb) {
                fb.innerHTML = `<strong style="color:${ok ? 'var(--success)' : 'var(--danger)'};">${ok ? '✓ Sahi Jawab!' : `✗ Sahi Answer: ${['A', 'B', 'C', 'D'][cur.correctIndex]}. ${esc(cur.options[cur.correctIndex])}`}</strong><br>${esc(cur.explanation || '')}`;
              }
              host.querySelectorAll('[data-cgq-opt]').forEach((x) => { x.disabled = true; });
              const nextBtn = document.createElement('button');
              nextBtn.type = 'button';
              nextBtn.className = 'btn btn-primary btn-sm';
              nextBtn.style.marginTop = '8px';
              nextBtn.textContent = qIdx + 1 < quizQs.length ? 'Next Question →' : 'See Result →';
              nextBtn.addEventListener('click', () => { qIdx += 1; renderQuizStep(); });
              fb?.appendChild(document.createElement('br'));
              fb?.appendChild(nextBtn);
            });
          });
        };
        renderQuizStep();
      });

      panel.querySelector('#cg-mark-done')?.addEventListener('click', async () => {
        cgTimerCtrl.flush();
        if (!chState.conceptGuideDone && items.length > 0 && !chState.conceptQuizPassed) {
          global.ARApp.showToast('Pehle upar wala 15–20 Q Formula & Concept Test (70%+) pass karein!', 'warning');
          panel.querySelector('#cg-quiz-card')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
          return;
        }
        const nextVal = !chState.conceptGuideDone;
        await global.ARStorage.saveChapterState(chapter.id, {
          conceptGuideDone: nextVal,
          conceptTimeSec: cgTimerCtrl.getTotalSec()
        });
        chState.conceptGuideDone = nextVal;
        global.ARApp.showToast(nextVal ? '50-Q Concept Guide complete! Ab Chapter Test & Daily MCQ de sakte hain.' : 'Concept Guide unmarked.', 'success');
        if (activeChapterCtx) {
          activeChapterCtx.chState.conceptGuideDone = nextVal;
          refreshChapterHeaderIndicators(activeChapterCtx);
        }
        renderMathConceptGuideTab(panel, rootContainer, section, chapter, chState, mathConceptGuide);
      });
    }
  }

  function renderDailyMcqExamTab(panel, rootContainer, section, chapter, chQuestions, dailyHistory, practiceRotation, geminiLocks = {}, strictBlocked = false, chState = {}, chMistakes = [], mathConceptGuide = null) {
    const esc = global.ARAnalytics.escapeHtml;
    const hasNcertPdf = Boolean(chapter.ncertPdf && chapter.ncertPdf.uploadId);
    const docInfo = getParentDocSummary(chapter, chQuestions, chState);
    const dailyLock = geminiLocks[`daily_chapter:${chapter.id}`];
    const isDailyLocked = !docInfo.isLockedByDoc && Boolean(dailyLock?.locked && Array.isArray(dailyLock.questionIds) && dailyLock.questionIds.length > 0);
    const practiceLock = geminiLocks[`chapter_practice:${chapter.id}`];
    const isPracticeLocked = !docInfo.isLockedByDoc && Boolean(practiceLock?.locked && Array.isArray(practiceLock.questionIds) && practiceLock.questionIds.length > 0);
    const firstPendingSet = docInfo.sets.find((s) => !docInfo.completedSets.includes(s.setIndex)) || docInfo.sets[0];
    const doneSetCount = docInfo.sets.filter((s) => docInfo.completedSets.includes(s.setIndex) || docInfo.dtDone).length;

    panel.innerHTML = `
      <div class="stack">
        ${buildMathPreTestRecapHtml(section, chapter, chState, mathConceptGuide, esc)}
        ${docInfo.docCount > 0 ? `
          <div class="notice-banner ${docInfo.isLockedByDoc ? 'is-warning' : 'is-success'}">
            <div>
              <strong>${docInfo.isLockedByDoc ? '&#128274; Parent Doc Assignment Active' : '&#9989; Parent Doc Complete — AI Unlocked!'}:</strong>
              Parent ne is chapter me <strong>${docInfo.docCount} Questions</strong> upload kiye hain
              (Easy: <strong>${docInfo.easyCount}</strong> • Moderate: <strong>${docInfo.moderateCount}</strong> • Hard: <strong>${docInfo.hardCount}</strong>).
              <div class="row-wrap" style="gap:6px;margin-top:6px;">
                <span class="badge ${docInfo.ctDone ? 'badge-success' : 'badge-warning'}">1. Chapter Test: ${docInfo.ctDone ? 'Done ✓' : 'Pending'}</span>
                <span class="badge ${docInfo.dtDone ? 'badge-success' : 'badge-warning'}">2. Daily MCQ Sets: ${doneSetCount}/${docInfo.totalSets} (${docInfo.docCount} Qs)</span>
              </div>
              ${docInfo.isLockedByDoc ? `<div class="small-note" style="margin-top:4px;">Jab tak saare <strong>${docInfo.docCount} Questions (${docInfo.totalSets} Sets) + Chapter Test</strong> complete nahi hote, <strong>AI Question Generate</strong> locked rahega.</div>` : ''}
            </div>
          </div>
        ` : (!hasNcertPdf ? `
          <div class="notice-banner is-warning">
            <div>
              <strong>NCERT Book PDF Upload Nahi Hai:</strong> Is chapter ke Daily MCQ Exam ya AI Questions generate karne ke liye pehle Parent Portal se NCERT Book PDF (ya Doc Questions) upload karein.
            </div>
          </div>
        ` : '')}
        ${strictBlocked && !isDailyLocked && !docInfo.isLockedByDoc ? `
          <div class="notice-banner is-warning" style="justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;">
            <div>
              <strong>&#128274; Parent Strict Rule Active:</strong> Test start karne se pehle kam se kam <strong>Chapter Video</strong> dekhein ya <strong>AI Notes</strong> padhein!
            </div>
            <div class="row-wrap" style="gap:6px;">
              <button type="button" class="btn btn-secondary btn-sm" data-strict-go="video">1. Open Video &rarr;</button>
              <button type="button" class="btn btn-primary btn-sm" data-strict-go="notes">2. Open AI Notes &rarr;</button>
            </div>
          </div>
        ` : ''}
        ${isDailyLocked ? `
          <div class="notice-banner is-warning">
            <div>
              <strong>&#128274; 100% Mastery Lock Active (Daily 100-Q):</strong>
              Last score: <strong>${dailyLock.lastCorrectCount}/${dailyLock.totalQuestions}</strong> (Best: ${dailyLock.bestCorrectCount}/${dailyLock.totalQuestions}).
              Jab tak is 100-question set mein <strong>100% (${dailyLock.totalQuestions}/${dailyLock.totalQuestions})</strong> sahi nahi kar lete, naya 100-Q Gemini set generate nahi hoga — niche se wahi paper dubara dein!
            </div>
          </div>
        ` : ''}
        <div class="card card-navy">
          <div class="row-wrap" style="justify-content:space-between;">
            <div>
              <span class="badge badge-sky">${docInfo.docCount > 0 && docInfo.isLockedByDoc ? `${docInfo.docCount} Qs • ${docInfo.totalSets} Balanced Set${docInfo.totalSets > 1 ? 's' : ''} (100 Qs/Set)` : '100 Qs • 116m 40s (70s/Q) • NCERT PDF Based'}</span>
              <h2 style="margin:8px 0 4px;">${docInfo.isLockedByDoc ? `Daily MCQ Exam (${docInfo.docCount} Parent Questions)` : 'Daily Chapter MCQ Examination'}</h2>
              <p style="margin:0;color:var(--sky-100);font-size:0.92rem;">
                ${docInfo.isLockedByDoc
                  ? (docInfo.totalSets > 1
                    ? `Bina sir bhari hue aaram se <strong>100-100 question sets</strong> me complete karein — ya ek saath poore ${docInfo.docCount} Qs dein.`
                    : `AI Classified: <strong>${docInfo.easyCount} Easy • ${docInfo.moderateCount} Moderate • ${docInfo.hardCount} Hard</strong>. 70 seconds per question!`)
                  : 'Distribution: <strong>40 Easy • 40 Moderate • 20 Hard</strong> from uploaded NCERT PDF. 70 seconds per question &amp; option locks once selected!'}
              </p>
            </div>
            <div class="row-wrap" style="gap:8px;">
              ${docInfo.docCount > 0 ? (docInfo.totalSets > 1 ? `
                <button type="button" class="btn btn-sky" data-dc-doc-set="${firstPendingSet ? firstPendingSet.setIndex : 0}">
                  Start Set ${(firstPendingSet ? firstPendingSet.setIndex : 0) + 1} (${firstPendingSet ? (firstPendingSet.questions.length || (firstPendingSet.endNum - firstPendingSet.startNum + 1)) : 100} Qs) &rarr;
                </button>
                <button type="button" class="btn btn-secondary" id="dc-parent-all-btn">
                  Start All ${docInfo.docCount} Qs Together
                </button>
              ` : `
                <button type="button" class="btn btn-sky" id="dc-parent-all-btn">
                  ${docInfo.dtDone ? `Retake ${docInfo.docCount}-Q Daily Exam` : `Start ${docInfo.docCount}-Q Daily Exam`} &rarr;
                </button>
              `) : ''}
              ${!docInfo.isLockedByDoc ? `
                <button type="button" class="btn ${docInfo.docCount > 0 ? 'btn-secondary' : 'btn-sky'}" id="dc-start-btn" ${(strictBlocked && !isDailyLocked) || (chQuestions.length === 0 && !navigator.onLine) ? 'disabled' : ''}>
                  ${isDailyLocked ? `Retake Locked ${dailyLock.totalQuestions}-Q Paper &rarr;` : 'Start 100-Q AI Daily Exam'}
                </button>
              ` : ''}
            </div>
          </div>
          ${!docInfo.isLockedByDoc && !isDailyLocked && navigator.onLine ? `
            <label class="row-wrap" style="margin-top:12px;font-size:0.86rem;color:var(--sky-100);">
              <input type="checkbox" id="dc-use-gemini" checked>
              Generate fresh Class 8 questions from NCERT PDF with Gemini AI (when online)
            </label>
          ` : `
            <p class="small-note" style="margin:10px 0 0;color:var(--sky-200);">
              ${docInfo.isLockedByDoc
                ? `Parent Doc Mode: Poore ${docInfo.docCount} questions (${docInfo.totalSets} sets) + Chapter Test complete karte hi AI Generate unlock ho jaayega.`
                : (isDailyLocked
                  ? 'Locked Paper Mode: Reuses your exact generated questions with 0 extra Gemini calls until 100% is achieved.'
                  : 'Offline Mode: Uses locally cached questions &amp; procedural variants without requiring internet.')}
            </p>
          `}
        </div>

        ${docInfo.docCount > 0 && docInfo.totalSets > 1 ? `
          <div class="card">
            <h3 class="section-heading" style="margin-bottom:4px;">100-Question Divided Sets (${doneSetCount}/${docInfo.totalSets} Complete)</h3>
            <p class="small-note" style="margin-top:0;">Har set me Easy, Moderate aur Hard balanced hain. Sabhi sets pure karne par AI Generate unlock hoga.</p>
            <div class="grid-2" style="gap:10px;">
              ${docInfo.sets.map((s) => {
                const isSetDone = docInfo.dtDone || docInfo.completedSets.includes(s.setIndex);
                const sCnt = s.questions.length || (s.endNum - s.startNum + 1);
                const sEasy = s.questions.filter((q) => String(q.difficulty || '').toLowerCase() === 'easy').length;
                const sHard = s.questions.filter((q) => ['hard', 'difficult'].includes(String(q.difficulty || '').toLowerCase())).length;
                const sMod = Math.max(0, sCnt - sEasy - sHard);
                return `
                  <div class="card card-compact ${isSetDone ? '' : 'card-sky'}" style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
                    <div>
                      <div class="row-wrap" style="gap:6px;align-items:center;">
                        <strong style="color:var(--navy-900);">Set ${s.setIndex + 1} (${sCnt} Qs)</strong>
                        <span class="badge ${isSetDone ? 'badge-success' : 'badge-warning'}">${isSetDone ? 'Done ✓' : 'Pending'}</span>
                      </div>
                      <div class="small-note" style="margin-top:2px;">Q${s.startNum}–${s.endNum}${s.questions.length ? ` • Easy ${sEasy} • Mod ${sMod} • Hard ${sHard}` : ''}</div>
                    </div>
                    <button type="button" class="btn ${isSetDone ? 'btn-secondary' : 'btn-primary'} btn-sm" data-dc-doc-set="${s.setIndex}">
                      ${isSetDone ? 'Retake' : `Start Set ${s.setIndex + 1} →`}
                    </button>
                  </div>
                `;
              }).join('')}
            </div>
          </div>
        ` : ''}

        <div class="card">
          <h3 class="section-heading">Quick Untimed Practice (20 Qs / Batch)</h3>
          <p class="small-note" style="margin-top:0;">
            Relaxed Class 8 practice with instant explanations. Pool: <strong>${chQuestions.length}</strong> • Round #${Math.max(1, Number(practiceRotation.cycleNumber) || 1)}.
          </p>
          ${isPracticeLocked ? `
            <div class="notice-banner is-warning" style="margin-bottom:10px;">
              <div><strong>AI Practice Locked (${practiceLock.lastCorrectCount}/${practiceLock.totalQuestions}):</strong> Pehle current ${practiceLock.totalQuestions} AI questions ko 100% sahi karein, tabhi naye 20 AI questions generate honge.</div>
            </div>
          ` : ''}
          <div class="row-wrap" style="gap:8px;">
            <button type="button" class="btn btn-primary btn-sm" data-cp-diff="All" ${chQuestions.length === 0 ? 'disabled' : ''}>Practice 20 Qs</button>
            <button type="button" class="btn btn-secondary btn-sm" data-cp-diff="Easy">Easy</button>
            <button type="button" class="btn btn-secondary btn-sm" data-cp-diff="Moderate">Moderate</button>
            <button type="button" class="btn btn-secondary btn-sm" data-cp-diff="Hard">Hard</button>
            <button type="button" class="btn ${docInfo.isLockedByDoc || isPracticeLocked ? 'btn-warning' : 'btn-sky'} btn-sm" id="cp-gen-ai-mcqs" ${docInfo.isLockedByDoc || (!isPracticeLocked && !navigator.onLine) ? 'disabled' : ''}>
              ${docInfo.isLockedByDoc
                ? `🔒 AI Locked (Finish All ${docInfo.docCount} Qs First)`
                : (isPracticeLocked
                  ? `Retry Locked ${practiceLock.totalQuestions} AI Qs (${practiceLock.lastCorrectCount}/${practiceLock.totalQuestions})`
                  : (navigator.onLine ? 'AI Generate 20 Fresh Class 8 Qs' : 'Offline'))}
            </button>
          </div>
        </div>

        ${dailyHistory.length > 0 ? `
          <div class="card">
            <h3 class="section-heading">Daily Chapter Exam History (${dailyHistory.length})</h3>
            ${renderChapterExamHistoryCards({ items: dailyHistory.slice(0, 12), mode: 'daily_mcq', emptyText: '', chMistakes, esc })}
          </div>
        ` : ''}
      </div>
    `;

    panel.querySelectorAll('[data-strict-go]').forEach((btn) => {
      btn.addEventListener('click', () => global.ARApp.navigate('chapter', { chapterId: chapter.id, tab: btn.getAttribute('data-strict-go') }));
    });

    bindChapterExamHistoryCardActions(panel, rootContainer, chapter, dailyHistory, 'daily_mcq', chMistakes);

    const isConceptBlocked = supportsConceptGuide(section, chapter, mathConceptGuide) && Array.isArray(mathConceptGuide?.items) && mathConceptGuide.items.length > 0 && !chState?.conceptGuideDone;
    const ensureConceptReady = () => {
      if (!isConceptBlocked) return true;
      global.ARApp.showToast('Pehle 8. 50-Q Concept Guide padhein aur 15–20 Q Formula+Concept Test pass karein!', 'warning');
      global.ARApp.navigate('chapter', { chapterId: chapter.id, tab: 'concept_guide' });
      return false;
    };

    panel.querySelectorAll('[data-dc-doc-set]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        if (!ensureConceptReady()) return;
        const setIdx = Number(btn.getAttribute('data-dc-doc-set'));
        const chosenSet = docInfo.sets.find((s) => s.setIndex === setIdx) || docInfo.sets[0];
        const qLen = chosenSet ? (chosenSet.questions.length || (chosenSet.endNum - chosenSet.startNum + 1)) : Math.min(100, docInfo.docCount);
        const origLabel = btn.textContent;
        btn.disabled = true;
        btn.textContent = `Loading Set ${setIdx + 1}...`;
        try {
          await global.ARExamination.launchPreparedChapterExam(rootContainer, {
            examType: 'daily_chapter',
            section,
            chapter,
            questionCount: qLen,
            durationMinutes: Math.round((qLen * 70) / 60),
            useGemini: false,
            useParentDoc: true,
            parentDocSetIndex: setIdx,
            fallbackPool: chQuestions
          });
        } catch (err) {
          global.ARApp.showToast(err.message || 'Could not start Daily MCQ Set.', 'danger');
          btn.disabled = false;
          btn.textContent = origLabel;
        }
      });
    });

    panel.querySelector('#dc-parent-all-btn')?.addEventListener('click', async () => {
      if (!ensureConceptReady()) return;
      const btn = panel.querySelector('#dc-parent-all-btn');
      const origLabel = btn.textContent;
      btn.disabled = true;
      btn.textContent = `Loading ${docInfo.docCount}-Q Exam...`;
      try {
        await global.ARExamination.launchPreparedChapterExam(rootContainer, {
          examType: 'daily_chapter',
          section,
          chapter,
          questionCount: docInfo.docCount,
          durationMinutes: Math.round((docInfo.docCount * 70) / 60),
          useGemini: false,
          useParentDoc: true,
          parentDocAllInOne: true,
          fallbackPool: chQuestions
        });
      } catch (err) {
        global.ARApp.showToast(err.message || 'Could not start Parent Doc exam.', 'danger');
        btn.disabled = false;
        btn.textContent = origLabel;
      }
    });

    panel.querySelector('#dc-start-btn')?.addEventListener('click', async () => {
      if (!ensureConceptReady()) return;
      if (docInfo.isLockedByDoc) {
        global.ARApp.showToast(`Pehle Parent ke ${docInfo.docCount} Questions ka Chapter Test + Daily Test complete karein!`, 'warning');
        return;
      }
      if (!hasNcertPdf) {
        global.ARApp.showNcertRequiredPopup([chapter], { chapterId: chapter.id });
        return;
      }
      const useGemini = !isDailyLocked && Boolean(panel.querySelector('#dc-use-gemini')?.checked) && navigator.onLine;
      const btn = panel.querySelector('#dc-start-btn');
      btn.disabled = true;
      btn.textContent = isDailyLocked ? 'Loading Locked 100-Q Paper...' : 'Preparing 100-Q Exam (AI + Bank)...';
      try {
        await global.ARExamination.launchPreparedChapterExam(rootContainer, {
          examType: 'daily_chapter',
          section,
          chapter,
          questionCount: isDailyLocked ? dailyLock.totalQuestions : 100,
          durationMinutes: Math.round(((isDailyLocked ? dailyLock.totalQuestions : 100) * 70) / 60),
          useGemini,
          useLockedPaper: isDailyLocked,
          fallbackPool: chQuestions,
          onProgress: (p) => {
            btn.textContent = `AI Generated ${p.generated}/${p.total} Qs...`;
          }
        });
      } catch (err) {
        if (err && err.code === 'NCERT_PDF_REQUIRED') {
          global.ARApp.showNcertRequiredPopup([chapter], { chapterId: chapter.id });
        } else {
          global.ARApp.showToast(err.message || 'Could not start exam.', 'danger');
        }
        btn.disabled = false;
        btn.textContent = isDailyLocked ? `Retake Locked ${dailyLock.totalQuestions}-Q Paper →` : 'Start 100-Q Daily Exam';
      }
    });

    panel.querySelectorAll('[data-cp-diff]').forEach((btn) => {
      btn.addEventListener('click', () => startChapterPractice(rootContainer, chapter.id, btn.getAttribute('data-cp-diff')));
    });

    panel.querySelector('#cp-gen-ai-mcqs')?.addEventListener('click', async () => {
      if (isPracticeLocked) {
        const qMap = new Map(chQuestions.map((q) => [q.id, q]));
        const lockedSet = practiceLock.questionIds.map((id) => qMap.get(id)).filter(Boolean);
        if (lockedSet.length > 0) {
          await startChapterPractice(
            rootContainer,
            chapter.id,
            'All',
            lockedSet,
            `${chapter.title} — Locked AI Set (Score 100% to Unlock)`,
            async (_passed, stats) => {
              await global.ARStorage.updateGeminiLock({
                examType: 'chapter_practice',
                chapterId: chapter.id,
                questionIds: lockedSet.map((q) => q.id),
                correctCount: stats.correctCount,
                totalQuestions: stats.totalQuestions,
                isSubmission: true
              });
              if (stats.correctCount >= stats.totalQuestions) {
                global.ARApp.showToast('100% Mastery Unlocked! Ab naye 20 AI Qs generate kar sakte hain!', 'success');
              }
            }
          );
          return;
        }
      }

      if (!hasNcertPdf) {
        global.ARApp.showNcertRequiredPopup([chapter], { chapterId: chapter.id });
        return;
      }
      const btn = panel.querySelector('#cp-gen-ai-mcqs');
      btn.disabled = true;
      btn.textContent = 'Generating 20 Class 8 Qs...';
      try {
        const res = await global.ARApi.aiRequest({
          action: 'generate_mcqs',
          chapterId: chapter.id,
          count: 20,
          lockScope: `chapter_practice:${chapter.id}`
        });
        const generated = Array.isArray(res.questions) ? res.questions : [];
        if (generated.length === 0) {
          throw new Error('Gemini did not return new questions. Please try again.');
        }
        await global.ARStorage.mergeQuestions(generated);
        await global.ARStorage.updateGeminiLock({
          examType: 'chapter_practice',
          chapterId: chapter.id,
          questionIds: generated.map((q) => q.id),
          totalQuestions: generated.length,
          usedGemini: true,
          isSubmission: false
        });
        global.ARApp.showToast(`Generated ${generated.length} fresh Class 8 questions!`, 'success');
        await startChapterPractice(
          rootContainer,
          chapter.id,
          'All',
          generated,
          `${chapter.title} — Fresh AI Practice`,
          async (_passed, stats) => {
            await global.ARStorage.updateGeminiLock({
              examType: 'chapter_practice',
              chapterId: chapter.id,
              questionIds: generated.map((q) => q.id),
              correctCount: stats.correctCount,
              totalQuestions: stats.totalQuestions,
              usedGemini: true,
              isSubmission: true
            });
            if (stats.correctCount >= stats.totalQuestions) {
              global.ARApp.showToast('100% Mastery Unlocked! Naya AI practice set available hai.', 'success');
            }
          }
        );
      } catch (err) {
        if (err && err.code === 'NCERT_PDF_REQUIRED') {
          global.ARApp.showNcertRequiredPopup([chapter], { chapterId: chapter.id });
        } else {
          global.ARApp.showToast(err.message || 'Could not generate AI questions.', 'danger');
        }
        btn.disabled = false;
        btn.textContent = 'AI Generate 20 Fresh Class 8 Qs';
      }
    });
  }

  function renderChapterTestTab(panel, rootContainer, section, chapter, chQuestions, testHistory, chMistakes = [], geminiLocks = {}, strictBlocked = false, chState = {}, mathConceptGuide = null) {
    const esc = global.ARAnalytics.escapeHtml;
    const hasNcertPdf = Boolean(chapter.ncertPdf && chapter.ncertPdf.uploadId);
    const docInfo = getParentDocSummary(chapter, chQuestions, chState);
    const sizeLabels = { 25: '25 Questions (29m 10s)', 50: '50 Questions (58m 20s)', 100: '100 Questions (116m 40s)' };
    const weakTopics = [...new Set(chMistakes.map((m) => String(m.topic || '').trim()).filter(Boolean))];
    const weakPoolCount = chQuestions.length + chMistakes.length;
    const ctLock = geminiLocks[`chapter_test:${chapter.id}`];
    const isCtLocked = !docInfo.isLockedByDoc && Boolean(ctLock?.locked && Array.isArray(ctLock.questionIds) && ctLock.questionIds.length > 0);
    const doneSetCount = docInfo.sets.filter((s) => docInfo.completedSets.includes(s.setIndex) || docInfo.dtDone).length;

    panel.innerHTML = `
      <div class="stack">
        ${buildMathPreTestRecapHtml(section, chapter, chState, mathConceptGuide, esc)}
        ${docInfo.docCount > 0 ? `
          <div class="notice-banner ${docInfo.isLockedByDoc ? 'is-warning' : 'is-success'}">
            <div>
              <strong>${docInfo.isLockedByDoc ? '&#128274; Parent Classified Chapter Bank' : '&#9989; Parent Doc Complete — AI Unlocked!'}:</strong>
              Parent ne <strong>${docInfo.docCount} Questions</strong> Easy, Moderate aur Hard me divide karke assign kiye hain.
              <div class="row-wrap" style="gap:6px;margin-top:6px;">
                <span class="badge badge-success">Easy: ${docInfo.easyCount} Qs</span>
                <span class="badge badge-sky">Moderate: ${docInfo.moderateCount} Qs</span>
                <span class="badge badge-warning">Hard: ${docInfo.hardCount} Qs</span>
                <span class="badge ${docInfo.ctDone ? 'badge-success' : 'badge-warning'}">Chapter Test: ${docInfo.ctDone ? 'Done ✓' : 'Pending'}</span>
                <span class="badge ${docInfo.dtDone ? 'badge-success' : 'badge-warning'}">Daily MCQ: ${doneSetCount}/${docInfo.totalSets} Sets</span>
              </div>
              ${docInfo.isLockedByDoc ? `<div class="small-note" style="margin-top:4px;">Poore <strong>${docInfo.docCount} Questions (Daily MCQ Sets)</strong> + ek Chapter Test complete hone tak AI Generate locked rahega.</div>` : ''}
            </div>
          </div>
        ` : (!hasNcertPdf ? `
          <div class="notice-banner is-warning">
            <div>
              <strong>NCERT Book PDF Upload Nahi Hai:</strong> Chapter Test sirf uploaded NCERT Book PDF (ya Parent Doc Questions) se banega. Pehle Parent Portal se upload karein.
            </div>
          </div>
        ` : '')}
        ${strictBlocked && !isCtLocked && !docInfo.isLockedByDoc ? `
          <div class="notice-banner is-warning" style="justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;">
            <div>
              <strong>&#128274; Parent Strict Rule Active:</strong> Chapter Test dene se pehle <strong>Chapter Video</strong> dekhein ya <strong>AI Notes</strong> padhein!
            </div>
            <div class="row-wrap" style="gap:6px;">
              <button type="button" class="btn btn-secondary btn-sm" data-strict-go="video">1. Open Video &rarr;</button>
              <button type="button" class="btn btn-primary btn-sm" data-strict-go="notes">2. Open AI Notes &rarr;</button>
            </div>
          </div>
        ` : ''}
        ${isCtLocked ? `
          <div class="notice-banner is-warning">
            <div>
              <strong>&#128274; 100% Mastery Lock Active (Chapter Test):</strong>
              Last score: <strong>${ctLock.lastCorrectCount}/${ctLock.totalQuestions}</strong> (Best: ${ctLock.bestCorrectCount}/${ctLock.totalQuestions}).
              Pehle is locked ${ctLock.totalQuestions}-question test ko <strong>100% (${ctLock.totalQuestions}/${ctLock.totalQuestions})</strong> sahi karein — tabhi naye Gemini questions (25/50/100 Qs) unlock honge!
            </div>
          </div>
        ` : ''}
        <div class="card">
          <h2 class="section-heading">Adaptive Chapter Test Engine (70s/Q • Locked Option)</h2>
          <p class="small-note" style="margin-top:0;">
            ${docInfo.isLockedByDoc
              ? `Parent ke uploaded bank (${docInfo.docCount} Qs) se Easy, Moderate &amp; Hard mix ya specific difficulty level test start karein.`
              : 'Every question is generated from your uploaded <strong>NCERT Book PDF</strong> (Easy + Moderate + Hard mixed, Class 8 standard). 70 seconds per question; option locks once selected.'}
          </p>
          ${weakTopics.length > 0 ? `
            <p class="small-note" style="margin-top:0;color:var(--warning-text);">
              <strong>Weak Topics Detected (${weakTopics.length}):</strong> ${esc(weakTopics.slice(0, 4).join(', '))}${weakTopics.length > 4 ? '...' : ''}
            </p>
          ` : ''}
          ${!docInfo.isLockedByDoc && !isCtLocked && navigator.onLine ? `
            <label class="row-wrap" style="margin-bottom:12px;font-size:0.86rem;font-weight:600;">
              <input type="checkbox" id="ct-use-gemini" checked>
              Generate fresh NCERT PDF questions with Gemini AI (online)
            </label>
          ` : ''}
          ${docInfo.docCount > 0 ? `
            <div style="margin-bottom:12px;">
              <div class="small-note" style="font-weight:700;color:var(--navy-900);margin-bottom:6px;">Classified by Difficulty (Parent Bank):</div>
              <div class="row-wrap" style="gap:8px;">
                ${docInfo.easyCount > 0 ? `<button type="button" class="btn btn-secondary btn-sm" data-ct-doc-diff="Easy">Easy Test (${docInfo.easyCount} Qs)</button>` : ''}
                ${docInfo.moderateCount > 0 ? `<button type="button" class="btn btn-secondary btn-sm" data-ct-doc-diff="Moderate">Moderate Test (${docInfo.moderateCount} Qs)</button>` : ''}
                ${docInfo.hardCount > 0 ? `<button type="button" class="btn btn-secondary btn-sm" data-ct-doc-diff="Hard">Hard Test (${docInfo.hardCount} Qs)</button>` : ''}
              </div>
            </div>
          ` : ''}
          <div class="row-wrap" style="gap:10px;">
            ${isCtLocked ? `
              <button type="button" class="btn btn-primary" id="ct-retake-locked">
                Retake Locked ${ctLock.totalQuestions}-Q Paper (Score ${ctLock.totalQuestions}/${ctLock.totalQuestions} to Unlock) &rarr;
              </button>
            ` : (docInfo.isLockedByDoc ? `
              <button type="button" class="btn btn-primary" data-ct-doc-size="25">${Math.min(25, docInfo.docCount)} Questions</button>
              ${docInfo.docCount > 25 ? `<button type="button" class="btn btn-secondary" data-ct-doc-size="50">${Math.min(50, docInfo.docCount)} Questions</button>` : ''}
              ${docInfo.docCount > 50 ? `<button type="button" class="btn btn-secondary" data-ct-doc-size="100">${Math.min(100, docInfo.docCount)} Questions</button>` : ''}
            ` : `
              <button type="button" class="btn btn-primary" data-ct-size="25" ${strictBlocked || (chQuestions.length === 0 && !navigator.onLine) ? 'disabled' : ''}>${sizeLabels[25]}</button>
              <button type="button" class="btn btn-secondary" data-ct-size="50" ${strictBlocked || (chQuestions.length === 0 && !navigator.onLine) ? 'disabled' : ''}>${sizeLabels[50]}</button>
              <button type="button" class="btn btn-secondary" data-ct-size="100" ${strictBlocked || (chQuestions.length === 0 && !navigator.onLine) ? 'disabled' : ''}>${sizeLabels[100]}</button>
            `)}
            <button type="button" class="btn btn-sky" id="ct-weak-btn" ${weakPoolCount === 0 ? 'disabled' : ''}>
              ${weakTopics.length > 0 ? 'Practice Weak Topics (15 Qs)' : 'Quick Untimed Drill (15 Qs)'}
            </button>
          </div>
        </div>

        <div class="card">
          <h2 class="section-heading">Chapter Test History${testHistory.length > 0 ? ` (${testHistory.length})` : ''}</h2>
          ${renderChapterExamHistoryCards({ items: testHistory, mode: 'test', emptyText: 'No Chapter Test attempts recorded yet.', chMistakes, esc })}
        </div>
      </div>
    `;

    panel.querySelectorAll('[data-strict-go]').forEach((btn) => {
      btn.addEventListener('click', () => global.ARApp.navigate('chapter', { chapterId: chapter.id, tab: btn.getAttribute('data-strict-go') }));
    });

    const isConceptBlocked = supportsConceptGuide(section, chapter, mathConceptGuide) && Array.isArray(mathConceptGuide?.items) && mathConceptGuide.items.length > 0 && !chState?.conceptGuideDone;
    const ensureConceptReady = () => {
      if (!isConceptBlocked) return true;
      global.ARApp.showToast('Pehle 8. 50-Q Concept Guide padhein aur 15–20 Q Formula+Concept Test pass karein!', 'warning');
      global.ARApp.navigate('chapter', { chapterId: chapter.id, tab: 'concept_guide' });
      return false;
    };

    panel.querySelectorAll('[data-ct-doc-diff]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        if (!ensureConceptReady()) return;
        const diff = btn.getAttribute('data-ct-doc-diff');
        const origLabel = btn.textContent;
        btn.disabled = true;
        btn.textContent = `Loading ${diff} Test...`;
        try {
          await global.ARExamination.launchPreparedChapterExam(rootContainer, {
            examType: 'chapter_test',
            section,
            chapter,
            difficulty: diff,
            useGemini: false,
            useParentDoc: true,
            fallbackPool: chQuestions
          });
        } catch (err) {
          global.ARApp.showToast(err.message || `Could not start ${diff} test.`, 'danger');
          btn.disabled = false;
          btn.textContent = origLabel;
        }
      });
    });

    panel.querySelectorAll('[data-ct-doc-size]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        if (!ensureConceptReady()) return;
        const desired = Number(btn.getAttribute('data-ct-doc-size')) || 25;
        const size = Math.min(docInfo.docCount, desired);
        const origLabel = btn.textContent;
        btn.disabled = true;
        btn.textContent = `Loading ${size}-Q Test...`;
        try {
          await global.ARExamination.launchPreparedChapterExam(rootContainer, {
            examType: 'chapter_test',
            section,
            chapter,
            questionCount: size,
            durationMinutes: Math.round((size * 70) / 60),
            useGemini: false,
            useParentDoc: true,
            fallbackPool: chQuestions
          });
        } catch (err) {
          global.ARApp.showToast(err.message || 'Could not start chapter test.', 'danger');
          btn.disabled = false;
          btn.textContent = origLabel;
        }
      });
    });

    panel.querySelector('#ct-retake-locked')?.addEventListener('click', async () => {
      if (!ensureConceptReady()) return;
      const btn = panel.querySelector('#ct-retake-locked');
      btn.disabled = true;
      btn.textContent = 'Loading Locked Paper...';
      try {
        await global.ARExamination.launchPreparedChapterExam(rootContainer, {
          examType: 'chapter_test',
          section,
          chapter,
          questionCount: ctLock.totalQuestions || 25,
          durationMinutes: Math.round(((ctLock.totalQuestions || 25) * 70) / 60),
          useGemini: false,
          useLockedPaper: true,
          fallbackPool: chQuestions
        });
      } catch (err) {
        global.ARApp.showToast(err.message || 'Could not launch locked paper.', 'danger');
        btn.disabled = false;
        btn.textContent = `Retake Locked ${ctLock.totalQuestions}-Q Paper (Score ${ctLock.totalQuestions}/${ctLock.totalQuestions} to Unlock) →`;
      }
    });

    panel.querySelector('#ct-weak-btn')?.addEventListener('click', () => {
      const weakTopicSet = new Set(weakTopics.map((t) => t.toLowerCase()));
      const targeted = weakTopicSet.size > 0
        ? chQuestions.filter((q) => weakTopicSet.has(String(q.topic || '').trim().toLowerCase()))
        : [];
      const mistakeQs = chMistakes.map((m) => ({
        id: m.questionId || m.id,
        subject: m.subject || section.id,
        chapter: m.chapter || chapter.id,
        topic: m.topic || chapter.title,
        difficulty: m.difficulty || 'Moderate',
        question: m.question,
        options: m.options || [],
        correctIndex: Number(m.correctIndex || 0),
        explanation: m.explanation || '',
        concept: m.concept || ''
      })).filter((q) => q.question && q.options.length >= 2);
      const seen = new Set();
      const drillPool = [];
      for (const item of [...targeted, ...mistakeQs, ...chQuestions]) {
        if (!item || !item.id || seen.has(item.id)) continue;
        seen.add(item.id);
        drillPool.push(item);
        if (drillPool.length >= 15) break;
      }
      if (drillPool.length === 0) {
        global.ARApp.showToast('No saved questions in this chapter yet. Start a 25-Q Test first.', 'warning');
        return;
      }
      startChapterPractice(
        rootContainer,
        chapter.id,
        'Mixed',
        drillPool,
        `${chapter.title} — ${weakTopics.length > 0 ? 'Weak Topics Drill' : 'Quick Drill'}`
      );
    });

    bindChapterExamHistoryCardActions(panel, rootContainer, chapter, testHistory, 'test', chMistakes);

    panel.querySelectorAll('[data-ct-size]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        if (!hasNcertPdf) {
          global.ARApp.showNcertRequiredPopup([chapter], { chapterId: chapter.id });
          return;
        }
        const size = Number(btn.getAttribute('data-ct-size'));
        const useGemini = Boolean(panel.querySelector('#ct-use-gemini')?.checked) && navigator.onLine;
        btn.disabled = true;
        btn.textContent = `Generating 0/${size} Qs...`;
        try {
          await global.ARExamination.launchPreparedChapterExam(rootContainer, {
            examType: 'chapter_test',
            section,
            chapter,
            questionCount: size,
            durationMinutes: Math.round((size * 70) / 60),
            useGemini,
            fallbackPool: chQuestions,
            onProgress: (p) => {
              btn.textContent = `Generating ${p.generated}/${p.total} Qs...`;
            }
          });
        } catch (err) {
          if (err && err.code === 'NCERT_PDF_REQUIRED') {
            global.ARApp.showNcertRequiredPopup([chapter], { chapterId: chapter.id });
          } else {
            global.ARApp.showToast(err.message || 'Could not start chapter test.', 'danger');
          }
          btn.disabled = false;
          btn.textContent = sizeLabels[size] || `${size} Questions`;
        }
      });
    });
  }

  function renderRevisionTab(panel, rootContainer, chapter, chStat, chState, chMistakes, aiNotesDoc = null, glossaryWords = [], section = null) {
    const esc = global.ARAnalytics.escapeHtml;
    const isVocabMistake = (m) => m?.subject === 'vocab' || String(m?.sourceMode || '').startsWith('vocab_');
    const pendingMistakes = chMistakes.filter((m) => !m.revised);
    const conceptPending = pendingMistakes.filter((m) => !isVocabMistake(m));
    const vocabPending = pendingMistakes.filter((m) => isVocabMistake(m));
    const videoDoneNow = Boolean(
      chState?.videoDone ||
      chState?.videoDoneByParent ||
      (chState?.watchedVideos && Object.values(chState.watchedVideos).some(Boolean))
    );
    const ncertDoneNow = Boolean(chState?.ncertDone || chState?.ncertDoneByParent);
    const revCount = Number(chState?.revisionCount || (chStat.revisionDone ? 1 : 0));
    const lastRev = Number(chState?.lastRevisedAt || 0);
    const nextRev = Number(chState?.nextRevisionAt || 0);
    const isDueNow = nextRev > 0 && Date.now() >= nextRev;
    const revCycleLabel = revCount >= 3 ? 'Cycle 3+ (7-Day)' : revCount === 2 ? 'Cycle 2 (3-Day)' : revCount === 1 ? 'Cycle 1 (1-Day)' : 'Not Started (1-3-7d)';

    const renderMistakeCardHtml = (m) => {
      const mid = m.questionId || m.id || '';
      const speakPayload = [
        m.question || '',
        m.options?.[m.correctIndex] ? `Correct answer: ${m.options[m.correctIndex]}.` : '',
        m.explanation || ''
      ].filter(Boolean).join(' ');
      return `
        <div class="card card-compact" data-rev-card="${esc(mid)}">
          <div class="row-wrap" style="justify-content:space-between;align-items:flex-start;gap:8px;">
            <div style="flex:1;min-width:200px;">
              <div class="row-wrap" style="gap:6px;margin-bottom:4px;">
                ${isVocabMistake(m) ? '<span class="badge badge-sky">Vocab Test</span>' : ''}
                ${m.topic ? `<span class="badge badge-subtle">${esc(m.topic)}</span>` : ''}
              </div>
              <div style="font-weight:700;color:var(--navy-900);margin-bottom:6px;">${esc(m.question)}</div>
              <div class="small-note">Correct: <strong style="color:var(--success-text);">${LETTERS[m.correctIndex] || 'A'}. ${esc(m.options?.[m.correctIndex] || '')}</strong></div>
              ${m.explanation ? `<div class="small-note" style="margin-top:4px;">${esc(m.explanation)}</div>` : ''}
            </div>
            <div class="row-wrap" style="gap:6px;">
              <button type="button" class="btn btn-subtle btn-sm" data-rev-speak="${esc(speakPayload)}" title="Listen explanation">🔊 Listen</button>
              <button type="button" class="btn btn-success btn-sm" data-rev-mark="${esc(mid)}">Mark Revised ✓</button>
            </div>
          </div>
        </div>
      `;
    };

    panel.innerHTML = `
      <div class="stack">
        <div class="card card-sky">
          <div class="row-wrap" style="justify-content:space-between;margin-bottom:12px;">
            <div>
              <h2 class="section-heading" style="margin:0;">Full 7-Step Chapter Progress</h2>
              <div class="row-wrap" style="gap:6px;margin-top:6px;">
                <span class="badge ${isDueNow ? 'badge-warning' : 'badge-navy'}">Spaced Revision: ${esc(revCycleLabel)}</span>
                ${lastRev > 0 ? `<span class="small-note">Last: ${new Date(lastRev).toLocaleDateString()}</span>` : ''}
                ${nextRev > 0 ? `<span class="small-note" style="${isDueNow ? 'color:var(--warning-text);font-weight:700;' : ''}">${isDueNow ? 'Due Today!' : `Next: ${new Date(nextRev).toLocaleDateString()}`}</span>` : ''}
              </div>
            </div>
            <div class="row-wrap" style="gap:8px;">
              <button type="button" class="btn btn-sky btn-sm" id="cp-rev-flashcards">Voice Flashcards</button>
              <button type="button" class="btn btn-secondary btn-sm" id="cp-rev-doubt" ${!navigator.onLine ? 'disabled' : ''}>Ask Parent Doubt</button>
              <button type="button" class="btn ${chStat.revisionDone ? 'btn-success' : 'btn-primary'} btn-sm" id="cp-toggle-rev">
                ${chStat.revisionDone ? '✓ Revision Complete' : 'Mark Revision Complete'}
              </button>
            </div>
          </div>
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(125px,1fr));gap:10px;">
            <div class="stat-tile"><div class="stat-label">1. Video</div><div class="stat-val">${videoDoneNow ? '✓' : '—'}</div></div>
            <div class="stat-tile"><div class="stat-label">2. AI Notes</div><div class="stat-val">${chStat.aiNotesDone ? '✓' : '—'}</div></div>
            <div class="stat-tile"><div class="stat-label">3. Chapter Test</div><div class="stat-val">${chStat.chapterTestDone ? '✓' : '—'}</div></div>
            <div class="stat-tile"><div class="stat-label">4. Revision</div><div class="stat-val">${chStat.revisionDone ? '✓' : '—'}</div></div>
            <div class="stat-tile"><div class="stat-label">5. Vocabulary</div><div class="stat-val">${chStat.vocabDone ? '✓' : '—'}</div></div>
            <div class="stat-tile"><div class="stat-label">6. NCERT Book</div><div class="stat-val">${ncertDoneNow ? '✓' : '—'}</div></div>
            <div class="stat-tile"><div class="stat-label">7. Daily MCQ</div><div class="stat-val">${chStat.dailyMcqDone ? '✓' : '—'}</div></div>
            <div class="stat-tile"><div class="stat-label">Accuracy</div><div class="stat-val">${chStat.attemptsCount > 0 ? chStat.accuracy + '%' : '—'}</div></div>
          </div>
        </div>

        <div class="card">
          <div class="row-wrap" style="justify-content:space-between;margin-bottom:10px;">
            <h2 class="section-heading" style="margin:0;">Chapter Concept Mistakes (${conceptPending.length} Pending)</h2>
            <div class="row-wrap" style="gap:8px;">
              ${conceptPending.length > 0 ? `<button type="button" class="btn btn-primary btn-sm" id="cp-retry-ch-mistakes">Retry ${conceptPending.length} Wrong Qs</button>` : ''}
              <button type="button" class="btn btn-secondary btn-sm" id="cp-open-mistakes">Full Mistake Notebook</button>
            </div>
          </div>
          ${conceptPending.length > 0 ? `
            <div class="stack" style="gap:10px;">
              ${conceptPending.map(renderMistakeCardHtml).join('')}
            </div>
          ` : '<p class="small-note" style="margin:0;">No pending concept mistakes in this chapter!</p>'}
        </div>

        ${vocabPending.length > 0 ? `
          <div class="card card-sky">
            <div class="row-wrap" style="justify-content:space-between;margin-bottom:10px;">
              <h2 class="section-heading" style="margin:0;">Vocabulary Test Mistakes (${vocabPending.length} Pending)</h2>
              <button type="button" class="btn btn-secondary btn-sm" id="cp-open-vocab-tab">Practice Vocabulary &rarr;</button>
            </div>
            <div class="stack" style="gap:10px;">
              ${vocabPending.map(renderMistakeCardHtml).join('')}
            </div>
          </div>
        ` : ''}
      </div>
    `;

    panel.querySelectorAll('[data-rev-speak]').forEach((btn) => {
      btn.addEventListener('click', () => {
        global.ARSpeech?.speak(btn.getAttribute('data-rev-speak') || '', 'en-IN');
      });
    });

    panel.querySelectorAll('[data-rev-mark]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const mid = btn.getAttribute('data-rev-mark');
        if (!mid) return;
        btn.disabled = true;
        await global.ARStorage.updateMistake(mid, { revised: true });
        if (activeChapterCtx && Array.isArray(activeChapterCtx.chMistakes)) {
          activeChapterCtx.chMistakes = activeChapterCtx.chMistakes.map((m) => (
            (m.questionId === mid || m.id === mid) ? { ...m, revised: true } : m
          ));
          renderRevisionTab(panel, rootContainer, chapter, chStat, chState, activeChapterCtx.chMistakes, aiNotesDoc, glossaryWords, section);
        } else {
          btn.closest('[data-rev-card]')?.remove();
        }
        global.ARApp.showToast('Mistake marked revised ✓', 'success');
      });
    });

    panel.querySelector('#cp-open-vocab-tab')?.addEventListener('click', () => {
      global.ARApp.navigate('chapter', { chapterId: chapter.id, tab: 'vocab' });
    });

    panel.querySelector('#cp-toggle-rev').addEventListener('click', async () => {
      const next = !chStat.revisionDone;
      const now = Date.now();
      const nextCount = next ? (revCount + 1) : Math.max(0, revCount - 1);
      const intervalDays = nextCount <= 1 ? 1 : nextCount === 2 ? 3 : 7;
      await global.ARStorage.saveChapterState(chapter.id, {
        revisionDone: next,
        revisionMarked: next,
        revisionCount: nextCount,
        lastRevisedAt: next ? now : lastRev,
        nextRevisionAt: next ? (now + intervalDays * 86400000) : 0
      });
      global.ARApp.showToast(
        next ? `Revision complete! Next 1-3-7d review in ${intervalDays} day${intervalDays > 1 ? 's' : ''}.` : 'Unmarked.',
        'success'
      );
      renderChapterPage(rootContainer, chapter.id, 'revision', { skipRemoteSync: true, forceFullRender: true });
    });

    panel.querySelector('#cp-retry-ch-mistakes')?.addEventListener('click', () => {
      const retryQs = conceptPending.map((m) => ({
        id: m.questionId || m.id,
        subject: m.subject,
        chapter: m.chapter || chapter.id,
        topic: m.topic || chapter.title,
        difficulty: m.difficulty || 'Moderate',
        question: m.question,
        options: m.options || [],
        correctIndex: Number(m.correctIndex || 0),
        explanation: m.explanation || '',
        concept: m.concept || ''
      })).filter((q) => q.question && q.options.length >= 2);
      if (retryQs.length === 0) return;
      startChapterPractice(
        rootContainer,
        chapter.id,
        'Mixed',
        retryQs,
        `${chapter.title} — Wrong Qs Retry`,
        async (passed, info) => {
          const solvedIds = passed
            ? conceptPending.map((m) => m.questionId || m.id).filter(Boolean)
            : (Array.isArray(info?.correctQuestionIds) ? info.correctQuestionIds : []);
          if (solvedIds.length > 0) {
            for (const mid of solvedIds) {
              await global.ARStorage.updateMistake(mid, { revised: true });
            }
            global.ARApp.showToast(
              passed ? '70%+ scored! Concept mistakes marked revised.' : `${solvedIds.length} solved Q(s) marked revised.`,
              'success'
            );
          }
        }
      );
    });

    panel.querySelector('#cp-open-mistakes').addEventListener('click', () => global.ARApp.navigate('mistakes'));
    panel.querySelector('#cp-rev-flashcards')?.addEventListener('click', () => {
      openChapterFlashcardsModal(chapter, aiNotesDoc?.content || null, glossaryWords);
    });
    panel.querySelector('#cp-rev-doubt')?.addEventListener('click', () => {
      const dlg = global.ARApp.openCustomDialog(
        `Ask Parent Doubt — ${chapter.title}`,
        `
          <form id="cp-doubt-form" class="stack" style="gap:10px;">
            <label class="form-label" for="cp-doubt-note">Kaunse topic ya sawal me dikkat aa rahi hai?</label>
            <textarea id="cp-doubt-note" class="textarea" rows="3" maxlength="280" placeholder="e.g. Is chapter ke Exercise 2 aur Linear Equations wala step samajhna hai..." required></textarea>
            <button type="submit" class="btn btn-primary" id="cp-doubt-send-btn">Send Doubt to Parent</button>
          </form>
        `,
        [{ label: 'Cancel', className: 'btn btn-secondary', close: true }]
      );
      dlg.querySelector('#cp-doubt-form')?.addEventListener('submit', async (ev) => {
        ev.preventDefault();
        const note = dlg.querySelector('#cp-doubt-note')?.value.trim() || '';
        if (!note) return;
        const btn = dlg.querySelector('#cp-doubt-send-btn');
        if (btn) btn.disabled = true;
        try {
          await global.ARApi.sendStudentDoubt({
            chapterId: chapter.id,
            chapterTitle: chapter.title,
            subjectName: section?.shortName || section?.name || chapter.subjectId,
            note
          });
          global.ARApp.closeDialog();
          global.ARApp.showToast('Doubt Parent Dashboard par bhej diya gaya hai!', 'success');
        } catch (err) {
          if (btn) btn.disabled = false;
          global.ARApp.showToast(err.message || 'Could not send doubt.', 'warning');
        }
      });
    });
  }

  async function renderPracticeHub(container) {
    const today = global.ARStorage.todayKey();
    const [
      subjects,
      mistakes,
      vocab,
      bookmarkedIds,
      allQuestions,
      attempts,
      studyLogs,
      dailyToday,
      sprintScores
    ] = await Promise.all([
      global.ARStorage.getSubjects(),
      global.ARStorage.getAllMistakes(),
      global.ARStorage.getAllVocabulary(),
      global.ARStorage.getBookmarkedQuestionIds(),
      global.ARStorage.getQuestions(),
      global.ARStorage.getAllAttempts ? global.ARStorage.getAllAttempts() : [],
      global.ARStorage.getAllStudyLogs ? global.ARStorage.getAllStudyLogs() : [],
      global.ARStorage.getDailyChallengeState ? global.ARStorage.getDailyChallengeState(today) : null,
      global.ARStorage.getKV ? global.ARStorage.getKV('sprintHighScores', {}) : {}
    ]);

    const esc = global.ARAnalytics.escapeHtml;
    const pendingMistakesList = mistakes.filter((m) => !m.revised);
    const pendingMistakes = pendingMistakesList.length;
    const bookmarkedSet = new Set(bookmarkedIds);
    const cleanQuestions = allQuestions.filter((q) => q && !q.disabledByParent && !q.isPyq && !String(q.chapterId || '').startsWith('pyq-'));
    const starredQuestions = allQuestions.filter((q) => bookmarkedSet.has(q.id));

    const todayLog = (studyLogs || []).find((l) => l.dateKey === today);
    const todayPracticed = Number(todayLog?.questionsPracticed || 0);
    const dailyAnswered = dailyToday ? Object.keys(dailyToday.answers || {}).length : 0;
    const dailyBadgeText = dailyToday?.completed
      ? `Done (${dailyToday.accuracy}%) ✓`
      : (dailyAnswered > 0 ? `${dailyAnswered}/20 Left` : 'Ready');
    const sprintBestVals = Object.values(sprintScores || {}).map((v) => Number(v) || 0);
    const maxSprintBest = sprintBestVals.length > 0 ? Math.max(...sprintBestVals) : 0;

    // Build Weak Topics Auto-Drill pool (pending mistakes + lowest accuracy chapters)
    const chPerf = {};
    for (const a of (attempts || [])) {
      const cid = a.chapter || a.chapterId;
      if (!cid) continue;
      if (!chPerf[cid]) chPerf[cid] = { total: 0, ok: 0 };
      chPerf[cid].total += 1;
      if (a.isCorrect) chPerf[cid].ok += 1;
    }
    const weakChIds = Object.entries(chPerf)
      .filter(([, v]) => v.total >= 2 && (v.ok / v.total) < 0.75)
      .sort((a, b) => (a[1].ok / a[1].total) - (b[1].ok / b[1].total))
      .map(([cid]) => cid);
    const weakChSet = new Set(weakChIds);
    const weakTopicCount = new Set(pendingMistakesList.map((m) => m.topic || m.chapter).filter(Boolean)).size;

    const buildWeakDrillPool = () => {
      const seen = new Set();
      const out = [];
      const fromMistakes = pendingMistakesList
        .map((m) => ({
          id: m.questionId || m.id,
          subject: m.subject,
          chapter: m.chapter,
          topic: m.topic || 'Revision',
          difficulty: m.difficulty || 'Moderate',
          question: m.question,
          options: m.options || [],
          correctIndex: Number(m.correctIndex || 0),
          explanation: m.explanation || '',
          concept: m.concept || ''
        }))
        .filter((q) => q.question && q.options.length >= 2 && q.subject !== 'vocab');
      const fromWeakChapters = shuffleArray(cleanQuestions.filter((q) => weakChSet.has(q.chapter || q.chapterId)));
      const fallbackPool = shuffleArray(cleanQuestions);
      for (const q of [...shuffleArray(fromMistakes), ...fromWeakChapters, ...fallbackPool]) {
        if (!q || !q.id || seen.has(q.id)) continue;
        seen.add(q.id);
        out.push(q);
        if (out.length >= 15) break;
      }
      return out;
    };

    const subjectPools = new Map();
    for (const s of (subjects || [])) subjectPools.set(s.id, []);
    for (const q of cleanQuestions) {
      const sid = q.subject || q.subjectId;
      if (subjectPools.has(sid)) subjectPools.get(sid).push(q);
    }

    container.innerHTML = `
      <div class="page-header">
        <div>
          <h1 class="page-title">Practice Hub</h1>
          <p class="page-subtitle">Daily warmups, weak-spot drills, quick subject sprints, and offline study tools.</p>
        </div>
      </div>

      <div class="grid-4" style="margin-bottom:18px;">
        <div class="stat-tile">
          <div class="stat-label">Solved Today</div>
          <div class="stat-val" style="color:var(--sky-700);">${todayPracticed}</div>
          <div class="stat-hint">MCQs practiced</div>
        </div>
        <div class="stat-tile">
          <div class="stat-label">Daily 20</div>
          <div class="stat-val" style="color:${dailyToday?.completed ? 'var(--success-text)' : 'var(--navy-900)'};">${dailyToday?.completed ? `${dailyToday.accuracy}%` : `${dailyAnswered}/20`}</div>
          <div class="stat-hint">${dailyToday?.completed ? 'Completed today ✓' : 'Mixed warmup'}</div>
        </div>
        <div class="stat-tile">
          <div class="stat-label">Pending Mistakes</div>
          <div class="stat-val" style="color:${pendingMistakes > 0 ? 'var(--warning-text)' : 'var(--success-text)'};">${pendingMistakes}</div>
          <div class="stat-hint">★ ${starredQuestions.length} Starred Qs</div>
        </div>
        <div class="stat-tile">
          <div class="stat-label">Sprint Best</div>
          <div class="stat-val" style="color:var(--navy-900);">${maxSprintBest}/10</div>
          <div class="stat-hint">30s Speed Maths</div>
        </div>
      </div>

      <h2 class="section-heading" style="margin-bottom:10px;">Core Practice Modes</h2>
      <div class="grid-2" style="margin-bottom:22px;">
        <button type="button" class="action-card" id="ph-daily20">
          <div>
            <span class="badge ${dailyToday?.completed ? 'badge-success' : 'badge-sky'}">${esc(dailyBadgeText)}</span>
            <h3 class="action-card-title" style="margin-top:10px;">Daily 20 Mixed Challenge</h3>
            <p class="action-card-desc">Rozana 20 mixed MCQs across syllabus with Hint, Rough Pad &amp; Star.</p>
          </div>
          <div class="action-card-meta"><span>Keep streak alive</span><span>Play &rarr;</span></div>
        </button>

        <button type="button" class="action-card" id="ph-weak-drill">
          <div>
            <span class="badge ${pendingMistakes > 0 || weakChIds.length > 0 ? 'badge-warning' : 'badge-success'}">
              ${pendingMistakes > 0 ? `${pendingMistakes} Mistakes + ${weakChIds.length} Weak Ch` : 'Targeted Drill'}
            </span>
            <h3 class="action-card-title" style="margin-top:10px;">🎯 Weak Topics Auto-Drill (15 Qs)</h3>
            <p class="action-card-desc">Aapke weak topics &amp; pending mistakes se automatic 15-MCQ focus drill.</p>
          </div>
          <div class="action-card-meta"><span>${weakTopicCount > 0 ? `${weakTopicCount} weak topic(s)` : 'Boost accuracy'}</span><span>Start Drill &rarr;</span></div>
        </button>

        <button type="button" class="action-card" id="ph-subject-drill">
          <div>
            <span class="badge badge-navy">${cleanQuestions.length} Syllabus Qs</span>
            <h3 class="action-card-title" style="margin-top:10px;">📚 Subject Quick 15Q Practice</h3>
            <p class="action-card-desc">Maths, Science, English, History ya Civics chunein aur 15 MCQs turant solve karein.</p>
          </div>
          <div class="action-card-meta"><span>Any subject</span><span>Choose Subject &rarr;</span></div>
        </button>

        <button type="button" class="action-card" id="ph-mistakes">
          <div>
            <span class="badge badge-warning">${pendingMistakes} Pending</span>
            <h3 class="action-card-title" style="margin-top:10px;">AI Mistake Notebook</h3>
            <p class="action-card-desc">Galat MCQs &amp; Vocab tests ka category-wise revision aur 10-Q reassessment.</p>
          </div>
          <div class="action-card-meta"><span>Master weak spots</span><span>Review &rarr;</span></div>
        </button>

        <button type="button" class="action-card" id="ph-sprint">
          <div>
            <span class="badge badge-success">5 Modes • 30s/Q</span>
            <h3 class="action-card-title" style="margin-top:10px;">⚡ Speed Maths &amp; IQ Sprint</h3>
            <p class="action-card-desc">Mixed Mental Maths, Squares, Percent, Linear Equations &amp; Series with review.</p>
          </div>
          <div class="action-card-meta"><span>Best: ${maxSprintBest}/10</span><span>Play &rarr;</span></div>
        </button>

        <button type="button" class="action-card" id="ph-starred">
          <div>
            <span class="badge badge-warning">★ ${starredQuestions.length} Starred</span>
            <h3 class="action-card-title" style="margin-top:10px;">Starred / Important Questions</h3>
            <p class="action-card-desc">Practice ke dauran ★ kiye hue tricky MCQs ek jagah revise karein.</p>
          </div>
          <div class="action-card-meta"><span>Focused revision</span><span>${starredQuestions.length > 0 ? 'Practice →' : 'None yet'}</span></div>
        </button>
      </div>

      <h2 class="section-heading" style="margin-bottom:10px;">Chapter Drills &amp; Quick Study Tools</h2>
      <div class="grid-2">
        <button type="button" class="action-card" id="ph-browse-chapters">
          <div>
            <span class="badge badge-navy">110 Chapters</span>
            <h3 class="action-card-title" style="margin-top:10px;">Chapter-by-Chapter MCQ Practice</h3>
            <p class="action-card-desc">Kisi bhi chapter par Easy, Moderate, Hard ya Mixed 20-Q drill start karein.</p>
          </div>
          <div class="action-card-meta"><span>Untimed &amp; timed</span><span>Browse &rarr;</span></div>
        </button>

        <button type="button" class="action-card" id="ph-vocab">
          <div>
            <span class="badge badge-navy">${vocab.length} Words</span>
            <h3 class="action-card-title" style="margin-top:10px;">Vocabulary Builder</h3>
            <p class="action-card-desc">English &amp; Easy Hindi meanings, 3 synonyms, 3 antonyms &amp; vocab quizzes.</p>
          </div>
          <div class="action-card-meta"><span>Offline glossary</span><span>Open &rarr;</span></div>
        </button>

        <button type="button" class="action-card" id="ph-flashcards">
          <div>
            <span class="badge badge-success">5-Min Voice Revision</span>
            <h3 class="action-card-title" style="margin-top:10px;">Quick Flashcards Deck</h3>
            <p class="action-card-desc">Shuffled voice cards: pending mistakes, unmastered vocab &amp; starred Qs.</p>
          </div>
          <div class="action-card-meta"><span>Hindi + English Voice</span><span>Flip &rarr;</span></div>
        </button>

        <button type="button" class="action-card" id="ph-vault">
          <div>
            <span class="badge badge-navy">Offline Sheet</span>
            <h3 class="action-card-title" style="margin-top:10px;">Formulas &amp; Dates Vault</h3>
            <p class="action-card-desc">Maths identities, Science laws, 1600–1947 History dates &amp; Grammar rules.</p>
          </div>
          <div class="action-card-meta"><span>Pin favorites</span><span>Open &rarr;</span></div>
        </button>

        <button type="button" class="action-card" id="ph-dict">
          <div>
            <span class="badge badge-sky">English &harr; Hindi</span>
            <h3 class="action-card-title" style="margin-top:10px;">Smart Dictionary</h3>
            <p class="action-card-desc">Instant English–Hindi meanings, 4 definitions, examples &amp; pronunciation.</p>
          </div>
          <div class="action-card-meta"><span>Instant lookup</span><span>Search &rarr;</span></div>
        </button>

        <button type="button" class="action-card" id="ph-buddy">
          <div>
            <span class="badge badge-sky">Gemini AI</span>
            <h3 class="action-card-title" style="margin-top:10px;">AI Study Buddy</h3>
            <p class="action-card-desc">Doubts poochhein, easy Hindi explanation ya quick custom quiz lein.</p>
          </div>
          <div class="action-card-meta"><span>${navigator.onLine ? 'Online Ready' : 'Requires Internet'}</span><span>Ask &rarr;</span></div>
        </button>
      </div>
    `;

    container.querySelector('#ph-daily20').addEventListener('click', () => global.ARApp.navigate('daily'));
    container.querySelector('#ph-mistakes').addEventListener('click', () => global.ARApp.navigate('mistakes'));
    container.querySelector('#ph-vocab').addEventListener('click', () => global.ARApp.navigate('vocab'));
    container.querySelector('#ph-dict')?.addEventListener('click', () => global.ARApp.navigate('dictionary'));
    container.querySelector('#ph-vault')?.addEventListener('click', () => global.ARApp.navigate('vault'));
    container.querySelector('#ph-sprint')?.addEventListener('click', () => global.ARApp.navigate('sprint'));
    container.querySelector('#ph-buddy').addEventListener('click', () => global.ARStudyBuddy.openStudyBuddy({}));
    container.querySelector('#ph-browse-chapters').addEventListener('click', () => renderSubjectsAndChapters(container, { mode: 'practice' }));

    container.querySelector('#ph-weak-drill')?.addEventListener('click', () => {
      const drillPool = buildWeakDrillPool();
      if (drillPool.length === 0) {
        global.ARApp.showToast('Practice questions abhi load nahi hue hain.', 'warning');
        return;
      }
      startChapterPractice(
        container,
        'custom',
        'Mixed',
        drillPool,
        `Weak Topics Auto-Drill (${drillPool.length} Qs)`,
        async (_passed, info) => {
          const solvedIds = Array.isArray(info?.correctQuestionIds) ? info.correctQuestionIds : [];
          if (solvedIds.length > 0 && global.ARStorage?.updateMistake) {
            const pendingIdSet = new Set(pendingMistakesList.map((m) => m.questionId || m.id).filter(Boolean));
            let resolved = 0;
            for (const qid of solvedIds) {
              if (pendingIdSet.has(qid)) {
                await global.ARStorage.updateMistake(qid, { revised: true }).catch(() => {});
                resolved++;
              }
            }
            if (resolved > 0) global.ARApp.showToast(`${resolved} weak mistake(s) marked revised ✓`, 'success');
          }
        },
        { returnRoute: 'practice' }
      );
    });

    container.querySelector('#ph-subject-drill')?.addEventListener('click', () => {
      const dlg = global.ARApp.openCustomDialog(
        'Subject Quick 15Q Practice',
        `
          <p class="small-note" style="margin:0 0 10px;">Kisi ek subject par tap karein — 15 fresh mixed questions start honge:</p>
          <div class="stack" style="gap:8px;">
            ${(subjects || []).map((s) => {
              const pool = subjectPools.get(s.id) || [];
              return `
                <button type="button" class="btn btn-secondary" style="justify-content:space-between;" data-pick-sub-prac="${esc(s.id)}" ${pool.length === 0 ? 'disabled' : ''}>
                  <span>${esc(s.name)}</span>
                  <span class="badge badge-sky">${pool.length} Qs</span>
                </button>
              `;
            }).join('')}
          </div>
        `,
        [{ label: 'Cancel', className: 'btn btn-subtle', close: true }]
      );
      dlg.querySelectorAll('[data-pick-sub-prac]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const sid = btn.getAttribute('data-pick-sub-prac');
          const sObj = (subjects || []).find((x) => x.id === sid);
          const pool = shuffleArray(subjectPools.get(sid) || []).slice(0, 15);
          global.ARApp.closeDialog();
          if (pool.length > 0) {
            startChapterPractice(container, 'custom', 'Mixed', pool, `${sObj?.shortName || sObj?.name || 'Subject'} — Quick ${pool.length}Q Practice`, null, { returnRoute: 'practice' });
          }
        });
      });
    });

    container.querySelector('#ph-starred').addEventListener('click', () => {
      if (starredQuestions.length === 0) {
        global.ARApp.showToast('Practice ya Daily 20 ke dauran ☆ Star dabakar tricky questions yahan save karein!', 'info');
        return;
      }
      if (starredQuestions.length <= 15) {
        startChapterPractice(container, 'custom', 'All', starredQuestions, 'Starred Important Questions', null, { returnRoute: 'practice' });
        return;
      }
      const dlg = global.ARApp.openCustomDialog(
        `Starred Important Questions (${starredQuestions.length})`,
        `
          <div class="stack" style="gap:8px;">
            <button type="button" class="btn btn-primary" data-star-filter="all">Practice All ${starredQuestions.length} Starred Qs</button>
            <button type="button" class="btn btn-secondary" data-star-filter="latest20">Practice Latest 20 Starred Qs</button>
            ${(subjects || []).map((s) => {
              const subStarred = starredQuestions.filter((q) => (q.subject || q.subjectId) === s.id);
              if (subStarred.length === 0) return '';
              return `<button type="button" class="btn btn-subtle" data-star-filter="${esc(s.id)}">${esc(s.shortName || s.name)} (${subStarred.length} Qs)</button>`;
            }).join('')}
          </div>
        `,
        [{ label: 'Cancel', className: 'btn btn-subtle', close: true }]
      );
      dlg.querySelectorAll('[data-star-filter]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const flt = btn.getAttribute('data-star-filter');
          global.ARApp.closeDialog();
          let chosen = starredQuestions;
          let title = 'Starred Important Questions';
          if (flt === 'latest20') {
            chosen = starredQuestions.slice(-20).reverse();
            title = 'Latest 20 Starred Questions';
          } else if (flt !== 'all') {
            const sObj = (subjects || []).find((x) => x.id === flt);
            chosen = starredQuestions.filter((q) => (q.subject || q.subjectId) === flt);
            title = `Starred — ${sObj?.shortName || sObj?.name || flt}`;
          }
          startChapterPractice(container, 'custom', 'All', chosen, title, null, { returnRoute: 'practice' });
        });
      });
    });

    container.querySelector('#ph-flashcards')?.addEventListener('click', () => {
      const cards = [];
      shuffleArray(pendingMistakesList).slice(0, 8).forEach((m) => {
        const ans = m.options?.[m.correctIndex] || '';
        cards.push({
          tag: 'Mistake Recall',
          front: m.question,
          back: `${ans}${m.explanation ? `\n${m.explanation}` : ''}`
        });
      });
      const unmasteredVocab = vocab.filter((w) => !(Array.isArray(w.masteredByUsers) && w.masteredByUsers.length > 0));
      const vocabSource = unmasteredVocab.length >= 6 ? unmasteredVocab : vocab;
      shuffleArray(vocabSource).slice(0, 10).forEach((w) => {
        cards.push({
          tag: 'Vocab Recall',
          front: w.word,
          back: `${w.hindiMeaning || ''}${w.englishMeaning ? ` — ${w.englishMeaning}` : ''}${w.hindiExample ? `\n${w.hindiExample}` : ''}`
        });
      });
      shuffleArray(starredQuestions).slice(0, 6).forEach((q) => {
        const ans = q.options?.[q.correctIndex] || '';
        cards.push({
          tag: 'Starred Q',
          front: q.question,
          back: `${ans}${q.explanation ? `\n${q.explanation}` : ''}`
        });
      });
      openFlashcardsDeck('5-Min Rapid Revision Flashcards', cards);
    });
  }

  async function renderTestsHub(container) {
    const [mockExams, chapterTests, dailyChapterExams, activeExam, pyqPapersList, allQuestions, subjects, attempts, mistakes, chapterStates] = await Promise.all([
      global.ARStorage.getAllMockResults(),
      global.ARStorage.getChapterTestResults(),
      global.ARStorage.getDailyChapterExamResults(),
      global.ARStorage.getActiveExam(),
      global.ARStorage.getPyqPapers ? global.ARStorage.getPyqPapers() : [],
      global.ARStorage.getQuestions(),
      global.ARStorage.getSubjects(),
      global.ARStorage.getAllAttempts(),
      global.ARStorage.getAllMistakes(),
      global.ARStorage.getAllChapterStates()
    ]);
    const esc = global.ARAnalytics.escapeHtml;
    const chSummary = global.ARAnalytics.buildChapterAndSubjectStats({
      subjects,
      questions: allQuestions,
      attempts,
      mockExams,
      mistakes,
      chapterStates,
      chapterTests,
      dailyChapterExams
    });
    const mockLock = global.ARAnalytics.getFullMockUnlockStatus(chSummary);
    const showActiveResume = Boolean(activeExam && !(mockLock.locked && activeExam.examType === 'mock_exam'));
    const pyqYears = global.ARApp?.PYQ_YEARS || [2016, 2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026];
    const pyqByYear = new Map((pyqPapersList || []).map((p) => [Number(p.year), p]));
    const allPyqQuestions = (allQuestions || []).filter((q) => q && !q.disabledByParent && (q.isPyq || String(q.chapterId || '').startsWith('pyq-')));
    const pyqQsByYear = new Map();
    const subjectWeightMap = new Map();
    const chapterWeightMap = new Map();
    for (const q of allPyqQuestions) {
      const yr = Number(q.pyqYear || String(q.chapterId || '').replace('pyq-', '')) || 0;
      if (yr >= 2016 && yr <= 2026) {
        if (!pyqQsByYear.has(yr)) pyqQsByYear.set(yr, []);
        pyqQsByYear.get(yr).push(q);
      }
      const sId = q.syllabusSubjectId || 'general';
      const sName = q.syllabusSubjectName || sId;
      if (!subjectWeightMap.has(sId)) subjectWeightMap.set(sId, { subjectId: sId, subjectName: sName, track: q.syllabusTrack || 'general', count: 0 });
      subjectWeightMap.get(sId).count += 1;

      const chKey = q.syllabusChapterId || `${sId}::${q.syllabusChapterTitle || q.topic || 'General'}`;
      if (!chapterWeightMap.has(chKey)) {
        chapterWeightMap.set(chKey, {
          chapterId: q.syllabusChapterId || '',
          chapterTitle: q.syllabusChapterTitle || q.topic || 'General',
          subjectId: sId,
          subjectName: sName,
          count: 0,
          years: {}
        });
      }
      const cw = chapterWeightMap.get(chKey);
      cw.count += 1;
      if (yr) cw.years[yr] = (cw.years[yr] || 0) + 1;
    }
    const subjectWeightList = [...subjectWeightMap.values()].sort((a, b) => b.count - a.count);
    const chapterWeightList = [...chapterWeightMap.values()].sort((a, b) => b.count - a.count);
    const readyYearsCount = pyqYears.filter((yr) => (pyqQsByYear.get(yr)?.length || 0) > 0 || Boolean(pyqByYear.get(yr)?.uploadId)).length;

    container.innerHTML = `
      <div class="page-header">
        <div>
          <h1 class="page-title">Tests &amp; Examinations</h1>
          <p class="page-subtitle">Pre-frozen, offline-resilient examinations + 2016–2026 JMI Previous Year Papers.</p>
        </div>
      </div>

      ${showActiveResume ? `
        <div class="notice-banner is-warning" style="margin-bottom:16px;justify-content:space-between;">
          <div><strong>Active Exam Saved:</strong> ${esc(activeExam.title)}</div>
          <button type="button" class="btn btn-primary btn-sm" id="th-resume">Resume Now</button>
        </div>
      ` : ''}

      <div class="grid-3" style="margin-bottom:24px;">
        <button type="button" class="action-card ${mockLock.locked ? 'action-card-locked' : 'action-card-featured'}" id="th-mock" ${mockLock.locked ? 'disabled aria-disabled="true"' : ''}>
          <div>
            <span class="badge ${mockLock.locked ? 'badge-warning' : 'badge-sky'}">
              ${mockLock.locked
                ? `🔒 Locked • ${mockLock.chaptersCompleted}/${mockLock.totalChapters} Chapters`
                : '100 Qs • 70s/Q • Locked Option'}
            </span>
            <h2 class="action-card-title" style="margin-top:10px;">Full JMI Mock Exam</h2>
            <p class="action-card-desc">
              ${mockLock.locked
                ? `Har chapter (5/5 sections) complete hone ke baad hi khulega. Abhi ${mockLock.remainingChapters} chapters baaki hain.`
                : 'Mixed subjects &amp; difficulty, validated before start, works offline.'}
            </p>
            ${mockLock.locked ? `
              <div class="progress-track" style="height:6px;margin-top:10px;">
                <div class="progress-fill" style="width:${mockLock.progressPct}%;"></div>
              </div>
            ` : ''}
          </div>
          <div class="action-card-meta">
            <span>${mockLock.locked ? `${mockLock.progressPct}% complete` : `${mockExams.length} completed`}</span>
            <span>${mockLock.locked ? 'Locked 🔒' : 'Launch &rarr;'}</span>
          </div>
        </button>

        <button type="button" class="action-card" id="th-chapter-test">
          <div>
            <span class="badge badge-navy">25 / 50 / 100 Qs</span>
            <h2 class="action-card-title" style="margin-top:10px;">Adaptive Chapter Test</h2>
            <p class="action-card-desc">Pick any chapter for a fresh adaptive assessment.</p>
          </div>
          <div class="action-card-meta"><span>${chapterTests.length} completed</span><span>Choose &rarr;</span></div>
        </button>

        <button type="button" class="action-card" id="th-results">
          <div>
            <span class="badge badge-success">Analytics</span>
            <h2 class="action-card-title" style="margin-top:10px;">Results &amp; Progress</h2>
            <p class="action-card-desc">Subject, chapter, and time breakdown across all tests.</p>
          </div>
          <div class="action-card-meta"><span>${dailyChapterExams.length} daily exams</span><span>View &rarr;</span></div>
        </button>
      </div>

      <section class="card" aria-label="Previous 10 Years Question Papers 2016 to 2026">
        <div class="row-wrap" style="justify-content:space-between;margin-bottom:12px;gap:8px;">
          <div>
            <span class="badge badge-navy">JMI Class 9 Entrance • Official Booklet Mode</span>
            <h2 class="section-heading" style="margin:6px 0 0;">Previous Years Papers &amp; Chapter Weightage (2016 – 2026)</h2>
            <p class="small-note" style="margin:4px 0 0;">Real JMI Question Booklet header &amp; instructions, Syllabus-wise Practice (e.g. History only), aur Chapter Weightage — exact Daily MCQ timing (70s/Q).</p>
          </div>
          <div class="row-wrap" style="gap:6px;align-items:center;">
            <span class="badge badge-sky">${readyYearsCount} / ${pyqYears.length} Papers • ${allPyqQuestions.length} Qs</span>
            <button type="button" class="btn btn-primary btn-sm" id="pyq-open-weightage" ${allPyqQuestions.length === 0 ? 'disabled' : ''}>&#128202; Chapter Weightage</button>
          </div>
        </div>

        ${subjectWeightList.length > 0 ? `
          <div class="card card-compact card-sky" style="margin-bottom:14px;">
            <div class="small-note" style="font-weight:700;color:var(--navy-900);margin-bottom:6px;">
              Subject-Wise PYQ Practice (Jo subject complete ho gaya uska PYQ test dein):
            </div>
            <div class="row-wrap" style="gap:6px;">
              ${subjectWeightList.map((sw) => `
                <button type="button" class="btn btn-secondary btn-sm" data-pyq-sub-test="${esc(sw.subjectId)}" data-pyq-sub-name="${esc(sw.subjectName)}">
                  ${esc(sw.subjectName)} (${sw.count} Qs)
                </button>
              `).join('')}
            </div>
          </div>
        ` : ''}

        ${chapterWeightList.length > 0 ? `
          <div class="card card-compact" style="margin-bottom:14px;border:1px solid var(--border-sky);background:var(--white);">
            <div class="row-wrap" style="justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px;">
              <div>
                <strong style="color:var(--navy-900);font-size:0.94rem;">Chapter-Wise PYQ Practice (${allPyqQuestions.length} Qs Across ${readyYearsCount} Papers)</strong>
                <div class="small-note">Jo chapter aaj padh liya (e.g. Rational Numbers), uske saare saalon ke JMI PYQs yahin se test dein:</div>
              </div>
              <input id="pyq-ch-search" type="search" class="input" style="max-width:220px;padding:6px 10px;" placeholder="Search chapter...">
            </div>
            <div class="row-wrap" style="gap:5px;margin-bottom:10px;" id="pyq-ch-sub-pills">
              <button type="button" class="filter-chip active" data-pyq-ch-sub="all">All (${chapterWeightList.length})</button>
              ${subjectWeightList.map((sw) => `
                <button type="button" class="filter-chip" data-pyq-ch-sub="${esc(sw.subjectId)}">${esc(sw.subjectName)}</button>
              `).join('')}
            </div>
            <div class="grid-2" id="pyq-ch-grid" style="gap:8px;max-height:310px;overflow-y:auto;">
              ${chapterWeightList.filter((cw) => cw.chapterId).map((cw) => {
                const yrList = Object.entries(cw.years).sort((a, b) => Number(b[0]) - Number(a[0])).map(([y, c]) => `${y}: ${c}Q`).join(' • ');
                return `
                  <div class="card card-compact" data-pyq-ch-row data-sub="${esc(cw.subjectId)}" data-search="${esc(`${cw.subjectName} ${cw.chapterTitle}`.toLowerCase())}" style="display:flex;justify-content:space-between;align-items:center;gap:8px;background:var(--bg-subtle);border:1px solid var(--border-light);">
                    <div style="min-width:0;flex:1;">
                      <div class="small-note" style="font-weight:700;color:var(--sky-700);">${esc(cw.subjectName)}</div>
                      <strong style="font-size:0.86rem;color:var(--navy-900);display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(cw.chapterTitle)}</strong>
                      <div class="small-note" style="font-size:0.72rem;">${esc(yrList)}</div>
                    </div>
                    <button type="button" class="btn btn-primary btn-sm" data-pyq-ch-test="${esc(cw.chapterId)}" data-pyq-ch-name="${esc(cw.chapterTitle)}">
                      ${cw.count} Qs &rarr;
                    </button>
                  </div>
                `;
              }).join('')}
            </div>
          </div>
        ` : ''}

        <div class="pyq-square-grid">
          ${pyqYears.map((yr) => {
            const pMeta = pyqByYear.get(yr);
            const yrQs = (pyqQsByYear.get(yr) || []).sort((a, b) => (Number(a.questionNumber) || 999) - (Number(b.questionNumber) || 999));
            const hasPdf = Boolean(pMeta && pMeta.uploadId);
            const hasJson = yrQs.length > 0;
            const subSummary = (pMeta?.subjectCounts || []).slice(0, 3).map((s) => `${esc(s.subjectName)}: ${s.count}`).join(' • ');
            return `
              <article class="pyq-square-card ${(hasPdf || hasJson) ? 'is-uploaded' : 'is-empty'}">
                <div class="pyq-sq-head">
                  <strong class="pyq-sq-year">${yr}</strong>
                  <div class="row-wrap" style="gap:3px;">
                    ${hasPdf ? '<span class="badge badge-success" style="font-size:0.65rem;">PDF ✓</span>' : ''}
                    ${hasJson ? `<span class="badge badge-sky" style="font-size:0.65rem;">${yrQs.length}Q ✓</span>` : (!hasPdf ? '<span class="badge badge-neutral" style="font-size:0.65rem;">Waiting</span>' : '')}
                  </div>
                </div>
                <div class="pyq-sq-book-tap" ${hasJson ? `data-pyq-booklet="${yr}"` : (hasPdf ? `data-pyq-read="${yr}"` : '')} title="${hasJson ? `Open JMI ${yr} Booklet` : (hasPdf ? `Read ${yr} PDF` : `Ask Parent to upload ${yr}`)}">
                  ${global.ARApp.buildPyq3dBookHtml(yr, pMeta, esc)}
                </div>
                ${subSummary ? `<div class="small-note" style="font-size:0.68rem;text-align:center;line-height:1.25;">${subSummary}</div>` : ''}
                <div class="pyq-sq-actions" style="flex-wrap:wrap;">
                  ${hasPdf ? `<button type="button" class="btn btn-secondary btn-sm" data-pyq-read="${yr}">Read PDF</button>` : ''}
                  ${hasJson ? `
                    <button type="button" class="btn btn-secondary btn-sm" data-pyq-booklet="${yr}">Booklet</button>
                    <button type="button" class="btn btn-primary btn-sm" data-pyq-test="${yr}">JSON Test</button>
                  ` : (!hasPdf ? `<span class="small-note">Parent upload needed</span>` : `<span class="small-note" style="font-size:0.68rem;">JSON not uploaded</span>`)}
                </div>
              </article>
            `;
          }).join('')}
        </div>
      </section>
    `;

    container.querySelector('#th-resume')?.addEventListener('click', () => global.ARApp.navigate('exam', { autoResume: true }));
    container.querySelector('#th-mock')?.addEventListener('click', () => {
      if (mockLock.locked) {
        global.ARApp.showToast(`Full JMI Mock Test locked! Complete all ${mockLock.totalChapters} chapters (${mockLock.chaptersCompleted}/${mockLock.totalChapters} done).`, 'warning');
        return;
      }
      global.ARApp.navigate('exam');
    });
    container.querySelector('#th-chapter-test').addEventListener('click', () => global.ARApp.navigate('learn'));
    container.querySelector('#th-results').addEventListener('click', () => global.ARApp.navigate('performance'));

    async function startPyqExam(yearOrAll, opts = {}) {
      const yrNum = Number(yearOrAll);
      if (String(yearOrAll) !== 'all' && (pyqQsByYear.get(yrNum)?.length || 0) === 0) {
        global.ARApp.showToast(`JMI ${yearOrAll} PYQ JSON abhi upload nahi hua hai.`, 'warning');
        return;
      }
      try {
        await global.ARExamination.launchPyqPaperExam(container, yearOrAll, opts);
      } catch (err) {
        global.ARApp.showToast(err.message || 'Could not start PYQ Test.', 'danger');
      }
    }

    container.querySelectorAll('[data-pyq-read]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const yr = Number(btn.getAttribute('data-pyq-read'));
        const meta = pyqByYear.get(yr);
        if (meta && meta.uploadId) global.ARApp.openPyqPdfReaderDialog(yr, meta);
      });
    });

    container.querySelectorAll('[data-pyq-test]').forEach((btn) => {
      btn.addEventListener('click', () => startPyqExam(Number(btn.getAttribute('data-pyq-test')), { questionCount: 'all', preserveOrder: true }));
    });

    container.querySelectorAll('[data-pyq-sub-test]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const sId = btn.getAttribute('data-pyq-sub-test');
        const sName = btn.getAttribute('data-pyq-sub-name');
        startPyqExam('all', { syllabusSubjectId: sId, filterLabel: sName, questionCount: 'all', preserveOrder: true });
      });
    });

    let pyqChSubFilter = 'all';
    const applyPyqChapterGridFilter = () => {
      const q = (container.querySelector('#pyq-ch-search')?.value || '').trim().toLowerCase();
      container.querySelectorAll('[data-pyq-ch-row]').forEach((row) => {
        const matchSub = pyqChSubFilter === 'all' || row.getAttribute('data-sub') === pyqChSubFilter;
        const matchSearch = !q || (row.getAttribute('data-search') || '').includes(q);
        row.hidden = !(matchSub && matchSearch);
      });
    };
    container.querySelectorAll('[data-pyq-ch-sub]').forEach((btn) => {
      btn.addEventListener('click', () => {
        pyqChSubFilter = btn.getAttribute('data-pyq-ch-sub') || 'all';
        container.querySelectorAll('[data-pyq-ch-sub]').forEach((b) => b.classList.toggle('active', b === btn));
        applyPyqChapterGridFilter();
      });
    });
    container.querySelector('#pyq-ch-search')?.addEventListener('input', applyPyqChapterGridFilter);
    container.querySelectorAll('[data-pyq-ch-test]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const chId = btn.getAttribute('data-pyq-ch-test');
        const chName = btn.getAttribute('data-pyq-ch-name');
        startPyqExam('all', { syllabusChapterId: chId, filterLabel: chName, questionCount: 'all', preserveOrder: true });
      });
    });

    container.querySelector('#pyq-open-weightage')?.addEventListener('click', () => {
      const bySub = new Map();
      for (const cw of chapterWeightList) {
        if (!bySub.has(cw.subjectName)) bySub.set(cw.subjectName, []);
        bySub.get(cw.subjectName).push(cw);
      }
      const bodyEl = global.ARApp.openCustomDialog(
        `📊 JMI PYQ Chapter Weightage (${allPyqQuestions.length} Qs Across ${readyYearsCount} Papers)`,
        `
          <div class="stack" style="gap:12px;">
            <p class="small-note" style="margin:0;">Dekhein kis NCERT chapter se pichhle saalon me kitne sawaal aaye hain, aur kisi bhi chapter ke saare PYQ 1-tap me practice karein:</p>
            ${[...bySub.entries()].map(([sName, rows]) => {
              const subTotal = rows.reduce((acc, r) => acc + r.count, 0);
              return `
                <div class="card card-compact" style="border:1px solid var(--border-light);">
                  <div class="row-wrap" style="justify-content:space-between;margin-bottom:8px;">
                    <strong style="color:var(--navy-900);">${esc(sName)}</strong>
                    <span class="badge badge-navy">${subTotal} Qs Total</span>
                  </div>
                  <div class="stack" style="gap:6px;">
                    ${rows.map((r) => {
                      const yrBadges = Object.entries(r.years).sort((a, b) => Number(b[0]) - Number(a[0])).map(([y, c]) => `${y}: ${c}Q`).join(' • ');
                      return `
                        <div class="row-wrap" style="justify-content:space-between;align-items:center;gap:8px;padding:6px 8px;border-radius:10px;background:var(--bg-subtle);">
                          <div style="min-width:0;flex:1;">
                            <strong style="font-size:0.86rem;">${esc(r.chapterTitle)}</strong>
                            <div class="small-note">${esc(yrBadges)}</div>
                          </div>
                          <div class="row-wrap" style="gap:6px;align-items:center;">
                            <span class="badge ${r.count >= 5 ? 'badge-danger' : (r.count >= 3 ? 'badge-warning' : 'badge-sky')}">${r.count} Qs</span>
                            ${r.chapterId ? `<button type="button" class="btn btn-primary btn-sm" data-w-ch="${esc(r.chapterId)}" data-w-lbl="${esc(r.chapterTitle)}">Practice</button>` : ''}
                          </div>
                        </div>
                      `;
                    }).join('')}
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        `,
        [{ label: 'Close', className: 'btn btn-secondary', close: true }],
        { wide: true }
      );
      bodyEl?.querySelectorAll('[data-w-ch]').forEach((b) => {
        b.addEventListener('click', () => {
          const chId = b.getAttribute('data-w-ch');
          const lbl = b.getAttribute('data-w-lbl');
          global.ARApp.closeDialog();
          startPyqExam('all', { syllabusChapterId: chId, filterLabel: lbl, questionCount: 'all' });
        });
      });
    });

    container.querySelectorAll('[data-pyq-booklet]').forEach((el) => {
      el.addEventListener('click', () => {
        const yr = Number(el.getAttribute('data-pyq-booklet'));
        const yrQs = (pyqQsByYear.get(yr) || []).sort((a, b) => (Number(a.questionNumber) || 999) - (Number(b.questionNumber) || 999));
        if (yrQs.length === 0) {
          global.ARApp.showToast(`Parent Portal → PYQ tab se JMI ${yr} ka JSON upload karein.`, 'info');
          return;
        }
        const meta = pyqByYear.get(yr) || {};
        const bMeta = meta.bookletMeta || {};
        const yrSubjects = [];
        const yrSubSeen = new Map();
        for (const q of yrQs) {
          const sId = q.syllabusSubjectId || 'general';
          const sName = q.syllabusSubjectName || sId;
          if (!yrSubSeen.has(sId)) {
            const obj = { subjectId: sId, subjectName: sName, count: 0 };
            yrSubSeen.set(sId, obj);
            yrSubjects.push(obj);
          }
          yrSubSeen.get(sId).count += 1;
        }
        let activeSubFilter = 'all';
        let activeChFilter = 'all';
        let showPaperPreview = false;

        const bodyEl = global.ARApp.openCustomDialog(
          `JMI Entrance Question Booklet — ${yr}`,
          '<div id="pyq-booklet-host"></div>',
          [{ label: 'Close', className: 'btn btn-secondary', close: true }],
          { wide: true }
        );
        const host = bodyEl?.querySelector('#pyq-booklet-host');
        if (!host) return;

        function drawBooklet() {
          const subFiltered = activeSubFilter === 'all' ? yrQs : yrQs.filter((q) => (q.syllabusSubjectId || 'general') === activeSubFilter);
          const chCountMap = new Map();
          for (const q of subFiltered) {
            if (!q.syllabusChapterId) continue;
            const cur = chCountMap.get(q.syllabusChapterId) || { chapterId: q.syllabusChapterId, title: q.syllabusChapterTitle || q.topic || q.syllabusChapterId, count: 0 };
            cur.count += 1;
            chCountMap.set(q.syllabusChapterId, cur);
          }
          const yrChapters = [...chCountMap.values()].sort((a, b) => b.count - a.count);
          if (activeChFilter !== 'all' && !chCountMap.has(activeChFilter)) activeChFilter = 'all';
          const filtered = activeChFilter === 'all' ? subFiltered : subFiltered.filter((q) => q.syllabusChapterId === activeChFilter);
          const durMin = Math.max(1, Math.round((filtered.length * 70) / 60));
          const instr = Array.isArray(bMeta.instructions) && bMeta.instructions.length > 0 ? bMeta.instructions : [
            'Same Daily MCQ Exam Mode: 70 seconds per question, selected option locks immediately.',
            'Filter by any syllabus subject below (e.g. History only, Maths only) or take the Full Question Booklet.',
            'Wrong questions automatically save to Mistake Notebook & Results history.'
          ];
          host.innerHTML = `
            <div class="stack" style="gap:12px;">
              <div class="card card-navy" style="padding:14px 16px;text-align:center;">
                <div style="font-size:0.74rem;letter-spacing:0.08em;text-transform:uppercase;color:#bae6fd;font-weight:800;">
                  ${esc(bMeta.bookletCode || 'BOOKLET SET-A')} &bull; OFFICIAL PATTERN
                </div>
                <h3 style="margin:4px 0;color:#fff;font-size:1.06rem;">${esc(bMeta.examTitle || `JAMIA MILLIA ISLAMIA — CLASS IX ENTRANCE (${yr})`)}</h3>
                <div class="row-wrap" style="justify-content:center;gap:12px;margin-top:6px;font-size:0.82rem;color:#e0f2fe;">
                  <span>Questions: <strong>${filtered.length}</strong></span>
                  <span>Max Time: <strong>${durMin} min (70s/Q)</strong></span>
                  <span>Marks: <strong>${filtered.length}</strong></span>
                </div>
              </div>

              <div class="card card-compact" style="border-left:4px solid var(--sky-600);background:var(--sky-50);">
                <strong style="color:var(--navy-900);font-size:0.88rem;">General Instructions for Candidate:</strong>
                <ol style="margin:6px 0 0 18px;padding:0;font-size:0.82rem;color:var(--text-secondary);">
                  ${instr.map((line) => `<li style="margin-bottom:3px;">${esc(line)}</li>`).join('')}
                </ol>
              </div>

              <div>
                <div class="small-note" style="font-weight:700;margin-bottom:6px;">Filter by Subject (Jo syllabus poora ho gaya ho wo chunein):</div>
                <div class="row-wrap" style="gap:6px;">
                  <button type="button" class="filter-chip ${activeSubFilter === 'all' ? 'active' : ''}" data-bk-sub="all">Full Paper (${yrQs.length})</button>
                  ${yrSubjects.map((s) => `
                    <button type="button" class="filter-chip ${activeSubFilter === s.subjectId ? 'active' : ''}" data-bk-sub="${esc(s.subjectId)}">${esc(s.subjectName)} (${s.count})</button>
                  `).join('')}
                </div>
              </div>

              ${yrChapters.length > 0 ? `
                <div>
                  <div class="small-note" style="font-weight:700;margin-bottom:6px;">Chapter-Wise Split (${yrChapters.length} Chapters in ${yr}):</div>
                  <div class="row-wrap" style="gap:5px;max-height:110px;overflow-y:auto;">
                    <button type="button" class="filter-chip ${activeChFilter === 'all' ? 'active' : ''}" data-bk-ch="all">All Chapters (${subFiltered.length})</button>
                    ${yrChapters.map((ch) => `
                      <button type="button" class="filter-chip ${activeChFilter === ch.chapterId ? 'active' : ''}" data-bk-ch="${esc(ch.chapterId)}">${esc(ch.title)} (${ch.count})</button>
                    `).join('')}
                  </div>
                </div>
              ` : ''}

              <div class="row-wrap" style="justify-content:space-between;gap:8px;">
                <button type="button" class="btn btn-secondary btn-sm" id="bk-toggle-preview">
                  ${showPaperPreview ? 'Hide Questions List' : `📜 Read ${filtered.length} Booklet Questions`}
                </button>
                <button type="button" class="btn btn-primary" id="bk-start-exam">
                  🚀 Start ${activeChFilter !== 'all' ? esc(chCountMap.get(activeChFilter)?.title || 'Chapter') : (activeSubFilter === 'all' ? 'Full' : esc(yrSubSeen.get(activeSubFilter)?.subjectName || ''))} Timed Test (${filtered.length} Qs)
                </button>
              </div>

              ${showPaperPreview ? `
                <div class="stack" style="gap:8px;max-height:46vh;overflow-y:auto;">
                  ${filtered.map((q, idx) => `
                    <div class="card card-compact" style="border:1px solid var(--border-light);">
                      <div class="row-wrap" style="justify-content:space-between;gap:6px;margin-bottom:4px;">
                        <span class="badge badge-navy">Q${q.questionNumber || (idx + 1)}</span>
                        <span class="badge badge-sky">${esc(q.syllabusSubjectName || '')}${q.syllabusChapterTitle ? ` • ${esc(q.syllabusChapterTitle)}` : ''}</span>
                      </div>
                      <div style="font-weight:700;color:var(--navy-900);margin-bottom:6px;">${esc(q.question)}</div>
                      <div class="grid-2" style="gap:4px 12px;font-size:0.84rem;">
                        ${(q.options || []).map((opt, oi) => `<div><strong>(${['A', 'B', 'C', 'D'][oi]})</strong> ${esc(opt)}</div>`).join('')}
                      </div>
                    </div>
                  `).join('')}
                </div>
              ` : ''}
            </div>
          `;
          host.querySelectorAll('[data-bk-sub]').forEach((b) => {
            b.addEventListener('click', () => {
              activeSubFilter = b.getAttribute('data-bk-sub') || 'all';
              activeChFilter = 'all';
              drawBooklet();
            });
          });
          host.querySelectorAll('[data-bk-ch]').forEach((b) => {
            b.addEventListener('click', () => {
              activeChFilter = b.getAttribute('data-bk-ch') || 'all';
              drawBooklet();
            });
          });
          host.querySelector('#bk-toggle-preview')?.addEventListener('click', () => {
            showPaperPreview = !showPaperPreview;
            drawBooklet();
          });
          host.querySelector('#bk-start-exam')?.addEventListener('click', () => {
            global.ARApp.closeDialog();
            startPyqExam(yr, {
              syllabusSubjectId: activeSubFilter === 'all' ? '' : activeSubFilter,
              syllabusChapterId: activeChFilter === 'all' ? '' : activeChFilter,
              filterLabel: activeChFilter !== 'all'
                ? (chCountMap.get(activeChFilter)?.title || '')
                : (activeSubFilter === 'all' ? 'Full Booklet' : (yrSubSeen.get(activeSubFilter)?.subjectName || '')),
              questionCount: 'all',
              preserveOrder: true
            });
          });
        }
        drawBooklet();
      });
    });
  }

  // ---------------- Untimed MCQ Practice Mode ----------------
  function practiceRotationKey(chapterId, difficulty = 'All') {
    const norm = String(difficulty || 'All').trim();
    return (!norm || norm === 'All') ? chapterId : `${chapterId}::${norm}`;
  }

  async function startChapterPractice(container, chapterId, difficulty = 'All', customQuestions = null, customTitle = null, onReassessComplete = null, navOpts = {}) {
    const rotKey = practiceRotationKey(chapterId, difficulty);
    const [{ section, chapter }, allQuestions, practiceRotation] = await Promise.all([
      findChapterAndSection(chapterId),
      global.ARStorage.getQuestions(),
      global.ARStorage.getChapterPracticeRotation(rotKey)
    ]);

    let pool = customQuestions || getChapterFullPool(chapterId, section ? section.id : '', allQuestions);
    if (!customQuestions && difficulty !== 'All') {
      pool = pool.filter((q) => {
        const d = q.difficulty === 'Difficult' ? 'Hard' : q.difficulty;
        return d === difficulty;
      });
    }

    if (pool.length === 0) {
      global.ARApp.showToast(`No ${difficulty} questions available in this chapter yet.`, 'warning');
      return;
    }

    let sessionQuestions = pool;
    let roundLabel = '';
    if (!customQuestions) {
      const batch = (global.ARGenerator && typeof global.ARGenerator.selectRotationalBatch === 'function')
        ? global.ARGenerator.selectRotationalBatch(pool, practiceRotation, PRACTICE_BATCH_SIZE)
        : { questions: shuffleArray(pool).slice(0, PRACTICE_BATCH_SIZE), cycleNumber: 1, nextUsedQuestionIds: [] };
      sessionQuestions = batch.questions;
      roundLabel = ` • Round #${batch.cycleNumber}`;
      await global.ARStorage.saveChapterPracticeRotation(rotKey, {
        cycleNumber: batch.cycleNumber,
        usedQuestionIds: batch.nextUsedQuestionIds
      });
    }

    const bookmarkedIds = await global.ARStorage.getBookmarkedQuestionIds();
    activeSession = {
      title: customTitle || (chapter ? chapter.title : 'Practice Session'),
      subtitle: section ? `${section.name} • ${difficulty}${roundLabel}` : 'Revision Practice',
      chapterId,
      difficulty,
      questions: sessionQuestions,
      index: 0,
      answers: {},
      checked: {},
      savedIds: new Set(),
      bookmarkedIds: new Set(bookmarkedIds),
      questionEnterMs: Date.now(),
      submitted: false,
      onReassessComplete,
      returnRoute: navOpts?.returnRoute || null,
      returnTab: navOpts?.returnTab || null
    };

    renderPracticeQuestion(container);
  }

  function renderPracticeQuestion(container) {
    const s = activeSession;
    if (!s) return;
    const esc = global.ARAnalytics.escapeHtml;

    if (s.submitted) {
      renderPracticeSummary(container);
      return;
    }

    const q = s.questions[s.index];
    const selected = s.answers[q.id];
    const isChecked = Boolean(s.checked[q.id]);
    const isCorrect = isChecked && selected === q.correctIndex;
    const answeredCount = Object.keys(s.checked).length;
    const progressPct = Math.round((answeredCount / s.questions.length) * 100);

    container.innerHTML = `
      <div class="question-shell">
        <div class="page-header" style="margin-bottom:14px;">
          <div>
            <h1 class="page-title" style="font-size:1.3rem;">${esc(s.title)}</h1>
            <p class="page-subtitle">${esc(s.subtitle)} • Checked ${answeredCount}/${s.questions.length}</p>
          </div>
          <div class="row-wrap">
            <button type="button" class="btn btn-secondary btn-sm" id="prac-exit-btn">&larr; Back</button>
            <button type="button" class="btn btn-primary btn-sm" id="prac-submit-btn">Finish</button>
          </div>
        </div>

        <div class="progress-track" style="margin-bottom:16px;">
          <div class="progress-fill" style="width:${progressPct}%;"></div>
        </div>

        <div class="card">
          <div class="question-meta-bar">
            <span class="badge badge-navy">Question ${s.index + 1} of ${s.questions.length}</span>
            <div class="row-wrap" style="gap:6px;">
              ${difficultyBadge(q.difficulty)}
              <span class="badge badge-neutral">${esc(q.topic)}</span>
              ${global.ARSpeech?.isSupported() ? '<button type="button" class="btn btn-sm btn-subtle" id="prac-listen-btn" title="Listen Question">&#128266;</button>' : ''}
              <button type="button" class="btn btn-sm btn-sky" id="prac-hint-btn">&#128161; Concept Hint</button>
              <button type="button" class="btn btn-sm btn-secondary" id="prac-roughpad-btn">&#9999;&#65039; Rough Pad</button>
              <button type="button" class="btn btn-sm ${s.bookmarkedIds?.has(q.id) ? 'btn-warning' : 'btn-subtle'}" id="prac-bookmark-btn">
                ${s.bookmarkedIds?.has(q.id) ? '★ Starred' : '☆ Star'}
              </button>
            </div>
          </div>
          <div id="prac-hint-box" class="notice-banner is-info hidden" style="margin-bottom:14px;">
            <div><strong>Concept Hint:</strong> ${esc(q.concept || `Focus on the core Class 8 NCERT concept behind "${q.topic || 'this topic'}".`)}</div>
          </div>
          <div id="prac-roughpad-wrap" class="hidden" style="margin-bottom:14px;"></div>

          <div class="question-text">${esc(q.question)}</div>

          <div class="options-list">
            ${q.options.map((opt, i) => {
              let cls = 'option-btn';
              if (isChecked) {
                if (i === q.correctIndex) cls += ' is-correct';
                else if (i === selected) cls += ' is-wrong';
              } else if (i === selected) cls += ' is-selected';
              return `
                <button type="button" class="${cls}" data-opt="${i}" ${isChecked ? 'disabled' : ''}>
                  <span class="option-key">${LETTERS[i]}</span>
                  <span class="option-label">${esc(opt)}</span>
                </button>
              `;
            }).join('')}
          </div>

          ${isChecked ? `
            <div class="explanation-box ${isCorrect ? 'is-correct' : 'is-wrong'}">
              <div style="font-weight:800;margin-bottom:6px;">
                ${isCorrect ? 'Correct! Well done.' : `Correct answer: Option ${LETTERS[q.correctIndex]}.`}
              </div>
              <p style="margin:0;">${esc(q.explanation)}</p>
            </div>
          ` : ''}

          <div class="question-nav-footer">
            <button type="button" class="btn btn-secondary" id="prac-prev-btn" ${s.index === 0 ? 'disabled' : ''}>&larr; Previous</button>
            ${s.index < s.questions.length - 1
              ? '<button type="button" class="btn btn-primary" id="prac-next-btn">Next &rarr;</button>'
              : '<button type="button" class="btn btn-success" id="prac-finish-btn">Submit Practice</button>'}
          </div>
        </div>
      </div>
    `;

    container.querySelector('#prac-exit-btn').addEventListener('click', () => navigateBackFromPractice(container, s));

    container.querySelector('#prac-listen-btn')?.addEventListener('click', () => {
      global.ARSpeech?.speak(`${q.question}. Option A: ${q.options?.[0] || ''}. Option B: ${q.options?.[1] || ''}. Option C: ${q.options?.[2] || ''}. Option D: ${q.options?.[3] || ''}`, 'en-IN');
    });

    const finishFn = () => { s.submitted = true; renderPracticeQuestion(container); };
    container.querySelector('#prac-submit-btn').addEventListener('click', finishFn);
    container.querySelector('#prac-finish-btn')?.addEventListener('click', finishFn);

    container.querySelector('#prac-hint-btn')?.addEventListener('click', () => {
      container.querySelector('#prac-hint-box')?.classList.toggle('hidden');
    });

    let pracPadInstance = null;
    container.querySelector('#prac-roughpad-btn')?.addEventListener('click', () => {
      const wrap = container.querySelector('#prac-roughpad-wrap');
      if (!wrap) return;
      const willOpen = wrap.classList.contains('hidden');
      wrap.classList.toggle('hidden', !willOpen);
      if (willOpen && !pracPadInstance && global.ARStudentTools) {
        pracPadInstance = global.ARStudentTools.createRoughPadWidget(wrap);
      } else if (willOpen && pracPadInstance) {
        pracPadInstance.resize();
      }
    });

    container.querySelector('#prac-bookmark-btn')?.addEventListener('click', async () => {
      const starred = await global.ARStorage.toggleBookmarkedQuestion(q.id);
      if (starred) s.bookmarkedIds.add(q.id);
      else s.bookmarkedIds.delete(q.id);
      global.ARApp.showToast(starred ? 'Question starred for quick revision!' : 'Removed star.', 'success');
      renderPracticeQuestion(container);
    });

    container.querySelector('#prac-prev-btn').addEventListener('click', () => {
      if (s.index > 0) { s.index--; s.questionEnterMs = Date.now(); renderPracticeQuestion(container); }
    });
    container.querySelector('#prac-next-btn')?.addEventListener('click', () => {
      if (s.index < s.questions.length - 1) { s.index++; s.questionEnterMs = Date.now(); renderPracticeQuestion(container); }
    });

    container.querySelectorAll('[data-opt]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        if (s.checked[q.id]) return;
        const chosen = Number(btn.getAttribute('data-opt'));
        const spentSec = Math.max(2, Math.round((Date.now() - s.questionEnterMs) / 1000));
        s.answers[q.id] = chosen;
        s.checked[q.id] = true;
        if (!s.savedIds.has(q.id)) {
          s.savedIds.add(q.id);
          await global.ARStorage.recordAttempt({
            questionId: q.id,
            subject: q.subject || q.subjectId,
            chapter: q.chapter || q.chapterId,
            topic: q.topic,
            selectedIndex: chosen,
            correctIndex: q.correctIndex,
            isCorrect: chosen === q.correctIndex,
            mode: 'practice',
            timeSpentSec: spentSec,
            questionSnapshot: q
          });
        }
        renderPracticeQuestion(container);
      });
    });
  }

  function navigateBackFromPractice(container, sess) {
    const chId = sess?.chapterId;
    const retRoute = sess?.returnRoute;
    const retTab = sess?.returnTab || 'daily_mcq';
    activeSession = null;
    if (retRoute === 'practice') {
      if (chId && chId !== 'custom') renderSubjectsAndChapters(container, { mode: 'practice' });
      else global.ARApp.navigate('practice');
    } else if (chId && chId !== 'custom') {
      global.ARApp.navigate('chapter', { chapterId: chId, tab: retTab });
    } else {
      global.ARApp.navigate(retRoute || 'mistakes');
    }
  }

  function renderPracticeSummary(container) {
    const s = activeSession;
    const attempted = s.questions.filter((q) => s.checked[q.id]);
    const correct = attempted.filter((q) => s.answers[q.id] === q.correctIndex);
    const wrong = attempted.filter((q) => s.answers[q.id] !== q.correctIndex);
    const accuracy = attempted.length > 0 ? Math.round((correct.length / attempted.length) * 100) : 0;

    if (typeof s.onReassessComplete === 'function') {
      s.onReassessComplete(accuracy >= 70, {
        correctCount: correct.length,
        totalQuestions: s.questions.length,
        accuracy,
        correctQuestionIds: correct.map((q) => q.id).filter(Boolean),
        wrongQuestionIds: wrong.map((q) => q.id).filter(Boolean)
      });
    }

    container.innerHTML = `
      <div class="question-shell">
        <div class="card card-navy" style="text-align:center;margin-bottom:18px;">
          <span class="badge ${wrong.length === 0 ? 'badge-success' : 'badge-sky'}">${wrong.length === 0 ? 'All Mastered ✓' : 'Practice Complete'}</span>
          <h1 class="hero-title" style="margin-top:10px;">${correct.length} / ${s.questions.length} Correct</h1>
          <p class="hero-sub" style="margin:6px auto 0;">
            Accuracy: <strong>${accuracy}%</strong>
            ${wrong.length === 0 ? ' &bull; Saare retry questions clear ho gaye!' : ''}
          </p>
        </div>
        <div class="card" style="text-align:center;">
          <div class="row-wrap" style="justify-content:center;">
            ${wrong.length > 0 ? `<button type="button" class="btn btn-primary" id="prac-retry-wrong">Retry ${wrong.length} Wrong</button>` : ''}
            <button type="button" class="btn btn-secondary" id="prac-back-chapters">${wrong.length === 0 ? 'Done ✓' : 'Done'}</button>
          </div>
        </div>
      </div>
    `;

    container.querySelector('#prac-retry-wrong')?.addEventListener('click', () => {
      startChapterPractice(container, s.chapterId, s.difficulty, wrong, `${s.title} — Retry`, s.onReassessComplete || null, {
        returnRoute: s.returnRoute,
        returnTab: s.returnTab
      });
    });
    container.querySelector('#prac-back-chapters').addEventListener('click', () => navigateBackFromPractice(container, s));
  }

  async function refreshActiveChapterFromStorage() {
    const ctx = activeChapterCtx;
    if (!ctx || !ctx.container || !ctx.chapter || !document.body.contains(ctx.container)) return false;
    try {
      const chId = ctx.chapter.id;
      const [subjects, questions, attempts, mockExams, mistakes, chapterStates, chapterTests, dailyChapterExams] = await Promise.all([
        global.ARStorage.getSubjects(),
        global.ARStorage.getQuestions(),
        global.ARStorage.getAllAttempts(),
        global.ARStorage.getAllMockResults(),
        global.ARStorage.getAllMistakes(),
        global.ARStorage.getAllChapterStates(),
        global.ARStorage.getChapterTestResults(chId),
        global.ARStorage.getDailyChapterExamResults(chId)
      ]);
      const stats = global.ARAnalytics.buildChapterAndSubjectStats({
        subjects, questions, attempts, mockExams, mistakes, chapterStates, chapterTests, dailyChapterExams
      });
      ctx.chapterStates = chapterStates;
      ctx.chState = chapterStates[chId] || {};
      ctx.chStat = stats?.chapterStats?.[chId] || {};
      refreshChapterHeaderIndicators(ctx);
      return true;
    } catch (_) {
      return false;
    }
  }

  global.ARPractice = {
    renderSubjectsAndChapters,
    renderChapterPage,
    trySwitchChapterTab,
    getActiveChapterTab: () => activeChapterCtx?.activeTab || 'video',
    refreshActiveChapter: refreshActiveChapterFromStorage,
    resetChapterRemoteSyncCache: () => { chapterRemoteSyncAt.clear(); },
    renderPracticeHub,
    renderTestsHub,
    startChapterPractice,
    attachSectionStudyTimer,
    stopActiveSectionTimer
  };
})(window);
