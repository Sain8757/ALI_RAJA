'use strict';

const SYLLABUS_TRACKS = [
  { key: 'math', label: 'Maths', subjectIds: ['math-old', 'math-new'] },
  { key: 'science', label: 'Science', subjectIds: ['science-old', 'science-new'] },
  { key: 'social', label: 'SST', subjectIds: ['history', 'geography', 'civics', 'exploring-society'] },
  { key: 'english', label: 'English', subjectIds: ['english-grammar', 'supplementary'] }
];

const WAKEUP_BLOCK = {
  id: 'wakeup',
  start: '07:30',
  end: '09:30',
  title: 'Morning Wake-Up & Class Prep',
  kind: 'wakeup',
  detail: 'Subah 7:30 baj gaye — 10:00 AM class hai! Uth jaao Ali!'
};

const WEEKDAY_BLOCKS = [
  WAKEUP_BLOCK,
  { id: 'morning-prep', start: '09:30', end: '10:00', title: 'Class Bag, Breakfast & Ready', kind: 'break' },
  { id: 'class', start: '10:00', end: '13:30', title: 'School / Class (10:00 AM – 1:30 PM)', kind: 'class', detail: 'Class chal rahi hai (10:00 AM – 1:30 PM) — is dauran alerts silent rahenge.' },
  { id: 'lunch', start: '13:30', end: '14:15', title: 'Lunch, Namaz & Rest (45m)', kind: 'break' },
  { id: 'math', start: '14:15', end: '15:45', title: 'Maths (90m • 5/5 Sections)', kind: 'chapter', chapterGroup: 'math', tab: 'notes', detail: 'Notes (15m) + Daily MCQ (40m) + Chapter Test (15m) + Revision & Vocab (20m).' },
  { id: 'break-math', start: '15:45', end: '16:00', title: 'Short Break (15m)', kind: 'break' },
  { id: 'science', start: '16:00', end: '17:30', title: 'Science (90m • 5/5 Sections)', kind: 'chapter', chapterGroup: 'science', tab: 'notes', detail: 'Old Science ↔ Curiosity New NCERT (round-robin rotation).' },
  { id: 'break-science', start: '17:30', end: '18:00', title: 'Evening Break & Snacks (30m)', kind: 'break' },
  { id: 'social', start: '18:00', end: '19:30', title: 'SST (90m • 5/5 Sections)', kind: 'chapter', chapterGroup: 'social', tab: 'notes', detail: 'History → Geography → Civics → Exploring Society (round-robin books).' },
  { id: 'dinner', start: '19:30', end: '20:15', title: 'Dinner & Rest (45m)', kind: 'break' },
  { id: 'english', start: '20:15', end: '21:35', title: 'English (80m • 5/5 Sections)', kind: 'chapter', chapterGroup: 'english', tab: 'notes', detail: 'English Grammar ↔ Supplementary Notes (round-robin books).' },
  { id: 'day-review', start: '21:35', end: '22:30', title: 'Daily 4/4 Completion Gate', kind: 'day-review', detail: 'Sone se pehle bache hue sections aur mistakes finish karke 4/4 complete karo.' }
];

const SUNDAY_BLOCKS = [
  WAKEUP_BLOCK,
  { id: 'weekly-test', start: '13:00', end: '15:00', title: 'Weekly test', kind: 'route', route: 'tests', detail: 'Start your weekly practice test.' },
  { id: 'answer-check', start: '15:00', end: '16:00', title: 'Check answers', kind: 'route', route: 'performance', detail: 'Review your latest answers and scores.' },
  { id: 'weak-revision', start: '16:00', end: '18:00', title: 'Weak-topic & backlog catch-up', kind: 'route', route: 'mistakes', detail: 'Review mistakes and complete any pending chapters.' },
  { id: 'sunday-rest', start: '18:00', end: '23:59', title: 'Rest time', kind: 'break' }
];

function minutesOfDay(value) {
  const [hour, minute] = String(value || '0:0').split(':').map(Number);
  return hour * 60 + minute;
}

/**
 * Compute Indian Standard Time (Asia/Kolkata, UTC+05:30) wall-clock parts.
 */
function getIstDateParts(now = new Date()) {
  const istMs = now.getTime() + (330 * 60 * 1000);
  const ist = new Date(istMs);
  const year = ist.getUTCFullYear();
  const month = ist.getUTCMonth() + 1;
  const day = ist.getUTCDate();
  const dayOfWeek = ist.getUTCDay();
  const hour = ist.getUTCHours();
  const minute = ist.getUTCMinutes();
  const dateKey = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  const dayNumber = Math.floor(Date.UTC(year, month - 1, day) / 86400000);
  const slotStartUtcMs = (startStr) => {
    const [h, m] = String(startStr || '0:0').split(':').map(Number);
    return Date.UTC(year, month - 1, day, h, m, 0) - (330 * 60 * 1000);
  };
  return {
    year,
    month,
    day,
    dayOfWeek,
    hour,
    minute,
    minuteOfDay: hour * 60 + minute,
    dateKey,
    dayNumber,
    slotStartUtcMs
  };
}

function isValidTimeStr(v) {
  return typeof v === 'string' && /^([01]\d|2[0-3]):([0-5]\d)$/.test(v.trim());
}

function addMinutesToTimeStr(timeStr, minsToAdd) {
  const total = Math.min(23 * 60 + 59, Math.max(0, minutesOfDay(timeStr) + minsToAdd));
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

function isLegacyPre10AmPreset(raw) {
  if (!raw || typeof raw !== 'object') return false;
  return (
    String(raw.wakeupStart || '') === '08:00'
    && String(raw.mathStart || '') === '13:15'
    && String(raw.scienceStart || '') === '15:00'
    && String(raw.socialStart || '') === '17:00'
    && String(raw.englishStart || '') === '19:15'
  );
}

function sanitizeTimetableConfig(raw) {
  if (!raw || typeof raw !== 'object') return null;
  if (isLegacyPre10AmPreset(raw)) {
    return {
      alertsEnabled: raw.alertsEnabled !== false,
      holidayMode: Boolean(raw.holidayMode),
      wakeupStart: '07:30',
      mathStart: '14:15',
      scienceStart: '16:00',
      socialStart: '18:00',
      englishStart: '20:15'
    };
  }
  return {
    alertsEnabled: raw.alertsEnabled !== false,
    holidayMode: Boolean(raw.holidayMode),
    wakeupStart: isValidTimeStr(raw.wakeupStart) ? raw.wakeupStart.trim() : '07:30',
    mathStart: isValidTimeStr(raw.mathStart) ? raw.mathStart.trim() : '14:15',
    scienceStart: isValidTimeStr(raw.scienceStart) ? raw.scienceStart.trim() : '16:00',
    socialStart: isValidTimeStr(raw.socialStart) ? raw.socialStart.trim() : '18:00',
    englishStart: isValidTimeStr(raw.englishStart) ? raw.englishStart.trim() : '20:15'
  };
}

function buildConfiguredBlocks(isSunday, config = null) {
  const base = isSunday ? SUNDAY_BLOCKS : WEEKDAY_BLOCKS;
  if (!config || typeof config !== 'object') return base;
  const cfg = sanitizeTimetableConfig(config);
  return base.map((b) => {
    if (b.id === 'wakeup' && cfg.wakeupStart) {
      return {
        ...b,
        start: cfg.wakeupStart,
        end: addMinutesToTimeStr(cfg.wakeupStart, 120),
        detail: `Subah ${cfg.wakeupStart} baj gaye — 10:00 AM class hai! Uth jaao Ali!`
      };
    }
    if (!isSunday && b.id === 'math' && cfg.mathStart) {
      return { ...b, start: cfg.mathStart, end: addMinutesToTimeStr(cfg.mathStart, 90) };
    }
    if (!isSunday && b.id === 'science' && cfg.scienceStart) {
      return { ...b, start: cfg.scienceStart, end: addMinutesToTimeStr(cfg.scienceStart, 90) };
    }
    if (!isSunday && b.id === 'social' && cfg.socialStart) {
      return { ...b, start: cfg.socialStart, end: addMinutesToTimeStr(cfg.socialStart, 90) };
    }
    if (!isSunday && b.id === 'english' && cfg.englishStart) {
      return { ...b, start: cfg.englishStart, end: addMinutesToTimeStr(cfg.englishStart, 80) };
    }
    return b;
  });
}

function getCurrentScheduleBlock(istParts, config = null) {
  const blocks = buildConfiguredBlocks(istParts.dayOfWeek === 0, config);
  return blocks.find((b) => istParts.minuteOfDay >= minutesOfDay(b.start) && istParts.minuteOfDay < minutesOfDay(b.end)) || null;
}

function isActionableBlock(block) {
  return Boolean(block && block.kind !== 'break' && block.kind !== 'class');
}

function getTrackByKey(trackKey) {
  return SYLLABUS_TRACKS.find((t) => t.key === trackKey) || null;
}

function getChapterSectionProgress(stateVal = {}) {
  const s = stateVal && typeof stateVal === 'object' ? stateVal : {};
  const aiNotesDone = Boolean(s.aiNotesDone || s.notesRead);
  const dailyMcqDone = Boolean(s.dailyMcqDone);
  const chapterTestDone = Boolean(s.chapterTestDone);
  const revisionDone = Boolean(s.revisionDone || s.revisionMarked);
  const vocabDone = Boolean(s.vocabDone);
  const sectionsCompletedCount = [aiNotesDone, dailyMcqDone, chapterTestDone, revisionDone, vocabDone].filter(Boolean).length;
  return {
    aiNotesDone,
    dailyMcqDone,
    chapterTestDone,
    revisionDone,
    vocabDone,
    sectionsCompletedCount,
    isCompleted: sectionsCompletedCount === 5
  };
}

function evaluateFullSyllabusUnlock(chapters = [], chapterStatesMap = {}, dailyAttemptChapterIds = null, chapterTestAttemptChapterIds = null) {
  const list = Array.isArray(chapters) ? chapters : [];
  const stateMap = chapterStatesMap && typeof chapterStatesMap === 'object' ? chapterStatesMap : {};
  const dailySet = dailyAttemptChapterIds instanceof Set
    ? dailyAttemptChapterIds
    : new Set(Array.isArray(dailyAttemptChapterIds) ? dailyAttemptChapterIds : []);
  const chapterTestSet = chapterTestAttemptChapterIds instanceof Set
    ? chapterTestAttemptChapterIds
    : new Set(Array.isArray(chapterTestAttemptChapterIds) ? chapterTestAttemptChapterIds : []);

  let completedChapters = 0;
  for (const ch of list) {
    if (!ch || !ch.id) continue;
    const raw = stateMap[ch.id] || {};
    const mergedState = {
      ...raw,
      dailyMcqDone: Boolean(raw.dailyMcqDone || (raw.dailyMcqDone !== false && dailySet.has(ch.id))),
      chapterTestDone: Boolean(raw.chapterTestDone || (raw.chapterTestDone !== false && chapterTestSet.has(ch.id)))
    };
    if (getChapterSectionProgress(mergedState).isCompleted) {
      completedChapters++;
    }
  }
  const totalChapters = list.filter((c) => c && c.id).length;
  const remainingChapters = Math.max(0, totalChapters - completedChapters);
  const locked = totalChapters > 0 && completedChapters < totalChapters;
  return {
    unlocked: !locked,
    locked,
    completedChapters,
    totalChapters,
    remainingChapters,
    progressPct: totalChapters > 0 ? Math.round((completedChapters / totalChapters) * 100) : 100
  };
}

function getOrderedChaptersForTrack(subjects, chapters, trackKey) {
  const track = getTrackByKey(trackKey);
  if (!track) return [];
  const subjectSet = new Set(track.subjectIds);
  const subjectMeta = new Map((Array.isArray(subjects) ? subjects : []).map((s) => [s.id, s]));
  const perBook = new Map(track.subjectIds.map((id) => [id, []]));

  for (const c of (Array.isArray(chapters) ? chapters : [])) {
    if (!c || !subjectSet.has(c.subjectId)) continue;
    perBook.get(c.subjectId).push({
      ...c,
      subjectName: c.subjectName || subjectMeta.get(c.subjectId)?.shortName || subjectMeta.get(c.subjectId)?.name || c.subjectId
    });
  }

  const orderedBooks = track.subjectIds
    .map((subId) => perBook.get(subId).sort((a, b) => (Number(a.order) || 0) - (Number(b.order) || 0)))
    .filter((list) => list.length > 0);

  // Round-robin interleave chapters across all books in this track (e.g., Old Ch.1 -> New Ch.1 -> Old Ch.2...)
  const maxLen = orderedBooks.reduce((m, list) => Math.max(m, list.length), 0);
  const interleaved = [];
  for (let i = 0; i < maxLen; i += 1) {
    for (const list of orderedBooks) {
      if (i < list.length) interleaved.push(list[i]);
    }
  }
  return interleaved;
}

function getNextIncompleteTab(stateVal = {}, opts = {}) {
  const progress = getChapterSectionProgress(stateVal);
  if (opts && opts.strictStudyOrder) {
    const s = stateVal && typeof stateVal === 'object' ? stateVal : {};
    const hasVideo = Boolean(s.videoDone || s.videoDoneByParent || (s.watchedVideos && Object.values(s.watchedVideos).some(Boolean)));
    if (!hasVideo && !progress.aiNotesDone) {
      return { tab: 'video', label: 'Chapter Video' };
    }
  }
  if (!progress.aiNotesDone) return { tab: 'notes', label: 'AI Notes' };
  if (!progress.chapterTestDone) return { tab: 'test', label: 'Chapter Test' };
  if (!progress.revisionDone) return { tab: 'revision', label: 'Revision' };
  if (!progress.vocabDone) return { tab: 'vocab', label: 'Vocabulary' };
  if (!progress.dailyMcqDone) return { tab: 'daily_mcq', label: 'Daily MCQ' };
  return { tab: 'notes', label: 'Completed' };
}

function pickTrackMissionChapter(orderedChapters, stateByChapterId = {}, lockedChapterId = null, opts = {}) {
  if (!Array.isArray(orderedChapters) || orderedChapters.length === 0) return null;
  const isDone = (c) => getChapterSectionProgress(stateByChapterId[c.id]).isCompleted;

  // 1. Parent Pinned Priority Chapter overrides today's default track slot until completed
  const priorityId = opts && opts.priorityChapterId ? String(opts.priorityChapterId).trim() : '';
  if (priorityId) {
    const priCh = orderedChapters.find((c) => c.id === priorityId);
    if (priCh && !isDone(priCh)) return priCh;
  }

  // 2. Parent Today Study Plan assigned chapter for this track overrides default until completed
  const targetIds = Array.isArray(opts?.targetChapterIds) ? opts.targetChapterIds : [];
  for (const tid of targetIds) {
    const planCh = orderedChapters.find((c) => c.id === tid);
    if (planCh && !isDone(planCh)) return planCh;
  }

  // 3. Preserve today's locked mission chapter so the 4/4 goal stays consistent all day
  if (lockedChapterId) {
    const locked = orderedChapters.find((c) => c.id === lockedChapterId);
    if (locked) return locked;
  }

  // 4. Default Round-Robin next incomplete chapter
  const nextIncomplete = orderedChapters.find((c) => !isDone(c));
  return nextIncomplete || orderedChapters[orderedChapters.length - 1];
}

function getChapterForGroupFromLists(subjects, chapters, group, _dayNumber, stateByChapterId = {}, lockedChapterId = null, opts = {}) {
  const ordered = getOrderedChaptersForTrack(subjects, chapters, group);
  return pickTrackMissionChapter(ordered, stateByChapterId, lockedChapterId, opts);
}

function getAlertStage(block, minuteOfDay, repeatIntervalMin = 10) {
  if (!isActionableBlock(block)) return -1;
  const elapsed = minuteOfDay - minutesOfDay(block.start);
  if (elapsed < 0) return -1;
  return Math.floor(elapsed / Math.max(1, repeatIntervalMin));
}

function buildReminderMessage(block, chapter, stage, opts = {}) {
  const label = block.title;
  const chTitle = chapter ? chapter.title : label;
  const sectionsDone = Number(opts.sectionsDone) || 0;

  if (block.kind === 'wakeup') {
    const startLabel = block.start || '07:30';
    if (stage <= 0) {
      return {
        title: 'Good Morning Ali! Uth Jaao ⏰',
        body: `Subah ${startLabel} baj gaye — 10:00 AM class hai! Ali uth jaao aur app khol kar "Haan, Uth Gaya" dabao.`
      };
    }
    return {
      title: 'Ali Uth Jaao! Class Time Ho Gaya 🔔',
      body: 'Abhi tak uthe nahi? Jaldi uth jaao bhai, class miss ho jaayegi! Tap karke Uth Gaya dabao.'
    };
  }

  if (block.kind === 'day-review') {
    const done = Number(opts.dailyDoneCount) || 0;
    const pendingNames = Array.isArray(opts.pendingLabels) && opts.pendingLabels.length > 0
      ? opts.pendingLabels.join(', ')
      : 'remaining subjects';
    return {
      title: `Daily 4/4 Gate • ${done}/4 Chapters Done`,
      body: `Ali, aaj abhi ${done}/4 chapters khatam hue hain (${pendingNames} bacha hai). Sone se pehle 4/4 complete karo!`
    };
  }

  if (sectionsDone > 0 && sectionsDone < 5) {
    return {
      title: `Chapter Adhoora Hai (${sectionsDone}/5) • ${label}`,
      body: `Ali, "${chTitle}" mein ${sectionsDone}/5 sections hue hain — bache hue sections khatam karke 5/5 complete karo!`
    };
  }

  if (stage <= 0) {
    return {
      title: `ALI RAJA • ${label} ka Time Ho Gaya!`,
      body: chapter
        ? `Ali, aaj ka chapter "${chTitle}" open kar lo aur 5/5 sections complete karo.`
        : `Ali, ${label} ka time ho gaya hai! App open karke start karo.`
    };
  }
  return {
    title: `Kar lo bhai! • ${label} Pending`,
    body: chapter
      ? `Ali, "${chTitle}" abhi tak complete nahi hua (0/5). Tap karke abhi padhai start karo!`
      : `Ali, ${label} abhi tak start nahi hua. Tap karke abhi shuru karo!`
  };
}

module.exports = {
  SYLLABUS_TRACKS,
  WEEKDAY_BLOCKS,
  SUNDAY_BLOCKS,
  minutesOfDay,
  sanitizeTimetableConfig,
  buildConfiguredBlocks,
  getIstDateParts,
  getCurrentScheduleBlock,
  isActionableBlock,
  getChapterSectionProgress,
  evaluateFullSyllabusUnlock,
  getOrderedChaptersForTrack,
  getNextIncompleteTab,
  pickTrackMissionChapter,
  getChapterForGroupFromLists,
  getAlertStage,
  buildReminderMessage
};
