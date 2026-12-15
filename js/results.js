/* =========================================================
   ALI RAJA | results.js
   Exam Result Dashboard (Mock, Daily Chapter, Chapter Test),
   Local vs Synced Indicator, and Performance Analytics.
   ========================================================= */

(function (global) {
  'use strict';

  const LETTERS = ['A', 'B', 'C', 'D'];

  async function renderResultsOrPerformance(container, options = {}) {
    const [settings, subjects, questions, attempts, mockExams, mistakes, studyLogs, chapterStates, chapterTests, dailyChapterExams] = await Promise.all([
      global.ARStorage.getSettings(),
      global.ARStorage.getSubjects(),
      global.ARStorage.getQuestions(),
      global.ARStorage.getAllAttempts(),
      global.ARStorage.getAllMockResults(),
      global.ARStorage.getAllMistakes(),
      global.ARStorage.getAllStudyLogs(),
      global.ARStorage.getAllChapterStates(),
      global.ARStorage.getChapterTestResults(),
      global.ARStorage.getDailyChapterExamResults()
    ]);

    const esc = global.ARAnalytics.escapeHtml;
    const summary = global.ARAnalytics.computeDashboardSummary({
      subjects, questions, attempts, mockExams, studyLogs, mistakes, settings, chapterStates, chapterTests, dailyChapterExams
    });

    const allExams = [...mockExams, ...chapterTests, ...dailyChapterExams]
      .sort((a, b) => (b.submittedAt || 0) - (a.submittedAt || 0));

    const selectedReport = options.customReport
      ? options.customReport
      : (options.reportId
          ? allExams.find((m) => m.id === options.reportId || m.attemptId === options.reportId)
          : (options.mode === 'results' ? allExams[0] : null));

    if (selectedReport) {
      renderSingleExamReport(container, selectedReport, mockExams, subjects, mistakes, settings);
      return;
    }

    const subChartItems = summary.subjectStats.map((s) => ({
      name: s.shortName || s.name,
      percentage: s.accuracy !== null ? s.accuracy : 0
    }));

    const chapterList = Object.values(summary.chapterStats)
      .filter((c) => c.attemptsCount > 0 || c.testsCount > 0)
      .sort((a, b) => a.accuracy - b.accuracy);

    const weakChapters = chapterList.filter((c) => c.attemptsCount > 0 && c.accuracy < 70);

    container.innerHTML = `
      <div class="page-header">
        <div>
          <h1 class="page-title">Performance &amp; Analytics</h1>
          <p class="page-subtitle">5-section chapter completion, mock trends, and weak-chapter detection.</p>
        </div>
        <button type="button" class="btn btn-secondary btn-sm" id="perf-back-btn">&larr; Home</button>
      </div>

      <div class="grid-4" style="margin-bottom:20px;">
        <div class="stat-tile">
          <div class="stat-label">Syllabus Progress</div>
          <div class="stat-val">${summary.overallPrepPct}%</div>
          <div class="stat-hint">${summary.chaptersCompleted}/${summary.totalChapters} chapters done</div>
        </div>
        <div class="stat-tile">
          <div class="stat-label">Questions Attempted</div>
          <div class="stat-val">${summary.totalQuestionsPracticed}</div>
          <div class="stat-hint">${summary.averageAccuracy}% accuracy</div>
        </div>
        <div class="stat-tile">
          <div class="stat-label">Exams Completed</div>
          <div class="stat-val">${mockExams.length} / ${chapterTests.length + dailyChapterExams.length}</div>
          <div class="stat-hint">Mocks / Chapter Exams</div>
        </div>
        <div class="stat-tile">
          <div class="stat-label">Study Time</div>
          <div class="stat-val">${global.ARTimer.formatHumanDuration(summary.totalStudyMinutes * 60)}</div>
          <div class="stat-hint">${summary.streak} day streak</div>
        </div>
      </div>

      <div class="grid-2" style="margin-bottom:20px;">
        <div class="card">
          <h2 class="section-heading">Section-wise Accuracy</h2>
          ${summary.totalQuestionsPracticed > 0
            ? global.ARAnalytics.renderBarList(subChartItems, 'percentage', 'name')
            : '<p class="small-note">Complete practice or tests to view section accuracy.</p>'}
        </div>

        <div class="card">
          <h2 class="section-heading">Mock Score Trend</h2>
          ${global.ARAnalytics.renderMockTrendSvg(mockExams)}
        </div>
      </div>

      <div class="grid-2" style="margin-bottom:20px;">
        <div class="card card-sky">
          <h2 class="section-heading">Weak Chapters Needing Revision</h2>
          ${weakChapters.length > 0 ? `
            <div class="stack" style="gap:10px;">
              ${weakChapters.slice(0, 6).map((ch) => `
                <div class="card card-compact" style="display:flex;justify-content:space-between;align-items:center;gap:10px;">
                  <div>
                    <strong style="color:var(--navy-900);">${esc(ch.title)}</strong>
                    <div class="small-note">${esc(ch.subjectName)} • ${ch.accuracy}% accuracy</div>
                  </div>
                  <button type="button" class="btn btn-primary btn-sm" data-revise-ch="${esc(ch.id)}">Revise</button>
                </div>
              `).join('')}
            </div>
          ` : '<p class="small-note" style="margin:0;">No weak chapters below 70% accuracy right now.</p>'}
        </div>

        <div class="card">
          <h2 class="section-heading">Recent Examinations</h2>
          ${allExams.length > 0 ? `
            <div class="stack" style="gap:10px;margin-bottom:14px;">
              ${allExams.slice(0, 8).map((m) => `
                <div class="card card-compact" style="display:flex;justify-content:space-between;align-items:center;gap:10px;">
                  <div>
                    <strong style="color:var(--navy-900);">${esc(m.title)} — ${m.percentage}%</strong>
                    <div class="small-note">
                      ${new Date(m.submittedAt).toLocaleDateString()} • ${m.score}/${m.maxScore} •
                      <span style="color:${m.syncStatus === 'synced' ? 'var(--success-text)' : 'var(--warning-text)'};font-weight:700;">
                        ${m.syncStatus === 'synced' ? 'Synced' : 'Local Pending'}
                      </span>
                    </div>
                  </div>
                  <button type="button" class="btn btn-secondary btn-sm" data-open-report="${esc(m.id || m.attemptId)}">Report</button>
                </div>
              `).join('')}
            </div>
          ` : '<p class="small-note">No exams completed yet.</p>'}
        </div>
      </div>
    `;

    container.querySelector('#perf-back-btn').addEventListener('click', () => global.ARApp.navigate('dashboard'));
    container.querySelectorAll('[data-open-report]').forEach((btn) => {
      btn.addEventListener('click', () => global.ARApp.navigate('results', { reportId: btn.getAttribute('data-open-report') }));
    });
    container.querySelectorAll('[data-revise-ch]').forEach((btn) => {
      btn.addEventListener('click', () => global.ARApp.navigate('chapter', { chapterId: btn.getAttribute('data-revise-ch'), tab: 'revision' }));
    });
  }

  function renderSingleExamReport(container, report, allMocks, subjects, mistakes, settings) {
    const esc = global.ARAnalytics.escapeHtml;
    const analysis = global.ARAnalytics.analyzeMockTest(report, subjects, mistakes, settings.excessiveTimeThresholdSec || 105);
    const targetPaceSec = report.totalQuestions > 0 ? Math.round((report.durationSec || 7200) / report.totalQuestions) : 72;
    const isSynced = report.syncStatus === 'synced';
    let reviewFilter = 'all';

    function renderReviewItems(filter) {
      const filtered = (report.items || []).filter((it) => {
        if (filter === 'wrong') return it.selectedIndex !== null && !it.isCorrect;
        if (filter === 'unattempted') return it.selectedIndex === null;
        if (filter === 'marked') return it.markedReview;
        return true;
      });
      if (filtered.length === 0) return '<p class="small-note">No questions match this filter.</p>';
      return filtered.slice(0, 100).map((it) => {
        const q = it.questionSnapshot || {};
        const statusBadge = it.selectedIndex === null
          ? '<span class="badge badge-neutral">Unattempted</span>'
          : (it.isCorrect ? '<span class="badge badge-success">Correct</span>' : '<span class="badge badge-danger">Incorrect</span>');
        return `
          <div class="card card-compact" style="margin-bottom:10px;">
            <div class="row-wrap" style="justify-content:space-between;margin-bottom:8px;">
              <div class="row-wrap" style="gap:6px;">
                <span class="badge badge-navy">Q${it.number}</span>
                ${statusBadge}
                <span class="badge badge-neutral">${it.timeSpentSec || 0}s</span>
              </div>
              <span class="small-note">${esc(it.topic || '')}</span>
            </div>
            <div style="font-weight:700;color:var(--navy-900);margin-bottom:8px;">${esc(q.question || '')}</div>
            <div class="small-note">
              Your answer: <strong>${it.selectedIndex !== null ? `${LETTERS[it.selectedIndex]}. ${esc(q.options?.[it.selectedIndex] || '')}` : 'Not answered'}</strong><br>
              Correct answer: <strong style="color:var(--success-text);">${LETTERS[it.correctIndex]}. ${esc(q.options?.[it.correctIndex] || '')}</strong>
            </div>
            <p class="small-note" style="margin:8px 0 0;color:var(--text-secondary);">${esc(q.explanation || '')}</p>
          </div>
        `;
      }).join('');
    }

    container.innerHTML = `
      <div class="page-header">
        <div>
          <div class="row-wrap" style="gap:8px;margin-bottom:6px;">
            <span class="badge badge-sky">Examination Report</span>
            <span class="badge ${isSynced ? 'badge-success' : 'badge-warning'}">
              ${isSynced ? 'Synced to Cloud' : 'Saved Locally (Pending Sync)'}
            </span>
          </div>
          <h1 class="page-title">${esc(report.title)}</h1>
          <p class="page-subtitle">Completed ${new Date(report.submittedAt).toLocaleString()} ${report.autoSubmitted ? '(Auto-submitted)' : ''}</p>
        </div>
        <div class="row-wrap">
          <button type="button" class="btn btn-secondary btn-sm" id="rep-all-perf">&larr; All Performance</button>
          <button type="button" class="btn btn-primary btn-sm" id="rep-mistakes-btn">Mistake Notebook</button>
        </div>
      </div>

      <section class="card card-navy" style="margin-bottom:20px;">
        <div class="grid-4">
          <div>
            <div class="small-note" style="color:var(--sky-200);">Marks</div>
            <div style="font-size:2rem;font-weight:800;">${report.score} / ${report.maxScore}</div>
            <div class="small-note" style="color:var(--sky-100);">${report.percentage}% Score</div>
          </div>
          <div>
            <div class="small-note" style="color:var(--sky-200);">Accuracy</div>
            <div style="font-size:2rem;font-weight:800;">${report.accuracy}%</div>
            <div class="small-note" style="color:var(--sky-100);">${report.correctCount} right, ${report.incorrectCount} wrong</div>
          </div>
          <div>
            <div class="small-note" style="color:var(--sky-200);">Unattempted</div>
            <div style="font-size:2rem;font-weight:800;">${report.unattemptedCount}</div>
            <div class="small-note" style="color:var(--sky-100);">of ${report.totalQuestions} questions</div>
          </div>
          <div>
            <div class="small-note" style="color:var(--sky-200);">Time Used</div>
            <div style="font-size:2rem;font-weight:800;">${global.ARTimer.formatHumanDuration(report.timeUsedSec)}</div>
            <div class="small-note" style="color:var(--sky-100);">Avg ${report.avgTimePerQuestionSec}s / Q (target ~${targetPaceSec}s)</div>
          </div>
        </div>
      </section>

      <div class="grid-2" style="margin-bottom:20px;">
        <div class="card">
          <h2 class="section-heading">Subject-wise Analysis</h2>
          ${global.ARAnalytics.renderBarList(analysis.subjectResults, 'percentage', 'name')}
        </div>
        <div class="card card-sky">
          <h2 class="section-heading">Recommendations</h2>
          <ul class="concept-list" style="margin-top:0;">
            ${analysis.recommendations.map((r) => `<li>${esc(r)}</li>`).join('')}
          </ul>
        </div>
      </div>

      <div class="card" style="margin-bottom:20px;">
        <h2 class="section-heading">Chapter-wise Breakdown</h2>
        ${global.ARAnalytics.renderBarList(analysis.chapterResults, 'accuracy', 'title')}
      </div>

      <div class="card">
        <div class="row-wrap" style="justify-content:space-between;margin-bottom:14px;">
          <h2 class="section-heading" style="margin:0;">Question Review &amp; Explanations</h2>
          <div class="row-wrap" style="gap:6px;">
            <button type="button" class="filter-chip active" data-rev-filter="all">All (${report.totalQuestions})</button>
            <button type="button" class="filter-chip" data-rev-filter="wrong">Incorrect (${report.incorrectCount})</button>
            <button type="button" class="filter-chip" data-rev-filter="unattempted">Unattempted (${report.unattemptedCount})</button>
            <button type="button" class="filter-chip" data-rev-filter="marked">Marked</button>
          </div>
        </div>
        <div id="rep-review-list">${renderReviewItems(reviewFilter)}</div>
      </div>
    `;

    container.querySelector('#rep-all-perf').addEventListener('click', () => global.ARApp.navigate('performance'));
    container.querySelector('#rep-mistakes-btn').addEventListener('click', () => global.ARApp.navigate('mistakes'));
    const listEl = container.querySelector('#rep-review-list');
    container.querySelectorAll('[data-rev-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        container.querySelectorAll('[data-rev-filter]').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        reviewFilter = btn.getAttribute('data-rev-filter');
        listEl.innerHTML = renderReviewItems(reviewFilter);
      });
    });
  }

  global.ARResults = { renderResultsOrPerformance };
})(window);
