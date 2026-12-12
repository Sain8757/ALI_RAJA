/* =========================================================
   ALI RAJA | dashboard.js
   Welcome dashboard with student stats, daily goal,
   10-section quick access, and 6 primary navigation cards.
   ========================================================= */

(function (global) {
  'use strict';

  function iconSvg(name) {
    const icons = {
      learn: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/></svg>',
      practice: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></svg>',
      exam: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2 2"/><path d="M9 2h6"/></svg>',
      daily: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>',
      performance: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/></svg>',
      mistakes: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg>'
    };
    return icons[name] || '';
  }

  async function renderDashboard(container) {
    const [settings, subjects, questions, attempts, mockExams, studyLogs, mistakes, activeExam, chapterStates, chapterTests] = await Promise.all([
      global.ARStorage.getSettings(),
      global.ARStorage.getSubjects(),
      global.ARStorage.getQuestions(),
      global.ARStorage.getAllAttempts(),
      global.ARStorage.getAllMockResults(),
      global.ARStorage.getAllStudyLogs(),
      global.ARStorage.getAllMistakes(),
      global.ARStorage.getActiveExam(),
      global.ARStorage.getAllChapterStates(),
      global.ARStorage.getChapterTestResults()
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
      chapterTests
    });

    const esc = global.ARAnalytics.escapeHtml;
    const latestScoreText = summary.latestMock
      ? `${summary.latestMock.score}/${summary.latestMock.maxScore} (${summary.latestMock.percentage}%)`
      : 'No test yet';
    const bestScoreText = summary.bestMock
      ? `${summary.bestMock.percentage}%`
      : '—';

    const resumeHtml = activeExam ? `
      <div class="notice-banner is-warning" style="margin-bottom:18px;justify-content:space-between;align-items:center;flex-wrap:wrap;">
        <div>
          <strong>Mock Examination In Progress</strong><br>
          <span class="small-note">You have an active ${activeExam.questions.length}-question mock test waiting. Your answers and timer are saved.</span>
        </div>
        <button type="button" class="btn btn-primary btn-sm" id="dash-resume-exam">Resume Exam</button>
      </div>
    ` : '';

    const goalReached = summary.todayQuestions >= summary.dailyGoal;

    container.innerHTML = `
      ${resumeHtml}

      <section class="card card-navy hero-banner">
        <div class="hero-grid">
          <div>
            <span class="hero-eyebrow">JMI Class 9 Entrance Preparation 2027</span>
            <h1 class="hero-title">Welcome back, ${esc(settings.studentName)}!</h1>
            <p class="hero-sub">
              Master all ${subjects.length} independent book sections (${summary.totalChapters} chapters &amp; topics) with notes, concepts, chapter tests, and the 100-question exam simulator.
            </p>
            <div class="row-wrap">
              <button type="button" class="btn btn-sky" data-nav="exam">Start Mock Examination</button>
              <button type="button" class="btn btn-secondary" data-nav="daily">Play Daily 20 Challenge</button>
            </div>
          </div>

          <div class="goal-panel">
            <div class="goal-top">
              <span class="goal-label">Daily Study Goal</span>
              <span class="goal-value">${summary.todayQuestions} / ${summary.dailyGoal} Qs</span>
            </div>
            <div class="progress-track progress-track-light" role="progressbar" aria-valuenow="${summary.dailyProgressPct}" aria-valuemin="0" aria-valuemax="100">
              <div class="progress-fill progress-fill-sky" style="width:${summary.dailyProgressPct}%;"></div>
            </div>
            <p style="margin:10px 0 0;font-size:0.84rem;color:var(--sky-100);">
              ${goalReached
                ? 'Awesome work! Daily goal completed today.'
                : `${summary.dailyGoal - summary.todayQuestions} more question(s) to reach today's goal.`}
            </p>
            <div style="margin-top:14px;padding-top:12px;border-top:1px solid rgba(255,255,255,0.14);display:flex;justify-content:space-between;font-size:0.84rem;color:var(--sky-200);">
              <span>Overall Prep: <strong style="color:#fff;">${summary.overallPrepPct}%</strong></span>
              <span>Streak: <strong style="color:#fff;">${summary.streak} day${summary.streak === 1 ? '' : 's'}</strong></span>
            </div>
          </div>
        </div>
      </section>

      <section aria-label="Preparation Overview" class="stats-strip">
        <div class="stat-tile">
          <div class="stat-label">Prep Progress</div>
          <div class="stat-val">${summary.overallPrepPct}%</div>
          <div class="stat-hint">Overall readiness</div>
        </div>
        <div class="stat-tile">
          <div class="stat-label">Chapters Done</div>
          <div class="stat-val">${summary.chaptersCompleted}/${summary.totalChapters}</div>
          <div class="stat-hint">${subjects.length} independent sections</div>
        </div>
        <div class="stat-tile">
          <div class="stat-label">Questions Practiced</div>
          <div class="stat-val">${summary.totalQuestionsPracticed}</div>
          <div class="stat-hint">${questions.length} in bank</div>
        </div>
        <div class="stat-tile">
          <div class="stat-label">Latest Mock</div>
          <div class="stat-val" style="font-size:${summary.latestMock ? '1.12rem' : '1.2rem'};">${esc(latestScoreText)}</div>
          <div class="stat-hint">${mockExams.length} mock(s) taken</div>
        </div>
        <div class="stat-tile">
          <div class="stat-label">Best Mock</div>
          <div class="stat-val">${esc(bestScoreText)}</div>
          <div class="stat-hint">Personal record</div>
        </div>
        <div class="stat-tile">
          <div class="stat-label">Avg Accuracy</div>
          <div class="stat-val">${summary.averageAccuracy}%</div>
          <div class="stat-hint">${summary.streak} day streak</div>
        </div>
      </section>

      <section aria-label="Main Study Modules" style="margin-bottom:26px;">
        <h2 class="section-heading">
          <span>Choose What To Do Next</span>
          <span class="small-note">${summary.totalMistakes} active mistake(s) to review</span>
        </h2>

        <div class="nav-cards-grid">
          <button type="button" class="action-card" data-nav="learn">
            <div>
              <div class="action-card-icon">${iconSvg('learn')}</div>
              <h3 class="action-card-title" style="margin-top:14px;">1. Start Learning</h3>
              <p class="action-card-desc">Open any of the ${subjects.length} sections and ${summary.totalChapters} dedicated chapter pages (Notes, Concepts, Revision).</p>
            </div>
            <div class="action-card-meta">
              <span>${subjects.length} Sections • ${summary.totalChapters} Chapters</span>
              <span>Open &rarr;</span>
            </div>
          </button>

          <button type="button" class="action-card" data-nav="practice">
            <div>
              <div class="action-card-icon">${iconSvg('practice')}</div>
              <h3 class="action-card-title" style="margin-top:14px;">2. Chapter-wise Practice</h3>
              <p class="action-card-desc">Practice MCQs and attempt scored Chapter Tests for every individual chapter.</p>
            </div>
            <div class="action-card-meta">
              <span>${questions.length} Questions • ${chapterTests.length} Test(s)</span>
              <span>Practice &rarr;</span>
            </div>
          </button>

          <button type="button" class="action-card action-card-featured" data-nav="exam">
            <div>
              <div class="action-card-icon">${iconSvg('exam')}</div>
              <h3 class="action-card-title" style="margin-top:14px;">3. Full Mock Examination</h3>
              <p class="action-card-desc">Realistic ${settings.examTotalQuestions}-question, ${settings.examDurationMinutes}-minute CBT simulator with timer &amp; palette.</p>
            </div>
            <div class="action-card-meta">
              <span>${activeExam ? 'Resume Active Exam' : 'Realistic CBT Mode'}</span>
              <span>Start &rarr;</span>
            </div>
          </button>

          <button type="button" class="action-card" data-nav="daily">
            <div>
              <div class="action-card-icon">${iconSvg('daily')}</div>
              <h3 class="action-card-title" style="margin-top:14px;">4. Daily Challenge</h3>
              <p class="action-card-desc">A friendly 20-question mixed quiz every day to keep your study streak growing.</p>
            </div>
            <div class="action-card-meta">
              <span>Streak: ${summary.streak} day(s)</span>
              <span>Play &rarr;</span>
            </div>
          </button>

          <button type="button" class="action-card" data-nav="performance">
            <div>
              <div class="action-card-icon">${iconSvg('performance')}</div>
              <h3 class="action-card-title" style="margin-top:14px;">5. My Performance</h3>
              <p class="action-card-desc">Section accuracy charts, chapter-wise test history, and automatic weak-chapter detection.</p>
            </div>
            <div class="action-card-meta">
              <span>Avg Accuracy: ${summary.averageAccuracy}%</span>
              <span>View &rarr;</span>
            </div>
          </button>

          <button type="button" class="action-card" data-nav="mistakes">
            <div>
              <div class="action-card-icon">${iconSvg('mistakes')}</div>
              <h3 class="action-card-title" style="margin-top:14px;">6. Mistake Notebook</h3>
              <p class="action-card-desc">Every incorrect question is saved here automatically so you can revise and master it.</p>
            </div>
            <div class="action-card-meta">
              <span>${summary.totalMistakes} Pending Review</span>
              <span>Review &rarr;</span>
            </div>
          </button>
        </div>
      </section>

      <section aria-label="Independent Master Syllabus Sections">
        <h2 class="section-heading">
          <span>Master Syllabus — 10 Independent Sections</span>
          <span class="small-note">Meer Academic Press Guide 2027–28</span>
        </h2>
        <div class="grid-2">
          ${subjects.map((sub) => {
            const st = summary.subjectStats.find((x) => x.id === sub.id) || { completedChapters: 0, totalChapters: (sub.chapters || []).length, accuracy: null };
            const pct = st.totalChapters > 0 ? Math.round((st.completedChapters / st.totalChapters) * 100) : 0;
            return `
              <button type="button" class="card card-compact action-card" style="gap:8px;" data-open-section="${esc(sub.id)}">
                <div class="row-wrap" style="justify-content:space-between;width:100%;">
                  <strong style="color:var(--navy-900);">${esc(sub.name)}</strong>
                  <span class="badge badge-sky">${st.totalChapters} Chapters</span>
                </div>
                <div class="small-note">Completed: ${st.completedChapters}/${st.totalChapters} • Accuracy: ${st.accuracy !== null ? st.accuracy + '%' : '—'}</div>
                <div class="progress-track">
                  <div class="progress-fill" style="width:${pct}%;"></div>
                </div>
              </button>
            `;
          }).join('')}
        </div>
      </section>
    `;

    container.querySelectorAll('[data-nav]').forEach((btn) => {
      btn.addEventListener('click', () => {
        global.ARApp.navigate(btn.getAttribute('data-nav'));
      });
    });

    container.querySelectorAll('[data-open-section]').forEach((btn) => {
      btn.addEventListener('click', () => {
        global.ARApp.navigate('learn', { subjectFilter: btn.getAttribute('data-open-section') });
      });
    });

    const resumeBtn = container.querySelector('#dash-resume-exam');
    if (resumeBtn) {
      resumeBtn.addEventListener('click', () => {
        global.ARApp.navigate('exam', { autoResume: true });
      });
    }
  }

  global.ARDashboard = { renderDashboard };
})(window);
