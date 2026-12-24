'use strict';

const { extractYouTubeVideoId, extractYouTubePlaylistId } = require('./validation');

function parseCompactViews(rawText) {
  const str = String(rawText || '').replace(/,/g, '').trim();
  const match = str.match(/([\d.]+)\s*([KMB]|Cr|Lakh|Lac)?/i);
  if (!match) return 0;
  const num = parseFloat(match[1]);
  if (!Number.isFinite(num)) return 0;
  const suffix = (match[2] || '').toUpperCase();
  if (suffix === 'K') return Math.round(num * 1000);
  if (suffix === 'M') return Math.round(num * 1000000);
  if (suffix === 'B') return Math.round(num * 1000000000);
  if (suffix === 'CR') return Math.round(num * 10000000);
  if (suffix === 'LAKH' || suffix === 'LAC') return Math.round(num * 100000);
  return Math.round(num);
}

function parseDurationSeconds(rawText) {
  const clean = String(rawText || '').trim();
  if (!clean || /live|shorts/i.test(clean)) return 0;
  const parts = clean.split(':').map((p) => Number(p.trim()));
  if (parts.some((n) => !Number.isFinite(n) || n < 0)) return 0;
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  return 0;
}

function cleanChapterTitleForQuery(title) {
  return String(title || '')
    .replace(/^Chapter\s+\d+\s*:\s*/i, '')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function subjectHintForQuery(subjectName) {
  const s = String(subjectName || '').toLowerCase();
  if (s.includes('math')) return 'Maths';
  if (s.includes('science') && !s.includes('social')) return 'Science';
  if (s.includes('history')) return 'History';
  if (s.includes('geography')) return 'Geography';
  if (s.includes('civics')) return 'Civics';
  if (s.includes('english')) return 'English Grammar';
  if (s.includes('society')) return 'Social Science';
  return 'NCERT';
}

function scoreVideoCandidate(candidate, chapterTitle, subjectName) {
  const titleLower = String(candidate.title || '').toLowerCase();
  const channelLower = String(candidate.channel || '').toLowerCase();
  const combined = `${titleLower} ${channelLower}`;
  const cleanCh = cleanChapterTitleForQuery(chapterTitle).toLowerCase();
  const words = cleanCh.split(/\s+/).filter((w) => w.length >= 3);

  // Exclude shorts & micro-clips
  if (candidate.durationSec > 0 && candidate.durationSec < 180) return -1000;
  if (titleLower.includes('#shorts') || candidate.isShort) return -1000;

  let score = 0;

  // Chapter keyword relevance
  let matchedWords = 0;
  for (const w of words) {
    if (titleLower.includes(w)) matchedWords++;
  }
  score += words.length > 0 ? Math.round((matchedWords / words.length) * 40) : 10;

  // JMI & AMU entrance priority
  if (/\b(jmi|jamia|amu|aligarh)\b/i.test(combined)) score += 55;
  if (/9th entrance|class 9 entrance/i.test(combined)) score += 30;
  if (/class 8|8th/i.test(combined)) score += 20;
  if (/ncert/i.test(combined)) score += 12;

  // One Shot / complete chapter priority
  if (/one\s*shot|oneshot|full chapter|complete chapter|marathon|rapid revision/i.test(titleLower)) {
    score += 40;
  }

  // Reputed JMI / AMU / Class 8 channels
  if (/education adda|sky heights|amu.*jmi|jmi.*amu|pw foundation|physics wallah|magnet brains|dear sir|ranveer maths|learner bee|shobhit|padhle|vedantu|byju/i.test(combined)) {
    score += 32;
  }

  // Ideal 1-shot duration: 15 min to 4 hours
  if (candidate.durationSec >= 900 && candidate.durationSec <= 14400) {
    score += 24;
  } else if (candidate.durationSec >= 420) {
    score += 10;
  }

  // Popularity / View count boost
  if (candidate.views > 0) {
    score += Math.min(36, Math.round(Math.log10(candidate.views + 1) * 5.5));
  }

  // Penalize non-relevant higher-grade labels unless explicitly JMI/AMU 9th entrance
  if (/class 11|class 12|jee|neet|upsc/i.test(titleLower)) score -= 60;
  if (/class 10/i.test(titleLower) && !/\b(jmi|amu|9th)\b/i.test(titleLower)) score -= 35;

  // Penalize part-only/teaser clips slightly vs full one-shot
  if (/part[\s-]*[2-9]|lecture[\s-]*[3-9]/i.test(titleLower)) score -= 8;

  // Subject hint consistency
  const hint = subjectHintForQuery(subjectName).toLowerCase();
  if (hint && combined.includes(hint.split(' ')[0])) score += 8;

  return score;
}

function collectVideoRenderers(node, out = []) {
  if (!node || typeof node !== 'object') return out;
  if (Array.isArray(node)) {
    for (const item of node) collectVideoRenderers(item, out);
    return out;
  }
  if (node.videoRenderer && node.videoRenderer.videoId) {
    const vr = node.videoRenderer;
    const videoId = extractYouTubeVideoId(vr.videoId);
    if (videoId) {
      const title = (vr.title?.runs || []).map((r) => r.text).join('') || vr.title?.simpleText || '';
      const channel = (vr.ownerText?.runs || []).map((r) => r.text).join('')
        || (vr.longBylineText?.runs || []).map((r) => r.text).join('')
        || '';
      const viewsText = vr.viewCountText?.simpleText
        || (vr.viewCountText?.runs || []).map((r) => r.text).join('')
        || '';
      const durationText = vr.lengthText?.simpleText
        || (vr.lengthText?.runs || []).map((r) => r.text).join('')
        || '';
      out.push({
        videoId,
        title: title.trim(),
        channel: channel.trim(),
        viewsText: viewsText.trim(),
        views: parseCompactViews(viewsText),
        durationText: durationText.trim(),
        durationSec: parseDurationSeconds(durationText),
        url: `https://www.youtube.com/watch?v=${videoId}`
      });
    }
  }
  for (const val of Object.values(node)) {
    if (val && typeof val === 'object') collectVideoRenderers(val, out);
  }
  return out;
}

async function fetchViaInnerTube(query) {
  const res = await fetch('https://www.youtube.com/youtubei/v1/search?prettyPrint=false', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
      'Accept-Language': 'en-IN,en;q=0.9,hi;q=0.8'
    },
    body: JSON.stringify({
      context: {
        client: {
          clientName: 'WEB',
          clientVersion: '2.20240726.00.00',
          hl: 'en',
          gl: 'IN'
        }
      },
      query
    })
  });
  if (!res.ok) return [];
  const data = await res.json();
  return collectVideoRenderers(data);
}

async function fetchViaResultsHtml(query) {
  const url = `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}&gl=IN&hl=en`;
  const res = await fetch(url, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
      'Accept-Language': 'en-IN,en;q=0.9,hi;q=0.8'
    }
  });
  if (!res.ok) return [];
  const html = await res.text();
  const match = html.match(/var ytInitialData\s*=\s*(\{.+?\});\s*<\/script>/s);
  if (!match) return [];
  try {
    const data = JSON.parse(match[1]);
    return collectVideoRenderers(data);
  } catch (_err) {
    return [];
  }
}

async function fetchYouTubeCandidates(query) {
  try {
    const inner = await fetchViaInnerTube(query);
    if (inner.length > 0) return inner;
  } catch (_err) {}
  try {
    return await fetchViaResultsHtml(query);
  } catch (_err) {
    return [];
  }
}

async function isVideoEmbeddable(videoId) {
  try {
    const url = `https://www.youtube.com/oembed?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${videoId}`)}&format=json`;
    const res = await fetch(url);
    return res.ok;
  } catch (_err) {
    return true;
  }
}

function isNcertTutorialChannel(channelName = '', titleText = '') {
  const ch = String(channelName || '').toLowerCase().replace(/\s+/g, ' ');
  const t = String(titleText || '').toLowerCase().replace(/\s+/g, ' ');
  return (
    /ncert\s*tutorial/.test(ch)
    || /ncert\s*tutorial.*6\s*,?\s*7/.test(`${ch} ${t}`)
  );
}

function scoreNcertTutorialCandidate(candidate, chapterTitle, subjectName) {
  const titleLower = String(candidate.title || '').toLowerCase();
  const channelLower = String(candidate.channel || '').toLowerCase();
  if (candidate.durationSec > 0 && candidate.durationSec < 180) return -1000;
  if (titleLower.includes('#shorts') || candidate.isShort) return -1000;

  let score = isNcertTutorialChannel(channelLower, titleLower) ? 160 : 0;
  const cleanCh = cleanChapterTitleForQuery(chapterTitle).toLowerCase();
  const words = cleanCh.split(/\s+/).filter((w) => w.length >= 3);
  let matchedWords = 0;
  for (const w of words) {
    if (titleLower.includes(w)) matchedWords++;
  }
  score += words.length > 0 ? Math.round((matchedWords / words.length) * 50) : 10;
  if (/class\s*8|8th/i.test(titleLower)) score += 22;
  if (/full|complete|explain|explanation|one\s*shot|chapter/i.test(titleLower)) score += 25;
  const hint = subjectHintForQuery(subjectName).toLowerCase();
  if (hint && `${titleLower} ${channelLower}`.includes(hint.split(' ')[0])) score += 10;
  if (/part[\s-]*[2-9]/i.test(titleLower)) score -= 8;
  return score;
}

async function findBestChapterVideos(chapterTitle, subjectName, limit = 4) {
  const cleanTitle = cleanChapterTitleForQuery(chapterTitle);
  const subHint = subjectHintForQuery(subjectName);
  const query1 = `${cleanTitle} AMU JMI Class 9 Entrance one shot`;
  const query2 = `${cleanTitle} Class 8 ${subHint} full chapter explanation NCERT`;
  const queryNcertTut = `${cleanTitle} Class 8 ${subHint} "NCERT TUTORIAL 6,7 and 8" full explanation`;

  const [list1, list2, listTut] = await Promise.all([
    fetchYouTubeCandidates(query1),
    fetchYouTubeCandidates(query2),
    fetchYouTubeCandidates(queryNcertTut)
  ]);

  // 1. Pick dedicated "NCERT TUTORIAL 6,7 and 8" full-NCERT explanation video
  let ncertTutWinner = null;
  const tutRanked = [...listTut, ...list2, ...list1]
    .filter((v) => v && v.videoId)
    .map((v) => ({ ...v, tutScore: scoreNcertTutorialCandidate(v, chapterTitle, subjectName) }))
    .filter((v) => v.tutScore > 0 && isNcertTutorialChannel(v.channel, v.title))
    .sort((a, b) => b.tutScore - a.tutScore);
  for (const cand of tutRanked.slice(0, 4)) {
    if (await isVideoEmbeddable(cand.videoId)) {
      ncertTutWinner = cand;
      break;
    }
  }

  // 2. Pick top AMU / JMI Entrance & Class 8 One-Shot videos (excluding ncertTutWinner)
  const entranceQuota = ncertTutWinner ? Math.max(1, limit - 1) : limit;
  const byId = new Map();
  const collectScored = (items) => {
    for (const item of items) {
      if (!item || !item.videoId || byId.has(item.videoId)) continue;
      if (ncertTutWinner && item.videoId === ncertTutWinner.videoId) continue;
      const score = scoreVideoCandidate(item, chapterTitle, subjectName);
      if (score <= -500) continue;
      byId.set(item.videoId, { ...item, score });
    }
  };
  collectScored([...list1, ...list2]);

  if (byId.size < entranceQuota) {
    const query3 = `${cleanTitle} ${subHint} Class 8`;
    const list3 = await fetchYouTubeCandidates(query3);
    collectScored(list3);
  }

  const ranked = [...byId.values()].sort((a, b) => b.score - a.score).slice(0, 8);
  const checks = ranked.length > 0 ? await Promise.all(ranked.map((v) => isVideoEmbeddable(v.videoId))) : [];
  const verified = ranked.filter((_v, idx) => checks[idx]);
  const finalPool = verified.length >= entranceQuota
    ? verified
    : [...verified, ...ranked.filter((v) => !verified.includes(v))];

  const out = finalPool.slice(0, entranceQuota).map((v) => ({
    title: `${v.title}${v.channel ? ` (${v.channel})` : ''}`.slice(0, 140),
    url: v.url,
    videoId: v.videoId,
    channel: v.channel,
    viewsText: v.viewsText,
    durationText: v.durationText
  }));

  if (ncertTutWinner) {
    out.push({
      title: `[NCERT Tutorial 6,7,8] ${ncertTutWinner.title}${ncertTutWinner.channel ? ` (${ncertTutWinner.channel})` : ''}`.slice(0, 140),
      url: ncertTutWinner.url,
      videoId: ncertTutWinner.videoId,
      channel: ncertTutWinner.channel,
      viewsText: ncertTutWinner.viewsText,
      durationText: ncertTutWinner.durationText
    });
  }

  return out.slice(0, limit);
}

function decodeXmlEntities(str) {
  return String(str || '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

function collectPlaylistRenderers(node, out = []) {
  if (!node || typeof node !== 'object') return out;
  if (Array.isArray(node)) {
    for (const item of node) collectPlaylistRenderers(item, out);
    return out;
  }
  if (node.playlistVideoRenderer && typeof node.playlistVideoRenderer === 'object') {
    out.push(node.playlistVideoRenderer);
  }
  for (const val of Object.values(node)) {
    if (val && typeof val === 'object') collectPlaylistRenderers(val, out);
  }
  return out;
}

async function fetchYouTubePlaylistVideos(playlistUrl, limit = 12) {
  const playlistId = extractYouTubePlaylistId(playlistUrl);
  if (!playlistId) {
    throw new Error('Valid YouTube playlist URL (with ?list=...) is required.');
  }
  const maxItems = Math.min(12, Math.max(1, Number(limit) || 12));
  const out = [];
  const seen = new Set();

  // Primary: fetch YouTube playlist HTML & parse ytInitialData in exact playlist order
  try {
    const res = await fetch(`https://www.youtube.com/playlist?list=${encodeURIComponent(playlistId)}&hl=en`, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
        'Accept-Language': 'en-US,en;q=0.9'
      }
    });
    if (res.ok) {
      const html = await res.text();
      const match = html.match(/var\s+ytInitialData\s*=\s*(\{.*?\});\s*<\/script>/s)
        || html.match(/window\["ytInitialData"\]\s*=\s*(\{.*?\});/s);
      if (match && match[1]) {
        const data = JSON.parse(match[1]);
        const renderers = collectPlaylistRenderers(data);
        for (const r of renderers) {
          const vid = extractYouTubeVideoId(r.videoId || '');
          if (!vid || seen.has(vid)) continue;
          seen.add(vid);
          const rawTitle = r.title?.runs?.map((x) => x.text).join('') || r.title?.simpleText || `Video ${out.length + 1}`;
          out.push({
            id: `yt_${vid}`,
            videoId: vid,
            url: `https://www.youtube.com/watch?v=${vid}`,
            title: String(rawTitle).trim().slice(0, 140)
          });
          if (out.length >= maxItems) break;
        }
      }
    }
  } catch (_htmlErr) {}

  // Fallback: official YouTube public playlist RSS feed
  if (out.length === 0) {
    const rssRes = await fetch(`https://www.youtube.com/feeds/videos.xml?playlist_id=${encodeURIComponent(playlistId)}`, {
      headers: { 'User-Agent': 'Mozilla/5.0' }
    });
    if (rssRes.ok) {
      const xml = await rssRes.text();
      const entryMatches = [...xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)];
      for (const m of entryMatches) {
        const block = m[1];
        const vidMatch = block.match(/<yt:videoId>([A-Za-z0-9_-]{11})<\/yt:videoId>/);
        const titleMatch = block.match(/<title>([\s\S]*?)<\/title>/);
        const vid = vidMatch ? vidMatch[1] : null;
        if (!vid || seen.has(vid)) continue;
        seen.add(vid);
        const rawTitle = titleMatch ? decodeXmlEntities(titleMatch[1]) : `Video ${out.length + 1}`;
        out.push({
          id: `yt_${vid}`,
          videoId: vid,
          url: `https://www.youtube.com/watch?v=${vid}`,
          title: String(rawTitle).trim().slice(0, 140)
        });
        if (out.length >= maxItems) break;
      }
    }
  }

  return out;
}

module.exports = {
  parseCompactViews,
  parseDurationSeconds,
  scoreVideoCandidate,
  findBestChapterVideos,
  fetchYouTubePlaylistVideos
};
