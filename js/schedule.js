/* =========================================================
   ALI RAJA | Daily timetable reminders
   ========================================================= */

(function (global) {
  'use strict';

  const SEEN_KEY = 'dailyTimetableSeen';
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
    { id: 'day-review', start: '21:00', end: '23:59', title: 'Today\'s completion check', kind: 'day-review' }
  ];

  const SUNDAY_BLOCKS = [
    { id: 'weekly-test', start: '13:00', end: '15:00', title: 'Weekly test', kind: 'route', route: 'tests', detail: 'Start your weekly practice test.' },
    { id: 'answer-check', start: '15:00', end: '16:00', title: 'Check answers', kind: 'route', route: 'performance', detail: 'Review your latest answers and scores.' },
    { id: 'weak-revision', start: '16:00', end: '18:00', title: 'Weak-topic revision', kind: 'route', route: 'mistakes', detail: 'Review topics that need another try.' },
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

  function getCurrentBlock(now) {
    const minute = now.getHours() * 60 + now.getMinutes();
    const blocks = now.getDay() === 0 ? SUNDAY_BLOCKS : WEEKDAY_BLOCKS;
    return blocks.find((block) => minute >= minutesOfDay(block.start) && minute < minutesOfDay(block.end)) || null;
  }

  function getDayNumber(now) {
    return Math.floor(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 86400000);
  }

  function getChapterForGroup(subjects, group, now) {
    const idsByGroup = {
      math: ['math-old', 'math-new'],
      science: ['science-old', 'science-new'],
      social: ['history', 'geography', 'civics', 'exploring-society'],
      english: ['english-grammar']
    };
    const subjectIds = new Set(idsByGroup[group] || []);
    const chapters = subjects
      .filter((subject) => subjectIds.has(subject.id))
      .flatMap((subject) => (subject.chapters || []).map((chapter) => ({
        ...chapter,
        subjectName: subject.shortName || subject.name
      })));
    if (chapters.length === 0) return null;
    return chapters[getDayNumber(now) % chapters.length];
  }

  async function getTodayPlan(subjects, now) {
    return {
      math: getChapterForGroup(subjects, 'math', now),
      science: getChapterForGroup(subjects, 'science', now),
      social: getChapterForGroup(subjects, 'social', now),
      english: getChapterForGroup(subjects, 'english', now)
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

  function openTimetable() {
    global.ARApp.openCustomDialog(
      'Daily study timetable',
      '<img src="assets/daily-timetable.png" alt="Daily JMI study timetable" style="width:100%;height:auto;max-height:72vh;object-fit:contain;border-radius:8px;">',
      [{ label: 'Close', className: 'btn btn-primary', close: true }]
    );
  }

  async function showSlot(block, subjects, now) {
    const plan = await getTodayPlan(subjects, now);
    const chapterStats = await getChapterStats();
    let chapter = null;
    let route = null;
    let routeParams = {};
    let bodyHtml = `<p>${block.detail || 'Take a short rest before your next study session.'}</p>`;
    let actionLabel = null;

    if (block.kind === 'chapter') {
      chapter = plan[block.chapterGroup];
      bodyHtml = chapter
        ? `<p><strong>${global.ARAnalytics.escapeHtml(chapter.subjectName)}</strong><br>${global.ARAnalytics.escapeHtml(chapter.title)}</p><p class="schedule-completion ${chapterStats[chapter.id]?.isCompleted ? 'is-complete' : ''}">${statusFor(chapter, chapterStats)}</p>`
        : '<p>No chapter is available for this subject yet.</p>';
      if (chapter) {
        route = 'chapter';
        routeParams = { chapterId: chapter.id, tab: block.tab || 'notes' };
        actionLabel = 'Open chapter';
      }
    } else if (block.kind === 'mcq') {
      const dailyStatus = buildDailyStatus(plan, chapterStats);
      const nextChapter = dailyStatus.find((item) => !item.completed)?.chapter || plan.math || plan.science || plan.social || plan.english;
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
      if (revisionChapter) {
        route = 'chapter';
        routeParams = { chapterId: revisionChapter.id, tab: 'revision' };
        actionLabel = 'Continue revision';
      }
    } else if (block.kind === 'day-review') {
      const dailyStatus = buildDailyStatus(plan, chapterStats);
      const incomplete = dailyStatus.filter((item) => !item.completed);
      const list = dailyStatus.map((item) => `<li><strong>${item.label}:</strong> ${global.ARAnalytics.escapeHtml(item.chapter.title)} - ${item.status}</li>`).join('');
      bodyHtml = `<p>${incomplete.length ? 'Today\'s study is not complete yet:' : 'All of today\'s planned chapters are complete.'}</p><ul class="schedule-status-list">${list}</ul>`;
      if (incomplete[0]) {
        route = 'chapter';
        routeParams = { chapterId: incomplete[0].chapter.id, tab: 'notes' };
        actionLabel = 'Continue chapter';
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

    const title = block.kind === 'break' ? 'Break time' : block.title;
    const buttons = [{ label: 'Later', className: 'btn btn-secondary', close: true }];
    if (actionLabel && route) buttons.push({ label: actionLabel, className: 'btn btn-primary', id: 'schedule-start-btn' });
    const body = global.ARApp.openCustomDialog(
      title,
      `<p class="schedule-slot-time">${displayTime(block.start)} - ${displayTime(block.end)}</p>${bodyHtml}<button type="button" class="schedule-timetable-link" id="schedule-view-timetable">View full timetable</button>`,
      buttons
    );
    document.getElementById('schedule-start-btn')?.addEventListener('click', () => {
      global.ARApp.closeDialog();
      global.ARApp.navigate(route, routeParams);
    });
    body.querySelector('#schedule-view-timetable')?.addEventListener('click', openTimetable);
  }

  async function checkNow() {
    if (checking || !global.ARAuth || !global.ARAuth.isStudent()) return;
    checking = true;
    try {
      const dialog = document.getElementById('app-dialog');
      if (dialog && dialog.open) return;
      const activeExam = await global.ARStorage.getActiveExam();
      if (activeExam && activeExam.questions && activeExam.questions.length > 0) return;

      const now = new Date();
      const block = getCurrentBlock(now);
      if (!block) return;
      const dateKey = global.ARStorage.todayKey(now);
      const seen = await global.ARStorage.getKV(SEEN_KEY, {});
      if (slotAlreadySeen(seen, dateKey, block.id)) return;

      await markSlotSeen(dateKey, block.id);
      const subjects = await global.ARStorage.getSubjects();
      await showSlot(block, subjects, now);
    } finally {
      checking = false;
    }
  }

  function start() {
    if (intervalId !== null) return;
    checkNow();
    intervalId = global.setInterval(checkNow, 15000);
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) checkNow();
    });
    global.addEventListener('focus', checkNow);
  }

  global.ARSchedule = { start, checkNow, openTimetable };
})(window);