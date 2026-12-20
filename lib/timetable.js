'use strict';

const DAILY_SEQUENCE_ORDER = ['social', 'science', 'english', 'math'];

const SYLLABUS_TRACKS = [
  { key: 'social', label: 'SST', subjectIds: ['history', 'geography', 'civics', 'exploring-society'] },
  { key: 'science', label: 'Science', subjectIds: ['science-old', 'science-new'] },
  { key: 'english', label: 'English', subjectIds: ['english-grammar', 'supplementary'] },
  { key: 'math', label: 'Maths', subjectIds: ['math-old', 'math-new'] }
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
  { id: 'social', start: '14:15', end: '15:45', title: '1. SST (90m • Mandatory First)', kind: 'chapter', chapterGroup: 'social', tab: 'notes', detail: 'History → Geography → Civics → Exploring Society. SST complete hone ke baad Science unlock hoga.' },
  { id: 'break-social', start: '15:45', end: '16:00', title: 'Short Break (15m)', kind: 'break' },
  { id: 'science', start: '16:00', end: '17:30', title: '2. Science (90m • Unlocks after SST)', kind: 'chapter', chapterGroup: 'science', tab: 'notes', detail: 'Old Science ↔ Curiosity New NCERT. Science complete hone ke baad English unlock hoga.' },
  { id: 'break-science', start: '17:30', end: '18:00', title: 'Evening Break & Snacks (30m)', kind: 'break' },
  { id: 'english', start: '18:00', end: '19:20', title: '3. English (80m • Unlocks after Science)', kind: 'chapter', chapterGroup: 'english', tab: 'notes', detail: 'English Grammar ↔ Supplementary Notes. English complete hone ke baad Maths unlock hoga.' },
  { id: 'dinner', start: '19:20', end: '20:05', title: 'Dinner & Rest (45m)', kind: 'break' },
  { id: 'math', start: '20:05', end: '21:35', title: '4. Maths (90m • Unlocks after English)', kind: 'chapter', chapterGroup: 'math', tab: 'notes', detail: 'Old Maths ↔ Ganita Prakash. Maths complete hone par daily 4/4 target complete hoga.' },
  { id: 'day-review', start: '21:35', end: '22:30', title: 'Daily 4/4 Completion Gate', kind: 'day-review', detail: 'Sone se pehle SST → Science → English → Maths 4/4 complete karo.' }
];

const SUNDAY_BLOCKS = [
  WAKEUP_BLOCK,
  { id: 'sunday-revision-1', start: '10:00', end: '12:00', title: 'Sunday Revision: Weak (<80%) Chapters', kind: 'sunday-revision', detail: 'Sirf revision — koi naya syllabus nahi! Pehle <80% accuracy wale chapters retest karo.' },
  { id: 'sunday-lunch', start: '12:00', end: '13:00', title: 'Lunch & Rest', kind: 'break' },
  { id: 'weekly-test', start: '13:00', end: '15:00', title: 'Combined Weekly Revision Test', kind: 'route', route: 'tests', detail: 'Mon–Sat ke revised aur weak chapters ka weekly test do.' },
  { id: 'answer-check', start: '15:00', end: '16:00', title: '80–89% Chapters Quick Revision', kind: 'sunday-revision', detail: '80–89.99% accuracy wale chapters dubara revise karke 90%+ lao.' },
  { id: 'weak-revision', start: '16:00', end: '18:00', title: 'Mistakes & Parent-Selected Revision', kind: 'route', route: 'mistakes', detail: 'Repeated mistakes aur Parent ke select kiye revision chapters khatam karo.' },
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

function classifyChapterAccuracy(accuracy) {
  const num = Number(accuracy);
  if (!Number.isFinite(num)) {
    return {
      tier: 'pending',
      label: 'Test Pending',
      badgeClass: 'badge-neutral',
      autoAssignNextDay: false,
      sundayRevision: false,
      parentControl: false
    };
  }
  if (num >= 90) {
    return {
      tier: 'parent_control',
      label: 'Parent Control (≥90%)',
      badgeClass: 'badge-success',
      autoAssignNextDay: false,
      sundayRevision: false,
      parentControl: true
    };
  }
  if (num >= 80) {
    return {
      tier: 'sunday_revision',
      label: 'Sunday Revision (80–89%)',
      badgeClass: 'badge-warning',
      autoAssignNextDay: false,
      sundayRevision: true,
      parentControl: false
    };
  }
  return {
    tier: 'next_day_retry',
    label: 'Auto-Assign Next Day (<80%)',
    badgeClass: 'badge-danger',
    autoAssignNextDay: true,
    sundayRevision: true,
    parentControl: false
  };
}

function evaluateSequentialTrackUnlock(items = []) {
  const list = Array.isArray(items) ? items : [];
  const ordered = DAILY_SEQUENCE_ORDER
    .map((key) => list.find((it) => it && it.key === key))
    .filter(Boolean);
  const rest = list.filter((it) => it && !DAILY_SEQUENCE_ORDER.includes(it.key));
  const combined = [...ordered, ...rest];

  let prevDone = true;
  let prevLabel = '';
  let activeTrack = null;
  let completedCount = 0;

  const out = combined.map((item, idx) => {
    const unlocked = idx === 0 ? true : prevDone;
    const isCompleted = Boolean(item.completed);
    if (isCompleted) completedCount += 1;
    if (unlocked && !isCompleted && !activeTrack) activeTrack = item;
    const res = {
      ...item,
      sequenceIndex: idx,
      unlocked,
      locked: !unlocked,
      lockedByLabel: unlocked ? '' : prevLabel
    };
    prevDone = prevDone && isCompleted;
    prevLabel = item.label || item.key;
    return res;
  });

  return {
    items: out,
    activeTrack,
    completedCount,
    totalCount: out.length,
    allCompleted: out.length > 0 && completedCount >= out.length
  };
}

function buildVoiceAlertScript(eventType, ctx = {}) {
  const label = ctx.label || 'current subject';
  const nextLabel = ctx.nextLabel || 'agla subject';
  const lockedBy = ctx.lockedByLabel || 'pehle wala subject';
  const pendingLabels = Array.isArray(ctx.pendingLabels) ? ctx.pendingLabels : [];
  if (eventType === 'sequence_locked') {
    return `Ali, pehle ${lockedBy} ka chapter complete karo. Uske baad ${label} unlock hoga.`;
  }
  if (eventType === 'subject_start') {
    return `Ali, ab ${label} ka time hai. Apna chapter complete karo${nextLabel ? `, uske baad ${nextLabel} unlock hoga.` : '.'}`;
  }
  if (eventType === 'pending_reminder') {
    if (pendingLabels.length > 0) {
      return `Ali, ${pendingLabels.join(' aur ')} abhi baaki hain. Apna daily target jaldi complete karo.`;
    }
    return `Ali, ${label} abhi complete nahi hua hai. Jaldi khatam karo taaki agla syllabus unlock ho.`;
  }
  if (eventType === 'daily_complete') {
    return 'Ali, shabaash! Aaj ke chaaron subjects Social Science, Science, English aur Mathematics ka target complete ho gaya hai.';
  }
  if (eventType === 'sunday_revision') {
    const cnt = Number(ctx.revisionCount) || 0;
    return cnt > 0
      ? `Ali, aaj Sunday hai, sirf revision! Tumhare ${cnt} chapters ki accuracy kam hai. Unki revision karni hai, koi naya chapter nahi hoga.`
      : 'Ali, aaj Sunday hai — revision aur weekly test ka din hai.';
  }
  return `Ali, ${label} par dhyaan do aur apna target complete karo.`;
}

function getMondayDateKey(now = new Date()) {
  const ist = getIstDateParts(now);
  const diffFromMon = (ist.dayOfWeek + 6) % 7; // Mon=0, ..., Sun=6
  const monMs = now.getTime() - (diffFromMon * 86400000);
  return getIstDateParts(new Date(monMs)).dateKey;
}

function buildWeeklyMonSatChapterLedger({ subjects = [], attempts = [], allExams = [], chapterStates = {}, now = new Date() } = {}) {
  const monKey = getMondayDateKey(now);
  const ist = getIstDateParts(now);
  const satMs = now.getTime() + ((ist.dayOfWeek === 0 ? -1 : (6 - ist.dayOfWeek)) * 86400000);
  const satKey = getIstDateParts(new Date(satMs)).dateKey;

  const chInfoMap = new Map();
  const trackBySubject = new Map();
  SYLLABUS_TRACKS.forEach((tr) => tr.subjectIds.forEach((sid) => trackBySubject.set(sid, tr)));
  (Array.isArray(subjects) ? subjects : []).forEach((s) => {
    (s.chapters || []).forEach((c) => {
      const tr = trackBySubject.get(s.id);
      chInfoMap.set(c.id, {
        chapterId: c.id,
        title: c.title || c.name || c.id,
        subjectId: s.id,
        subjectName: s.shortName || s.name || s.id,
        trackKey: tr?.key || 'other',
        trackLabel: tr?.label || s.shortName || s.name || 'Other'
      });
    });
  });

  const combinedExams = [
    ...(Array.isArray(allExams) ? allExams : []),
    ...(Array.isArray(attempts) ? attempts : [])
  ];
  const seenEx = new Set();
  const rowsByCh = new Map();

  combinedExams.forEach((ex) => {
    if (!ex || !ex.submittedAt) return;
    const exId = ex.id || ex.attemptId || `${ex.examType}_${ex.chapterId}_${ex.submittedAt}`;
    if (seenEx.has(exId)) return;
    seenEx.add(exId);

    const exType = ex.examType || 'chapter_test';
    if (!['chapter_test', 'daily_chapter', 'parent_assigned_test'].includes(exType)) return;
    const dk = ex.dateKey || getIstDateParts(new Date(ex.submittedAt)).dateKey;
    if (dk < monKey || dk > satKey) return;

    const cids = ex.chapterId ? [ex.chapterId] : (Array.isArray(ex.chapterIds) ? ex.chapterIds.slice(0, 1) : []);
    cids.forEach((cid) => {
      const info = chInfoMap.get(cid);
      if (!info) return;
      const tot = Number(ex.totalQuestions ?? ex.maxScore ?? 0);
      const cor = Number(ex.correctCount ?? ex.score ?? 0);
      const inc = Number(ex.incorrectCount ?? Math.max(0, tot - cor));
      const acc = Number.isFinite(Number(ex.accuracy))
        ? Number(ex.accuracy)
        : (tot > 0 ? Math.round((cor / tot) * 100) : 0);
      const cur = rowsByCh.get(cid) || {
        ...info,
        completionDateKey: dk,
        totalQuestions: 0,
        correctAnswers: 0,
        incorrectAnswers: 0,
        attemptsCount: 0,
        bestAccuracy: acc,
        latestAccuracy: acc,
        lastSubmittedAt: 0,
        assignmentType: 'original'
      };
      cur.attemptsCount += 1;
      cur.totalQuestions += tot;
      cur.correctAnswers += cor;
      cur.incorrectAnswers += inc;
      const subMs = new Date(ex.submittedAt).getTime() || 0;
      if (subMs >= cur.lastSubmittedAt) {
        cur.lastSubmittedAt = subMs;
        cur.latestAccuracy = acc;
        cur.completionDateKey = dk;
      }
      if (acc > cur.bestAccuracy) cur.bestAccuracy = acc;
      if (cur.attemptsCount > 1 || chapterStates?.[cid]?.isRevisionAssigned) cur.assignmentType = 'revision';
      rowsByCh.set(cid, cur);
    });
  });

  const rows = [...rowsByCh.values()].map((r) => {
    const overallAcc = r.totalQuestions > 0 ? Math.round((r.correctAnswers / r.totalQuestions) * 100) : r.latestAccuracy;
    const rule = classifyChapterAccuracy(r.latestAccuracy);
    return {
      ...r,
      testAccuracy: r.latestAccuracy,
      overallAccuracy: overallAcc,
      revisionRule: rule,
      revisionStatus: rule.tier,
      revisionLabel: rule.label
    };
  }).sort((a, b) => a.testAccuracy - b.testAccuracy || b.lastSubmittedAt - a.lastSubmittedAt);

  return {
    weekStartKey: monKey,
    weekEndKey: satKey,
    rows,
    below80: rows.filter((r) => r.revisionStatus === 'next_day_retry'),
    between80And89: rows.filter((r) => r.revisionStatus === 'sunday_revision'),
    above90: rows.filter((r) => r.revisionStatus === 'parent_control')
  };
}

function buildSundayRevisionPlan({ ledgerRows = [], repeatLowAccIds = [], parentSelectedIds = [] } = {}) {
  const repSet = new Set(Array.isArray(repeatLowAccIds) ? repeatLowAccIds : []);
  const parSet = new Set(Array.isArray(parentSelectedIds) ? parentSelectedIds : []);
  const byCh = new Map();

  (Array.isArray(ledgerRows) ? ledgerRows : []).forEach((r) => {
    if (!r || !r.chapterId) return;
    const acc = Number(r.testAccuracy ?? r.latestAccuracy ?? 100);
    const isParentPick = parSet.has(r.chapterId);
    const isRepeat = repSet.has(r.chapterId);
    if (acc >= 90 && !isParentPick && !isRepeat) return;
    let priorityRank = 4;
    let priorityLabel = 'Parent Selected';
    if (acc < 80) {
      priorityRank = 1;
      priorityLabel = 'Critical (<80%)';
    } else if (acc < 90) {
      priorityRank = 2;
      priorityLabel = 'Sunday Queue (80–89%)';
    } else if (isRepeat) {
      priorityRank = 3;
      priorityLabel = 'Repeated Low Acc';
    }
    byCh.set(r.chapterId, {
      ...r,
      priorityRank,
      priorityLabel
    });
  });

  const sorted = [...byCh.values()].sort((a, b) => a.priorityRank - b.priorityRank || (a.testAccuracy - b.testAccuracy));
  const count = sorted.length;
  const slots = [];
  let cursorMin = 10 * 60; // 10:00 AM Sunday start
  sorted.forEach((item) => {
    const mins = item.priorityRank === 1
      ? (count > 5 ? 30 : 40)
      : (item.priorityRank === 2 ? (count > 6 ? 20 : 30) : 25);
    const startH = String(Math.floor(cursorMin / 60)).padStart(2, '0');
    const startM = String(cursorMin % 60).padStart(2, '0');
    const endMin = Math.min(20 * 60, cursorMin + mins);
    const endH = String(Math.floor(endMin / 60)).padStart(2, '0');
    const endM = String(endMin % 60).padStart(2, '0');
    slots.push({
      ...item,
      allocatedMinutes: mins,
      start: `${startH}:${startM}`,
      end: `${endH}:${endM}`
    });
    cursorMin = endMin + 10; // 10m break
  });

  return {
    isRevisionOnly: true,
    allowNewChapters: false,
    totalChapters: slots.length,
    totalMinutes: slots.reduce((s, x) => s + x.allocatedMinutes, 0),
    slots
  };
}

module.exports = {
  DAILY_SEQUENCE_ORDER,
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
  classifyChapterAccuracy,
  evaluateSequentialTrackUnlock,
  buildVoiceAlertScript,
  getMondayDateKey,
  buildWeeklyMonSatChapterLedger,
  buildSundayRevisionPlan,
  getOrderedChaptersForTrack,
  getNextIncompleteTab,
  pickTrackMissionChapter,
  getChapterForGroupFromLists,
  getAlertStage,
  buildReminderMessage
};
