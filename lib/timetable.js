'use strict';

const WEEKDAY_BLOCKS = [
  { id: 'class', start: '09:30', end: '12:30', title: 'Class', kind: 'class', detail: 'Your morning class is scheduled now.' },
  { id: 'lunch', start: '12:30', end: '13:00', title: 'Lunch, rest, travel', kind: 'break' },
  { id: 'math', start: '13:00', end: '14:30', title: 'Maths', kind: 'chapter', chapterGroup: 'math', tab: 'notes' },
  { id: 'break-math', start: '14:30', end: '14:45', title: 'Short break', kind: 'break' },
  { id: 'science', start: '14:45', end: '16:00', title: 'Science', kind: 'chapter', chapterGroup: 'science', tab: 'notes' },
  { id: 'break-science', start: '16:00', end: '16:30', title: 'Break', kind: 'break' },
  { id: 'social', start: '16:30', end: '17:45', title: 'Social Science', kind: 'chapter', chapterGroup: 'social', tab: 'notes' },
  { id: 'mcq', start: '17:45', end: '18:30', title: 'Timed MCQ practice', kind: 'mcq' },
  { id: 'dinner', start: '18:30', end: '19:00', title: 'Break and dinner', kind: 'break' },
  { id: 'english', start: '19:00', end: '20:00', title: 'English online class', kind: 'chapter', chapterGroup: 'english', tab: 'notes' },
  { id: 'revision', start: '20:00', end: '21:00', title: 'English revision, error notebook, GK', kind: 'revision' },
  { id: 'day-review', start: '21:00', end: '23:59', title: "Today's completion check", kind: 'day-review' }
];

const SUNDAY_BLOCKS = [
  { id: 'weekly-test', start: '13:00', end: '15:00', title: 'Weekly test', kind: 'route', route: 'tests', detail: 'Start your weekly practice test.' },
  { id: 'answer-check', start: '15:00', end: '16:00', title: 'Check answers', kind: 'route', route: 'performance', detail: 'Review your latest answers and scores.' },
  { id: 'weak-revision', start: '16:00', end: '18:00', title: 'Weak-topic revision', kind: 'route', route: 'mistakes', detail: 'Review topics that need another try.' },
  { id: 'sunday-rest', start: '18:00', end: '23:59', title: 'Rest time', kind: 'break' }
];

const GROUP_SUBJECT_IDS = {
  math: ['math-old', 'math-new'],
  science: ['science-old', 'science-new'],
  social: ['history', 'geography', 'civics', 'exploring-society'],
  english: ['english-grammar']
};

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

function getCurrentScheduleBlock(istParts) {
  const blocks = istParts.dayOfWeek === 0 ? SUNDAY_BLOCKS : WEEKDAY_BLOCKS;
  return blocks.find((b) => istParts.minuteOfDay >= minutesOfDay(b.start) && istParts.minuteOfDay < minutesOfDay(b.end)) || null;
}

function isActionableBlock(block) {
  return Boolean(block && block.kind !== 'break' && block.kind !== 'class');
}

function getChapterForGroupFromLists(subjects, chapters, group, dayNumber) {
  const allowedSubjects = new Set(GROUP_SUBJECT_IDS[group] || []);
  const subjectOrder = new Map(
    (Array.isArray(subjects) ? subjects : [])
      .filter((s) => allowedSubjects.has(s.id))
      .map((s) => [s.id, Number(s.sectionNumber) || 999])
  );
  const matching = (Array.isArray(chapters) ? chapters : [])
    .filter((c) => allowedSubjects.has(c.subjectId))
    .sort((a, b) => {
      const sa = subjectOrder.get(a.subjectId) ?? 999;
      const sb = subjectOrder.get(b.subjectId) ?? 999;
      if (sa !== sb) return sa - sb;
      return (Number(a.order) || 0) - (Number(b.order) || 0);
    });
  if (matching.length === 0) return null;
  return matching[dayNumber % matching.length];
}

function getAlertStage(block, minuteOfDay, repeatIntervalMin = 10) {
  if (!isActionableBlock(block)) return -1;
  const elapsed = minuteOfDay - minutesOfDay(block.start);
  if (elapsed < 0) return -1;
  return Math.floor(elapsed / Math.max(1, repeatIntervalMin));
}

function buildReminderMessage(block, chapter, stage) {
  const label = block.title;
  const chTitle = chapter ? chapter.title : label;
  if (stage <= 0) {
    return {
      title: `ALI RAJA • ${label} ka Time Ho Gaya!`,
      body: chapter
        ? `Ali, ${chTitle} open kar lo — padhai start karne ka time ho gaya hai.`
        : `Ali, ${label} ka time ho gaya hai! App open karke start karo.`
    };
  }
  return {
    title: `Kar lo bhai! • ${label} Pending`,
    body: chapter
      ? `Ali, "${chTitle}" abhi tak open nahi kiya. Tap karke abhi padhai start karo!`
      : `Ali, ${label} abhi tak start nahi hua. Tap karke abhi shuru karo!`
  };
}

module.exports = {
  WEEKDAY_BLOCKS,
  SUNDAY_BLOCKS,
  minutesOfDay,
  getIstDateParts,
  getCurrentScheduleBlock,
  isActionableBlock,
  getChapterForGroupFromLists,
  getAlertStage,
  buildReminderMessage
};
