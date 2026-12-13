/* =========================================================
   ALI RAJA | profile.js
   Student Profile, Achievements, Offline Downloads & Sync,
   PWA Install Trigger, and Account Switch / Sign Out.
   ========================================================= */

(function (global) {
  'use strict';

  async function renderProfile(container) {
    const user = global.ARAuth.getCurrentUser();
    const [settings, subjects, questions, attempts, mockExams, studyLogs, mistakes, chapterStates, chapterTests, dailyChapterExams, syncStatus, downloadedNotes, vocab, achievements] = await Promise.all([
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
      global.ARStorage.getSyncStatus(),
      global.ARStorage.getAllDownloadedAiNotes(),
      global.ARStorage.getAllVocabulary(),
      global.ARStorage.getAchievements()
    ]);

    const summary = global.ARAnalytics.computeDashboardSummary({
      subjects, questions, attempts, mockExams, studyLogs, mistakes, settings, chapterStates, chapterTests, dailyChapterExams
    });
    const esc = global.ARAnalytics.escapeHtml;

    container.innerHTML = `
      <div class="page-header">
        <div>
          <span class="badge badge-navy">Student Profile</span>
          <h1 class="page-title" style="margin-top:6px;">${esc(settings.studentName)}</h1>
          <p class="page-subtitle">Username: <code>${esc(user?.username || 'ali.raja')}</code> • JMI Class 9 Entrance 2027</p>
        </div>
        <div class="row-wrap" style="gap:8px;">
          <button type="button" class="btn btn-secondary btn-sm" id="prof-install-btn">Install App</button>
          <button type="button" class="btn btn-danger btn-sm" id="prof-logout-btn">Sign Out</button>
        </div>
      </div>

      <div class="grid-4" style="margin-bottom:20px;">
        <div class="stat-tile">
          <div class="stat-label">Syllabus Done</div>
          <div class="stat-val">${summary.chaptersCompleted}/${summary.totalChapters}</div>
          <div class="stat-hint">${summary.overallPrepPct}% complete</div>
        </div>
        <div class="stat-tile">
          <div class="stat-label">Offline AI Notes</div>
          <div class="stat-val">${downloadedNotes.length}</div>
          <div class="stat-hint">Chapters cached locally</div>
        </div>
        <div class="stat-tile">
          <div class="stat-label">Saved Glossary</div>
          <div class="stat-val">${vocab.length}</div>
          <div class="stat-hint">Words ready offline</div>
        </div>
        <div class="stat-tile">
          <div class="stat-label">Cloud Sync</div>
          <div class="stat-val" style="color:${syncStatus.pending > 0 ? 'var(--warning-text)' : 'var(--success-text)'};">
            ${syncStatus.pending > 0 ? `${syncStatus.pending} Pending` : 'Synced'}
          </div>
          <div class="stat-hint">${syncStatus.lastSyncedAt ? new Date(syncStatus.lastSyncedAt).toLocaleTimeString() : 'Local cache active'}</div>
        </div>
      </div>

      <div class="grid-2" style="margin-bottom:20px;">
        <div class="card card-sky">
          <h2 class="section-heading">Offline &amp; Sync Controls</h2>
          <p class="small-note" style="margin-top:0;">
            All offline exams, practice attempts, and chapter progress are saved in IndexedDB and synced automatically when online.
          </p>
          <div class="row-wrap" style="gap:8px;">
            <button type="button" class="btn btn-primary btn-sm" id="prof-sync-now" ${!navigator.onLine ? 'disabled' : ''}>
              ${navigator.onLine ? 'Sync Now with Cloud' : 'Offline (Will Sync When Online)'}
            </button>
            <button type="button" class="btn btn-secondary btn-sm" id="prof-view-perf">Detailed Analytics</button>
          </div>
        </div>

        <div class="card">
          <h2 class="section-heading">Achievements (${achievements.length})</h2>
          ${achievements.length > 0 ? `
            <div class="stack" style="gap:8px;">
              ${achievements.map((a) => `
                <div class="card card-compact">
                  <strong style="color:var(--navy-900);">★ ${esc(a.title)}</strong>
                  <div class="small-note">${esc(a.description)}</div>
                </div>
              `).join('')}
            </div>
          ` : '<p class="small-note" style="margin:0;">Complete your first exam or chapter to unlock achievements!</p>'}
        </div>
      </div>

      <div class="card">
        <div class="row-wrap" style="justify-content:space-between;">
          <div>
            <h2 class="section-heading" style="margin:0;">Parent Monitoring Access</h2>
            <p class="small-note" style="margin:4px 0 0;">Parent dashboard is protected under a separate Parent account (<code>parent</code>).</p>
          </div>
          <button type="button" class="btn btn-secondary btn-sm" id="prof-switch-parent">Switch to Parent Login</button>
        </div>
      </div>
    `;

    container.querySelector('#prof-sync-now')?.addEventListener('click', async () => {
      const btn = container.querySelector('#prof-sync-now');
      btn.disabled = true;
      btn.textContent = 'Syncing...';
      const flushed = await global.ARStorage.flushSyncQueue();
      await global.ARStorage.hydrateFromServer();
      global.ARApp.showToast(flushed > 0 ? `Synced ${flushed} offline update(s)!` : 'Everything is up to date.', 'success');
      renderProfile(container);
    });

    container.querySelector('#prof-view-perf').addEventListener('click', () => global.ARApp.navigate('performance'));
    container.querySelector('#prof-install-btn').addEventListener('click', () => global.ARApp.openInstallHelp());

    container.querySelector('#prof-logout-btn').addEventListener('click', async () => {
      await global.ARAuth.logout();
      global.ARApp.restartApp();
    });

    container.querySelector('#prof-switch-parent').addEventListener('click', async () => {
      await global.ARAuth.logout();
      global.ARApp.restartApp('parent');
    });
  }

  global.ARProfile = { renderProfile };
})(window);
