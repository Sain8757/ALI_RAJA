/* =========================================================
   ALI RAJA | auth.js
   Session Gate for ali.raja (student) & parent (parent),
   One-Time Account Bootstrap Setup, and Offline Fallback.
   ========================================================= */

(function (global) {
  'use strict';

  const CACHED_PROFILE_KEY = 'cachedAuthProfile';
  let currentUser = null;
  let serverAvailable = true;

  function getCurrentUser() {
    return currentUser;
  }

  function isParent() {
    return Boolean(currentUser && currentUser.role === 'parent');
  }

  function isStudent() {
    return Boolean(currentUser && currentUser.role === 'student');
  }

  async function initSession() {
    if (!navigator.onLine) {
      const cached = await global.ARStorage.getKV(CACHED_PROFILE_KEY, null);
      if (cached && cached.role === 'student') {
        currentUser = { ...cached, offlineCached: true };
        return { authenticated: true, bootstrapped: true, user: currentUser, offline: true };
      }
      return { authenticated: false, bootstrapped: true, user: null, offline: true };
    }

    try {
      const res = await global.ARApi.getSession();
      serverAvailable = true;
      if (res.authenticated && res.user) {
        currentUser = res.user;
        global.ARApi.setCsrfToken(res.csrfToken);
        await global.ARStorage.setKV(CACHED_PROFILE_KEY, res.user);
        return { authenticated: true, bootstrapped: true, user: res.user };
      }
      currentUser = null;
      global.ARApi.setCsrfToken(null);
      return { authenticated: false, bootstrapped: Boolean(res.bootstrapped), user: null };
    } catch (_err) {
      // If backend/DB isn't reachable (e.g. offline cache), fall back gracefully if student profile cached
      serverAvailable = false;
      const cached = await global.ARStorage.getKV(CACHED_PROFILE_KEY, null);
      if (cached && cached.role === 'student') {
        currentUser = { ...cached, offlineCached: true };
        return { authenticated: true, bootstrapped: true, user: currentUser, offline: true };
      }
      return { authenticated: false, bootstrapped: true, user: null, serverError: true };
    }
  }

  async function logout() {
    try {
      if (navigator.onLine && global.ARApi.getCsrfToken()) {
        await global.ARApi.logout();
      }
    } catch (_err) {
      // clear local session regardless
    }
    currentUser = null;
    global.ARApi.setCsrfToken(null);
    await global.ARStorage.setKV(CACHED_PROFILE_KEY, null);
  }

  function onUnauthorized() {
    currentUser = null;
    global.ARApi.setCsrfToken(null);
  }

  function renderAuthGate(container, options = {}) {
    const bootstrapped = options.bootstrapped !== false;
    const esc = global.ARAnalytics.escapeHtml;
    const header = document.getElementById('app-header');
    const bnav = document.getElementById('bottom-nav');
    if (header) header.classList.add('hidden');
    if (bnav) bnav.classList.add('hidden');

    if (!bootstrapped) {
      renderBootstrapSetup(container);
      return;
    }

    let selectedRole = options.defaultUsername === 'parent' ? 'parent' : 'ali.raja';

    container.innerHTML = `
      <div class="auth-shell">
        <div class="card auth-card">
          <div class="auth-brand">
            <img src="assets/logo.png" alt="ALI RAJA monogram" width="68" height="68" class="auth-logo">
            <h1 class="auth-title">ALI RAJA</h1>
            <p class="auth-subtitle">JMI Class 9 Entrance Preparation 2027</p>
          </div>

          ${!navigator.onLine ? `
            <div class="notice-banner is-warning" style="margin-bottom:16px;">
              <div><strong>Offline Mode:</strong> Connect to the internet once on this device to sign in and download your syllabus and notes.</div>
            </div>
          ` : ''}

          <div class="auth-role-tabs" role="tablist" aria-label="Account Selection">
            <button type="button" class="auth-role-btn ${selectedRole === 'ali.raja' ? 'active' : ''}" data-pick-user="ali.raja">
              Student (ali.raja)
            </button>
            <button type="button" class="auth-role-btn ${selectedRole === 'parent' ? 'active' : ''}" data-pick-user="parent">
              Parent Portal
            </button>
          </div>

          <form id="auth-login-form" class="stack" style="gap:14px;">
            <div class="form-field">
              <label class="form-label" for="auth-username">Username</label>
              <input id="auth-username" class="input" type="text" autocomplete="username" value="${esc(selectedRole)}" readonly required>
            </div>
            <div class="form-field">
              <label class="form-label" for="auth-password">Password</label>
              <input id="auth-password" class="input" type="password" autocomplete="current-password" required placeholder="Enter your password">
            </div>
            <div id="auth-error" class="small-note hidden" style="color:var(--danger-text);font-weight:700;"></div>
            <button type="submit" class="btn btn-primary btn-lg" id="auth-submit-btn" ${!navigator.onLine ? 'disabled' : ''}>
              Sign In to ALI RAJA
            </button>
          </form>

          <p class="small-note" style="margin:16px 0 0;text-align:center;">
            Private educational workspace. Public registration is disabled.
          </p>
        </div>
      </div>
    `;

    const usernameInput = container.querySelector('#auth-username');
    container.querySelectorAll('[data-pick-user]').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedRole = btn.getAttribute('data-pick-user');
        usernameInput.value = selectedRole;
        container.querySelectorAll('[data-pick-user]').forEach((b) => {
          b.classList.toggle('active', b.getAttribute('data-pick-user') === selectedRole);
        });
        container.querySelector('#auth-password').focus();
      });
    });

    const form = container.querySelector('#auth-login-form');
    const errEl = container.querySelector('#auth-error');
    const submitBtn = container.querySelector('#auth-submit-btn');

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      errEl.classList.add('hidden');
      const username = usernameInput.value.trim();
      const password = container.querySelector('#auth-password').value;

      submitBtn.disabled = true;
      submitBtn.textContent = 'Signing in...';
      try {
        const res = await global.ARApi.login(username, password);
        currentUser = res.user;
        global.ARApi.setCsrfToken(res.csrfToken);
        await global.ARStorage.setKV(CACHED_PROFILE_KEY, res.user);
        if (typeof options.onAuthenticated === 'function') {
          await options.onAuthenticated(res.user);
        }
      } catch (err) {
        errEl.textContent = err.message || 'Sign in failed.';
        errEl.classList.remove('hidden');
        submitBtn.disabled = false;
        submitBtn.textContent = 'Sign In to ALI RAJA';
      }
    });
  }

  function renderBootstrapSetup(container) {
    container.innerHTML = `
      <div class="auth-shell">
        <div class="card auth-card" style="max-width:500px;">
          <div class="auth-brand">
            <img src="assets/logo.png" alt="ALI RAJA monogram" width="64" height="64" class="auth-logo">
            <h1 class="auth-title">Initial Account Setup</h1>
            <p class="auth-subtitle">One-time secure setup for Student (<code>ali.raja</code>) &amp; Parent (<code>parent</code>)</p>
          </div>

          <div class="notice-banner" style="margin-bottom:16px;">
            <div class="small-note">
              Set strong passwords (at least 8 characters, different for Student and Parent). Passwords are hashed with Argon2id on the server and never stored in plain text. Once completed, public setup locks permanently.
            </div>
          </div>

          <form id="bootstrap-form" class="stack" style="gap:12px;">
            <div class="form-field">
              <label class="form-label" for="bs-student-pass">Student Password (<code>ali.raja</code>)</label>
              <input id="bs-student-pass" type="password" minlength="8" class="input" required placeholder="Minimum 8 characters">
            </div>
            <div class="form-field">
              <label class="form-label" for="bs-parent-pass">Parent Password (<code>parent</code>)</label>
              <input id="bs-parent-pass" type="password" minlength="8" class="input" required placeholder="Different password, min 8 chars">
            </div>
            <div class="form-field">
              <label class="form-label" for="bs-token">Bootstrap Token (only if set on Vercel)</label>
              <input id="bs-token" type="password" class="input" placeholder="Leave blank if not configured">
            </div>
            <div id="bs-error" class="small-note hidden" style="color:var(--danger-text);font-weight:700;"></div>
            <button type="submit" class="btn btn-primary btn-lg" id="bs-submit-btn">Create Accounts &amp; Seed Syllabus</button>
          </form>
        </div>
      </div>
    `;

    const form = container.querySelector('#bootstrap-form');
    const errEl = container.querySelector('#bs-error');
    const btn = container.querySelector('#bs-submit-btn');

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      errEl.classList.add('hidden');
      const studentPassword = container.querySelector('#bs-student-pass').value;
      const parentPassword = container.querySelector('#bs-parent-pass').value;
      const bootstrapToken = container.querySelector('#bs-token').value.trim();

      btn.disabled = true;
      btn.textContent = 'Creating accounts...';
      try {
        await global.ARApi.runBootstrap({ studentPassword, parentPassword, bootstrapToken });
        global.ARApp.showToast('Accounts created! Please sign in.', 'success');
        global.ARApp.restartApp();
      } catch (err) {
        errEl.textContent = err.message || 'Setup failed.';
        errEl.classList.remove('hidden');
        btn.disabled = false;
        btn.textContent = 'Create Accounts & Seed Syllabus';
      }
    });
  }

  global.ARAuth = {
    initSession,
    getCurrentUser,
    isParent,
    isStudent,
    logout,
    onUnauthorized,
    renderAuthGate,
    isServerAvailable: () => serverAvailable
  };
})(window);
