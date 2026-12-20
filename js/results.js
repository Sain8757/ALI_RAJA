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
          <div class="row-wrap" style="justify-content:space-between;margin-bottom:10px;gap:8px;">
            <h2 class="section-heading" style="margin:0;">All Examination History (${allExams.length})</h2>
            <div class="row-wrap" style="gap:6px;">
              <button type="button" class="filter-chip active" data-perf-hf="all">All</button>
              <button type="button" class="filter-chip" data-perf-hf="mock_exam">Mocks (${mockExams.length})</button>
              <button type="button" class="filter-chip" data-perf-hf="daily_chapter">Daily 100Q (${dailyChapterExams.length})</button>
              <button type="button" class="filter-chip" data-perf-hf="chapter_test">Chapter Tests (${chapterTests.length})</button>
            </div>
          </div>
          <div id="perf-history-list"></div>
        </div>
      </div>
    `;

    let perfHistoryFilter = 'all';
    function drawPerfHistory() {
      const host = container.querySelector('#perf-history-list');
      if (!host) return;
      const list = allExams.filter((m) => perfHistoryFilter === 'all' || (m.examType || 'chapter_test') === perfHistoryFilter);
      if (list.length === 0) {
        host.innerHTML = '<p class="small-note" style="margin:0;">No exams completed in this category yet.</p>';
        return;
      }
      host.innerHTML = `
        <div class="stack" style="gap:10px;">
          ${list.slice(0, 20).map((m) => `
            <div class="card card-compact" style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
              <div>
                <strong style="color:var(--navy-900);">${esc(m.title)} — ${m.percentage}%</strong>
                <div class="small-note">
                  ${new Date(m.submittedAt).toLocaleString()} • ${m.correctCount ?? m.score}/${m.totalQuestions ?? m.maxScore} • ${global.ARTimer.formatHumanDuration(m.timeUsedSec || 0)} •
                  <span style="color:${m.syncStatus === 'synced' ? 'var(--success-text)' : 'var(--warning-text)'};font-weight:700;">
                    ${m.syncStatus === 'synced' ? 'Synced' : 'Local Pending'}
                  </span>
                </div>
              </div>
              <div class="row-wrap" style="gap:6px;">
                <button type="button" class="btn btn-secondary btn-sm" data-open-report="${esc(m.id || m.attemptId)}">Report</button>
                <button type="button" class="btn btn-primary btn-sm" data-retake-report="${esc(m.id || m.attemptId)}">Retake</button>
              </div>
            </div>
          `).join('')}
        </div>
      `;
      host.querySelectorAll('[data-open-report]').forEach((btn) => {
        btn.addEventListener('click', () => global.ARApp.navigate('results', { reportId: btn.getAttribute('data-open-report') }));
      });
      host.querySelectorAll('[data-retake-report]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const eid = btn.getAttribute('data-retake-report');
          const target = allExams.find((x) => (x.id === eid || x.attemptId === eid));
          if (!target) return;
          btn.disabled = true;
          btn.textContent = 'Starting...';
          try {
            await global.ARExamination.launchRetakeExam(container, target);
          } catch (err) {
            global.ARApp.showToast(err.message || 'Could not retake this test.', 'danger');
            btn.disabled = false;
            btn.textContent = 'Retake';
          }
        });
      });
    }
    drawPerfHistory();

    container.querySelectorAll('[data-perf-hf]').forEach((btn) => {
      btn.addEventListener('click', () => {
        perfHistoryFilter = btn.getAttribute('data-perf-hf') || 'all';
        container.querySelectorAll('[data-perf-hf]').forEach((b) => b.classList.toggle('active', b === btn));
        drawPerfHistory();
      });
    });

    container.querySelector('#perf-back-btn').addEventListener('click', () => global.ARApp.navigate('dashboard'));
    container.querySelectorAll('[data-revise-ch]').forEach((btn) => {
      btn.addEventListener('click', () => global.ARApp.navigate('chapter', { chapterId: btn.getAttribute('data-revise-ch'), tab: 'revision' }));
    });
  }

  function renderSingleExamReport(container, report, allMocks, subjects, mistakes, settings) {
    const esc = global.ARAnalytics.escapeHtml;
    const analysis = global.ARAnalytics.analyzeMockTest(report, subjects, mistakes, settings.excessiveTimeThresholdSec || 105);
    const targetPaceSec = report.totalQuestions > 0 ? Math.round((report.durationSec || (report.totalQuestions * 70)) / report.totalQuestions) : 70;
    const isSynced = report.syncStatus === 'synced';
    let reviewFilter = 'all';

    // Difficulty & 70s/Q Time-Management Breakdown
    const diffOrder = ['Easy', 'Moderate', 'Hard'];
    const diffMap = {
      Easy: { label: 'Easy', total: 0, attempted: 0, correct: 0, timeSec: 0 },
      Moderate: { label: 'Moderate', total: 0, attempted: 0, correct: 0, timeSec: 0 },
      Hard: { label: 'Hard', total: 0, attempted: 0, correct: 0, timeSec: 0 }
    };
    let over70Count = 0;
    (report.items || []).forEach((it) => {
      const rawDiff = (it.difficulty || it.questionSnapshot?.difficulty || 'Moderate').trim();
      const key = diffMap[rawDiff] ? rawDiff : 'Moderate';
      diffMap[key].total += 1;
      const spent = Number(it.timeSpentSec || 0);
      diffMap[key].timeSec += spent;
      if (spent > 70) over70Count += 1;
      if (it.selectedIndex !== null && it.selectedIndex !== undefined) {
        diffMap[key].attempted += 1;
        if (it.isCorrect) diffMap[key].correct += 1;
      }
    });
    const diffRowsHtml = diffOrder.map((k) => {
      const d = diffMap[k];
      const acc = d.attempted > 0 ? Math.round((d.correct / d.attempted) * 100) : 0;
      const avgSec = d.total > 0 ? Math.round(d.timeSec / d.total) : 0;
      const cls = k === 'Easy' ? 'badge-success' : (k === 'Hard' ? 'badge-danger' : 'badge-sky');
      return `
        <div class="diff-stat-card">
          <div class="row-wrap" style="justify-content:space-between;margin-bottom:6px;">
            <span class="badge ${cls}">${k}</span>
            <strong style="color:var(--navy-900);">${d.attempted ? `${acc}% acc` : '—'}</strong>
          </div>
          <div class="small-note">${d.correct}/${d.total} correct • ${d.attempted} attempted</div>
          <div class="small-note" style="margin-top:4px;color:${avgSec > 70 ? 'var(--danger-text)' : 'var(--teal-700)'};">
            Avg pace: <strong>${avgSec}s / Q</strong> ${avgSec > 70 ? '(over 70s limit)' : '(within 70s)'}
          </div>
        </div>
      `;
    }).join('');

    // Negative Marking & Guessing Analyzer (Post-Test Coach)
    const negApplied = Boolean(report.negativeMarkingApplied ?? report.negativeMarking);
    const negVal = Number(report.negativeMarkValue || settings.negativeMarkValue || 0.25);
    const marksPerQ = Number(report.marksPerQuestion || settings.marksPerQuestion || 1);
    const positiveMarks = Math.round((Number(report.correctCount || 0) * marksPerQ) * 100) / 100;
    const actualNegDeduction = negApplied
      ? Math.round((Number(report.incorrectCount || 0) * negVal) * 100) / 100
      : 0;
    const jmiSimDeduction = Math.round((Number(report.incorrectCount || 0) * 0.25) * 100) / 100;
    const fastWrongGuesses = (report.items || []).filter((it) => it.selectedIndex !== null && !it.isCorrect && Number(it.timeSpentSec || 0) > 0 && Number(it.timeSpentSec || 0) < 15).length;

    const validChapterIds = new Set((subjects || []).flatMap((s) => (s.chapters || []).map((c) => c.id)));
    const wrongTopicLoss = new Map();
    (report.items || []).forEach((it) => {
      if (it.selectedIndex !== null && !it.isCorrect) {
        const rawChId = it.chapter || it.questionSnapshot?.chapter || '';
        const chId = validChapterIds.has(rawChId) ? rawChId : '';
        const topic = it.topic || it.questionSnapshot?.topic || 'Core Concept';
        const key = `${chId}::${topic}`;
        const cur = wrongTopicLoss.get(key) || { chapterId: chId, topic, missed: 0 };
        cur.missed += 1;
        wrongTopicLoss.set(key, cur);
      }
    });
    const topGainTopics = [...wrongTopicLoss.values()].sort((a, b) => b.missed - a.missed).slice(0, 3);

    let showAllReview = false;
    function renderReviewItems(filter) {
      const filtered = (report.items || []).filter((it) => {
        if (filter === 'wrong') return it.selectedIndex !== null && !it.isCorrect;
        if (filter === 'unattempted') return it.selectedIndex === null;
        if (filter === 'marked') return it.markedReview;
        return true;
      });
      if (filtered.length === 0) return '<p class="small-note">No questions match this filter.</p>';
      const visible = showAllReview ? filtered : filtered.slice(0, 100);
      const cardsHtml = visible.map((it) => {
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
      const moreHtml = (!showAllReview && filtered.length > 100)
        ? `<div style="text-align:center;margin-top:10px;"><button type="button" class="btn btn-secondary btn-sm" id="rep-show-all-rev">Show All ${filtered.length} Questions</button></div>`
        : '';
      return cardsHtml + moreHtml;
    }

    const retryableWrongCount = Array.isArray(report.items)
      ? report.items.filter((it) => it && !it.isCorrect).length
      : (Number(report.incorrectCount || 0) + Number(report.unattemptedCount || 0));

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
          ${retryableWrongCount > 0 && Array.isArray(report.items) && report.items.length > 0 ? `
            <button type="button" class="btn btn-warning btn-sm" id="rep-retry-wrong-btn">Retry ${retryableWrongCount} Wrong (70s/Q)</button>
          ` : ''}
          <button type="button" class="btn btn-sky btn-sm" id="rep-retake-btn">Retake This Exam</button>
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

      <div class="card card-sky" style="margin-bottom:20px;">
        <div class="row-wrap" style="justify-content:space-between;align-items:center;margin-bottom:10px;gap:8px;">
          <h2 class="section-heading" style="margin:0;">Post-Test Coach: Negative Marking &amp; Quick-Gain</h2>
          <span class="badge ${fastWrongGuesses > 3 ? 'badge-warning' : 'badge-sky'}">
            ${fastWrongGuesses} Fast Guesses (&lt;15s)
          </span>
        </div>
        <div class="grid-3" style="gap:10px;margin-bottom:12px;">
          <div class="stat-tile">
            <div class="stat-label">Positive Earned</div>
            <div class="stat-val" style="color:var(--success-text);">+${positiveMarks}</div>
            <div class="stat-hint">${report.correctCount} correct Qs</div>
          </div>
          <div class="stat-tile">
            <div class="stat-label">${negApplied ? 'Negative Penalty' : 'JMI -0.25 Simulation'}</div>
            <div class="stat-val" style="color:var(--danger-text);">-${negApplied ? actualNegDeduction : jmiSimDeduction}</div>
            <div class="stat-hint">${report.incorrectCount} wrong answers</div>
          </div>
          <div class="stat-tile">
            <div class="stat-label">Potential Score Boost</div>
            <div class="stat-val">+${Math.round(Number(report.incorrectCount || 0) * marksPerQ)}</div>
            <div class="stat-hint">Marks recoverable by fixing mistakes</div>
          </div>
        </div>
        ${topGainTopics.length > 0 ? `
          <div class="small-note" style="font-weight:700;color:var(--navy-900);margin-bottom:6px;">Top Topics to Fix First:</div>
          <div class="row-wrap" style="gap:8px;">
            ${topGainTopics.map((t) => (t.chapterId ? `
              <button type="button" class="btn btn-secondary btn-sm" data-coach-ch="${esc(t.chapterId)}">
                ${esc(t.topic)} (-${t.missed} Qs) &rarr;
              </button>
            ` : `
              <span class="badge badge-warning">${esc(t.topic)} (-${t.missed} Qs)</span>
            `)).join('')}
          </div>
        ` : '<div class="small-note">Zero wrong answers — solid precision!</div>'}
      </div>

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

      <div class="card" style="margin-bottom:20px;">
        <div class="row-wrap" style="justify-content:space-between;margin-bottom:12px;">
          <h2 class="section-heading" style="margin:0;">Difficulty &amp; Time-Management Analysis (70s/Q Limit)</h2>
          <span class="badge ${over70Count > 0 ? 'badge-warning' : 'badge-success'}">
            ${over70Count} Qs &gt; 70s
          </span>
        </div>
        <div class="diff-stats-grid">
          ${diffRowsHtml}
        </div>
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
    container.querySelectorAll('[data-coach-ch]').forEach((btn) => {
      btn.addEventListener('click', () => global.ARApp.navigate('chapter', { chapterId: btn.getAttribute('data-coach-ch'), tab: 'revision' }));
    });
    container.querySelector('#rep-retry-wrong-btn')?.addEventListener('click', async () => {
      const btn = container.querySelector('#rep-retry-wrong-btn');
      const orig = btn.textContent;
      btn.disabled = true;
      btn.textContent = 'Starting Wrong Retry...';
      try {
        await global.ARExamination.launchWrongRetryExam(container, report);
      } catch (err) {
        global.ARApp.showToast(err.message || 'Could not start wrong retry.', 'danger');
        btn.disabled = false;
        btn.textContent = orig;
      }
    });
    container.querySelector('#rep-retake-btn')?.addEventListener('click', async () => {
      const btn = container.querySelector('#rep-retake-btn');
      btn.disabled = true;
      btn.textContent = 'Starting Retake...';
      try {
        await global.ARExamination.launchRetakeExam(container, report);
      } catch (err) {
        global.ARApp.showToast(err.message || 'Could not retake this exam.', 'danger');
        btn.disabled = false;
        btn.textContent = 'Retake This Exam';
      }
    });
    const listEl = container.querySelector('#rep-review-list');
    function bindShowAllReviewBtn() {
      listEl?.querySelector('#rep-show-all-rev')?.addEventListener('click', () => {
        showAllReview = true;
        listEl.innerHTML = renderReviewItems(reviewFilter);
      });
    }
    bindShowAllReviewBtn();
    container.querySelectorAll('[data-rev-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        container.querySelectorAll('[data-rev-filter]').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        reviewFilter = btn.getAttribute('data-rev-filter');
        showAllReview = false;
        listEl.innerHTML = renderReviewItems(reviewFilter);
        bindShowAllReviewBtn();
      });
    });
  }

  global.ARResults = { renderResultsOrPerformance };
})(window);
