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

    let serverMeta = { sessions: [], studyPlan: null, recentAiLogs: [], geminiKeys: [], envGeminiKeyConfigured: false };
    if (navigator.onLine) {
      try {
        serverMeta = await global.ARApi.getParentOverview();
      } catch (_err) {}
    }

    const allChapterEntries = subjects.flatMap((s) => (s.chapters || []).map((c) => ({
      ...c,
      subjectName: s.shortName || s.name
    })));
    const selectedMediaChapterId = global._parentMediaChapterId && allChapterEntries.some((c) => c.id === global._parentMediaChapterId)
      ? global._parentMediaChapterId
      : (allChapterEntries[0]?.id || '');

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

      <div class="card" style="margin-bottom:20px;">
        <h2 class="section-heading">Chapter Videos (YouTube) &amp; NCERT Book PDF Manager</h2>
        <p class="small-note" style="margin-top:0;">
          Add up to <strong>3 YouTube video links</strong> per chapter (student can only watch videos inside chapters where you add links) and upload the chapter’s <strong>NCERT PDF</strong>.
        </p>

        <div class="form-field" style="margin-bottom:16px;">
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

        <div class="grid-2" style="align-items:start;">
          <form id="par-videos-form" class="card card-sky stack" style="gap:10px;">
            <div class="row-wrap" style="justify-content:space-between;">
              <strong style="color:var(--navy-900);">YouTube Videos (Max 3)</strong>
              <span class="badge badge-navy" id="par-vid-count-badge">0 / 3</span>
            </div>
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
          </div>
        </div>
      </div>

      <div class="card" style="margin-bottom:20px;">
        <div class="row-wrap" style="justify-content:space-between;margin-bottom:10px;">
          <div>
            <h2 class="section-heading" style="margin:0;">Gemini AI API Keys (Auto-Fallback Pool)</h2>
            <p class="small-note" style="margin:4px 0 0;">
              Add multiple Gemini API keys. When one key hits its quota/rate limit, the app automatically switches to the next active key.
            </p>
          </div>
          <span class="badge badge-sky">
            ${(serverMeta.geminiKeys || []).length} Saved${serverMeta.envGeminiKeyConfigured ? ' + Server Default' : ''}
          </span>
        </div>

        <form id="par-gemini-add-form" class="form-grid" style="margin-bottom:16px;">
          <div class="form-field">
            <label class="form-label" for="par-gem-label">Key Label (Optional)</label>
            <input id="par-gem-label" type="text" class="input" maxlength="60" placeholder="e.g. Backup Key 1">
          </div>
          <div class="form-field">
            <label class="form-label" for="par-gem-keys">Gemini API Key(s) — one or multiple lines</label>
            <textarea id="par-gem-keys" class="textarea" style="min-height:48px;" placeholder="AIzaSy... (paste 1 key or multiple keys separated by new lines)" required></textarea>
          </div>
          <div class="form-field form-field-full row-wrap" style="justify-content:space-between;">
            <button type="button" class="btn btn-secondary btn-sm" id="par-gem-reset-cd" ${(serverMeta.geminiKeys || []).length === 0 || !navigator.onLine ? 'disabled' : ''}>
              Reset Cooldowns
            </button>
            <button type="submit" class="btn btn-primary btn-sm" ${!navigator.onLine ? 'disabled' : ''}>
              Add Gemini API Key(s)
            </button>
          </div>
        </form>

        ${(serverMeta.geminiKeys || []).length > 0 ? `
          <div class="stack" style="gap:8px;">
            ${serverMeta.geminiKeys.map((k) => {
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
        ` : '<p class="small-note" style="margin:0;">No extra parent Gemini keys added yet. Add backup keys above so AI never stops on quota limits.</p>'}
      </div>

      <div class="card" style="margin-bottom:20px;">
        <h2 class="section-heading">Syllabus Book Cover Photo (A4 Size)</h2>
        <p class="small-note" style="margin-top:0;">
          Change any syllabus book’s cover photo on the student shelf. Any A4 or regular image is automatically fitted to crisp A4 portrait size (210:297) without upload errors.
        </p>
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

    function encodeBytesToBase64(uint8Arr) {
      let binary = '';
      const sliceSize = 8192;
      for (let i = 0; i < uint8Arr.length; i += sliceSize) {
        const slice = uint8Arr.subarray(i, i + sliceSize);
        binary += String.fromCharCode.apply(null, slice);
      }
      return btoa(binary);
    }

    const mediaChapterSelect = container.querySelector('#par-media-ch');
    function syncMediaEditorForChapter(chId) {
      global._parentMediaChapterId = chId;
      const ch = allChapterEntries.find((c) => c.id === chId) || {};
      const vids = Array.isArray(ch.youtubeVideos) ? ch.youtubeVideos.slice(0, 3) : [];
      const countBadge = container.querySelector('#par-vid-count-badge');
      if (countBadge) countBadge.textContent = `${vids.length} / 3`;
      [0, 1, 2].forEach((slot) => {
        const titleEl = container.querySelector(`#par-yt-title-${slot}`);
        const urlEl = container.querySelector(`#par-yt-url-${slot}`);
        if (titleEl) titleEl.value = vids[slot]?.title || '';
        if (urlEl) urlEl.value = vids[slot]?.url || '';
      });

      const pdfBadge = container.querySelector('#par-pdf-status-badge');
      const pdfInfo = container.querySelector('#par-pdf-current-info');
      const pdfDelBtn = container.querySelector('#par-pdf-delete');
      if (ch.ncertPdf && ch.ncertPdf.uploadId) {
        const sizeMb = (Number(ch.ncertPdf.fileSize || 0) / (1024 * 1024)).toFixed(2);
        if (pdfBadge) {
          pdfBadge.className = 'badge badge-success';
          pdfBadge.textContent = 'PDF Uploaded';
        }
        if (pdfInfo) {
          pdfInfo.innerHTML = `<strong>${esc(ch.ncertPdf.fileName)}</strong> (${sizeMb} MB) • Uploaded ${ch.ncertPdf.uploadedAt ? new Date(ch.ncertPdf.uploadedAt).toLocaleString() : ''}`;
        }
        if (pdfDelBtn) pdfDelBtn.disabled = !navigator.onLine;
      } else {
        if (pdfBadge) {
          pdfBadge.className = 'badge badge-neutral';
          pdfBadge.textContent = 'No PDF';
        }
        if (pdfInfo) pdfInfo.textContent = 'No NCERT PDF uploaded for this chapter yet.';
        if (pdfDelBtn) pdfDelBtn.disabled = true;
      }
    }

    if (mediaChapterSelect) {
      syncMediaEditorForChapter(mediaChapterSelect.value);
      mediaChapterSelect.addEventListener('change', () => syncMediaEditorForChapter(mediaChapterSelect.value));
    }

    container.querySelector('#par-videos-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const chapterId = mediaChapterSelect?.value;
      if (!chapterId) return;
      const videos = [0, 1, 2].map((slot) => ({
        title: container.querySelector(`#par-yt-title-${slot}`)?.value.trim() || '',
        url: container.querySelector(`#par-yt-url-${slot}`)?.value.trim() || ''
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

    container.querySelector('#par-yt-clear')?.addEventListener('click', async () => {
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

    container.querySelector('#par-pdf-upload')?.addEventListener('click', async () => {
      const chapterId = mediaChapterSelect?.value;
      const fileInput = container.querySelector('#par-pdf-file');
      const file = fileInput?.files?.[0];
      if (!chapterId || !file) {
        global.ARApp.showToast('Choose a PDF file first.', 'warning');
        return;
      }
      if (!/\.pdf$/i.test(file.name) && file.type !== 'application/pdf') {
        global.ARApp.showToast('Please select a valid .pdf file.', 'warning');
        return;
      }
      if (file.size > 25 * 1024 * 1024) {
        global.ARApp.showToast('PDF size must be 25 MB or less.', 'warning');
        return;
      }

      const uploadBtn = container.querySelector('#par-pdf-upload');
      const progWrap = container.querySelector('#par-pdf-progress-wrap');
      const progText = container.querySelector('#par-pdf-progress-text');
      const progBar = container.querySelector('#par-pdf-progress-bar');

      uploadBtn.disabled = true;
      progWrap?.classList.remove('hidden');

      try {
        const buffer = await file.arrayBuffer();
        const bytes = new Uint8Array(buffer);
        const chunkSize = 1500 * 1024; // 1.5 MB per chunk -> ~2 MB base64 JSON
        const totalChunks = Math.max(1, Math.ceil(bytes.length / chunkSize));
        const uploadId = `pdf_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;

        for (let idx = 0; idx < totalChunks; idx++) {
          const start = idx * chunkSize;
          const end = Math.min(bytes.length, start + chunkSize);
          const chunkBytes = bytes.subarray(start, end);
          const dataBase64 = encodeBytesToBase64(chunkBytes);

          if (progText) progText.textContent = `Uploading part ${idx + 1} of ${totalChunks}...`;
          if (progBar) progBar.style.width = `${Math.round(((idx + 1) / totalChunks) * 100)}%`;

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
        await global.ARStorage.hydrateFromServer();
        global.ARApp.showToast('NCERT Chapter PDF uploaded!', 'success');
        renderParentDashboard(container);
      } catch (err) {
        global.ARApp.showToast(err.message || 'PDF upload failed.', 'danger');
        uploadBtn.disabled = false;
      }
    });

    container.querySelector('#par-pdf-delete')?.addEventListener('click', async () => {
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

    container.querySelector('#par-gemini-add-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const label = container.querySelector('#par-gem-label')?.value.trim() || '';
      const keysText = container.querySelector('#par-gem-keys')?.value.trim() || '';
      try {
        const res = await global.ARApi.parentAction('add_gemini_keys', { label, keysText });
        global.ARApp.showToast(`Added ${res.addedCount || 0} Gemini API key(s)!`, 'success');
        renderParentDashboard(container);
      } catch (err) {
        global.ARApp.showToast(err.message || 'Could not add Gemini API key(s).', 'danger');
      }
    });

    container.querySelectorAll('[data-rem-gkey]').forEach((btn) => {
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

    container.querySelector('#par-gem-reset-cd')?.addEventListener('click', async () => {
      try {
        await global.ARApi.parentAction('reset_gemini_cooldowns', {});
        global.ARApp.showToast('All Gemini key cooldowns reset.', 'success');
        renderParentDashboard(container);
      } catch (err) {
        global.ARApp.showToast(err.message || 'Could not reset cooldowns.', 'danger');
      }
    });

    async function processImageToA4DataUrl(file) {
      const targetW = 700;
      const targetH = 990; // Exact 210:297 A4 portrait ratio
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
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, targetW, targetH);

        // Cover crop cleanly preserving aspect ratio (1:1 edge-to-edge for A4 photos)
        const scale = Math.max(targetW / srcW, targetH / srcH);
        const drawW = srcW * scale;
        const drawH = srcH * scale;
        const dx = (targetW - drawW) / 2;
        const dy = (targetH - drawH) / 2;
        ctx.drawImage(imgSource, dx, dy, drawW, drawH);

        let dataUrl = canvas.toDataURL('image/jpeg', 0.86);
        if (dataUrl.length > 650 * 1024) {
          dataUrl = canvas.toDataURL('image/jpeg', 0.72);
        }
        return dataUrl;
      } finally {
        if (imgSource && typeof imgSource.close === 'function') imgSource.close();
        if (objectUrl) URL.revokeObjectURL(objectUrl);
      }
    }

    const coverSubSelect = container.querySelector('#par-cover-sub');
    const coverPreviewEl = container.querySelector('#par-cover-preview');
    const coverResetBtn = container.querySelector('#par-cover-reset');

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

    container.querySelector('#par-cover-file')?.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file || !coverPreviewEl) return;
      try {
        const previewDataUrl = await processImageToA4DataUrl(file);
        coverPreviewEl.innerHTML = `<img src="${previewDataUrl}" alt="A4 cover preview" class="par-cover-preview-img">`;
      } catch (_err) {}
    });

    container.querySelector('#par-cover-upload')?.addEventListener('click', async () => {
      const subjectId = coverSubSelect?.value;
      const file = container.querySelector('#par-cover-file')?.files?.[0];
      if (!subjectId || !file) {
        global.ARApp.showToast('Please select an image first.', 'warning');
        return;
      }
      if (!file.type.startsWith('image/')) {
        global.ARApp.showToast('Please choose a valid image file (JPG, PNG, WebP).', 'warning');
        return;
      }
      const btn = container.querySelector('#par-cover-upload');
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

    container.querySelector('#par-cover-reset')?.addEventListener('click', async () => {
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
