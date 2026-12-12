/* =========================================================
   ALI RAJA | app.js
   Main SPA Router (including dedicated Chapter Pages),
   PWA Install & iOS Guide, Offline Sync, and Dialog Helpers.
   ========================================================= */

(function (global) {
  'use strict';

  let deferredInstallPrompt = null;

  const BOTTOM_ICONS = {
    home: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>',
    book: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/></svg>',
    clock: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>',
    bookmark: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg>',
    chart: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/></svg>'
  };

  function isIosSafari() {
    const ua = navigator.userAgent || '';
    const isAppleTouch = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const isStandalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
    return isAppleTouch && !isStandalone;
  }

  function showToast(message, type = 'info') {
    const region = document.getElementById('toast-region');
    if (!region) return;
    const toast = document.createElement('div');
    toast.className = `toast ${type !== 'info' ? 'is-' + type : ''}`;
    toast.textContent = message;
    region.appendChild(toast);
    setTimeout(() => {
      toast.remove();
    }, 3400);
  }

  function closeDialog() {
    const dlg = document.getElementById('app-dialog');
    if (!dlg) return;
    if (typeof dlg.close === 'function' && dlg.open) dlg.close();
    else dlg.removeAttribute('open');
  }

  function openCustomDialog(title, bodyHtml, buttons = []) {
    const dlg = document.getElementById('app-dialog');
    const titleEl = document.getElementById('dialog-title');
    const bodyEl = document.getElementById('dialog-body');
    const footerEl = document.getElementById('dialog-footer');

    titleEl.textContent = title;
    bodyEl.innerHTML = bodyHtml;
    footerEl.innerHTML = '';

    buttons.forEach((btnCfg) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = btnCfg.className || 'btn btn-secondary';
      if (btnCfg.id) btn.id = btnCfg.id;
      btn.textContent = btnCfg.label;
      if (btnCfg.close) btn.addEventListener('click', closeDialog);
      footerEl.appendChild(btn);
    });

    if (typeof dlg.showModal === 'function') {
      if (!dlg.open) dlg.showModal();
    } else {
      dlg.setAttribute('open', 'open');
    }
    return bodyEl;
  }

  function confirmDialog(title, bodyHtml, confirmLabel = 'Confirm') {
    return new Promise((resolve) => {
      openCustomDialog(title, bodyHtml, [
        { label: 'Cancel', className: 'btn btn-secondary', id: 'dlg-cancel-btn' },
        { label: confirmLabel, className: 'btn btn-primary', id: 'dlg-confirm-btn' }
      ]);
      document.getElementById('dlg-cancel-btn').addEventListener('click', () => {
        closeDialog();
        resolve(false);
      });
      document.getElementById('dlg-confirm-btn').addEventListener('click', () => {
        closeDialog();
        resolve(true);
      });
    });
  }

  function updateNavHighlight(route) {
    const mapRoute = route === 'results' ? 'performance' : (route === 'chapter' ? 'learn' : route);
    document.querySelectorAll('[data-route]').forEach((el) => {
      el.classList.toggle('active', el.getAttribute('data-route') === mapRoute);
    });
  }

  async function navigate(route, params = {}) {
    global.ARExamination.stopExamTimer();
    updateNavHighlight(route);

    const main = document.getElementById('main-content');
    if (!main) return;

    try {
      if (route === 'dashboard') {
        await global.ARDashboard.renderDashboard(main);
      } else if (route === 'learn') {
        await global.ARPractice.renderSubjectsAndChapters(main, { ...params, mode: 'learn' });
      } else if (route === 'chapter') {
        await global.ARPractice.renderChapterPage(main, params.chapterId, params.tab || 'notes');
      } else if (route === 'practice') {
        if (params.customQuestions) {
          await global.ARPractice.startChapterPractice(main, 'custom', 'Mixed', params.customQuestions, params.customTitle);
        } else {
          await global.ARPractice.renderSubjectsAndChapters(main, { ...params, mode: 'practice' });
        }
      } else if (route === 'exam') {
        await global.ARExamination.renderExamView(main, params);
      } else if (route === 'results') {
        await global.ARResults.renderResultsOrPerformance(main, { ...params, mode: 'results' });
      } else if (route === 'performance') {
        await global.ARResults.renderResultsOrPerformance(main, { ...params, mode: 'performance' });
      } else if (route === 'mistakes') {
        await global.ARMistakes.renderMistakeNotebook(main);
      } else if (route === 'daily') {
        await global.ARDaily.renderDailyChallenge(main);
      } else if (route === 'parent') {
        await global.ARParent.renderParentDashboard(main);
      } else if (route === 'admin') {
        await global.ARAdmin.renderAdminPanel(main);
      } else {
        await global.ARDashboard.renderDashboard(main);
      }
    } catch (err) {
      main.innerHTML = `
        <div class="card empty-state">
          <h3>Something went wrong</h3>
          <p class="small-note">${global.ARAnalytics.escapeHtml(err && err.message ? err.message : 'Unable to load view.')}</p>
          <button type="button" class="btn btn-primary btn-sm" onclick="window.ARApp.navigate('dashboard')">Return to Dashboard</button>
        </div>
      `;
    }

    global.scrollTo({ top: 0, behavior: 'instant' });
  }

  function updateConnectionUI() {
    const pill = document.getElementById('connection-pill');
    if (!pill) return;
    const label = pill.querySelector('.status-label');
    if (navigator.onLine) {
      pill.classList.remove('is-offline');
      if (label) label.textContent = 'Online & Synced';
    } else {
      pill.classList.add('is-offline');
      if (label) label.textContent = 'Offline Mode';
    }
  }

  function setupInstallButton() {
    const btn = document.getElementById('btn-install-pwa');
    if (!btn) return;

    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      deferredInstallPrompt = e;
      btn.classList.remove('hidden');
    });

    if (isIosSafari()) {
      btn.classList.remove('hidden');
      btn.textContent = 'Add to Home';
    }

    btn.addEventListener('click', async () => {
      if (deferredInstallPrompt) {
        deferredInstallPrompt.prompt();
        await deferredInstallPrompt.userChoice;
        deferredInstallPrompt = null;
        btn.classList.add('hidden');
        return;
      }
      openCustomDialog(
        'Install ALI RAJA on iPad or iPhone',
        `
          <ol class="concept-list" style="margin-top:0;">
            <li>Open this app in <strong>Safari</strong>.</li>
            <li>Tap the <strong>Share</strong> button (square with an upward arrow) in the Safari toolbar.</li>
            <li>Scroll down and tap <strong>Add to Home Screen</strong>.</li>
            <li>Tap <strong>Add</strong> — ALI RAJA will open full-screen with offline access.</li>
          </ol>
        `,
        [{ label: 'Got It', className: 'btn btn-primary', close: true }]
      );
    });
  }

  function registerServiceWorker() {
    if (!('serviceWorker' in navigator)) return;
    navigator.serviceWorker.register('./sw.js').catch(() => {
      // Service worker registration skipped on unsupported origins
    });
  }

  async function bootstrap() {
    document.querySelectorAll('.bnav-icon[data-icon]').forEach((el) => {
      const key = el.getAttribute('data-icon');
      if (BOTTOM_ICONS[key]) el.innerHTML = BOTTOM_ICONS[key];
    });

    document.getElementById('dialog-close-btn')?.addEventListener('click', closeDialog);
    document.querySelectorAll('[data-route]').forEach((btn) => {
      btn.addEventListener('click', () => {
        navigate(btn.getAttribute('data-route'));
      });
    });

    updateConnectionUI();
    window.addEventListener('online', async () => {
      updateConnectionUI();
      const flushed = await global.ARStorage.flushSyncQueue();
      if (flushed > 0) {
        showToast(`Back online — ${flushed} local update(s) synced.`, 'success');
      }
    });
    window.addEventListener('offline', () => {
      updateConnectionUI();
      showToast('Offline mode active — all practice and exams keep saving locally.', 'warning');
    });

    setupInstallButton();
    registerServiceWorker();

    await global.ARStorage.initSeedData();
    await global.ARStorage.flushSyncQueue();

    const activeExam = await global.ARStorage.getActiveExam();
    if (activeExam && activeExam.questions && activeExam.questions.length > 0) {
      await navigate('exam', { autoResume: true });
    } else {
      await navigate('dashboard');
    }

    const splash = document.getElementById('app-splash');
    if (splash) splash.classList.add('is-hidden');
  }

  global.ARApp = {
    navigate,
    showToast,
    openCustomDialog,
    confirmDialog,
    closeDialog
  };

  document.addEventListener('DOMContentLoaded', bootstrap);
})(window);
