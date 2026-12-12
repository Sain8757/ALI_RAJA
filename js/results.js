/* =========================================================
   ALI RAJA | results.js
   Mock Exam Result Dashboard, Rule-Based Weak-Chapter
   Detection, Chapter Test History, and Performance View.
   ========================================================= */

(function (global) {
  'use strict';

  const LETTERS = ['A', 'B', 'C', 'D'];

  async function renderResultsOrPerformance(container, options = {}) {
    const [settings, subjects, questions, attempts, mockExams, mistakes, studyLogs, chapterStates, chapterTests] = await Promise.all([
      global.ARStorage.getSettings(),
      global.ARStorage.getSubjects(),
      global.ARStorage.getQuestions(),
      global.ARStorage.getAllAttempts(),
      global.ARStorage.getAllMockResults(),
      global.ARStorage.getAllMistakes(),
      global.ARStorage.getAllStudyLogs(),
      global.ARStorage.getAllChapterStates(),
      global.ARStorage.getChapterTestResults()
    ]);

    const esc = global.ARAnalytics.escapeHtml;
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

    const selectedReport = options.reportId
      ? mockExams.find((m) => m.id === options.reportId)
      : (options.mode === 'results' ? mockExams[0] : null);

    if (selectedReport) {
      renderSingleMockReport(container, selectedReport, mockExams, subjects, mistakes, settings);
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
          <h1 class="page-title">My Performance &amp; Analytics</h1>
          <p class="page-subtitle">Track completion across all 110 chapters, chapter test scores, mock trends, and weak chapters.</p>
        </div>
        <button type="button" class="btn btn-secondary btn-sm" id="perf-back-btn">&larr; Dashboard</button>
      </div>

      <div class="grid-4" style="margin-bottom:20px;">
        <div class="stat-tile">
          <div class="stat-label">Overall Prep</div>
          <div class="stat-val">${summary.overallPrepPct}%</div>
          <div class="stat-hint">${summary.chaptersCompleted}/${summary.totalChapters} chapters done</div>
        </div>
        <div class="stat-tile">
          <div class="stat-label">Questions Practiced</div>
          <div class="stat-val">${summary.totalQuestionsPracticed}</div>
          <div class="stat-hint">${summary.averageAccuracy}% avg accuracy</div>
        </div>
        <div class="stat-tile">
          <div class="stat-label">Tests Completed</div>
          <div class="stat-val">${mockExams.length} / ${chapterTests.length}</div>
          <div class="stat-hint">Mocks / Chapter Tests</div>
        </div>
        <div class="stat-tile">
          <div class="stat-label">Study Time</div>
          <div class="stat-val">${global.ARTimer.formatHumanDuration(summary.totalStudyMinutes * 60)}</div>
          <div class="stat-hint">${summary.streak} day streak</div>
        </div>
      </div>

      <div class="grid-2" style="margin-bottom:20px;">
        <div class="card">
          <h2 class="section-heading">Accuracy Across 10 Independent Sections</h2>
          ${summary.totalQuestionsPracticed > 0
            ? global.ARAnalytics.renderBarList(subChartItems, 'percentage', 'name')
            : '<p class="small-note">Practice a few questions, take a chapter test, or finish a mock exam to see accuracy bars.</p>'}
        </div>

        <div class="card">
          <h2 class="section-heading">Mock Test Progress Over Time</h2>
          ${global.ARAnalytics.renderMockTrendSvg(mockExams)}
        </div>
      </div>

      <div class="grid-2" style="margin-bottom:20px;">
        <div class="card card-sky">
          <h2 class="section-heading">
            <span>Automatic Weak Chapter Detection</span>
            <span class="badge badge-sky">Rule-Based</span>
          </h2>
          ${weakChapters.length > 0 ? `
            <p class="small-note" style="margin-top:0;">Chapters below 70% accuracy (note: exam weightage is verified separately via previous-year papers in Admin):</p>
            <div class="stack" style="gap:10px;">
              ${weakChapters.slice(0, 6).map((ch) => `
                <div class="card card-compact" style="display:flex;justify-content:space-between;align-items:center;gap:10px;">
                  <div>
                    <strong style="color:var(--navy-900);">${esc(ch.title)}</strong>
                    <div class="small-note">${esc(ch.subjectName)} • Accuracy: ${ch.accuracy}% (${ch.correctCount}/${ch.attemptsCount})</div>
                  </div>
                  <button type="button" class="btn btn-primary btn-sm" data-revise-ch="${esc(ch.id)}">Open Chapter</button>
                </div>
              `).join('')}
            </div>
          ` : `
            <p class="small-note" style="margin:0;">
              ${summary.totalQuestionsPracticed === 0
                ? 'Start practicing chapters or taking chapter tests to identify weak chapters automatically.'
                : 'No weak chapters detected below 70% accuracy yet! Keep practicing across all 10 sections.'}
            </p>
          `}
        </div>

        <div class="card">
          <h2 class="section-heading">Mock &amp; Chapter Test History</h2>
          ${mockExams.length > 0 ? `
            <div class="stack" style="gap:10px;margin-bottom:14px;">
              ${mockExams.slice(0, 4).map((m, idx) => `
                <div class="card card-compact" style="display:flex;justify-content:space-between;align-items:center;gap:10px;">
                  <div>
                    <strong style="color:var(--navy-900);">Mock #${mockExams.length - idx} — ${m.percentage}%</strong>
                    <div class="small-note">${new Date(m.submittedAt).toLocaleDateString()} • Score ${m.score}/${m.maxScore}</div>
                  </div>
                  <button type="button" class="btn btn-secondary btn-sm" data-open-report="${esc(m.id)}">Full Report</button>
                </div>
              `).join('')}
            </div>
          ` : '<p class="small-note">No Full Mock Examinations completed yet.</p>'}

          ${chapterTests.length > 0 ? `
            <h3 style="margin:12px 0 8px;font-size:0.95rem;color:var(--navy-900);">Recent Chapter Tests</h3>
            <div class="stack" style="gap:8px;">
              ${chapterTests.slice(0, 5).map((ct) => {
                const chMeta = summary.chapterStats[ct.chapterId];
                return `
                  <div class="card card-compact" style="display:flex;justify-content:space-between;align-items:center;gap:10px;">
                    <div>
                      <strong style="color:var(--navy-900);">${esc(chMeta ? chMeta.title : ct.chapterId)}</strong>
                      <div class="small-note">${ct.correctCount}/${ct.totalQuestions} (${ct.percentage}%) • ${new Date(ct.submittedAt).toLocaleDateString()}</div>
                    </div>
                    <button type="button" class="btn btn-subtle btn-sm" data-revise-ch="${esc(ct.chapterId)}">Review</button>
                  </div>
                `;
              }).join('')}
            </div>
          ` : ''}
        </div>
      </div>

      ${chapterList.length > 0 ? `
        <div class="card">
          <h2 class="section-heading">Chapter-wise Accuracy Breakdown</h2>
          ${global.ARAnalytics.renderBarList(chapterList, 'accuracy', 'title')}
        </div>
      ` : ''}
    `;

    container.querySelector('#perf-back-btn').addEventListener('click', () => global.ARApp.navigate('dashboard'));

    container.querySelectorAll('[data-open-report]').forEach((btn) => {
      btn.addEventListener('click', () => {
        renderResultsOrPerformance(container, { reportId: btn.getAttribute('data-open-report') });
      });
    });

    container.querySelectorAll('[data-revise-ch]').forEach((btn) => {
      btn.addEventListener('click', () => {
        global.ARApp.navigate('chapter', { chapterId: btn.getAttribute('data-revise-ch'), tab: 'revision' });
      });
    });
  }

  function renderSingleMockReport(container, report, allMocks, subjects, mistakes, settings) {
    const esc = global.ARAnalytics.escapeHtml;
    const analysis = global.ARAnalytics.analyzeMockTest(
      report,
      subjects,
      mistakes,
      settings.excessiveTimeThresholdSec || 105
    );

    const targetPaceSec = report.totalQuestions > 0 ? Math.round(report.durationSec / report.totalQuestions) : 72;
    let reviewFilter = 'all';

    function renderReviewItems(filter) {
      const filtered = report.items.filter((it) => {
        if (filter === 'wrong') return it.selectedIndex !== null && !it.isCorrect;
        if (filter === 'unattempted') return it.selectedIndex === null;
        if (filter === 'marked') return it.markedReview;
        return true;
      });
      if (filtered.length === 0) {
        return '<p class="small-note">No questions match this filter.</p>';
      }
      return filtered.slice(0, 100).map((it) => {
        const q = it.questionSnapshot;
        const statusBadge = it.selectedIndex === null
          ? '<span class="badge badge-neutral">Unattempted</span>'
          : (it.isCorrect ? '<span class="badge badge-success">Correct</span>' : '<span class="badge badge-danger">Incorrect</span>');
        return `
          <div class="card card-compact" style="margin-bottom:10px;">
            <div class="row-wrap" style="justify-content:space-between;margin-bottom:8px;">
              <div class="row-wrap" style="gap:6px;">
                <span class="badge badge-navy">Q${it.number}</span>
                ${statusBadge}
                <span class="badge badge-neutral">${it.timeSpentSec}s</span>
              </div>
              <span class="small-note">${esc(it.topic)}</span>
            </div>
            <div style="font-weight:700;color:var(--navy-900);margin-bottom:8px;">${esc(q.question)}</div>
            <div class="small-note">
              Your answer: <strong>${it.selectedIndex !== null ? `${LETTERS[it.selectedIndex]}. ${esc(q.options[it.selectedIndex])}` : 'Not answered'}</strong><br>
              Correct answer: <strong style="color:var(--success-text);">${LETTERS[it.correctIndex]}. ${esc(q.options[it.correctIndex])}</strong>
            </div>
            <p class="small-note" style="margin:8px 0 0;color:var(--text-secondary);">${esc(q.explanation)}</p>
          </div>
        `;
      }).join('');
    }

    container.innerHTML = `
      <div class="page-header">
        <div>
          <span class="badge badge-sky">Mock Examination Report</span>
          <h1 class="page-title" style="margin-top:6px;">${esc(report.title)}</h1>
          <p class="page-subtitle">Completed on ${new Date(report.submittedAt).toLocaleString()} ${report.autoSubmitted ? '(Auto-submitted on timer expiry)' : ''}</p>
        </div>
        <div class="row-wrap">
          <button type="button" class="btn btn-secondary btn-sm" id="rep-all-perf">&larr; All Performance</button>
          <button type="button" class="btn btn-primary btn-sm" id="rep-mistakes-btn">Open Mistake Notebook</button>
        </div>
      </div>

      <section class="card card-navy" style="margin-bottom:20px;">
        <div class="grid-4">
          <div>
            <div class="small-note" style="color:var(--sky-200);">Total Score</div>
            <div style="font-size:2rem;font-weight:800;">${report.score} / ${report.maxScore}</div>
            <div class="small-note" style="color:var(--sky-100);">${report.percentage}% Overall</div>
          </div>
          <div>
            <div class="small-note" style="color:var(--sky-200);">Accuracy</div>
            <div style="font-size:2rem;font-weight:800;">${report.accuracy}%</div>
            <div class="small-note" style="color:var(--sky-100);">${report.correctCount} right, ${report.incorrectCount} wrong</div>
          </div>
          <div>
            <div class="small-note" style="color:var(--sky-200);">Unattempted</div>
            <div style="font-size:2rem;font-weight:800;">${report.unattemptedCount}</div>
            <div class="small-note" style="color:var(--sky-100);">out of ${report.totalQuestions} questions</div>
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
          <h2 class="section-heading">Section-wise Analysis</h2>
          ${global.ARAnalytics.renderBarList(analysis.subjectResults, 'percentage', 'name')}
        </div>

        <div class="card card-sky">
          <h2 class="section-heading">Weak Topic Detection &amp; Recommendations</h2>
          <ul class="concept-list" style="margin-top:0;">
            ${analysis.recommendations.map((r) => `<li>${esc(r)}</li>`).join('')}
          </ul>
          ${analysis.weakChapters.length > 0 ? `
            <div style="margin-top:12px;">
              <strong class="small-note">Recommended Chapters to Revise:</strong>
              <div class="row-wrap" style="margin-top:8px;">
                ${analysis.weakChapters.slice(0, 4).map((ch) => `
                  <button type="button" class="btn btn-primary btn-sm" data-rep-ch="${esc(ch.id)}">
                    Open: ${esc(ch.title)}
                  </button>
                `).join('')}
              </div>
            </div>
          ` : ''}
        </div>
      </div>

      <div class="grid-2" style="margin-bottom:20px;">
        <div class="card">
          <h2 class="section-heading">Chapter-wise Accuracy</h2>
          ${global.ARAnalytics.renderBarList(analysis.chapterResults, 'accuracy', 'title')}
        </div>

        <div class="card">
          <h2 class="section-heading">Time Management &amp; Progress</h2>
          <p class="small-note" style="margin-top:0;">
            Average time per question: <strong>${report.avgTimePerQuestionSec}s</strong> (Target pace: ~${targetPaceSec}s).
            ${analysis.slowQuestions.length > 0
              ? `${analysis.slowQuestions.length} question(s) took &ge; ${settings.excessiveTimeThresholdSec || 105}s.`
              : 'Great pacing—no question took excessive time.'}
          </p>
          ${analysis.slowQuestions.length > 0 ? `
            <div class="row-wrap" style="margin-bottom:14px;">
              ${analysis.slowQuestions.slice(0, 6).map((sq) => `
                <span class="badge badge-warning">Q${sq.number}: ${sq.timeSpentSec}s (${esc(sq.topic)})</span>
              `).join('')}
            </div>
          ` : ''}
          <h3 style="margin:12px 0 8px;font-size:0.96rem;color:var(--navy-900);">Progress Across Mock Tests</h3>
          ${global.ARAnalytics.renderMockTrendSvg(allMocks)}
        </div>
      </div>

      <div class="card">
        <div class="row-wrap" style="justify-content:space-between;margin-bottom:14px;">
          <h2 class="section-heading" style="margin:0;">Question-by-Question Review</h2>
          <div class="row-wrap" style="gap:6px;">
            <button type="button" class="filter-chip active" data-rev-filter="all">All (${report.totalQuestions})</button>
            <button type="button" class="filter-chip" data-rev-filter="wrong">Incorrect (${report.incorrectCount})</button>
            <button type="button" class="filter-chip" data-rev-filter="unattempted">Unattempted (${report.unattemptedCount})</button>
            <button type="button" class="filter-chip" data-rev-filter="marked">Marked</button>
          </div>
        </div>
        <div id="rep-review-list">
          ${renderReviewItems(reviewFilter)}
        </div>
      </div>
    `;

    container.querySelector('#rep-all-perf').addEventListener('click', () => {
      renderResultsOrPerformance(container, { mode: 'performance' });
    });
    container.querySelector('#rep-mistakes-btn').addEventListener('click', () => {
      global.ARApp.navigate('mistakes');
    });
    container.querySelectorAll('[data-rep-ch]').forEach((btn) => {
      btn.addEventListener('click', () => {
        global.ARApp.navigate('chapter', { chapterId: btn.getAttribute('data-rep-ch'), tab: 'practice' });
      });
    });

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
