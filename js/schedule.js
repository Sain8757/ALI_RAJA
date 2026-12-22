/* =========================================================
   ALI RAJA | Daily timetable reminders
   ========================================================= */

(function (global) {
  'use strict';

  const SEEN_KEY = 'dailyTimetableSeen';
  const NAG_KEY = 'dailyTimetableNag';
  const WAKEUP_ACK_KEY = 'dailyWakeupAck';
  const TEMP_TEST_SEEN_KEY = 'tempAlertVerified_2026_12_16';
  const MISSION_LOCK_KEY = 'dailyMissionLock';
  const ALERT_PREFS_KEY = 'studentAlertPrefs';
  const PARENT_ALERT_SEEN_KEY = 'seenParentAlertIds';
  const PARENT_POLL_INTERVAL_MS = 20000;
  const REPEAT_NAG_MS = 5 * 60 * 1000;
  const REPEAT_WAKEUP_MS = 2 * 60 * 1000;
  const MAX_NAG_STAGE = 5;
  const MAX_WAKEUP_STAGE = 30;
  let userGestureSeen = false;
  let lastParentPollAt = 0;
  const handledParentAlertIds = new Set();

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

  let intervalId = null;
  let checking = false;

  function minutesOfDay(value) {
    const [hour, minute] = value.split(':').map(Number);
    return hour * 60 + minute;
  }

  function displayTime(value) {
    const [hour, minute] = value.split(':').map(Number);
    const period = hour >= 12 ? 'PM' : 'AM';
    const hour12 = hour % 12 || 12;
    return `${hour12}:${String(minute).padStart(2, '0')} ${period}`;
  }

  function addMinutesStr(timeStr, minsToAdd) {
    const total = Math.min(23 * 60 + 59, Math.max(0, minutesOfDay(timeStr) + minsToAdd));
    return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
  }

  function getConfiguredBlocks(now, config = null, forceDayType = null) {
    const isSunday = forceDayType === 'sunday' ? true : (forceDayType === 'weekday' ? false : now.getDay() === 0);
    const base = isSunday ? SUNDAY_BLOCKS : WEEKDAY_BLOCKS;
    if (!config || typeof config !== 'object') return base;
    const isT = (v) => typeof v === 'string' && /^([01]\d|2[0-3]):([0-5]\d)$/.test(v.trim());
    const isLegacyOld = (
      String(config.wakeupStart || '') === '08:00'
      && String(config.mathStart || '') === '13:15'
      && String(config.scienceStart || '') === '15:00'
      && String(config.socialStart || '') === '17:00'
      && String(config.englishStart || '') === '19:15'
    );
    const eff = isLegacyOld
      ? { ...config, wakeupStart: '07:30', mathStart: '14:15', scienceStart: '16:00', socialStart: '18:00', englishStart: '20:15' }
      : config;
    return base.map((b) => {
      if (b.id === 'wakeup' && isT(eff.wakeupStart)) {
        return { ...b, start: eff.wakeupStart.trim(), end: addMinutesStr(eff.wakeupStart.trim(), 120), detail: `Subah ${eff.wakeupStart.trim()} baj gaye — 10:00 AM class hai! Uth jaao Ali!` };
      }
      if (!isSunday && b.id === 'math' && isT(eff.mathStart)) return { ...b, start: eff.mathStart.trim(), end: addMinutesStr(eff.mathStart.trim(), 90) };
      if (!isSunday && b.id === 'science' && isT(eff.scienceStart)) return { ...b, start: eff.scienceStart.trim(), end: addMinutesStr(eff.scienceStart.trim(), 90) };
      if (!isSunday && b.id === 'social' && isT(eff.socialStart)) return { ...b, start: eff.socialStart.trim(), end: addMinutesStr(eff.socialStart.trim(), 90) };
      if (!isSunday && b.id === 'english' && isT(eff.englishStart)) return { ...b, start: eff.englishStart.trim(), end: addMinutesStr(eff.englishStart.trim(), 80) };
      return b;
    });
  }

  function getCurrentBlock(now, config = null) {
    const minute = now.getHours() * 60 + now.getMinutes();
    const blocks = getConfiguredBlocks(now, config);
    return blocks.find((block) => minute >= minutesOfDay(block.start) && minute < minutesOfDay(block.end)) || null;
  }

  function getDayNumber(now) {
    return Math.floor(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 86400000);
  }

  function getOrderedChaptersForTrack(subjects, trackKey) {
    const track = SYLLABUS_TRACKS.find((t) => t.key === trackKey);
    if (!track) return [];
    const byId = new Map((Array.isArray(subjects) ? subjects : []).map((s) => [s.id, s]));
    const orderedBooks = track.subjectIds
      .map((subId) => {
        const sub = byId.get(subId);
        if (!sub) return [];
        return [...(sub.chapters || [])]
          .sort((a, b) => (Number(a.order) || 0) - (Number(b.order) || 0))
          .map((ch) => ({
            ...ch,
            subjectId: sub.id,
            subjectName: sub.shortName || sub.name
          }));
      })
      .filter((list) => list.length > 0);

    // Systematic Book-by-Book order: finish Old NCERT before New NCERT; History -> Geography -> Civics -> Exploring Society
    const out = [];
    for (const list of orderedBooks) {
      for (const ch of list) out.push(ch);
    }
    return out;
  }

  function getNextIncompleteTab(stat, opts = {}) {
    if (opts && opts.strictStudyOrder) {
      const chState = opts.chState || null;
      const hasVideo = Boolean(
        stat?.videoDone ||
        chState?.videoDone ||
        chState?.videoDoneByParent ||
        (chState?.watchedVideos && Object.values(chState.watchedVideos).some(Boolean))
      );
      if (!hasVideo && !stat?.aiNotesDone) {
        return { tab: 'video', label: 'Chapter Video' };
      }
    }
    if (!stat) return { tab: 'notes', label: 'AI Notes' };
    if (!stat.aiNotesDone) return { tab: 'notes', label: 'AI Notes' };
    if (!stat.chapterTestDone) return { tab: 'test', label: 'Chapter Test' };
    if (!stat.revisionDone) return { tab: 'revision', label: 'Revision' };
    if (!stat.vocabDone) return { tab: 'vocab', label: 'Vocabulary' };
    if (!stat.dailyMcqDone) return { tab: 'daily_mcq', label: 'Daily MCQ' };
    return { tab: 'notes', label: 'Completed' };
  }

  function getMissingSectionLabels(stat) {
    if (!stat) return ['AI Notes', 'Chapter Test', 'Revision', 'Vocabulary', 'Daily MCQ'];
    const missing = [];
    if (!stat.aiNotesDone) missing.push('AI Notes');
    if (!stat.chapterTestDone) missing.push('Chapter Test');
    if (!stat.revisionDone) missing.push('Revision');
    if (!stat.vocabDone) missing.push('Vocabulary');
    if (!stat.dailyMcqDone) missing.push('Daily MCQ');
    return missing;
  }

  async function getDailyFourChapterMission(subjects, chapterStats = null, now = new Date(), opts = {}) {
    const [stats, settings, studyPlan, chapterStates, lockRaw] = await Promise.all([
      chapterStats ? Promise.resolve(chapterStats) : getChapterStats(),
      opts?.settings ? Promise.resolve(opts.settings) : global.ARStorage.getSettings().catch(() => ({})),
      opts?.studyPlan !== undefined ? Promise.resolve(opts.studyPlan) : (global.ARStorage.getStudyPlan ? global.ARStorage.getStudyPlan().catch(() => null) : Promise.resolve(null)),
      opts?.chapterStates ? Promise.resolve(opts.chapterStates) : (global.ARStorage.getAllChapterStates ? global.ARStorage.getAllChapterStates().catch(() => ({})) : Promise.resolve({})),
      global.ARStorage.getKV(MISSION_LOCK_KEY, {})
    ]);
    const dateKey = global.ARStorage.todayKey(now);
    const existingChapters = lockRaw && lockRaw.dateKey === dateKey && lockRaw.chapters && typeof lockRaw.chapters === 'object'
      ? lockRaw.chapters
      : {};
    const isSundayRevisionOnly = now.getDay() === 0;
    const priorityId = settings?.priorityChapterId ? String(settings.priorityChapterId).trim() : '';
    const planTargetIds = Array.isArray(studyPlan?.targetChapterIds) ? studyPlan.targetChapterIds : [];
    const excludedRaw = settings?.parentExcludedToday;
    const excludedTodaySet = new Set(
      excludedRaw && excludedRaw.dateKey === dateKey && Array.isArray(excludedRaw.chapterIds)
        ? excludedRaw.chapterIds
        : []
    );
    const strictOrderOn = Boolean(settings?.strictStudyOrder);
    const nextChapters = {};
    let lockChanged = lockRaw?.dateKey !== dateKey;

    const items = [];
    if (isSundayRevisionOnly) {
      // Sunday: Include ALL Mon-Sat revision chapters (<80% & 80-89.99%) + ALL Parent-assigned chapters!
      // NEVER add any new untouched syllabus chapter on Sunday.
      const seenSundayIds = new Set();
      const pushSundayChapter = (track, ch, overrideReason) => {
        if (!ch || seenSundayIds.has(ch.id) || excludedTodaySet.has(ch.id)) return;
        seenSundayIds.add(ch.id);
        const stat = stats[ch.id] || null;
        const chState = chapterStates?.[ch.id] || null;
        const completed = Boolean(stat && stat.isCompleted);
        const nextStep = getNextIncompleteTab(stat, { strictStudyOrder: strictOrderOn, chState });
        const missing = getMissingSectionLabels(stat);
        const ordered = getOrderedChaptersForTrack(subjects, track.key);
        const trackCompletedCount = ordered.filter((c) => Boolean(c && stats[c.id] && stats[c.id].isCompleted)).length;
        items.push({
          key: track.key,
          label: track.label,
          chapter: ch,
          stat,
          overrideReason,
          sectionsCompletedCount: stat ? stat.sectionsCompletedCount : 0,
          completed,
          nextTab: nextStep.tab,
          nextTabLabel: nextStep.label,
          missing,
          trackCompletedCount,
          trackTotalChapters: ordered.length,
          nextIncompleteChapter: null,
          nextIncompleteTab: null
        });
      };

      const chToTrack = new Map();
      for (const track of SYLLABUS_TRACKS) {
        const ordered = getOrderedChaptersForTrack(subjects, track.key);
        ordered.forEach((c) => chToTrack.set(c.id, { track, ch: c }));
      }
      // 1. Parent priority chapter
      if (priorityId && chToTrack.has(priorityId)) {
        const entry = chToTrack.get(priorityId);
        pushSundayChapter(entry.track, entry.ch, 'priority');
      }
      // 2. ALL Parent manually assigned chapters for today (1 to 25+)
      for (const tid of planTargetIds) {
        if (chToTrack.has(tid)) {
          const entry = chToTrack.get(tid);
          pushSundayChapter(entry.track, entry.ch, 'study_plan');
        }
      }
      // 3. ALL <80% chapters (critical revision)
      for (const track of SYLLABUS_TRACKS) {
        const ordered = getOrderedChaptersForTrack(subjects, track.key);
        ordered.forEach((c) => {
          const st = stats[c.id];
          if (st && st.attemptsCount > 0 && Number(st.accuracy) < 80) {
            pushSundayChapter(track, c, 'weak_retry');
          }
        });
      }
      // 4. ALL 80-89.99% chapters (Sunday revision queue)
      for (const track of SYLLABUS_TRACKS) {
        const ordered = getOrderedChaptersForTrack(subjects, track.key);
        ordered.forEach((c) => {
          const st = stats[c.id];
          const acc = st && st.attemptsCount > 0 ? Number(st.accuracy) : null;
          if (acc !== null && acc >= 80 && acc < 90) {
            pushSundayChapter(track, c, 'sunday_revision');
          }
        });
      }
    } else {
      for (const track of SYLLABUS_TRACKS) {
        const ordered = getOrderedChaptersForTrack(subjects, track.key);
        const isDone = (c) => Boolean(c && stats[c.id] && stats[c.id].isCompleted);
        const lockedId = existingChapters[track.key] || null;
        const trackOverrideRaw = settings?.parentTrackOverrides;
        const trackOverrideId = (trackOverrideRaw && trackOverrideRaw.dateKey === dateKey && trackOverrideRaw.tracks)
          ? String(trackOverrideRaw.tracks[track.key] || '').trim()
          : '';
        let chosen = null;
        let overrideReason = null;

        // 0. Parent explicitly swapped/changed this track's assigned chapter for today
        if (trackOverrideId && !excludedTodaySet.has(trackOverrideId)) {
          const ovCh = ordered.find((c) => c.id === trackOverrideId);
          if (ovCh) {
            chosen = ovCh;
            overrideReason = 'parent_override';
          }
        }
        // 1. Parent Pinned Priority Chapter overrides default slot (unless Parent excluded it today)
        if (!chosen && priorityId && !excludedTodaySet.has(priorityId)) {
          const priCh = ordered.find((c) => c.id === priorityId);
          if (priCh && !isDone(priCh)) {
            chosen = priCh;
            overrideReason = 'priority';
          }
        }
        // 2. Parent Today's Study Plan target chapter for this track
        if (!chosen && planTargetIds.length > 0) {
          for (const tid of planTargetIds) {
            if (excludedTodaySet.has(tid)) continue;
            const planCh = ordered.find((c) => c.id === tid);
            if (planCh && !isDone(planCh)) {
              chosen = planCh;
              overrideReason = 'study_plan';
              break;
            }
          }
        }
        // 3. Accuracy < 80% auto-retry weak chapter (compulsory revision queue)
        if (!chosen && !overrideReason) {
          const weakRetryCh = ordered.find((c) => {
            if (excludedTodaySet.has(c.id)) return false;
            const st = stats[c.id];
            if (!st) return false;
            const acc = st.attemptsCount > 0 ? Number(st.accuracy) : null;
            return acc !== null && acc < 80;
          });
          if (weakRetryCh) {
            chosen = weakRetryCh;
            overrideReason = 'weak_retry';
          }
        }
        // 4. Today's locked chapter
        if (!chosen && lockedId && !excludedTodaySet.has(lockedId)) {
          chosen = ordered.find((c) => c.id === lockedId) || null;
        }
        // 5. First incomplete chapter in Round-Robin interleaved queue
        if (!chosen) {
          chosen = ordered.find((c) => !isDone(c) && !excludedTodaySet.has(c.id)) || null;
        }
        if (!chosen) continue;

        nextChapters[track.key] = chosen.id;
        if (existingChapters[track.key] !== chosen.id) lockChanged = true;

        const stat = stats[chosen.id] || null;
        const chState = chapterStates?.[chosen.id] || null;
        const completed = Boolean(stat && stat.isCompleted);
        const nextStep = getNextIncompleteTab(stat, { strictStudyOrder: strictOrderOn, chState });
        const missing = getMissingSectionLabels(stat);
        const trackCompletedCount = ordered.filter((c) => isDone(c)).length;

        const nextIncompleteChapter = ordered.find((c) => c.id !== chosen.id && !isDone(c) && !excludedTodaySet.has(c.id)) || null;
        const nextIncompleteStat = nextIncompleteChapter ? (stats[nextIncompleteChapter.id] || null) : null;
        const nextIncompleteTab = nextIncompleteChapter
          ? getNextIncompleteTab(nextIncompleteStat, { strictStudyOrder: strictOrderOn, chState: chapterStates?.[nextIncompleteChapter.id] || null })
          : null;

        items.push({
          key: track.key,
          label: track.label,
          chapter: chosen,
          stat,
          overrideReason,
          sectionsCompletedCount: stat ? stat.sectionsCompletedCount : 0,
          completed,
          nextTab: nextStep.tab,
          nextTabLabel: nextStep.label,
          missing,
          trackCompletedCount,
          trackTotalChapters: ordered.length,
          nextIncompleteChapter,
          nextIncompleteTab
        });
      }
    }

    if (lockChanged && Object.keys(nextChapters).length > 0) {
      await global.ARStorage.setKV(MISSION_LOCK_KEY, { dateKey, chapters: nextChapters });
    }
    const parentLockedSet = new Set(Array.isArray(settings?.parentLockedChapters) ? settings.parentLockedChapters : []);
    const parentUnlockedSet = new Set(Array.isArray(settings?.parentUnlockedChapters) ? settings.parentUnlockedChapters : []);

    let prevDone = true;
    let prevLabel = '';
    let activeTrack = null;
    const sequencedItems = items.map((it, idx) => {
      const chId = it.chapter?.id || '';
      const lockedByParent = Boolean(chId && parentLockedSet.has(chId));
      const unlockedByParent = Boolean(chId && parentUnlockedSet.has(chId) && !lockedByParent);
      const seqUnlocked = isSundayRevisionOnly ? true : (idx === 0 ? true : prevDone);
      const unlocked = lockedByParent ? false : (unlockedByParent ? true : seqUnlocked);
      if (unlocked && !it.completed && !activeTrack) activeTrack = it;
      const out = {
        ...it,
        sequenceIndex: idx,
        assignmentType: it.overrideReason === 'weak_retry' || isSundayRevisionOnly ? 'revision' : 'original',
        unlocked,
        locked: !unlocked,
        lockedByParent,
        unlockedByParent,
        lockedByLabel: unlocked ? '' : (lockedByParent ? 'Parent Lock' : prevLabel)
      };
      prevDone = prevDone && Boolean(it.completed);
      prevLabel = it.label || it.key;
      return out;
    });

    const byKey = {};
    sequencedItems.forEach((it) => { byKey[it.key] = it; });
    const completedCount = sequencedItems.filter((it) => it.completed).length;
    return {
      dateKey,
      isSundayRevisionOnly,
      sequenceOrder: DAILY_SEQUENCE_ORDER,
      activeTrack,
      items: sequencedItems,
      byKey,
      completedCount,
      totalCount: sequencedItems.length,
      allCompleted: sequencedItems.length > 0 && completedCount >= sequencedItems.length
    };
  }

  function classifyChapterAccuracy(accuracy) {
    const num = Number(accuracy);
    if (!Number.isFinite(num)) {
      return { tier: 'pending', label: 'Test Pending', badgeClass: 'badge-neutral', autoAssignNextDay: false, sundayRevision: false, parentControl: false };
    }
    if (num >= 90) {
      return { tier: 'parent_control', label: 'Parent Control (≥90%)', badgeClass: 'badge-success', autoAssignNextDay: false, sundayRevision: false, parentControl: true };
    }
    if (num >= 80) {
      return { tier: 'sunday_revision', label: 'Sunday Revision (80–89%)', badgeClass: 'badge-warning', autoAssignNextDay: false, sundayRevision: true, parentControl: false };
    }
    return { tier: 'next_day_retry', label: 'Auto-Assign Next Day (<80%)', badgeClass: 'badge-danger', autoAssignNextDay: true, sundayRevision: true, parentControl: false };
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

  let lastVoiceEventAt = 0;
  async function announceVoiceEvent(eventType, ctx = {}, opts = {}) {
    const force = Boolean(opts.force);
    const nowMs = Date.now();
    const cooldownMs = Number(opts.cooldownMs || 45000);
    if (!force && nowMs - lastVoiceEventAt < cooldownMs) return false;
    const prefs = await getAlertPrefs();
    if (!force && prefs && prefs.voiceEnabled === false) return false;
    const text = buildVoiceAlertScript(eventType, ctx);
    lastVoiceEventAt = nowMs;
    speakScheduleLine(text);
    return text;
  }

  function isChapterLockedByDailySequence(chapterId, subjects, dailyMission, settings = null) {
    if (!chapterId) return { locked: false };
    const parentLockedSet = new Set(Array.isArray(settings?.parentLockedChapters) ? settings.parentLockedChapters : []);
    const parentUnlockedSet = new Set(Array.isArray(settings?.parentUnlockedChapters) ? settings.parentUnlockedChapters : []);
    if (parentLockedSet.has(chapterId)) {
      return {
        locked: true,
        lockedByParent: true,
        trackItem: null,
        lockedByLabel: 'Parent Lock',
        message: 'Parent ne is chapter ko lock kiya hai. Unlock karne ke liye Parent se kahein.'
      };
    }
    if (parentUnlockedSet.has(chapterId)) {
      return { locked: false, unlockedByParent: true };
    }
    if (!dailyMission || dailyMission.isSundayRevisionOnly) return { locked: false };
    // ONLY lock a chapter if it is actually one of today's assigned daily chapters AND its turn hasn't come yet.
    // All other (unassigned) chapters remain completely unlocked!
    const assignedItem = (Array.isArray(dailyMission.items) ? dailyMission.items : [])
      .find((it) => it && it.chapter && it.chapter.id === chapterId);
    if (!assignedItem || assignedItem.unlocked) return { locked: false, trackItem: assignedItem || null };
    return {
      locked: true,
      trackItem: assignedItem,
      lockedByLabel: assignedItem.lockedByLabel || 'previous subject',
      message: buildVoiceAlertScript('sequence_locked', { label: assignedItem.label, lockedByLabel: assignedItem.lockedByLabel })
    };
  }

  async function getTodayPlan(subjects, now = new Date(), chapterStats = null) {
    const mission = await getDailyFourChapterMission(subjects, chapterStats, now);
    return {
      math: mission.byKey.math?.chapter || null,
      science: mission.byKey.science?.chapter || null,
      social: mission.byKey.social?.chapter || null,
      english: mission.byKey.english?.chapter || null,
      mission
    };
  }

  async function getChapterStats() {
    const [subjects, questions, attempts, mockExams, mistakes, chapterStates, chapterTests, dailyChapterExams] = await Promise.all([
      global.ARStorage.getSubjects(),
      global.ARStorage.getQuestions(),
      global.ARStorage.getAllAttempts(),
      global.ARStorage.getAllMockResults(),
      global.ARStorage.getAllMistakes(),
      global.ARStorage.getAllChapterStates(),
      global.ARStorage.getChapterTestResults(),
      global.ARStorage.getDailyChapterExamResults()
    ]);
    return global.ARAnalytics.buildChapterAndSubjectStats({
      subjects, questions, attempts, mockExams, mistakes, chapterStates, chapterTests, dailyChapterExams
    }).chapterStats;
  }

  function statusFor(chapter, chapterStats) {
    if (!chapter) return 'Chapter not available';
    const stat = chapterStats[chapter.id];
    if (!stat) return 'Not completed yet (0/5 sections)';
    return stat.isCompleted ? 'Completed (5/5 sections)' : `Not completed yet (${stat.sectionsCompletedCount}/5 sections)`;
  }

  function buildDailyStatus(plan, chapterStats) {
    return [
      ['Maths', plan.math],
      ['Science', plan.science],
      ['Social Science', plan.social],
      ['English', plan.english]
    ].filter(([, chapter]) => chapter).map(([label, chapter]) => ({
      label,
      chapter,
      status: statusFor(chapter, chapterStats),
      completed: Boolean(chapterStats[chapter.id] && chapterStats[chapter.id].isCompleted)
    }));
  }

  async function getAlertPrefs() {
    const prefs = await global.ARStorage.getKV(ALERT_PREFS_KEY, {});
    return {
      voiceEnabled: prefs && typeof prefs.voiceEnabled === 'boolean' ? prefs.voiceEnabled : true
    };
  }

  async function setVoiceAlertsEnabled(enabled) {
    const prefs = await getAlertPrefs();
    const next = { ...prefs, voiceEnabled: Boolean(enabled) };
    await global.ARStorage.setKV(ALERT_PREFS_KEY, next);
    return next;
  }

  function isPushSupported() {
    return typeof window !== 'undefined' &&
      'serviceWorker' in navigator &&
      'PushManager' in window &&
      'Notification' in window;
  }

  function urlBase64ToUint8Array(base64String) {
    const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
    const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
    const rawData = window.atob(base64);
    const outputArray = new Uint8Array(rawData.length);
    for (let i = 0; i < rawData.length; i++) {
      outputArray[i] = rawData.charCodeAt(i);
    }
    return outputArray;
  }

  async function getPushAlertState() {
    const supported = isPushSupported();
    const permission = typeof Notification !== 'undefined' ? Notification.permission : 'unsupported';
    let subscribed = false;
    if (supported && permission === 'granted') {
      try {
        const reg = await navigator.serviceWorker.ready;
        const sub = await reg.pushManager.getSubscription();
        subscribed = Boolean(sub);
      } catch (_err) {
        subscribed = false;
      }
    }
    return { supported, permission, subscribed };
  }

  async function enablePushAlerts() {
    if (!isPushSupported()) {
      throw new Error('Is browser par Web Push supported nahi hai. iPad par Home Screen par Add karke open karein.');
    }
    const perm = Notification.permission === 'granted'
      ? 'granted'
      : await Notification.requestPermission();
    if (perm !== 'granted') {
      throw new Error('Notification permission allow nahi ki gayi. iPad Settings > Notifications mein allow karein.');
    }
    const reg = await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    if (!sub) {
      const { publicKey } = await global.ARApi.getVapidPublicKey();
      if (!publicKey) throw new Error('Server VAPID key missing.');
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(publicKey)
      });
    }
    const payload = typeof sub.toJSON === 'function' ? sub.toJSON() : JSON.parse(JSON.stringify(sub));
    const res = await global.ARApi.subscribePush(payload);
    return res;
  }

  async function disablePushAlerts() {
    if (!isPushSupported()) return { ok: true };
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.getSubscription();
    if (sub) {
      const endpoint = sub.endpoint;
      await sub.unsubscribe().catch(() => {});
      await global.ARApi.unsubscribePush(endpoint).catch(() => {});
    }
    return { ok: true };
  }

  function speakScheduleLine(text) {
    if (!text || !global.ARSpeech || !global.ARSpeech.isSupported()) return false;
    try {
      return global.ARSpeech.speak(text, 'hi-IN', 0.96, { voiceName: 'Aoede' });
    } catch (_err) {
      return false;
    }
  }

  function buildVoiceLine(block, chapter, stage, opts = {}) {
    const label = block.chapterGroup === 'math' ? 'गणित' : (block.chapterGroup === 'science' ? 'विज्ञान' : (block.chapterGroup === 'social' ? 'सामाजिक विज्ञान' : (block.chapterGroup === 'english' ? 'अंग्रेजी' : block.title)));
    const sectionsDone = Number(opts.sectionsDone) || 0;
    if (block.kind === 'day-review') {
      const done = Number(opts.dailyDoneCount) || 0;
      const pending = Array.isArray(opts.pendingLabels) && opts.pendingLabels.length > 0
        ? opts.pendingLabels.join(' और ')
        : 'बचे हुए विषय';
      if (done >= 4) {
        return 'शाबाश अली! आज के पूरे चार में से चार चैप्टर कम्प्लीट हो गए हैं!';
      }
      return `अली, आज अभी चार में से ${done} चैप्टर पूरे हुए हैं! ${pending} बचा है, सोने से पहले चारों चैप्टर ख़त्म कर लो!`;
    }
    if (sectionsDone > 0 && sectionsDone < 5 && chapter) {
      return `अली, ${chapter.title} में अभी पांच में से ${sectionsDone} सेक्शन हुए हैं। बचे हुए सेक्शन ख़त्म करके चैप्टर पूरा करो!`;
    }
    if (stage <= 0) {
      if (chapter) return `अली, ${label} का टाइम हो गया है! आज का चैप्टर ${chapter.title} खोलो और पाँचों सेक्शन पूरा करो।`;
      return `अली, ${label} का टाइम हो गया है! पढ़ाई शुरू कर लो।`;
    }
    if (chapter) return `कर लो भाई! ${label} का चैप्टर ${chapter.title} अभी तक शुरू नहीं किया, टाइम निकल रहा है!`;
    return `कर लो भाई! ${label} अभी तक शुरू नहीं किया, जल्दी शुरू करो!`;
  }

  async function maybeShowLocalNotification(title, body, targetUrl) {
    if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
    try {
      if ('serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.ready;
        if (reg && typeof reg.showNotification === 'function') {
          await reg.showNotification(title, {
            body,
            icon: './assets/icon-192.png',
            badge: './assets/icon-192.png',
            tag: 'aliraja-timetable-nag',
            renotify: true,
            data: { url: targetUrl || './' }
          });
          return;
        }
      }
      new Notification(title, { body, icon: './assets/icon-192.png' });
    } catch (_err) {}
  }

  function speakParentAlert(alert) {
    if (!alert || !alert.body) return false;
    const rawTitle = String(alert.title || '').trim();
    const cleanBody = String(alert.body || '').trim();
    const isDefaultTitle = !rawTitle || /parent\s*(reminder|alert|message)/i.test(rawTitle) || /ali raja/i.test(rawTitle);
    const spoken = isDefaultTitle
      ? `अली, पेरेंट्स का मैसेज आया है: ${cleanBody}`
      : `अली, पेरेंट्स का मैसेज आया है: ${rawTitle}. ${cleanBody}`;
    return speakScheduleLine(spoken);
  }

  function removeParentAlertBanner() {
    document.getElementById('parent-alert-banner')?.remove();
  }

  function acknowledgeParentAlertDelivery(alert) {
    removeParentAlertBanner();
    if (global.ARSpeech) global.ARSpeech.stop();
    if (alert && alert.alertId && navigator.onLine && global.ARApi?.acknowledgeParentAlert) {
      global.ARApi.acknowledgeParentAlert(alert.alertId).catch(() => {});
    }
  }

  function renderParentAlertBanner(alert) {
    if (!alert || !alert.body) return;
    const main = document.getElementById('main-content');
    const host = main?.parentNode || document.body;
    if (!host) return;

    removeParentAlertBanner();
    const esc = global.ARAnalytics.escapeHtml;
    const banner = document.createElement('section');
    banner.id = 'parent-alert-banner';
    banner.className = 'parent-alert-banner';
    banner.setAttribute('role', 'alert');
    const timeLabel = alert.createdAt
      ? new Date(alert.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      : 'Just now';

    banner.innerHTML = `
      <div style="flex:1;min-width:210px;">
        <div class="row-wrap" style="gap:6px;align-items:center;">
          <span class="badge" style="background:rgba(255,255,255,0.2);color:#ffffff;">Parent Notification</span>
          <span style="font-size:0.74rem;color:rgba(224,242,254,0.88);">${esc(timeLabel)}</span>
        </div>
        <div class="parent-alert-banner-title">${esc(alert.title || 'Parent Reminder — ALI RAJA')}</div>
        <div class="parent-alert-banner-body">${esc(alert.body)}</div>
      </div>
      <div class="row-wrap" style="gap:6px;align-items:center;">
        <button type="button" class="btn btn-sky btn-sm" id="pab-speak-btn">🔊 Dobara Suno</button>
        <button type="button" class="btn btn-primary btn-sm" id="pab-ack-btn" style="background:#ffffff;color:#0b1e3b;border-color:#ffffff;">✓ Padh Liya</button>
      </div>
    `;

    if (main && main.parentNode) {
      main.parentNode.insertBefore(banner, main);
    } else {
      host.prepend(banner);
    }

    banner.querySelector('#pab-speak-btn')?.addEventListener('click', () => {
      userGestureSeen = true;
      speakParentAlert(alert);
    });
    banner.querySelector('#pab-ack-btn')?.addEventListener('click', () => {
      userGestureSeen = true;
      acknowledgeParentAlertDelivery(alert);
    });
  }

  async function deliverParentAlert(alert, opts = {}) {
    if (!alert || !alert.body) return;
    if (!global.ARAuth || !global.ARAuth.isStudent()) return;
    const alertId = String(alert.alertId || `${alert.title || ''}:${alert.body}`).slice(0, 120);
    if (!opts.force && handledParentAlertIds.has(alertId)) return;

    const storedSeen = await global.ARStorage.getKV(PARENT_ALERT_SEEN_KEY, []);
    const seenList = Array.isArray(storedSeen) ? storedSeen : [];
    if (!opts.force && seenList.includes(alertId)) {
      handledParentAlertIds.add(alertId);
      return;
    }

    handledParentAlertIds.add(alertId);
    const nextSeen = [...seenList.filter((id) => id !== alertId), alertId].slice(-25);
    await global.ARStorage.setKV(PARENT_ALERT_SEEN_KEY, nextSeen);

    renderParentAlertBanner(alert);

    if (!opts.fromSwPush) {
      maybeShowLocalNotification(alert.title || 'Parent Reminder — ALI RAJA', alert.body, './');
    }

    const prefs = await getAlertPrefs();
    if (prefs.voiceEnabled !== false) {
      speakParentAlert(alert);
    }

    const dialog = document.getElementById('app-dialog');
    const activeExam = await global.ARStorage.getActiveExam();
    const inActiveExam = Boolean(activeExam && activeExam.questions && activeExam.questions.length > 0);
    if (!inActiveExam && (!dialog || !dialog.open)) {
      const esc = global.ARAnalytics.escapeHtml;
      const bodyHtml = `
        <div class="notice-banner is-info" style="margin-bottom:10px;">
          <div><strong>${esc(alert.title || 'Parent Reminder — ALI RAJA')}</strong></div>
        </div>
        <p style="font-size:1.05rem;font-weight:700;color:var(--navy-900);line-height:1.45;margin:0;">
          ${esc(alert.body)}
        </p>
      `;
      global.ARApp.openCustomDialog(
        'Parent Message — Notification',
        bodyHtml,
        [
          { label: '🔊 Bol ke Sunao', className: 'btn btn-sky', id: 'parent-alert-speak-btn' },
          { label: '✓ Ok, Padh Liya', className: 'btn btn-primary', id: 'parent-alert-ack-btn' }
        ]
      );
      document.getElementById('parent-alert-speak-btn')?.addEventListener('click', () => {
        userGestureSeen = true;
        speakParentAlert(alert);
      });
      document.getElementById('parent-alert-ack-btn')?.addEventListener('click', () => {
        userGestureSeen = true;
        global.ARApp.closeDialog();
        acknowledgeParentAlertDelivery(alert);
      });
    }
  }

  async function checkParentAlert(force = false) {
    if (!navigator.onLine || !global.ARAuth || !global.ARAuth.isStudent()) return;
    if (!global.ARApi || !global.ARApi.fetchLatestParentAlert) return;
    const nowMs = Date.now();
    if (!force && (nowMs - lastParentPollAt) < PARENT_POLL_INTERVAL_MS) return;
    lastParentPollAt = nowMs;
    try {
      const res = await global.ARApi.fetchLatestParentAlert();
      const alert = res && res.alert;
      if (alert && alert.body && !alert.acknowledgedAt) {
        await deliverParentAlert(alert);
      }
    } catch (_err) {}
  }

  function slotStartMs(now, startStr) {
    const [h, m] = String(startStr || '0:0').split(':').map(Number);
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate(), h, m, 0, 0);
    return d.getTime();
  }

  async function getNagState(dateKey) {
    const raw = await global.ARStorage.getKV(NAG_KEY, {});
    if (raw && raw.dateKey === dateKey && raw.slots && typeof raw.slots === 'object') {
      return raw;
    }
    return { dateKey, slots: {} };
  }

  async function recordSlotNag(dateKey, slotId, stage) {
    const state = await getNagState(dateKey);
    state.slots[slotId] = { lastAlertAt: Date.now(), stage };
    await global.ARStorage.setKV(NAG_KEY, state);
  }

  function slotAlreadySeen(seen, dateKey, slotId) {
    return seen.dateKey === dateKey && Array.isArray(seen.slotIds) && seen.slotIds.includes(slotId);
  }

  async function markSlotSeen(dateKey, slotId) {
    const seen = await global.ARStorage.getKV(SEEN_KEY, {});
    const next = seen.dateKey === dateKey && Array.isArray(seen.slotIds)
      ? seen
      : { dateKey, slotIds: [] };
    if (!next.slotIds.includes(slotId)) next.slotIds.push(slotId);
    await global.ARStorage.setKV(SEEN_KEY, next);
  }

  function getLiveScheduleSummary(now = new Date(), timetableConfig = null) {
    const isSunday = now.getDay() === 0;
    const blocks = getConfiguredBlocks(now, timetableConfig);
    const minute = now.getHours() * 60 + now.getMinutes();
    const activeIdx = blocks.findIndex((b) => minute >= minutesOfDay(b.start) && minute < minutesOfDay(b.end));
    const currentBlock = activeIdx >= 0 ? blocks[activeIdx] : null;
    let nextBlock = null;
    if (activeIdx >= 0 && activeIdx + 1 < blocks.length) {
      nextBlock = blocks[activeIdx + 1];
    } else if (activeIdx < 0) {
      nextBlock = blocks.find((b) => minutesOfDay(b.start) > minute) || blocks[0] || null;
    }
    const minutesLeft = currentBlock ? Math.max(0, minutesOfDay(currentBlock.end) - minute) : 0;
    return {
      isSunday,
      dayLabel: isSunday ? 'Sunday Revision Plan' : 'Mon–Sat Study Plan',
      currentBlock,
      nextBlock,
      minutesLeft,
      blocks
    };
  }

  function renderScheduleBlockRows(blocks, currentBlockId, showActions) {
    const esc = global.ARAnalytics.escapeHtml;
    return blocks.map((b) => {
      const isNow = b.id === currentBlockId;
      const isBreak = b.kind === 'break' || b.kind === 'class' || b.kind === 'wakeup';
      let badgeText = b.kind === 'break' ? 'Break' : (b.kind === 'class' ? 'School / Class' : (b.kind === 'wakeup' ? 'Wake-Up Alarm' : 'Study'));
      if (b.kind === 'mcq') badgeText = 'Timed MCQ';
      if (b.kind === 'revision') badgeText = 'Revision';
      if (b.kind === 'day-review') badgeText = '4/4 Gate';
      if (b.kind === 'route') badgeText = 'Weekly Task';
      return `
        <div class="tt-row ${isNow ? 'is-now' : ''} ${b.kind === 'break' ? 'is-break' : ''}">
          <div class="tt-time">${displayTime(b.start)} – ${displayTime(b.end)}</div>
          <div class="tt-main">
            <div class="row-wrap" style="gap:8px;align-items:center;">
              <strong style="color:var(--navy-900);">${esc(b.title)}</strong>
              ${isNow ? '<span class="badge badge-success">LIVE NOW</span>' : `<span class="badge badge-neutral">${badgeText}</span>`}
            </div>
            ${b.detail ? `<div class="small-note">${esc(b.detail)}</div>` : ''}
          </div>
          ${showActions && !isBreak ? `
            <button type="button" class="btn ${isNow ? 'btn-primary' : 'btn-secondary'} btn-sm" data-tt-open="${esc(b.id)}">Open &rarr;</button>
          ` : ''}
        </div>
      `;
    }).join('');
  }

  async function openTimetable() {
    const now = new Date();
    const settings = await global.ARStorage.getSettings().catch(() => ({}));
    const timetableConfig = settings?.timetableConfig || null;
    const weekdayBlocks = getConfiguredBlocks(now, timetableConfig, 'weekday');
    const sundayBlocks = getConfiguredBlocks(now, timetableConfig, 'sunday');
    const summary = getLiveScheduleSummary(now, timetableConfig);
    const currentId = summary.currentBlock?.id || null;
    let activeTab = summary.isSunday ? 'sunday' : 'weekday';

    const bodyHtml = `
      <div class="tt-live-banner">
        <div>
          <div class="small-note" style="color:var(--sky-200);">Right Now (${now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})</div>
          <strong style="font-size:1.05rem;color:#fff;">
            ${summary.currentBlock ? `${global.ARAnalytics.escapeHtml(summary.currentBlock.title)} (${summary.minutesLeft}m left)` : 'Free / Morning Prep Window'}
          </strong>
        </div>
        ${summary.nextBlock ? `<span class="badge badge-sky">Next: ${displayTime(summary.nextBlock.start)} • ${global.ARAnalytics.escapeHtml(summary.nextBlock.title)}</span>` : ''}
      </div>
      <div id="tt-today-subjects" class="tt-today-strip" style="margin:12px 0;">
        <span class="small-note">Loading today&rsquo;s chapter focus...</span>
      </div>
      <div class="card card-compact card-sky" id="tt-alert-bar" style="margin-bottom:12px;">
        <div class="row-wrap" style="justify-content:space-between;gap:8px;align-items:center;">
          <div class="small-note" id="tt-alert-status" style="margin:0;">
            Checking Voice &amp; iPad alert status...
          </div>
          <div class="row-wrap" style="gap:6px;">
            <button type="button" class="btn btn-sky btn-sm" id="tt-wakeup-test">⏰ Test Wake-Up</button>
            <button type="button" class="btn btn-secondary btn-sm" id="tt-voice-toggle">Voice: ON</button>
            <button type="button" class="btn btn-primary btn-sm" id="tt-push-btn">Enable iPad Alerts</button>
          </div>
        </div>
      </div>
      <div class="tt-tabs" role="tablist">
        <button type="button" class="filter-chip ${activeTab === 'weekday' ? 'active' : ''}" data-tt-tab="weekday">Mon–Sat Plan</button>
        <button type="button" class="filter-chip ${activeTab === 'sunday' ? 'active' : ''}" data-tt-tab="sunday">Sunday Plan</button>
        <button type="button" class="filter-chip" data-tt-tab="image">Original Image</button>
      </div>
      <div id="tt-tab-content" class="tt-list-scroll" style="margin-top:12px;">
        ${renderScheduleBlockRows(activeTab === 'sunday' ? sundayBlocks : weekdayBlocks, activeTab === (summary.isSunday ? 'sunday' : 'weekday') ? currentId : null, true)}
      </div>
    `;

    const body = global.ARApp.openCustomDialog(
      'Interactive Study Timetable',
      bodyHtml,
      [{ label: 'Close', className: 'btn btn-primary', close: true }]
    );

    const contentEl = body.querySelector('#tt-tab-content');
    const stripEl = body.querySelector('#tt-today-subjects');

    async function handleOpenBlock(blockId) {
      const all = [...weekdayBlocks, ...sundayBlocks];
      const block = all.find((b) => b.id === blockId);
      if (!block) return;
      const [subjects, stats] = await Promise.all([global.ARStorage.getSubjects(), getChapterStats()]);
      const plan = await getTodayPlan(subjects, new Date(), stats);
      global.ARApp.closeDialog();
      if (block.kind === 'chapter' && plan[block.chapterGroup]) {
        const trackItem = plan.mission?.byKey?.[block.chapterGroup];
        const ch = (trackItem?.completed && trackItem?.nextIncompleteChapter)
          ? trackItem.nextIncompleteChapter
          : plan[block.chapterGroup];
        const nextStep = (trackItem?.completed && trackItem?.nextIncompleteTab)
          ? trackItem.nextIncompleteTab
          : (trackItem ? { tab: trackItem.nextTab } : getNextIncompleteTab(stats[ch.id]));
        global.ARApp.navigate('chapter', { chapterId: ch.id, tab: nextStep.tab });
      } else if (block.kind === 'mcq') {
        const ch = plan.math || plan.science || plan.social || plan.english;
        if (ch) global.ARApp.navigate('chapter', { chapterId: ch.id, tab: 'test' });
      } else if (block.kind === 'revision' || block.kind === 'day-review') {
        const pendingItem = plan.mission?.items?.find((it) => !it.completed);
        const ch = pendingItem?.chapter || plan.english || plan.science || plan.math;
        const tab = pendingItem ? pendingItem.nextTab : 'revision';
        if (ch) global.ARApp.navigate('chapter', { chapterId: ch.id, tab });
      } else if (block.kind === 'route' && block.route) {
        global.ARApp.navigate(block.route);
      }
    }

    function wireBlockButtons() {
      contentEl.querySelectorAll('[data-tt-open]').forEach((btn) => {
        btn.addEventListener('click', () => handleOpenBlock(btn.getAttribute('data-tt-open')));
      });
    }
    wireBlockButtons();

    (async () => {
      const statusEl = body.querySelector('#tt-alert-status');
      const voiceBtn = body.querySelector('#tt-voice-toggle');
      const pushBtn = body.querySelector('#tt-push-btn');
      const wakeupTestBtn = body.querySelector('#tt-wakeup-test');
      wakeupTestBtn?.addEventListener('click', () => {
        global.ARApp.closeDialog();
        triggerTestWakeupAlert();
      });
      const prefs = await getAlertPrefs();
      if (voiceBtn) {
        voiceBtn.textContent = prefs.voiceEnabled ? '🔊 Voice: ON' : '🔇 Voice: OFF';
        voiceBtn.addEventListener('click', async () => {
          userGestureSeen = true;
          const cur = await getAlertPrefs();
          const next = await setVoiceAlertsEnabled(!cur.voiceEnabled);
          voiceBtn.textContent = next.voiceEnabled ? '🔊 Voice: ON' : '🔇 Voice: OFF';
          if (next.voiceEnabled) {
            speakScheduleLine('अली, वॉइस स्टडी अलर्ट चालू हो गए हैं! समय पर चैप्टर खोल लेना।');
          } else if (global.ARSpeech) {
            global.ARSpeech.stop();
          }
        });
      }
      const pushState = await getPushAlertState();
      if (statusEl && pushBtn) {
        if (!pushState.supported) {
          statusEl.textContent = 'iPad par background alerts ke liye Share → Add to Home Screen karke app kholein.';
          pushBtn.disabled = true;
        } else if (pushState.subscribed) {
          statusEl.textContent = '✓ iPad Background Study Alerts ON hain (chapter na kholne par repeat alert milega).';
          pushBtn.textContent = 'Test Alert';
          pushBtn.className = 'btn btn-secondary btn-sm';
          pushBtn.addEventListener('click', async () => {
            userGestureSeen = true;
            speakScheduleLine('कर लो भाई! टेस्ट स्टडी अलर्ट बिल्कुल सही काम कर रहा है।');
            try {
              await global.ARApi.sendTestPush();
              global.ARApp.showToast('Test iPad Push Notification bhej diya gaya!', 'success');
            } catch (err) {
              global.ARApp.showToast(err.message || 'Push test failed.', 'warning');
            }
          });
        } else {
          statusEl.textContent = 'Background Alerts OFF hain — iPad par reminders paane ke liye Enable karein.';
          pushBtn.addEventListener('click', async () => {
            userGestureSeen = true;
            pushBtn.disabled = true;
            pushBtn.textContent = 'Enabling...';
            try {
              await enablePushAlerts();
              speakScheduleLine('अली, अब टाइमटेबल के हिसाब से अलर्ट मिलेंगे!');
              global.ARApp.showToast('iPad Study Alerts enabled!', 'success');
              global.ARApp.closeDialog();
              openTimetable();
            } catch (err) {
              pushBtn.disabled = false;
              pushBtn.textContent = 'Enable iPad Alerts';
              global.ARApp.showToast(err.message || 'Could not enable alerts.', 'warning');
            }
          });
        }
      }
    })();

    body.querySelectorAll('[data-tt-tab]').forEach((tabBtn) => {
      tabBtn.addEventListener('click', () => {
        activeTab = tabBtn.getAttribute('data-tt-tab');
        body.querySelectorAll('[data-tt-tab]').forEach((b) => b.classList.toggle('active', b === tabBtn));
        if (activeTab === 'image') {
          contentEl.innerHTML = '<img src="assets/daily-timetable.png" alt="Daily JMI study timetable" style="width:100%;height:auto;max-height:58vh;object-fit:contain;border-radius:8px;">';
        } else if (activeTab === 'sunday') {
          contentEl.innerHTML = renderScheduleBlockRows(sundayBlocks, summary.isSunday ? currentId : null, true);
          wireBlockButtons();
        } else {
          contentEl.innerHTML = renderScheduleBlockRows(weekdayBlocks, !summary.isSunday ? currentId : null, true);
          wireBlockButtons();
        }
      });
    });

    // Populate today's 4 sequential daily mission subject chips
    Promise.all([global.ARStorage.getSubjects(), getChapterStats()]).then(([subjects, stats]) => {
      if (!stripEl || !document.body.contains(stripEl)) return;
      getTodayPlan(subjects, now, stats).then((plan) => {
        const items = plan.mission?.items || [];
        const esc = global.ARAnalytics.escapeHtml;
        stripEl.innerHTML = items.map((item) => `
          <div class="stack" style="gap:4px;">
            <button type="button" class="tt-subject-pill ${item.completed ? 'is-done' : ''}" data-tt-ch="${esc(item.chapter?.id || '')}" data-tt-tab="${esc(item.nextTab || 'notes')}">
              <span>${esc(item.label)}: ${esc(item.chapter?.title || '—')}${item.overrideReason === 'priority' ? ' ★ Priority' : (item.overrideReason === 'study_plan' ? ' • Plan' : '')}</span>
              <strong>${item.completed ? '✓ 5/5 Done' : `${item.sectionsCompletedCount}/5 • ${esc(item.nextTabLabel)}`}</strong>
            </button>
            ${item.completed && item.nextIncompleteChapter ? `
              <button type="button" class="btn btn-sky btn-sm" style="width:100%;font-size:0.74rem;padding:4px 8px;" data-tt-ch="${esc(item.nextIncompleteChapter.id)}" data-tt-tab="${esc(item.nextIncompleteTab?.tab || 'notes')}">
                Next: ${esc(item.nextIncompleteChapter.title)} &rarr;
              </button>
            ` : ''}
          </div>
        `).join('');
        stripEl.querySelectorAll('[data-tt-ch]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const cid = btn.getAttribute('data-tt-ch');
            const tab = btn.getAttribute('data-tt-tab') || 'notes';
            if (!cid) return;
            global.ARApp.closeDialog();
            global.ARApp.navigate('chapter', { chapterId: cid, tab });
          });
        });
      });
    }).catch(() => {});
  }

  function playWakeupChime() {
    try {
      const Ctx = global.AudioContext || global.webkitAudioContext;
      if (!Ctx) return;
      const ctx = new Ctx();
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = freq;
        const startAt = ctx.currentTime + idx * 0.16;
        gain.gain.setValueAtTime(0.001, startAt);
        gain.gain.exponentialRampToValueAtTime(0.18, startAt + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.001, startAt + 0.35);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(startAt);
        osc.stop(startAt + 0.36);
      });
    } catch (_err) {}
  }

  async function showWakeupModal({ stage = 0, isTempDemo = false, dateKey = '' } = {}) {
    const title = isTempDemo
      ? '🔔 Temporary Test Alert — System Working ✓'
      : (stage > 0 ? `⏰ Ali Uth Jaao! (Reminder #${stage + 1})` : '⏰ Good Morning Ali! Uth Jaao!');
    const voiceLine = isTempDemo
      ? 'अस्सलामु अलैकुम अली! यह टेस्ट अलर्ट है। आपका सुबह आठ बजे का वेकअप अलार्म और टाइमटेबल वॉइस सिस्टम बिल्कुल सही काम कर रहा है!'
      : (stage <= 0
        ? 'गुड मॉर्निंग अली! सुबह के आठ बज गए हैं, क्लास का टाइम हो गया है। जल्दी उठ जाओ और तैयार हो जाओ!'
        : 'अली उठ जाओ भाई! क्लास का टाइम हो गया है, जब तक तुम उठोगे नहीं मैं याद दिलाता रहूँगा। जल्दी उठ जाओ!');

    const bodyHtml = isTempDemo
      ? `
        <div class="notice-banner is-success" style="margin-bottom:10px;">
          <div><strong>Live Verification Alert:</strong> Aapki AR app par Wake-Up Alarm + Hindi Voice + Timetable Alerts active hain!</div>
        </div>
        <p>Roj subah <strong>7:30 AM</strong> par app isi tarah bolkar uthayegi jab tak Ali <strong>&ldquo;Haan, Main Uth Gaya ✓&rdquo;</strong> na dabaye.</p>
      `
      : `
        <div class="notice-banner is-warning" style="margin-bottom:10px;">
          <div><strong>10:00 AM Class ka Din Hai!</strong> Jab tak aap <strong>&ldquo;Haan, Main Uth Gaya ✓&rdquo;</strong> nahi dabayenge, har 2 minute mein alarm dobara bajega.</div>
        </div>
        <p class="schedule-slot-time">07:30 AM &ndash; 09:30 AM &bull; Morning Wake-Up &amp; Class Prep</p>
        <p>Good morning Ali! Jaldi uth jaao, fresh ho jaao aur 10:00 AM class ke liye ready ho jaao.</p>
      `;

    const ackLabel = isTempDemo ? 'Test OK / Samajh Gaya ✓' : 'Haan, Main Uth Gaya ✓';
    const buttons = [];
    if (!isTempDemo) {
      buttons.push({ label: '2 min baad dobara bolna', className: 'btn btn-secondary', close: true });
    }
    buttons.push({ label: '🔊 Bol ke Sunao', className: 'btn btn-sky', id: 'wakeup-speak-btn' });
    buttons.push({ label: ackLabel, className: 'btn btn-primary', id: 'wakeup-ack-btn' });

    global.ARApp.openCustomDialog(title, bodyHtml, buttons);

    playWakeupChime();
    const prefs = await getAlertPrefs();
    if (prefs.voiceEnabled) {
      speakScheduleLine(voiceLine);
    }

    document.getElementById('wakeup-speak-btn')?.addEventListener('click', () => {
      userGestureSeen = true;
      playWakeupChime();
      speakScheduleLine(voiceLine);
    });
    document.getElementById('wakeup-ack-btn')?.addEventListener('click', async () => {
      userGestureSeen = true;
      if (global.ARSpeech) global.ARSpeech.stop();
      global.ARApp.closeDialog();
      if (!isTempDemo && dateKey) {
        await global.ARStorage.setKV(WAKEUP_ACK_KEY, { dateKey, acknowledgedAt: Date.now() });
        if (navigator.onLine && global.ARApi?.acknowledgeWakeup) {
          global.ARApi.acknowledgeWakeup().catch(() => {});
        }
        global.ARApp.showToast('Good morning Ali! Have a great study day!', 'success');
      } else {
        global.ARApp.showToast('Temporary alert test verified ✓', 'success');
      }
    });
  }

  async function triggerTestWakeupAlert() {
    userGestureSeen = true;
    await showWakeupModal({ stage: 0, isTempDemo: false, dateKey: '' });
  }

  async function showSlot(block, subjects, now, opts = {}) {
    const stage = Number(opts.stage) || 0;
    const chapterStats = opts.chapterStats || await getChapterStats();
    const plan = opts.plan || await getTodayPlan(subjects, now, chapterStats);
    const mission = plan.mission;
    let chapter = null;
    let route = null;
    let routeParams = {};
    let bodyHtml = `<p>${block.detail || 'Take a short rest before your next study session.'}</p>`;
    let actionLabel = null;
    let sectionsDone = 0;
    let dailyDoneCount = mission ? mission.completedCount : 0;
    let pendingLabels = mission ? mission.items.filter((i) => !i.completed).map((i) => i.label) : [];

    if (block.kind === 'chapter') {
      const targetGroup = opts.targetChapterGroup || block.chapterGroup;
      chapter = opts.targetChapter || plan[targetGroup];
      const trackItem = mission?.byKey?.[targetGroup];
      const st = chapter ? chapterStats[chapter.id] : null;
      sectionsDone = st ? st.sectionsCompletedCount : 0;
      const nextStep = trackItem
        ? { tab: trackItem.nextTab, label: trackItem.nextTabLabel }
        : getNextIncompleteTab(st, { strictStudyOrder: Boolean(opts.strictStudyOrder), chState: opts.chState || null });
      const missing = getMissingSectionLabels(st);
      bodyHtml = chapter
        ? `<p><strong>${global.ARAnalytics.escapeHtml(chapter.subjectName)}</strong><br>${global.ARAnalytics.escapeHtml(chapter.title)}</p>
           <p class="schedule-completion ${st?.isCompleted ? 'is-complete' : ''}">${statusFor(chapter, chapterStats)}</p>
           ${missing.length > 0 ? `<p class="small-note">Bache hue sections: <strong>${global.ARAnalytics.escapeHtml(missing.join(', '))}</strong></p>` : ''}`
        : '<p>No chapter is available for this subject yet.</p>';
      if (chapter) {
        route = 'chapter';
        routeParams = { chapterId: chapter.id, tab: nextStep.tab };
        actionLabel = sectionsDone > 0 && !st?.isCompleted ? `Continue (${nextStep.label})` : 'Open chapter';
      }
    } else if (block.kind === 'mcq') {
      const dailyStatus = buildDailyStatus(plan, chapterStats);
      const nextChapter = dailyStatus.find((item) => !item.completed)?.chapter || plan.math || plan.science || plan.social || plan.english;
      chapter = nextChapter;
      bodyHtml = nextChapter
        ? `<p>Try a timed test from one of today\'s study chapters.</p><p><strong>${global.ARAnalytics.escapeHtml(nextChapter.subjectName)}</strong><br>${global.ARAnalytics.escapeHtml(nextChapter.title)}</p><p class="schedule-completion ${chapterStats[nextChapter.id]?.isCompleted ? 'is-complete' : ''}">${statusFor(nextChapter, chapterStats)}</p>`
        : '<p>Choose a chapter in Learn to begin MCQ practice.</p>';
      if (nextChapter) {
        route = 'chapter';
        routeParams = { chapterId: nextChapter.id, tab: 'test' };
        actionLabel = 'Start MCQ practice';
      }
    } else if (block.kind === 'revision') {
      const dailyStatus = buildDailyStatus(plan, chapterStats);
      const incomplete = dailyStatus.filter((item) => !item.completed);
      const list = dailyStatus.map((item) => `<li><strong>${item.label}:</strong> ${global.ARAnalytics.escapeHtml(item.chapter.title)} - ${item.status}</li>`).join('');
      bodyHtml = `<p>${incomplete.length ? 'These chapters are not complete yet:' : 'All of today\'s study chapters are complete.'}</p><ul class="schedule-status-list">${list}</ul>`;
      const revisionChapter = incomplete[0]?.chapter || plan.english;
      chapter = revisionChapter;
      if (revisionChapter) {
        route = 'chapter';
        routeParams = { chapterId: revisionChapter.id, tab: 'revision' };
        actionLabel = 'Continue revision';
      }
    } else if (block.kind === 'day-review') {
      const dailyStatus = buildDailyStatus(plan, chapterStats);
      const incomplete = dailyStatus.filter((item) => !item.completed);
      const list = dailyStatus.map((item) => `<li><strong>${item.label}:</strong> ${global.ARAnalytics.escapeHtml(item.chapter.title)} - ${item.status}</li>`).join('');
      bodyHtml = `<p><strong>Today&rsquo;s 4-Chapter Goal: ${dailyDoneCount}/4 Completed</strong></p><ul class="schedule-status-list">${list}</ul>`;
      if (incomplete[0]) {
        chapter = incomplete[0].chapter;
        const st = chapterStats[chapter.id];
        const nextStep = { tab: incomplete[0].nextTab, label: incomplete[0].nextTabLabel };
        sectionsDone = st ? st.sectionsCompletedCount : 0;
        route = 'chapter';
        routeParams = { chapterId: chapter.id, tab: nextStep.tab };
        actionLabel = `Finish ${incomplete[0].label} (${nextStep.label})`;
      }
    } else if (block.kind === 'route') {
      bodyHtml = `<p>${block.detail}</p>`;
      route = block.route;
      actionLabel = block.route === 'tests' ? 'Open tests' : (block.route === 'performance' ? 'Check answers' : 'Review mistakes');
    } else if (block.kind === 'break') {
      bodyHtml = `<p>Take a short break until ${displayTime(block.end)}. Rest, stretch, and drink some water.</p>`;
    } else if (block.kind === 'class') {
      bodyHtml = '<p>Your morning class is scheduled now. Focus on the lesson and return to your study plan afterwards.</p>';
    }

    const isActionable = block.kind !== 'break' && block.kind !== 'class';
    let nagNotice = '';
    if (block.kind === 'day-review' && dailyDoneCount < 4) {
      nagNotice = `<div class="notice-banner is-warning" style="margin-bottom:10px;"><div><strong>Daily 4/4 Goal (${dailyDoneCount}/4 Done)</strong> — ${pendingLabels.join(', ')} khatam karna baaki hai!</div></div>`;
    } else if (sectionsDone > 0 && sectionsDone < 5) {
      nagNotice = `<div class="notice-banner is-warning" style="margin-bottom:10px;"><div><strong>Adhoora Chapter (${sectionsDone}/5 Sections)</strong> — Poore 5/5 sections complete karke hi agla chapter shuru karein!</div></div>`;
    } else if (stage > 0 && isActionable) {
      nagNotice = `<div class="notice-banner is-warning" style="margin-bottom:10px;"><div><strong>Kar lo bhai! (Reminder #${stage + 1})</strong> — Time ho gaya hai, abhi tak ye chapter complete nahi hua!</div></div>`;
    }

    const title = block.kind === 'break'
      ? 'Break time'
      : (block.kind === 'day-review'
        ? (dailyDoneCount >= 4 ? 'Daily 4/4 Goal Complete ✓' : `Daily 4/4 Gate (${dailyDoneCount}/4 Done)`)
        : (stage > 0 ? `Kar lo bhai! • ${block.title}` : `${block.title} — Time Ho Gaya!`));
    const buttons = [{ label: 'Later', className: 'btn btn-secondary', close: true }];
    if (isActionable) buttons.push({ label: '🔊 Bol ke Sunao', className: 'btn btn-sky', id: 'schedule-speak-btn' });
    if (actionLabel && route) buttons.push({ label: actionLabel, className: 'btn btn-primary', id: 'schedule-start-btn' });
    const body = global.ARApp.openCustomDialog(
      title,
      `${nagNotice}<p class="schedule-slot-time">${displayTime(block.start)} - ${displayTime(block.end)}</p>${bodyHtml}<button type="button" class="schedule-timetable-link" id="schedule-view-timetable">View full timetable</button>`,
      buttons
    );

    const voiceBlock = (block.kind === 'chapter' && opts.targetChapterGroup)
      ? { ...block, chapterGroup: opts.targetChapterGroup }
      : block;
    const voiceLine = isActionable ? buildVoiceLine(voiceBlock, chapter, stage, { sectionsDone, dailyDoneCount, pendingLabels }) : '';
    const prefs = await getAlertPrefs();
    if (isActionable && prefs.voiceEnabled && voiceLine) {
      speakScheduleLine(voiceLine);
    }

    document.getElementById('schedule-speak-btn')?.addEventListener('click', () => {
      userGestureSeen = true;
      if (voiceLine) speakScheduleLine(voiceLine);
    });
    document.getElementById('schedule-start-btn')?.addEventListener('click', () => {
      userGestureSeen = true;
      global.ARApp.closeDialog();
      global.ARApp.navigate(route, routeParams);
    });
    body.querySelector('#schedule-view-timetable')?.addEventListener('click', openTimetable);
  }

  const ACTIVE_STUDY_ROUTES = new Set([
    'chapter', 'exam', 'practice', 'daily', 'mistakes', 'vocab',
    'dictionary', 'vault', 'sprint', 'results', 'tests'
  ]);
  const HEARTBEAT_THROTTLE_MS = 4 * 60 * 1000;
  let lastHeartbeatSentAt = 0;

  function getActiveRouteAndParams() {
    if (global.ARApp && typeof global.ARApp.getCurrentRouteState === 'function') {
      const cur = global.ARApp.getCurrentRouteState();
      if (cur && cur.route) return cur;
    }
    const state = history.state;
    if (state && state.appRoute) {
      return { route: state.route, params: state.params || {} };
    }
    return { route: 'dashboard', params: {} };
  }

  function recordStudyActivity(route = null, params = null) {
    if (!global.ARAuth || !global.ARAuth.isStudent()) return;
    const active = route ? { route, params: params || {} } : getActiveRouteAndParams();
    if (!ACTIVE_STUDY_ROUTES.has(active.route)) return;
    const nowMs = Date.now();
    if (nowMs - lastHeartbeatSentAt < HEARTBEAT_THROTTLE_MS) return;
    if (!navigator.onLine || !global.ARApi?.sendStudyHeartbeat) return;
    lastHeartbeatSentAt = nowMs;
    const chId = active.route === 'chapter' && active.params ? active.params.chapterId : null;
    global.ARApi.sendStudyHeartbeat(chId).catch(() => {});
  }

  function isActivelyStudying(chapterStats) {
    const active = getActiveRouteAndParams();
    if (!ACTIVE_STUDY_ROUTES.has(active.route)) return false;
    if (active.route === 'chapter') {
      const chId = active.params && active.params.chapterId;
      if (!chId) return true;
      const stat = chapterStats && chapterStats[chId];
      // Stay quiet while inside an incomplete chapter; only allow next prompt once current chapter is 5/5 complete
      return !Boolean(stat && stat.isCompleted);
    }
    return true;
  }

  async function checkNow() {
    if (checking || document.hidden || !global.ARAuth || !global.ARAuth.isStudent()) return;
    checking = true;
    try {
      const dialog = document.getElementById('app-dialog');
      if (dialog && dialog.open) return;
      const activeExam = await global.ARStorage.getActiveExam();
      if (activeExam && activeExam.questions && activeExam.questions.length > 0) return;

      recordStudyActivity();
      await checkParentAlert(false);

      const now = new Date();
      const dateKey = global.ARStorage.todayKey(now);
      const settings = await global.ARStorage.getSettings();
      const timetableConfig = settings?.timetableConfig || null;
      if (timetableConfig && (timetableConfig.alertsEnabled === false || timetableConfig.holidayMode === true)) return;

      // One-time temporary live test popup on 2026-12-16 before 07:55 AM so user can verify alerts immediately
      if (dateKey === '2026-12-16' && now.getHours() < 8) {
        const tempSeen = await global.ARStorage.getKV(TEMP_TEST_SEEN_KEY, false);
        if (!tempSeen) {
          await global.ARStorage.setKV(TEMP_TEST_SEEN_KEY, true);
          await showWakeupModal({ stage: 0, isTempDemo: true, dateKey });
          return;
        }
      }

      const block = getCurrentBlock(now, timetableConfig);
      if (!block) return;

      if (block.kind === 'wakeup') {
        const ack = await global.ARStorage.getKV(WAKEUP_ACK_KEY, {});
        if (ack && ack.dateKey === dateKey && ack.acknowledgedAt) return;
        const nagState = await getNagState(dateKey);
        const entry = nagState.slots[block.id] || null;
        if (!entry) {
          await recordSlotNag(dateKey, block.id, 0);
          await showWakeupModal({ stage: 0, isTempDemo: false, dateKey });
          return;
        }
        const nextStage = (Number(entry.stage) || 0) + 1;
        if (nextStage <= MAX_WAKEUP_STAGE && (Date.now() - (Number(entry.lastAlertAt) || 0)) >= REPEAT_WAKEUP_MS) {
          await recordSlotNag(dateKey, block.id, nextStage);
          await showWakeupModal({ stage: nextStage, isTempDemo: false, dateKey });
        }
        return;
      }

      if (block.kind === 'break' || block.kind === 'class') {
        const seen = await global.ARStorage.getKV(SEEN_KEY, {});
        if (slotAlreadySeen(seen, dateKey, block.id)) return;
        await markSlotSeen(dateKey, block.id);
        const subjects = await global.ARStorage.getSubjects();
        await showSlot(block, subjects, now, { stage: 0 });
        return;
      }

      const [subjects, chapterStats] = await Promise.all([
        global.ARStorage.getSubjects(),
        getChapterStats()
      ]);

      // NEVER interrupt Ali while he is actively studying (chapter, exam, practice, vocab, mistakes, etc.)!
      if (isActivelyStudying(chapterStats)) return;

      const plan = await getTodayPlan(subjects, now, chapterStats);
      const mission = plan.mission;

      let targetChapter = block.kind === 'chapter' ? plan[block.chapterGroup] : null;
      let targetChapterGroup = block.chapterGroup || null;
      if (block.kind === 'chapter') {
        if (targetChapter && chapterStats[targetChapter.id]?.isCompleted) {
          // Current slot's chapter is already 5/5 complete — redirect nag to an earlier pending chapter!
          const pendingEarlier = mission.items.find((it) => !it.completed && it.key !== block.chapterGroup);
          if (!pendingEarlier) return;
          targetChapter = pendingEarlier.chapter;
          targetChapterGroup = pendingEarlier.key;
        }
      }

      if (block.kind === 'day-review' && mission.completedCount >= mission.totalCount) {
        const seen = await global.ARStorage.getKV(SEEN_KEY, {});
        if (slotAlreadySeen(seen, dateKey, 'day-review-celebrated')) return;
        await markSlotSeen(dateKey, 'day-review-celebrated');
        await showSlot(block, subjects, now, { stage: 0, plan, chapterStats });
        return;
      }

      const nagState = await getNagState(dateKey);
      const entry = nagState.slots[block.id] || null;
      if (!entry) {
        await recordSlotNag(dateKey, block.id, 0);
        await showSlot(block, subjects, now, { stage: 0, targetChapter, targetChapterGroup, plan, chapterStats });
        return;
      }

      const nextStage = (Number(entry.stage) || 0) + 1;
      if (nextStage <= MAX_NAG_STAGE && (Date.now() - (Number(entry.lastAlertAt) || 0)) >= REPEAT_NAG_MS) {
        await recordSlotNag(dateKey, block.id, nextStage);
        await showSlot(block, subjects, now, { stage: nextStage, targetChapter, targetChapterGroup, plan, chapterStats });
      }
    } finally {
      checking = false;
    }
  }

  function start() {
    if (intervalId !== null) return;
    const markGesture = () => { userGestureSeen = true; };
    document.addEventListener('pointerdown', markGesture, { once: true, passive: true });
    document.addEventListener('keydown', markGesture, { once: true, passive: true });

    checkParentAlert(true);
    checkNow();
    intervalId = global.setInterval(checkNow, 15000);
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) {
        checkParentAlert(true);
        checkNow();
      }
    });
    global.addEventListener('focus', () => {
      checkParentAlert(true);
      checkNow();
    });
  }

  global.ARSchedule = {
    start,
    checkNow,
    deliverParentAlert,
    checkParentAlert,
    openTimetable,
    getLiveScheduleSummary,
    getDailyFourChapterMission,
    classifyChapterAccuracy,
    buildVoiceAlertScript,
    announceVoiceEvent,
    isChapterLockedByDailySequence,
    DAILY_SEQUENCE_ORDER,
    getNextIncompleteTab,
    displayTime,
    getAlertPrefs,
    setVoiceAlertsEnabled,
    getPushAlertState,
    enablePushAlerts,
    disablePushAlerts,
    speakScheduleLine,
    triggerTestWakeupAlert,
    recordStudyActivity
  };
})(window);