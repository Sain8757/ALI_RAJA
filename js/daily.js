/* =========================================================
   ALI RAJA | daily.js
   Encouraging 20-MCQ Mixed Daily Challenge with
   daily score, accuracy, streak, and 7-day weekly progress.
   ========================================================= */

(function (global) {
  'use strict';

  const LETTERS = ['A', 'B', 'C', 'D'];

  function seededHash(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function pickDailyQuestions(questions, subjects, dateKey, count = 20) {
    const cleanPool = (questions || []).filter((q) => q && !q.disabledByParent && !q.isPyq && !String(q.chapterId || '').startsWith('pyq-'));
    const activePool = cleanPool.length >= count ? cleanPool : (questions || []).filter((q) => q && !q.disabledByParent);
    if (activePool.length <= count) return [...activePool];
    const sortedByHash = [...activePool].sort((a, b) => {
      const ha = seededHash(`${dateKey}:${a.id}`);
      const hb = seededHash(`${dateKey}:${b.id}`);
      return ha - hb;
    });

    const perSub = Math.max(1, Math.floor(count / Math.max(1, subjects.length)));
    const picked = [];
    const used = new Set();
    for (const s of subjects) {
      const subItems = sortedByHash.filter((q) => q.subject === s.id).slice(0, perSub);
      for (const q of subItems) {
        if (picked.length >= count) break;
        picked.push(q);
        used.add(q.id);
      }
    }
    for (const q of sortedByHash) {
      if (picked.length >= count) break;
      if (!used.has(q.id)) picked.push(q);
    }
    return picked;
  }

  async function setTodaysChallengeQuestions(preferredQuestions) {
    const today = global.ARStorage.todayKey();
    const [subjects, allQuestions] = await Promise.all([
      global.ARStorage.getSubjects(),
      global.ARStorage.getQuestions()
    ]);
    const questionMap = new Map(allQuestions.map((question) => [question.id, question]));
    const uploadedQuestions = preferredQuestions
      .map((question) => questionMap.get(question.id))
      .filter(Boolean);
    const selectedUploaded = pickDailyQuestions(uploadedQuestions, subjects, `${today}:uploaded`, 20);
    const selectedIds = new Set(selectedUploaded.map((question) => question.id));
    const remainingQuestions = allQuestions.filter((question) => !selectedIds.has(question.id));
    const selectedRemaining = pickDailyQuestions(remainingQuestions, subjects, today, 20 - selectedUploaded.length);
    const dailySet = [...selectedUploaded, ...selectedRemaining].sort((a, b) => (
      seededHash(`${today}:daily-order:${a.id}`) - seededHash(`${today}:daily-order:${b.id}`)
    ));

    await global.ARStorage.saveDailyChallengeState(today, {
      dateKey: today,
      questionIds: dailySet.map((question) => question.id),
      answers: {},
      index: 0,
      completed: false,
      score: 0,
      accuracy: 0
    });
    return selectedUploaded.length;
  }

  function getLast7Days() {
    const list = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      list.push({
        dateKey: global.ARStorage.todayKey(d),
        label: d.toLocaleDateString(undefined, { weekday: 'short' })
      });
    }
    return list;
  }

  async function renderDailyChallenge(container) {
    const today = global.ARStorage.todayKey();
    const [subjects, questions, studyLogs, allDaily, savedToday, bookmarkedIds] = await Promise.all([
      global.ARStorage.getSubjects(),
      global.ARStorage.getQuestions(),
      global.ARStorage.getAllStudyLogs(),
      global.ARStorage.getAllDailyChallenges(),
      global.ARStorage.getDailyChallengeState(today),
      global.ARStorage.getBookmarkedQuestionIds ? global.ARStorage.getBookmarkedQuestionIds() : []
    ]);
    const bookmarkedSet = new Set(Array.isArray(bookmarkedIds) ? bookmarkedIds : []);
    let questionEnterMs = Date.now();

    const subMap = Object.fromEntries(subjects.map((s) => [s.id, s.shortName || s.name]));
    let state = savedToday;
    if (!state) {
      const dailySet = pickDailyQuestions(questions, subjects, today, 20);
      state = {
        dateKey: today,
        questionIds: dailySet.map((q) => q.id),
        answers: {},
        index: 0,
        completed: false,
        score: 0,
        accuracy: 0
      };
      await global.ARStorage.saveDailyChallengeState(today, state);
    }

    const qMap = new Map(questions.map((q) => [q.id, q]));
    const challengeQuestions = state.questionIds.map((id) => qMap.get(id)).filter(Boolean);
    const streak = global.ARAnalytics.computeStreak(studyLogs);
    const weekDays = getLast7Days();
    const esc = global.ARAnalytics.escapeHtml;

    const weekStripHtml = `
      <div class="card card-compact" style="margin-bottom:18px;">
        <div class="row-wrap" style="justify-content:space-between;margin-bottom:10px;">
          <strong style="color:var(--navy-900);">Weekly Challenge Progress</strong>
          <span class="badge badge-sky">Current Streak: ${streak} day(s)</span>
        </div>
        <div style="display:grid;grid-template-columns:repeat(7, minmax(0, 1fr));gap:8px;">
          ${weekDays.map((day) => {
            const dRec = allDaily[day.dateKey];
            const logRec = studyLogs.find((l) => l.dateKey === day.dateKey);
            const done = (dRec && dRec.completed) || (logRec && logRec.questionsPracticed >= 20);
            const partial = !done && ((dRec && Object.keys(dRec.answers || {}).length > 0) || (logRec && logRec.questionsPracticed > 0));
            return `
              <div style="text-align:center;padding:8px 4px;border-radius:10px;border:1px solid ${done ? 'var(--success-border)' : 'var(--border-light)'};background:${done ? 'var(--success-bg)' : partial ? 'var(--sky-50)' : 'var(--white)'};">
                <div style="font-size:0.75rem;font-weight:700;color:var(--text-secondary);">${esc(day.label)}</div>
                <div style="margin-top:4px;font-size:0.95rem;font-weight:800;color:${done ? 'var(--success-text)' : 'var(--navy-900)'};">
                  ${done ? '✓' : partial ? '•' : '—'}
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    `;

    if (challengeQuestions.length === 0) {
      container.innerHTML = `<div class="card empty-state"><h3>No Questions Available</h3><p class="small-note">Questions are loading or unavailable offline.</p></div>`;
      return;
    }

    if (state.completed) {
      container.innerHTML = `
        <div class="question-shell">
          <div class="page-header">
            <div>
              <h1 class="page-title">Daily 20 Challenge</h1>
              <p class="page-subtitle">Mixed section warmup for ${esc(today)}</p>
            </div>
            <button type="button" class="btn btn-secondary btn-sm" id="daily-back-btn">&larr; Practice Hub</button>
          </div>

          ${weekStripHtml}

          <div class="card card-navy" style="text-align:center;margin-bottom:18px;">
            <span class="badge badge-sky">Today's Challenge Completed</span>
            <h2 class="hero-title" style="margin-top:10px;">${state.score} / ${challengeQuestions.length} Correct (${state.accuracy}%)</h2>
            <p class="hero-sub" style="margin:6px auto 0;">
              ${state.accuracy >= 80
                ? 'Fantastic consistency, Ali Raja! Your daily habit is paying off.'
                : 'Well done finishing today\'s 20 questions! Check your Mistake Notebook to turn misses into strengths.'}
            </p>
          </div>

          <div class="card" style="text-align:center;">
            <div class="row-wrap" style="justify-content:center;gap:10px;">
              <button type="button" class="btn btn-primary" id="daily-mistakes-btn">Review Mistakes</button>
              <button type="button" class="btn btn-secondary" id="daily-replay-btn">Practice Today's Set Again</button>
              <button type="button" class="btn btn-subtle" id="daily-practice-btn">&larr; Practice Hub</button>
            </div>
          </div>
        </div>
      `;

      container.querySelector('#daily-back-btn').addEventListener('click', () => global.ARApp.goBack('practice'));
      container.querySelector('#daily-practice-btn')?.addEventListener('click', () => global.ARApp.navigate('practice'));
      container.querySelector('#daily-mistakes-btn').addEventListener('click', () => global.ARApp.navigate('mistakes'));
      container.querySelector('#daily-replay-btn').addEventListener('click', async () => {
        state.answers = {};
        state.index = 0;
        state.completed = false;
        await global.ARStorage.saveDailyChallengeState(today, state);
        renderDailyChallenge(container);
      });
      return;
    }

    const q = challengeQuestions[state.index] || challengeQuestions[0];
    const selected = state.answers[q.id];
    const isAnswered = selected !== undefined;
    const isCorrect = isAnswered && selected === q.correctIndex;
    const answeredTotal = Object.keys(state.answers).length;
    const pct = Math.round((answeredTotal / challengeQuestions.length) * 100);
    const isStarred = bookmarkedSet.has(q.id);
    questionEnterMs = Date.now();

    container.innerHTML = `
      <div class="question-shell">
        <div class="page-header" style="margin-bottom:14px;">
          <div>
            <h1 class="page-title">Daily 20 Challenge</h1>
            <p class="page-subtitle">Take it at a relaxed pace — ${answeredTotal} of ${challengeQuestions.length} completed today.</p>
          </div>
          <button type="button" class="btn btn-secondary btn-sm" id="daily-back-btn">&larr; Practice Hub</button>
        </div>

        ${weekStripHtml}

        <div class="progress-track" style="margin-bottom:16px;">
          <div class="progress-fill" style="width:${pct}%;"></div>
        </div>

        <div class="card">
          <div class="question-meta-bar">
            <span class="badge badge-navy">Daily Q${state.index + 1} / ${challengeQuestions.length}</span>
            <div class="row-wrap" style="gap:6px;">
              <span class="badge badge-sky">${esc(subMap[q.subject] || q.subject)}</span>
              <span class="badge badge-neutral">${esc(q.difficulty)}</span>
              ${global.ARSpeech?.isSupported() ? '<button type="button" class="btn btn-sm btn-subtle" id="daily-listen-btn" title="Listen Question">&#128266;</button>' : ''}
              <button type="button" class="btn btn-sm btn-sky" id="daily-hint-btn">&#128161; Hint</button>
              <button type="button" class="btn btn-sm btn-secondary" id="daily-roughpad-btn">&#9999;&#65039; Rough Pad</button>
              <button type="button" class="btn btn-sm ${isStarred ? 'btn-warning' : 'btn-subtle'}" id="daily-star-btn">${isStarred ? '★ Starred' : '☆ Star'}</button>
            </div>
          </div>

          <div id="daily-hint-box" class="notice-banner is-info hidden" style="margin-bottom:14px;">
            <div><strong>Concept Hint:</strong> ${esc(q.concept || `Focus on the Class 8 NCERT concept in "${q.topic || subMap[q.subject] || 'this topic'}".`)}</div>
          </div>
          <div id="daily-roughpad-wrap" class="hidden" style="margin-bottom:14px;"></div>

          <div class="question-text">${esc(q.question)}</div>

          <div class="options-list">
            ${q.options.map((opt, idx) => {
              let cls = 'option-btn';
              if (isAnswered) {
                if (idx === q.correctIndex) cls += ' is-correct';
                else if (idx === selected) cls += ' is-wrong';
              }
              return `
                <button type="button" class="${cls}" data-daily-opt="${idx}" ${isAnswered ? 'disabled' : ''}>
                  <span class="option-key">${LETTERS[idx]}</span>
                  <span class="option-label">${esc(opt)}</span>
                </button>
              `;
            }).join('')}
          </div>

          ${isAnswered ? `
            <div class="explanation-box ${isCorrect ? 'is-correct' : 'is-wrong'}">
              <strong>${isCorrect ? 'Spot on!' : `Correct answer: Option ${LETTERS[q.correctIndex]}`}</strong>
              <p style="margin:6px 0 0;">${esc(q.explanation)}</p>
            </div>
          ` : ''}

          <div class="question-nav-footer">
            <button type="button" class="btn btn-secondary" id="daily-prev-btn" ${state.index === 0 ? 'disabled' : ''}>&larr; Previous</button>
            ${state.index < challengeQuestions.length - 1
              ? '<button type="button" class="btn btn-primary" id="daily-next-btn">Next &rarr;</button>'
              : '<button type="button" class="btn btn-success" id="daily-finish-btn">Complete Challenge</button>'}
          </div>
        </div>
      </div>
    `;

    container.querySelector('#daily-back-btn').addEventListener('click', () => global.ARApp.goBack('practice'));
    container.querySelector('#daily-listen-btn')?.addEventListener('click', () => {
      global.ARSpeech?.speak(`${q.question}. Option A: ${q.options?.[0] || ''}. Option B: ${q.options?.[1] || ''}. Option C: ${q.options?.[2] || ''}. Option D: ${q.options?.[3] || ''}`, 'en-IN');
    });
    container.querySelector('#daily-hint-btn')?.addEventListener('click', () => {
      container.querySelector('#daily-hint-box')?.classList.toggle('hidden');
    });
    let dailyPadInstance = null;
    container.querySelector('#daily-roughpad-btn')?.addEventListener('click', () => {
      const wrap = container.querySelector('#daily-roughpad-wrap');
      if (!wrap) return;
      const willOpen = wrap.classList.contains('hidden');
      wrap.classList.toggle('hidden', !willOpen);
      if (willOpen && !dailyPadInstance && global.ARStudentTools) {
        dailyPadInstance = global.ARStudentTools.createRoughPadWidget(wrap);
      } else if (willOpen && dailyPadInstance) {
        dailyPadInstance.resize();
      }
    });
    container.querySelector('#daily-star-btn')?.addEventListener('click', async () => {
      if (!global.ARStorage.toggleBookmarkedQuestion) return;
      const starred = await global.ARStorage.toggleBookmarkedQuestion(q.id);
      if (starred) bookmarkedSet.add(q.id);
      else bookmarkedSet.delete(q.id);
      const starBtn = container.querySelector('#daily-star-btn');
      if (starBtn) {
        starBtn.textContent = starred ? '★ Starred' : '☆ Star';
        starBtn.className = `btn btn-sm ${starred ? 'btn-warning' : 'btn-subtle'}`;
      }
      global.ARApp.showToast(starred ? 'Question starred for quick revision!' : 'Removed star.', 'success');
    });

    container.querySelector('#daily-prev-btn').addEventListener('click', async () => {
      if (state.index > 0) {
        state.index--;
        await global.ARStorage.saveDailyChallengeState(today, state);
        renderDailyChallenge(container);
      }
    });

    const nextBtn = container.querySelector('#daily-next-btn');
    if (nextBtn) {
      nextBtn.addEventListener('click', async () => {
        if (state.index < challengeQuestions.length - 1) {
          state.index++;
          await global.ARStorage.saveDailyChallengeState(today, state);
          renderDailyChallenge(container);
        }
      });
    }

    const finishBtn = container.querySelector('#daily-finish-btn');
    if (finishBtn) {
      finishBtn.addEventListener('click', async () => {
        const correctCount = challengeQuestions.filter((item) => state.answers[item.id] === item.correctIndex).length;
        state.completed = true;
        state.score = correctCount;
        state.accuracy = Math.round((correctCount / challengeQuestions.length) * 100);
        await global.ARStorage.saveDailyChallengeState(today, state);
        renderDailyChallenge(container);
      });
    }

    container.querySelectorAll('[data-daily-opt]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        if (state.answers[q.id] !== undefined) return;
        const chosen = Number(btn.getAttribute('data-daily-opt'));
        const spentSec = Math.max(2, Math.min(300, Math.round((Date.now() - questionEnterMs) / 1000)));
        state.answers[q.id] = chosen;
        await global.ARStorage.recordAttempt({
          questionId: q.id,
          subject: q.subject,
          chapter: q.chapter,
          topic: q.topic,
          selectedIndex: chosen,
          correctIndex: q.correctIndex,
          isCorrect: chosen === q.correctIndex,
          mode: 'daily',
          timeSpentSec: spentSec,
          questionSnapshot: q
        });
        await global.ARStorage.saveDailyChallengeState(today, state);
        renderDailyChallenge(container);
      });
    });
  }

  global.ARDaily = { renderDailyChallenge, setTodaysChallengeQuestions };
})(window);
