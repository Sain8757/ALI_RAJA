/* =========================================================
   ALI RAJA | app.js
   Authenticated App Bootstrap, 5-Item Navigation (Home,
   Learn, Practice, Tests, Profile), Offline Sync, SW Updates.
   ========================================================= */

(function (global) {
  'use strict';

  let deferredInstallPrompt = null;
  let maxAppHistoryIndex = 0;

  const BOTTOM_ICONS = {
    home: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>',
    book: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/></svg>',
    practice: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></svg>',
    tests: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2 2"/><path d="M9 2h6"/></svg>',
    dictionary: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20"/><path d="M9 10h6"/><path d="M12 7v6"/></svg>',
    profile: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>'
  };

  const APP_ICONS = {
    home: '<path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/>',
    book: '<path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/>',
    practice: '<path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/>',
    tests: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2 2"/><path d="M9 2h6"/>',
    dictionary: '<path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20"/><path d="M9 10h6"/>',
    profile: '<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
    flame: '<path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z"/>',
    sparkles: '<path d="m12 3-1.912 5.813a2 2 0 0 1-1.275 1.275L3 12l5.813 1.912a2 2 0 0 1 1.275 1.275L12 21l1.912-5.813a2 2 0 0 1 1.275-1.275L21 12l-5.813-1.912a2 2 0 0 1-1.275-1.275L12 3Z"/>',
    play: '<polygon points="6 3 20 12 6 21 6 3"/>',
    clock: '<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>',
    target: '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>',
    trophy: '<path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/><path d="M4 22h16"/><path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"/><path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"/><path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"/>',
    repeat: '<polyline points="17 1 21 5 17 9"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><polyline points="7 23 3 19 7 15"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/>',
    zap: '<polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/>',
    bookmark: '<path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z"/>',
    bell: '<path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/>',
    volume: '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/>',
    calendar: '<rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>',
    alert: '<circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/>',
    check: '<path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/>',
    math: '<rect x="4" y="2" width="16" height="20" rx="2"/><line x1="8" y1="6" x2="16" y2="6"/><line x1="8" y1="10" x2="10" y2="10"/><line x1="14" y1="10" x2="16" y2="10"/><line x1="8" y1="14" x2="10" y2="14"/><line x1="14" y1="14" x2="16" y2="14"/><line x1="8" y1="18" x2="16" y2="18"/>',
    science: '<path d="M9 3h6"/><path d="M10 3v6l-5 9.5A2 2 0 0 0 6.7 21h10.6a2 2 0 0 0 1.7-2.5L14 9V3"/><path d="M7 15h10"/>',
    history: '<path d="M3 22h18"/><path d="M6 18v-7"/><path d="M10 18v-7"/><path d="M14 18v-7"/><path d="M18 18v-7"/><polygon points="12 2 20 7 4 7"/>',
    geography: '<circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/>',
    civics: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
    english: '<path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/>',
    refresh: '<polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/>',
    cloud: '<path d="M18 10h-1.26A8 8 0 1 0 9 20h9a5 5 0 0 0 0-10z"/>',
    shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
    download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>',
    logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/>',
    moon: '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>'
  };

  const THEME_LS_KEY = 'ar_theme';

  function getTheme() {
    try {
      return localStorage.getItem(THEME_LS_KEY) === 'dark' ? 'dark' : 'light';
    } catch (_e) {
      return 'light';
    }
  }

  function applyTheme(mode) {
    const next = mode === 'dark' ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', next);
    try { localStorage.setItem(THEME_LS_KEY, next); } catch (_e) {}
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) metaTheme.setAttribute('content', next === 'dark' ? '#0b1120' : '#0F2547');
    const toggleBtn = document.getElementById('theme-toggle-btn');
    if (toggleBtn) {
      toggleBtn.innerHTML = ico(next === 'dark' ? 'sun' : 'moon', 16);
      toggleBtn.title = next === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode';
      toggleBtn.setAttribute('aria-label', toggleBtn.title);
    }
    return next;
  }

  function toggleTheme() {
    const next = applyTheme(getTheme() === 'dark' ? 'light' : 'dark');
    showToast(next === 'dark' ? 'Dark Mode ON' : 'Light Mode ON', 'info');
    return next;
  }

  function ico(name, size = 18) {
    const d = APP_ICONS[name] || APP_ICONS.book;
    return `<span class="par-ico" aria-hidden="true"><svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${d}</svg></span>`;
  }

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
    setTimeout(() => toast.remove(), 3500);
  }

  function closeDialog() {
    const dlg = document.getElementById('app-dialog');
    if (!dlg) return;
    dlg.classList.remove('is-reader-wide', 'is-reader-fullscreen');
    if (typeof dlg.close === 'function' && dlg.open) dlg.close();
    else dlg.removeAttribute('open');
    if (pendingStudentLiveRefresh) {
      global.setTimeout(() => checkStudentLiveSync(true), 80);
    }
  }

  function openCustomDialog(title, bodyHtml, buttons = [], options = {}) {
    const dlg = document.getElementById('app-dialog');
    const titleEl = document.getElementById('dialog-title');
    const bodyEl = document.getElementById('dialog-body');
    const footerEl = document.getElementById('dialog-footer');

    dlg.classList.toggle('is-reader-wide', Boolean(options && options.wide));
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
      document.getElementById('dlg-cancel-btn').addEventListener('click', () => { closeDialog(); resolve(false); });
      document.getElementById('dlg-confirm-btn').addEventListener('click', () => { closeDialog(); resolve(true); });
    });
  }

  function showNcertRequiredPopup(chaptersOrTitles, options = {}) {
    const esc = global.ARAnalytics ? global.ARAnalytics.escapeHtml : (s) => String(s || '');
    const list = (Array.isArray(chaptersOrTitles) ? chaptersOrTitles : [chaptersOrTitles])
      .filter(Boolean)
      .map((item) => (typeof item === 'string' ? item : (item.title || item.id || 'Selected Chapter')));
    const uniqueNames = [...new Set(list)];

    const buttons = [];
    if (options.chapterId) {
      buttons.push({ label: 'Open 6. NCERT Book', className: 'btn btn-secondary', id: 'dlg-ncert-tab-btn' });
    }
    buttons.push({ label: 'OK / Samajh Gaya', className: 'btn btn-primary', close: true });

    openCustomDialog(
      'NCERT Book Upload Required',
      `
        <div class="stack" style="gap:10px;">
          <div class="notice-banner is-warning">
            <div>
              <strong>Aapka NCERT Book PDF upload nahi hai!</strong><br>
              <span>Pehle Parent Portal se is chapter ka NCERT Book PDF upload kar lein. Bina NCERT Book PDF ke AI Notes, Vocabulary, Daily MCQ Exam, Chapter Test, aur Selected-Chapter Exam nahi banenge.</span>
            </div>
          </div>
          ${uniqueNames.length > 0 ? `
            <div>
              <div class="small-note" style="font-weight:700;margin-bottom:4px;">Missing NCERT Book PDF:</div>
              <ul class="concept-list" style="margin:0;">
                ${uniqueNames.map((n) => `<li><strong>${esc(n)}</strong></li>`).join('')}
              </ul>
            </div>
          ` : ''}
        </div>
      `,
      buttons
    );

    if (options.chapterId) {
      document.getElementById('dlg-ncert-tab-btn')?.addEventListener('click', () => {
        closeDialog();
        navigate('chapter', { chapterId: options.chapterId, tab: 'ncert' });
      });
    }
  }

  function updateNavHighlight(route) {
    let mapped = route;
    if (route === 'chapter') mapped = 'learn';
    else if (['daily', 'mistakes', 'vocab', 'vault', 'sprint'].includes(route)) mapped = 'practice';
    else if (['exam', 'results', 'performance'].includes(route)) mapped = 'tests';

    document.querySelectorAll('[data-route]').forEach((el) => {
      el.classList.toggle('active', el.getAttribute('data-route') === mapped);
    });
  }

  function getHistoryParams(route, params = {}) {
    if (route === 'chapter') return { chapterId: params.chapterId, tab: params.tab || 'video' };
    if (route === 'learn') return { subjectFilter: params.subjectFilter || 'all' };
    if (route === 'exam') return { autoResume: Boolean(params.autoResume) };
    if (route === 'results') return { reportId: params.reportId || null };
    if (route === 'dictionary') return { word: params.word || '' };
    return {};
  }

  function updateHistoryButtons() {
    const state = history.state;
    const index = state && state.appRoute ? Number(state.index) || 0 : 0;
    const back = document.getElementById('nav-back-btn');
    const forward = document.getElementById('nav-forward-btn');
    if (back) back.disabled = index <= 0;
    if (forward) forward.disabled = index >= maxAppHistoryIndex;
  }

  function writeRouteHistory(route, params, replace = false) {
    const current = history.state && history.state.appRoute ? history.state : null;
    const index = current ? Number(current.index) || 0 : 0;
    const nextIndex = current && !replace ? index + 1 : index;
    const state = {
      appRoute: true,
      index: nextIndex,
      route,
      params: getHistoryParams(route, params)
    };
    const url = `${location.pathname}${location.search}#${route}`;
      if (replace || !current) {
        history.replaceState(state, '', url);
        if (!current) maxAppHistoryIndex = nextIndex;
        else maxAppHistoryIndex = Math.max(maxAppHistoryIndex, nextIndex);
      } else {
        history.pushState(state, '', url);
        maxAppHistoryIndex = nextIndex;
      }
    try { sessionStorage.setItem('aliRajaHistoryMaxIndex', String(maxAppHistoryIndex)); } catch (_err) {}
    updateHistoryButtons();
  }

  function goBack(fallbackRoute = 'dashboard', fallbackParams = {}) {
    const state = history.state;
    if (state && state.appRoute && Number(state.index) > 0) history.back();
    else navigate(fallbackRoute, fallbackParams, { replaceHistory: true });
  }

  function setupHistoryControls() {
    try { maxAppHistoryIndex = Number(sessionStorage.getItem('aliRajaHistoryMaxIndex')) || 0; } catch (_err) {}
    document.getElementById('nav-back-btn')?.addEventListener('click', () => goBack());
    document.getElementById('nav-forward-btn')?.addEventListener('click', () => history.forward());
    window.addEventListener('popstate', (event) => {
      if (event.state && event.state.appRoute) {
        navigate(event.state.route, event.state.params || {}, { fromHistory: true });
      }
      updateHistoryButtons();
    });
    updateHistoryButtons();
  }

  let currentRouteState = { route: 'dashboard', params: {} };

  const loadedScriptPromises = new Map();
  function loadScriptOnce(src) {
    if (loadedScriptPromises.has(src)) return loadedScriptPromises.get(src);
    const p = new Promise((resolve, reject) => {
      const existing = document.querySelector(`script[src="${src}"]`);
      if (existing && existing.dataset.loaded === '1') return resolve();
      const s = document.createElement('script');
      s.src = src;
      s.defer = true;
      s.onload = () => { s.dataset.loaded = '1'; resolve(); };
      s.onerror = () => { loadedScriptPromises.delete(src); reject(new Error(`Failed to load ${src}`)); };
      document.head.appendChild(s);
    });
    loadedScriptPromises.set(src, p);
    return p;
  }

  async function ensureParentScript() {
    if (!global.ARParent) await loadScriptOnce('js/parent.js');
  }
  async function ensureExamScript() {
    if (!global.ARExamination) await loadScriptOnce('js/examination.js');
  }
  async function ensureVocabScript() {
    if (!global.ARVocab) await loadScriptOnce('js/vocab.js');
  }

  async function navigate(route, params = {}, options = {}) {
    currentRouteState = { route, params: params || {} };
    if (!options.isLiveSyncRefresh) {
      pendingStudentLiveRefresh = false;
      closeDialog();
      if (global.ARSpeech) global.ARSpeech.stop();
      global.ARExamination?.stopExamTimer?.();
    }
    if (route === 'learn' && !options.fromHistory && !Object.prototype.hasOwnProperty.call(params, 'subjectFilter')) {
      params = { ...params, subjectFilter: 'all' };
    }
    const user = global.ARAuth.getCurrentUser();
    const main = document.getElementById('main-content');
    if (!main) return;

    if (!user) {
      global.ARDictionary?.syncFloatingContext?.('', {});
      global.ARAuth.renderAuthGate(main, { bootstrapped: true, onAuthenticated: () => restartApp() });
      return;
    }

    if (user.role === 'parent') {
      global.ARDictionary?.syncFloatingContext?.('parent', {});
      updateShellForRole('parent');
      await ensureParentScript();
      await global.ARParent.renderParentDashboard(main);
      return;
    }

    if (!options.fromHistory && !options.isLiveSyncRefresh) writeRouteHistory(route, params, Boolean(options.replaceHistory));

    updateShellForRole('student');
    updateNavHighlight(route);
    global.ARSchedule?.recordStudyActivity?.(route, params);
    if (!options.isLiveSyncRefresh && navigator.onLine && global.ARApi?.getCsrfToken?.()) {
      global.ARApi.sendStudyHeartbeat?.(params?.chapterId || null, route).catch(() => {});
    }

    const savedScrollY = options.isLiveSyncRefresh ? (global.scrollY || 0) : 0;

    try {
      if (route === 'dashboard') {
        ensureExamScript().catch(() => {});
        await global.ARDashboard.renderDashboard(main);
      } else if (route === 'learn') {
        await global.ARPractice.renderSubjectsAndChapters(main, { ...params, mode: 'learn' });
      } else if (route === 'chapter') {
        await Promise.all([ensureVocabScript(), ensureExamScript()]);
        if (options.isLiveSyncRefresh || !global.ARPractice.trySwitchChapterTab || !global.ARPractice.trySwitchChapterTab(main, params.chapterId, params.tab || 'video')) {
          await global.ARPractice.renderChapterPage(main, params.chapterId, params.tab || 'video');
        }
      } else if (route === 'practice') {
        await ensureExamScript();
        if (params.customQuestions) {
          await global.ARPractice.startChapterPractice(main, 'custom', 'Mixed', params.customQuestions, params.customTitle, params.onReassessComplete);
        } else {
          await global.ARPractice.renderPracticeHub(main);
        }
      } else if (route === 'tests') {
        await ensureExamScript();
        await global.ARPractice.renderTestsHub(main);
      } else if (route === 'exam') {
        await ensureExamScript();
        await global.ARExamination.renderExamView(main, params);
      } else if (route === 'results') {
        await ensureExamScript();
        await global.ARResults.renderResultsOrPerformance(main, { ...params, mode: 'results' });
      } else if (route === 'performance') {
        await global.ARResults.renderResultsOrPerformance(main, { ...params, mode: 'performance' });
      } else if (route === 'mistakes') {
        await global.ARMistakes.renderMistakeNotebook(main, params);
      } else if (route === 'daily') {
        await global.ARDaily.renderDailyChallenge(main);
      } else if (route === 'vocab') {
        await ensureVocabScript();
        await global.ARVocab.renderVocabularyHub(main);
      } else if (route === 'vault') {
        await global.ARStudentTools.renderFormulaVault(main);
      } else if (route === 'sprint') {
        await global.ARStudentTools.renderSpeedSprint(main);
      } else if (route === 'dictionary') {
        await global.ARDictionary.renderDictionary(main, params.word || '');
      } else if (route === 'profile') {
        await global.ARProfile.renderProfile(main);
      } else {
        await global.ARDashboard.renderDashboard(main);
      }
    } catch (err) {
      main.innerHTML = `
        <div class="card empty-state">
          <h3>Something went wrong</h3>
          <p class="small-note">${global.ARAnalytics.escapeHtml(err && err.message ? err.message : 'Unable to load view.')}</p>
          <button type="button" class="btn btn-primary btn-sm" onclick="window.ARApp.navigate('dashboard')">Return Home</button>
        </div>
      `;
    }

    global.ARDictionary?.syncFloatingContext?.(route, params);
    if (options.isLiveSyncRefresh) {
      global.scrollTo({ top: savedScrollY, behavior: 'instant' });
    } else {
      global.scrollTo({ top: 0, behavior: 'instant' });
      if (pendingStudentLiveRefresh && route !== 'exam') {
        pendingStudentLiveRefresh = false;
      }
    }
  }

  function updateShellForRole(role) {
    const header = document.getElementById('app-header');
    const bnav = document.getElementById('bottom-nav');
    const desktopNav = document.querySelector('.desktop-nav');
    const historyControls = document.querySelector('.history-controls');
    const dictBtn = document.getElementById('header-dict-btn');
    if (header) header.classList.remove('hidden');
    if (role === 'parent') {
      if (bnav) bnav.classList.add('hidden');
      if (desktopNav) desktopNav.classList.add('hidden');
      if (historyControls) historyControls.classList.add('hidden');
      if (dictBtn) dictBtn.classList.add('hidden');
    } else {
      if (bnav) bnav.classList.remove('hidden');
      if (desktopNav) desktopNav.classList.remove('hidden');
      if (historyControls) historyControls.classList.remove('hidden');
      if (dictBtn) dictBtn.classList.remove('hidden');
    }
  }

  function updateConnectionUI() {
    const pill = document.getElementById('connection-pill');
    if (!pill) return;
    const label = pill.querySelector('.status-label');
    if (navigator.onLine) {
      pill.classList.remove('is-offline');
      if (label) label.textContent = 'Online';
    } else {
      pill.classList.add('is-offline');
      if (label) label.textContent = 'Offline Mode';
    }
  }

  function openInstallHelp() {
    if (deferredInstallPrompt) {
      deferredInstallPrompt.prompt();
      deferredInstallPrompt.userChoice.then(() => { deferredInstallPrompt = null; });
      return;
    }
    openCustomDialog(
      'Install ALI RAJA on iPad or iPhone',
      `
        <ol class="concept-list" style="margin-top:0;">
          <li>Open <strong>https://aliraja.vercel.app</strong> in <strong>Safari</strong>.</li>
          <li>Tap the <strong>Share</strong> icon (square with upward arrow).</li>
          <li>Tap <strong>Add to Home Screen</strong> &rarr; <strong>Add</strong>.</li>
          <li>Launch <strong>ALI RAJA</strong> from your Home Screen for full-screen standalone &amp; offline mode.</li>
        </ol>
      `,
      [{ label: 'Got It', className: 'btn btn-primary', close: true }]
    );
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
    btn.addEventListener('click', openInstallHelp);
  }

  function registerServiceWorker() {
    if (!('serviceWorker' in navigator)) return;
    navigator.serviceWorker.register('./sw.js').then((reg) => {
      reg.addEventListener('updatefound', () => {
        const newWorker = reg.installing;
        if (!newWorker) return;
        newWorker.addEventListener('statechange', () => {
          if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
            newWorker.postMessage({ type: 'SKIP_WAITING' });
            showToast('ALI RAJA updated — refreshing to latest version...', 'info');
          }
        });
      });
    }).catch(() => {});

    let refreshing = false;
    navigator.serviceWorker.addEventListener('controllerchange', async () => {
      if (refreshing || currentRouteState?.route === 'exam') return;
      refreshing = true;
      try {
        flushAppTelemetry(true);
        await global.ARStorage?.flushAllPending?.();
      } catch (_err) {}
      window.location.reload();
    });

    navigator.serviceWorker.addEventListener('message', (event) => {
      if (!event.data) return;
      if (event.data.type === 'VC_INCOMING_CALL' && global.ARAuth?.isStudent()) {
        global.ARVc?.handleIncomingSignal?.(event.data);
        return;
      }
      if (event.data.type === 'PARENT_ALERT_RECEIVED' && event.data.alert && global.ARAuth?.isStudent()) {
        global.ARSchedule?.deliverParentAlert?.(event.data.alert, { fromSwPush: Boolean(event.data.fromSwPush) });
        return;
      }
      if (event.data.type === 'OPEN_ALERT_TARGET' && event.data.url) {
        try {
          const parsed = new URL(event.data.url, window.location.origin);
          const openCh = parsed.searchParams.get('openChapter');
          const openTab = parsed.searchParams.get('tab') || 'notes';
          const openRoute = parsed.searchParams.get('openRoute');
          if (openCh && global.ARAuth?.isStudent()) {
            navigate('chapter', { chapterId: openCh, tab: openTab });
          } else if (openRoute && global.ARAuth?.isStudent()) {
            navigate(openRoute, {});
          }
        } catch (_err) {}
      }
    });
  }

  async function hardRefreshApp() {
    if (!navigator.onLine) {
      showToast('Hard Refresh ke liye internet connection zaroori hai.', 'warning');
      return;
    }
    showToast('Progress cloud me save ho raha hai & app update ho rahi hai...', 'info');
    try {
      flushAppTelemetry(true);
      await global.ARStorage?.flushAllPending?.();
    } catch (_syncErr) {}
    try {
      if (typeof caches !== 'undefined') {
        const keys = await caches.keys();
        await Promise.all(
          keys
            .filter((key) => key !== TTS_CACHE_NAME)
            .map((key) => caches.delete(key).catch(() => false))
        );
      }
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((r) => r.unregister().catch(() => false)));
      }
    } catch (_err) {}
    const nextUrl = new URL(window.location.href);
    nextUrl.searchParams.set('refresh', String(Date.now()));
    window.location.replace(nextUrl.toString());
  }

  let telemetryTimerId = null;
  let telemetryBound = false;
  let telemetryLastInteractMs = Date.now();
  let telemetryLocalBuf = { activeSec: 0, idleSec: 0, areaSecDeltas: {} };
  let telemetryServerBuf = { activeSec: 0, idleSec: 0, areaSecDeltas: {} };
  let studentLiveSyncTimerId = null;
  let studentLiveSyncBound = false;
  let studentLiveSyncRunning = false;
  let lastLiveSyncCheckMs = 0;
  let knownParentUpdatedAt = 0;
  let pendingStudentLiveRefresh = false;

  function getActiveTelemetryAreaKey() {
    const r = currentRouteState?.route || (history.state && history.state.route) || 'dashboard';
    if (r === 'chapter') {
      const tab = global.ARPractice?.getActiveChapterTab?.() || currentRouteState?.params?.tab || 'video';
      return `chapter:${tab}`;
    }
    return r || 'dashboard';
  }

  function canSafelyAutoRefreshStudentView() {
    if (!global.ARAuth?.isStudent?.()) return false;
    const route = currentRouteState.route;
    if (route === 'exam') return false;
    const dlg = document.querySelector('dialog[open]');
    if (dlg) return false;
    const activeEl = document.activeElement;
    if (activeEl && ['INPUT', 'TEXTAREA', 'SELECT'].includes(activeEl.tagName)) return false;
    if (document.querySelector('#main-content .option-btn')) {
      // Mid-question session (Chapter practice, Daily Challenge, Speed Sprint, or Practice Hub quiz)
      return false;
    }
    if (route === 'chapter') {
      // Defer DOM refresh while student is inside a chapter (video, NCERT PDF, notes, timer, or quiz)
      return false;
    }
    if (document.querySelector('#main-content [data-rough-canvas], #cv-player-body iframe, #ar-pdf-reader-shell')) {
      return false;
    }
    return true;
  }

  const HEAVY_PARENT_CONTENT_ACTIONS = new Set([
    'save_questions',
    'import_notes_json',
    'import_doc_json',
    'import_doc_questions_batch',
    'import_vocab_json',
    'import_pyq_json',
    'import_math_concept_guide',
    'pregenerate_chapter_ai',
    'upload_chapter_pdf_chunk',
    'upload_pyq_pdf_chunk',
    'delete_chapter_pdf',
    'delete_pyq_pdf',
    'delete_pyq_paper',
    'set_chapter_videos',
    'import_youtube_playlist',
    'autofill_chapter_videos',
    'autofill_batch_videos',
    'update_chapter_meta',
    'clear_parent_doc_questions',
    'clear_chapter_ai_notes',
    'clear_chapter_vocab',
    'clear_math_concept_guide',
    'toggle_question_disabled',
    'delete_custom_question',
    'restore_backup'
  ]);

  async function applyIncomingParentUpdate(remoteParentTs, actionLabel = '') {
    if (!remoteParentTs || remoteParentTs <= knownParentUpdatedAt) return false;
    knownParentUpdatedAt = remoteParentTs;
    const useFullBootstrap = HEAVY_PARENT_CONTENT_ACTIONS.has(String(actionLabel || '')) || !global.ARStorage?.hydrateLiveDelta;
    const synced = useFullBootstrap
      ? await global.ARStorage.hydrateFromServer()
      : ((await global.ARStorage.hydrateLiveDelta()) || (await global.ARStorage.hydrateFromServer()));
    if (!synced) return false;
    global.ARPractice?.resetChapterRemoteSyncCache?.();
    if (actionLabel === 'send_custom_push' || !actionLabel) {
      global.ARSchedule?.checkParentAlert?.(true);
    }
    // Acknowledge delivery back to server right away
    if (navigator.onLine && global.ARApi?.getCsrfToken?.()) {
      global.ARApi.fetchSyncPulse?.(knownParentUpdatedAt).catch(() => {});
    }
    if (canSafelyAutoRefreshStudentView()) {
      pendingStudentLiveRefresh = false;
      await navigate(currentRouteState.route || 'dashboard', currentRouteState.params || {}, { isLiveSyncRefresh: true });
      showToast('Parent ne naya task / update bheja — live synced ✓', 'info');
    } else {
      const inChapterWithoutActiveQuiz = currentRouteState.route === 'chapter'
        && !document.querySelector('#main-content .option-btn')
        && !document.querySelector('dialog[open]');
      const liveChapterActions = new Set([
        'toggle_chapter_lock',
        'parent_manage_today_chapter',
        'unlock_gemini_lock',
        'parent_set_chapter_section',
        'set_targets',
        'pin_priority_chapter',
        'upload_chapter_pdf_chunk',
        'delete_chapter_pdf',
        'set_chapter_videos',
        'import_youtube_playlist',
        'import_notes_json',
        'import_doc_json',
        'import_doc_questions_batch',
        'import_vocab_json',
        'import_math_concept_guide',
        'pregenerate_chapter_ai',
        'update_chapter_meta',
        'save_questions'
      ]);
      if (inChapterWithoutActiveQuiz && liveChapterActions.has(String(actionLabel || ''))) {
        pendingStudentLiveRefresh = false;
        await navigate(currentRouteState.route, currentRouteState.params || {}, { isLiveSyncRefresh: true });
        showToast('Parent update live synced ✓', 'info');
      } else {
        pendingStudentLiveRefresh = true;
        await global.ARPractice?.refreshActiveChapter?.();
        showToast('Parent update synced ✓', 'info');
      }
    }
    return true;
  }

  async function checkStudentLiveSync(force = false) {
    if (studentLiveSyncRunning) return;
    if (!global.ARAuth?.isStudent?.() || !navigator.onLine || !global.ARApi?.getCsrfToken?.()) return;
    if (document.visibilityState !== 'visible') return;
    const now = Date.now();
    if (!force && (now - lastLiveSyncCheckMs) < 1200) return;
    lastLiveSyncCheckMs = now;
    studentLiveSyncRunning = true;
    try {
      const pulse = await global.ARApi.fetchSyncPulse(knownParentUpdatedAt);
      if (pulse?.activeVcCall && pulse.activeVcCall.status === 'ringing') {
        global.ARVc?.handleIncomingSignal?.(pulse.activeVcCall);
      }
      const remoteParentTs = Number(pulse?.parentUpdatedAt || 0);
      if (knownParentUpdatedAt === 0 && remoteParentTs > 0) {
        const storedPulse = await global.ARStorage.getKV('syncPulse', {});
        const baseline = Number(storedPulse?.parentUpdatedAt || 0);
        if (baseline > 0 && remoteParentTs > baseline) {
          await applyIncomingParentUpdate(remoteParentTs, pulse?.lastParentAction || '');
        } else {
          knownParentUpdatedAt = remoteParentTs;
        }
      } else if (remoteParentTs > knownParentUpdatedAt) {
        await applyIncomingParentUpdate(remoteParentTs, pulse?.lastParentAction || '');
      } else if (pendingStudentLiveRefresh && canSafelyAutoRefreshStudentView()) {
        pendingStudentLiveRefresh = false;
        await navigate(currentRouteState.route || 'dashboard', currentRouteState.params || {}, { isLiveSyncRefresh: true });
      }
    } catch (_err) {
    } finally {
      studentLiveSyncRunning = false;
    }
  }

  function startStudentLiveSync() {
    if (studentLiveSyncTimerId) return;
    global.ARStorage?.getKV?.('syncPulse', {}).then((sp) => {
      if (sp && sp.parentUpdatedAt && knownParentUpdatedAt === 0) {
        knownParentUpdatedAt = Number(sp.parentUpdatedAt || 0);
      }
    }).catch(() => {});
    if (!studentLiveSyncBound) {
      studentLiveSyncBound = true;
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') checkStudentLiveSync(true);
      });
      global.addEventListener('focus', () => checkStudentLiveSync(true));
      try {
        if (typeof BroadcastChannel !== 'undefined') {
          const ch = new BroadcastChannel('ali-raja-live-sync');
          ch.onmessage = (ev) => {
            if (ev?.data?.source === 'parent') checkStudentLiveSync(true);
          };
        }
      } catch (_bcErr) {}
    }
    checkStudentLiveSync(true);
    studentLiveSyncTimerId = global.setInterval(() => {
      checkStudentLiveSync(false);
    }, 5000);
  }

  function stopStudentLiveSync() {
    if (studentLiveSyncTimerId) {
      global.clearInterval(studentLiveSyncTimerId);
      studentLiveSyncTimerId = null;
    }
  }

  function stopAppTelemetry() {
    if (telemetryTimerId) {
      global.clearInterval(telemetryTimerId);
      telemetryTimerId = null;
    }
    stopStudentLiveSync();
  }

  function flushAppTelemetry(syncRemote = false) {
    const locA = telemetryLocalBuf.activeSec;
    const locI = telemetryLocalBuf.idleSec;
    const locAreas = telemetryLocalBuf.areaSecDeltas;
    if (locA > 0 || locI > 0) {
      telemetryLocalBuf.activeSec = 0;
      telemetryLocalBuf.idleSec = 0;
      telemetryLocalBuf.areaSecDeltas = {};
      global.ARStorage?.recordAppActivity?.({ activeSec: locA, idleSec: locI, areaSecDeltas: locAreas }).catch(() => {});
    }
    if (syncRemote && navigator.onLine && global.ARApi?.getCsrfToken?.()) {
      const srvA = telemetryServerBuf.activeSec;
      const srvI = telemetryServerBuf.idleSec;
      const srvAreas = telemetryServerBuf.areaSecDeltas;
      if (srvA > 0 || srvI > 0) {
        telemetryServerBuf.activeSec = 0;
        telemetryServerBuf.idleSec = 0;
        telemetryServerBuf.areaSecDeltas = {};
        const hState = history.state || {};
        global.ARApi.postTelemetry({
          dateKey: global.ARStorage?.todayKey?.(),
          activeSecDelta: srvA,
          idleSecDelta: srvI,
          areaSecDeltas: srvAreas,
          seenParentAt: knownParentUpdatedAt || 0,
          route: getActiveTelemetryAreaKey(),
          chapterId: hState.params?.chapterId || currentRouteState?.params?.chapterId || null
        }).then((res) => {
          const remoteParentTs = Number(res?.parentUpdatedAt || 0);
          if (remoteParentTs > knownParentUpdatedAt && knownParentUpdatedAt > 0) {
            applyIncomingParentUpdate(remoteParentTs, res?.lastParentAction || '');
          } else if (knownParentUpdatedAt === 0 && remoteParentTs > 0) {
            knownParentUpdatedAt = remoteParentTs;
          }
        }).catch(() => {
          telemetryServerBuf.activeSec += srvA;
          telemetryServerBuf.idleSec += srvI;
          for (const [k, v] of Object.entries(srvAreas || {})) {
            telemetryServerBuf.areaSecDeltas[k] = (telemetryServerBuf.areaSecDeltas[k] || 0) + v;
          }
        });
      }
    }
  }

  function startAppTelemetry() {
    if (telemetryTimerId) return;
    if (!telemetryBound) {
      telemetryBound = true;
      const mark = () => { telemetryLastInteractMs = Date.now(); };
      ['pointerdown', 'keydown', 'touchstart', 'wheel', 'scroll'].forEach((ev) => {
        window.addEventListener(ev, mark, { passive: true });
      });
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'hidden') flushAppTelemetry(true);
        else telemetryLastInteractMs = Date.now();
      });
      window.addEventListener('pagehide', () => flushAppTelemetry(true));
    }
    telemetryLastInteractMs = Date.now();
    telemetryTimerId = global.setInterval(() => {
      if (!global.ARAuth?.isStudent?.() || document.visibilityState !== 'visible') return;
      const isActive = (Date.now() - telemetryLastInteractMs) <= 90000;
      if (isActive) {
        const areaKey = getActiveTelemetryAreaKey();
        telemetryLocalBuf.activeSec += 1;
        telemetryServerBuf.activeSec += 1;
        telemetryLocalBuf.areaSecDeltas[areaKey] = (telemetryLocalBuf.areaSecDeltas[areaKey] || 0) + 1;
        telemetryServerBuf.areaSecDeltas[areaKey] = (telemetryServerBuf.areaSecDeltas[areaKey] || 0) + 1;
      } else {
        telemetryLocalBuf.idleSec += 1;
        telemetryServerBuf.idleSec += 1;
      }
      if ((telemetryLocalBuf.activeSec + telemetryLocalBuf.idleSec) >= 12) {
        flushAppTelemetry(true);
      }
    }, 1000);
    startStudentLiveSync();
  }

  async function restartApp(defaultUsername = 'ali.raja') {
    const main = document.getElementById('main-content');
    const authRes = await global.ARAuth.initSession();
    if (!authRes.authenticated) {
      stopAppTelemetry();
      global.ARAuth.renderAuthGate(main, {
        bootstrapped: authRes.bootstrapped,
        defaultUsername,
        onAuthenticated: () => restartApp()
      });
      return;
    }

    const urlParams = new URLSearchParams(window.location.search || '');
    const deepChapterId = urlParams.get('openChapter');
    const deepTab = urlParams.get('tab') || 'notes';
    const deepRoute = urlParams.get('openRoute');
    const hasRefreshParam = urlParams.has('refresh');
    const deepParentAlert = urlParams.get('parentAlert');
    const deepJoinVc = urlParams.has('joinVc');
    const deepVcCallId = urlParams.get('callId') || null;
    if (deepChapterId || deepRoute || hasRefreshParam || deepParentAlert || deepJoinVc) {
      try {
        history.replaceState(history.state, '', `${location.pathname}${location.hash || ''}`);
      } catch (_err) {}
    }

    const cachedSubs = await global.ARStorage.getSubjects();
    const hasWarmCache = Array.isArray(cachedSubs) && cachedSubs.length >= 10 && !hasRefreshParam;
    const canInstantLaunch = authRes.user.role === 'student' && hasWarmCache;
    const canParentFastLaunch = authRes.user.role === 'parent' && hasWarmCache;
    let backgroundSyncPromise = null;
    if (navigator.onLine) {
      if (canParentFastLaunch) {
        // Fast parent launch: sync lightweight liveDelta immediately (~100ms) and refresh heavy bootstrap in background
        await (global.ARStorage.hydrateLiveDelta ? global.ARStorage.hydrateLiveDelta() : Promise.resolve());
        backgroundSyncPromise = (async () => {
          try {
            const ok = await global.ARStorage.hydrateFromServer();
            if (ok && global.ARAuth?.isParent?.()) {
              await ensureParentScript();
              await global.ARParent.renderParentDashboard(main, { preserveScrollY: global.scrollY || 0, skipSync: true });
            }
          } catch (_e) {}
        })();
      } else if (!canInstantLaunch) {
        await (global.ARStorage.flushAllPending ? global.ARStorage.flushAllPending() : global.ARStorage.flushSyncQueue());
        const hydratedOk = await (global.ARStorage.hydrateFastFirst ? global.ARStorage.hydrateFastFirst() : global.ARStorage.hydrateFromServer());
        if (!hydratedOk) {
          const errMsg = global.ARStorage.getLastHydrateError?.() || 'Server sync slow ya fail hua';
          showToast(`Data sync warning: ${errMsg}. Refresh karke retry karein.`, 'warning');
        } else if (global.ARStorage.hydrateContentPackInBackground) {
          global.ARStorage.hydrateContentPackInBackground().then(async (packOk) => {
            if (!packOk) return;
            if (global.ARAuth?.isParent?.()) {
              await ensureParentScript();
              await global.ARParent.renderParentDashboard(main, { preserveScrollY: global.scrollY || 0, skipSync: true });
            } else if (canSafelyAutoRefreshStudentView()) {
              await navigate(currentRouteState.route || 'dashboard', currentRouteState.params || {}, { isLiveSyncRefresh: true });
            }
          }).catch(() => {});
        }
      } else {
        backgroundSyncPromise = (async () => {
          try {
            await (global.ARStorage.flushAllPending ? global.ARStorage.flushAllPending() : global.ARStorage.flushSyncQueue());
            const ok = await global.ARStorage.hydrateFromServer();
            if (ok && canSafelyAutoRefreshStudentView()) {
              await navigate(currentRouteState.route || 'dashboard', currentRouteState.params || {}, { isLiveSyncRefresh: true });
            } else if (ok) {
              pendingStudentLiveRefresh = true;
            }
          } catch (_e) {}
        })();
      }
    }
    if (hasRefreshParam) {
      showToast('App updated to latest version ✓', 'success');
    }

    if (authRes.user.role === 'parent') {
      stopAppTelemetry();
      updateShellForRole('parent');
      await ensureParentScript();
      await global.ARParent.renderParentDashboard(main);
      return;
    }

    updateShellForRole('student');
    startAppTelemetry();
    global.ARStudentTools?.restoreFocusTimer?.();

    const activeExam = await global.ARStorage.getActiveExam();
    if (activeExam && activeExam.questions && activeExam.questions.length > 0) {
      await navigate('exam', { autoResume: true }, { replaceHistory: true });
    } else if (deepChapterId) {
      await navigate('chapter', { chapterId: deepChapterId, tab: deepTab }, { replaceHistory: true });
    } else if (deepRoute) {
      await navigate(deepRoute, {}, { replaceHistory: true });
    } else if (history.state && history.state.appRoute) {
      await navigate(history.state.route, history.state.params || {}, { replaceHistory: true });
    } else {
      await navigate('dashboard', {}, { replaceHistory: true });
    }
    global.ARSchedule?.start();
    if (deepJoinVc) {
      global.setTimeout(() => global.ARVc?.handleIncomingSignal?.({ callId: deepVcCallId }), 300);
    }
  }

  const NAV_ICON_MAP = {
    dashboard: 'home',
    learn: 'book',
    practice: 'practice',
    tests: 'tests',
    dictionary: 'dictionary',
    profile: 'profile'
  };

  async function bootstrap() {
    document.querySelectorAll('.bnav-icon[data-icon]').forEach((el) => {
      const key = el.getAttribute('data-icon');
      if (BOTTOM_ICONS[key]) el.innerHTML = BOTTOM_ICONS[key];
    });
    document.querySelectorAll('.desktop-nav .nav-pill[data-route]').forEach((btn) => {
      const r = btn.getAttribute('data-route');
      const iconKey = NAV_ICON_MAP[r];
      if (iconKey && !btn.querySelector('.par-ico')) {
        btn.innerHTML = `${ico(iconKey, 15)} <span>${btn.textContent.trim()}</span>`;
      }
    });
    const dictHdrBtn = document.getElementById('header-dict-btn');
    if (dictHdrBtn && !dictHdrBtn.querySelector('.par-ico')) {
      dictHdrBtn.innerHTML = `${ico('dictionary', 15)} <span>Dict</span>`;
    }

    applyTheme(getTheme());
    document.getElementById('theme-toggle-btn')?.addEventListener('click', toggleTheme);

    setupHistoryControls();

    document.getElementById('dialog-close-btn')?.addEventListener('click', closeDialog);
    document.getElementById('header-dict-btn')?.addEventListener('click', () => navigate('dictionary'));
    document.querySelectorAll('[data-route]').forEach((btn) => {
      btn.addEventListener('click', () => navigate(btn.getAttribute('data-route')));
    });

    updateConnectionUI();
    window.addEventListener('online', async () => {
      updateConnectionUI();
      if (global.ARAuth?.getCurrentUser?.() && !global.ARApi?.getCsrfToken?.()) {
        const authRes = await global.ARAuth.initSession().catch(() => null);
        if (authRes && !authRes.authenticated && !authRes.offline) {
          showToast('Session expired — please sign in again to sync offline work.', 'warning');
          navigate('dashboard');
          return;
        }
      }
      const flushed = await (global.ARStorage.flushAllPending ? global.ARStorage.flushAllPending() : global.ARStorage.flushSyncQueue());
      const synced = await global.ARStorage.hydrateFromServer();
      if (synced && canSafelyAutoRefreshStudentView()) {
        await navigate(currentRouteState.route || 'dashboard', currentRouteState.params || {}, { isLiveSyncRefresh: true });
      }
      if (flushed > 0) {
        showToast(`Back online — ${flushed} offline update(s) synced to MongoDB!`, 'success');
      } else {
        showToast('Back online!', 'success');
      }
    });
    window.addEventListener('offline', () => {
      updateConnectionUI();
      showToast('Offline Mode — downloaded notes, glossary, and exams keep working.', 'warning');
    });

    setupInstallButton();
    registerServiceWorker();

    await global.ARStorage.initSeedData();
    await restartApp();

    const splash = document.getElementById('app-splash');
    if (splash) splash.classList.add('is-hidden');
  }

  let cachedSpeechVoices = [];
  if (typeof global.speechSynthesis !== 'undefined') {
    const refreshVoices = () => {
      try {
        cachedSpeechVoices = global.speechSynthesis.getVoices() || [];
      } catch (_err) {
        cachedSpeechVoices = [];
      }
    };
    refreshVoices();
    if (typeof global.speechSynthesis.addEventListener === 'function') {
      global.speechSynthesis.addEventListener('voiceschanged', refreshVoices);
    }
  }

  function pickIndianVoice(lang = 'en-IN') {
    const voices = cachedSpeechVoices.length > 0
      ? cachedSpeechVoices
      : (typeof global.speechSynthesis !== 'undefined' ? (global.speechSynthesis.getVoices() || []) : []);
    if (!voices.length) return null;

    const qualityRank = (v) => (/enhanced|premium|natural|google|siri/i.test(v.name || '') ? 0 : 1);
    const sortBest = (list) => [...list].sort((a, b) => qualityRank(a) - qualityRank(b));

    const wantHindi = String(lang || '').toLowerCase().startsWith('hi');
    if (wantHindi) {
      const hiIn = sortBest(voices.filter((v) => /^hi[-_]in$/i.test(v.lang)));
      if (hiIn.length > 0) return hiIn.find((v) => /lekha|swara|madhur|kalpana|heera|hemant|google|enhanced/i.test(v.name)) || hiIn[0];
      const hiAny = sortBest(voices.filter((v) => /^hi/i.test(v.lang) || /lekha|swara|madhur|kalpana|heera|hemant|hindi/i.test(v.name)));
      return hiAny[0] || null;
    }

    // Strongly prefer Enhanced/Natural Indian English (en-IN) voices over compact robotic voices
    const enInVoices = sortBest(voices.filter((v) => /^en[-_]in$/i.test(v.lang)));
    if (enInVoices.length > 0) {
      return enInVoices.find((v) => /rishi|veena|neerja|prabhat|heera|ravi|isha|google|enhanced/i.test(v.name)) || enInVoices[0];
    }
    const fallbackEn = sortBest(voices.filter((v) =>
      /rishi|veena|neerja|prabhat|heera|ravi|isha|sangeeta|neel|india/i.test(v.name) ||
      /^en[-_]gb$/i.test(v.lang) ||
      /^en/i.test(v.lang)
    ));
    return fallbackEn[0] || null;
  }

  function buildUtterance(text, lang = 'en-IN', customRate = null) {
    const clean = String(text || '').trim().slice(0, 3500);
    const isHindi = String(lang || '').toLowerCase().startsWith('hi');
    const resolvedLang = isHindi ? 'hi-IN' : 'en-IN';
    const utter = new global.SpeechSynthesisUtterance(clean);
    utter.lang = resolvedLang;
    const voice = pickIndianVoice(resolvedLang);
    if (voice) utter.voice = voice;

    // Natural conversational pace (0.96 for sentences, 0.92 for single words)
    const wordCount = clean ? clean.split(/\s+/).length : 1;
    utter.rate = typeof customRate === 'number'
      ? customRate
      : (isHindi || wordCount > 2 ? 0.96 : 0.92);
    utter.pitch = 1.0;
    return utter;
  }

  const TTS_CACHE_NAME = 'ar-tts-audio-v1';
  const ttsMemCache = new Map();
  let speechSeq = 0;
  let activeSpeechOnEnd = null;
  let aiAudioUnlocked = false;
  const aiAudioEl = typeof Audio !== 'undefined' ? new Audio() : null;
  if (aiAudioEl) {
    aiAudioEl.setAttribute('playsinline', '');
  }

  function flushActiveSpeechOnEnd() {
    const cb = activeSpeechOnEnd;
    activeSpeechOnEnd = null;
    if (typeof cb === 'function') {
      try { cb(); } catch (_err) {}
    }
  }

  // Unlock iPad Safari HTMLAudioElement on first user tap so timed alerts can play Neural AI audio
  function unlockAiAudioOnFirstTap() {
    if (!aiAudioEl || aiAudioUnlocked) return;
    const unlock = () => {
      if (aiAudioUnlocked) return;
      aiAudioUnlocked = true;
      try {
        // Tiny 1-sample silent WAV to satisfy iOS Safari gesture unlock
        aiAudioEl.src = 'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';
        const p = aiAudioEl.play();
        if (p && typeof p.then === 'function') {
          p.then(() => { aiAudioEl.pause(); aiAudioEl.currentTime = 0; }).catch(() => {});
        }
      } catch (_err) {}
    };
    document.addEventListener('pointerdown', unlock, { once: true, passive: true });
    document.addEventListener('keydown', unlock, { once: true, passive: true });
  }
  if (typeof document !== 'undefined') {
    unlockAiAudioOnFirstTap();
  }

  function ttsCacheKey(text, lang, voiceName) {
    return `${voiceName || 'Aoede'}|${lang || 'hi-IN'}|${String(text || '').trim()}`;
  }

  async function getCachedTtsDataUrl(key) {
    if (ttsMemCache.has(key)) return ttsMemCache.get(key);
    if (typeof caches === 'undefined') return null;
    try {
      const cache = await caches.open(TTS_CACHE_NAME);
      const reqUrl = `${location.origin}/__tts_cache/${encodeURIComponent(key)}`;
      const match = await cache.match(reqUrl);
      if (!match) return null;
      const txt = await match.text();
      if (txt) ttsMemCache.set(key, txt);
      return txt || null;
    } catch (_err) {
      return null;
    }
  }

  async function putCachedTtsDataUrl(key, dataUrl) {
    ttsMemCache.set(key, dataUrl);
    if (typeof caches === 'undefined') return;
    try {
      const cache = await caches.open(TTS_CACHE_NAME);
      const reqUrl = `${location.origin}/__tts_cache/${encodeURIComponent(key)}`;
      await cache.put(reqUrl, new Response(dataUrl, { headers: { 'Content-Type': 'text/plain' } }));
    } catch (_err) {}
  }

  function speakNativeFallback(text, lang = 'en-IN', customRate = null, mySeq = speechSeq) {
    if (typeof global.speechSynthesis === 'undefined' || typeof global.SpeechSynthesisUtterance === 'undefined') {
      if (mySeq === speechSeq) flushActiveSpeechOnEnd();
      return false;
    }
    try {
      global.speechSynthesis.cancel();
      const utter = buildUtterance(text, lang, customRate);
      const done = () => {
        if (mySeq === speechSeq) flushActiveSpeechOnEnd();
      };
      utter.onend = done;
      utter.onerror = done;
      global.speechSynthesis.speak(utter);
      return true;
    } catch (_err) {
      if (mySeq === speechSeq) flushActiveSpeechOnEnd();
      return false;
    }
  }

  function normalizeMathSpeechText(text) {
    return String(text || '')
      .replace(/!=/g, ' not equal to ')
      .replace(/≠/g, ' not equal to ')
      .replace(/≤/g, ' less than or equal to ')
      .replace(/≥/g, ' greater than or equal to ')
      .replace(/([a-zA-Z0-9]+)\s*\/\s*([a-zA-Z0-9]+)/g, '$1 upon $2')
      .replace(/\^2\b/g, ' square')
      .replace(/\^3\b/g, ' cube')
      .replace(/\^([a-zA-Z0-9-]+)/g, ' to the power $1')
      .replace(/²/g, ' square ')
      .replace(/³/g, ' cube ')
      .replace(/π/g, ' pi ')
      .replace(/∠/g, ' angle ')
      .replace(/△/g, ' triangle ')
      .replace(/°/g, ' degree ')
      .replace(/%/g, ' percent ')
      .replace(/×/g, ' into ')
      .replace(/÷/g, ' divided by ')
      .replace(/√/g, ' square root of ')
      .replace(/→/g, ' implies ')
      .replace(/=/g, ' equals ')
      .replace(/\+/g, ' plus ')
      .replace(/−/g, ' minus ')
      .replace(/\s-\s/g, ' minus ')
      .replace(/\s*•\s*/g, ', ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  async function playAiSpeech(text, lang = 'hi-IN', voiceName = 'Aoede', mySeq = 0, fallbackRate = null, opts = {}) {
    if (!aiAudioEl) return speakNativeFallback(text, lang, fallbackRate, mySeq);
    const clean = normalizeMathSpeechText(text).slice(0, 550);
    const key = ttsCacheKey(clean, lang, voiceName);

    let dataUrl = await getCachedTtsDataUrl(key);
    if (!dataUrl && navigator.onLine && global.ARApi?.getCsrfToken?.() && global.ARApi?.fetchTtsAudio) {
      if (typeof opts?.onLoading === 'function') {
        try { opts.onLoading(); } catch (_e) {}
      }
      try {
        const timeoutMs = Number(opts?.timeoutMs) || 9000;
        const res = await Promise.race([
          global.ARApi.fetchTtsAudio({ text: clean, lang, voiceName }),
          new Promise((_, rej) => setTimeout(() => rej(new Error('TTS_TIMEOUT')), timeoutMs))
        ]);
        if (res && res.audioBase64) {
          dataUrl = `data:${res.mimeType || 'audio/wav'};base64,${res.audioBase64}`;
          putCachedTtsDataUrl(key, dataUrl);
        }
      } catch (_err) {
        dataUrl = null;
      }
    }

    if (mySeq !== speechSeq) return false;
    if (!dataUrl) {
      if (typeof opts?.onStart === 'function') {
        try { opts.onStart('native'); } catch (_e) {}
      }
      return speakNativeFallback(clean, lang, fallbackRate, mySeq);
    }

    try {
      if (typeof opts?.onStart === 'function') {
        try { opts.onStart('ai'); } catch (_e) {}
      }
      aiAudioEl.pause();
      aiAudioEl.src = dataUrl;
      aiAudioEl.currentTime = 0;
      const onFinish = () => {
        if (mySeq === speechSeq) flushActiveSpeechOnEnd();
      };
      aiAudioEl.addEventListener('ended', onFinish, { once: true });
      aiAudioEl.addEventListener('error', onFinish, { once: true });
      await aiAudioEl.play();
      return true;
    } catch (_playErr) {
      if (mySeq !== speechSeq) return false;
      if (_playErr && _playErr.name === 'NotAllowedError') {
        const retryOnTap = () => {
          if (mySeq !== speechSeq) return;
          aiAudioEl.pause();
          aiAudioEl.src = dataUrl;
          aiAudioEl.currentTime = 0;
          aiAudioEl.play().catch(() => {});
        };
        document.addEventListener('pointerdown', retryOnTap, { once: true, passive: true });
        document.addEventListener('keydown', retryOnTap, { once: true, passive: true });
      }
      return speakNativeFallback(clean, lang, fallbackRate, mySeq);
    }
  }

  global.ARSpeech = {
    isSupported: () => Boolean(aiAudioEl) || (typeof global.speechSynthesis !== 'undefined' && typeof global.SpeechSynthesisUtterance !== 'undefined'),
    primeForGesture: () => {
      if (!aiAudioEl) return;
      try {
        if (!aiAudioEl.paused) return;
        aiAudioEl.src = 'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';
        const p = aiAudioEl.play();
        if (p && typeof p.then === 'function') {
          p.then(() => {
            if (aiAudioEl.src.startsWith('data:audio/wav;base64,UklGRigAAABX')) {
              aiAudioEl.pause();
              aiAudioEl.currentTime = 0;
            }
          }).catch(() => {});
        }
      } catch (_err) {}
    },
    stop: () => {
      speechSeq += 1;
      flushActiveSpeechOnEnd();
      try {
        if (aiAudioEl) {
          aiAudioEl.pause();
          aiAudioEl.currentTime = 0;
        }
      } catch (_err) {}
      try {
        if (typeof global.speechSynthesis !== 'undefined') global.speechSynthesis.cancel();
      } catch (_err) {}
    },
    speak: (text, lang = 'en-IN', customRate = null, opts = {}) => {
      const clean = String(text || '').trim();
      if (!clean) {
        if (typeof opts?.onEnd === 'function') {
          try { opts.onEnd(); } catch (_err) {}
        }
        return false;
      }
      speechSeq += 1;
      flushActiveSpeechOnEnd();
      const mySeq = speechSeq;
      activeSpeechOnEnd = typeof opts?.onEnd === 'function' ? opts.onEnd : null;
      try {
        if (aiAudioEl) aiAudioEl.pause();
        if (typeof global.speechSynthesis !== 'undefined') global.speechSynthesis.cancel();
      } catch (_err) {}

      const cacheHit = ttsMemCache.has(ttsCacheKey(normalizeMathSpeechText(clean).slice(0, 550), lang, opts.voiceName || 'Aoede'));
      const useAi = opts.preferAi !== false && aiAudioEl && clean.length >= 6 &&
        (cacheHit || (navigator.onLine && Boolean(global.ARApi?.getCsrfToken?.())));

      if (useAi) {
        playAiSpeech(clean, lang, opts.voiceName || 'Aoede', mySeq, customRate, opts);
        return true;
      }
      if (typeof opts?.onStart === 'function') {
        try { opts.onStart('native'); } catch (_e) {}
      }
      if (!speakNativeFallback(clean, lang, customRate, mySeq)) {
        showToast('Audio read-aloud is not supported in this browser.', 'warning');
        return false;
      }
      return true;
    },
    prefetch: async (texts = [], lang = 'hi-IN', voiceName = 'Aoede') => {
      if (!aiAudioEl || !navigator.onLine || !global.ARApi?.getCsrfToken?.() || !global.ARApi?.fetchTtsAudio) return;
      const list = (Array.isArray(texts) ? texts : [texts])
        .map((t) => normalizeMathSpeechText(t).slice(0, 550))
        .filter((t) => t.length >= 6);
      for (const clean of list) {
        const key = ttsCacheKey(clean, lang, voiceName);
        if (ttsMemCache.has(key)) continue;
        const cached = await getCachedTtsDataUrl(key);
        if (cached) continue;
        try {
          const res = await global.ARApi.fetchTtsAudio({ text: clean, lang, voiceName });
          if (res && res.audioBase64) {
            await putCachedTtsDataUrl(key, `data:${res.mimeType || 'audio/wav'};base64,${res.audioBase64}`);
          }
        } catch (_err) {
          break;
        }
      }
    },
    speakBilingual: (englishText, hindiText) => {
      const enClean = String(englishText || '').trim();
      const hiClean = String(hindiText || '').trim();
      if (!enClean && !hiClean) return false;
      speechSeq += 1;
      flushActiveSpeechOnEnd();
      const mySeq = speechSeq;
      try {
        if (aiAudioEl) aiAudioEl.pause();
        if (typeof global.speechSynthesis !== 'undefined') global.speechSynthesis.cancel();
      } catch (_err) {}

      const combined = [enClean, hiClean].filter(Boolean).join('. ');
      if (aiAudioEl && navigator.onLine && global.ARApi?.getCsrfToken?.()) {
        playAiSpeech(combined, hiClean ? 'hi-IN' : 'en-IN', 'Aoede', mySeq, 0.95);
        return true;
      }
      try {
        if (enClean) global.speechSynthesis.speak(buildUtterance(enClean, 'en-IN', 0.94));
        if (hiClean) global.speechSynthesis.speak(buildUtterance(hiClean, 'hi-IN', 0.96));
        return true;
      } catch (_err) {
        return false;
      }
    }
  };

  const PYQ_YEARS = [2016, 2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026];
  let pdfJsLoaderPromise = null;

  function loadPdfJs() {
    if (global.pdfjsLib) return Promise.resolve(global.pdfjsLib);
    if (pdfJsLoaderPromise) return pdfJsLoaderPromise;
    pdfJsLoaderPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js';
      script.async = true;
      script.onload = () => {
        if (global.pdfjsLib) {
          global.pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
          resolve(global.pdfjsLib);
        } else {
          reject(new Error('pdf.js failed to load'));
        }
      };
      script.onerror = () => reject(new Error('pdf.js CDN unreachable'));
      document.head.appendChild(script);
    });
    return pdfJsLoaderPromise;
  }

  async function renderPdfFirstPagePreview(uint8Bytes) {
    try {
      const pdfjs = await loadPdfJs();
      const loadingTask = pdfjs.getDocument({ data: uint8Bytes.slice() });
      const pdfDoc = await loadingTask.promise;
      const page = await pdfDoc.getPage(1);
      const baseViewport = page.getViewport({ scale: 1 });
      const scale = Math.min(2.2, Math.max(0.6, 440 / (baseViewport.width || 440)));
      const viewport = page.getViewport({ scale });
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(viewport.width);
      canvas.height = Math.round(viewport.height);
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: ctx, viewport }).promise;
      let dataUrl = canvas.toDataURL('image/jpeg', 0.85);
      if (dataUrl.length > 450 * 1024) {
        dataUrl = canvas.toDataURL('image/jpeg', 0.72);
      }
      return dataUrl;
    } catch (_err) {
      return null;
    }
  }

  function decodeBase64ToBytes(b64) {
    const binary = atob(String(b64 || ''));
    const len = binary.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) bytes[i] = binary.charCodeAt(i);
    return bytes;
  }

  async function downloadPyqPdfBytes(year, pyqMeta, forceNetwork = false) {
    if (!forceNetwork && pyqMeta && pyqMeta.uploadId) {
      const cached = await global.ARStorage.getPyqPdf(year);
      if (cached && cached.uploadId === pyqMeta.uploadId && cached.bytes) {
        return cached.bytes instanceof Uint8Array ? cached.bytes : new Uint8Array(cached.bytes);
      }
    }
    if (!navigator.onLine) {
      throw new Error(`Connect online once to download JMI ${year} Paper PDF.`);
    }
    const totalChunks = Math.max(1, Number(pyqMeta?.totalChunks) || 1);
    const parts = [];
    let totalLen = 0;
    for (let idx = 0; idx < totalChunks; idx++) {
      const res = await global.ARApi.fetchPyqPdfChunk(year, idx);
      const chunkBytes = decodeBase64ToBytes(res.dataBase64);
      parts.push(chunkBytes);
      totalLen += chunkBytes.length;
    }
    const bytes = new Uint8Array(totalLen);
    let offset = 0;
    for (const part of parts) {
      bytes.set(part, offset);
      offset += part.length;
    }
    if (pyqMeta) {
      await global.ARStorage.savePyqPdf(year, {
        uploadId: pyqMeta.uploadId,
        fileName: pyqMeta.fileName,
        fileSize: pyqMeta.fileSize || bytes.length,
        bytes
      });
    }
    return bytes;
  }

  function buildPyq3dBookHtml(year, paperMeta, escFn) {
    const esc = escFn || (global.ARAnalytics ? global.ARAnalytics.escapeHtml : (s) => String(s || ''));
    const hasPaper = Boolean(paperMeta && paperMeta.uploadId);
    const previewUrl = paperMeta?.coverPreviewDataUrl || paperMeta?.livePreviewUrl || '';
    const liveBlobPdfUrl = paperMeta?.liveBlobPdfUrl || '';

    let coverInner = '';
    if (previewUrl) {
      coverInner = `<img src="${esc(previewUrl)}" alt="JMI ${year} Question Paper Page 1" class="pyq-3d-page-img">`;
    } else if (liveBlobPdfUrl) {
      coverInner = `<iframe src="${esc(liveBlobPdfUrl)}#page=1&toolbar=0&navpanes=0&scrollbar=0" title="Page 1 Preview" class="pyq-3d-page-frame"></iframe>`;
    } else if (hasPaper) {
      coverInner = `
        <div class="pyq-3d-fallback is-ready">
          <span class="pyq-3d-yr">${year}</span>
          <span class="pyq-3d-lbl">JMI Entrance<br>Page 1 Ready</span>
        </div>
      `;
    } else {
      coverInner = `
        <div class="pyq-3d-fallback">
          <span class="pyq-3d-yr">${year}</span>
          <span class="pyq-3d-lbl">PDF Not<br>Uploaded</span>
        </div>
      `;
    }

    return `
      <div class="pyq-3d-stage ${hasPaper || previewUrl || liveBlobPdfUrl ? 'is-uploaded' : 'is-empty'}">
        <div class="pyq-3d-book">
          <div class="pyq-3d-spine"><span>${year}</span></div>
          <div class="pyq-3d-cover">
            ${coverInner}
            <div class="pyq-3d-gloss"></div>
          </div>
          <div class="pyq-3d-pages"></div>
        </div>
      </div>
    `;
  }

  async function mountPdfReader(hostEl, { bytes, blobUrl, title = 'PDF Reader', docKey = null, externalFullBtn = null } = {}) {
    const esc = global.ARAnalytics ? global.ARAnalytics.escapeHtml : (s) => String(s || '');
    const bmStorageKey = docKey ? String(docKey) : `title:${title}`;
    const annotStorageKey = `pdfAnnot:${bmStorageKey}`;
    const [allBmMapRaw, allLastMapRaw, savedAnnotRaw] = await Promise.all([
      global.ARStorage.getKV('pdfPageBookmarks', {}),
      global.ARStorage.getKV('pdfLastPage', {}),
      global.ARStorage.getKV(annotStorageKey, { pages: {}, notes: {} })
    ]);
    const allBmMap = allBmMapRaw || {};
    const allLastMap = allLastMapRaw || {};
    const annotData = {
      pages: (savedAnnotRaw && typeof savedAnnotRaw.pages === 'object' && !Array.isArray(savedAnnotRaw.pages)) ? { ...savedAnnotRaw.pages } : {},
      notes: (savedAnnotRaw && typeof savedAnnotRaw.notes === 'object' && !Array.isArray(savedAnnotRaw.notes)) ? { ...savedAnnotRaw.notes } : {}
    };
    let savedBookmarks = Array.isArray(allBmMap[bmStorageKey]) ? [...allBmMap[bmStorageKey]] : [];
    const savedResumePage = Math.max(1, Number(allLastMap[bmStorageKey] || 1));
    let eyeCareOn = false;
    try { eyeCareOn = global.localStorage?.getItem('ar_pdf_eyecare') === '1'; } catch (_e) {}

    const PEN_COLORS = [
      { id: '#1D4ED8', label: 'Blue' },
      { id: '#DC2626', label: 'Red' },
      { id: '#0F172A', label: 'Black' },
      { id: '#15803D', label: 'Green' }
    ];
    const HL_COLORS = [
      { id: '#FACC15', label: 'Yellow' },
      { id: '#4ADE80', label: 'Green' },
      { id: '#F472B6', label: 'Pink' },
      { id: '#38BDF8', label: 'Sky' }
    ];
    let annotTool = 'read';
    let lastDrawTool = 'pen';
    let pencilAutoDraw = true;
    let penColor = PEN_COLORS[0].id;
    let hlColor = HL_COLORS[0].id;

    hostEl.innerHTML = `
      <div class="pdf-reader-shell ${eyeCareOn ? 'is-eye-care' : ''}" id="ar-pdf-reader-shell">
        <div class="pdf-reader-toolbar">
          <div class="row-wrap" style="gap:6px;align-items:center;">
            <button type="button" class="btn btn-secondary btn-sm" data-pdf-prev disabled>&larr; Prev</button>
            <span class="badge badge-sky" data-pdf-page-ind>Loading...</span>
            <button type="button" class="btn btn-secondary btn-sm" data-pdf-next disabled>Next &rarr;</button>
          </div>
          <div class="row-wrap" style="gap:6px;align-items:center;">
            <button type="button" class="btn btn-secondary btn-sm" data-pdf-zoom="-0.2" aria-label="Zoom out">&minus;</button>
            <span class="small-note" style="color:#fff;font-weight:700;min-width:44px;text-align:center;" data-pdf-zoom-lbl>100%</span>
            <button type="button" class="btn btn-secondary btn-sm" data-pdf-zoom="0.2" aria-label="Zoom in">+</button>
            <button type="button" class="btn btn-secondary btn-sm" data-pdf-bm-toggle title="Bookmark current page">☆ Bookmark</button>
            <button type="button" class="btn btn-secondary btn-sm" data-pdf-speak title="Listen to current page aloud">&#128266; Read Page</button>
            <button type="button" class="btn btn-secondary btn-sm" data-pdf-page-words title="Hard words on this page">&#128214; Page Words</button>
            <button type="button" class="btn btn-primary btn-sm" data-pdf-explain title="Explain current page with AI">&#10024; Explain Page</button>
            <button type="button" class="btn ${eyeCareOn ? 'btn-warning' : 'btn-secondary'} btn-sm" data-pdf-eyecare title="Toggle night/eye-care filter">${eyeCareOn ? '☀️ Paper' : '🌙 Eye Care'}</button>
            <button type="button" class="btn btn-secondary btn-sm" data-pdf-dict title="Open Hindi Dictionary">&#128218; Dict</button>
            <button type="button" class="btn btn-sky btn-sm" data-pdf-full>Fullscreen</button>
            ${blobUrl ? `<button type="button" class="btn btn-ghost btn-sm" style="color:#e2e8f0;border-color:rgba(255,255,255,0.28);" data-pdf-tab>New Tab</button>` : ''}
          </div>
        </div>
        <div class="pdf-annot-bar" data-pdf-annot-bar>
          <div class="pdf-annot-group">
            <button type="button" class="btn btn-sky btn-sm" data-annot-tool="read" title="Scroll & tap words normally">👆 Read</button>
            <button type="button" class="btn btn-secondary btn-sm" data-annot-tool="pen" title="Write notes with Apple Pencil, touch, or mouse">✏️ Pen</button>
            <button type="button" class="btn btn-secondary btn-sm" data-annot-tool="highlighter" title="Highlight lines & formulas">🖍 Highlight</button>
            <button type="button" class="btn btn-secondary btn-sm" data-annot-tool="eraser" title="Erase pen or highlighter strokes">🧽 Eraser</button>
            <button type="button" class="btn btn-success btn-sm" data-annot-pencil-auto title="Apple Pencil draws automatically even in Read/Scroll mode">✏️ Pencil: ON</button>
          </div>
          <div class="pdf-annot-group" data-annot-swatches></div>
          <div class="pdf-annot-group">
            <button type="button" class="btn btn-secondary btn-sm" data-annot-undo title="Undo last stroke on this page">↩ Undo</button>
            <button type="button" class="btn btn-secondary btn-sm" data-annot-clear title="Clear drawings on this page">🗑 Clear</button>
            <button type="button" class="btn btn-secondary btn-sm" data-annot-note title="Write sticky note for current page">📝 Page Note</button>
            <button type="button" class="btn btn-secondary btn-sm" data-annot-list title="View all marked & noted pages">✍ Marked (0)</button>
            <button type="button" class="btn btn-secondary btn-sm" data-annot-export title="Save current annotated page as PNG">📸 Save PNG</button>
          </div>
        </div>
        <div class="hidden" style="padding:10px 12px;background:#0f172a;border-bottom:1px solid rgba(255,255,255,0.16);color:#f8fafc;" data-pdf-inline-drawer></div>
        <div class="row-wrap" style="gap:6px;align-items:center;padding:6px 10px;background:#1e293b;border-bottom:1px solid rgba(255,255,255,0.12);" data-pdf-search-bar>
          <input type="search" class="input" data-pdf-search-input placeholder="Search inside PDF pages..." style="flex:1;min-width:140px;height:32px;font-size:0.84rem;background:#0f172a;color:#fff;border-color:rgba(255,255,255,0.22);">
          <button type="button" class="btn btn-secondary btn-sm" data-pdf-search-btn>Search</button>
          <button type="button" class="btn btn-subtle btn-sm hidden" data-pdf-search-next>Next Match &rarr;</button>
          <span class="small-note" style="color:#cbd5e1;" data-pdf-search-status></span>
        </div>
        <div class="pdf-bookmark-bar hidden" data-pdf-bm-bar></div>
        <div class="pdf-scroll-stage" data-pdf-stage>
          <div class="empty-state" style="padding:36px 14px;color:#e2e8f0;">Rendering pages for smooth touch scrolling...</div>
        </div>
      </div>
    `;

    const shell = hostEl.querySelector('#ar-pdf-reader-shell');
    const stage = shell.querySelector('[data-pdf-stage]');
    const pageInd = shell.querySelector('[data-pdf-page-ind]');
    const prevBtn = shell.querySelector('[data-pdf-prev]');
    const nextBtn = shell.querySelector('[data-pdf-next]');
    const zoomLbl = shell.querySelector('[data-pdf-zoom-lbl]');
    const bmToggleBtn = shell.querySelector('[data-pdf-bm-toggle]');
    const speakPageBtn = shell.querySelector('[data-pdf-speak]');
    const pageWordsBtn = shell.querySelector('[data-pdf-page-words]');
    const explainBtn = shell.querySelector('[data-pdf-explain]');
    const eyeCareBtn = shell.querySelector('[data-pdf-eyecare]');
    const dictQuickBtn = shell.querySelector('[data-pdf-dict]');
    const searchInput = shell.querySelector('[data-pdf-search-input]');
    const searchBtn = shell.querySelector('[data-pdf-search-btn]');
    const searchNextBtn = shell.querySelector('[data-pdf-search-next]');
    const searchStatus = shell.querySelector('[data-pdf-search-status]');
    const bmBar = shell.querySelector('[data-pdf-bm-bar]');
    const fullBtn = shell.querySelector('[data-pdf-full]');
    const tabBtn = shell.querySelector('[data-pdf-tab]');
    const annotSwatchesEl = shell.querySelector('[data-annot-swatches]');
    const annotPencilAutoBtn = shell.querySelector('[data-annot-pencil-auto]');
    const annotNoteBtn = shell.querySelector('[data-annot-note]');
    const annotListBtn = shell.querySelector('[data-annot-list]');
    const inlineDrawerEl = shell.querySelector('[data-pdf-inline-drawer]');

    let annotSaveTimer = null;
    function scheduleAnnotSave(immediate = false) {
      if (annotSaveTimer) global.clearTimeout(annotSaveTimer);
      const flushFn = async () => {
        try {
          await global.ARStorage.setKV(annotStorageKey, annotData);
        } catch (_e) {}
      };
      if (immediate) flushFn();
      else annotSaveTimer = global.setTimeout(flushFn, 320);
    }

    function getAnnotatedPageNumbers() {
      const set = new Set();
      for (const [pg, list] of Object.entries(annotData.pages || {})) {
        if (Array.isArray(list) && list.length > 0) set.add(Number(pg));
      }
      for (const [pg, txt] of Object.entries(annotData.notes || {})) {
        if (typeof txt === 'string' && txt.trim()) set.add(Number(pg));
      }
      return [...set].filter((n) => Number.isFinite(n) && n >= 1).sort((a, b) => a - b);
    }

    function redrawAnnotCanvas(pageNum, aCanvas) {
      if (!aCanvas) return;
      const ctx2 = aCanvas.getContext('2d');
      if (!ctx2) return;
      ctx2.clearRect(0, 0, aCanvas.width, aCanvas.height);
      const list = Array.isArray(annotData.pages[String(pageNum)]) ? annotData.pages[String(pageNum)] : [];
      for (const st of list) {
        const pts = Array.isArray(st?.points) ? st.points : [];
        if (pts.length === 0) continue;
        ctx2.save();
        ctx2.globalAlpha = st.tool === 'highlighter' ? 0.34 : 0.96;
        ctx2.strokeStyle = st.color || (st.tool === 'highlighter' ? '#FACC15' : '#1D4ED8');
        ctx2.fillStyle = ctx2.strokeStyle;
        ctx2.lineWidth = Math.max(1.5, (Number(st.widthRatio) || (st.tool === 'highlighter' ? 0.026 : 0.0032)) * aCanvas.width);
        ctx2.lineCap = 'round';
        ctx2.lineJoin = 'round';
        ctx2.beginPath();
        const x0 = pts[0][0] * aCanvas.width;
        const y0 = pts[0][1] * aCanvas.height;
        ctx2.moveTo(x0, y0);
        if (pts.length === 1) {
          ctx2.lineTo(x0 + 0.5, y0 + 0.5);
        } else {
          for (let i = 1; i < pts.length; i++) {
            ctx2.lineTo(pts[i][0] * aCanvas.width, pts[i][1] * aCanvas.height);
          }
        }
        ctx2.stroke();
        ctx2.restore();
      }
    }

    function syncAnnotToolbarUi() {
      shell.classList.toggle('is-annot-draw', annotTool !== 'read');
      shell.querySelectorAll('[data-annot-tool]').forEach((btn) => {
        const t = btn.getAttribute('data-annot-tool');
        const active = t === annotTool;
        btn.classList.toggle('btn-sky', active);
        btn.classList.toggle('btn-secondary', !active);
      });
      if (annotPencilAutoBtn) {
        annotPencilAutoBtn.textContent = pencilAutoDraw ? `✏️ Pencil: ${lastDrawTool === 'highlighter' ? 'HL' : 'Pen'}` : '✏️ Pencil: OFF';
        annotPencilAutoBtn.classList.toggle('btn-success', pencilAutoDraw);
        annotPencilAutoBtn.classList.toggle('btn-secondary', !pencilAutoDraw);
      }
      if (annotSwatchesEl) {
        const showHl = annotTool === 'highlighter' || (annotTool === 'read' && lastDrawTool === 'highlighter');
        const palette = showHl ? HL_COLORS : PEN_COLORS;
        const activeHex = showHl ? hlColor : penColor;
        annotSwatchesEl.innerHTML = palette.map((c) => `
          <button type="button" class="pdf-annot-swatch ${c.id === activeHex ? 'is-active' : ''}" data-annot-color="${c.id}" style="background:${c.id};" title="${c.label}"></button>
        `).join('');
        annotSwatchesEl.querySelectorAll('[data-annot-color]').forEach((sw) => {
          sw.addEventListener('click', () => {
            const hex = sw.getAttribute('data-annot-color');
            if (showHl) hlColor = hex;
            else penColor = hex;
            if (annotTool === 'read' || annotTool === 'eraser') {
              annotTool = showHl ? 'highlighter' : 'pen';
              lastDrawTool = annotTool;
            }
            syncAnnotToolbarUi();
          });
        });
      }
      const markedPages = getAnnotatedPageNumbers();
      if (annotListBtn) annotListBtn.textContent = `✍ Marked (${markedPages.length})`;
      if (annotNoteBtn) {
        const hasCurNote = Boolean(String(annotData.notes?.[String(currentPage)] || '').trim());
        annotNoteBtn.textContent = hasCurNote ? '📝 Note ★' : '📝 Page Note';
        annotNoteBtn.classList.toggle('btn-warning', hasCurNote);
        annotNoteBtn.classList.toggle('btn-secondary', !hasCurNote);
      }
    }

    function syncSlotAnnotPill(slot, pageNum) {
      if (!slot) return;
      const oldPill = slot.querySelector('.pdf-page-annot-pill');
      if (oldPill) oldPill.remove();
      const strokesCount = Array.isArray(annotData.pages?.[String(pageNum)]) ? annotData.pages[String(pageNum)].length : 0;
      const hasNote = Boolean(String(annotData.notes?.[String(pageNum)] || '').trim());
      if (strokesCount > 0 || hasNote) {
        const pill = document.createElement('div');
        pill.className = 'pdf-page-annot-pill';
        const parts = [];
        if (strokesCount > 0) parts.push(`✍ ${strokesCount}`);
        if (hasNote) parts.push('📝 Note');
        pill.textContent = parts.join(' • ');
        slot.appendChild(pill);
      }
    }

    let jumpToPageFn = null;
    function syncBookmarkUi() {
      const isMarked = savedBookmarks.some((b) => Number(b.page) === Number(currentPage));
      if (bmToggleBtn) {
        bmToggleBtn.textContent = isMarked ? '★ Bookmarked' : '☆ Bookmark';
        bmToggleBtn.classList.toggle('btn-warning', isMarked);
        bmToggleBtn.classList.toggle('btn-secondary', !isMarked);
      }
      if (!bmBar) return;
      if (savedBookmarks.length === 0) {
        bmBar.classList.add('hidden');
        bmBar.innerHTML = '';
        return;
      }
      bmBar.classList.remove('hidden');
      bmBar.innerHTML = `
        <span class="small-note" style="color:#cbd5e1;font-weight:700;">Bookmarks:</span>
        ${savedBookmarks.sort((a, b) => a.page - b.page).map((b) => `
          <span class="pdf-bm-pill ${Number(b.page) === Number(currentPage) ? 'is-active' : ''}">
            <button type="button" class="pdf-bm-go" data-pdf-bm-go="${b.page}">★ Page ${b.page}</button>
            <button type="button" class="pdf-bm-del" data-pdf-bm-del="${b.page}" title="Remove bookmark">&times;</button>
          </span>
        `).join('')}
      `;
      bmBar.querySelectorAll('[data-pdf-bm-go]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const target = Number(btn.getAttribute('data-pdf-bm-go'));
          if (jumpToPageFn) jumpToPageFn(target);
        });
      });
      bmBar.querySelectorAll('[data-pdf-bm-del]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const p = Number(btn.getAttribute('data-pdf-bm-del'));
          savedBookmarks = savedBookmarks.filter((b) => Number(b.page) !== p);
          const fresh = (await global.ARStorage.getKV('pdfPageBookmarks', {})) || {};
          fresh[bmStorageKey] = savedBookmarks;
          await global.ARStorage.setKV('pdfPageBookmarks', fresh);
          syncBookmarkUi();
        });
      });
    }

    bmToggleBtn?.addEventListener('click', async () => {
      const exists = savedBookmarks.some((b) => Number(b.page) === Number(currentPage));
      if (exists) {
        savedBookmarks = savedBookmarks.filter((b) => Number(b.page) !== Number(currentPage));
        showToast(`Removed Page ${currentPage} bookmark.`, 'info');
      } else {
        savedBookmarks.push({ page: currentPage, savedAt: Date.now() });
        showToast(`Bookmarked Page ${currentPage}!`, 'success');
      }
      const fresh = (await global.ARStorage.getKV('pdfPageBookmarks', {})) || {};
      fresh[bmStorageKey] = savedBookmarks;
      await global.ARStorage.setKV('pdfPageBookmarks', fresh);
      syncBookmarkUi();
    });

    let isFull = false;
    let zoomFactor = 1.0;
    let currentPage = 1;
    let pdfDoc = null;
    let observer = null;
    const renderGeneration = { id: 0 };

    function setFullscreenState(next) {
      isFull = Boolean(next);
      shell.classList.toggle('is-fullscreen', isFull);
      const dlg = document.getElementById('app-dialog');
      if (dlg && dlg.open && dlg.contains(shell)) {
        dlg.classList.toggle('is-reader-fullscreen', isFull);
      }
      if (fullBtn) fullBtn.textContent = isFull ? 'Exit Fullscreen' : 'Fullscreen';
      if (externalFullBtn) externalFullBtn.textContent = isFull ? 'Exit Fullscreen' : 'Open Fullscreen Reader';
      if (pdfDoc) {
        global.setTimeout(() => queueAllVisibleRenders(true), 60);
      }
    }

    eyeCareBtn?.addEventListener('click', () => {
      eyeCareOn = !eyeCareOn;
      shell.classList.toggle('is-eye-care', eyeCareOn);
      eyeCareBtn.textContent = eyeCareOn ? '☀️ Paper' : '🌙 Eye Care';
      eyeCareBtn.classList.toggle('btn-warning', eyeCareOn);
      eyeCareBtn.classList.toggle('btn-secondary', !eyeCareOn);
      try { global.localStorage?.setItem('ar_pdf_eyecare', eyeCareOn ? '1' : '0'); } catch (_e) {}
    });

    const inAppDialog = Boolean(shell.closest('#app-dialog'));

    function closeReaderInlineDrawer() {
      if (!inlineDrawerEl) return;
      inlineDrawerEl.classList.add('hidden');
      inlineDrawerEl.dataset.drawerMode = '';
      inlineDrawerEl.innerHTML = '';
    }

    function openReaderModalOrDrawer(mode, titleText, innerHtml) {
      if (!inAppDialog) {
        return openCustomDialog(titleText, innerHtml, [{ label: 'Close', className: 'btn btn-secondary', close: true }]);
      }
      if (!inlineDrawerEl) return null;
      inlineDrawerEl.dataset.drawerMode = mode;
      inlineDrawerEl.classList.remove('hidden');
      inlineDrawerEl.style.maxHeight = '52vh';
      inlineDrawerEl.style.overflowY = 'auto';
      inlineDrawerEl.innerHTML = `
        <div class="stack" style="gap:8px;">
          <div class="row-wrap" style="justify-content:space-between;align-items:center;">
            <strong>${esc(titleText)}</strong>
            <button type="button" class="btn btn-subtle btn-sm" data-drawer-close>&times; Close</button>
          </div>
          <div>${innerHtml}</div>
        </div>
      `;
      inlineDrawerEl.querySelector('[data-drawer-close]')?.addEventListener('click', closeReaderInlineDrawer);
      return inlineDrawerEl;
    }

    async function openInlineWordLookupInReader(rawWord, onBackFn = null) {
      const term = String(rawWord || '').trim().replace(/^[^a-zA-Z]+|[^a-zA-Z'-]+$/g, '');
      if (!inlineDrawerEl || !term) return;
      inlineDrawerEl.dataset.drawerMode = `dict:${term.toLowerCase()}`;
      inlineDrawerEl.classList.remove('hidden');
      inlineDrawerEl.style.maxHeight = '52vh';
      inlineDrawerEl.style.overflowY = 'auto';
      const renderCard = (entry, loading = false, errMsg = '') => {
        const hiList = [];
        if (entry?.hindiMeaning) hiList.push(entry.hindiMeaning);
        if (Array.isArray(entry?.hindiMeanings)) {
          entry.hindiMeanings.forEach((m) => { if (m && !hiList.includes(m)) hiList.push(m); });
        }
        inlineDrawerEl.innerHTML = `
          <div class="stack" style="gap:8px;">
            <div class="row-wrap" style="justify-content:space-between;align-items:center;">
              <div class="row-wrap" style="gap:6px;align-items:center;">
                ${onBackFn ? '<button type="button" class="btn btn-secondary btn-sm" data-drawer-back>&larr; Back</button>' : ''}
                <strong>📖 ${esc(term)}</strong>
              </div>
              <button type="button" class="btn btn-subtle btn-sm" data-drawer-close>&times; Close</button>
            </div>
            ${loading ? '<div class="small-note" style="color:#cbd5e1;">Hindi meaning dhoondh rahe hain...</div>' : errMsg ? `<div class="notice-banner is-warning">${esc(errMsg)}</div>` : entry ? `
              <div class="stack" style="gap:6px;background:rgba(255,255,255,0.06);padding:10px;border-radius:10px;">
                <div class="row-wrap" style="justify-content:space-between;align-items:center;">
                  <strong>${esc(entry.word || term)}${entry.partOfSpeech ? ` <span class="badge badge-sky">${esc(entry.partOfSpeech)}</span>` : ''}</strong>
                  ${global.ARSpeech?.isSupported?.() ? '<button type="button" class="btn btn-sky btn-sm" data-drawer-speak>&#128266; Listen</button>' : ''}
                </div>
                ${hiList.length ? `<div style="color:#7dd3fc;"><strong>हिन्दी:</strong> ${esc(hiList.join(' / '))}</div>` : ''}
                ${(entry.hindiDefinition || entry.englishMeaning) ? `<div class="small-note" style="color:#e2e8f0;">${esc(entry.hindiDefinition || entry.englishMeaning)}</div>` : ''}
                ${entry.englishMeaning && entry.hindiDefinition ? `<div class="small-note" style="color:#cbd5e1;">${esc(entry.englishMeaning)}</div>` : ''}
                ${entry.exampleSentence ? `<div class="small-note" style="color:#94a3b8;">Ex: ${esc(entry.exampleSentence)}</div>` : ''}
              </div>
            ` : '<div class="small-note" style="color:#cbd5e1;">Offline word bank me nahi mila. Online hone par AI meaning milega.</div>'}
          </div>
        `;
        inlineDrawerEl.querySelector('[data-drawer-close]')?.addEventListener('click', closeReaderInlineDrawer);
        inlineDrawerEl.querySelector('[data-drawer-back]')?.addEventListener('click', () => {
          if (typeof onBackFn === 'function') onBackFn();
        });
        inlineDrawerEl.querySelector('[data-drawer-speak]')?.addEventListener('click', () => {
          global.ARSpeech?.primeForGesture?.();
          const spoken = [entry?.word || term, ...hiList.slice(0, 2)].filter(Boolean).join('. ');
          global.ARSpeech?.speak?.(spoken, hiList.length ? 'hi-IN' : 'en-IN');
        });
      };

      const savedVocab = (await global.ARStorage.getAllVocabulary()) || [];
      const localHit = savedVocab.find((v) => String(v?.word || '').trim().toLowerCase() === term.toLowerCase());
      if (localHit && (localHit.hindiMeaning || localHit.englishMeaning)) {
        renderCard(localHit, false, '');
        return;
      }
      if (!navigator.onLine || !global.ARApi?.getCsrfToken?.()) {
        renderCard(null, false, 'Offline Mode: Naya word meaning dekhne ke liye internet zaroori hai.');
        return;
      }
      renderCard(null, true, '');
      try {
        const res = await global.ARApi.aiRequest({
          action: 'dictionary',
          word: term,
          requireHindiMeanings: true
        });
        if (res && res.entry) {
          renderCard(res.entry, false, '');
        } else {
          renderCard(null, false, 'Meaning load nahi ho paayi.');
        }
      } catch (err) {
        renderCard(null, false, err?.message || 'Could not look up this word.');
      }
    }

    dictQuickBtn?.addEventListener('click', () => {
      const sel = typeof window.getSelection === 'function' ? String(window.getSelection().toString() || '').trim() : '';
      if (inAppDialog) {
        if (sel && sel.length <= 80) {
          openInlineWordLookupInReader(sel);
        } else if (pageWordsBtn) {
          pageWordsBtn.click();
        }
        return;
      }
      global.ARDictionary?.openFloatingDictionary?.(sel.length <= 80 ? sel : '');
    });

    fullBtn?.addEventListener('click', () => setFullscreenState(!isFull));
    if (externalFullBtn) {
      externalFullBtn.disabled = false;
      externalFullBtn.onclick = () => setFullscreenState(!isFull);
    }
    tabBtn?.addEventListener('click', () => {
      if (blobUrl) global.open(blobUrl, '_blank', 'noopener');
    });

    try {
      const pdfjs = await loadPdfJs();
      pdfDoc = await pdfjs.getDocument({ data: bytes.slice() }).promise;
      const totalPages = pdfDoc.numPages || 1;
      const firstPage = await pdfDoc.getPage(1);
      const baseVp = firstPage.getViewport({ scale: 1 });
      const aspectRatio = (baseVp.height || 842) / (baseVp.width || 595);

      stage.innerHTML = '';
      const slots = [];
      for (let p = 1; p <= totalPages; p++) {
        const slot = document.createElement('div');
        slot.className = 'pdf-page-slot';
        slot.setAttribute('data-page-num', String(p));
        slot.innerHTML = `<div class="pdf-page-loading">Page ${p} / ${totalPages}</div>`;
        stage.appendChild(slot);
        slots.push(slot);
      }

      const pageTextCache = new Map();
      const explainCache = new Map();
      let lastPageSaveTimer = null;
      const updatePageBadge = (pageNum) => {
        const prev = currentPage;
        currentPage = Math.max(1, Math.min(totalPages, pageNum));
        const pct = totalPages > 0 ? Math.round((currentPage / totalPages) * 100) : 100;
        if (pageInd) pageInd.textContent = `Page ${currentPage} / ${totalPages} (${pct}%)`;
        if (prevBtn) prevBtn.disabled = currentPage <= 1;
        if (nextBtn) nextBtn.disabled = currentPage >= totalPages;
        syncBookmarkUi();
        syncAnnotToolbarUi();
        if (pageTextCache && pageTextCache.has(currentPage)) {
          shell.dataset.currentPageText = pageTextCache.get(currentPage);
          global.ARDictionary?.refreshFloatingPageWords?.();
        } else if (typeof getPagePlainText === 'function') {
          getPagePlainText(currentPage).then((txt) => {
            if (currentPage === pageNum) {
              shell.dataset.currentPageText = txt;
              global.ARDictionary?.refreshFloatingPageWords?.();
            }
          }).catch(() => {});
        }
        if (prev !== currentPage || currentPage > 1) {
          if (lastPageSaveTimer) global.clearTimeout(lastPageSaveTimer);
          const snapPage = currentPage;
          lastPageSaveTimer = global.setTimeout(async () => {
            try {
              const m = (await global.ARStorage.getKV('pdfLastPage', {})) || {};
              m[bmStorageKey] = snapPage;
              await global.ARStorage.setKV('pdfLastPage', m);
            } catch (_e) {}
          }, 700);
        }
      };

      const mulPdfTransform = (m1, m2) => [
        m1[0] * m2[0] + m1[2] * m2[1],
        m1[1] * m2[0] + m1[3] * m2[1],
        m1[0] * m2[2] + m1[2] * m2[3],
        m1[1] * m2[2] + m1[3] * m2[3],
        m1[0] * m2[4] + m1[2] * m2[5] + m1[4],
        m1[1] * m2[4] + m1[3] * m2[5] + m1[5]
      ];

      async function renderSlot(slot, genId) {
        if (!document.body.contains(slot) || genId !== renderGeneration.id) return;
        const pNum = Number(slot.getAttribute('data-page-num'));
        if (slot.getAttribute('data-rendered-gen') === String(genId) || slot.getAttribute('data-rendering') === String(genId)) {
          return;
        }
        slot.setAttribute('data-rendering', String(genId));
        try {
          const page = await pdfDoc.getPage(pNum);
          if (genId !== renderGeneration.id || !document.body.contains(slot)) return;
          const unscaledVp = page.getViewport({ scale: 1 });
          const availW = Math.max(260, (stage.clientWidth || 680) - 24);
          const cssWidth = Math.round(availW * zoomFactor);
          const cssHeight = Math.round(cssWidth * aspectRatio);
          const cssScale = cssWidth / (unscaledVp.width || 595);
          const cssVp = page.getViewport({ scale: cssScale });
          const dpr = Math.min(2.2, global.devicePixelRatio || 1.5);
          const renderVp = page.getViewport({ scale: cssScale * dpr });

          const canvas = document.createElement('canvas');
          canvas.width = Math.round(renderVp.width);
          canvas.height = Math.round(renderVp.height);
          canvas.style.width = `${cssWidth}px`;
          canvas.style.height = `${cssHeight}px`;
          canvas.className = 'pdf-page-canvas';

          const ctx = canvas.getContext('2d');
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          await page.render({ canvasContext: ctx, viewport: renderVp }).promise;
          if (genId !== renderGeneration.id || !document.body.contains(slot)) return;

          const textLayer = document.createElement('div');
          textLayer.className = 'pdf-text-layer';
          textLayer.style.width = `${cssWidth}px`;
          textLayer.style.height = `${cssHeight}px`;
          try {
            const tc = await page.getTextContent();
            const plain = (tc.items || []).map((it) => String(it.str || '')).join(' ').replace(/\s+/g, ' ').trim();
            pageTextCache.set(pNum, plain);
            if (pNum === currentPage) {
              shell.dataset.currentPageText = plain;
              global.ARDictionary?.refreshFloatingPageWords?.();
            }
            const frag = document.createDocumentFragment();
            const txFn = pdfjs.Util && typeof pdfjs.Util.transform === 'function' ? pdfjs.Util.transform : mulPdfTransform;
            for (const item of (tc.items || [])) {
              const s = String(item?.str || '');
              if (!s.trim() || !Array.isArray(item.transform)) continue;
              const tx = txFn(cssVp.transform, item.transform);
              const fontH = Math.hypot(tx[2], tx[3]) || Math.hypot(tx[0], tx[1]) || 12;
              const angle = Math.atan2(tx[1], tx[0]);
              const span = document.createElement('span');
              span.textContent = s;
              span.style.left = `${tx[4].toFixed(1)}px`;
              span.style.top = `${(tx[5] - fontH * 0.88).toFixed(1)}px`;
              span.style.fontSize = `${Math.max(7, fontH).toFixed(1)}px`;
              if (Math.abs(angle) > 0.01) {
                span.style.transform = `rotate(${angle.toFixed(4)}rad)`;
              }
              frag.appendChild(span);
            }
            textLayer.appendChild(frag);
          } catch (_tErr) {}

          const annotCanvas = document.createElement('canvas');
          annotCanvas.width = Math.round(renderVp.width);
          annotCanvas.height = Math.round(renderVp.height);
          annotCanvas.style.width = `${cssWidth}px`;
          annotCanvas.style.height = `${cssHeight}px`;
          annotCanvas.className = 'pdf-annot-canvas';
          annotCanvas.setAttribute('data-annot-page', String(pNum));

          slot.innerHTML = '';
          slot.appendChild(canvas);
          slot.appendChild(textLayer);
          slot.appendChild(annotCanvas);
          redrawAnnotCanvas(pNum, annotCanvas);
          syncSlotAnnotPill(slot, pNum);
          slot.setAttribute('data-rendered-gen', String(genId));

          if (slot.dataset.annotBound !== '1') {
            slot.dataset.annotBound = '1';
            let activeStroke = null;
            let isErasing = false;
            let activePointerId = null;

            const normPt = (ev, targetCanvas) => {
              const rect = targetCanvas.getBoundingClientRect();
              return [
                Math.max(0, Math.min(1, Number(((ev.clientX - rect.left) / (rect.width || 1)).toFixed(4)))),
                Math.max(0, Math.min(1, Number(((ev.clientY - rect.top) / (rect.height || 1)).toFixed(4))))
              ];
            };

            const eraseNear = (pt, pageStr, aCvs) => {
              const list = annotData.pages[pageStr];
              if (!Array.isArray(list) || list.length === 0) return false;
              const aspect = (aCvs.height || 1) / (aCvs.width || 1);
              const rSq = 0.032 * 0.032;
              const kept = list.filter((st) => !(st.points || []).some((p) => {
                const dx = p[0] - pt[0];
                const dy = (p[1] - pt[1]) * aspect;
                return (dx * dx + dy * dy) <= rSq;
              }));
              if (kept.length !== list.length) {
                if (kept.length > 0) annotData.pages[pageStr] = kept;
                else delete annotData.pages[pageStr];
                redrawAnnotCanvas(pNum, aCvs);
                return true;
              }
              return false;
            };

            slot.addEventListener('pointerdown', (ev) => {
              const aCvs = slot.querySelector('.pdf-annot-canvas');
              if (!aCvs) return;
              const isPen = ev.pointerType === 'pen';
              let effTool = null;
              if (annotTool === 'pen' || annotTool === 'highlighter' || annotTool === 'eraser') {
                effTool = annotTool;
              } else if (annotTool === 'read' && isPen && pencilAutoDraw) {
                effTool = lastDrawTool || 'pen';
              }
              if (!effTool) return;

              ev.preventDefault();
              updatePageBadge(pNum);
              activePointerId = ev.pointerId;
              if (slot.setPointerCapture) {
                try { slot.setPointerCapture(ev.pointerId); } catch (_e) {}
              }
              const pt = normPt(ev, aCvs);
              const pKey = String(pNum);
              if (effTool === 'eraser') {
                isErasing = true;
                activeStroke = null;
                if (eraseNear(pt, pKey, aCvs)) {
                  syncSlotAnnotPill(slot, pNum);
                  syncAnnotToolbarUi();
                }
                return;
              }

              isErasing = false;
              if (!Array.isArray(annotData.pages[pKey])) annotData.pages[pKey] = [];
              activeStroke = {
                tool: effTool,
                color: effTool === 'highlighter' ? hlColor : penColor,
                widthRatio: effTool === 'highlighter' ? 0.026 : (isPen ? 0.0028 : 0.0036),
                points: [pt]
              };
              annotData.pages[pKey].push(activeStroke);
              redrawAnnotCanvas(pNum, aCvs);
            });

            slot.addEventListener('pointermove', (ev) => {
              if (activePointerId !== ev.pointerId || (!activeStroke && !isErasing)) return;
              const aCvs = slot.querySelector('.pdf-annot-canvas');
              if (!aCvs) return;
              ev.preventDefault();
              const pt = normPt(ev, aCvs);
              if (isErasing) {
                if (eraseNear(pt, String(pNum), aCvs)) {
                  syncSlotAnnotPill(slot, pNum);
                  syncAnnotToolbarUi();
                }
                return;
              }
              const pts = activeStroke.points;
              const last = pts[pts.length - 1];
              if (last && Math.abs(last[0] - pt[0]) < 0.0012 && Math.abs(last[1] - pt[1]) < 0.0012) return;
              pts.push(pt);
              redrawAnnotCanvas(pNum, aCvs);
            });

            const finishStroke = (ev) => {
              if (activePointerId !== null && ev.pointerId === activePointerId) {
                if (activeStroke || isErasing) {
                  syncSlotAnnotPill(slot, pNum);
                  syncAnnotToolbarUi();
                  scheduleAnnotSave(false);
                }
                activeStroke = null;
                isErasing = false;
                activePointerId = null;
              }
            };
            slot.addEventListener('pointerup', finishStroke);
            slot.addEventListener('pointercancel', finishStroke);
          }
        } catch (_err) {
          slot.removeAttribute('data-rendering');
        }
      }

      function sizeEmptySlots() {
        const availW = Math.max(260, (stage.clientWidth || 680) - 24);
        const targetW = Math.round(availW * zoomFactor);
        const targetH = Math.round(targetW * aspectRatio);
        slots.forEach((slot) => {
          if (!slot.querySelector('canvas')) {
            slot.style.width = `${targetW}px`;
            slot.style.height = `${targetH}px`;
          } else {
            slot.style.width = '';
            slot.style.height = '';
          }
        });
      }

      function queueAllVisibleRenders(resetAll = false) {
        if (resetAll) {
          renderGeneration.id += 1;
          slots.forEach((s) => {
            s.removeAttribute('data-rendered-gen');
            s.removeAttribute('data-rendering');
          });
        }
        sizeEmptySlots();
        const genId = renderGeneration.id;
        const stRect = stage.getBoundingClientRect();
        slots.forEach((slot) => {
          const r = slot.getBoundingClientRect();
          if (r.bottom >= stRect.top - 500 && r.top <= stRect.bottom + 700) {
            renderSlot(slot, genId);
          }
        });
      }

      if (typeof IntersectionObserver !== 'undefined') {
        observer = new IntersectionObserver((entries) => {
          const genId = renderGeneration.id;
          for (const entry of entries) {
            if (entry.isIntersecting) {
              renderSlot(entry.target, genId);
            }
          }
        }, { root: stage, rootMargin: '500px 0px' });
        slots.forEach((s) => observer.observe(s));
      }

      stage.addEventListener('scroll', () => {
        const stTop = stage.scrollTop + stage.clientHeight * 0.35;
        let bestPage = 1;
        for (const slot of slots) {
          if (slot.offsetTop <= stTop) {
            bestPage = Number(slot.getAttribute('data-page-num')) || 1;
          } else {
            break;
          }
        }
        updatePageBadge(bestPage);
        if (!observer) queueAllVisibleRenders(false);
      }, { passive: true });

      const jumpToPage = (target) => {
        const clamped = Math.max(1, Math.min(totalPages, target));
        const slot = slots[clamped - 1];
        if (slot) {
          stage.scrollTo({ top: Math.max(0, slot.offsetTop - 8), behavior: 'smooth' });
          updatePageBadge(clamped);
          renderSlot(slot, renderGeneration.id);
        }
      };
      jumpToPageFn = jumpToPage;

      shell.querySelectorAll('[data-annot-tool]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const next = btn.getAttribute('data-annot-tool') || 'read';
          annotTool = next;
          if (next === 'pen' || next === 'highlighter') lastDrawTool = next;
          syncAnnotToolbarUi();
          if (next !== 'read') {
            showToast(
              next === 'pen' ? 'Pen ON: Page par Apple Pencil ya finger se likhein'
                : next === 'highlighter' ? 'Highlighter ON: Important lines highlight karein'
                  : 'Eraser ON: Mitane ke liye stroke par swipe karein',
              'info'
            );
          }
        });
      });

      annotPencilAutoBtn?.addEventListener('click', () => {
        pencilAutoDraw = !pencilAutoDraw;
        syncAnnotToolbarUi();
        showToast(
          pencilAutoDraw ? 'Apple Pencil Auto-Draw ON (Read mode me bhi Pencil se likh sakte hain)' : 'Apple Pencil Auto-Draw OFF (Ab Pencil bhi page scroll karegi)',
          'info'
        );
      });

      shell.querySelector('[data-annot-undo]')?.addEventListener('click', () => {
        const pKey = String(currentPage);
        const list = annotData.pages[pKey];
        if (!Array.isArray(list) || list.length === 0) {
          showToast(`Page ${currentPage} par undo karne ke liye koi drawing nahi hai.`, 'info');
          return;
        }
        list.pop();
        if (list.length === 0) delete annotData.pages[pKey];
        const slot = slots[currentPage - 1];
        redrawAnnotCanvas(currentPage, slot?.querySelector('.pdf-annot-canvas'));
        syncSlotAnnotPill(slot, currentPage);
        syncAnnotToolbarUi();
        scheduleAnnotSave(true);
      });

      shell.querySelector('[data-annot-clear]')?.addEventListener('click', () => {
        const pKey = String(currentPage);
        const list = annotData.pages[pKey];
        if (!Array.isArray(list) || list.length === 0) {
          showToast(`Page ${currentPage} par koi drawing nahi hai.`, 'info');
          return;
        }
        if (typeof global.confirm === 'function' && !global.confirm(`Page ${currentPage} ki saari pen & highlight markings clear karein?`)) {
          return;
        }
        delete annotData.pages[pKey];
        const slot = slots[currentPage - 1];
        redrawAnnotCanvas(currentPage, slot?.querySelector('.pdf-annot-canvas'));
        syncSlotAnnotPill(slot, currentPage);
        syncAnnotToolbarUi();
        scheduleAnnotSave(true);
        showToast(`Page ${currentPage} cleared.`, 'success');
      });

      annotNoteBtn?.addEventListener('click', () => {
        if (!inlineDrawerEl) return;
        const alreadyOpen = !inlineDrawerEl.classList.contains('hidden') && inlineDrawerEl.dataset.drawerMode === `note:${currentPage}`;
        if (alreadyOpen) {
          inlineDrawerEl.classList.add('hidden');
          inlineDrawerEl.innerHTML = '';
          return;
        }
        const pKey = String(currentPage);
        const existing = String(annotData.notes?.[pKey] || '');
        inlineDrawerEl.dataset.drawerMode = `note:${currentPage}`;
        inlineDrawerEl.classList.remove('hidden');
        inlineDrawerEl.innerHTML = `
          <form class="stack" style="gap:8px;" data-pdf-note-form>
            <div class="row-wrap" style="justify-content:space-between;align-items:center;">
              <strong>📝 Page ${currentPage} Sticky Margin Note</strong>
              <button type="button" class="btn btn-subtle btn-sm" data-drawer-close>&times; Close</button>
            </div>
            <textarea class="textarea" rows="2" maxlength="500" placeholder="Is page ka important formula, summary ya doubt yahan likhein..." style="background:#1e293b;color:#fff;border-color:rgba(255,255,255,0.25);">${esc(existing)}</textarea>
            <div class="row-wrap" style="justify-content:flex-end;gap:8px;">
              ${existing.trim() ? '<button type="button" class="btn btn-danger btn-sm" data-drawer-del-note>Delete Note</button>' : ''}
              <button type="submit" class="btn btn-primary btn-sm">Save Note</button>
            </div>
          </form>
        `;
        inlineDrawerEl.querySelector('[data-drawer-close]')?.addEventListener('click', () => {
          inlineDrawerEl.classList.add('hidden');
          inlineDrawerEl.innerHTML = '';
        });
        inlineDrawerEl.querySelector('[data-drawer-del-note]')?.addEventListener('click', () => {
          delete annotData.notes[pKey];
          syncSlotAnnotPill(slots[currentPage - 1], currentPage);
          syncAnnotToolbarUi();
          scheduleAnnotSave(true);
          inlineDrawerEl.classList.add('hidden');
          inlineDrawerEl.innerHTML = '';
          showToast(`Page ${currentPage} note removed.`, 'info');
        });
        inlineDrawerEl.querySelector('[data-pdf-note-form]')?.addEventListener('submit', (e) => {
          e.preventDefault();
          const txt = inlineDrawerEl.querySelector('textarea')?.value.trim() || '';
          if (txt) annotData.notes[pKey] = txt;
          else delete annotData.notes[pKey];
          syncSlotAnnotPill(slots[currentPage - 1], currentPage);
          syncAnnotToolbarUi();
          scheduleAnnotSave(true);
          inlineDrawerEl.classList.add('hidden');
          inlineDrawerEl.innerHTML = '';
          showToast(`Page ${currentPage} note saved!`, 'success');
        });
      });

      annotListBtn?.addEventListener('click', () => {
        if (!inlineDrawerEl) return;
        const alreadyOpen = !inlineDrawerEl.classList.contains('hidden') && inlineDrawerEl.dataset.drawerMode === 'list';
        if (alreadyOpen) {
          inlineDrawerEl.classList.add('hidden');
          inlineDrawerEl.innerHTML = '';
          return;
        }
        const marked = getAnnotatedPageNumbers();
        inlineDrawerEl.dataset.drawerMode = 'list';
        inlineDrawerEl.classList.remove('hidden');
        inlineDrawerEl.innerHTML = `
          <div class="stack" style="gap:8px;">
            <div class="row-wrap" style="justify-content:space-between;align-items:center;">
              <strong>✍ Marked &amp; Annotated Pages (${marked.length})</strong>
              <button type="button" class="btn btn-subtle btn-sm" data-drawer-close>&times; Close</button>
            </div>
            ${marked.length === 0 ? '<p class="small-note" style="margin:0;color:#cbd5e1;">Abhi kisi page par writing, highlight ya note nahi hai.</p>' : `
              <div class="row-wrap" style="gap:8px;">
                ${marked.map((pg) => {
                  const sc = Array.isArray(annotData.pages?.[String(pg)]) ? annotData.pages[String(pg)].length : 0;
                  const nt = String(annotData.notes?.[String(pg)] || '').trim();
                  return `<button type="button" class="btn btn-sky btn-sm" data-jump-marked="${pg}">Page ${pg}${sc ? ` (✍ ${sc})` : ''}${nt ? ' 📝' : ''}</button>`;
                }).join('')}
              </div>
            `}
          </div>
        `;
        inlineDrawerEl.querySelector('[data-drawer-close]')?.addEventListener('click', () => {
          inlineDrawerEl.classList.add('hidden');
          inlineDrawerEl.innerHTML = '';
        });
        inlineDrawerEl.querySelectorAll('[data-jump-marked]').forEach((b) => {
          b.addEventListener('click', () => {
            const pg = Number(b.getAttribute('data-jump-marked') || 1);
            inlineDrawerEl.classList.add('hidden');
            inlineDrawerEl.innerHTML = '';
            jumpToPage(pg);
          });
        });
      });

      shell.querySelector('[data-annot-export]')?.addEventListener('click', () => {
        const slot = slots[currentPage - 1];
        const baseCvs = slot?.querySelector('.pdf-page-canvas');
        if (!baseCvs) {
          showToast('Page abhi render ho raha hai, 1 second baad try karein.', 'warning');
          return;
        }
        const aCvs = slot?.querySelector('.pdf-annot-canvas');
        const out = document.createElement('canvas');
        out.width = baseCvs.width;
        out.height = baseCvs.height;
        const octx = out.getContext('2d');
        octx.fillStyle = '#FFFFFF';
        octx.fillRect(0, 0, out.width, out.height);
        octx.drawImage(baseCvs, 0, 0, out.width, out.height);
        if (aCvs) octx.drawImage(aCvs, 0, 0, out.width, out.height);
        const safeName = String(title || 'NCERT').replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 32);
        const link = document.createElement('a');
        link.href = out.toDataURL('image/png');
        link.download = `${safeName}_Page_${currentPage}.png`;
        document.body.appendChild(link);
        link.click();
        link.remove();
        showToast(`Page ${currentPage} PNG saved!`, 'success');
      });

      syncAnnotToolbarUi();

      prevBtn?.addEventListener('click', () => jumpToPage(currentPage - 1));
      nextBtn?.addEventListener('click', () => jumpToPage(currentPage + 1));

      shell.querySelectorAll('[data-pdf-zoom]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const delta = Number(btn.getAttribute('data-pdf-zoom') || 0);
          zoomFactor = Math.min(2.0, Math.max(0.75, Math.round((zoomFactor + delta) * 100) / 100));
          if (zoomLbl) zoomLbl.textContent = `${Math.round(zoomFactor * 100)}%`;
          queueAllVisibleRenders(true);
        });
      });

      async function getPagePlainText(pNum) {
        if (pageTextCache.has(pNum)) return pageTextCache.get(pNum);
        const page = await pdfDoc.getPage(pNum);
        const tc = await page.getTextContent();
        const text = (tc.items || []).map((it) => String(it.str || '')).join(' ').replace(/\s+/g, ' ').trim();
        pageTextCache.set(pNum, text);
        return text;
      }

      let searchMatches = [];
      let searchIdx = 0;
      async function runPdfSearch() {
        const q = String(searchInput?.value || '').trim().toLowerCase();
        if (!q) {
          searchMatches = [];
          searchNextBtn?.classList.add('hidden');
          if (searchStatus) searchStatus.textContent = '';
          return;
        }
        if (searchBtn) searchBtn.disabled = true;
        if (searchStatus) searchStatus.textContent = 'Searching...';
        try {
          searchMatches = [];
          for (let p = 1; p <= totalPages; p++) {
            const txt = await getPagePlainText(p);
            if (txt.toLowerCase().includes(q)) searchMatches.push(p);
          }
          if (searchMatches.length === 0) {
            searchNextBtn?.classList.add('hidden');
            if (searchStatus) searchStatus.textContent = 'No match found';
          } else {
            searchIdx = 0;
            searchNextBtn?.classList.toggle('hidden', searchMatches.length <= 1);
            if (searchStatus) searchStatus.textContent = `1/${searchMatches.length} (Page ${searchMatches[0]})`;
            jumpToPage(searchMatches[0]);
          }
        } catch (_sErr) {
          if (searchStatus) searchStatus.textContent = 'Search failed';
        } finally {
          if (searchBtn) searchBtn.disabled = false;
        }
      }

      searchBtn?.addEventListener('click', runPdfSearch);
      searchInput?.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          runPdfSearch();
        }
      });
      searchNextBtn?.addEventListener('click', () => {
        if (searchMatches.length === 0) return;
        searchIdx = (searchIdx + 1) % searchMatches.length;
        const pageNum = searchMatches[searchIdx];
        if (searchStatus) searchStatus.textContent = `${searchIdx + 1}/${searchMatches.length} (Page ${pageNum})`;
        jumpToPage(pageNum);
      });

      explainBtn?.addEventListener('click', async () => {
        const targetPage = currentPage;
        const chapterId = (docKey && docKey.startsWith('chapter:')) ? docKey.slice('chapter:'.length) : '';
        if (!explainCache.has(targetPage) && !navigator.onLine) {
          showToast('Connect to internet to get AI explanation of this page.', 'warning');
          return;
        }
        const showExplanation = (exp) => {
          const expHtml = `
            <div class="stack" style="gap:10px;">
              <div class="row-wrap" style="justify-content:space-between;">
                <span class="badge badge-navy">${esc(exp.model || 'Gemini AI')}</span>
                ${exp.simpleHindi ? `<button type="button" class="btn btn-sky btn-sm" id="pdf-exp-speak">&#128266; Listen Hindi</button>` : ''}
              </div>
              ${exp.simpleEnglish ? `<div><strong>Simple English:</strong><p style="margin:4px 0 0;">${esc(exp.simpleEnglish)}</p></div>` : ''}
              ${exp.simpleHindi ? `<div class="card card-compact" style="background:var(--sky-50);color:#0f172a;"><strong>आसान हिन्दी में:</strong><p style="margin:4px 0 0;">${esc(exp.simpleHindi)}</p></div>` : ''}
              ${Array.isArray(exp.keyPoints) && exp.keyPoints.length > 0 ? `
                <div>
                  <strong>Key Points:</strong>
                  <ul class="clean-list" style="margin-top:4px;">
                    ${exp.keyPoints.map((pt) => `<li>${esc(pt)}</li>`).join('')}
                  </ul>
                </div>
              ` : ''}
              ${exp.examTip ? `<div class="notice-banner is-info"><div><strong>JMI Exam Tip:</strong> ${esc(exp.examTip)}</div></div>` : ''}
            </div>
          `;
          const dlg = openReaderModalOrDrawer(
            `explain:${targetPage}`,
            `Page ${targetPage} — ${exp.pageTitle || 'AI Summary'}`,
            expHtml
          );
          dlg?.querySelector('#pdf-exp-speak')?.addEventListener('click', () => {
            global.ARSpeech?.speak(exp.simpleHindi, 'hi-IN');
          });
        };

        if (explainCache.has(targetPage)) {
          showExplanation(explainCache.get(targetPage));
          return;
        }

        explainBtn.disabled = true;
        explainBtn.textContent = 'Explaining...';
        try {
          const pageText = await getPagePlainText(targetPage);
          if (pageText.length < 20) {
            showToast('This page has too little selectable text (likely an image or diagram).', 'warning');
            return;
          }
          const res = await global.ARApi.aiRequest({
            action: 'explain_pdf_page',
            chapterId,
            pageNumber: targetPage,
            pageText
          });
          if (!res || !res.explanation) throw new Error('Empty AI explanation');
          explainCache.set(targetPage, res.explanation);
          showExplanation(res.explanation);
        } catch (err) {
          showToast(err.message || 'Could not explain this PDF page right now.', 'danger');
        } finally {
          explainBtn.disabled = false;
          explainBtn.innerHTML = '&#10024; Explain Page';
        }
      });

      queueAllVisibleRenders(true);
      updatePageBadge(1);
      if (savedResumePage > 1 && savedResumePage <= totalPages) {
        global.setTimeout(() => {
          jumpToPage(savedResumePage);
          showToast(`Resumed at Page ${savedResumePage}/${totalPages}`, 'info');
        }, 120);
      }

      let isReadingAloud = false;
      const resetReadAloudBtn = () => {
        isReadingAloud = false;
        if (speakPageBtn && speakPageBtn.isConnected) {
          speakPageBtn.innerHTML = '&#128266; Read Page';
        }
      };
      speakPageBtn?.addEventListener('click', async () => {
        if (isReadingAloud) {
          global.ARSpeech?.stop?.();
          resetReadAloudBtn();
          return;
        }
        try {
          global.ARSpeech?.primeForGesture?.();
          const txt = await getPagePlainText(currentPage);
          if (!txt || txt.length < 10) {
            showToast('Is page par readable text nahi mila.', 'warning');
            return;
          }
          isReadingAloud = true;
          speakPageBtn.innerHTML = '&#9209; Stop';
          const started = global.ARSpeech?.speak?.(txt.slice(0, 1200), 'en-IN', null, { onEnd: resetReadAloudBtn });
          if (!started) {
            resetReadAloudBtn();
          }
        } catch (_err) {
          resetReadAloudBtn();
        }
      });

      pageWordsBtn?.addEventListener('click', async () => {
        try {
          const targetPage = currentPage;
          const txt = await getPagePlainText(targetPage);
          const hardWords = global.ARDictionary?.extractWordsFromText
            ? global.ARDictionary.extractWordsFromText(txt, 24)
            : [];
          if (hardWords.length === 0) {
            showToast('Is page par key words extract nahi ho paaye.', 'warning');
            return;
          }
          const savedVocab = await global.ARStorage.getAllVocabulary();
          const vocabMap = new Map((savedVocab || []).map((v) => [String(v.word || '').toLowerCase(), v]));
          const renderWordsPanel = () => {
            const wordsHtml = `
              <p class="small-note" style="margin-top:0;${inAppDialog ? 'color:#cbd5e1;' : ''}">Kisi bhi word par tap karein uska Hindi meaning, definition &amp; pronunciation sunne ke liye:</p>
              <div class="stack" style="gap:8px;max-height:42vh;overflow-y:auto;">
                ${hardWords.map((w, idx) => {
                  const hit = vocabMap.get(w.toLowerCase());
                  const hi = hit?.hindiMeaning || (Array.isArray(hit?.hindiMeanings) ? hit.hindiMeanings[0] : '') || '';
                  return `
                    <div class="card card-compact row-wrap" style="justify-content:space-between;align-items:center;gap:8px;${inAppDialog ? 'background:rgba(255,255,255,0.06);color:#f8fafc;' : ''}">
                      <div style="min-width:0;flex:1;">
                        <strong>${idx + 1}. ${esc(w)}</strong>
                        ${hi ? `<div class="small-note" style="color:${inAppDialog ? '#7dd3fc' : 'var(--sky-700)'};">${esc(hi)}</div>` : `<div class="small-note" ${inAppDialog ? 'style="color:#cbd5e1;"' : ''}>Tap Define for Hindi meaning &amp; audio</div>`}
                      </div>
                      <button type="button" class="btn btn-primary btn-sm" data-pg-word="${esc(w)}">&#128266; Define</button>
                    </div>
                  `;
                }).join('')}
              </div>
            `;
            const body = openReaderModalOrDrawer(
              `words:${targetPage}`,
              `Page ${targetPage} — Key Words (${hardWords.length})`,
              wordsHtml
            );
            body?.querySelectorAll('[data-pg-word]').forEach((btn) => {
              btn.addEventListener('click', () => {
                const w = btn.getAttribute('data-pg-word');
                if (inAppDialog) {
                  openInlineWordLookupInReader(w, renderWordsPanel);
                } else {
                  closeDialog();
                  global.ARDictionary?.openFloatingDictionary?.(w);
                }
              });
            });
          };
          renderWordsPanel();
        } catch (_err) {
          showToast('Page words load nahi ho paaye.', 'warning');
        }
      });
    } catch (_pdfErr) {
      // Graceful fallback when pdf.js CDN is unavailable offline
      if (pageInd) pageInd.textContent = title;
      if (blobUrl) {
        stage.style.padding = '0';
        stage.innerHTML = `<iframe class="ncert-pdf-frame" src="${blobUrl}#page=1&zoom=page-width" title="${esc(title)}"></iframe>`;
      } else {
        stage.innerHTML = `<div class="notice-banner is-warning">Unable to render PDF offline. Connect once to initialize viewer.</div>`;
      }
    }
  }

  async function openPyqPdfReaderDialog(year, pyqMeta) {
    const esc = global.ARAnalytics.escapeHtml;
    const bodyEl = openCustomDialog(
      `JMI Class 9 Entrance — ${year} Paper`,
      `<div class="empty-state" style="padding:28px 14px;"><strong>Loading ${year} Question Paper PDF...</strong><p class="small-note" style="margin:6px 0 0;">Fetching &amp; caching locally for offline reading...</p></div>`,
      [{ label: 'Close', className: 'btn btn-primary', close: true }],
      { wide: true }
    );

    let activeUrl = null;
    const closeBtn = document.getElementById('dialog-close-btn');
    const cleanupUrl = () => {
      if (activeUrl) {
        try { URL.revokeObjectURL(activeUrl); } catch (_e) {}
        activeUrl = null;
      }
    };
    closeBtn?.addEventListener('click', cleanupUrl, { once: true });
    document.getElementById('app-dialog')?.addEventListener('close', cleanupUrl, { once: true });
    document.getElementById('dialog-footer')?.querySelector('button')?.addEventListener('click', cleanupUrl, { once: true });

    try {
      const bytes = await downloadPyqPdfBytes(year, pyqMeta);
      const blob = new Blob([bytes], { type: 'application/pdf' });
      activeUrl = URL.createObjectURL(blob);
      await mountPdfReader(bodyEl, {
        bytes,
        blobUrl: activeUrl,
        title: `JMI ${year} Question Paper`,
        docKey: `pyq:${year}`
      });
    } catch (err) {
      bodyEl.innerHTML = `<div class="notice-banner is-warning">${esc(err.message || 'Could not load PDF.')}</div>`;
    }
  }

  global.ARApp = {
    PYQ_YEARS,
    navigate,
    getCurrentRouteState: () => ({ ...currentRouteState }),
    goBack,
    restartApp,
    hardRefreshApp,
    openInstallHelp,
    showToast,
    openCustomDialog,
    confirmDialog,
    showNcertRequiredPopup,
    closeDialog,
    renderPdfFirstPagePreview,
    buildPyq3dBookHtml,
    downloadPyqPdfBytes,
    mountPdfReader,
    openPyqPdfReaderDialog,
    ico,
    getTheme,
    applyTheme,
    toggleTheme
  };

  document.addEventListener('DOMContentLoaded', bootstrap);
})(window);
