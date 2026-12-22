/* =========================================================
   ALI RAJA | dashboard.js
   Clean 5-second App Home Screen (Section 6):
   - Welcome message
   - Today's study plan & Daily completion target
   - Continue Learning
   - Quick Chapter Test & Full JMI Mock Test
   - Latest score & Overall syllabus progress
   - Recommended revision
   ========================================================= */

(function (global) {
  'use strict';

  async function renderDashboard(container) {
    const [settings, subjects, questions, attempts, mockExams, studyLogs, mistakes, activeExam, chapterStates, chapterTests, dailyChapterExams, studyPlan, vocabWords, bookmarkedIds, targetExamDate, parentAssignedTests] = await Promise.all([
      global.ARStorage.getSettings(),
      global.ARStorage.getSubjects(),
      global.ARStorage.getQuestions(),
      global.ARStorage.getAllAttempts(),
      global.ARStorage.getAllMockResults(),
      global.ARStorage.getAllStudyLogs(),
      global.ARStorage.getAllMistakes(),
      global.ARStorage.getActiveExam(),
      global.ARStorage.getAllChapterStates(),
      global.ARStorage.getChapterTestResults(),
      global.ARStorage.getDailyChapterExamResults(),
      global.ARStorage.getStudyPlan(),
      global.ARStorage.getAllVocabulary(),
      global.ARStorage.getBookmarkedQuestionIds ? global.ARStorage.getBookmarkedQuestionIds() : [],
      global.ARStorage.getKV('jmiExamTargetDate', '2027-05-15'),
      global.ARStorage.getParentAssignedTests ? global.ARStorage.getParentAssignedTests() : []
    ]);
    const pendingParentTests = (parentAssignedTests || []).filter((t) => t && t.status !== 'completed');

    const summary = global.ARAnalytics.computeDashboardSummary({
      subjects,
      questions,
      attempts,
      mockExams,
      studyLogs,
      mistakes,
      settings,
      chapterStates,
      chapterTests,
      dailyChapterExams
    });

    const esc = global.ARAnalytics.escapeHtml;
    const ico = (name, size = 18) => (global.ARApp?.ico ? global.ARApp.ico(name, size) : '');
    const subjectMeta = (idOrKey) => {
      const k = String(idOrKey || '').toLowerCase();
      if (k.includes('math')) return { icon: 'math', tone: 'is-indigo' };
      if (k.includes('science')) return { icon: 'science', tone: 'is-green' };
      if (k.includes('history')) return { icon: 'history', tone: 'is-amber' };
      if (k.includes('geo')) return { icon: 'geography', tone: 'is-teal' };
      if (k.includes('civics') || k.includes('explor') || k.includes('social')) return { icon: 'civics', tone: 'is-sky' };
      return { icon: 'english', tone: 'is-rose' };
    };
    const latestScoreText = summary.latestMock
      ? `${summary.latestMock.score}/${summary.latestMock.maxScore} (${summary.latestMock.percentage}%)`
      : 'No mock yet';
    const goalReached = summary.todayQuestions >= summary.dailyGoal;
    const continueCh = summary.continueChapter;
    const recChapter = summary.weakChapters[0] || null;
    const wods = global.ARVocab?.pickWordsOfDay
      ? global.ARVocab.pickWordsOfDay(vocabWords, 5)
      : (global.ARVocab?.pickWordOfDay && global.ARVocab.pickWordOfDay(vocabWords) ? [global.ARVocab.pickWordOfDay(vocabWords)] : []);
    const wod = wods[0] || null;
    const hr = new Date().getHours();
    const timeGreeting = hr >= 4 && hr < 12
      ? 'Good Morning'
      : (hr >= 12 && hr < 17 ? 'Good Afternoon' : (hr >= 17 && hr < 21 ? 'Good Evening' : 'Good Night'));
    const chapterLookup = new Map(subjects.flatMap((s) => (s.chapters || []).map((c) => [c.id, { ...c, subjectName: s.shortName || s.name }])));
    const assignedChapters = (Array.isArray(studyPlan?.targetChapterIds) ? studyPlan.targetChapterIds : [])
      .map((id) => chapterLookup.get(id))
      .filter(Boolean);
    const priorityCh = settings.priorityChapterId ? chapterLookup.get(settings.priorityChapterId) : null;
    const priorityChStat = priorityCh ? (summary.chapterStats[priorityCh.id] || {}) : null;
    const scheduleSummary = global.ARSchedule?.getLiveScheduleSummary
      ? global.ARSchedule.getLiveScheduleSummary(new Date(), settings?.timetableConfig || null)
      : null;
    const dailyMission = global.ARSchedule?.getDailyFourChapterMission
      ? await global.ARSchedule.getDailyFourChapterMission(subjects, summary.chapterStats, new Date(), { settings, studyPlan, chapterStates })
      : null;
    const minutesPct = Math.min(100, Math.round(((summary.todayMinutes || 0) / Math.max(1, summary.dailyMinutesGoal || 45)) * 100));
    const memoryQueue = global.ARStudentTools?.computeMemoryRevisionQueue
      ? global.ARStudentTools.computeMemoryRevisionQueue({ subjects, chapterStates, chapterStats: summary.chapterStats, mistakes })
      : [];
    const resolvedExamDate = settings.targetExamDate || targetExamDate || '2027-05-15';
    const jmiScoreboard = global.ARStudentTools?.computeJmiEntranceScoreboard
      ? global.ARStudentTools.computeJmiEntranceScoreboard(summary, resolvedExamDate)
      : null;
    const fmtActLabel = (sec, fallbackMin = 0) => {
      const s = Math.max(0, Math.round(Number(sec) || 0));
      if (s === 0 && fallbackMin > 0) return `${fallbackMin}m`;
      return s >= 60 ? `${Math.round(s / 60)}m` : `${s}s`;
    };
    const mockLock = global.ARAnalytics.getFullMockUnlockStatus(summary);
    const hideMockResume = Boolean(activeExam && activeExam.examType === 'mock_exam' && mockLock.locked);

    const resumeHtml = (activeExam && !hideMockResume) ? `
      <div class="notice-banner is-warning" style="margin-bottom:16px;justify-content:space-between;align-items:center;flex-wrap:wrap;">
        <div>
          <strong>Examination In Progress</strong><br>
          <span class="small-note">${esc(activeExam.title)} — ${activeExam.questions.length} Qs saved locally.</span>
        </div>
        <button type="button" class="btn btn-primary btn-sm" id="dash-resume-exam">Resume Exam</button>
      </div>
    ` : '';

    container.innerHTML = `
      ${resumeHtml}

      <section class="card card-navy hero-banner hero-banner-premium">
        <div class="hero-grid">
          <div>
            <div class="row-wrap" style="gap:8px;margin-bottom:8px;">
              <span class="hero-eyebrow" style="margin:0;">${ico('sparkles', 13)} YOUR JMI STUDY SPACE</span>
              <span class="hero-pill" style="gap:5px;">${ico('flame', 13)} Streak: ${summary.streak}d</span>
              <span class="hero-pill" style="gap:5px;">${ico('book', 13)} ${summary.overallPrepPct}% Syllabus</span>
              <span class="hero-pill" style="gap:5px;background:rgba(251,191,36,0.22);color:#fef3c7;border:1px solid rgba(251,191,36,0.4);">⭐ ${Number(settings.rewardStars || 0)} Stars</span>
            </div>
            <div class="hero-jmi-strip" id="dash-jmi-live-strip" style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-bottom:8px;">
              <span class="hero-pill" id="dash-jmi-countdown" style="background:rgba(245,158,11,0.22);border:1px solid rgba(251,191,36,0.45);color:#fef3c7;font-weight:800;">
                &#9203; JMI 2027: ${jmiScoreboard ? `${jmiScoreboard.daysLeft}d left` : 'Loading...'}
              </span>
              <span class="hero-pill" id="dash-jmi-clock" style="background:rgba(14,165,233,0.2);border:1px solid rgba(56,189,248,0.4);color:#e0f2fe;font-weight:700;">
                &#128339; --:--:--
              </span>
              <span class="hero-pill hidden" id="dash-hero-focus-live" style="background:rgba(16,185,129,0.24);border:1px solid rgba(52,211,153,0.45);color:#d1fae5;font-weight:800;"></span>
            </div>
            <h1 class="hero-title">Assalamu Alaikum &bull; ${timeGreeting}, ${esc(settings.studentName)}</h1>
            <p class="hero-sub">
              ${studyPlan && studyPlan.focusNote
                ? `<strong>Parent&rsquo;s Focus:</strong> ${esc(studyPlan.focusNote)}`
                : `Complete ${summary.dailyGoal} Class 8 NCERT questions and ${summary.dailyMinutesGoal} minutes of focused study today.`}
            </p>
            ${settings.latestRewardNote && settings.latestRewardAt && (Date.now() - Number(settings.latestRewardAt)) < 86400000 ? `
              <div style="margin:0 0 10px;padding:7px 11px;border-radius:10px;background:rgba(251,191,36,0.18);border:1px solid rgba(251,191,36,0.35);color:#fef3c7;font-size:0.84rem;font-weight:700;">
                ⭐ Parent&rsquo;s Praise: &ldquo;${esc(settings.latestRewardNote)}&rdquo;
              </div>
            ` : ''}
            <div class="row-wrap" style="gap:8px;">
              ${continueCh ? `
                <button type="button" class="btn btn-sky" id="dash-continue-btn">
                  ${ico('play', 16)} Continue learning
                </button>
              ` : ''}
              <button type="button" class="btn btn-secondary" id="dash-buddy-btn">${ico('sparkles', 16)} Ask AI Tutor</button>
              <button type="button" class="btn btn-secondary" id="dash-focus-btn">${ico('clock', 16)} Focus Timer</button>
            </div>
          </div>

          <div class="goal-panel">
            <div class="goal-top">
              <span class="goal-label" style="display:inline-flex;align-items:center;gap:6px;">${ico('target', 15)} Today&rsquo;s questions</span>
              <span class="goal-value">${summary.todayQuestions} / ${summary.dailyGoal} Qs</span>
            </div>
            <div class="progress-track progress-track-light" role="progressbar" aria-valuenow="${summary.dailyProgressPct}" aria-valuemin="0" aria-valuemax="100">
              <div class="progress-fill progress-fill-sky" style="width:${summary.dailyProgressPct}%;"></div>
            </div>
            <div class="goal-top" style="margin-top:12px;">
              <span class="goal-label" style="font-size:0.78rem;display:inline-flex;align-items:center;gap:5px;">${ico('clock', 13)} Study time today</span>
              <span class="goal-value" style="font-size:0.9rem;">${summary.todayEffectiveMin} / ${summary.dailyMinutesGoal} min</span>
            </div>
            <div class="progress-track progress-track-light" style="height:6px;" role="progressbar" aria-valuenow="${minutesPct}" aria-valuemin="0" aria-valuemax="100">
              <div class="progress-fill" style="width:${minutesPct}%;background:#34D399;"></div>
            </div>
            <div class="row-wrap" style="gap:6px;margin-top:8px;" id="dash-today-study-breakdown">
              <span class="hero-pill" style="font-size:0.72rem;padding:2px 8px;background:rgba(16,185,129,0.22);color:#d1fae5;">✓ Active: ${fmtActLabel(summary.todayActiveSec, summary.todayEffectiveMin)}</span>
              <span class="hero-pill" style="font-size:0.72rem;padding:2px 8px;background:rgba(245,158,11,0.2);color:#fef3c7;">⏸ Idle: ${fmtActLabel(summary.todayIdleSec, 0)}</span>
              <span class="hero-pill" style="font-size:0.72rem;padding:2px 8px;background:rgba(56,189,248,0.2);color:#e0f2fe;">🎯 Focus: ${summary.todayFocusSessions || 0}x (${Math.round((summary.todayFocusSec || 0) / 60)}m)</span>
            </div>
            <p style="margin:10px 0 0;font-size:0.82rem;color:var(--sky-100);">
              ${goalReached
                ? 'Target reached today! Keep your Class 8 streak shining.'
                : `${summary.dailyGoal - summary.todayQuestions} more Qs for today’s goal.`}
            </p>
          </div>
        </div>
      </section>

      <section class="dash-snapshot-strip" aria-label="Quick Study Snapshot">
        <button type="button" class="snap-tile" data-nav="learn">
          <div class="snap-top">
            <span class="snap-label">Chapters</span>
            <span class="stu-ico-badge is-sky">${ico('book', 16)}</span>
          </div>
          <strong class="snap-value">${summary.chaptersCompleted}/${summary.totalChapters}</strong>
          <span class="snap-sub">${summary.overallPrepPct}% mastery</span>
        </button>
        <button type="button" class="snap-tile" data-nav="performance">
          <div class="snap-top">
            <span class="snap-label">Accuracy</span>
            <span class="stu-ico-badge is-green">${ico('check', 16)}</span>
          </div>
          <strong class="snap-value">${summary.averageAccuracy}%</strong>
          <span class="snap-sub">${summary.totalQuestionsPracticed} Qs solved</span>
        </button>
        <button type="button" class="snap-tile" data-nav="mistakes">
          <div class="snap-top">
            <span class="snap-label">Mistakes</span>
            <span class="stu-ico-badge is-amber">${ico('alert', 16)}</span>
          </div>
          <strong class="snap-value">${summary.totalMistakes}</strong>
          <span class="snap-sub">Review &amp; master</span>
        </button>
        <button type="button" class="snap-tile" data-nav="practice">
          <div class="snap-top">
            <span class="snap-label">Starred</span>
            <span class="stu-ico-badge is-indigo">${ico('bookmark', 16)}</span>
          </div>
          <strong class="snap-value">${bookmarkedIds.length}</strong>
          <span class="snap-sub">Important Qs</span>
        </button>
        <button type="button" class="snap-tile" data-nav="vocab">
          <div class="snap-top">
            <span class="snap-label">Vocab</span>
            <span class="stu-ico-badge is-teal">${ico('dictionary', 16)}</span>
          </div>
          <strong class="snap-value">${vocabWords.length}</strong>
          <span class="snap-sub">Saved words</span>
        </button>
      </section>

      ${priorityCh && !priorityChStat?.isCompleted ? `
        <section class="card" style="margin-bottom:18px;border-left:4px solid #f59e0b;background:var(--warning-bg);">
          <div class="row-wrap" style="justify-content:space-between;align-items:center;gap:12px;">
            <div class="row-wrap" style="gap:10px;align-items:center;flex:1 1 220px;min-width:0;">
              <span class="stu-action-ico is-amber">${ico('target', 20)}</span>
              <div style="flex:1;min-width:0;">
                <span class="badge badge-warning">PINNED BY PARENT &bull; COMPLETE FIRST</span>
                <h2 class="section-heading" style="margin:4px 0 0;">${esc(priorityCh.title)}</h2>
                <div class="small-note">${esc(priorityCh.subjectName)} &bull; ${priorityChStat?.sectionsCompletedCount || 0}/5 sections completed</div>
              </div>
            </div>
            <button type="button" class="btn btn-primary btn-sm" id="dash-open-priority">${ico('play', 14)} Open Priority Chapter &rarr;</button>
          </div>
        </section>
      ` : ''}

      ${dailyMission ? `
        <section class="card card-sky" style="margin-bottom:18px;" id="dash-daily-mission-card">
          <div class="row-wrap" style="justify-content:space-between;align-items:center;margin-bottom:10px;gap:10px;">
            <div class="row-wrap" style="gap:11px;align-items:center;flex:1 1 220px;min-width:0;">
              <span class="stu-action-ico ${dailyMission.completedCount >= 4 ? 'is-green' : 'is-sky'}">${ico('target', 20)}</span>
              <div style="flex:1;min-width:0;">
                <span class="badge ${dailyMission.isSundayRevisionOnly ? 'badge-warning' : (dailyMission.completedCount >= 4 ? 'badge-success' : 'badge-navy')}">
                  ${dailyMission.isSundayRevisionOnly
                    ? 'Sunday Revision Day • No New Syllabus'
                    : `Daily Sequence: ${dailyMission.completedCount}/4 Completed`}
                </span>
                <h2 class="section-heading" style="margin:4px 0 0;">
                  ${dailyMission.isSundayRevisionOnly
                    ? 'Aaj Sirf Revision & Weekly Test'
                    : '1. SST &rarr; 2. Science &rarr; 3. English &rarr; 4. Maths'}
                </h2>
                <p class="small-note" style="margin:2px 0 0;">
                  ${dailyMission.isSundayRevisionOnly
                    ? 'Mon–Sat ke <80% aur 80–89% accuracy wale chapters hi revise honge.'
                    : 'Ek subject complete hone ke baad hi agla unlock hoga. &lt;80% wale chapters next day auto-assign hote hain.'}
                </p>
              </div>
            </div>
            <div class="row-wrap" style="gap:6px;align-items:center;">
              <button type="button" class="btn btn-secondary btn-sm" id="dash-voice-alert-btn" title="Hear Hindi voice status">🔊 Voice Alert</button>
              <span class="badge badge-sky">${Math.round((dailyMission.completedCount / Math.max(1, dailyMission.totalCount)) * 100)}%</span>
            </div>
          </div>
          <div class="progress-track" style="margin-bottom:12px;">
            <div class="progress-fill" style="width:${dailyMission.totalCount > 0 ? Math.round((dailyMission.completedCount / dailyMission.totalCount) * 100) : 100}%;"></div>
          </div>
          ${dailyMission.items.length === 0 ? `
            <div class="notice-banner is-info" style="margin:0;">
              ${dailyMission.isSundayRevisionOnly
                ? 'Aaj Sunday hai &mdash; koi naya syllabus assign nahi hua. Sirf revision chapters (&lt;90%) ya Parent ke assigned chapters hi yahan aayenge.'
                : 'Aaj koi chapter assign nahi hai. Parent apne dashboard se koi bhi chapter assign kar sakte hain.'}
            </div>
          ` : `
          <div class="assigned-chapters-grid">
            ${dailyMission.items.map((item, idx) => {
              const ch = item.chapter;
              if (!ch) return '';
              const sm = subjectMeta(item.key || ch.subjectId);
              const isLockedSeq = Boolean(item.locked && !dailyMission.isSundayRevisionOnly);
              const overrideBadge = item.overrideReason === 'parent_override'
                ? '<span class="badge badge-navy" style="font-size:0.65rem;margin-left:4px;">Parent Assigned</span>'
                : (item.overrideReason === 'weak_retry'
                  ? '<span class="badge badge-danger" style="font-size:0.65rem;margin-left:4px;">&lt;80% Auto-Retry</span>'
                  : (item.overrideReason === 'priority'
                    ? '<span class="badge badge-warning" style="font-size:0.65rem;margin-left:4px;">★ Priority</span>'
                    : (item.overrideReason === 'study_plan'
                      ? '<span class="badge badge-navy" style="font-size:0.65rem;margin-left:4px;">Parent Plan</span>'
                      : '')));
              return `
                <div class="stack" style="gap:6px;min-width:0;${isLockedSeq ? 'opacity:0.72;' : ''}">
                  <button type="button" class="assigned-ch-pill ${item.completed ? 'is-done' : ''}" ${isLockedSeq ? `data-locked-seq="${esc(item.label)}" data-locked-by="${esc(item.lockedByLabel)}" style="cursor:not-allowed;border-style:dashed;"` : `data-open-mission-ch="${esc(ch.id)}" data-open-mission-tab="${esc(item.nextTab)}"`}>
                    <div class="row-wrap" style="gap:10px;align-items:center;flex-wrap:nowrap;flex:1 1 0;min-width:0;">
                      <span class="stu-ico-badge ${isLockedSeq ? 'is-amber' : sm.tone}">${isLockedSeq ? ico('lock', 16) : ico(sm.icon, 17)}</span>
                      <div style="text-align:left;flex:1;min-width:0;">
                        <div class="small-note" style="font-weight:700;">
                          ${idx + 1}. ${esc(item.label)} &bull; ${esc(ch.subjectName)} (${item.trackCompletedCount}/${item.trackTotalChapters})${overrideBadge}
                        </div>
                        <strong style="color:var(--navy-900);display:block;">${esc(ch.title)}</strong>
                        <div class="small-note" style="margin-top:2px;">
                          ${isLockedSeq
                            ? `🔒 Locked — pehle ${esc(item.lockedByLabel)} complete karo`
                            : (item.completed
                              ? '✓ 5/5 complete'
                              : `${item.sectionsCompletedCount}/5 done &bull; ${esc(item.nextTabLabel)}`)}
                        </div>
                      </div>
                    </div>
                    <span class="badge ${isLockedSeq ? 'badge-neutral' : (item.completed ? 'badge-success' : 'badge-sky')}">
                      ${isLockedSeq ? 'Locked 🔒' : (item.completed ? 'Done ✓' : 'Open &rarr;')}
                    </span>
                  </button>
                  ${!isLockedSeq && item.completed && item.nextIncompleteChapter && !dailyMission.isSundayRevisionOnly ? `
                    <button type="button" class="btn btn-sky btn-sm" style="width:100%;justify-content:space-between;" data-open-mission-ch="${esc(item.nextIncompleteChapter.id)}" data-open-mission-tab="${esc(item.nextIncompleteTab?.tab || 'notes')}">
                      <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">Start Next: ${esc(item.nextIncompleteChapter.title)}</span>
                      <span>&rarr;</span>
                    </button>
                  ` : ''}
                </div>
              `;
            }).join('')}
          </div>
          `}
        </section>
      ` : ''}

      ${jmiScoreboard ? `
        <section class="card dash-jmi-card" style="margin-bottom:18px;" aria-label="JMI 2027 Countdown and Subject Target Scoreboard">
          <div class="row-wrap" style="justify-content:space-between;align-items:center;gap:12px;margin-bottom:12px;">
            <div class="row-wrap" style="gap:11px;align-items:center;flex:1 1 220px;min-width:0;">
              <span class="stu-action-ico is-indigo">${ico('trophy', 20)}</span>
              <div style="flex:1;min-width:0;">
                <span class="badge badge-navy">JMI Entrance 2027 Readiness</span>
                <h2 class="section-heading" style="margin:4px 0 0;">
                  ${jmiScoreboard.daysLeft} Days Left &bull; Score: ${jmiScoreboard.totalProjected}/100
                </h2>
              </div>
            </div>
            <div class="row-wrap" style="gap:8px;align-items:center;">
              <label class="small-note" for="dash-target-date" style="font-weight:700;display:inline-flex;align-items:center;gap:5px;">${ico('calendar', 14)} Exam Date:</label>
              <input id="dash-target-date" type="date" class="input" style="padding:5px 8px;font-size:0.82rem;width:auto;" value="${esc(jmiScoreboard.targetDateIso)}">
            </div>
          </div>
          <div class="jmi-pillars-grid">
            ${jmiScoreboard.pillars.map((p) => `
              <div class="jmi-pillar-tile">
                <div class="row-wrap" style="justify-content:space-between;margin-bottom:5px;gap:6px;">
                  <strong style="color:var(--navy-900);font-size:0.86rem;">${esc(p.label)}</strong>
                  <span class="badge ${p.pct >= 75 ? 'badge-success' : (p.pct >= 45 ? 'badge-sky' : 'badge-warning')}">${p.projectedMarks}/${p.maxMarks}</span>
                </div>
                <div class="progress-track" style="height:7px;">
                  <div class="progress-fill" style="width:${p.pct}%;"></div>
                </div>
                <div class="small-note" style="margin-top:5px;">Done ${p.doneCh}/${p.totalCh} ch &bull; Acc ${p.avgAcc}%</div>
              </div>
            `).join('')}
          </div>
          <div class="row-wrap" style="margin-top:12px;padding-top:10px;border-top:1px solid var(--border-light);justify-content:space-between;gap:10px;">
            <span class="small-note">Boost speed &amp; quick revision before 70s/Q tests:</span>
            <div class="row-wrap" style="gap:8px;">
              <button type="button" class="btn btn-secondary btn-sm" id="dash-vault-btn">${ico('bookmark', 14)} Formulas Vault</button>
              <button type="button" class="btn btn-primary btn-sm" id="dash-sprint-btn">${ico('zap', 14)} Speed Sprint &rarr;</button>
            </div>
          </div>
        </section>
      ` : ''}

      ${(settings?.showAutoRevisionQueue === true && memoryQueue.length > 0) ? `
        <section class="card dash-memory-card" style="margin-bottom:18px;" aria-label="Smart Memory Revision Queue">
          <div class="row-wrap" style="justify-content:space-between;margin-bottom:10px;gap:10px;">
            <div class="row-wrap" style="gap:10px;align-items:center;flex:1 1 220px;min-width:0;">
              <span class="stu-action-ico is-amber">${ico('repeat', 20)}</span>
              <div style="flex:1;min-width:0;">
                <span class="badge badge-warning">Spaced Repetition</span>
                <h2 class="section-heading" style="margin:4px 0 0;">Revise Again Today (Don&rsquo;t Forget!)</h2>
              </div>
            </div>
            <span class="small-note">Chapters needing accuracy boost</span>
          </div>
          <div class="assigned-chapters-grid">
            ${memoryQueue.map((item) => {
              const sm = subjectMeta(item.chapter.subjectId || item.subjectName);
              return `
                <button type="button" class="assigned-ch-pill" data-rev-q-ch="${esc(item.chapter.id)}" data-rev-q-tab="${esc(item.tab)}">
                  <div class="row-wrap" style="gap:10px;align-items:center;flex-wrap:nowrap;flex:1 1 0;min-width:0;">
                    <span class="stu-ico-badge ${sm.tone}">${ico(sm.icon, 16)}</span>
                    <div style="text-align:left;flex:1;min-width:0;">
                      <div class="small-note" style="font-weight:700;">${esc(item.subjectName)}</div>
                      <strong style="color:var(--navy-900);display:block;">${esc(item.chapter.title)}</strong>
                      <div style="margin-top:3px;"><span class="badge ${item.badgeCls}">${esc(item.reason)}</span></div>
                    </div>
                  </div>
                  <span class="btn btn-secondary btn-sm">Revise &rarr;</span>
                </button>
              `;
            }).join('')}
          </div>
        </section>
      ` : ''}

      ${pendingParentTests.length > 0 ? `
        <section class="card" style="margin-bottom:20px;border-left:4px solid var(--navy-900);background:var(--sky-50);">
          <div class="row-wrap" style="justify-content:space-between;margin-bottom:10px;gap:10px;">
            <div class="row-wrap" style="gap:10px;align-items:center;flex:1 1 220px;min-width:0;">
              <span class="stu-action-ico is-amber">${ico('bell', 20)}</span>
              <div style="flex:1;min-width:0;">
                <span class="badge badge-warning">Special Test Assigned by Parent</span>
                <h2 class="section-heading" style="margin:4px 0 0;">Parent Scheduled Tests (${pendingParentTests.length} Pending)</h2>
              </div>
            </div>
            <span class="small-note">Complete today before bedtime</span>
          </div>
          <div class="stack" style="gap:8px;">
            ${pendingParentTests.map((t) => {
              const chIds = Array.isArray(t.chapterIds) ? t.chapterIds : [];
              const fallbackNames = Array.isArray(t.chapterNames) ? t.chapterNames : [];
              const chLabels = chIds.map((cid, idx) => {
                const info = chapterLookup.get(cid);
                return info ? `${info.name} (${info.subjectName})` : (fallbackNames[idx] || cid);
              });
              const qCount = t.customQuestionsCount || (Array.isArray(t.customQuestions) && t.customQuestions.length) || t.questionCount || 25;
              return `
              <div class="card card-compact" style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;background:var(--white);">
                <div style="flex:1;min-width:220px;">
                  <strong style="color:var(--navy-900);">${esc(t.title)}</strong>
                  <div class="small-note">
                    ${qCount} Qs &bull; ${esc(t.difficultyMode || 'Mixed')}${t.mistakesOnly ? ' &bull; Pending Mistakes Focus' : ''}${t.hasCustomQuestions ? ' &bull; Custom JSON Qs' : ''} &bull; Due: ${esc(t.dueDateKey || 'Today')}
                  </div>
                  ${chLabels.length > 0 ? `
                    <div style="display:flex;flex-wrap:wrap;gap:5px;margin-top:6px;">
                      ${chLabels.map((lbl) => `<span class="badge" style="background:rgba(15,23,42,0.06);color:var(--navy-900);font-size:0.75rem;padding:2px 8px;">${esc(lbl)}</span>`).join('')}
                    </div>
                  ` : ''}
                </div>
                <button type="button" class="btn btn-primary btn-sm" data-start-parent-test="${esc(t.testId)}">${ico('play', 14)} Start Test &rarr;</button>
              </div>
              `;
            }).join('')}
          </div>
        </section>
      ` : ''}

      ${assignedChapters.length > 0 ? `
        <section class="card assigned-chapters-card" style="margin-bottom:20px;">
          <div class="row-wrap" style="justify-content:space-between;margin-bottom:10px;gap:10px;">
            <div class="row-wrap" style="gap:10px;align-items:center;flex:1 1 220px;min-width:0;">
              <span class="stu-action-ico is-teal">${ico('target', 20)}</span>
              <div style="flex:1;min-width:0;">
                <span class="badge badge-navy">Assigned by Parent Today</span>
                <h2 class="section-heading" style="margin:4px 0 0;">Today&rsquo;s Target Chapters (${assignedChapters.length})</h2>
              </div>
            </div>
            <span class="small-note">Complete Notes, Video, Vocab &amp; NCERT Test</span>
          </div>
          <div class="assigned-chapters-grid">
            ${assignedChapters.map((ch) => {
              const st = summary.chapterStats[ch.id] || {};
              const sm = subjectMeta(ch.subjectId || ch.subjectName);
              return `
                <button type="button" class="assigned-ch-pill ${st.isCompleted ? 'is-done' : ''}" data-open-assigned="${esc(ch.id)}">
                  <div class="row-wrap" style="gap:10px;align-items:center;flex-wrap:nowrap;flex:1 1 0;min-width:0;">
                    <span class="stu-ico-badge ${sm.tone}">${ico(sm.icon, 16)}</span>
                    <div style="text-align:left;flex:1;min-width:0;">
                      <div class="small-note" style="font-weight:700;">${esc(ch.subjectName)}</div>
                      <strong style="color:var(--navy-900);display:block;">${esc(ch.title)}</strong>
                    </div>
                  </div>
                  <span class="badge ${st.isCompleted ? 'badge-success' : 'badge-sky'}">${st.isCompleted ? 'Done ✓' : 'Open &rarr;'}</span>
                </button>
              `;
            }).join('')}
          </div>
        </section>
      ` : ''}

      <section class="grid-3" style="margin-bottom:20px;" aria-label="Quick Actions">
        <button type="button" class="action-card" id="dash-quick-chapter-test">
          <div>
            <div class="stu-action-head">
              <span class="stu-action-ico is-sky">${ico('practice', 20)}</span>
              <span class="badge badge-sky">Practice</span>
            </div>
            <h2 class="action-card-title" style="margin-top:10px;">Practice a chapter</h2>
            <p class="action-card-desc">Choose one chapter and try a short or full test.</p>
          </div>
          <div class="action-card-meta">
            <span>${continueCh ? esc(continueCh.shortName || continueCh.title) : 'Choose a subject'}</span>
            <span>Open &rarr;</span>
          </div>
        </button>

        <button type="button" class="action-card ${mockLock.locked ? 'action-card-locked' : 'action-card-featured'}" ${mockLock.locked ? 'id="dash-mock-locked-btn"' : 'data-nav="tests"'}>
          <div>
            <div class="stu-action-head">
              <span class="stu-action-ico ${mockLock.locked ? 'is-amber' : 'is-indigo'}">${ico(mockLock.locked ? 'alert' : 'tests', 20)}</span>
              <span class="badge ${mockLock.locked ? 'badge-warning' : 'badge-sky'}">
                ${mockLock.locked ? `🔒 Locked • ${mockLock.chaptersCompleted}/${mockLock.totalChapters}` : 'Exam practice'}
              </span>
            </div>
            <h2 class="action-card-title" style="margin-top:10px;">Full JMI mock exam</h2>
            <p class="action-card-desc">
              ${mockLock.locked
                ? `Har chapter (5/5 sections) complete hone ke baad hi khulega — ${mockLock.remainingChapters} chapters baaki hain.`
                : 'Try a complete JMI-style exam and check your score.'}
            </p>
            ${mockLock.locked ? `
              <div class="progress-track" style="height:6px;margin-top:10px;">
                <div class="progress-fill" style="width:${mockLock.progressPct}%;"></div>
              </div>
            ` : ''}
          </div>
          <div class="action-card-meta">
            <span>${mockLock.locked ? `${mockLock.progressPct}% syllabus complete` : `Last score: ${esc(latestScoreText)}`}</span>
            <span>${mockLock.locked ? 'Locked 🔒' : 'View exams &rarr;'}</span>
          </div>
        </button>

        <button type="button" class="action-card" id="dash-rec-rev-btn">
          <div>
            <div class="stu-action-head">
              <span class="stu-action-ico ${summary.totalMistakes > 0 ? 'is-amber' : 'is-green'}">${ico('repeat', 20)}</span>
              <span class="badge ${summary.totalMistakes > 0 ? 'badge-warning' : 'badge-success'}">Recommended Revision</span>
            </div>
            <h2 class="action-card-title" style="margin-top:10px;">
              ${recChapter ? esc(recChapter.title.replace(/^Chapter \d+:\s*/i, '')) : 'Mistake Notebook'}
            </h2>
            <p class="action-card-desc">
              ${recChapter
                ? `Accuracy ${recChapter.accuracy}% — review AI notes &amp; mistakes.`
                : `${summary.totalMistakes} pending mistake(s) to master.`}
            </p>
          </div>
          <div class="action-card-meta">
            <span>${summary.chaptersCompleted}/${summary.totalChapters} Chapters Done</span>
            <span>Revise &rarr;</span>
          </div>
        </button>
      </section>

      <section class="card card-sky" style="margin-bottom:20px;">
        <div class="row-wrap" style="justify-content:space-between;align-items:center;gap:14px;">
          <div class="row-wrap" style="gap:12px;align-items:center;flex:1 1 240px;min-width:0;">
            <span class="stu-action-ico is-indigo">${ico('sparkles', 22)}</span>
            <div style="flex:1;min-width:0;">
              <span class="badge badge-navy">Gemini AI • Class 8</span>
              <h2 class="action-card-title" style="margin-top:6px;">Selected-Chapter Exam</h2>
              <p class="action-card-desc">Choose chapters for a 25-question mixed exam (Easy + Moderate + Hard, 70s/question).</p>
            </div>
          </div>
          <button type="button" class="btn btn-primary" id="dash-open-ai-exam">${ico('sparkles', 15)} Choose Chapters</button>
        </div>
      </section>

      <section class="timetable-card live-schedule-card" style="margin-bottom:20px;">
        <div class="row-wrap" style="gap:12px;align-items:center;flex:1;min-width:220px;">
          <span class="stu-action-ico is-green">${ico('calendar', 21)}</span>
          <div style="flex:1;min-width:190px;">
            <div class="row-wrap" style="gap:8px;align-items:center;">
              <span class="badge ${scheduleSummary?.currentBlock ? 'badge-success' : 'badge-navy'}">
                ${scheduleSummary?.currentBlock ? '<span class="stu-live-dot"></span> LIVE NOW' : (scheduleSummary?.dayLabel || 'Mon–Sat + Sunday Plan')}
              </span>
              ${scheduleSummary?.currentBlock ? `
                <span class="small-note" style="font-weight:700;color:var(--navy-900);">
                  ${global.ARSchedule.displayTime(scheduleSummary.currentBlock.start)} – ${global.ARSchedule.displayTime(scheduleSummary.currentBlock.end)}
                  (${scheduleSummary.minutesLeft}m left)
                </span>
              ` : ''}
            </div>
            <h2 class="action-card-title" style="margin-top:6px;">
              ${scheduleSummary?.currentBlock ? esc(scheduleSummary.currentBlock.title) : 'Daily study timetable'}
            </h2>
            <p class="action-card-desc">
              ${scheduleSummary?.nextBlock
                ? `Next up at ${global.ARSchedule.displayTime(scheduleSummary.nextBlock.start)}: <strong>${esc(scheduleSummary.nextBlock.title)}</strong>`
                : 'Interactive daily schedule with chapter focus tracking and Sunday revision slots.'}
            </p>
          </div>
        </div>
        <button type="button" class="btn btn-primary btn-sm" id="dash-view-timetable">${ico('clock', 15)} Open Timetable</button>
      </section>

      <dialog id="dash-ai-exam-dialog" style="width:min(760px, calc(100% - 24px));max-height:88vh;padding:0;border:1px solid var(--border-light);border-radius:8px;color:var(--text-primary);">
        <div class="card" style="margin:0;max-height:88vh;overflow:auto;">
          <div class="row-wrap" style="justify-content:space-between;align-items:flex-start;gap:12px;">
            <div>
              <span class="badge badge-navy">Gemini AI • Class 8 level</span>
              <h2 class="section-heading" style="margin:10px 0 4px;">Choose Exam Chapters</h2>
              <p class="small-note">25 questions • 29m 10s total (70s per question) • Easy + Moderate + Hard mixed • Option locks after selection.</p>
            </div>
            <button type="button" class="btn btn-ghost btn-sm" id="dash-close-ai-exam" aria-label="Close chapter selection">Close</button>
          </div>
          <div class="difficulty-selector difficulty-selector-4" role="radiogroup" aria-label="Question difficulty" style="margin:14px 0;">
            <button type="button" class="difficulty-option active" data-ai-difficulty="Mixed" aria-pressed="true">Mixed (E+M+H)</button>
            <button type="button" class="difficulty-option" data-ai-difficulty="Easy" aria-pressed="false">Easy</button>
            <button type="button" class="difficulty-option" data-ai-difficulty="Moderate" aria-pressed="false">Moderate</button>
            <button type="button" class="difficulty-option" data-ai-difficulty="Hard" aria-pressed="false">Hard</button>
          </div>
          <div class="form-field" style="margin:14px 0;">
            <label class="form-label" for="dash-ai-chapter-search">Search chapters</label>
            <input id="dash-ai-chapter-search" class="input" type="search" placeholder="Type a chapter or subject name">
          </div>
          <div class="row-wrap" style="justify-content:space-between;margin-bottom:10px;">
            <span class="small-note" id="dash-ai-selected-count" aria-live="polite">0 chapters selected</span>
            <button type="button" class="btn btn-secondary btn-sm" id="dash-ai-select-visible">Select visible</button>
          </div>
          <div id="dash-ai-chapter-list" style="max-height:42vh;overflow:auto;border:1px solid var(--border-light);border-radius:6px;padding:8px;">
            ${subjects.map((subject) => `
              <details data-ai-subject="${esc(subject.name)}" style="padding:8px;border-bottom:1px solid var(--border-light);">
                <summary style="cursor:pointer;font-weight:700;">${esc(subject.name)} <span class="small-note">(${(subject.chapters || []).length})</span></summary>
                <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:4px 12px;padding:8px 0 0;">
                  ${(subject.chapters || []).map((chapter) => `
                    <label data-ai-chapter-label="${esc(`${subject.name} ${chapter.title}`.toLowerCase())}" style="display:flex;align-items:flex-start;gap:8px;padding:6px;cursor:pointer;">
                      <input type="checkbox" data-ai-chapter value="${esc(chapter.id)}" style="margin-top:3px;">
                      <span>
                        ${esc(chapter.title)}
                        ${chapter.ncertPdf && chapter.ncertPdf.uploadId
                          ? '<span class="badge badge-success" style="font-size:0.66rem;margin-left:4px;">PDF ✓</span>'
                          : '<span class="badge badge-warning" style="font-size:0.66rem;margin-left:4px;">No PDF</span>'}
                      </span>
                    </label>
                  `).join('')}
                </div>
              </details>
            `).join('')}
          </div>
          <div id="dash-ai-exam-error" class="notice-banner is-warning hidden" role="alert" style="margin-top:12px;"></div>
          <div class="row-wrap" style="justify-content:flex-end;margin-top:16px;">
            <button type="button" class="btn btn-primary btn-lg" id="dash-start-ai-exam" disabled>Generate from NCERT &amp; Start Test</button>
          </div>
        </div>
      </dialog>

      ${wods.length > 0 ? `
        <section class="card card-sky" style="margin-bottom:18px;">
          <div class="row-wrap" style="justify-content:space-between;align-items:center;gap:10px;">
            <div class="row-wrap" style="gap:10px;align-items:center;">
              <span class="stu-action-ico is-teal">${ico('dictionary', 20)}</span>
              <div>
                <span class="badge badge-navy">Today&rsquo;s ${wods.length} Words</span>
                <div class="small-note" style="margin-top:3px;">Tap any word to see full meaning or listen</div>
              </div>
            </div>
            <div class="row-wrap" style="gap:6px;">
              <button type="button" class="btn btn-secondary btn-sm" id="dash-dict-btn">${ico('dictionary', 14)} Dictionary</button>
              <button type="button" class="btn btn-secondary btn-sm" id="dash-vocab-btn">${ico('book', 14)} Vocabulary &rarr;</button>
            </div>
          </div>
          <div class="wod-grid">
            ${wods.map((w, idx) => `
              <div class="wod-pill">
                <div class="wod-pill-text" data-dash-wod-open="${idx}">
                  <strong>${esc(w.word)}</strong>
                  <span>${esc(w.hindiMeaning || w.englishMeaning || '')}</span>
                </div>
                ${global.ARSpeech && global.ARSpeech.isSupported() ? `
                  <button type="button" class="btn btn-subtle btn-sm" data-dash-wod-speak="${idx}" style="min-height:30px;padding:4px 8px;" aria-label="Listen ${esc(w.word)}">${ico('volume', 14)}</button>
                ` : ''}
              </div>
            `).join('')}
          </div>
        </section>
      ` : ''}

      <section aria-label="10 Independent Syllabus Sections">
        <h2 class="section-heading">
          <span style="display:inline-flex;align-items:center;gap:8px;">${ico('book', 19)} Your subjects and chapters</span>
          <span class="small-note">${summary.overallPrepPct}% complete</span>
        </h2>
        <p class="page-subtitle" style="margin:-8px 0 14px;">Pick a subject, then open a chapter to learn and practise.</p>
        <div class="grid-2">
          ${subjects.map((sub) => {
            const st = summary.subjectStats.find((x) => x.id === sub.id) || { completedChapters: 0, totalChapters: (sub.chapters || []).length, accuracy: null };
            const pct = st.totalChapters > 0 ? Math.round((st.completedChapters / st.totalChapters) * 100) : 0;
            const sm = subjectMeta(sub.id || sub.name);
            return `
              <button type="button" class="card card-compact action-card stu-subject-card" style="gap:10px;" data-open-section="${esc(sub.id)}">
                <div class="row-wrap" style="justify-content:space-between;width:100%;align-items:center;gap:10px;">
                  <div class="row-wrap" style="gap:11px;align-items:center;flex-wrap:nowrap;min-width:0;">
                    <span class="stu-action-ico ${sm.tone}">${ico(sm.icon, 21)}</span>
                    <div style="text-align:left;min-width:0;">
                      <strong style="color:var(--navy-900);display:block;font-size:0.98rem;">${esc(sub.name)}</strong>
                      <span class="small-note">Done: ${st.completedChapters}/${st.totalChapters} &bull; Acc: ${st.accuracy !== null ? st.accuracy + '%' : '—'}</span>
                    </div>
                  </div>
                  <span class="badge ${pct >= 100 ? 'badge-success' : 'badge-sky'}">${st.totalChapters} Units</span>
                </div>
                <div class="progress-track">
                  <div class="progress-fill" style="width:${pct}%;"></div>
                </div>
              </button>
            `;
          }).join('')}
        </div>
      </section>
    `;

    container.querySelector('#dash-continue-btn')?.addEventListener('click', () => {
      if (continueCh) global.ARApp.navigate('chapter', { chapterId: continueCh.id, tab: 'video' });
    });

    // Live JMI countdown + live clock right above Ali Raja
    (function startHeroLiveCountdown() {
      const stripEl = container.querySelector('#dash-jmi-live-strip');
      const cdEl = container.querySelector('#dash-jmi-countdown');
      const clkEl = container.querySelector('#dash-jmi-clock');
      const focusEl = container.querySelector('#dash-hero-focus-live');
      if (!stripEl || !cdEl || !clkEl) return;
      const targetMs = new Date(`${resolvedExamDate}T09:00:00`).getTime();
      const pad = (n) => String(Math.max(0, n)).padStart(2, '0');
      let timerId = null;

      function tick() {
        if (!document.body.contains(stripEl)) {
          if (timerId) global.clearInterval(timerId);
          return;
        }
        const now = new Date();
        if (Number.isFinite(targetMs)) {
          const diff = Math.max(0, targetMs - now.getTime());
          const d = Math.floor(diff / 86400000);
          const h = Math.floor((diff % 86400000) / 3600000);
          const m = Math.floor((diff % 3600000) / 60000);
          const s = Math.floor((diff % 60000) / 1000);
          cdEl.textContent = diff > 0
            ? `⏳ JMI Exam: ${d}d ${pad(h)}h ${pad(m)}m ${pad(s)}s left`
            : '🎯 JMI Exam Day!';
        }
        clkEl.textContent = `🕒 ${now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}`;
        const fStatus = global.ARStudentTools?.getFocusStatus?.();
        if (focusEl && fStatus) {
          if (fStatus.running) {
            const fm = Math.floor(fStatus.remainingSec / 60);
            const fs = fStatus.remainingSec % 60;
            focusEl.textContent = `🎯 Focus: ${pad(fm)}:${pad(fs)}`;
            focusEl.classList.remove('hidden');
          } else if (fStatus.remainingSec < fStatus.totalSec && fStatus.remainingSec > 0) {
            const fm = Math.floor(fStatus.remainingSec / 60);
            const fs = fStatus.remainingSec % 60;
            focusEl.textContent = `⏸ Focus: ${pad(fm)}:${pad(fs)}`;
            focusEl.classList.remove('hidden');
          } else {
            focusEl.classList.add('hidden');
          }
        }
      }
      tick();
      timerId = global.setInterval(tick, 1000);
    })();
    container.querySelector('#dash-open-priority')?.addEventListener('click', () => {
      if (priorityCh) global.ARApp.navigate('chapter', { chapterId: priorityCh.id, tab: 'notes' });
    });

    container.querySelector('#dash-buddy-btn')?.addEventListener('click', () => {
      global.ARStudyBuddy.openStudyBuddy({ chapter: continueCh || null });
    });
    container.querySelector('#dash-focus-btn')?.addEventListener('click', () => {
      global.ARStudentTools?.openFocusTimerModal();
    });
    container.querySelector('#dash-vault-btn')?.addEventListener('click', () => {
      global.ARApp.navigate('vault');
    });
    container.querySelector('#dash-sprint-btn')?.addEventListener('click', () => {
      global.ARApp.navigate('sprint');
    });
    container.querySelector('#dash-target-date')?.addEventListener('change', async (ev) => {
      const val = ev.target.value;
      if (val) {
        await global.ARStorage.setKV('jmiExamTargetDate', val);
        renderDashboard(container);
      }
    });
    container.querySelectorAll('[data-rev-q-ch]').forEach((btn) => {
      btn.addEventListener('click', () => {
        global.ARApp.navigate('chapter', {
          chapterId: btn.getAttribute('data-rev-q-ch'),
          tab: btn.getAttribute('data-rev-q-tab') || 'notes'
        });
      });
    });

    container.querySelector('#dash-quick-chapter-test')?.addEventListener('click', () => {
      if (continueCh) global.ARApp.navigate('chapter', { chapterId: continueCh.id, tab: 'test' });
      else global.ARApp.navigate('tests');
    });

    container.querySelector('#dash-rec-rev-btn')?.addEventListener('click', () => {
      if (recChapter) global.ARApp.navigate('chapter', { chapterId: recChapter.id, tab: 'revision' });
      else global.ARApp.navigate('mistakes');
    });

    container.querySelector('#dash-vocab-btn')?.addEventListener('click', () => {
      global.ARApp.navigate('vocab');
    });
    container.querySelector('#dash-dict-btn')?.addEventListener('click', () => {
      global.ARApp.navigate('dictionary');
    });
    container.querySelectorAll('[data-dash-wod-open]').forEach((el) => {
      el.addEventListener('click', () => {
        const w = wods[Number(el.getAttribute('data-dash-wod-open'))];
        if (w && global.ARVocab?.openWordPopup) global.ARVocab.openWordPopup(w);
        else if (w) global.ARApp.navigate('dictionary', { word: w.word });
      });
    });
    container.querySelectorAll('[data-dash-wod-speak]').forEach((btn) => {
      btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        const w = wods[Number(btn.getAttribute('data-dash-wod-speak'))];
        if (w && global.ARSpeech) {
          global.ARSpeech.primeForGesture?.();
          global.ARSpeech.speakBilingual(
            `${w.word}. ${w.englishMeaning || ''}`,
            `${w.hindiMeaning || ''}. ${w.hindiDefinition || ''}`
          );
        }
      });
    });
    container.querySelectorAll('[data-open-mission-ch]').forEach((btn) => {
      btn.addEventListener('click', () => {
        global.ARApp.navigate('chapter', {
          chapterId: btn.getAttribute('data-open-mission-ch'),
          tab: btn.getAttribute('data-open-mission-tab') || 'notes'
        });
      });
    });
    container.querySelectorAll('[data-locked-seq]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const label = btn.getAttribute('data-locked-seq') || 'this subject';
        const lockedByLabel = btn.getAttribute('data-locked-by') || 'previous subject';
        const msg = `Pehle ${lockedByLabel} complete karo, uske baad ${label} unlock hoga.`;
        global.ARApp.showToast(`🔒 ${msg}`, 'warning');
        global.ARSchedule?.announceVoiceEvent?.('sequence_locked', { label, lockedByLabel }, { force: true });
      });
    });
    container.querySelector('#dash-voice-alert-btn')?.addEventListener('click', () => {
      if (!dailyMission || !global.ARSchedule?.announceVoiceEvent) return;
      if (dailyMission.isSundayRevisionOnly) {
        global.ARSchedule.announceVoiceEvent('sunday_revision', { revisionCount: summary.weakChapters?.length || 0 }, { force: true });
      } else if (dailyMission.allCompleted) {
        global.ARSchedule.announceVoiceEvent('daily_complete', {}, { force: true });
      } else {
        const pendingLabels = dailyMission.items.filter((i) => !i.completed).map((i) => i.label);
        const active = dailyMission.activeTrack;
        if (active) {
          const nextIdx = active.sequenceIndex + 1;
          const nextLabel = dailyMission.items[nextIdx]?.label || '';
          global.ARSchedule.announceVoiceEvent('subject_start', { label: active.label, nextLabel, pendingLabels }, { force: true });
        } else {
          global.ARSchedule.announceVoiceEvent('pending_reminder', { pendingLabels }, { force: true });
        }
      }
      global.ARApp.showToast('🔊 Voice reminder played', 'info');
    });
    container.querySelectorAll('[data-open-assigned]').forEach((btn) => {
      btn.addEventListener('click', () => {
        global.ARApp.navigate('chapter', { chapterId: btn.getAttribute('data-open-assigned'), tab: 'video' });
      });
    });
    container.querySelector('#dash-view-timetable')?.addEventListener('click', () => {
      global.ARSchedule.openTimetable();
    });

    const aiExamDialog = container.querySelector('#dash-ai-exam-dialog');
    const aiChapterChecks = [...container.querySelectorAll('[data-ai-chapter]')];
    const aiSelectedCount = container.querySelector('#dash-ai-selected-count');
    const aiStartButton = container.querySelector('#dash-start-ai-exam');
    const aiCloseButton = container.querySelector('#dash-close-ai-exam');
    const aiExamError = container.querySelector('#dash-ai-exam-error');
    let selectedAiDifficulty = 'Mixed';
    const updateAiSelection = () => {
      const selectedCount = aiChapterChecks.filter((checkbox) => checkbox.checked).length;
      aiSelectedCount.textContent = `${selectedCount} chapter${selectedCount === 1 ? '' : 's'} selected`;
      aiStartButton.disabled = selectedCount === 0 || selectedCount > 20;
    };

    container.querySelector('#dash-open-ai-exam')?.addEventListener('click', () => aiExamDialog.showModal());
    container.querySelector('#dash-close-ai-exam')?.addEventListener('click', () => aiExamDialog.close());
    container.querySelectorAll('[data-ai-difficulty]').forEach((button) => {
      button.addEventListener('click', () => {
        selectedAiDifficulty = button.getAttribute('data-ai-difficulty');
        container.querySelectorAll('[data-ai-difficulty]').forEach((option) => {
          const isSelected = option === button;
          option.classList.toggle('active', isSelected);
          option.setAttribute('aria-pressed', String(isSelected));
        });
      });
    });
    container.querySelector('#dash-ai-chapter-search')?.addEventListener('input', (event) => {
      const term = event.target.value.trim().toLowerCase();
      container.querySelectorAll('[data-ai-chapter-label]').forEach((label) => {
        label.hidden = !label.getAttribute('data-ai-chapter-label').includes(term);
      });
      container.querySelectorAll('[data-ai-subject]').forEach((details) => {
        const hasVisibleChapter = [...details.querySelectorAll('[data-ai-chapter-label]')].some((label) => !label.hidden);
        details.hidden = term.length > 0 && !hasVisibleChapter;
        if (term.length > 0 && hasVisibleChapter) details.open = true;
      });
    });
    container.querySelector('#dash-ai-select-visible')?.addEventListener('click', () => {
      const visibleUnchecked = aiChapterChecks.filter((checkbox) => !checkbox.checked && !checkbox.closest('label').hidden);
      const capacity = 20 - aiChapterChecks.filter((checkbox) => checkbox.checked).length;
      visibleUnchecked.slice(0, Math.max(0, capacity)).forEach((checkbox) => { checkbox.checked = true; });
      updateAiSelection();
    });
    aiChapterChecks.forEach((checkbox) => checkbox.addEventListener('change', () => {
      if (checkbox.checked && aiChapterChecks.filter((item) => item.checked).length > 20) {
        checkbox.checked = false;
        global.ARApp.showToast('Select no more than 20 chapters.', 'warning');
      }
      updateAiSelection();
    }));
    aiStartButton?.addEventListener('click', async () => {
      if (!navigator.onLine || !global.ARApi?.getCsrfToken()) {
        global.ARApp.showToast('Connect online and sign in to generate Gemini questions.', 'warning');
        return;
      }
      const chapterIds = aiChapterChecks.filter((checkbox) => checkbox.checked).map((checkbox) => checkbox.value);
      const allChaptersById = new Map(subjects.flatMap((s) => (s.chapters || []).map((c) => [c.id, c])));
      const missingPdfChapters = chapterIds
        .map((id) => allChaptersById.get(id))
        .filter((ch) => !ch || !ch.ncertPdf || !ch.ncertPdf.uploadId);

      if (missingPdfChapters.length > 0) {
        aiExamDialog?.close();
        global.ARApp.showNcertRequiredPopup(missingPdfChapters);
        return;
      }

      aiExamError.classList.add('hidden');
      aiExamError.textContent = '';
      aiStartButton.disabled = true;
      aiCloseButton.disabled = true;
      aiStartButton.textContent = 'Generating 0/25 from NCERT PDF...';
      try {
        await global.ARExamination.launchSelectedChaptersExam(container, chapterIds, selectedAiDifficulty, (progress) => {
          aiStartButton.textContent = `Generating ${progress.generated}/25...`;
          aiSelectedCount.textContent = `Chapter ${progress.chapterIndex}/${progress.chapterTotal}: ${progress.chapterName}`;
        });
      } catch (error) {
        if (error && error.code === 'NCERT_PDF_REQUIRED') {
          aiExamDialog?.close();
          global.ARApp.showNcertRequiredPopup(error.missingChapters || []);
        } else {
          aiExamError.textContent = error.message || 'Could not generate the exam paper.';
          aiExamError.classList.remove('hidden');
          global.ARApp.showToast(error.message || 'Could not generate the exam paper.', 'danger');
        }
        updateAiSelection();
      } finally {
        aiCloseButton.disabled = false;
        aiStartButton.textContent = 'Generate from NCERT & Start Test';
      }
    });

    container.querySelectorAll('[data-nav]').forEach((btn) => {
      btn.addEventListener('click', () => global.ARApp.navigate(btn.getAttribute('data-nav')));
    });

    container.querySelector('#dash-mock-locked-btn')?.addEventListener('click', () => {
      const esc = global.ARAnalytics.escapeHtml;
      const topPending = (mockLock.pendingSubjects || []).slice(0, 6).map((s) => (
        `<li style="margin:4px 0;"><strong>${esc(s.shortName || s.name)}:</strong> ${s.completedChapters}/${s.totalChapters} chapters done (${s.totalChapters - s.completedChapters} left)</li>`
      )).join('');
      global.ARApp.openCustomDialog(
        '🔒 Full JMI Mock Test Locked',
        `
          <div class="notice-banner is-warning" style="margin-bottom:12px;">
            <div>
              <strong>${mockLock.chaptersCompleted} / ${mockLock.totalChapters} Chapters Complete (${mockLock.progressPct}%)</strong><br>
              <span class="small-note">Jab tak har chapter ke 5/5 sections complete nahi hote (${mockLock.remainingChapters} chapters baaki hain), Full JMI Mock Test option nahi khulega.</span>
            </div>
          </div>
          ${topPending ? `<ul class="concept-list" style="margin:0 0 12px;">${topPending}</ul>` : ''}
          <p class="small-note" style="margin:0;">Chapter Tests, Daily MCQ aur PYQ Papers (Tests tab me) aap abhi bhi de sakte hain.</p>
        `,
        [
          { label: 'Close', className: 'btn btn-secondary', close: true },
          { label: 'Complete Chapters →', className: 'btn btn-primary', id: 'dash-lock-go-learn' }
        ]
      );
      document.getElementById('dash-lock-go-learn')?.addEventListener('click', () => {
        global.ARApp.closeDialog();
        global.ARApp.navigate('learn');
      });
    });

    container.querySelectorAll('[data-open-section]').forEach((btn) => {
      btn.addEventListener('click', () => {
        global.ARApp.navigate('learn', { subjectFilter: btn.getAttribute('data-open-section') });
      });
    });

    container.querySelector('#dash-resume-exam')?.addEventListener('click', () => {
      global.ARApp.navigate('exam', { autoResume: true });
    });

    container.querySelectorAll('[data-start-parent-test]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const testId = btn.getAttribute('data-start-parent-test');
        const spec = pendingParentTests.find((t) => t.testId === testId);
        if (!spec || !global.ARExamination?.launchParentAssignedTest) return;
        btn.disabled = true;
        btn.textContent = 'Preparing...';
        try {
          await global.ARExamination.launchParentAssignedTest(container, spec);
        } catch (err) {
          global.ARApp.showToast(err.message || 'Could not start parent assigned test.', 'danger');
          btn.disabled = false;
          btn.textContent = 'Start Test →';
        }
      });
    });
  }

  global.ARDashboard = { renderDashboard };
})(window);
