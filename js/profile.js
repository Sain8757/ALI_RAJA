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

      <div class="card card-sky" style="margin-bottom:20px;" id="prof-alerts-card">
        <div class="row-wrap" style="justify-content:space-between;margin-bottom:8px;">
          <div>
            <h2 class="section-heading" style="margin:0;">Timetable Voice &amp; iPad Study Alerts</h2>
            <p class="small-note" style="margin:4px 0 0;" id="prof-alert-desc">
              Timetable ke time par chapter open na karne par app bolegi (&ldquo;Ali ye chapter kar lo&rdquo; / &ldquo;Kar lo bhai!&rdquo;) aur iPad par push alert bhejegi.
            </p>
          </div>
          <span class="badge badge-neutral" id="prof-push-badge">Checking...</span>
        </div>
        <div class="row-wrap" style="gap:8px;">
          <button type="button" class="btn btn-secondary btn-sm" id="prof-voice-toggle">🔊 Voice Alerts: ON</button>
          <button type="button" class="btn btn-primary btn-sm" id="prof-push-toggle">Enable iPad Background Alerts</button>
          <button type="button" class="btn btn-sky btn-sm" id="prof-wakeup-test">⏰ Test 8 AM Wake-Up</button>
          <button type="button" class="btn btn-sky btn-sm" id="prof-alert-test" ${!navigator.onLine ? 'disabled' : ''}>Test Voice &amp; Alert</button>
        </div>
      </div>

      <div class="card" style="margin-bottom:14px;">
        <div class="row-wrap" style="justify-content:space-between;">
          <div>
            <h2 class="section-heading" style="margin:0;">Parent Monitoring Access</h2>
            <p class="small-note" style="margin:4px 0 0;">Parent dashboard is protected under a separate Parent account (<code>parent</code>).</p>
          </div>
          <button type="button" class="btn btn-secondary btn-sm" id="prof-switch-parent">Switch to Parent Login</button>
        </div>
      </div>

      <div class="card card-sky">
        <div class="par-refresh-card">
          <div>
            <h2 class="section-heading" style="margin:0;">App Update &amp; Hard Refresh</h2>
            <p class="small-note" style="margin:4px 0 0;">
              Naye changes ya UI update turant laane ke liye yahan tap karein — baar-baar Safari se Add to Home Screen nahi karna padega.
            </p>
          </div>
          <button type="button" class="btn btn-primary btn-sm" id="prof-hard-refresh-btn" ${!navigator.onLine ? 'disabled' : ''}>
            &#8635; Hard Refresh App
          </button>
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

    container.querySelector('#prof-hard-refresh-btn')?.addEventListener('click', () => {
      global.ARApp.hardRefreshApp?.();
    });

    (async () => {
      if (!global.ARSchedule) return;
      const voiceBtn = container.querySelector('#prof-voice-toggle');
      const pushBtn = container.querySelector('#prof-push-toggle');
      const badgeEl = container.querySelector('#prof-push-badge');
      const testBtn = container.querySelector('#prof-alert-test');

      const prefs = await global.ARSchedule.getAlertPrefs();
      if (voiceBtn) {
        voiceBtn.textContent = prefs.voiceEnabled ? '🔊 Voice Alerts: ON' : '🔇 Voice Alerts: OFF';
        voiceBtn.addEventListener('click', async () => {
          const cur = await global.ARSchedule.getAlertPrefs();
          const next = await global.ARSchedule.setVoiceAlertsEnabled(!cur.voiceEnabled);
          voiceBtn.textContent = next.voiceEnabled ? '🔊 Voice Alerts: ON' : '🔇 Voice Alerts: OFF';
          if (next.voiceEnabled) {
            global.ARSchedule.speakScheduleLine('अली, वॉइस स्टडी अलर्ट चालू हो गए हैं!');
          } else {
            global.ARSpeech?.stop();
          }
        });
      }

      const refreshPushUI = async () => {
        const st = await global.ARSchedule.getPushAlertState();
        if (!badgeEl || !pushBtn) return;
        if (!st.supported) {
          badgeEl.className = 'badge badge-warning';
          badgeEl.textContent = 'Add to Home Screen Needed';
          pushBtn.disabled = true;
          pushBtn.textContent = 'Install PWA on iPad First';
        } else if (st.subscribed) {
          badgeEl.className = 'badge badge-success';
          badgeEl.textContent = 'iPad Alerts ON ✓';
          pushBtn.className = 'btn btn-secondary btn-sm';
          pushBtn.textContent = 'Disable iPad Alerts';
        } else {
          badgeEl.className = 'badge badge-neutral';
          badgeEl.textContent = 'Alerts OFF';
          pushBtn.className = 'btn btn-primary btn-sm';
          pushBtn.textContent = 'Enable iPad Background Alerts';
        }
      };
      await refreshPushUI();

      pushBtn?.addEventListener('click', async () => {
        pushBtn.disabled = true;
        try {
          const st = await global.ARSchedule.getPushAlertState();
          if (st.subscribed) {
            await global.ARSchedule.disablePushAlerts();
            global.ARApp.showToast('iPad background alerts turned off.', 'success');
          } else {
            await global.ARSchedule.enablePushAlerts();
            global.ARSchedule.speakScheduleLine('अली, आईपैड बैकग्राउंड अलर्ट ऑन हो गए हैं!');
            global.ARApp.showToast('iPad background alerts enabled!', 'success');
          }
        } catch (err) {
          global.ARApp.showToast(err.message || 'Could not update alert permission.', 'warning');
        } finally {
          pushBtn.disabled = false;
          await refreshPushUI();
        }
      });

      container.querySelector('#prof-wakeup-test')?.addEventListener('click', () => {
        global.ARSchedule.triggerTestWakeupAlert();
      });

      testBtn?.addEventListener('click', async () => {
        global.ARSchedule.speakScheduleLine('अली, यह टेस्ट अलर्ट है! समय पर चैप्टर खोल लेना, वरना मैं बोलूँगा कर लो भाई!');
        try {
          await global.ARApi.sendTestPush();
          global.ARApp.showToast('Test push alert sent to your iPad!', 'success');
        } catch (err) {
          global.ARApp.showToast(err.message || 'Enable iPad alerts first for background push.', 'warning');
        }
      });
    })();
  }

  global.ARProfile = { renderProfile };
})(window);
