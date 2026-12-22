/* =========================================================
   ALI RAJA | api.js
   Authenticated API Client with CSRF protection, offline
   detection, and clean error reporting.
   ========================================================= */

(function (global) {
  'use strict';

  let csrfToken = null;

  function setCsrfToken(token) {
    csrfToken = token || null;
  }

  function getCsrfToken() {
    return csrfToken;
  }

  async function request(url, options = {}) {
    if (!navigator.onLine) {
      const err = new Error('You are currently offline. Internet connection is required for this action.');
      err.code = 'OFFLINE';
      throw err;
    }

    const method = (options.method || 'GET').toUpperCase();
    const headers = {
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...(options.headers || {})
    };
    if (method !== 'GET' && method !== 'HEAD' && csrfToken) {
      headers['X-CSRF-Token'] = csrfToken;
    }

    let response;
    try {
      response = await fetch(url, {
        method,
        credentials: 'same-origin',
        headers,
        body: options.body ? JSON.stringify(options.body) : undefined
      });
    } catch (_networkErr) {
      const err = new Error('Network unavailable. Saved locally where supported.');
      err.code = 'NETWORK_ERROR';
      throw err;
    }

    let payload = null;
    try {
      payload = await response.json();
    } catch (_parseErr) {
      payload = null;
    }

    if (!response.ok || (payload && payload.ok === false)) {
      const message = (payload && payload.error) || `Request failed (${response.status})`;
      const err = new Error(message);
      err.status = response.status;
      err.code = (payload && payload.code) || 'API_ERROR';
      if (response.status === 401 && typeof global.ARAuth?.onUnauthorized === 'function') {
        global.ARAuth.onUnauthorized();
      }
      throw err;
    }

    return payload;
  }

  function notifySyncChannel(source) {
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        const bc = new BroadcastChannel('ali-raja-live-sync');
        bc.postMessage({ source, at: Date.now() });
        bc.close();
      }
    } catch (_e) {}
  }

  global.ARApi = {
    setCsrfToken,
    getCsrfToken,
    getHealth: () => request('/api/health'),
    getBootstrapStatus: () => request('/api/bootstrap'),
    runBootstrap: (body) => request('/api/bootstrap', { method: 'POST', body }),
    getSession: () => request('/api/auth'),
    login: (username, password) => request('/api/auth?action=login', { method: 'POST', body: { username, password } }),
    logout: () => request('/api/auth?action=logout', { method: 'POST', body: {} }),
    fetchBootstrapData: () => request('/api/data?resource=bootstrap'),
    fetchBootstrapLite: () => request('/api/data?resource=bootstrap&lite=1'),
    fetchContentPack: () => request('/api/data?resource=contentPack'),
    fetchLiveDelta: () => request('/api/data?resource=liveDelta'),
    fetchChaptersOnly: () => request('/api/data?resource=chapters'),
    fetchSyncPulse: (seenParentAt = 0) => request(`/api/data?resource=syncPulse${seenParentAt > 0 ? `&seenParentAt=${encodeURIComponent(seenParentAt)}` : ''}`),
    fetchChapterDetail: (chapterId) => request(`/api/data?resource=chapter&chapterId=${encodeURIComponent(chapterId)}`),
    fetchParentChapterQuestions: (chapterId) => request(`/api/data?resource=parentQuestions&chapterId=${encodeURIComponent(chapterId)}`),
    fetchChapterPdfChunk: (chapterId, chunkIndex) => request(`/api/data?resource=chapterPdfChunk&chapterId=${encodeURIComponent(chapterId)}&chunkIndex=${encodeURIComponent(chunkIndex)}`),
    fetchPyqPdfChunk: (year, chunkIndex) => request(`/api/data?resource=pyqPdfChunk&year=${encodeURIComponent(year)}&chunkIndex=${encodeURIComponent(chunkIndex)}`),
    saveChapterState: (payload) => request('/api/data?resource=chapterState', { method: 'POST', body: payload }),
    updateVocabularyFlag: (wordId, action) => request('/api/data?resource=vocabulary', { method: 'POST', body: { wordId, action } }),
    updateMistake: (payload) => request('/api/data?resource=mistake', { method: 'POST', body: payload }).then((r) => { notifySyncChannel('student'); return r; }),
    saveVocabTestHistory: (payload) => request('/api/data?resource=vocabTestHistory', { method: 'POST', body: payload }),
    saveQuestions: (questions) => request('/api/data?resource=question', { method: 'POST', body: { questions } }),
    aiRequest: (body) => request('/api/ai', { method: 'POST', body }),
    fetchTtsAudio: (payload) => request('/api/ai', { method: 'POST', body: { action: 'tts', ...payload } }),
    prepareExam: (body) => request('/api/exams?action=prepare', { method: 'POST', body }),
    submitExam: (body) => request('/api/exams?action=submit', { method: 'POST', body }).then((r) => { notifySyncChannel('student'); return r; }),
    getExamAttempt: (attemptId) => request(`/api/exams?attemptId=${encodeURIComponent(attemptId)}`),
    saveGeminiLock: (payload) => request('/api/data?resource=geminiLock', { method: 'POST', body: payload }),
    sendStudentDoubt: (payload) => request('/api/data?resource=studentDoubt', { method: 'POST', body: payload }),
    postTelemetry: (payload) => request('/api/data?resource=appTelemetry', { method: 'POST', body: payload }),
    syncEvents: (events) => request('/api/sync', { method: 'POST', body: { events } }).then((r) => { notifySyncChannel('student'); return r; }),
    getParentOverview: () => request('/api/parent'),
    parentAction: (action, body) => request(`/api/parent?action=${encodeURIComponent(action)}`, { method: 'POST', body }).then((r) => { notifySyncChannel('parent'); return r; }),
    getVapidPublicKey: () => request('/api/push?action=vapidPublicKey'),
    getPushStatus: () => request('/api/push?action=status'),
    subscribePush: (subscription) => request('/api/push?action=subscribe', { method: 'POST', body: { subscription } }),
    unsubscribePush: (endpoint) => request('/api/push?action=unsubscribe', { method: 'POST', body: { endpoint } }),
    sendTestPush: () => request('/api/push?action=test', { method: 'POST', body: {} }),
    acknowledgeWakeup: () => request('/api/push?action=wakeupAck', { method: 'POST', body: {} }),
    fetchLatestParentAlert: () => request('/api/push?action=latestAlert'),
    acknowledgeParentAlert: (alertId) => request('/api/push?action=ackParentAlert', { method: 'POST', body: { alertId } }),
    sendStudyHeartbeat: (chapterId = null, route = null) => request('/api/push?action=heartbeat', { method: 'POST', body: { chapterId, ...(route ? { route } : {}) } }),
    triggerPushTick: () => request('/api/push?action=tick', { method: 'POST', body: {} }),
    getVcState: () => request('/api/vc?action=state'),
    startVcCall: (payload) => request('/api/vc?action=start', { method: 'POST', body: payload }),
    signalVcCall: (payload) => request('/api/vc?action=signal', { method: 'POST', body: payload }),
    endVcCall: (payload) => request('/api/vc?action=end', { method: 'POST', body: payload }),
    saveVcTurnConfig: (payload) => request('/api/vc?action=save_turn', { method: 'POST', body: payload })
  };
})(window);
