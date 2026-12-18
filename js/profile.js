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
    const ico = (name, size = 17) => (global.ARApp?.ico ? global.ARApp.ico(name, size) : '');

    // Build 28-day Study Consistency Heatmap
    const logByDate = new Map((studyLogs || []).map((l) => [l.dateKey, l]));
    const qGoal = Number(settings.dailyQuestionGoal || 20);
    const heatmapDays = [];
    const nowDate = new Date();
    for (let i = 27; i >= 0; i -= 1) {
      const d = new Date(nowDate.getTime() - i * 86400000);
      const dk = global.ARStorage.todayKey(d);
      const log = logByDate.get(dk);
      const qs = Number(log?.questionsPracticed ?? log?.questionsAttempted ?? 0);
      const mins = Math.round(Number(log?.seconds ?? log?.studySeconds ?? 0) / 60);
      const level = qs >= qGoal ? 'is-goal' : ((qs > 0 || mins >= 10) ? 'is-active' : 'is-empty');
      heatmapDays.push({
        dateKey: dk,
        shortLabel: d.toLocaleDateString([], { month: 'short', day: 'numeric' }),
        qs,
        mins,
        level
      });
    }
    const activeHeatmapCount = heatmapDays.filter((h) => h.level !== 'is-empty').length;
    const goalMetHeatmapCount = heatmapDays.filter((h) => h.level === 'is-goal').length;

    const milestones = [
      { title: '7-Day Streak', earned: summary.streak >= 7, hint: `${Math.min(7, summary.streak)}/7 days` },
      { title: '25 Chapters Done', earned: summary.chaptersCompleted >= 25, hint: `${Math.min(25, summary.chaptersCompleted)}/25 ch` },
      { title: '50 Chapters Master', earned: summary.chaptersCompleted >= 50, hint: `${Math.min(50, summary.chaptersCompleted)}/50 ch` },
      { title: '500 Qs Solved', earned: summary.totalQuestionsPracticed >= 500, hint: `${Math.min(500, summary.totalQuestionsPracticed)}/500 Qs` },
      { title: '85%+ Accuracy Club', earned: summary.totalQuestionsPracticed >= 50 && summary.averageAccuracy >= 85, hint: `${summary.averageAccuracy}% acc` }
    ];

    container.innerHTML = `
      <div class="par-app-hero" style="margin-bottom:16px;">
        <div class="par-hero-left">
          <div class="par-avatar">AR</div>
          <div>
            <h1 class="par-hero-title">${esc(settings.studentName)}</h1>
            <p class="par-hero-sub">Username: ${esc(user?.username || 'ali.raja')} &bull; JMI Class 9 Entrance 2027</p>
          </div>
        </div>
        <div class="par-hero-actions">
          <button type="button" class="par-icon-pill" id="prof-install-btn">${ico('download', 15)} <span class="par-pill-txt">Install App</span></button>
          <button type="button" class="par-icon-pill is-danger" id="prof-logout-btn">${ico('logout', 15)} <span class="par-pill-txt">Sign Out</span></button>
        </div>
      </div>

      <div class="grid-4" style="margin-bottom:16px;">
        <div class="stat-tile">
          <div class="snap-top">
            <span class="stat-label">Syllabus Done</span>
            <span class="stu-ico-badge is-sky">${ico('book', 16)}</span>
          </div>
          <div class="stat-val">${summary.chaptersCompleted}/${summary.totalChapters}</div>
          <div class="stat-hint">${summary.overallPrepPct}% complete</div>
        </div>
        <div class="stat-tile">
          <div class="snap-top">
            <span class="stat-label">Offline AI Notes</span>
            <span class="stu-ico-badge is-indigo">${ico('sparkles', 16)}</span>
          </div>
          <div class="stat-val">${downloadedNotes.length}</div>
          <div class="stat-hint">Chapters cached locally</div>
        </div>
        <div class="stat-tile">
          <div class="snap-top">
            <span class="stat-label">Saved Glossary</span>
            <span class="stu-ico-badge is-teal">${ico('dictionary', 16)}</span>
          </div>
          <div class="stat-val">${vocab.length}</div>
          <div class="stat-hint">Words ready offline</div>
        </div>
        <div class="stat-tile">
          <div class="snap-top">
            <span class="stat-label">Cloud Sync</span>
            <span class="stu-ico-badge ${syncStatus.pending > 0 ? 'is-amber' : 'is-green'}">${ico('cloud', 16)}</span>
          </div>
          <div class="stat-val" style="color:${syncStatus.pending > 0 ? 'var(--warning-text)' : 'var(--success-text)'};">
            ${syncStatus.pending > 0 ? `${syncStatus.pending} Pending` : 'Synced'}
          </div>
          <div class="stat-hint">${syncStatus.lastSyncedAt ? new Date(syncStatus.lastSyncedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Local cache active'}</div>
        </div>
      </div>

      <div class="grid-2" style="margin-bottom:16px;">
        <div class="card card-sky">
          <div class="row-wrap" style="gap:10px;align-items:center;margin-bottom:8px;">
            <span class="stu-action-ico is-sky">${ico('cloud', 20)}</span>
            <h2 class="section-heading" style="margin:0;">Offline &amp; Sync Controls</h2>
          </div>
          <p class="small-note" style="margin-top:0;">
            All offline exams, practice attempts, and chapter progress are saved in IndexedDB and synced automatically when online.
          </p>
          <div class="row-wrap" style="gap:8px;">
            <button type="button" class="btn btn-primary btn-sm" id="prof-sync-now" ${!navigator.onLine ? 'disabled' : ''}>
              ${ico('refresh', 14)} ${navigator.onLine ? 'Sync Now with Cloud' : 'Offline (Will Sync When Online)'}
            </button>
            <button type="button" class="btn btn-secondary btn-sm" id="prof-view-perf">${ico('trophy', 14)} Detailed Analytics</button>
          </div>
        </div>

        <div class="card">
          <div class="row-wrap" style="gap:10px;align-items:center;margin-bottom:8px;">
            <span class="stu-action-ico is-amber">${ico('trophy', 20)}</span>
            <h2 class="section-heading" style="margin:0;">Achievements (${achievements.length})</h2>
          </div>
          ${achievements.length > 0 ? `
            <div class="stack" style="gap:8px;">
              ${achievements.map((a) => `
                <div class="card card-compact">
                  <strong style="color:var(--navy-900);display:inline-flex;align-items:center;gap:6px;">${ico('trophy', 14)} ${esc(a.title)}</strong>
                  <div class="small-note">${esc(a.description)}</div>
                </div>
              `).join('')}
            </div>
          ` : '<p class="small-note" style="margin:0;">Complete your first exam or chapter to unlock achievements!</p>'}
        </div>
      </div>

      <div class="card" style="margin-bottom:16px;">
        <div class="row-wrap" style="justify-content:space-between;align-items:center;margin-bottom:10px;gap:8px;">
          <div class="row-wrap" style="gap:10px;align-items:center;">
            <span class="stu-action-ico is-green">${ico('calendar', 19)}</span>
            <div>
              <h2 class="section-heading" style="margin:0;">28-Day Study Consistency Heatmap</h2>
              <p class="small-note" style="margin:2px 0 0;" id="prof-heatmap-detail">
                Active ${activeHeatmapCount}/28 days &bull; Goal hit ${goalMetHeatmapCount} days (Tap any day)
              </p>
            </div>
          </div>
          <div class="row-wrap" style="gap:6px;font-size:0.72rem;">
            <span class="badge badge-success">Goal Met</span>
            <span class="badge badge-sky">Studied</span>
          </div>
        </div>
        <div class="stu-heatmap-grid">
          ${heatmapDays.map((h) => `
            <button type="button" class="stu-heat-cell ${h.level}" data-heat-info="${esc(`${h.shortLabel}: ${h.qs} Qs • ${h.mins} min`)}" title="${esc(`${h.shortLabel}: ${h.qs} Qs`)}">
              <span>${esc(h.shortLabel.split(' ')[1] || h.dateKey.slice(-2))}</span>
            </button>
          `).join('')}
        </div>
        <div class="row-wrap" style="gap:6px;margin-top:12px;">
          ${milestones.map((m) => `
            <span class="badge ${m.earned ? 'badge-success' : 'badge-neutral'}">
              ${m.earned ? '✓ ' : ''}${esc(m.title)} (${esc(m.hint)})
            </span>
          `).join('')}
        </div>
      </div>

      <div class="card card-sky" style="margin-bottom:16px;" id="prof-alerts-card">
        <div class="row-wrap" style="justify-content:space-between;margin-bottom:10px;">
          <div class="row-wrap" style="gap:10px;align-items:center;">
            <span class="stu-action-ico is-indigo">${ico('bell', 20)}</span>
            <div>
              <h2 class="section-heading" style="margin:0;">Timetable Voice &amp; iPad Study Alerts</h2>
              <p class="small-note" style="margin:3px 0 0;" id="prof-alert-desc">
                Timetable ke time par chapter open na karne par app bolegi (&ldquo;Ali ye chapter kar lo&rdquo;) aur iPad par push alert bhejegi.
              </p>
            </div>
          </div>
          <span class="badge badge-neutral" id="prof-push-badge">Checking...</span>
        </div>
        <div class="row-wrap" style="gap:8px;">
          <button type="button" class="btn btn-secondary btn-sm" id="prof-voice-toggle">${ico('volume', 14)} Voice Alerts: ON</button>
          <button type="button" class="btn btn-primary btn-sm" id="prof-push-toggle">${ico('bell', 14)} Enable iPad Background Alerts</button>
          <button type="button" class="btn btn-sky btn-sm" id="prof-wakeup-test">${ico('clock', 14)} Test 8 AM Wake-Up</button>
          <button type="button" class="btn btn-sky btn-sm" id="prof-alert-test" ${!navigator.onLine ? 'disabled' : ''}>${ico('zap', 14)} Test Voice &amp; Alert</button>
          <button type="button" class="btn btn-success btn-sm" id="prof-vc-perm-btn">${ico('bell', 14)} Allow Camera &amp; Mic (Auto-VC)</button>
        </div>
      </div>

      <div class="card" style="margin-bottom:14px;">
        <div class="row-wrap" style="justify-content:space-between;">
          <div class="row-wrap" style="gap:10px;align-items:center;">
            <span class="stu-action-ico is-teal">${ico('shield', 20)}</span>
            <div>
              <h2 class="section-heading" style="margin:0;">Parent Monitoring Access</h2>
              <p class="small-note" style="margin:4px 0 0;">Parent dashboard is protected under a separate Parent account (<code>parent</code>).</p>
            </div>
          </div>
          <button type="button" class="btn btn-secondary btn-sm" id="prof-switch-parent">${ico('shield', 14)} Switch to Parent Login</button>
        </div>
      </div>

      <div class="card card-sky">
        <div class="par-refresh-card">
          <div class="row-wrap" style="gap:10px;align-items:center;">
            <span class="stu-action-ico is-sky">${ico('refresh', 19)}</span>
            <div>
              <h2 class="section-heading" style="margin:0;">App Update &amp; Hard Refresh</h2>
              <p class="small-note" style="margin:3px 0 0;">
                Naye changes ya UI update turant laane ke liye yahan tap karein — baar-baar Safari se Add to Home Screen nahi karna padega.
              </p>
            </div>
          </div>
          <button type="button" class="btn btn-primary btn-sm" id="prof-hard-refresh-btn" ${!navigator.onLine ? 'disabled' : ''}>
            ${ico('refresh', 14)} Hard Refresh App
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
    container.querySelector('#prof-vc-perm-btn')?.addEventListener('click', async () => {
      const btn = container.querySelector('#prof-vc-perm-btn');
      if (!global.ARVc?.preauthorizeMedia) return;
      if (btn) { btn.disabled = true; btn.textContent = 'Checking Camera & Mic...'; }
      try {
        const res = await global.ARVc.preauthorizeMedia();
        if (btn) btn.textContent = res.ok ? '✓ Camera & Mic Ready for VC' : 'Retry Permission';
        global.ARApp.showToast(
          res.ok ? 'Camera & Mic allowed! Ab Parent VC automatic join hogi ✓' : 'Camera or Mic track missing.',
          res.ok ? 'success' : 'warning'
        );
      } catch (err) {
        if (btn) { btn.disabled = false; btn.textContent = 'Allow Camera & Mic (Auto-VC)'; }
        global.ARApp.showToast(err.message || 'Safari Settings me Camera & Microphone Allow karein.', 'warning');
      }
    });
    container.querySelectorAll('[data-heat-info]').forEach((cell) => {
      cell.addEventListener('click', () => {
        const info = cell.getAttribute('data-heat-info');
        const detailEl = container.querySelector('#prof-heatmap-detail');
        if (detailEl && info) detailEl.textContent = info;
      });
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
