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
    profile: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>'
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
    setTimeout(() => toast.remove(), 3500);
  }

  function closeDialog() {
    const dlg = document.getElementById('app-dialog');
    if (!dlg) return;
    dlg.classList.remove('is-reader-wide');
    if (typeof dlg.close === 'function' && dlg.open) dlg.close();
    else dlg.removeAttribute('open');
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
      buttons.push({ label: 'Open 7. NCERT Book', className: 'btn btn-secondary', id: 'dlg-ncert-tab-btn' });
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
    else if (['daily', 'mistakes', 'vocab'].includes(route)) mapped = 'practice';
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

  async function navigate(route, params = {}, options = {}) {
    closeDialog();
    if (global.ARSpeech) global.ARSpeech.stop();
    global.ARExamination.stopExamTimer();
    if (route === 'learn' && !options.fromHistory && !Object.prototype.hasOwnProperty.call(params, 'subjectFilter')) {
      params = { ...params, subjectFilter: 'all' };
    }
    const user = global.ARAuth.getCurrentUser();
    const main = document.getElementById('main-content');
    if (!main) return;

    if (!user) {
      global.ARAuth.renderAuthGate(main, { bootstrapped: true, onAuthenticated: () => restartApp() });
      return;
    }

    if (user.role === 'parent') {
      updateShellForRole('parent');
      await global.ARParent.renderParentDashboard(main);
      return;
    }

    if (!options.fromHistory) writeRouteHistory(route, params, Boolean(options.replaceHistory));

    updateShellForRole('student');
    updateNavHighlight(route);

    try {
      if (route === 'dashboard') {
        await global.ARDashboard.renderDashboard(main);
      } else if (route === 'learn') {
        await global.ARPractice.renderSubjectsAndChapters(main, { ...params, mode: 'learn' });
      } else if (route === 'chapter') {
        await global.ARPractice.renderChapterPage(main, params.chapterId, params.tab || 'video');
      } else if (route === 'practice') {
        if (params.customQuestions) {
          await global.ARPractice.startChapterPractice(main, 'custom', 'Mixed', params.customQuestions, params.customTitle, params.onReassessComplete);
        } else {
          await global.ARPractice.renderPracticeHub(main);
        }
      } else if (route === 'tests') {
        await global.ARPractice.renderTestsHub(main);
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
      } else if (route === 'vocab') {
        await global.ARVocab.renderVocabularyHub(main);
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

    global.scrollTo({ top: 0, behavior: 'instant' });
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
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (refreshing) return;
      refreshing = true;
      window.location.reload();
    });
  }

  async function restartApp(defaultUsername = 'ali.raja') {
    const main = document.getElementById('main-content');
    const authRes = await global.ARAuth.initSession();
    if (!authRes.authenticated) {
      global.ARAuth.renderAuthGate(main, {
        bootstrapped: authRes.bootstrapped,
        defaultUsername,
        onAuthenticated: () => restartApp()
      });
      return;
    }

    if (navigator.onLine) {
      await global.ARStorage.flushSyncQueue();
      await global.ARStorage.hydrateFromServer();
    }

    if (authRes.user.role === 'parent') {
      updateShellForRole('parent');
      await global.ARParent.renderParentDashboard(main);
      return;
    }

    updateShellForRole('student');
    const activeExam = await global.ARStorage.getActiveExam();
    if (activeExam && activeExam.questions && activeExam.questions.length > 0) {
      await navigate('exam', { autoResume: true }, { replaceHistory: true });
    } else if (history.state && history.state.appRoute) {
      await navigate(history.state.route, history.state.params || {}, { replaceHistory: true });
    } else {
      await navigate('dashboard', {}, { replaceHistory: true });
    }
    global.ARSchedule?.start();
  }

  async function bootstrap() {
    document.querySelectorAll('.bnav-icon[data-icon]').forEach((el) => {
      const key = el.getAttribute('data-icon');
      if (BOTTOM_ICONS[key]) el.innerHTML = BOTTOM_ICONS[key];
    });

    setupHistoryControls();

    document.getElementById('dialog-close-btn')?.addEventListener('click', closeDialog);
    document.getElementById('header-dict-btn')?.addEventListener('click', () => navigate('dictionary'));
    document.querySelectorAll('[data-route]').forEach((btn) => {
      btn.addEventListener('click', () => navigate(btn.getAttribute('data-route')));
    });

    updateConnectionUI();
    window.addEventListener('online', async () => {
      updateConnectionUI();
      const flushed = await global.ARStorage.flushSyncQueue();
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

    const wantHindi = String(lang || '').toLowerCase().startsWith('hi');
    if (wantHindi) {
      return voices.find((v) => /^hi[-_]in$/i.test(v.lang))
        || voices.find((v) => /^hi/i.test(v.lang))
        || voices.find((v) => /lekha|swara|madhur|kalpana|heera|hemant|hindi/i.test(v.name))
        || null;
    }

    // Strongly prefer Indian English (en-IN) voices over US/UK voices
    const enInVoices = voices.filter((v) => /^en[-_]in$/i.test(v.lang));
    if (enInVoices.length > 0) {
      return enInVoices.find((v) => /rishi|veena|neerja|prabhat|heera|ravi|isha|google/i.test(v.name)) || enInVoices[0];
    }
    return voices.find((v) => /rishi|veena|neerja|prabhat|heera|ravi|isha|sangeeta|neel|india/i.test(v.name))
      || voices.find((v) => /^en[-_]gb$/i.test(v.lang))
      || voices.find((v) => /^en/i.test(v.lang))
      || null;
  }

  function buildUtterance(text, lang = 'en-IN', customRate = null) {
    const clean = String(text || '').trim().slice(0, 3500);
    const isHindi = String(lang || '').toLowerCase().startsWith('hi');
    const resolvedLang = isHindi ? 'hi-IN' : 'en-IN';
    const utter = new global.SpeechSynthesisUtterance(clean);
    utter.lang = resolvedLang;
    const voice = pickIndianVoice(resolvedLang);
    if (voice) utter.voice = voice;

    // Clear, slower pace: single words ~0.78, definitions/Hindi explanations ~0.72
    const wordCount = clean ? clean.split(/\s+/).length : 1;
    utter.rate = typeof customRate === 'number'
      ? customRate
      : (isHindi || wordCount > 2 ? 0.72 : 0.78);
    utter.pitch = 1.0;
    return utter;
  }

  global.ARSpeech = {
    isSupported: () => typeof global.speechSynthesis !== 'undefined' && typeof global.SpeechSynthesisUtterance !== 'undefined',
    stop: () => {
      try {
        if (typeof global.speechSynthesis !== 'undefined') global.speechSynthesis.cancel();
      } catch (_err) {}
    },
    speak: (text, lang = 'en-IN', customRate = null) => {
      const clean = String(text || '').trim();
      if (!clean) return false;
      if (!global.ARSpeech.isSupported()) {
        showToast('Audio read-aloud is not supported in this browser.', 'warning');
        return false;
      }
      try {
        global.speechSynthesis.cancel();
        const utter = buildUtterance(clean, lang, customRate);
        global.speechSynthesis.speak(utter);
        return true;
      } catch (_err) {
        return false;
      }
    },
    speakBilingual: (englishText, hindiText) => {
      const enClean = String(englishText || '').trim();
      const hiClean = String(hindiText || '').trim();
      if (!enClean && !hiClean) return false;
      if (!global.ARSpeech.isSupported()) {
        showToast('Audio read-aloud is not supported in this browser.', 'warning');
        return false;
      }
      try {
        global.speechSynthesis.cancel();
        if (enClean) global.speechSynthesis.speak(buildUtterance(enClean, 'en-IN', 0.72));
        if (hiClean) global.speechSynthesis.speak(buildUtterance(hiClean, 'hi-IN', 0.70));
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
    document.getElementById('dialog-footer')?.querySelector('button')?.addEventListener('click', cleanupUrl, { once: true });

    try {
      const bytes = await downloadPyqPdfBytes(year, pyqMeta);
      const blob = new Blob([bytes], { type: 'application/pdf' });
      activeUrl = URL.createObjectURL(blob);
      bodyEl.innerHTML = `
        <div class="stack" style="gap:10px;">
          <div class="row-wrap" style="justify-content:space-between;">
            <span class="small-note"><strong>${esc(pyqMeta.fileName || `JMI_${year}_Paper.pdf`)}</strong> (${(bytes.length / (1024 * 1024)).toFixed(2)} MB)</span>
            <button type="button" class="btn btn-secondary btn-sm" id="pyq-dlg-full">Fullscreen Reader</button>
          </div>
          <div class="ncert-pdf-frame-wrap" id="pyq-dlg-wrap">
            <iframe class="ncert-pdf-frame" src="${activeUrl}#page=1&zoom=page-width" title="JMI ${year} Paper PDF"></iframe>
          </div>
        </div>
      `;
      bodyEl.querySelector('#pyq-dlg-full')?.addEventListener('click', () => {
        const wrap = bodyEl.querySelector('#pyq-dlg-wrap');
        if (wrap?.requestFullscreen) wrap.requestFullscreen().catch(() => {});
      });
    } catch (err) {
      bodyEl.innerHTML = `<div class="notice-banner is-warning">${esc(err.message || 'Could not load PDF.')}</div>`;
    }
  }

  global.ARApp = {
    PYQ_YEARS,
    navigate,
    goBack,
    restartApp,
    openInstallHelp,
    showToast,
    openCustomDialog,
    confirmDialog,
    showNcertRequiredPopup,
    closeDialog,
    renderPdfFirstPagePreview,
    buildPyq3dBookHtml,
    downloadPyqPdfBytes,
    openPyqPdfReaderDialog
  };

  document.addEventListener('DOMContentLoaded', bootstrap);
})(window);
