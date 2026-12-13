/* =========================================================
   ALI RAJA | parent.js
   Protected Parent Portal (role === 'parent' only):
   - Read-only student study reports, exam history, weak subjects/chapters
   - Set daily study targets & mock exam rules
   - Reset student (ali.raja) password (Argon2id)
   - Manage active student sessions
   - Verify chapter syllabus status / PYQ importance & import questions
   ========================================================= */

(function (global) {
  'use strict';

  async function renderParentDashboard(container) {
    if (!global.ARAuth.isParent()) {
      global.ARAuth.renderAuthGate(container, {
        defaultUsername: 'parent',
        onAuthenticated: () => global.ARApp.restartApp()
      });
      return;
    }

    const [settings, subjects, questions, attempts, mockExams, studyLogs, mistakes, chapterStates, chapterTests, dailyChapterExams] = await Promise.all([
      global.ARStorage.getSettings(),
      global.ARStorage.getSubjects(),
      global.ARStorage.getQuestions(),
      global.ARStorage.getAllAttempts(),
      global.ARStorage.getAllMockResults(),
      global.ARStorage.getAllStudyLogs(),
      global.ARStorage.getAllMistakes(),
      global.ARStorage.getAllChapterStates(),
      global.ARStorage.getChapterTestResults(),
      global.ARStorage.getDailyChapterExamResults()
    ]);

    let serverMeta = { sessions: [], studyPlan: null, recentAiLogs: [] };
    if (navigator.onLine) {
      try {
        serverMeta = await global.ARApi.getParentOverview();
      } catch (_err) {}
    }

    const esc = global.ARAnalytics.escapeHtml;
    const summary = global.ARAnalytics.computeDashboardSummary({
      subjects, questions, attempts, mockExams, studyLogs, mistakes, settings, chapterStates, chapterTests, dailyChapterExams
    });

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
        dayLabel: d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }),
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

    container.innerHTML = `
      <div class="page-header">
        <div>
          <span class="badge badge-navy">Parent Monitoring &amp; Control Portal</span>
          <h1 class="page-title" style="margin-top:6px;">${esc(settings.studentName)} — Study Report</h1>
          <p class="page-subtitle">Read-only examination results &amp; live progress monitoring. Last login: ${serverMeta.student?.lastLoginAt ? new Date(serverMeta.student.lastLoginAt).toLocaleString() : '—'}</p>
        </div>
        <div class="row-wrap">
          <button type="button" class="btn btn-secondary btn-sm" id="par-refresh-btn">Refresh</button>
          <button type="button" class="btn btn-danger btn-sm" id="par-logout-btn">Sign Out</button>
        </div>
      </div>

      <div class="grid-4" style="margin-bottom:20px;">
        <div class="stat-tile">
          <div class="stat-label">Syllabus Done</div>
          <div class="stat-val">${summary.chaptersCompleted}/${summary.totalChapters}</div>
          <div class="stat-hint">${summary.overallPrepPct}% overall (5 sections/ch)</div>
        </div>
        <div class="stat-tile">
          <div class="stat-label">Time Spent</div>
          <div class="stat-val">${global.ARTimer.formatHumanDuration(summary.totalStudyMinutes * 60)}</div>
          <div class="stat-hint">Today: ${summary.todayMinutes}m • 7d: ${global.ARTimer.formatHumanDuration(weeklySeconds)}</div>
        </div>
        <div class="stat-tile">
          <div class="stat-label">Questions Attempted</div>
          <div class="stat-val">${summary.totalQuestionsPracticed}</div>
          <div class="stat-hint">${summary.averageAccuracy}% accuracy • 7d: ${weeklyQuestions} Qs</div>
        </div>
        <div class="stat-tile">
          <div class="stat-label">Latest Test</div>
          <div class="stat-val" style="font-size:${summary.latestMock ? '1.12rem' : '1.3rem'};">
            ${summary.latestMock ? `${summary.latestMock.score}/${summary.latestMock.maxScore} (${summary.latestMock.percentage}%)` : '—'}
          </div>
          <div class="stat-hint">${mockExams.length} mocks • ${summary.totalMistakes} pending mistakes</div>
        </div>
      </div>

      <div class="grid-2" style="margin-bottom:20px;">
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

      <div class="grid-2" style="margin-bottom:20px;">
        <div class="card">
          <h2 class="section-heading">Set Daily Study Targets &amp; Mock Config</h2>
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
              <label class="form-label" for="pt-note">Today's Study Focus Note for Ali</label>
              <input id="pt-note" type="text" class="input" maxlength="250" value="${esc(serverMeta.studyPlan?.focusNote || '')}" placeholder="e.g. Complete Linear Equations Notes + 25 Qs">
            </div>
            <div class="form-field">
              <label class="form-label" for="pt-mockq">Mock Questions</label>
              <input id="pt-mockq" type="number" min="10" max="200" class="input" value="${settings.examTotalQuestions}" required>
            </div>
            <div class="form-field">
              <label class="form-label" for="pt-mockmin">Mock Duration (Min)</label>
              <input id="pt-mockmin" type="number" min="10" max="240" class="input" value="${settings.examDurationMinutes}" required>
            </div>
            <div class="form-field form-field-full">
              <button type="submit" class="btn btn-primary" ${!navigator.onLine ? 'disabled' : ''}>Save Daily Targets</button>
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
            <div class="stack" style="gap:8px;">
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
        </div>
      </div>

      <div class="card" style="margin-bottom:20px;">
        <h2 class="section-heading">Mock Examination History (Read-Only)</h2>
        ${mockExams.length > 0 ? `
          <div class="table-wrap">
            <table class="data-table">
              <thead><tr><th>Date</th><th>Title</th><th>Score</th><th>Accuracy</th><th>Time</th></tr></thead>
              <tbody>
                ${mockExams.slice(0, 15).map((m) => `
                  <tr>
                    <td>${new Date(m.submittedAt).toLocaleString()}</td>
                    <td>${esc(m.title)}</td>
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
        <h2 class="section-heading">Syllabus Weightage &amp; Question Bank</h2>
        <p class="small-note" style="margin-top:0;">Configure verified JMI chapter importance (never assumed equal) or export a full backup.</p>
        <div class="row-wrap" style="gap:10px;margin-bottom:14px;">
          <select id="par-imp-ch" class="select" style="max-width:340px;">
            ${subjects.flatMap((s) => (s.chapters || []).map((c) => `<option value="${esc(c.id)}">${esc(s.shortName || s.name)} — ${esc(c.title)} (${esc(c.examImportance || 'unverified')})</option>`)).join('')}
          </select>
          <select id="par-imp-val" class="select" style="max-width:180px;">
            <option value="unverified">Unverified</option>
            <option value="high">High (PYQ)</option>
            <option value="moderate">Moderate (PYQ)</option>
            <option value="low">Low (PYQ)</option>
          </select>
          <button type="button" class="btn btn-primary btn-sm" id="par-imp-save" ${!navigator.onLine ? 'disabled' : ''}>Save Importance</button>
          <button type="button" class="btn btn-secondary btn-sm" id="par-export-backup">Export JSON Backup</button>
        </div>
      </div>
    `;

    container.querySelector('#par-refresh-btn').addEventListener('click', async () => {
      await global.ARStorage.hydrateFromServer();
      renderParentDashboard(container);
    });

    container.querySelector('#par-logout-btn').addEventListener('click', async () => {
      await global.ARAuth.logout();
      global.ARApp.restartApp();
    });

    container.querySelector('#par-targets-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        const res = await global.ARApi.parentAction('set_targets', {
          dailyQuestionGoal: Number(container.querySelector('#pt-qgoal').value),
          dailyMinutesGoal: Number(container.querySelector('#pt-mgoal').value),
          focusNote: container.querySelector('#pt-note').value,
          examTotalQuestions: Number(container.querySelector('#pt-mockq').value),
          examDurationMinutes: Number(container.querySelector('#pt-mockmin').value)
        });
        if (res.settings) await global.ARStorage.saveSettings(res.settings);
        global.ARApp.showToast('Daily targets saved for Ali Raja!', 'success');
        renderParentDashboard(container);
      } catch (err) {
        global.ARApp.showToast(err.message || 'Could not update targets.', 'danger');
      }
    });

    container.querySelector('#par-reset-pw-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const newPassword = container.querySelector('#par-stu-pw').value;
      try {
        await global.ARApi.parentAction('reset_student_password', { newPassword, revokeSessions: true });
        global.ARApp.showToast('Student password reset securely!', 'success');
        renderParentDashboard(container);
      } catch (err) {
        global.ARApp.showToast(err.message || 'Password reset failed.', 'danger');
      }
    });

    container.querySelectorAll('[data-revoke-sess]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        await global.ARApi.parentAction('revoke_session', { sessionId: btn.getAttribute('data-revoke-sess') });
        global.ARApp.showToast('Student session revoked.', 'success');
        renderParentDashboard(container);
      });
    });

    container.querySelector('#par-imp-save')?.addEventListener('click', async () => {
      const chapterId = container.querySelector('#par-imp-ch').value;
      const examImportance = container.querySelector('#par-imp-val').value;
      try {
        await global.ARApi.parentAction('update_chapter_meta', { chapterId, examImportance });
        await global.ARStorage.hydrateFromServer();
        global.ARApp.showToast('Chapter importance updated!', 'success');
        renderParentDashboard(container);
      } catch (err) {
        global.ARApp.showToast(err.message || 'Could not update chapter importance.', 'danger');
      }
    });

    container.querySelector('#par-export-backup')?.addEventListener('click', async () => {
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
  }

  global.ARParent = { renderParentDashboard };
})(window);
