/* =========================================================
   ALI RAJA | vc.js
   Built-in In-App WebRTC Video Call (STUN + Optional TURN):
   - Parent can initiate 1-tap Video Call to Ali's iPad
   - Student auto-answers automatically when app is open/visible
   - Strict Supervision Lock for Student: Camera & Mic CANNOT
     be muted or turned off during an active call (Flip Cam &
     Mini PiP corner dock available so study continues)
   ========================================================= */

(function (global) {
  'use strict';

  const FALLBACK_ICE = [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' }
  ];

  const state = {
    active: false,
    role: null,
    callId: null,
    status: 'idle', // idle | starting | ringing | connecting | active | needs_tap | ending
    pc: null,
    localStream: null,
    remoteStream: null,
    iceServers: FALLBACK_ICE,
    pendingRemoteIce: [],
    localIceQueue: [],
    sentIceKeys: new Set(),
    addedRemoteIceKeys: new Set(),
    remoteDescSet: false,
    facingMode: 'user',
    parentMicMuted: false,
    parentCamOff: false,
    minimized: false,
    pollTimerId: null,
    lockTimerId: null,
    durationTimerId: null,
    answeredAtMs: null,
    handledCallIds: new Set(),
    hostEl: null,
    pendingOffer: null,
    iceFlushTimer: null
  };

  function playChime(kind = 'ring') {
    try {
      const Ctx = global.AudioContext || global.webkitAudioContext;
      if (!Ctx) return;
      const ctx = new Ctx();
      const now = ctx.currentTime;
      const notes = kind === 'ring' ? [660, 880, 1046] : (kind === 'end' ? [520, 390] : [784, 988]);
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + idx * 0.11);
        gain.gain.setValueAtTime(0.001, now + idx * 0.11);
        gain.gain.exponentialRampToValueAtTime(0.08, now + idx * 0.11 + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.11 + 0.18);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + idx * 0.11);
        osc.stop(now + idx * 0.11 + 0.2);
      });
      setTimeout(() => { try { ctx.close(); } catch (_e) {} }, 900);
    } catch (_err) {}
  }

  function fmtDur(ms) {
    const sec = Math.max(0, Math.floor(ms / 1000));
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  function ensureHost() {
    if (state.hostEl && state.hostEl.isConnected) return state.hostEl;
    let el = document.getElementById('ar-vc-overlay');
    if (!el) {
      el = document.createElement('section');
      el.id = 'ar-vc-overlay';
      el.className = 'vc-overlay hidden';
      el.setAttribute('aria-label', 'Parent Student Video Call');
      document.body.appendChild(el);
    }
    state.hostEl = el;
    return el;
  }

  function bindMediaStreamsToDom() {
    const host = state.hostEl;
    if (!host) return;
    const remoteVid = host.querySelector('#vc-remote-video');
    const localVid = host.querySelector('#vc-local-video');
    if (remoteVid && state.remoteStream && remoteVid.srcObject !== state.remoteStream) {
      remoteVid.srcObject = state.remoteStream;
      remoteVid.play?.().catch(() => {});
    }
    if (localVid && state.localStream && localVid.srcObject !== state.localStream) {
      localVid.srcObject = state.localStream;
      localVid.play?.().catch(() => {});
    }
    if (localVid) {
      localVid.classList.toggle('is-mirrored', state.facingMode === 'user');
    }
  }

  function renderVcOverlay() {
    const host = ensureHost();
    if (!state.active) {
      host.classList.add('hidden');
      host.innerHTML = '';
      return;
    }

    const esc = global.ARAnalytics?.escapeHtml || ((s) => String(s || ''));
    const isStudent = state.role === 'student';
    const isParent = state.role === 'parent';

    host.classList.remove('hidden');
    host.classList.toggle('is-minimized', Boolean(state.minimized));

    const statusMap = {
      starting: 'Starting camera...',
      ringing: isParent ? 'Ringing Ali’s iPad...' : 'Incoming Parent Call...',
      connecting: 'Connecting Video...',
      active: '● Live Connected',
      needs_tap: 'Tap to Allow Camera & Join',
      ending: 'Ending call...'
    };
    const statusText = statusMap[state.status] || 'Video Call';
    const durText = state.answeredAtMs ? fmtDur(Date.now() - state.answeredAtMs) : '00:00';

    host.innerHTML = `
      <div class="vc-card ${state.minimized ? 'is-mini' : ''}">
        <div class="vc-topbar">
          <div class="vc-topbar-left">
            <span class="vc-live-badge ${state.status === 'active' ? 'is-on' : ''}">${esc(statusText)}</span>
            <span class="vc-timer" id="vc-dur-timer">${esc(durText)}</span>
          </div>
          <div class="vc-topbar-right">
            ${isStudent ? '<span class="vc-lock-chip" title="Camera & Mic stay active during Parent supervision">&#128274; Cam &amp; Mic ON</span>' : ''}
            <button type="button" class="btn btn-subtle btn-sm vc-mini-toggle" id="vc-toggle-mini" title="${state.minimized ? 'Expand' : 'Minimize to Corner'}">
              ${state.minimized ? '&#9974; Full' : '&#8722; Mini'}
            </button>
          </div>
        </div>

        <div class="vc-stage">
          <video id="vc-remote-video" class="vc-remote-video" autoplay playsinline></video>
          <div class="vc-remote-placeholder ${state.remoteStream && state.status === 'active' ? 'hidden' : ''}" id="vc-remote-wait">
            <div class="vc-pulse-avatar">${isParent ? 'AR' : 'PA'}</div>
            <strong>${isParent ? 'Ali Raja (iPad)' : 'Parent Supervision Call'}</strong>
            <span class="small-note" style="color:rgba(224,242,254,0.9);">${esc(statusText)}</span>
          </div>
          <video id="vc-local-video" class="vc-local-pip ${state.parentCamOff ? 'is-cam-off' : ''}" autoplay playsinline muted></video>
          ${state.status === 'needs_tap' && isStudent ? `
            <div class="vc-tap-gate">
              <div class="vc-tap-box">
                <strong style="font-size:1.05rem;">&#128222; Parent Video Call</strong>
                <p class="small-note" style="color:#e0f2fe;margin:6px 0 12px;">iPad browser ko pehli baar Camera &amp; Mic permission chahiye — tap karke turant join karein:</p>
                <button type="button" class="btn btn-success btn-lg" id="vc-student-tap-join">&#128249; Allow Camera &amp; Join Now</button>
              </div>
            </div>
          ` : ''}
        </div>

        <div class="vc-controls">
          ${isParent ? `
            <button type="button" class="btn ${state.parentMicMuted ? 'btn-warning' : 'btn-secondary'} btn-sm" id="vc-par-mute">
              ${state.parentMicMuted ? '&#128263; Unmute' : '&#127897; Mute'}
            </button>
            <button type="button" class="btn ${state.parentCamOff ? 'btn-warning' : 'btn-secondary'} btn-sm" id="vc-par-cam">
              ${state.parentCamOff ? '&#128247; Cam Off' : '&#128249; Cam On'}
            </button>
            <button type="button" class="btn btn-subtle btn-sm" id="vc-flip-cam">&#128260; Flip</button>
            <button type="button" class="btn btn-danger btn-sm" id="vc-end-btn">&#128222; End Call</button>
          ` : `
            <button type="button" class="btn btn-sky btn-sm" id="vc-flip-cam">&#128260; Flip Cam</button>
            <span class="small-note" style="color:rgba(224,242,254,0.92);font-weight:700;">
              Parent Connected • Cam &amp; Mic locked ON
            </span>
          `}
        </div>
      </div>
    `;

    bindMediaStreamsToDom();

    host.querySelector('#vc-toggle-mini')?.addEventListener('click', () => {
      state.minimized = !state.minimized;
      renderVcOverlay();
    });

    host.querySelector('#vc-flip-cam')?.addEventListener('click', () => {
      flipCamera();
    });

    host.querySelector('#vc-par-mute')?.addEventListener('click', () => {
      if (!isParent || !state.localStream) return;
      state.parentMicMuted = !state.parentMicMuted;
      state.localStream.getAudioTracks().forEach((t) => { t.enabled = !state.parentMicMuted; });
      renderVcOverlay();
    });

    host.querySelector('#vc-par-cam')?.addEventListener('click', () => {
      if (!isParent || !state.localStream) return;
      state.parentCamOff = !state.parentCamOff;
      state.localStream.getVideoTracks().forEach((t) => { t.enabled = !state.parentCamOff; });
      renderVcOverlay();
    });

    host.querySelector('#vc-end-btn')?.addEventListener('click', () => {
      endCurrentCall('parent');
    });

    host.querySelector('#vc-student-tap-join')?.addEventListener('click', async () => {
      if (!state.pendingOffer || !state.callId) return;
      await answerIncomingWithMedia(state.callId, state.pendingOffer);
    });
  }

  async function acquireMediaStream(allowAudioOnlyFallback = false) {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      throw new Error('Camera/Mic is not supported in this browser or requires HTTPS.');
    }
    const videoConstraints = {
      facingMode: state.facingMode,
      width: { ideal: 640 },
      height: { ideal: 480 }
    };
    const audioConstraints = { echoCancellation: true, noiseSuppression: true };
    try {
      return await navigator.mediaDevices.getUserMedia({ video: videoConstraints, audio: audioConstraints });
    } catch (err) {
      if (allowAudioOnlyFallback && (err.name === 'NotFoundError' || err.name === 'OverconstrainedError')) {
        return navigator.mediaDevices.getUserMedia({ video: false, audio: audioConstraints });
      }
      if (err.name === 'OverconstrainedError') {
        return navigator.mediaDevices.getUserMedia({ video: true, audio: true });
      }
      throw err;
    }
  }

  async function flipCamera() {
    if (!state.localStream || !state.pc) return;
    const nextFacing = state.facingMode === 'user' ? 'environment' : 'user';
    try {
      const nextStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: nextFacing, width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false
      });
      const newTrack = nextStream.getVideoTracks()[0];
      if (!newTrack) return;
      const oldTracks = state.localStream.getVideoTracks();
      oldTracks.forEach((t) => {
        state.localStream.removeTrack(t);
        try { t.stop(); } catch (_e) {}
      });
      state.localStream.addTrack(newTrack);
      newTrack.enabled = state.role === 'student' ? true : !state.parentCamOff;
      const sender = state.pc.getSenders().find((s) => s.track && s.track.kind === 'video');
      if (sender) await sender.replaceTrack(newTrack);
      state.facingMode = nextFacing;
      renderVcOverlay();
    } catch (err) {
      global.ARApp?.showToast?.(err.message || 'Could not switch camera.', 'warning');
    }
  }

  function flushLocalIceSoon() {
    if (state.iceFlushTimer || !state.callId) return;
    state.iceFlushTimer = global.setTimeout(async () => {
      state.iceFlushTimer = null;
      if (!state.active || !state.callId || state.localIceQueue.length === 0) return;
      const batch = state.localIceQueue.splice(0, 30);
      try {
        await global.ARApi.signalVcCall({ callId: state.callId, iceCandidates: batch });
      } catch (_err) {}
    }, 350);
  }

  async function applyRemoteIceList(list) {
    if (!state.pc || !state.remoteDescSet || !Array.isArray(list)) return;
    for (const c of list) {
      if (!c || !c.candidate) continue;
      const key = JSON.stringify(c);
      if (state.addedRemoteIceKeys.has(key)) continue;
      state.addedRemoteIceKeys.add(key);
      try {
        await state.pc.addIceCandidate(new RTCIceCandidate(c));
      } catch (_err) {}
    }
  }

  function createPeerConnection(iceServers) {
    const pc = new RTCPeerConnection({ iceServers: Array.isArray(iceServers) && iceServers.length > 0 ? iceServers : FALLBACK_ICE });
    state.remoteStream = new MediaStream();

    pc.ontrack = (event) => {
      const streams = event.streams || [];
      if (streams[0]) {
        streams[0].getTracks().forEach((t) => {
          if (!state.remoteStream.getTracks().some((x) => x.id === t.id)) {
            state.remoteStream.addTrack(t);
          }
        });
      } else if (event.track) {
        state.remoteStream.addTrack(event.track);
      }
      bindMediaStreamsToDom();
    };

    pc.onicecandidate = (event) => {
      if (!event.candidate) return;
      const candObj = typeof event.candidate.toJSON === 'function'
        ? event.candidate.toJSON()
        : {
            candidate: event.candidate.candidate,
            sdpMid: event.candidate.sdpMid,
            sdpMLineIndex: event.candidate.sdpMLineIndex
          };
      const key = JSON.stringify(candObj);
      if (state.sentIceKeys.has(key)) return;
      state.sentIceKeys.add(key);
      state.localIceQueue.push(candObj);
      flushLocalIceSoon();
    };

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'connected') {
        state.status = 'active';
        if (!state.answeredAtMs) state.answeredAtMs = Date.now();
        renderVcOverlay();
      } else if (pc.connectionState === 'failed') {
        global.ARApp?.showToast?.('VC network connection lost (TURN server Controls -> iPad Alerts me add karein agar alag network par issue aaye).', 'warning');
      }
    };

    if (state.localStream) {
      state.localStream.getTracks().forEach((track) => {
        if (state.role === 'student') track.enabled = true;
        pc.addTrack(track, state.localStream);
      });
    }
    return pc;
  }

  function startStudentMediaEnforcement() {
    if (state.lockTimerId) global.clearInterval(state.lockTimerId);
    let recovering = false;
    state.lockTimerId = global.setInterval(async () => {
      if (!state.active || state.role !== 'student') return;
      if (!state.localStream) return;
      const vTracks = state.localStream.getVideoTracks();
      const aTracks = state.localStream.getAudioTracks();
      for (const t of [...vTracks, ...aTracks]) {
        if (!t.enabled) t.enabled = true;
      }
      const needsVideoRecover = vTracks.length === 0 || vTracks.some((t) => t.readyState === 'ended');
      const needsAudioRecover = aTracks.length === 0 || aTracks.some((t) => t.readyState === 'ended');
      if ((needsVideoRecover || needsAudioRecover) && !recovering) {
        recovering = true;
        try {
          const fresh = await acquireMediaStream(false);
          const senders = state.pc ? state.pc.getSenders() : [];
          for (const kind of ['video', 'audio']) {
            const freshTrack = fresh.getTracks().find((t) => t.kind === kind);
            if (!freshTrack) continue;
            freshTrack.enabled = true;
            state.localStream.getTracks().filter((t) => t.kind === kind).forEach((oldT) => {
              state.localStream.removeTrack(oldT);
              try { oldT.stop(); } catch (_e) {}
            });
            state.localStream.addTrack(freshTrack);
            const sender = senders.find((s) => s.track && s.track.kind === kind);
            if (sender) await sender.replaceTrack(freshTrack);
          }
          bindMediaStreamsToDom();
        } catch (_err) {
        } finally {
          recovering = false;
        }
      }
    }, 1200);
  }

  function startDurationTimer() {
    if (state.durationTimerId) global.clearInterval(state.durationTimerId);
    state.durationTimerId = global.setInterval(() => {
      if (!state.active) return;
      const el = state.hostEl?.querySelector('#vc-dur-timer');
      if (el && state.answeredAtMs) {
        el.textContent = fmtDur(Date.now() - state.answeredAtMs);
      }
    }, 1000);
  }

  function startActiveCallPoller() {
    if (state.pollTimerId) global.clearInterval(state.pollTimerId);
    let ticks = 0;
    state.pollTimerId = global.setInterval(async () => {
      if (!state.active || !state.callId || !navigator.onLine) return;
      ticks++;
      try {
        // Send heartbeat periodically so server knows caller/callee is still alive
        if (ticks % 4 === 0 && state.status !== 'needs_tap') {
          await global.ARApi.signalVcCall({ callId: state.callId });
        }
        const res = await global.ARApi.getVcState();
        const call = res?.call;
        if (!call || call.callId !== state.callId || call.status === 'ended') {
          cleanupLocalVc({ toastMsg: state.role === 'student' ? 'Parent ended the video call.' : 'Video call ended.' });
          return;
        }
        if (state.role === 'parent' && call.answer && !state.remoteDescSet && state.pc) {
          state.remoteDescSet = true;
          await state.pc.setRemoteDescription(new RTCSessionDescription(call.answer));
          state.status = 'active';
          state.answeredAtMs = call.answeredAt || Date.now();
          playChime('join');
          renderVcOverlay();
        }
        const remoteIce = state.role === 'parent' ? call.calleeIce : call.callerIce;
        await applyRemoteIceList(remoteIce);
      } catch (_err) {}
    }, 1400);
  }

  function cleanupLocalVc({ toastMsg = '' } = {}) {
    if (state.pollTimerId) { global.clearInterval(state.pollTimerId); state.pollTimerId = null; }
    if (state.lockTimerId) { global.clearInterval(state.lockTimerId); state.lockTimerId = null; }
    if (state.durationTimerId) { global.clearInterval(state.durationTimerId); state.durationTimerId = null; }
    if (state.iceFlushTimer) { global.clearTimeout(state.iceFlushTimer); state.iceFlushTimer = null; }

    if (state.pc) {
      try { state.pc.close(); } catch (_e) {}
      state.pc = null;
    }
    if (state.localStream) {
      state.localStream.getTracks().forEach((t) => { try { t.stop(); } catch (_e) {} });
      state.localStream = null;
    }
    if (state.remoteStream) {
      state.remoteStream.getTracks().forEach((t) => { try { t.stop(); } catch (_e) {} });
      state.remoteStream = null;
    }

    if (state.active) playChime('end');
    state.active = false;
    state.callId = null;
    state.status = 'idle';
    state.remoteDescSet = false;
    state.pendingRemoteIce = [];
    state.localIceQueue = [];
    state.sentIceKeys.clear();
    state.addedRemoteIceKeys.clear();
    state.answeredAtMs = null;
    state.pendingOffer = null;
    state.parentMicMuted = false;
    state.parentCamOff = false;
    state.minimized = false;
    renderVcOverlay();
    if (toastMsg) global.ARApp?.showToast?.(toastMsg, 'info');
  }

  async function endCurrentCall(reason = 'parent') {
    const cid = state.callId;
    cleanupLocalVc({ toastMsg: 'Video call ended.' });
    if (cid && navigator.onLine) {
      try {
        await global.ARApi.endVcCall({ callId: cid, reason });
      } catch (_err) {}
    }
  }

  async function startParentCall() {
    if (!global.ARAuth?.isParent?.()) return;
    if (!navigator.onLine) {
      global.ARApp?.showToast?.('Video Call ke liye internet connection zaroori hai.', 'warning');
      return;
    }
    if (state.active) {
      state.minimized = false;
      renderVcOverlay();
      return;
    }

    state.active = true;
    state.role = 'parent';
    state.status = 'starting';
    state.facingMode = 'user';
    state.minimized = false;
    state.parentMicMuted = false;
    state.parentCamOff = false;
    renderVcOverlay();

    try {
      const [vcState, stream] = await Promise.all([
        global.ARApi.getVcState(),
        acquireMediaStream(true)
      ]);
      state.iceServers = Array.isArray(vcState?.iceServers) ? vcState.iceServers : FALLBACK_ICE;
      state.localStream = stream;
      state.parentCamOff = stream.getVideoTracks().length === 0;
      state.pc = createPeerConnection(state.iceServers);

      const offer = await state.pc.createOffer({ offerToReceiveAudio: true, offerToReceiveVideo: true });
      await state.pc.setLocalDescription(offer);

      state.status = 'ringing';
      const startRes = await global.ARApi.startVcCall({
        offer: { type: offer.type, sdp: offer.sdp },
        iceCandidates: state.localIceQueue.splice(0, 30)
      });
      state.callId = startRes.call.callId;
      state.handledCallIds.add(state.callId);
      if (Array.isArray(startRes.iceServers)) state.iceServers = startRes.iceServers;

      renderVcOverlay();
      startActiveCallPoller();
      startDurationTimer();
      playChime('ring');
      global.ARApp?.showToast?.(
        startRes.pushSent > 0
          ? 'Calling Ali — iPad par alert gaya & app open hone par auto-answer hoga!'
          : 'Calling Ali — app open hone par auto-answer ho jayega!',
        'info'
      );
    } catch (err) {
      cleanupLocalVc();
      global.ARApp?.showToast?.(err.message || 'Could not start video call. Check camera/mic permission.', 'danger');
    }
  }

  async function answerIncomingWithMedia(callId, callData) {
    try {
      state.status = 'connecting';
      renderVcOverlay();
      const stream = await acquireMediaStream(false);
      // Strictly ensure camera & mic are enabled
      stream.getTracks().forEach((t) => { t.enabled = true; });
      state.localStream = stream;
      state.pc = createPeerConnection(state.iceServers);

      await state.pc.setRemoteDescription(new RTCSessionDescription(callData.offer));
      state.remoteDescSet = true;
      await applyRemoteIceList(callData.callerIce);

      const answer = await state.pc.createAnswer();
      await state.pc.setLocalDescription(answer);

      await global.ARApi.signalVcCall({
        callId,
        answer: { type: answer.type, sdp: answer.sdp },
        iceCandidates: state.localIceQueue.splice(0, 30)
      });

      state.status = 'active';
      state.answeredAtMs = Date.now();
      playChime('join');
      // If Ali is mid-exam, keep VC docked cleanly in corner PiP
      const curRoute = global.ARApp?.getCurrentRouteState?.()?.route;
      if (curRoute === 'exam') state.minimized = true;
      renderVcOverlay();
      startStudentMediaEnforcement();
      startActiveCallPoller();
      startDurationTimer();
      global.ARApp?.showToast?.('Parent Video Call auto-connected (Cam & Mic ON) ✓', 'success');
    } catch (err) {
      if (err.name === 'NotAllowedError' || err.name === 'SecurityError' || err.name === 'NotReadableError') {
        state.status = 'needs_tap';
        state.pendingOffer = callData;
        renderVcOverlay();
        playChime('ring');
        startActiveCallPoller();
      } else {
        cleanupLocalVc();
        global.ARApp?.showToast?.(err.message || 'Could not join video call.', 'warning');
      }
    }
  }

  async function handleIncomingSignal(vcMeta = null) {
    if (!global.ARAuth?.isStudent?.() || !navigator.onLine) return;
    if (document.visibilityState !== 'visible') return;
    if (state.active) return;
    if (vcMeta?.callId && state.handledCallIds.has(vcMeta.callId)) return;

    try {
      const res = await global.ARApi.getVcState();
      const call = res?.call;
      if (!call || call.status !== 'ringing' || !call.offer) return;
      if (state.handledCallIds.has(call.callId)) return;
      state.handledCallIds.add(call.callId);

      state.active = true;
      state.role = 'student';
      state.callId = call.callId;
      state.iceServers = Array.isArray(res.iceServers) ? res.iceServers : FALLBACK_ICE;
      state.facingMode = 'user';
      state.minimized = global.ARApp?.getCurrentRouteState?.()?.route === 'exam';
      state.pendingOffer = call;
      state.status = 'connecting';
      renderVcOverlay();
      playChime('ring');

      await answerIncomingWithMedia(call.callId, call);
    } catch (_err) {}
  }

  async function preauthorizeMedia() {
    const stream = await acquireMediaStream(false);
    const hasVideo = stream.getVideoTracks().length > 0;
    const hasAudio = stream.getAudioTracks().length > 0;
    stream.getTracks().forEach((t) => { try { t.stop(); } catch (_e) {} });
    return { ok: hasVideo && hasAudio, hasVideo, hasAudio };
  }

  // Ensure if Parent closes browser tab abruptly, server ends the call
  window.addEventListener('pagehide', () => {
    if (state.active && state.role === 'parent' && state.callId) {
      try {
        const csrf = global.ARApi?.getCsrfToken?.();
        fetch('/api/vc?action=end', {
          method: 'POST',
          credentials: 'same-origin',
          keepalive: true,
          headers: {
            'Content-Type': 'application/json',
            ...(csrf ? { 'X-CSRF-Token': csrf } : {})
          },
          body: JSON.stringify({ callId: state.callId, reason: 'parent_tab_closed' })
        }).catch(() => {});
      } catch (_e) {}
    }
  });

  global.ARVc = {
    startParentCall,
    endCurrentCall,
    handleIncomingSignal,
    preauthorizeMedia,
    isCallActive: () => Boolean(state.active)
  };
})(window);
