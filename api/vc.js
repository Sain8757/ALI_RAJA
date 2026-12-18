'use strict';

const { withAuth, sendJson, sendError, readJsonBody } = require('../lib/http');
const { touchSyncPulse } = require('../lib/db');
const { getOptionalEnv } = require('../lib/env');
const { getOrCreateVapidKeys, sendWebPushNotification } = require('../lib/webPush');

const DEFAULT_STUN_SERVERS = [
  { urls: 'stun:stun.relay.metered.ca:80' },
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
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

const RING_TIMEOUT_MS = 75 * 1000;
const HEARTBEAT_TIMEOUT_MS = 50 * 1000;
const cachedMeteredIce = new Map();

async function resolveStudent(db) {
  return db.collection('users').findOne(
    { username: 'ali.raja', role: 'student' },
    { projection: { passwordHash: 0 } }
  );
}

function sanitizeIceEntry(item) {
  if (!item || typeof item !== 'object' || !item.urls) return null;
  const rawList = Array.isArray(item.urls) ? item.urls : String(item.urls).split(/[\n,]+/);
  const urls = rawList.map((u) => String(u || '').trim()).filter((u) => /^(stun|turn|turns):/i.test(u)).slice(0, 8);
  if (urls.length === 0) return null;
  return {
    urls: urls.length === 1 ? urls[0] : urls,
    ...(item.username ? { username: String(item.username).trim().slice(0, 180) } : {}),
    ...(item.credential ? { credential: String(item.credential).trim().slice(0, 240) } : {})
  };
}

async function fetchDynamicTurnIceServers(apiUrl) {
  const cleanUrl = String(apiUrl || '').trim();
  if (!/^https:\/\//i.test(cleanUrl)) return [];
  const cached = cachedMeteredIce.get(cleanUrl);
  if (cached && (Date.now() - cached.fetchedAt) < 10 * 60 * 1000) {
    return cached.servers;
  }
  const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const t = ctrl ? setTimeout(() => ctrl.abort(), 5000) : null;
  try {
    const resp = await fetch(cleanUrl, { signal: ctrl ? ctrl.signal : undefined });
    if (!resp.ok) throw new Error(`TURN API returned HTTP ${resp.status}`);
    const data = await resp.json();
    const arr = Array.isArray(data) ? data : (Array.isArray(data?.iceServers) ? data.iceServers : []);
    const clean = arr.map(sanitizeIceEntry).filter(Boolean);
    if (clean.length > 0) {
      cachedMeteredIce.set(cleanUrl, { fetchedAt: Date.now(), servers: clean });
    }
    return clean;
  } finally {
    if (t) clearTimeout(t);
  }
}

async function resolveConfiguredIceServers(turnCfg) {
  const servers = [...DEFAULT_STUN_SERVERS];
  let turnConfigured = servers.some((s) => String(s.urls || '').toLowerCase().includes('turn:'));
  let turnError = null;

  // 1. Saved Parent TURN config (Metered API URL, pasted ICE JSON array, or static TURN URL)
  if (turnCfg) {
    if (turnCfg.mode === 'metered_url' && turnCfg.apiUrl) {
      try {
        const dyn = await fetchDynamicTurnIceServers(turnCfg.apiUrl);
        if (dyn.length > 0) {
          servers.push(...dyn);
          turnConfigured = dyn.some((s) => JSON.stringify(s.urls).toLowerCase().includes('turn'));
        }
      } catch (err) {
        turnError = err.message || 'Metered TURN URL fetch failed';
      }
    } else if (turnCfg.mode === 'ice_json' && Array.isArray(turnCfg.iceServers)) {
      const valid = turnCfg.iceServers.map(sanitizeIceEntry).filter(Boolean);
      if (valid.length > 0) {
        servers.push(...valid);
        turnConfigured = true;
      }
    } else if (Array.isArray(turnCfg.urls) && turnCfg.urls.length > 0) {
      servers.push({
        urls: turnCfg.urls,
        ...(turnCfg.username ? { username: turnCfg.username } : {}),
        ...(turnCfg.credential ? { credential: turnCfg.credential } : {})
      });
      turnConfigured = true;
    }
  }

  // 2. Fallback to Vercel environment TURN variables if configured by owner
  if (!turnConfigured) {
    const envApiUrl = getOptionalEnv('METERED_TURN_CREDENTIALS_URL');
    const envTurnUrls = getOptionalEnv('TURN_URLS');
    if (envApiUrl) {
      try {
        const dyn = await fetchDynamicTurnIceServers(envApiUrl);
        if (dyn.length > 0) {
          servers.push(...dyn);
          turnConfigured = true;
        }
      } catch (_e) {}
    } else if (envTurnUrls) {
      const parsed = sanitizeIceEntry({
        urls: envTurnUrls,
        username: getOptionalEnv('TURN_USERNAME', ''),
        credential: getOptionalEnv('TURN_CREDENTIAL', '')
      });
      if (parsed) {
        servers.push(parsed);
        turnConfigured = true;
      }
    }
  }

  return { iceServers: servers, turnConfigured, turnError };
}

function isCallStale(call, nowMs = Date.now()) {
  if (!call || call.status === 'ended') return true;
  if (call.status === 'ringing' && (nowMs - Number(call.createdAt || 0)) > RING_TIMEOUT_MS) return true;
  if (call.status === 'active') {
    const callerSeen = Number(call.callerHeartbeatAt || call.createdAt || 0);
    if ((nowMs - callerSeen) > HEARTBEAT_TIMEOUT_MS) return true;
  }
  return false;
}

function sanitizeIceList(arr, existing = []) {
  const prev = Array.isArray(existing) ? existing : [];
  const next = [...prev];
  const seen = new Set(prev.map((c) => JSON.stringify(c)));
  for (const cand of (Array.isArray(arr) ? arr : [])) {
    if (!cand || typeof cand !== 'object' || typeof cand.candidate !== 'string') continue;
    const clean = {
      candidate: cand.candidate.slice(0, 600),
      sdpMid: typeof cand.sdpMid === 'string' ? cand.sdpMid.slice(0, 40) : null,
      sdpMLineIndex: Number.isInteger(cand.sdpMLineIndex) ? cand.sdpMLineIndex : 0
    };
    const key = JSON.stringify(clean);
    if (!seen.has(key)) {
      seen.add(key);
      next.push(clean);
    }
  }
  return next.slice(-50);
}

async function appendCallHistory(db, studentUserId, call, endedBy = 'parent') {
  const nowMs = Date.now();
  const doc = await db.collection('studentProgress').findOne({ userId: studentUserId, recordKey: 'vc:history' });
  const prev = Array.isArray(doc?.value?.items) ? doc.value.items : [];
  if (prev.some((x) => x.callId === call.callId)) return;
  const durationSec = call.answeredAt ? Math.max(1, Math.round((nowMs - Number(call.answeredAt)) / 1000)) : 0;
  const entry = {
    callId: call.callId,
    status: call.answeredAt ? 'answered' : 'missed',
    startedAt: Number(call.createdAt || nowMs),
    answeredAt: call.answeredAt || null,
    endedAt: nowMs,
    durationSec,
    endedBy
  };
  const next = [entry, ...prev].slice(0, 25);
  await db.collection('studentProgress').updateOne(
    { userId: studentUserId, recordKey: 'vc:history' },
    {
      $set: {
        userId: studentUserId,
        recordKey: 'vc:history',
        recordType: 'vc_history',
        value: { items: next, updatedAt: nowMs },
        updatedAt: new Date(nowMs)
      }
    },
    { upsert: true }
  );
}

async function sendVcPushToStudent(db, student, callId) {
  const subs = Array.isArray(student?.pushSubscriptions) ? student.pushSubscriptions : [];
  if (subs.length === 0) return 0;
  const vapidKeys = await getOrCreateVapidKeys(db);
  const payload = {
    alertId: `vc_${callId}`,
    title: '📞 Parent Video Call — ALI RAJA',
    body: 'Parent tumhe Video Call kar rahe hain! Tap karo aur turant join karo.',
    url: `./?joinVc=1&callId=${encodeURIComponent(callId)}`,
    tag: 'aliraja-vc-call',
    renotify: true,
    isVcCall: true,
    isParentAlert: true,
    callId,
    createdAt: Date.now()
  };
  let sent = 0;
  const deadEndpoints = [];
  for (const sub of subs) {
    try {
      const res = await sendWebPushNotification(sub, payload, vapidKeys);
      if (res.ok) sent++;
      else if (res.gone || res.statusCode === 404 || res.statusCode === 410) deadEndpoints.push(sub.endpoint);
    } catch (_err) {}
  }
  if (deadEndpoints.length > 0) {
    await db.collection('users').updateOne(
      { userId: student.userId },
      { $pull: { pushSubscriptions: { endpoint: { $in: deadEndpoints } } } }
    ).catch(() => {});
  }
  return sent;
}

module.exports = withAuth(async function handler(req, res) {
  const { db, user } = req.auth;
  const student = await resolveStudent(db);
  if (!student) {
    return sendError(res, 404, 'Student account not found.', 'NOT_FOUND');
  }
  const action = String((req.query && req.query.action) || 'state').trim();
  const nowMs = Date.now();
  const now = new Date(nowMs);

  if (req.method === 'GET') {
    const [callDoc, turnDoc, histDoc] = await Promise.all([
      db.collection('studentProgress').findOne({ userId: student.userId, recordKey: 'vc:activeCall' }),
      db.collection('studentProgress').findOne({ userId: student.userId, recordKey: 'vc:turnConfig' }),
      db.collection('studentProgress').findOne({ userId: student.userId, recordKey: 'vc:history' })
    ]);
    let call = callDoc?.value || null;
    if (call && call.status !== 'ended' && isCallStale(call, nowMs)) {
      call = { ...call, status: 'ended', endedAt: nowMs, endedBy: 'timeout' };
      await db.collection('studentProgress').updateOne(
        { userId: student.userId, recordKey: 'vc:activeCall' },
        { $set: { value: call, updatedAt: now } }
      );
      await appendCallHistory(db, student.userId, call, 'timeout');
    }
    const turnCfg = turnDoc?.value || null;
    const iceInfo = await resolveConfiguredIceServers(turnCfg);
    return sendJson(res, 200, {
      ok: true,
      serverTime: nowMs,
      call: call && call.status !== 'ended' ? call : (call || null),
      iceServers: iceInfo.iceServers,
      turnConfigured: iceInfo.turnConfigured,
      turnError: iceInfo.turnError || null,
      turnSummary: turnCfg ? {
        mode: turnCfg.mode || 'manual',
        urls: turnCfg.mode === 'metered_url'
          ? turnCfg.apiUrl
          : (turnCfg.mode === 'ice_json' ? `${(turnCfg.iceServers || []).length} ICE server(s)` : (Array.isArray(turnCfg.urls) ? turnCfg.urls.join(', ') : '')),
        username: turnCfg.username || '',
        hasCredential: Boolean(turnCfg.credential || turnCfg.mode === 'metered_url' || turnCfg.mode === 'ice_json'),
        updatedAt: turnCfg.updatedAt || null
      } : null,
      history: Array.isArray(histDoc?.value?.items) ? histDoc.value.items : []
    });
  }

  if (req.method !== 'POST') {
    return sendError(res, 405, 'Method not allowed', 'METHOD_NOT_ALLOWED');
  }

  const body = await readJsonBody(req, 512 * 1024);

  if (action === 'save_turn') {
    if (user.role !== 'parent') {
      return sendError(res, 403, 'Only Parent can configure TURN server settings.', 'FORBIDDEN');
    }
    if (body.clear) {
      await db.collection('studentProgress').deleteOne({ userId: student.userId, recordKey: 'vc:turnConfig' });
      const freshIce = await resolveConfiguredIceServers(null);
      return sendJson(res, 200, { ok: true, ...freshIce });
    }
    const rawInput = String(body.urls || '').trim();
    const existingTurn = await db.collection('studentProgress').findOne({ userId: student.userId, recordKey: 'vc:turnConfig' });
    let turnCfg = null;

    if (/^https:\/\//i.test(rawInput)) {
      const testDyn = await fetchDynamicTurnIceServers(rawInput);
      if (testDyn.length === 0) {
        return sendError(res, 400, 'Could not load valid TURN servers from that HTTPS URL. Check your Metered API Key URL.', 'BAD_REQUEST');
      }
      turnCfg = { mode: 'metered_url', apiUrl: rawInput.slice(0, 400), updatedAt: nowMs };
    } else if (rawInput.startsWith('[') || rawInput.startsWith('{')) {
      let parsedJson;
      try {
        parsedJson = JSON.parse(rawInput);
      } catch (_e) {
        return sendError(res, 400, 'Invalid ICE Servers JSON format.', 'BAD_REQUEST');
      }
      const list = Array.isArray(parsedJson) ? parsedJson : (Array.isArray(parsedJson?.iceServers) ? parsedJson.iceServers : [parsedJson]);
      const valid = list.map(sanitizeIceEntry).filter(Boolean);
      if (valid.length === 0) {
        return sendError(res, 400, 'No valid turn:/turns:/stun: entries found in JSON.', 'BAD_REQUEST');
      }
      turnCfg = { mode: 'ice_json', iceServers: valid, updatedAt: nowMs };
    } else {
      const urls = rawInput
        .split(/[\n,]+/)
        .map((s) => s.trim())
        .filter((s) => /^(stun|turn|turns):/i.test(s))
        .slice(0, 8);
      if (urls.length === 0) {
        return sendError(res, 400, 'Paste a Metered API URL (https://...), ICE JSON array, or turn: URL.', 'BAD_REQUEST');
      }
      const username = String(body.username || '').trim().slice(0, 160);
      const newCred = String(body.credential || '').trim().slice(0, 200);
      const credential = newCred || existingTurn?.value?.credential || '';
      turnCfg = { mode: 'manual', urls, username, credential, updatedAt: nowMs };
    }

    await db.collection('studentProgress').updateOne(
      { userId: student.userId, recordKey: 'vc:turnConfig' },
      {
        $set: {
          userId: student.userId,
          recordKey: 'vc:turnConfig',
          recordType: 'vc_turn',
          value: turnCfg,
          updatedAt: now
        }
      },
      { upsert: true }
    );
    const iceInfo = await resolveConfiguredIceServers(turnCfg);
    return sendJson(res, 200, {
      ok: true,
      turnConfigured: iceInfo.turnConfigured,
      iceServers: iceInfo.iceServers,
      turnSummary: {
        mode: turnCfg.mode,
        urls: turnCfg.mode === 'metered_url' ? turnCfg.apiUrl : (turnCfg.mode === 'ice_json' ? `${turnCfg.iceServers.length} ICE server(s)` : turnCfg.urls.join(', ')),
        username: turnCfg.username || '',
        hasCredential: Boolean(turnCfg.credential || turnCfg.mode !== 'manual'),
        updatedAt: nowMs
      }
    });
  }

  if (action === 'start') {
    if (user.role !== 'parent') {
      return sendError(res, 403, 'Only Parent can initiate a supervised video call.', 'FORBIDDEN');
    }
    const offer = body.offer && typeof body.offer === 'object' && typeof body.offer.sdp === 'string'
      ? { type: 'offer', sdp: body.offer.sdp }
      : null;
    if (!offer) {
      return sendError(res, 400, 'WebRTC SDP offer is required.', 'BAD_REQUEST');
    }
    const turnDoc = await db.collection('studentProgress').findOne({ userId: student.userId, recordKey: 'vc:turnConfig' });
    const iceInfo = await resolveConfiguredIceServers(turnDoc?.value || null);
    const callId = `vc_${nowMs.toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    const callVal = {
      callId,
      status: 'ringing',
      callerRole: 'parent',
      callerName: user.displayName || 'Parent',
      audioOnly: Boolean(body.audioOnly),
      offer,
      answer: null,
      callerIce: sanitizeIceList(body.iceCandidates, []),
      calleeIce: [],
      snapshotRequestedAt: 0,
      latestSnapshot: null,
      latestSnapshotAt: 0,
      createdAt: nowMs,
      answeredAt: null,
      endedAt: null,
      endedBy: null,
      callerHeartbeatAt: nowMs,
      calleeHeartbeatAt: null,
      updatedAt: nowMs
    };
    await db.collection('studentProgress').updateOne(
      { userId: student.userId, recordKey: 'vc:activeCall' },
      {
        $set: {
          userId: student.userId,
          recordKey: 'vc:activeCall',
          recordType: 'vc_call',
          value: callVal,
          updatedAt: now
        }
      },
      { upsert: true }
    );
    await touchSyncPulse(db, student.userId, 'parent', 'vc_start');
    const pushSent = await sendVcPushToStudent(db, student, callId);
    return sendJson(res, 200, {
      ok: true,
      call: callVal,
      iceServers: iceInfo.iceServers,
      turnConfigured: iceInfo.turnConfigured,
      pushSent
    });
  }

  if (action === 'signal') {
    const callId = String(body.callId || '').trim();
    if (!callId) return sendError(res, 400, 'callId is required.', 'BAD_REQUEST');
    const callDoc = await db.collection('studentProgress').findOne({ userId: student.userId, recordKey: 'vc:activeCall' });
    const call = callDoc?.value;
    if (!call || call.callId !== callId) {
      return sendError(res, 404, 'Call session not found or already closed.', 'NOT_FOUND');
    }
    if (call.status === 'ended') {
      return sendJson(res, 200, { ok: true, call });
    }

    const next = { ...call, updatedAt: nowMs };
    if (user.role === 'parent') {
      next.callerHeartbeatAt = nowMs;
      if (body.offer && typeof body.offer.sdp === 'string') {
        next.offer = { type: 'offer', sdp: body.offer.sdp };
      }
      if (Array.isArray(body.iceCandidates)) {
        next.callerIce = sanitizeIceList(body.iceCandidates, call.callerIce);
      }
      if (body.requestSnapshot) {
        next.snapshotRequestedAt = nowMs;
      }
    } else {
      next.calleeHeartbeatAt = nowMs;
      if (body.answer && typeof body.answer.sdp === 'string') {
        next.answer = { type: 'answer', sdp: body.answer.sdp };
        if (next.status === 'ringing') {
          next.status = 'active';
          next.answeredAt = next.answeredAt || nowMs;
        }
      }
      if (Array.isArray(body.iceCandidates)) {
        next.calleeIce = sanitizeIceList(body.iceCandidates, call.calleeIce);
      }
      if (typeof body.snapshotDataUrl === 'string' && /^data:image\/jpeg;base64,/i.test(body.snapshotDataUrl) && body.snapshotDataUrl.length < 180000) {
        next.latestSnapshot = body.snapshotDataUrl;
        next.latestSnapshotAt = nowMs;
      }
    }

    await db.collection('studentProgress').updateOne(
      { userId: student.userId, recordKey: 'vc:activeCall' },
      { $set: { value: next, updatedAt: now } }
    );
    if (user.role === 'student' && body.answer) {
      await touchSyncPulse(db, student.userId, 'student', 'vc_answer');
    }
    return sendJson(res, 200, { ok: true, call: next });
  }

  if (action === 'end') {
    const callId = String(body.callId || '').trim();
    const callDoc = await db.collection('studentProgress').findOne({ userId: student.userId, recordKey: 'vc:activeCall' });
    const call = callDoc?.value;
    if (!call || (callId && call.callId !== callId)) {
      return sendJson(res, 200, { ok: true, alreadyEnded: true });
    }
    if (user.role === 'student') {
      const callerStale = (nowMs - Number(call.callerHeartbeatAt || call.createdAt || 0)) > 35000;
      if (!callerStale && body.reason !== 'media_error') {
        return sendError(res, 403, 'Parent supervises ending an active call.', 'FORBIDDEN');
      }
    }
    const ended = {
      ...call,
      status: 'ended',
      endedAt: nowMs,
      endedBy: user.role === 'parent' ? 'parent' : (body.reason || 'student_timeout'),
      updatedAt: nowMs
    };
    await db.collection('studentProgress').updateOne(
      { userId: student.userId, recordKey: 'vc:activeCall' },
      { $set: { value: ended, updatedAt: now } }
    );
    await appendCallHistory(db, student.userId, ended, ended.endedBy);
    await touchSyncPulse(db, student.userId, user.role, 'vc_end');
    return sendJson(res, 200, { ok: true, call: ended });
  }

  return sendError(res, 400, 'Unknown VC action.', 'BAD_ACTION');
});
