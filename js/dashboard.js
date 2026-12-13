/* =========================================================
   ALI RAJA | dashboard.js
   Clean 5-second App Home Screen (Section 6):
   - Welcome message
   - Today's study plan & Daily completion target
   - Continue Learning
   - Quick Chapter Test & Full JMI Mock Test
   - Latest score & Overall syllabus progress
   - Recommended revision
   ========================================================= */

(function (global) {
  'use strict';

  async function renderDashboard(container) {
    const [settings, subjects, questions, attempts, mockExams, studyLogs, mistakes, activeExam, chapterStates, chapterTests, dailyChapterExams, studyPlan, vocabWords] = await Promise.all([
      global.ARStorage.getSettings(),
      global.ARStorage.getSubjects(),
      global.ARStorage.getQuestions(),
      global.ARStorage.getAllAttempts(),
      global.ARStorage.getAllMockResults(),
      global.ARStorage.getAllStudyLogs(),
      global.ARStorage.getAllMistakes(),
      global.ARStorage.getActiveExam(),
      global.ARStorage.getAllChapterStates(),
      global.ARStorage.getChapterTestResults(),
      global.ARStorage.getDailyChapterExamResults(),
      global.ARStorage.getStudyPlan(),
      global.ARStorage.getAllVocabulary()
    ]);

    const summary = global.ARAnalytics.computeDashboardSummary({
      subjects,
      questions,
      attempts,
      mockExams,
      studyLogs,
      mistakes,
      settings,
      chapterStates,
      chapterTests,
      dailyChapterExams
    });

    const esc = global.ARAnalytics.escapeHtml;
    const latestScoreText = summary.latestMock
      ? `${summary.latestMock.score}/${summary.latestMock.maxScore} (${summary.latestMock.percentage}%)`
      : 'No mock yet';
    const goalReached = summary.todayQuestions >= summary.dailyGoal;
    const continueCh = summary.continueChapter;
    const recChapter = summary.weakChapters[0] || null;
    const wod = global.ARVocab ? global.ARVocab.pickWordOfDay(vocabWords) : null;

    const resumeHtml = activeExam ? `
      <div class="notice-banner is-warning" style="margin-bottom:16px;justify-content:space-between;align-items:center;flex-wrap:wrap;">
        <div>
          <strong>Examination In Progress</strong><br>
          <span class="small-note">${esc(activeExam.title)} — ${activeExam.questions.length} Qs saved locally.</span>
        </div>
        <button type="button" class="btn btn-primary btn-sm" id="dash-resume-exam">Resume Exam</button>
      </div>
    ` : '';

    container.innerHTML = `
      ${resumeHtml}

      <section class="card card-navy hero-banner">
        <div class="hero-grid">
          <div>
            <span class="hero-eyebrow">JMI CLASS 9 ENTRANCE PREPARATION 2027</span>
            <h1 class="hero-title">Assalamu Alaikum, ${esc(settings.studentName)}</h1>
            <p class="hero-sub">
              ${studyPlan && studyPlan.focusNote
                ? `<strong>Today’s Focus:</strong> ${esc(studyPlan.focusNote)}`
                : `Today’s Study Plan: Complete ${summary.dailyGoal} questions &amp; 1 chapter section.`}
            </p>
            <div class="row-wrap">
              ${continueCh ? `
                <button type="button" class="btn btn-sky" id="dash-continue-btn">
                  Continue: ${esc(continueCh.title.replace(/^Chapter \d+:\s*|^Topic \d+:\s*/i, ''))}
                </button>
              ` : ''}
              <button type="button" class="btn btn-secondary" id="dash-buddy-btn">AI Study Buddy</button>
            </div>
          </div>

          <div class="goal-panel">
            <div class="goal-top">
              <span class="goal-label">Daily Completion Target</span>
              <span class="goal-value">${summary.todayQuestions} / ${summary.dailyGoal} Qs</span>
            </div>
            <div class="progress-track progress-track-light" role="progressbar" aria-valuenow="${summary.dailyProgressPct}" aria-valuemin="0" aria-valuemax="100">
              <div class="progress-fill progress-fill-sky" style="width:${summary.dailyProgressPct}%;"></div>
            </div>
            <p style="margin:10px 0 0;font-size:0.84rem;color:var(--sky-100);">
              ${goalReached
                ? 'Target completed today! Keep your streak going.'
                : `${summary.dailyGoal - summary.todayQuestions} more question(s) for today’s goal.`}
            </p>
            <div style="margin-top:12px;padding-top:10px;border-top:1px solid rgba(255,255,255,0.14);display:flex;justify-content:space-between;font-size:0.84rem;color:var(--sky-200);">
              <span>Syllabus: <strong style="color:#fff;">${summary.overallPrepPct}%</strong></span>
              <span>Streak: <strong style="color:#fff;">${summary.streak} day${summary.streak === 1 ? '' : 's'}</strong></span>
            </div>
          </div>
        </div>
      </section>

      <section class="grid-3" style="margin-bottom:20px;" aria-label="Quick Actions">
        <button type="button" class="action-card" id="dash-quick-chapter-test">
          <div>
            <span class="badge badge-sky">Quick Test</span>
            <h2 class="action-card-title" style="margin-top:10px;">Quick Chapter Test</h2>
            <p class="action-card-desc">Adaptive 25, 50, or 100-question chapter assessment.</p>
          </div>
          <div class="action-card-meta">
            <span>${continueCh ? esc(continueCh.shortName || continueCh.title) : 'Pick chapter'}</span>
            <span>Start &rarr;</span>
          </div>
        </button>

        <button type="button" class="action-card action-card-featured" data-nav="tests">
          <div>
            <span class="badge badge-sky">100 Qs • 120 Min</span>
            <h2 class="action-card-title" style="margin-top:10px;">Full JMI Mock Test</h2>
            <p class="action-card-desc">Pre-frozen offline-ready full entrance examination.</p>
          </div>
          <div class="action-card-meta">
            <span>Latest: ${esc(latestScoreText)}</span>
            <span>Open &rarr;</span>
          </div>
        </button>

        <button type="button" class="action-card" id="dash-rec-rev-btn">
          <div>
            <span class="badge ${summary.totalMistakes > 0 ? 'badge-warning' : 'badge-success'}">Recommended Revision</span>
            <h2 class="action-card-title" style="margin-top:10px;">
              ${recChapter ? esc(recChapter.title.replace(/^Chapter \d+:\s*/i, '')) : 'Mistake Notebook'}
            </h2>
            <p class="action-card-desc">
              ${recChapter
                ? `Accuracy ${recChapter.accuracy}% — review AI notes &amp; mistakes.`
                : `${summary.totalMistakes} pending mistake(s) to master.`}
            </p>
          </div>
          <div class="action-card-meta">
            <span>${summary.chaptersCompleted}/${summary.totalChapters} Chapters Done</span>
            <span>Revise &rarr;</span>
          </div>
        </button>
      </section>

      ${wod ? `
        <section class="card card-sky" style="margin-bottom:20px;">
          <div class="row-wrap" style="justify-content:space-between;">
            <div>
              <span class="badge badge-navy">Word of the Day</span>
              <strong style="margin-left:8px;font-size:1.05rem;color:var(--navy-900);">${esc(wod.word)}</strong>
              <span class="small-note" style="margin-left:6px;">(${esc(wod.hindiMeaning)}) — ${esc(wod.englishMeaning)}</span>
            </div>
            <button type="button" class="btn btn-secondary btn-sm" id="dash-vocab-btn">Vocabulary Builder &rarr;</button>
          </div>
        </section>
      ` : ''}

      <section aria-label="10 Independent Syllabus Sections">
        <h2 class="section-heading">
          <span>Your 10 Syllabus Books (${summary.totalChapters} Units)</span>
          <span class="small-note">Overall Progress: ${summary.overallPrepPct}%</span>
        </h2>
        <div class="grid-2">
          ${subjects.map((sub) => {
            const st = summary.subjectStats.find((x) => x.id === sub.id) || { completedChapters: 0, totalChapters: (sub.chapters || []).length, accuracy: null };
            const pct = st.totalChapters > 0 ? Math.round((st.completedChapters / st.totalChapters) * 100) : 0;
            return `
              <button type="button" class="card card-compact action-card" style="gap:8px;" data-open-section="${esc(sub.id)}">
                <div class="row-wrap" style="justify-content:space-between;width:100%;">
                  <strong style="color:var(--navy-900);">${esc(sub.name)}</strong>
                  <span class="badge badge-sky">${st.totalChapters} Units</span>
                </div>
                <div class="small-note">Done: ${st.completedChapters}/${st.totalChapters} • Accuracy: ${st.accuracy !== null ? st.accuracy + '%' : '—'}</div>
                <div class="progress-track">
                  <div class="progress-fill" style="width:${pct}%;"></div>
                </div>
              </button>
            `;
          }).join('')}
        </div>
      </section>
    `;

    container.querySelector('#dash-continue-btn')?.addEventListener('click', () => {
      if (continueCh) global.ARApp.navigate('chapter', { chapterId: continueCh.id, tab: 'notes' });
    });

    container.querySelector('#dash-buddy-btn')?.addEventListener('click', () => {
      global.ARStudyBuddy.openStudyBuddy({ chapter: continueCh || null });
    });

    container.querySelector('#dash-quick-chapter-test')?.addEventListener('click', () => {
      if (continueCh) global.ARApp.navigate('chapter', { chapterId: continueCh.id, tab: 'test' });
      else global.ARApp.navigate('tests');
    });

    container.querySelector('#dash-rec-rev-btn')?.addEventListener('click', () => {
      if (recChapter) global.ARApp.navigate('chapter', { chapterId: recChapter.id, tab: 'revision' });
      else global.ARApp.navigate('mistakes');
    });

    container.querySelector('#dash-vocab-btn')?.addEventListener('click', () => {
      global.ARApp.navigate('vocab');
    });

    container.querySelectorAll('[data-nav]').forEach((btn) => {
      btn.addEventListener('click', () => global.ARApp.navigate(btn.getAttribute('data-nav')));
    });

    container.querySelectorAll('[data-open-section]').forEach((btn) => {
      btn.addEventListener('click', () => {
        global.ARApp.navigate('learn', { subjectFilter: btn.getAttribute('data-open-section') });
      });
    });

    container.querySelector('#dash-resume-exam')?.addEventListener('click', () => {
      global.ARApp.navigate('exam', { autoResume: true });
    });
  }

  global.ARDashboard = { renderDashboard };
})(window);
