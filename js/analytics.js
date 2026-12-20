/* =========================================================
   ALI RAJA | analytics.js
   Independent 5-section chapter completion, weak-subject &
   weak-chapter detection, and responsive SVG charts.
   ========================================================= */

(function (global) {
  'use strict';

  function computeStreak(studyLogs) {
    if (!studyLogs || studyLogs.length === 0) return 0;
    const activeDates = new Set(
      studyLogs
        .filter((l) => (l.questionsPracticed || 0) > 0 || (l.mockTestsCompleted || 0) > 0 || (l.seconds || 0) >= 60)
        .map((l) => l.dateKey)
    );
    if (activeDates.size === 0) return 0;

    let streak = 0;
    const cursor = new Date();
    const today = global.ARStorage.todayKey(cursor);
    if (!activeDates.has(today)) {
      cursor.setDate(cursor.getDate() - 1);
    }
    while (activeDates.has(global.ARStorage.todayKey(cursor))) {
      streak++;
      cursor.setDate(cursor.getDate() - 1);
    }
    return streak;
  }

  function buildChapterAndSubjectStats({
    subjects,
    questions,
    attempts,
    mockExams,
    mistakes,
    chapterStates = {},
    chapterTests = [],
    dailyChapterExams = []
  }) {
    const chapterMap = {};
    const subjectMap = {};

    for (const sub of subjects) {
      subjectMap[sub.id] = {
        id: sub.id,
        sectionNumber: sub.sectionNumber,
        name: sub.name,
        shortName: sub.shortName || sub.name,
        examSubjectGroup: sub.examSubjectGroup || sub.id,
        totalChapters: (sub.chapters || []).length,
        completedChapters: 0,
        totalQuestionsInBank: 0,
        attempted: 0,
        correct: 0,
        totalTimeSec: 0
      };
      for (const ch of (sub.chapters || [])) {
        chapterMap[ch.id] = {
          id: ch.id,
          subjectId: sub.id,
          subjectName: sub.name,
          bookCode: ch.bookCode || '',
          title: ch.title,
          pages: ch.pages || '',
          difficulty: ch.difficulty || 'Moderate',
          syllabusStatus: ch.syllabusStatus || 'reference_book',
          examImportance: ch.examImportance || 'unverified',
          totalQuestionsInBank: 0,
          practicedUniqueIds: new Set(),
          attemptsCount: 0,
          correctCount: 0,
          totalTimeSec: 0,
          chapterTestAttempts: [],
          dailyChapterAttempts: []
        };
      }
    }

    for (const q of questions) {
      const sId = q.subject || q.subjectId;
      const cId = q.chapter || q.chapterId;
      if (subjectMap[sId]) subjectMap[sId].totalQuestionsInBank++;
      if (chapterMap[cId]) chapterMap[cId].totalQuestionsInBank++;
    }

    const updateMastery = (chId, qId, isCorrect, ts) => {
      if (!chapterMap[chId] || !qId) return;
      if (!chapterMap[chId].latestByQuestion) chapterMap[chId].latestByQuestion = new Map();
      const prev = chapterMap[chId].latestByQuestion.get(qId);
      const tVal = Number(ts) || 0;
      if (!prev || tVal >= prev.ts) {
        chapterMap[chId].latestByQuestion.set(qId, { isCorrect: Boolean(isCorrect), ts: tVal });
      }
    };

    for (const att of attempts) {
      if (subjectMap[att.subject]) {
        subjectMap[att.subject].attempted++;
        if (att.isCorrect) subjectMap[att.subject].correct++;
        subjectMap[att.subject].totalTimeSec += (att.timeSpentSec || 0);
      }
      if (chapterMap[att.chapter]) {
        chapterMap[att.chapter].practicedUniqueIds.add(att.questionId);
        chapterMap[att.chapter].attemptsCount++;
        if (att.isCorrect) chapterMap[att.chapter].correctCount++;
        chapterMap[att.chapter].totalTimeSec += (att.timeSpentSec || 0);
        updateMastery(att.chapter, att.questionId, att.isCorrect, new Date(att.timestamp || att.submittedAt || 0).getTime());
      }
    }

    for (const ct of [...chapterTests, ...dailyChapterExams]) {
      const chId = ct.chapterId;
      const subId = ct.subjectId;
      const ctTs = new Date(ct.submittedAt || 0).getTime() || 0;
      if (chapterMap[chId]) {
        if (ct.examType === 'daily_chapter') chapterMap[chId].dailyChapterAttempts.push(ct);
        else chapterMap[chId].chapterTestAttempts.push(ct);
      }
      for (const item of (ct.items || [])) {
        if (item.selectedIndex === null || item.selectedIndex === undefined) continue;
        if (subjectMap[subId]) {
          subjectMap[subId].attempted++;
          if (item.isCorrect) subjectMap[subId].correct++;
          subjectMap[subId].totalTimeSec += (item.timeSpentSec || 0);
        }
        if (chapterMap[chId]) {
          chapterMap[chId].practicedUniqueIds.add(item.questionId);
          chapterMap[chId].attemptsCount++;
          if (item.isCorrect) chapterMap[chId].correctCount++;
          chapterMap[chId].totalTimeSec += (item.timeSpentSec || 0);
          updateMastery(chId, item.questionId, item.isCorrect, ctTs);
        }
      }
    }

    for (const mock of mockExams) {
      const mTs = new Date(mock.submittedAt || 0).getTime() || 0;
      for (const item of (mock.items || [])) {
        if (item.selectedIndex === null || item.selectedIndex === undefined) continue;
        if (subjectMap[item.subject]) {
          subjectMap[item.subject].attempted++;
          if (item.isCorrect) subjectMap[item.subject].correct++;
          subjectMap[item.subject].totalTimeSec += (item.timeSpentSec || 0);
        }
        if (chapterMap[item.chapter]) {
          chapterMap[item.chapter].practicedUniqueIds.add(item.questionId);
          chapterMap[item.chapter].attemptsCount++;
          if (item.isCorrect) chapterMap[item.chapter].correctCount++;
          chapterMap[item.chapter].totalTimeSec += (item.timeSpentSec || 0);
          updateMastery(item.chapter, item.questionId, item.isCorrect, mTs);
        }
      }
    }

    let chaptersCompleted = 0;
    const chapterStats = {};
    for (const chId of Object.keys(chapterMap)) {
      const ch = chapterMap[chId];
      const cState = chapterStates[chId] || {};

      // 5 core sections (20% each) + Video & NCERT Book tracking across all 7 tabs
      const aiNotesDone = Boolean(cState.aiNotesDone || cState.notesRead);
      const dailyResetAt = Number(cState.dailyMcqResetAt || 0);
      const hasDailyAfterReset = ch.dailyChapterAttempts.some((a) => Number(a.submittedAt || 0) > dailyResetAt);
      const dailyMcqDone = Boolean(
        cState.dailyMcqDone ||
        (cState.dailyMcqDone !== false && ch.dailyChapterAttempts.length > 0) ||
        hasDailyAfterReset
      );
      const ctResetAt = Number(cState.chapterTestResetAt || 0);
      const hasCtAfterReset = ch.chapterTestAttempts.some((a) => Number(a.submittedAt || 0) > ctResetAt);
      const chapterTestDone = Boolean(
        cState.chapterTestDone ||
        (cState.chapterTestDone !== false && ch.chapterTestAttempts.length > 0) ||
        hasCtAfterReset
      );
      const revisionDone = Boolean(cState.revisionDone || cState.revisionMarked);
      const vocabDone = Boolean(cState.vocabDone);
      const videoDone = Boolean(cState.videoDone || cState.videoDoneByParent || (cState.watchedVideos && Object.values(cState.watchedVideos).some(Boolean)));
      const ncertDone = Boolean(cState.ncertDone || cState.ncertDoneByParent);

      const sectionsCompletedCount = [aiNotesDone, dailyMcqDone, chapterTestDone, revisionDone, vocabDone].filter(Boolean).length;
      const allTabsCompletedCount = [videoDone, aiNotesDone, chapterTestDone, revisionDone, vocabDone, ncertDone, dailyMcqDone].filter(Boolean).length;
      const allTabsProgressPct = Math.round((allTabsCompletedCount / 7) * 100);
      const completionPct = sectionsCompletedCount * 20;
      const isCompleted = sectionsCompletedCount === 5;

      if (isCompleted) {
        chaptersCompleted++;
        if (subjectMap[ch.subjectId]) subjectMap[ch.subjectId].completedChapters++;
      }

      const uniquePracticed = ch.practicedUniqueIds.size;
      const latestMap = ch.latestByQuestion;
      const masteredCount = latestMap ? [...latestMap.values()].filter((v) => v.isCorrect).length : 0;
      const masteryTotal = latestMap ? latestMap.size : 0;
      // Latest per-question mastery accuracy: improves accurately when student retries wrong Qs and gets them right!
      const rawAccuracy = ch.attemptsCount > 0 ? Math.round((ch.correctCount / ch.attemptsCount) * 100) : 0;
      const accuracy = masteryTotal > 0 ? Math.round((masteredCount / masteryTotal) * 100) : rawAccuracy;

      const sortedTests = [...ch.chapterTestAttempts].sort((a, b) => (b.submittedAt || 0) - (a.submittedAt || 0));
      const latestTest = sortedTests[0] || null;
      const bestTest = sortedTests.length > 0
        ? sortedTests.reduce((best, cur) => (cur.percentage > best.percentage ? cur : best), sortedTests[0])
        : null;

      let revisionStatus = 'Not Started';
      if (isCompleted) revisionStatus = 'Completed';
      else if (revisionDone && (ch.attemptsCount === 0 || accuracy >= 75)) revisionStatus = 'Revised';
      else if (ch.attemptsCount > 0 && accuracy < 70) revisionStatus = 'Weak — Needs Revision';
      else if (completionPct > 0 || ch.attemptsCount > 0 || cState.lastVisitedAt) revisionStatus = 'In Progress';

      chapterStats[chId] = {
        ...ch,
        aiNotesDone,
        dailyMcqDone,
        chapterTestDone,
        revisionDone,
        vocabDone,
        videoDone,
        ncertDone,
        sectionsCompletedCount,
        allTabsCompletedCount,
        allTabsProgressPct,
        notesRead: aiNotesDone,
        conceptsReviewed: Boolean(cState.conceptsReviewed),
        revisionMarked: revisionDone,
        customNotes: cState.customNotes || '',
        lastVisitedAt: cState.lastVisitedAt || null,
        uniquePracticed,
        accuracy,
        progressPct: completionPct,
        isCompleted,
        revisionStatus,
        testsCount: sortedTests.length,
        latestTest,
        bestTest,
        testHistory: sortedTests
      };
    }

    const subjectStats = Object.values(subjectMap).map((s) => ({
      ...s,
      accuracy: s.attempted > 0 ? Math.round((s.correct / s.attempted) * 100) : null
    }));

    const totalMistakes = mistakes.filter((m) => !m.revised).length;
    const repeatedMistakes = mistakes.filter((m) => (m.wrongCount || 0) >= 2 && !m.revised);

    return {
      chapterStats,
      subjectStats,
      chaptersCompleted,
      totalChapters: Object.keys(chapterMap).length,
      totalMistakes,
      repeatedMistakes
    };
  }

  function computeDashboardSummary({
    subjects,
    questions,
    attempts,
    mockExams,
    studyLogs,
    mistakes,
    settings,
    chapterStates = {},
    chapterTests = [],
    dailyChapterExams = []
  }) {
    const breakdown = buildChapterAndSubjectStats({
      subjects,
      questions,
      attempts,
      mockExams,
      mistakes,
      chapterStates,
      chapterTests,
      dailyChapterExams
    });

    const today = global.ARStorage.todayKey();
    const todayLog = studyLogs.find((l) => l.dateKey === today) || { questionsPracticed: 0, seconds: 0 };

    const mockQuestionsCount = mockExams.reduce((acc, m) => acc + (m.attemptedCount || 0), 0);
    const chapterTestQuestionsCount = [...chapterTests, ...dailyChapterExams].reduce((acc, ct) => acc + (ct.attemptedCount || 0), 0);
    const totalQuestionsPracticed = attempts.length + mockQuestionsCount + chapterTestQuestionsCount;

    let totalCorrect = attempts.filter((a) => a.isCorrect).length;
    for (const m of mockExams) totalCorrect += (m.correctCount || 0);
    for (const ct of [...chapterTests, ...dailyChapterExams]) totalCorrect += (ct.correctCount || 0);

    const averageAccuracy = totalQuestionsPracticed > 0
      ? Math.round((totalCorrect / totalQuestionsPracticed) * 100)
      : 0;

    const latestMock = mockExams.length > 0 ? mockExams[0] : null;
    const bestMock = mockExams.length > 0
      ? mockExams.reduce((best, cur) => (cur.percentage > best.percentage ? cur : best), mockExams[0])
      : null;

    const streak = computeStreak(studyLogs);
    const dailyGoal = settings.dailyQuestionGoal || 20;
    const dailyProgressPct = Math.min(100, Math.round((todayLog.questionsPracticed / dailyGoal) * 100));

    const totalChapters = breakdown.totalChapters || 1;
    const avgChapterProg = Object.values(breakdown.chapterStats).reduce((sum, c) => sum + c.progressPct, 0) / totalChapters;
    const overallPrepPct = Math.round(avgChapterProg);

    const totalStudyMinutes = Math.round(studyLogs.reduce((sum, l) => sum + (l.seconds || 0), 0) / 60);

    const visitedChapters = Object.values(breakdown.chapterStats)
      .filter((c) => c.lastVisitedAt)
      .sort((a, b) => (b.lastVisitedAt || 0) - (a.lastVisitedAt || 0));
    const continueChapter = visitedChapters.find((c) => !c.isCompleted)
      || visitedChapters[0]
      || Object.values(breakdown.chapterStats)[0]
      || null;

    const weakChapters = Object.values(breakdown.chapterStats)
      .filter((c) => c.attemptsCount > 0 && c.accuracy < 75)
      .sort((a, b) => a.accuracy - b.accuracy);
    const weakSubjects = breakdown.subjectStats
      .filter((s) => s.attempted > 0 && s.accuracy < 75)
      .sort((a, b) => a.accuracy - b.accuracy);

    return {
      ...breakdown,
      totalQuestionsPracticed,
      averageAccuracy,
      latestMock,
      bestMock,
      streak,
      todayQuestions: todayLog.questionsPracticed,
      todayMinutes: Math.round(Math.max(Number(todayLog.seconds || 0), Number(todayLog.activeAppSec || 0)) / 60),
      todayActiveSec: Number(todayLog.activeAppSec || 0),
      todayIdleSec: Number(todayLog.idleAppSec || 0),
      todayFocusSec: Number(todayLog.focusSec || 0),
      todayFocusSessions: Number(todayLog.focusSessions || 0),
      todayEffectiveMin: Math.round(Math.max(Number(todayLog.seconds || 0), Number(todayLog.activeAppSec || 0)) / 60),
      todayIdleMin: Math.round(Number(todayLog.idleAppSec || 0) / 60),
      dailyGoal,
      dailyMinutesGoal: settings.dailyMinutesGoal || 45,
      dailyProgressPct,
      overallPrepPct,
      totalStudyMinutes,
      continueChapter,
      weakChapters,
      weakSubjects
    };
  }

  function analyzeMockTest(report, subjects, mistakes = [], excessiveThresholdSec = 105) {
    const subjectLookup = {};
    const chapterLookup = {};
    for (const sub of subjects) {
      subjectLookup[sub.id] = sub.name;
      for (const ch of (sub.chapters || [])) {
        chapterLookup[ch.id] = { title: ch.title, subjectId: sub.id, subjectName: sub.name, examImportance: ch.examImportance || 'unverified' };
      }
    }

    const bySubject = {};
    const byChapter = {};
    const slowQuestions = [];

    for (const item of (report.items || [])) {
      const subId = item.subject;
      const chId = item.chapter;
      const topic = item.topic || 'General Topic';

      if (!bySubject[subId]) {
        bySubject[subId] = { id: subId, name: subjectLookup[subId] || subId, total: 0, attempted: 0, correct: 0, wrong: 0, timeSec: 0 };
      }
      if (!byChapter[chId]) {
        byChapter[chId] = {
          id: chId,
          title: (chapterLookup[chId] && chapterLookup[chId].title) || chId,
          subjectId: subId,
          subjectName: subjectLookup[subId] || subId,
          examImportance: (chapterLookup[chId] && chapterLookup[chId].examImportance) || 'unverified',
          total: 0,
          attempted: 0,
          correct: 0,
          wrong: 0,
          timeSec: 0
        };
      }

      bySubject[subId].total++;
      bySubject[subId].timeSec += (item.timeSpentSec || 0);
      byChapter[chId].total++;
      byChapter[chId].timeSec += (item.timeSpentSec || 0);

      if (item.selectedIndex !== null && item.selectedIndex !== undefined) {
        bySubject[subId].attempted++;
        byChapter[chId].attempted++;
        if (item.isCorrect) {
          bySubject[subId].correct++;
          byChapter[chId].correct++;
        } else {
          bySubject[subId].wrong++;
          byChapter[chId].wrong++;
        }
      }

      if ((item.timeSpentSec || 0) >= excessiveThresholdSec) {
        slowQuestions.push({
          number: item.number,
          questionId: item.questionId,
          chapterTitle: byChapter[chId].title,
          topic,
          timeSpentSec: item.timeSpentSec,
          isCorrect: item.isCorrect
        });
      }
    }

    const subjectResults = Object.values(bySubject).map((s) => ({
      ...s,
      percentage: s.total > 0 ? Math.round((s.correct / s.total) * 100) : 0,
      accuracy: s.attempted > 0 ? Math.round((s.correct / s.attempted) * 100) : 0
    }));

    const chapterResults = Object.values(byChapter).map((c) => ({
      ...c,
      accuracy: c.attempted > 0 ? Math.round((c.correct / c.attempted) * 100) : 0,
      scorePct: c.total > 0 ? Math.round((c.correct / c.total) * 100) : 0
    }));

    const strongSubjects = subjectResults.filter((s) => s.percentage >= 75);
    const weakSubjects = subjectResults.filter((s) => s.percentage < 60);
    const weakChapters = chapterResults
      .filter((c) => c.wrong > 0 || (c.attempted > 0 && c.accuracy < 70))
      .sort((a, b) => a.accuracy - b.accuracy || b.wrong - a.wrong);

    const repeatedMistakes = mistakes.filter((m) => (m.wrongCount || 0) >= 2 && !m.revised);

    const recommendations = [];
    for (const s of subjectResults) {
      if (s.percentage >= 75) {
        recommendations.push(`Your ${s.name} performance is strong (${s.percentage}%).`);
      } else if (s.percentage < 60) {
        const weakSubChapters = weakChapters.filter((c) => c.subjectId === s.id).slice(0, 3).map((c) => c.title);
        if (weakSubChapters.length > 0) {
          recommendations.push(`${s.name} needs focused practice (${s.percentage}%). Revise: ${weakSubChapters.join(', ')}.`);
        } else {
          recommendations.push(`${s.name} scored ${s.percentage}%. Practice chapters in this section.`);
        }
      }
    }

    if (slowQuestions.length > 0) {
      recommendations.push(`${slowQuestions.length} question(s) took over ${excessiveThresholdSec}s. Practice skipping time-consuming items and returning later.`);
    }
    if (repeatedMistakes.length > 0) {
      recommendations.push(`You have ${repeatedMistakes.length} repeated mistake(s) in your Mistake Notebook.`);
    }
    if (recommendations.length === 0) {
      recommendations.push('Great balanced test! Continue daily study targets and chapter revisions.');
    }

    return {
      subjectResults,
      chapterResults,
      weakChapters,
      strongSubjects,
      weakSubjects,
      slowQuestions,
      repeatedMistakes,
      recommendations
    };
  }

  function renderBarList(items, valueKey = 'percentage', labelKey = 'name') {
    if (!items || items.length === 0) {
      return '<p class="small-note">No data available yet.</p>';
    }
    return items.map((item) => {
      const val = Math.max(0, Math.min(100, Number(item[valueKey]) || 0));
      const color = val >= 75 ? 'var(--success-solid)' : val >= 55 ? 'var(--sky-600)' : 'var(--warning-solid)';
      return `
        <div class="bar-chart-row">
          <div class="bar-chart-label">
            <span>${escapeHtml(item[labelKey])}</span>
            <span>${val}%</span>
          </div>
          <div class="bar-chart-track">
            <div class="bar-chart-fill" style="width:${val}%;background:${color};"></div>
          </div>
        </div>
      `;
    }).join('');
  }

  function renderMockTrendSvg(mockExams) {
    if (!mockExams || mockExams.length === 0) {
      return '<p class="small-note">Complete your first Mock Examination to see your score progression chart.</p>';
    }
    const ordered = [...mockExams].reverse().slice(-8);
    const width = 560;
    const height = 190;
    const padX = 42;
    const padY = 24;
    const innerW = width - padX * 2;
    const innerH = height - padY * 2;

    const points = ordered.map((m, idx) => {
      const x = ordered.length === 1 ? padX + innerW / 2 : padX + (idx / (ordered.length - 1)) * innerW;
      const y = padY + innerH - (Math.max(0, Math.min(100, m.percentage || 0)) / 100) * innerH;
      return { x, y, pct: m.percentage || 0, label: `Mock ${idx + 1}` };
    });

    const polyline = points.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
    const gridLines = [0, 25, 50, 75, 100].map((v) => {
      const y = padY + innerH - (v / 100) * innerH;
      return `
        <line x1="${padX}" y1="${y}" x2="${width - padX}" y2="${y}" stroke="#E2E8F0" stroke-width="1"/>
        <text x="${padX - 8}" y="${y + 4}" text-anchor="end" font-size="11" fill="#64748B">${v}%</text>
      `;
    }).join('');

    const dots = points.map((p) => `
      <circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="5" fill="#0F2547" stroke="#38BDF8" stroke-width="2.5"/>
      <text x="${p.x.toFixed(1)}" y="${(p.y - 10).toFixed(1)}" text-anchor="middle" font-size="11" font-weight="700" fill="#0F2547">${p.pct}%</text>
      <text x="${p.x.toFixed(1)}" y="${height - 4}" text-anchor="middle" font-size="11" fill="#475569">${p.label}</text>
    `).join('');

    return `
      <div class="svg-chart-wrap">
        <svg viewBox="0 0 ${width} ${height}" role="img" aria-label="Mock test score progress chart" style="width:100%;max-width:600px;height:auto;">
          ${gridLines}
          ${points.length > 1 ? `<polyline fill="none" stroke="#0284C7" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" points="${polyline}"/>` : ''}
          ${dots}
        </svg>
      </div>
    `;
  }

  function getFullMockUnlockStatus(statsOrInputs = {}) {
    const stats = (statsOrInputs && typeof statsOrInputs.totalChapters === 'number')
      ? statsOrInputs
      : buildChapterAndSubjectStats(statsOrInputs);
    const totalChapters = Number(stats?.totalChapters || 0);
    const chaptersCompleted = Number(stats?.chaptersCompleted || 0);
    const remainingChapters = Math.max(0, totalChapters - chaptersCompleted);
    const locked = totalChapters > 0 && chaptersCompleted < totalChapters;
    const subjectStats = Array.isArray(stats?.subjectStats) ? stats.subjectStats : [];
    const pendingSubjects = subjectStats.filter((s) => (s.completedChapters || 0) < (s.totalChapters || 0));
    return {
      unlocked: !locked,
      locked,
      chaptersCompleted,
      totalChapters,
      remainingChapters,
      progressPct: totalChapters > 0 ? Math.round((chaptersCompleted / totalChapters) * 100) : 100,
      pendingSubjects
    };
  }

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  global.ARAnalytics = {
    computeStreak,
    buildChapterAndSubjectStats,
    getFullMockUnlockStatus,
    computeDashboardSummary,
    analyzeMockTest,
    renderBarList,
    renderMockTrendSvg,
    escapeHtml
  };
})(window);
