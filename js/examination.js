/* =========================================================
   ALI RAJA | examination.js
   Realistic Computer-Based Test (CBT) Simulator:
   - Configurable 100 Q / 120 Min default
   - Deadline-based timer & full refresh/close recovery
   - Question palette, Mark for Review, Clear Response
   - Auto-save & auto-submit on expiry
   ========================================================= */

(function (global) {
  'use strict';

  const LETTERS = ['A', 'B', 'C', 'D'];
  let examTimer = null;
  let activeExam = null;
  let paletteOpenMobile = false;
  let sectionNameLookup = {};

  function stopExamTimer() {
    if (examTimer) {
      examTimer.stop();
      examTimer = null;
    }
    global.document.body.classList.remove('exam-mode-active');
  }

  function shuffleArray(arr) {
    const copy = [...arr];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  function selectBalancedQuestions(allQuestions, subjects, targetCount) {
    if (allQuestions.length <= targetCount) {
      return shuffleArray(allQuestions);
    }
    const perSubject = Math.max(1, Math.floor(targetCount / Math.max(1, subjects.length)));
    const chosen = [];
    const usedIds = new Set();

    for (const sub of subjects) {
      const subPool = shuffleArray(allQuestions.filter((q) => q.subject === sub.id));
      for (const q of subPool.slice(0, perSubject)) {
        if (chosen.length >= targetCount) break;
        chosen.push(q);
        usedIds.add(q.id);
      }
    }

    const remainder = shuffleArray(allQuestions.filter((q) => !usedIds.has(q.id)));
    for (const q of remainder) {
      if (chosen.length >= targetCount) break;
      chosen.push(q);
    }
    return shuffleArray(chosen);
  }

  function recordCurrentQuestionTime() {
    if (!activeExam) return;
    const now = Date.now();
    const curQ = activeExam.questions[activeExam.currentIndex];
    if (curQ && activeExam.lastSwitchMs) {
      const deltaSec = Math.max(0, Math.round((now - activeExam.lastSwitchMs) / 1000));
      activeExam.questionTimes[curQ.id] = (activeExam.questionTimes[curQ.id] || 0) + Math.min(deltaSec, 900);
    }
    activeExam.lastSwitchMs = now;
  }

  async function persistExam() {
    if (!activeExam) return;
    await global.ARStorage.saveActiveExam(activeExam);
  }

  async function renderExamView(container, options = {}) {
    stopExamTimer();
    const [settings, subjects, questions, savedExam] = await Promise.all([
      global.ARStorage.getSettings(),
      global.ARStorage.getSubjects(),
      global.ARStorage.getQuestions(),
      global.ARStorage.getActiveExam()
    ]);

    sectionNameLookup = Object.fromEntries(subjects.map((s) => [s.id, s.shortName || s.name]));

    if (savedExam && savedExam.questions && savedExam.questions.length > 0) {
      if (Date.now() >= savedExam.deadlineMs) {
        activeExam = savedExam;
        await finalizeExamSubmission(container, true);
        return;
      }
      if (options.autoResume) {
        activeExam = savedExam;
        activeExam.lastSwitchMs = Date.now();
        enterExamSimulator(container);
        return;
      }
    }

    const availableCount = questions.length;
    const configuredTotal = settings.examTotalQuestions || 100;
    const effectiveTotal = Math.min(configuredTotal, availableCount);
    const durationMin = settings.examDurationMinutes || 120;
    const avgSecPerQ = effectiveTotal > 0 ? Math.round((durationMin * 60) / effectiveTotal) : 72;
    const esc = global.ARAnalytics.escapeHtml;

    const resumeBanner = savedExam ? `
      <div class="notice-banner is-warning" style="margin-bottom:18px;justify-content:space-between;align-items:center;flex-wrap:wrap;">
        <div>
          <strong>Unfinished Examination Found</strong><br>
          <span class="small-note">Remaining time: ${global.ARTimer.formatDuration(Math.ceil((savedExam.deadlineMs - Date.now()) / 1000))}. You can continue right where you stopped.</span>
        </div>
        <div class="row-wrap">
          <button type="button" class="btn btn-primary btn-sm" id="exam-resume-btn">Resume Exam</button>
          <button type="button" class="btn btn-danger btn-sm" id="exam-discard-btn">Discard & Start Fresh</button>
        </div>
      </div>
    ` : '';

    container.innerHTML = `
      <div class="page-header">
        <div>
          <h1 class="page-title">Full Mock Examination Simulator</h1>
          <p class="page-subtitle">Realistic Computer-Based Test (CBT) environment for ${esc(settings.examTitle)}.</p>
        </div>
        <button type="button" class="btn btn-secondary btn-sm" id="exam-home-btn">&larr; Dashboard</button>
      </div>

      ${resumeBanner}

      <div class="grid-2" style="align-items:start;">
        <div class="card">
          <h2 class="section-heading">Examination Pattern &amp; Settings</h2>
          <div class="grid-2" style="gap:12px;margin-bottom:16px;">
            <div class="stat-tile">
              <div class="stat-label">Total Questions</div>
              <div class="stat-val">${effectiveTotal}</div>
              <div class="stat-hint">${availableCount < configuredTotal ? `Configured ${configuredTotal}; ${availableCount} in bank` : `Selected from ${availableCount} questions`}</div>
            </div>
            <div class="stat-tile">
              <div class="stat-label">Total Duration</div>
              <div class="stat-val">${durationMin} Min</div>
              <div class="stat-hint">~${avgSecPerQ}s avg per question</div>
            </div>
            <div class="stat-tile">
              <div class="stat-label">Marks / Question</div>
              <div class="stat-val">+${settings.marksPerQuestion}</div>
              <div class="stat-hint">Auto-scored on submit</div>
            </div>
            <div class="stat-tile">
              <div class="stat-label">Negative Marking</div>
              <div class="stat-val">${settings.negativeMarking ? `-${settings.negativeMarkValue}` : 'Disabled'}</div>
              <div class="stat-hint">${settings.negativeMarking ? 'Configured by Admin' : 'Default safe mode'}</div>
            </div>
          </div>

          <h3 style="margin:14px 0 8px;font-size:1rem;color:var(--navy-900);">Question Bank Across 10 Sections</h3>
          <div class="row-wrap" style="margin-bottom:18px;">
            ${subjects.map((s) => {
              const cnt = questions.filter((q) => q.subject === s.id).length;
              return `<span class="badge badge-sky">${esc(s.shortName || s.name)}: ${cnt}</span>`;
            }).join('')}
          </div>

          <button type="button" class="btn btn-primary btn-lg" style="width:100%;" id="exam-start-btn" ${effectiveTotal === 0 ? 'disabled' : ''}>
            Start Full Mock Examination (${effectiveTotal} Qs)
          </button>
        </div>

        <div class="card card-sky">
          <h2 class="section-heading">Time Management &amp; Test Rules</h2>
          <ul class="concept-list" style="margin-top:0;">
            <li><strong>Move freely:</strong> You are never locked to 72 seconds per question. Use <em>Previous</em>, <em>Next</em>, or the Question Palette to jump anywhere.</li>
            <li><strong>Two-Pass Strategy:</strong> Answer clear questions first (~45–60 seconds each), tap <strong>Mark for Review</strong> on tougher questions, and revisit them in the final 20 minutes.</li>
            <li><strong>Auto-Save Protection:</strong> Every answer is saved immediately. If Safari reloads or closes, your exact progress and remaining timer are restored.</li>
            <li><strong>Auto-Submit:</strong> When the countdown reaches <code>00:00</code>, your test submits automatically so no answered questions are lost.</li>
          </ul>
          <div class="notice-banner" style="margin-top:14px;background:var(--white);">
            <span class="small-note">Exam settings (question count, duration, and marking scheme) can be adjusted anytime in the <strong>Admin</strong> panel.</span>
          </div>
        </div>
      </div>
    `;

    container.querySelector('#exam-home-btn').addEventListener('click', () => global.ARApp.navigate('dashboard'));

    const resumeBtn = container.querySelector('#exam-resume-btn');
    if (resumeBtn) {
      resumeBtn.addEventListener('click', () => {
        activeExam = savedExam;
        activeExam.lastSwitchMs = Date.now();
        enterExamSimulator(container);
      });
    }

    const discardBtn = container.querySelector('#exam-discard-btn');
    if (discardBtn) {
      discardBtn.addEventListener('click', async () => {
        const ok = await global.ARApp.confirmDialog(
          'Discard In-Progress Exam?',
          'This will clear your saved answers for the unfinished mock test. Do you want to continue?'
        );
        if (ok) {
          await global.ARStorage.clearActiveExam();
          renderExamView(container);
        }
      });
    }

    container.querySelector('#exam-start-btn').addEventListener('click', async () => {
      if (savedExam) {
        const ok = await global.ARApp.confirmDialog(
          'Start New Mock Exam?',
          'Starting a new examination will replace your unfinished exam session.'
        );
        if (!ok) return;
      }

      const selectedQuestions = selectBalancedQuestions(questions, subjects, effectiveTotal);
      const now = Date.now();
      const durationSec = durationMin * 60;

      activeExam = {
        id: `mock-${now}`,
        title: `${settings.examTitle} — Mock Test`,
        startedAtMs: now,
        deadlineMs: now + durationSec * 1000,
        durationSec,
        marksPerQuestion: settings.marksPerQuestion || 1,
        negativeMarking: Boolean(settings.negativeMarking),
        negativeMarkValue: Number(settings.negativeMarkValue || 0),
        questions: selectedQuestions,
        answers: {},
        markedReview: {},
        questionTimes: {},
        currentIndex: 0,
        lastSwitchMs: now
      };

      await persistExam();
      enterExamSimulator(container);
    });
  }

  function getPaletteStateClass(q) {
    const answered = activeExam.answers[q.id] !== undefined;
    const marked = Boolean(activeExam.markedReview[q.id]);
    if (answered && marked) return 'state-answered-review';
    if (marked) return 'state-review';
    if (answered) return 'state-answered';
    return 'state-unanswered';
  }

  function enterExamSimulator(container) {
    global.document.body.classList.add('exam-mode-active');
    renderExamWorkspace(container);

    if (examTimer) examTimer.stop();
    examTimer = new global.ARTimer.DeadlineTimer({
      deadlineMs: activeExam.deadlineMs,
      startedAtMs: activeExam.startedAtMs,
      onTick: ({ formatted, isWarning, isCritical }) => {
        const pill = container.querySelector('#exam-timer-pill');
        const textEl = container.querySelector('#exam-timer-text');
        if (textEl) textEl.textContent = formatted;
        if (pill) {
          pill.classList.toggle('is-warning', isWarning);
          pill.classList.toggle('is-critical', isCritical);
        }
      },
      onExpire: () => {
        finalizeExamSubmission(container, true);
      }
    });
    examTimer.start();
  }

  function renderExamWorkspace(container) {
    if (!activeExam) return;
    const esc = global.ARAnalytics.escapeHtml;
    const total = activeExam.questions.length;
    const idx = activeExam.currentIndex;
    const q = activeExam.questions[idx];
    const selected = activeExam.answers[q.id];
    const isMarked = Boolean(activeExam.markedReview[q.id]);

    const answeredCount = Object.keys(activeExam.answers).length;
    const markedCount = Object.keys(activeExam.markedReview).filter((k) => activeExam.markedReview[k]).length;
    const unattemptedCount = total - answeredCount;
    const remSec = Math.ceil(Math.max(0, activeExam.deadlineMs - Date.now()) / 1000);

    const optionsHtml = q.options.map((opt, i) => `
      <button type="button" class="option-btn ${selected === i ? 'is-selected' : ''}" data-exam-opt="${i}">
        <span class="option-key">${LETTERS[i]}</span>
        <span class="option-label">${esc(opt)}</span>
      </button>
    `).join('');

    const paletteButtons = activeExam.questions.map((item, pIdx) => {
      const stateCls = getPaletteStateClass(item);
      const curCls = pIdx === idx ? 'is-current' : '';
      return `<button type="button" class="palette-btn ${stateCls} ${curCls}" data-palette-idx="${pIdx}" aria-label="Go to question ${pIdx + 1}">${pIdx + 1}</button>`;
    }).join('');

    container.innerHTML = `
      <div class="exam-topbar" role="region" aria-label="Examination Status Bar">
        <div>
          <div style="font-weight:800;font-size:0.98rem;">ALI RAJA — Mock Examination</div>
          <div style="font-size:0.78rem;color:var(--sky-200);">Question ${idx + 1} of ${total} • Attempted ${answeredCount}/${total}</div>
        </div>

        <div class="row-wrap" style="gap:10px;">
          <div id="exam-timer-pill" class="exam-timer-pill" aria-live="off">
            <span>Time Left:</span>
            <span id="exam-timer-text">${global.ARTimer.formatDuration(remSec)}</span>
          </div>
          <button type="button" class="btn btn-sky btn-sm" id="exam-submit-top-btn">Submit Test</button>
        </div>
      </div>

      <div class="exam-layout">
        <div class="card">
          <div class="question-meta-bar">
            <div class="row-wrap" style="gap:6px;">
              <span class="badge badge-navy">Q${idx + 1}</span>
              <span class="badge badge-sky">${esc(sectionNameLookup[q.subject] || q.subject)}</span>
              <span class="badge badge-neutral">${esc(q.difficulty)}</span>
            </div>
            ${isMarked ? '<span class="badge badge-review">Marked for Review</span>' : ''}
          </div>

          <div class="question-text">${esc(q.question)}</div>

          <div class="options-list">${optionsHtml}</div>

          <div class="question-nav-footer">
            <div class="row-wrap" style="gap:8px;">
              <button type="button" class="btn btn-secondary btn-sm" id="exam-mark-btn">
                ${isMarked ? 'Unmark Review' : 'Mark for Review'}
              </button>
              <button type="button" class="btn btn-ghost btn-sm" id="exam-clear-btn" ${selected === undefined ? 'disabled' : ''}>
                Clear Response
              </button>
            </div>

            <div class="row-wrap" style="gap:8px;">
              <button type="button" class="btn btn-secondary" id="exam-prev-btn" ${idx === 0 ? 'disabled' : ''}>&larr; Previous</button>
              ${idx < total - 1
                ? '<button type="button" class="btn btn-primary" id="exam-next-btn">Save &amp; Next &rarr;</button>'
                : '<button type="button" class="btn btn-success" id="exam-finish-btn">Review &amp; Submit</button>'}
            </div>
          </div>
        </div>

        <aside class="card palette-card ${paletteOpenMobile ? '' : 'is-collapsed-mobile'}" aria-label="Question Palette">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
            <strong style="color:var(--navy-900);">Question Palette</strong>
            <button type="button" class="btn btn-subtle btn-sm palette-toggle-btn" id="exam-palette-toggle">
              ${paletteOpenMobile ? 'Hide Grid' : `Show Grid (${total})`}
            </button>
          </div>

          <div class="palette-drawer-body">
            <div class="palette-legend">
              <div class="legend-item"><span class="legend-dot state-answered"></span> Attempted (${answeredCount})</div>
              <div class="legend-item"><span class="legend-dot state-unanswered"></span> Unattempted (${unattemptedCount})</div>
              <div class="legend-item"><span class="legend-dot state-review"></span> Marked (${markedCount})</div>
              <div class="legend-item"><span class="legend-dot state-answered-review"></span> Answered &amp; Marked</div>
            </div>

            <div class="palette-grid">${paletteButtons}</div>

            <div style="margin-top:14px;padding-top:12px;border-top:1px solid var(--border-light);display:flex;justify-content:space-between;gap:8px;">
              <button type="button" class="btn btn-secondary btn-sm" id="exam-pause-exit-btn">Save &amp; Exit</button>
              <button type="button" class="btn btn-primary btn-sm" id="exam-submit-side-btn">Submit Exam</button>
            </div>
          </div>
        </aside>
      </div>
    `;

    container.querySelectorAll('[data-exam-opt]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        activeExam.answers[q.id] = Number(btn.getAttribute('data-exam-opt'));
        recordCurrentQuestionTime();
        await persistExam();
        renderExamWorkspace(container);
      });
    });

    container.querySelector('#exam-mark-btn').addEventListener('click', async () => {
      activeExam.markedReview[q.id] = !activeExam.markedReview[q.id];
      recordCurrentQuestionTime();
      await persistExam();
      renderExamWorkspace(container);
    });

    container.querySelector('#exam-clear-btn').addEventListener('click', async () => {
      delete activeExam.answers[q.id];
      recordCurrentQuestionTime();
      await persistExam();
      renderExamWorkspace(container);
    });

    container.querySelector('#exam-prev-btn').addEventListener('click', async () => {
      if (activeExam.currentIndex > 0) {
        recordCurrentQuestionTime();
        activeExam.currentIndex--;
        await persistExam();
        renderExamWorkspace(container);
      }
    });

    const nextBtn = container.querySelector('#exam-next-btn');
    if (nextBtn) {
      nextBtn.addEventListener('click', async () => {
        if (activeExam.currentIndex < total - 1) {
          recordCurrentQuestionTime();
          activeExam.currentIndex++;
          await persistExam();
          renderExamWorkspace(container);
        }
      });
    }

    container.querySelectorAll('[data-palette-idx]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        recordCurrentQuestionTime();
        activeExam.currentIndex = Number(btn.getAttribute('data-palette-idx'));
        await persistExam();
        renderExamWorkspace(container);
      });
    });

    const toggleBtn = container.querySelector('#exam-palette-toggle');
    if (toggleBtn) {
      toggleBtn.addEventListener('click', () => {
        paletteOpenMobile = !paletteOpenMobile;
        renderExamWorkspace(container);
      });
    }

    const saveExitBtn = container.querySelector('#exam-pause-exit-btn');
    if (saveExitBtn) {
      saveExitBtn.addEventListener('click', async () => {
        recordCurrentQuestionTime();
        await persistExam();
        stopExamTimer();
        global.ARApp.showToast('Examination saved. You can resume anytime.', 'success');
        global.ARApp.navigate('dashboard');
      });
    }

    const openSubmitModal = () => promptSubmitConfirmation(container);
    container.querySelector('#exam-submit-top-btn').addEventListener('click', openSubmitModal);
    const sideSubmit = container.querySelector('#exam-submit-side-btn');
    if (sideSubmit) sideSubmit.addEventListener('click', openSubmitModal);
    const finishBtn = container.querySelector('#exam-finish-btn');
    if (finishBtn) finishBtn.addEventListener('click', openSubmitModal);
  }

  async function promptSubmitConfirmation(container) {
    if (!activeExam) return;
    const total = activeExam.questions.length;
    const attempted = Object.keys(activeExam.answers).length;
    const marked = Object.keys(activeExam.markedReview).filter((k) => activeExam.markedReview[k]).length;
    const unattempted = total - attempted;

    const ok = await global.ARApp.confirmDialog(
      'Submit Mock Examination?',
      `
        <div class="grid-3" style="gap:10px;margin-bottom:12px;">
          <div class="stat-tile"><div class="stat-label">Attempted</div><div class="stat-val" style="color:var(--success-text);">${attempted}</div></div>
          <div class="stat-tile"><div class="stat-label">Unattempted</div><div class="stat-val">${unattempted}</div></div>
          <div class="stat-tile"><div class="stat-label">Marked</div><div class="stat-val" style="color:var(--review-text);">${marked}</div></div>
        </div>
        <p style="margin:0;">Once submitted, your answers will be scored and detailed section &amp; chapter analytics will be generated.</p>
      `,
      'Submit Examination'
    );
    if (ok) {
      await finalizeExamSubmission(container, false);
    }
  }

  async function finalizeExamSubmission(container, autoSubmitted = false) {
    if (!activeExam) return;
    recordCurrentQuestionTime();
    stopExamTimer();

    const exam = activeExam;
    activeExam = null;

    const submittedAt = Math.min(Date.now(), exam.deadlineMs);
    const timeUsedSec = Math.max(1, Math.min(exam.durationSec, Math.round((submittedAt - exam.startedAtMs) / 1000)));
    const marksPerQ = exam.marksPerQuestion || 1;
    const negVal = exam.negativeMarking ? (exam.negativeMarkValue || 0) : 0;

    let correctCount = 0;
    let incorrectCount = 0;
    let unattemptedCount = 0;

    const items = exam.questions.map((q, idx) => {
      const selectedIndex = exam.answers[q.id] !== undefined ? exam.answers[q.id] : null;
      const isAttempted = selectedIndex !== null;
      const isCorrect = isAttempted && selectedIndex === q.correctIndex;
      if (!isAttempted) unattemptedCount++;
      else if (isCorrect) correctCount++;
      else incorrectCount++;

      return {
        number: idx + 1,
        questionId: q.id,
        subject: q.subject,
        chapter: q.chapter,
        topic: q.topic,
        difficulty: q.difficulty,
        selectedIndex,
        correctIndex: q.correctIndex,
        isCorrect,
        markedReview: Boolean(exam.markedReview[q.id]),
        timeSpentSec: exam.questionTimes[q.id] || 0,
        questionSnapshot: q
      };
    });

    const attemptedCount = correctCount + incorrectCount;
    const rawScore = correctCount * marksPerQ - incorrectCount * negVal;
    const score = Math.max(0, Number(rawScore.toFixed(2)));
    const maxScore = exam.questions.length * marksPerQ;
    const percentage = maxScore > 0 ? Math.round((score / maxScore) * 100) : 0;
    const accuracy = attemptedCount > 0 ? Math.round((correctCount / attemptedCount) * 100) : 0;
    const avgTimePerQuestionSec = exam.questions.length > 0 ? Math.round(timeUsedSec / exam.questions.length) : 0;

    const report = {
      id: exam.id,
      title: exam.title,
      startedAt: exam.startedAtMs,
      submittedAt,
      autoSubmitted,
      totalQuestions: exam.questions.length,
      attemptedCount,
      correctCount,
      incorrectCount,
      unattemptedCount,
      score,
      maxScore,
      percentage,
      accuracy,
      negativeMarkingApplied: Boolean(exam.negativeMarking),
      timeUsedSec,
      durationSec: exam.durationSec,
      avgTimePerQuestionSec,
      items
    };

    await global.ARStorage.saveMockResult(report);
    await global.ARStorage.clearActiveExam();

    global.ARApp.showToast(
      autoSubmitted ? 'Time expired — examination submitted automatically.' : 'Mock examination submitted!',
      autoSubmitted ? 'warning' : 'success'
    );
    global.ARApp.navigate('results', { reportId: report.id });
  }

  global.ARExamination = {
    renderExamView,
    stopExamTimer
  };
})(window);
