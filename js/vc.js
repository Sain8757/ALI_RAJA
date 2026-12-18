/* =========================================================
   ALI RAJA | vc.js
   Built-in In-App WebRTC Video Call (STUN + TURN + HTTPS Fallback):
   - Parent can initiate 1-tap Video Call to Ali's iPad
   - Student auto-answers automatically when app is open/visible
   - Strict Supervision Lock for Student: Camera & Mic CANNOT
     be muted or turned off during an active call
   - Smart Mobile 4G/5G Handling: Auto ICE-restart, clear TURN setup
     guidance, + instant HTTPS Live Photo Check-In if Carrier NAT
     blocks P2P before TURN is configured
   ========================================================= */

(function (global) {
  'use strict';

  const FALLBACK_ICE = [
    { urls: 'stun:stun.relay.metered.ca:80' },
    { urls: 'stun:stun.l.google.com:19302' },
    {
      urls: 'turn:global.relay.metered.ca:80',
      username: '945ca4f72811333028dabf56',
      credential: 'szH2M5yJUuRDjLf4'
    },
    {
      urls: 'turn:global.relay.metered.ca:80?transport=tcp',
      username: '945ca4f72811333028dabf56',
      credential: 'szH2M5yJUuRDjLf4'
    },
    {
      urls: 'turn:global.relay.metered.ca:443',
      username: '945ca4f72811333028dabf56',
      credential: 'szH2M5yJUuRDjLf4'
    },
    {
      urls: 'turns:global.relay.metered.ca:443?transport=tcp',
      username: '945ca4f72811333028dabf56',
      credential: 'szH2M5yJUuRDjLf4'
    }
  ];

  const state = {
    active: false,
    role: null,
    callId: null,
    status: 'idle', // idle | starting | ringing | connecting | active | nat_blocked | needs_tap | ending
    pc: null,
    localStream: null,
    remoteStream: null,
    iceServers: FALLBACK_ICE,
    turnConfigured: false,
    connectionModeLabel: '',
    localIceQueue: [],
    sentIceKeys: new Set(),
    addedRemoteIceKeys: new Set(),
    remoteDescSet: false,
    lastOfferSdp: '',
    lastAnswerSdp: '',
    facingMode: 'user',
    parentMicMuted: false,
    parentCamOff: false,
    audioAutoplayBlocked: false,
    minimized: false,
    pollTimerId: null,
    lockTimerId: null,
    durationTimerId: null,
    stallTimerId: null,
    autoSnapTimerId: null,
    autoSnapActive: false,
    iceRestartAttempted: false,
    answeredAtMs: null,
    handledCallIds: new Set(),
    hostEl: null,
    pendingOffer: null,
    iceFlushTimer: null,
    lastSnapshotSentAt: 0,
    latestFallbackSnapshot: null,
    latestFallbackSnapshotAt: 0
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
    if (remoteVid) {
      remoteVid.setAttribute('playsinline', '');
      remoteVid.setAttribute('webkit-playsinline', '');
      remoteVid.muted = Boolean(state.audioAutoplayBlocked);
      if (state.remoteStream && remoteVid.srcObject !== state.remoteStream) {
        remoteVid.srcObject = state.remoteStream;
      }
      if (state.remoteStream && state.remoteStream.getTracks().length > 0) {
        const playRes = remoteVid.play?.();
        if (playRes && typeof playRes.catch === 'function') {
          playRes.catch(() => {
            if (!state.audioAutoplayBlocked) {
              state.audioAutoplayBlocked = true;
              remoteVid.muted = true;
              remoteVid.play?.().catch(() => {});
              renderVcOverlay();
            }
          });
        }
      }
    }
    if (localVid) {
      localVid.setAttribute('playsinline', '');
      localVid.setAttribute('webkit-playsinline', '');
      localVid.muted = true;
      if (state.localStream && localVid.srcObject !== state.localStream) {
        localVid.srcObject = state.localStream;
      }
      localVid.play?.().catch(() => {});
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
      active: state.connectionModeLabel ? `● Live (${state.connectionModeLabel})` : '● Live Connected',
      nat_blocked: isParent ? '4G/5G NAT Blocked Direct Video' : 'Waiting for Network Relay...',
      needs_tap: 'Tap to Allow Camera & Join',
      ending: 'Ending call...'
    };
    const statusText = statusMap[state.status] || 'Video Call';
    const durText = state.answeredAtMs ? fmtDur(Date.now() - state.answeredAtMs) : '00:00';
    const hasRemoteVideo = Boolean(
      state.remoteStream &&
      state.remoteStream.getVideoTracks().some((t) => t.readyState === 'live') &&
      state.status === 'active'
    );
    const hasSnapshotFallback = isParent && Boolean(state.latestFallbackSnapshot) && state.status !== 'active';

    host.innerHTML = `
      <div class="vc-card ${state.minimized ? 'is-mini' : ''}">
        <div class="vc-topbar">
          <div class="vc-topbar-left">
            <span class="vc-live-badge ${state.status === 'active' ? 'is-on' : ''}">${esc(statusText)}</span>
            <span class="vc-timer" id="vc-dur-timer">${esc(durText)}</span>
          </div>
          <div class="vc-topbar-right">
            ${state.audioAutoplayBlocked ? '<button type="button" class="btn btn-warning btn-sm" id="vc-unmute-remote">&#128266; Tap for Audio</button>' : ''}
            ${isStudent ? '<span class="vc-lock-chip" title="Camera & Mic stay active during Parent supervision">&#128274; Cam &amp; Mic ON</span>' : ''}
            <button type="button" class="btn btn-subtle btn-sm vc-mini-toggle" id="vc-toggle-mini" title="${state.minimized ? 'Expand' : 'Minimize to Corner'}">
              ${state.minimized ? '&#9974; Full' : '&#8722; Mini'}
            </button>
          </div>
        </div>

        <div class="vc-stage">
          <video id="vc-remote-video" class="vc-remote-video ${hasSnapshotFallback ? 'hidden' : ''}" autoplay playsinline webkit-playsinline></video>
          ${hasSnapshotFallback ? `
            <img id="vc-fallback-photo" src="${esc(state.latestFallbackSnapshot)}" alt="Ali Live Camera Check-In" class="vc-remote-video" style="object-fit:contain;background:#090f1d;">
            <div style="position:absolute;left:10px;top:10px;background:rgba(15,23,42,0.82);padding:4px 9px;border-radius:999px;font-size:0.7rem;font-weight:700;border:1px solid rgba(56,189,248,0.4);">
              &#128248; Live Photo (${state.latestFallbackSnapshotAt ? new Date(state.latestFallbackSnapshotAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : ''})
            </div>
          ` : ''}
          <div class="vc-remote-placeholder ${(hasRemoteVideo || hasSnapshotFallback) ? 'hidden' : ''}" id="vc-remote-wait">
            <div class="vc-pulse-avatar">${isParent ? 'AR' : 'PA'}</div>
            <strong>${isParent ? 'Ali Raja (iPad)' : 'Parent Supervision Call'}</strong>
            <span class="small-note" style="color:rgba(224,242,254,0.9);max-width:340px;">
              ${state.status === 'nat_blocked' && isParent
                ? (!state.turnConfigured
                    ? 'Aapke Mobile Network (4G/5G) par direct P2P blocked hai. Free TURN Relay add karein ya neeche "Live Photo Check" use karein!'
                    : 'Configured TURN Relay se connect nahi ho paaya — TURN credentials check karein ya Live Photo Check use karein.')
                : esc(statusText)}
            </span>
            ${state.status === 'nat_blocked' && isParent ? `
              <div class="row-wrap" style="justify-content:center;gap:8px;margin-top:8px;">
                <button type="button" class="btn btn-sky btn-sm" id="vc-snap-once-btn">&#128248; Snap Live Photo</button>
                <button type="button" class="btn ${state.autoSnapActive ? 'btn-success' : 'btn-secondary'} btn-sm" id="vc-snap-auto-btn">
                  ${state.autoSnapActive ? '● Auto Check ON (3s)' : '&#128225; Auto Check (3s)'}
                </button>
                <button type="button" class="btn btn-warning btn-sm" id="vc-open-turn-setup">&#9881; Setup Free TURN</button>
              </div>
            ` : ''}
          </div>
          <video id="vc-local-video" class="vc-local-pip ${state.parentCamOff ? 'is-cam-off' : ''}" autoplay playsinline webkit-playsinline muted></video>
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
            <button type="button" class="btn btn-sky btn-sm" id="vc-snap-bar-btn" title="Take Live Photo Check from Ali's camera">&#128248; Photo</button>
            ${!state.turnConfigured ? `<button type="button" class="btn btn-warning btn-sm" id="vc-turn-bar-btn" title="Add Free TURN for Mobile Data">&#9881; Add TURN</button>` : ''}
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

    host.querySelector('#vc-unmute-remote')?.addEventListener('click', () => {
      state.audioAutoplayBlocked = false;
      const rv = host.querySelector('#vc-remote-video');
      if (rv) {
        rv.muted = false;
        rv.play?.().catch(() => {});
      }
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

    host.querySelector('#vc-snap-once-btn')?.addEventListener('click', requestStudentSnapshotOnce);
    host.querySelector('#vc-snap-bar-btn')?.addEventListener('click', requestStudentSnapshotOnce);
    host.querySelector('#vc-snap-auto-btn')?.addEventListener('click', () => {
      state.autoSnapActive = !state.autoSnapActive;
      if (state.autoSnapTimerId) {
        global.clearInterval(state.autoSnapTimerId);
        state.autoSnapTimerId = null;
      }
      if (state.autoSnapActive) {
        requestStudentSnapshotOnce();
        state.autoSnapTimerId = global.setInterval(() => {
          if (!state.active || !state.autoSnapActive) return;
          requestStudentSnapshotOnce();
        }, 3000);
      }
      renderVcOverlay();
    });

    const openTurnSetupHandler = () => {
      state.minimized = true;
      renderVcOverlay();
      if (typeof global.ARParent?.openVcTurnSetup === 'function') {
        global.ARParent.openVcTurnSetup();
      }
    };
    host.querySelector('#vc-open-turn-setup')?.addEventListener('click', openTurnSetupHandler);
    host.querySelector('#vc-turn-bar-btn')?.addEventListener('click', openTurnSetupHandler);

    host.querySelector('#vc-student-tap-join')?.addEventListener('click', async () => {
      if (!state.pendingOffer || !state.callId) return;
      await answerIncomingWithMedia(state.callId, state.pendingOffer);
    });
  }

  async function requestStudentSnapshotOnce() {
    if (!state.active || state.role !== 'parent' || !state.callId) return;
    try {
      await global.ARApi.signalVcCall({ callId: state.callId, requestSnapshot: true });
      global.ARApp?.showToast?.('Requesting live camera photo from Ali...', 'info');
    } catch (_err) {}
  }

  function captureStudentSnapshotDataUrl() {
    try {
      const vid = state.hostEl?.querySelector('#vc-local-video');
      if (!vid || !vid.videoWidth || !vid.videoHeight) return null;
      const maxW = 480;
      const scale = Math.min(1, maxW / vid.videoWidth);
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(160, Math.round(vid.videoWidth * scale));
      canvas.height = Math.max(120, Math.round(vid.videoHeight * scale));
      const ctx = canvas.getContext('2d');
      ctx.drawImage(vid, 0, 0, canvas.width, canvas.height);
      return canvas.toDataURL('image/jpeg', 0.58);
    } catch (_err) {
      return null;
    }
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
    if (state.iceFlushTimer || !state.callId || state.localIceQueue.length === 0) return;
    state.iceFlushTimer = global.setTimeout(async () => {
      state.iceFlushTimer = null;
      if (!state.active || !state.callId || state.localIceQueue.length === 0) return;
      const batch = state.localIceQueue.splice(0, 30);
      try {
        await global.ARApi.signalVcCall({ callId: state.callId, iceCandidates: batch });
      } catch (_err) {}
    }, 300);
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

  async function detectConnectionRouteLabel(pc) {
    try {
      if (!pc || typeof pc.getStats !== 'function') return '';
      const stats = await pc.getStats();
      let selectedPair = null;
      const localCands = new Map();
      stats.forEach((rep) => {
        if (rep.type === 'local-candidate') localCands.set(rep.id, rep);
        if (rep.type === 'candidate-pair' && (rep.selected || rep.nominated) && rep.state === 'succeeded') {
          selectedPair = rep;
        }
        if (rep.type === 'transport' && rep.selectedCandidatePairId) {
          const p = stats.get(rep.selectedCandidatePairId);
          if (p) selectedPair = p;
        }
      });
      if (!selectedPair) return '';
      const lc = localCands.get(selectedPair.localCandidateId);
      const t = lc?.candidateType;
      if (t === 'relay') return 'TURN Relay';
      if (t === 'srflx' || t === 'prflx') return 'Direct P2P';
      if (t === 'host') return 'Wi-Fi P2P';
    } catch (_e) {}
    return '';
  }

  async function handleIceFailureOrStall() {
    if (!state.active || state.status === 'active') return;
    if (state.role === 'parent' && !state.iceRestartAttempted && state.pc && state.callId) {
      state.iceRestartAttempted = true;
      try {
        const offer = await state.pc.createOffer({ iceRestart: true });
        await state.pc.setLocalDescription(offer);
        state.lastOfferSdp = offer.sdp;
        await global.ARApi.signalVcCall({
          callId: state.callId,
          offer: { type: offer.type, sdp: offer.sdp },
          iceCandidates: state.localIceQueue.splice(0, 30)
        });
        return;
      } catch (_err) {}
    }
    state.status = 'nat_blocked';
    if (state.role === 'parent' && !state.latestFallbackSnapshot) {
      requestStudentSnapshotOnce();
    }
    renderVcOverlay();
  }

  function armConnectionStallWatchdog() {
    if (state.stallTimerId) global.clearTimeout(state.stallTimerId);
    state.stallTimerId = global.setTimeout(() => {
      if (!state.active) return;
      if (state.status === 'connecting' || (state.role === 'parent' && state.remoteDescSet && state.status !== 'active')) {
        handleIceFailureOrStall();
      }
    }, 18000);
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
        if (!state.remoteStream.getTracks().some((x) => x.id === event.track.id)) {
          state.remoteStream.addTrack(event.track);
        }
      }
      bindMediaStreamsToDom();
      if (state.status === 'active') renderVcOverlay();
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

    const onStateChange = async () => {
      const cs = pc.connectionState;
      const ics = pc.iceConnectionState;
      if (cs === 'connected' || ics === 'connected' || ics === 'completed') {
        if (state.stallTimerId) { global.clearTimeout(state.stallTimerId); state.stallTimerId = null; }
        state.status = 'active';
        if (!state.answeredAtMs) state.answeredAtMs = Date.now();
        state.connectionModeLabel = await detectConnectionRouteLabel(pc);
        renderVcOverlay();
      } else if (cs === 'failed' || ics === 'failed') {
        handleIceFailureOrStall();
      }
    };
    pc.onconnectionstatechange = onStateChange;
    pc.oniceconnectionstatechange = onStateChange;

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
        if (state.localIceQueue.length > 0 || ticks % 4 === 0) {
          if (state.status !== 'needs_tap') {
            const batch = state.localIceQueue.splice(0, 30);
            await global.ARApi.signalVcCall({
              callId: state.callId,
              ...(batch.length > 0 ? { iceCandidates: batch } : {})
            });
          }
        }
        const res = await global.ARApi.getVcState();
        const call = res?.call;
        if (!call || call.callId !== state.callId || call.status === 'ended') {
          cleanupLocalVc({ toastMsg: state.role === 'student' ? 'Parent ended the video call.' : 'Video call ended.' });
          return;
        }
        if (typeof res.turnConfigured === 'boolean') state.turnConfigured = res.turnConfigured;

        if (state.role === 'parent') {
          if (call.answer?.sdp && call.answer.sdp !== state.lastAnswerSdp && state.pc) {
            state.lastAnswerSdp = call.answer.sdp;
            state.remoteDescSet = true;
            await state.pc.setRemoteDescription(new RTCSessionDescription(call.answer));
            if (state.status !== 'active') {
              state.status = 'connecting';
              state.answeredAtMs = call.answeredAt || Date.now();
              armConnectionStallWatchdog();
              playChime('join');
              renderVcOverlay();
            }
          }
          if (call.latestSnapshot && call.latestSnapshotAt > state.latestFallbackSnapshotAt) {
            state.latestFallbackSnapshot = call.latestSnapshot;
            state.latestFallbackSnapshotAt = call.latestSnapshotAt;
            if (state.status !== 'active') renderVcOverlay();
          }
          await applyRemoteIceList(call.calleeIce);
        } else {
          // Student handles ICE-restart offer updates automatically
          if (call.offer?.sdp && call.offer.sdp !== state.lastOfferSdp && state.pc) {
            state.lastOfferSdp = call.offer.sdp;
            await state.pc.setRemoteDescription(new RTCSessionDescription(call.offer));
            state.remoteDescSet = true;
            const newAns = await state.pc.createAnswer();
            await state.pc.setLocalDescription(newAns);
            await global.ARApi.signalVcCall({
              callId: state.callId,
              answer: { type: newAns.type, sdp: newAns.sdp },
              iceCandidates: state.localIceQueue.splice(0, 30)
            });
          }
          if (call.snapshotRequestedAt && call.snapshotRequestedAt > state.lastSnapshotSentAt) {
            state.lastSnapshotSentAt = call.snapshotRequestedAt;
            const snap = captureStudentSnapshotDataUrl();
            if (snap) {
              global.ARApi.signalVcCall({ callId: state.callId, snapshotDataUrl: snap }).catch(() => {});
            }
          }
          await applyRemoteIceList(call.callerIce);
        }
      } catch (_err) {}
    }, 1400);
  }

  function cleanupLocalVc({ toastMsg = '' } = {}) {
    if (state.pollTimerId) { global.clearInterval(state.pollTimerId); state.pollTimerId = null; }
    if (state.lockTimerId) { global.clearInterval(state.lockTimerId); state.lockTimerId = null; }
    if (state.durationTimerId) { global.clearInterval(state.durationTimerId); state.durationTimerId = null; }
    if (state.iceFlushTimer) { global.clearTimeout(state.iceFlushTimer); state.iceFlushTimer = null; }
    if (state.stallTimerId) { global.clearTimeout(state.stallTimerId); state.stallTimerId = null; }
    if (state.autoSnapTimerId) { global.clearInterval(state.autoSnapTimerId); state.autoSnapTimerId = null; }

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
    state.lastOfferSdp = '';
    state.lastAnswerSdp = '';
    state.connectionModeLabel = '';
    state.localIceQueue = [];
    state.sentIceKeys.clear();
    state.addedRemoteIceKeys.clear();
    state.answeredAtMs = null;
    state.pendingOffer = null;
    state.parentMicMuted = false;
    state.parentCamOff = false;
    state.audioAutoplayBlocked = false;
    state.minimized = false;
    state.autoSnapActive = false;
    state.iceRestartAttempted = false;
    state.latestFallbackSnapshot = null;
    state.latestFallbackSnapshotAt = 0;
    state.lastSnapshotSentAt = 0;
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
    state.iceRestartAttempted = false;
    state.connectionModeLabel = '';
    renderVcOverlay();

    try {
      const [vcState, stream] = await Promise.all([
        global.ARApi.getVcState(),
        acquireMediaStream(true)
      ]);
      state.iceServers = Array.isArray(vcState?.iceServers) ? vcState.iceServers : FALLBACK_ICE;
      state.turnConfigured = Boolean(vcState?.turnConfigured);
      state.localStream = stream;
      state.parentCamOff = stream.getVideoTracks().length === 0;
      state.pc = createPeerConnection(state.iceServers);

      const offer = await state.pc.createOffer({ offerToReceiveAudio: true, offerToReceiveVideo: true });
      await state.pc.setLocalDescription(offer);
      state.lastOfferSdp = offer.sdp;

      state.status = 'ringing';
      const startRes = await global.ARApi.startVcCall({
        offer: { type: offer.type, sdp: offer.sdp },
        iceCandidates: state.localIceQueue.splice(0, 30)
      });
      state.callId = startRes.call.callId;
      state.handledCallIds.add(state.callId);
      if (Array.isArray(startRes.iceServers)) state.iceServers = startRes.iceServers;
      if (typeof startRes.turnConfigured === 'boolean') state.turnConfigured = startRes.turnConfigured;

      // Flush any ICE candidates generated while startVcCall was in flight
      flushLocalIceSoon();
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
      stream.getTracks().forEach((t) => { t.enabled = true; });
      state.localStream = stream;
      state.pc = createPeerConnection(state.iceServers);

      state.lastOfferSdp = callData.offer?.sdp || '';
      await state.pc.setRemoteDescription(new RTCSessionDescription(callData.offer));
      state.remoteDescSet = true;
      await applyRemoteIceList(callData.callerIce);

      const answer = await state.pc.createAnswer();
      await state.pc.setLocalDescription(answer);
      state.lastAnswerSdp = answer.sdp;

      await global.ARApi.signalVcCall({
        callId,
        answer: { type: answer.type, sdp: answer.sdp },
        iceCandidates: state.localIceQueue.splice(0, 30)
      });
      flushLocalIceSoon();

      state.status = 'connecting';
      state.answeredAtMs = Date.now();
      armConnectionStallWatchdog();
      playChime('join');
      const curRoute = global.ARApp?.getCurrentRouteState?.()?.route;
      if (curRoute === 'exam') state.minimized = true;
      renderVcOverlay();
      startStudentMediaEnforcement();
      startActiveCallPoller();
      startDurationTimer();
      global.ARApp?.showToast?.('Parent Video Call auto-answered (Cam & Mic ON) ✓', 'success');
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
      state.turnConfigured = Boolean(res.turnConfigured);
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
