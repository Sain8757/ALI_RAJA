'use strict';

const { withAuth, sendJson, sendError, readJsonBody } = require('../lib/http');
const { touchSyncPulse } = require('../lib/db');
const { getOrCreateVapidKeys, sendWebPushNotification } = require('../lib/webPush');

const DEFAULT_STUN_SERVERS = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun2.l.google.com:19302' },
  { urls: 'stun:stun3.l.google.com:19302' }
];

const RING_TIMEOUT_MS = 75 * 1000;
const HEARTBEAT_TIMEOUT_MS = 50 * 1000;

async function resolveStudent(db) {
  return db.collection('users').findOne(
    { username: 'ali.raja', role: 'student' },
    { projection: { passwordHash: 0 } }
  );
}

function buildIceServers(turnCfg) {
  const servers = [...DEFAULT_STUN_SERVERS];
  if (turnCfg && Array.isArray(turnCfg.urls) && turnCfg.urls.length > 0) {
    servers.push({
      urls: turnCfg.urls,
      ...(turnCfg.username ? { username: turnCfg.username } : {}),
      ...(turnCfg.credential ? { credential: turnCfg.credential } : {})
    });
  }
  return servers;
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
    return sendJson(res, 200, {
      ok: true,
      serverTime: nowMs,
      call: call && call.status !== 'ended' ? call : (call || null),
      iceServers: buildIceServers(turnCfg),
      turnConfigured: Boolean(turnCfg && Array.isArray(turnCfg.urls) && turnCfg.urls.length > 0),
      turnSummary: turnCfg ? {
        urls: Array.isArray(turnCfg.urls) ? turnCfg.urls.join(', ') : '',
        username: turnCfg.username || '',
        hasCredential: Boolean(turnCfg.credential),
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
      return sendJson(res, 200, { ok: true, turnConfigured: false, iceServers: buildIceServers(null) });
    }
    const rawUrls = String(body.urls || '').trim();
    const urls = rawUrls
      .split(/[\n,]+/)
      .map((s) => s.trim())
      .filter((s) => /^(stun|turn|turns):/i.test(s))
      .slice(0, 6);
    if (urls.length === 0) {
      return sendError(res, 400, 'Enter a valid TURN/STUN URL (e.g. turn:global.relay.metered.ca:80).', 'BAD_REQUEST');
    }
    const existingTurn = await db.collection('studentProgress').findOne({ userId: student.userId, recordKey: 'vc:turnConfig' });
    const username = String(body.username || '').trim().slice(0, 160);
    const newCred = String(body.credential || '').trim().slice(0, 200);
    const credential = newCred || existingTurn?.value?.credential || '';
    const turnCfg = { urls, username, credential, updatedAt: nowMs };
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
    return sendJson(res, 200, {
      ok: true,
      turnConfigured: true,
      iceServers: buildIceServers(turnCfg),
      turnSummary: {
        urls: urls.join(', '),
        username,
        hasCredential: Boolean(credential),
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
      iceServers: buildIceServers(turnDoc?.value || null),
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
