/* =========================================================
   ALI RAJA | parent.js
   PIN-protected Parent Dashboard (salted SHA-256 hash in
   IndexedDB) with weekly report, study time, and analytics.
   ========================================================= */

(function (global) {
  'use strict';

  let unlocked = false;

  async function renderParentDashboard(container) {
    if (!unlocked) {
      await renderPinGate(container);
      return;
    }

    const [settings, subjects, questions, attempts, mockExams, studyLogs, mistakes, authMeta, chapterStates, chapterTests] = await Promise.all([
      global.ARStorage.getSettings(),
      global.ARStorage.getSubjects(),
      global.ARStorage.getQuestions(),
      global.ARStorage.getAllAttempts(),
      global.ARStorage.getAllMockResults(),
      global.ARStorage.getAllStudyLogs(),
      global.ARStorage.getAllMistakes(),
      global.ARStorage.getParentAuthMeta(),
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

    const last7 = [];
    let weeklyQuestions = 0;
    let weeklySeconds = 0;
    let weeklyMocks = 0;
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const key = global.ARStorage.todayKey(d);
      const found = studyLogs.find((l) => l.dateKey === key) || { questionsPracticed: 0, seconds: 0, mockTestsCompleted: 0 };
      weeklyQuestions += found.questionsPracticed || 0;
      weeklySeconds += found.seconds || 0;
      weeklyMocks += found.mockTestsCompleted || 0;
      last7.push({
        dateKey: key,
        dayLabel: d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }),
        questionsPracticed: found.questionsPracticed || 0,
        seconds: found.seconds || 0,
        mockTestsCompleted: found.mockTestsCompleted || 0
      });
    }

    const weakChapters = Object.values(summary.chapterStats)
      .filter((c) => c.attemptsCount > 0 && c.accuracy < 70)
      .sort((a, b) => a.accuracy - b.accuracy);

    const subBarItems = summary.subjectStats.map((s) => ({
      name: s.shortName || s.name,
      percentage: s.accuracy !== null ? s.accuracy : 0
    }));

    container.innerHTML = `
      <div class="page-header">
        <div>
          <span class="badge badge-navy">Parent Monitoring Portal</span>
          <h1 class="page-title" style="margin-top:6px;">${esc(settings.studentName)} — Progress & Weekly Report</h1>
          <p class="page-subtitle">Monitor daily study consistency, 110-chapter completion, mock scores, and weak chapters.</p>
        </div>
        <div class="row-wrap">
          <button type="button" class="btn btn-secondary btn-sm" id="par-lock-btn">Lock Dashboard</button>
          <button type="button" class="btn btn-secondary btn-sm" id="par-back-btn">&larr; Student Home</button>
        </div>
      </div>

      ${authMeta.isDefaultPin ? `
        <div class="notice-banner is-warning" style="margin-bottom:18px;">
          <div>
            <strong>Security Tip:</strong> You are currently using the default setup PIN (<code>2027</code>). Update your PIN below for privacy on shared devices.
            <div class="small-note" style="margin-top:4px;">Note: Local browser PIN protection prevents casual access on this device only; it is not server-side authentication, and local data can be cleared if browser storage is reset.</div>
          </div>
        </div>
      ` : `
        <div class="notice-banner" style="margin-bottom:18px;">
          <span class="small-note">Local PIN protection is active (salted SHA-256 hash stored locally). Export periodic backups in Admin, as clearing browser storage removes local progress.</span>
        </div>
      `}

      <div class="grid-4" style="margin-bottom:20px;">
        <div class="stat-tile">
          <div class="stat-label">Overall Prep Progress</div>
          <div class="stat-val">${summary.overallPrepPct}%</div>
          <div class="stat-hint">${summary.chaptersCompleted}/${summary.totalChapters} chapters completed</div>
        </div>
        <div class="stat-tile">
          <div class="stat-label">Total Study Time</div>
          <div class="stat-val">${global.ARTimer.formatHumanDuration(summary.totalStudyMinutes * 60)}</div>
          <div class="stat-hint">Today: ${summary.todayMinutes}m</div>
        </div>
        <div class="stat-tile">
          <div class="stat-label">Questions Practiced</div>
          <div class="stat-val">${summary.totalQuestionsPracticed}</div>
          <div class="stat-hint">${summary.averageAccuracy}% average accuracy</div>
        </div>
        <div class="stat-tile">
          <div class="stat-label">Latest Mock Score</div>
          <div class="stat-val" style="font-size:${summary.latestMock ? '1.15rem' : '1.3rem'};">
            ${summary.latestMock ? `${summary.latestMock.score}/${summary.latestMock.maxScore} (${summary.latestMock.percentage}%)` : '—'}
          </div>
          <div class="stat-hint">${mockExams.length} mock(s) • ${chapterTests.length} chapter test(s)</div>
        </div>
      </div>

      <div class="grid-2" style="margin-bottom:20px;">
        <div class="card card-sky">
          <div class="row-wrap" style="justify-content:space-between;margin-bottom:10px;">
            <h2 class="section-heading" style="margin:0;">Weekly Summary (Last 7 Days)</h2>
            <button type="button" class="btn btn-primary btn-sm" id="par-export-report">Export Weekly Report</button>
          </div>
          <div class="grid-3" style="gap:10px;margin-bottom:14px;">
            <div class="stat-tile"><div class="stat-label">7-Day Questions</div><div class="stat-val">${weeklyQuestions}</div></div>
            <div class="stat-tile"><div class="stat-label">7-Day Time</div><div class="stat-val">${global.ARTimer.formatHumanDuration(weeklySeconds)}</div></div>
            <div class="stat-tile"><div class="stat-label">Mocks Done</div><div class="stat-val">${weeklyMocks}</div></div>
          </div>

          <div class="table-wrap" style="background:var(--white);">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Questions</th>
                  <th>Time Spent</th>
                  <th>Mocks</th>
                </tr>
              </thead>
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
          <h2 class="section-heading">Section-wise Accuracy (10 Sections)</h2>
          ${summary.totalQuestionsPracticed > 0
            ? global.ARAnalytics.renderBarList(subBarItems, 'percentage', 'name')
            : '<p class="small-note">No practice, chapter test, or mock data recorded yet.</p>'}

          <h3 style="margin:18px 0 8px;font-size:1rem;color:var(--navy-900);">Weak Chapters Needing Revision</h3>
          ${weakChapters.length > 0 ? `
            <ul class="concept-list" style="margin-top:0;">
              ${weakChapters.slice(0, 6).map((c) => `
                <li><strong>${esc(c.title)}</strong> (${esc(c.subjectName)}) — ${c.accuracy}% accuracy</li>
              `).join('')}
            </ul>
          ` : '<p class="small-note">No weak chapters flagged below 70% accuracy yet.</p>'}
        </div>
      </div>

      <div class="grid-2">
        <div class="card">
          <h2 class="section-heading">Mock Test History</h2>
          ${mockExams.length > 0 ? `
            <div class="table-wrap">
              <table class="data-table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Score</th>
                    <th>Accuracy</th>
                    <th>Time</th>
                  </tr>
                </thead>
                <tbody>
                  ${mockExams.slice(0, 10).map((m) => `
                    <tr>
                      <td>${new Date(m.submittedAt).toLocaleDateString()}</td>
                      <td><strong>${m.score}/${m.maxScore} (${m.percentage}%)</strong></td>
                      <td>${m.accuracy}%</td>
                      <td>${global.ARTimer.formatHumanDuration(m.timeUsedSec)}</td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
          ` : '<p class="small-note">No mock examinations completed yet.</p>'}
        </div>

        <div class="card">
          <h2 class="section-heading">Change Parent PIN</h2>
          <form id="par-pin-form" class="stack" style="gap:12px;">
            <div class="form-field">
              <label class="form-label" for="par-cur-pin">Current PIN</label>
              <input id="par-cur-pin" type="password" inputmode="numeric" maxlength="12" class="input" required placeholder="Enter current PIN">
            </div>
            <div class="form-field">
              <label class="form-label" for="par-new-pin">New PIN (4–12 digits)</label>
              <input id="par-new-pin" type="password" inputmode="numeric" minlength="4" maxlength="12" class="input" required placeholder="Choose a new PIN">
            </div>
            <button type="submit" class="btn btn-primary">Update Parent PIN</button>
          </form>
        </div>
      </div>
    `;

    container.querySelector('#par-back-btn').addEventListener('click', () => global.ARApp.navigate('dashboard'));
    container.querySelector('#par-lock-btn').addEventListener('click', () => {
      unlocked = false;
      renderParentDashboard(container);
    });

    container.querySelector('#par-export-report').addEventListener('click', () => {
      const reportText = [
        `ALI RAJA | JMI Class 9 Entrance 2027 — Weekly Parent Report`,
        `Generated: ${new Date().toLocaleString()}`,
        `Overall Prep Progress: ${summary.overallPrepPct}%`,
        `Chapters Completed: ${summary.chaptersCompleted}/${summary.totalChapters}`,
        `Total Questions Practiced: ${summary.totalQuestionsPracticed}`,
        `Average Accuracy: ${summary.averageAccuracy}%`,
        `Current Study Streak: ${summary.streak} day(s)`,
        `Last 7 Days: ${weeklyQuestions} questions, ${global.ARTimer.formatHumanDuration(weeklySeconds)} study time, ${weeklyMocks} mock(s)`,
        `Latest Mock: ${summary.latestMock ? `${summary.latestMock.score}/${summary.latestMock.maxScore} (${summary.latestMock.percentage}%)` : 'None yet'}`,
        ``,
        `Section Accuracy:`,
        ...summary.subjectStats.map((s) => `- ${s.name}: ${s.accuracy !== null ? s.accuracy + '%' : 'Not practiced'}`),
        ``,
        `Weak Chapters (<70% accuracy):`,
        ...(weakChapters.length ? weakChapters.map((c) => `- ${c.title} (${c.accuracy}%)`) : ['- None flagged'])
      ].join('\n');

      const blob = new Blob([reportText], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `ali-raja-weekly-report-${global.ARStorage.todayKey()}.txt`;
      a.click();
      URL.revokeObjectURL(url);
      global.ARApp.showToast('Weekly report downloaded.', 'success');
    });

    container.querySelector('#par-pin-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const cur = container.querySelector('#par-cur-pin').value.trim();
      const next = container.querySelector('#par-new-pin').value.trim();
      if (!/^\d{4,12}$/.test(next)) {
        global.ARApp.showToast('New PIN must be 4 to 12 digits.', 'warning');
        return;
      }
      const valid = await global.ARStorage.verifyParentPin(cur);
      if (!valid) {
        global.ARApp.showToast('Current PIN is incorrect.', 'danger');
        return;
      }
      await global.ARStorage.changeParentPin(next);
      global.ARApp.showToast('Parent PIN updated securely.', 'success');
      renderParentDashboard(container);
    });
  }

  async function renderPinGate(container) {
    const authMeta = await global.ARStorage.getParentAuthMeta();
    container.innerHTML = `
      <div class="question-shell" style="max-width:460px;margin-top:24px;">
        <div class="card">
          <div style="text-align:center;margin-bottom:18px;">
            <span class="badge badge-navy">Parent Access</span>
            <h1 class="page-title" style="margin-top:10px;">Enter Parent PIN</h1>
            <p class="page-subtitle">
              ${authMeta.isDefaultPin
                ? 'Initial setup PIN is <strong>2027</strong> (you can change it right after unlocking).'
                : 'Enter your Parent Dashboard PIN to view progress and weekly reports.'}
            </p>
          </div>

          <form id="pin-unlock-form" class="stack">
            <div class="form-field">
              <label class="form-label" for="pin-input">PIN Code</label>
              <input id="pin-input" type="password" inputmode="numeric" maxlength="12" class="input" autocomplete="off" required placeholder="Enter PIN">
            </div>
            <div id="pin-error" class="small-note hidden" style="color:var(--danger-text);font-weight:700;"></div>
            <button type="submit" class="btn btn-primary btn-lg">Unlock Parent Dashboard</button>
            <button type="button" class="btn btn-secondary" id="pin-cancel-btn">Back to Student Dashboard</button>
          </form>

          <p class="small-note" style="margin:16px 0 0;text-align:center;">
            Local PIN protection uses a salted SHA-256 hash stored on this device as a privacy guard (not server-side authentication).
          </p>
        </div>
      </div>
    `;

    container.querySelector('#pin-cancel-btn').addEventListener('click', () => global.ARApp.navigate('dashboard'));
    container.querySelector('#pin-unlock-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const pinVal = container.querySelector('#pin-input').value.trim();
      const errEl = container.querySelector('#pin-error');
      const ok = await global.ARStorage.verifyParentPin(pinVal);
      if (ok) {
        unlocked = true;
        renderParentDashboard(container);
      } else {
        errEl.textContent = 'Incorrect PIN. Please try again.';
        errEl.classList.remove('hidden');
      }
    });
  }

  global.ARParent = { renderParentDashboard };
})(window);
