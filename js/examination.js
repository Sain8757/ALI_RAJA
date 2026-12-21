/* =========================================================
   ALI RAJA | examination.js
   Offline-Resilient Examination Engine:
   - Supports Full JMI Mock (100Q / 120m), Daily Chapter Exam
     (100Q / 120m: 40E/40M/20H), and Adaptive Chapter Test (25/50/100Q)
   - Freezes & downloads complete question paper BEFORE start
   - Persistent deadlineMs, refresh recovery, per-question timing
   - Never locks a question at 72s; never calls AI mid-exam
   - Distinguishes Synced vs Local Pending results
   ========================================================= */

(function (global) {
  'use strict';

  const LETTERS = ['A', 'B', 'C', 'D'];
  let examTimer = null;
  let activeExam = null;
  let paletteOpenMobile = false;
  let sectionNameLookup = {};
  let submittingLock = false;
  let questionAdvanceLock = false;
  let examBookmarkedSet = new Set();
  let examBookmarkLoaded = false;

  async function hydrateExamBookmarks(container) {
    if (examBookmarkLoaded || !global.ARStorage?.getBookmarkedQuestionIds) return;
    try {
      const ids = await global.ARStorage.getBookmarkedQuestionIds();
      examBookmarkedSet = new Set(Array.isArray(ids) ? ids : []);
      examBookmarkLoaded = true;
      const btn = container?.querySelector('#exam-bookmark-btn');
      if (btn && activeExam) {
        const q = activeExam.questions?.[activeExam.currentIndex];
        if (q) {
          const isStarred = examBookmarkedSet.has(q.id);
          btn.className = `btn ${isStarred ? 'btn-warning' : 'btn-subtle'} btn-sm`;
          btn.textContent = isStarred ? '★ Starred' : '☆ Star';
        }
      }
    } catch (_) { /* keep empty set */ }
  }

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

  function selectLocalBalancedQuestions(allQuestions, subjects, targetCount, distribution = null) {
    if (distribution) {
      const chosen = [];
      const used = new Set();
      for (const [diff, want] of Object.entries(distribution)) {
        const matches = shuffleArray(allQuestions.filter((q) => {
          const d = q.difficulty === 'Difficult' ? 'Hard' : (q.difficulty || 'Moderate');
          return d === diff && !used.has(q.id);
        }));
        for (const q of matches.slice(0, want)) {
          chosen.push(q);
          used.add(q.id);
        }
      }
      for (const q of shuffleArray(allQuestions)) {
        if (chosen.length >= targetCount) break;
        if (!used.has(q.id)) { chosen.push(q); used.add(q.id); }
      }
      return chosen.slice(0, targetCount);
    }

    if (allQuestions.length <= targetCount) return shuffleArray(allQuestions);
    const perSubject = Math.max(1, Math.floor(targetCount / Math.max(1, subjects.length)));
    const chosen = [];
    const usedIds = new Set();
    for (const sub of subjects) {
      const subPool = shuffleArray(allQuestions.filter((q) => (q.subject || q.subjectId) === sub.id));
      for (const q of subPool.slice(0, perSubject)) {
        if (chosen.length >= targetCount) break;
        chosen.push(q);
        usedIds.add(q.id);
      }
    }
    for (const q of shuffleArray(allQuestions.filter((q) => !usedIds.has(q.id)))) {
      if (chosen.length >= targetCount) break;
      chosen.push(q);
    }
    return shuffleArray(chosen);
  }

  function allocateDifficultyCounts(remainingCounts, requestedCount) {
    const difficulties = ['Easy', 'Moderate', 'Hard'];
    const totalRemaining = difficulties.reduce((sum, difficulty) => sum + remainingCounts[difficulty], 0);
    const count = Math.min(totalRemaining, Math.max(0, Math.floor(requestedCount)));
    const allocated = { Easy: 0, Moderate: 0, Hard: 0 };
    if (count === 0 || totalRemaining === 0) return allocated;

    const fractions = [];
    for (const difficulty of difficulties) {
      const exact = (count * remainingCounts[difficulty]) / totalRemaining;
      allocated[difficulty] = Math.floor(exact);
      fractions.push({ difficulty, remainder: exact - allocated[difficulty] });
    }

    let unassigned = count - Object.values(allocated).reduce((sum, value) => sum + value, 0);
    fractions.sort((a, b) => b.remainder - a.remainder);
    for (let index = 0; index < fractions.length && unassigned > 0; index++) {
      const difficulty = fractions[index].difficulty;
      if (allocated[difficulty] < remainingCounts[difficulty]) {
        allocated[difficulty]++;
        unassigned--;
      }
    }

    return allocated;
  }

  function allocateSelectedChapterQuotas(chapterCountList, difficultyMode = 'Mixed') {
    const total = chapterCountList.reduce((sum, count) => sum + count, 0);
    if (['Easy', 'Moderate', 'Hard'].includes(difficultyMode)) {
      return chapterCountList.map((count) => ({
        Easy: difficultyMode === 'Easy' ? count : 0,
        Moderate: difficultyMode === 'Moderate' ? count : 0,
        Hard: difficultyMode === 'Hard' ? count : 0
      }));
    }
    if (difficultyMode !== 'Mixed') {
      throw new Error('Choose Mixed, Easy, Moderate, or Hard difficulty.');
    }

    const pattern = ['Easy', 'Moderate', 'Easy', 'Moderate', 'Hard'];
    const slots = [];
    for (let i = 0; i < total; i++) {
      slots.push(pattern[i % pattern.length]);
    }
    let cursor = 0;
    return chapterCountList.map((count) => {
      const quotas = { Easy: 0, Moderate: 0, Hard: 0 };
      for (let j = 0; j < count; j++) {
        quotas[slots[cursor++] || 'Moderate']++;
      }
      return quotas;
    });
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

  function createNcertRequiredError(chapters) {
    const names = (Array.isArray(chapters) ? chapters : [chapters])
      .filter(Boolean)
      .map((c) => c.title || c.id);
    const err = new Error(`NCERT Book PDF upload nahi hai (${names.join(', ')}). Pehle Parent Portal se NCERT Book PDF upload karein.`);
    err.code = 'NCERT_PDF_REQUIRED';
    err.missingChapters = Array.isArray(chapters) ? chapters : [chapters];
    return err;
  }

  /**
   * Launch a Chapter Daily MCQ Exam (100Q) or Adaptive Chapter Test (25/50/100Q).
   * Requires Parent-uploaded NCERT Book PDF and freezes exact question count at 70s/Q.
   */
  async function launchPreparedChapterExam(container, {
    examType,
    section,
    chapter,
    questionCount,
    durationMinutes,
    useGemini,
    useLockedPaper = false,
    useParentDoc = false,
    parentDocSetIndex = null,
    parentDocAllInOne = false,
    difficulty = null,
    fallbackPool,
    onProgress = () => {}
  }) {
    const allLocalQs = Array.isArray(fallbackPool) && fallbackPool.length > 0
      ? fallbackPool
      : (await global.ARStorage.getQuestions()).filter((q) => (q.chapter || q.chapterId) === chapter?.id);
    const parentDocQs = allLocalQs.filter((q) => q && q.isParentDoc && !q.disabledByParent);
    const hasParentDoc = parentDocQs.length > 0 || Number(chapter?.parentDocMeta?.count) > 0;

    if (!chapter || (!hasParentDoc && (!chapter.ncertPdf || !chapter.ncertPdf.uploadId))) {
      throw createNcertRequiredError(chapter);
    }

    const [settings, subjects, activeLock, chState] = await Promise.all([
      global.ARStorage.getSettings(),
      global.ARStorage.getSubjects(),
      global.ARStorage.getGeminiLock ? global.ARStorage.getGeminiLock(examType, chapter.id) : null,
      global.ARStorage.getChapterState ? global.ARStorage.getChapterState(chapter.id) : null
    ]);
    sectionNameLookup = Object.fromEntries(subjects.map((s) => [s.id, s.shortName || s.name]));

    const parentDocBatchId = chapter.parentDocMeta?.docBatchId || parentDocQs[0]?.docBatchId || 'parent_doc';
    const docSets = global.ARGenerator?.buildBalancedParentDocSets
      ? global.ARGenerator.buildBalancedParentDocSets(parentDocQs, 100)
      : [{ setIndex: 0, startNum: 1, endNum: parentDocQs.length, questions: parentDocQs }];
    const totalDocSets = Math.max(1, docSets.length || Math.ceil((Number(chapter.parentDocMeta?.count) || 1) / 100));
    const doneSetArr = chState?.parentDocDailySetsBatch === parentDocBatchId && Array.isArray(chState?.parentDocCompletedSets)
      ? chState.parentDocCompletedSets
      : [];
    const dtAllDone = chState?.parentDocDailyTestDoneFor === parentDocBatchId ||
      (doneSetArr.length >= totalDocSets && Array.from({ length: totalDocSets }, (_, i) => i).every((idx) => doneSetArr.includes(idx)));
    const isParentDocUnlocked = !hasParentDoc || (chState?.parentDocChapterTestDoneFor === parentDocBatchId && dtAllDone);
    const effectiveUseParentDoc = Boolean(hasParentDoc && (!isParentDocUnlocked || useParentDoc));

    if (settings?.strictStudyOrder && !useLockedPaper && !effectiveUseParentDoc) {
      const hasNotes = Boolean(chState?.aiNotesDone || chState?.notesRead);
      const hasVideo = Boolean(chState?.watchedVideos && Object.values(chState.watchedVideos).some(Boolean));
      if (!hasNotes && !hasVideo) {
        const sErr = new Error(`Parent Strict Rule: "${chapter.title}" ka Test dene se pehle kam se kam Chapter Video dekhein ya AI Notes padhein.`);
        sErr.code = 'STRICT_STUDY_ORDER';
        throw sErr;
      }
    }

    // Pre-test readiness popup: remind student to finish Video, Notes & NCERT Book before starting
    if (global.ARApp?.confirmDialog && !useLockedPaper) {
      const escHtml = global.ARAnalytics?.escapeHtml || ((s) => String(s || ''));
      const vidOk = Boolean(chState?.videoDone || chState?.videoDoneByParent || (chState?.watchedVideos && Object.values(chState.watchedVideos).some(Boolean)));
      const notesOk = Boolean(chState?.aiNotesDone || chState?.notesRead || chState?.notesDoneByParent);
      const ncertOk = Boolean(chState?.ncertDone || chState?.ncertDoneByParent);
      const bodyHtml = `
        <p style="margin:0 0 10px;font-weight:700;color:var(--navy-900);">
          Aap tabhi is test ko dijiye jab aap <strong>${escHtml(chapter.title)}</strong> ke <strong>Video, Notes aur NCERT Book</strong> padh liye ho.
        </p>
        <div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:8px;">
          <span class="badge ${vidOk ? 'badge-success' : 'badge-warning'}">${vidOk ? '✓' : '○'} Video</span>
          <span class="badge ${notesOk ? 'badge-success' : 'badge-warning'}">${notesOk ? '✓' : '○'} AI Notes</span>
          <span class="badge ${ncertOk ? 'badge-success' : 'badge-warning'}">${ncertOk ? '✓' : '○'} NCERT Book</span>
        </div>
        <p class="small-note" style="margin:0;">
          ${(vidOk && notesOk && ncertOk)
            ? 'Shabaash! Teeno cheezein complete hain — ab test start kar sakte ho.'
            : 'Jo pending hai use pehle padh loge to accuracy aur better aayegi.'}
        </p>
      `;
      const okToStart = await global.ARApp.confirmDialog(
        'Test Start Karne Se Pehle Check Karein',
        bodyHtml,
        'Haan, Maine Padh Liya — Start Test'
      );
      if (!okToStart) {
        const cancelErr = new Error('Test cancelled — pehle Video, Notes aur NCERT Book padh lein.');
        cancelErr.code = 'USER_CANCELLED';
        throw cancelErr;
      }
    }

    const lockEnforced = !effectiveUseParentDoc && Boolean(activeLock?.locked && Array.isArray(activeLock.questionIds) && activeLock.questionIds.length > 0);
    const effectiveUseLocked = !effectiveUseParentDoc && Boolean(useLockedPaper || lockEnforced);
    const effectiveUseGemini = (effectiveUseLocked || effectiveUseParentDoc) ? false : Boolean(useGemini);

    let prepared = null;
    if (navigator.onLine && global.ARApi?.getCsrfToken()) {
      const targetCount = effectiveUseParentDoc
        ? (Number(questionCount) || parentDocQs.length || Number(chapter.parentDocMeta?.count) || 100)
        : (examType === 'daily_chapter' ? 100 : (Number(questionCount) || 25));
      const generatedQuestions = [];
      const generatedIds = [];
      let geminiStoppedEarly = false;

      if (effectiveUseGemini) {
        const existingLocalCount = Array.isArray(fallbackPool)
          ? fallbackPool.filter((q) => (q.chapter || q.chapterId) === chapter.id && !String(q.id || '').startsWith('gen_')).length
          : 0;
        const freshTarget = targetCount > 50
          ? (existingLocalCount >= 75 ? 25 : Math.min(50, Math.max(25, targetCount - existingLocalCount)))
          : targetCount;
        const quotas = allocateSelectedChapterQuotas([freshTarget], 'Mixed')[0];
        let stalledBatches = 0;
        let batchIndex = 0;

        while (Object.values(quotas).some((rem) => rem > 0)) {
          const remainingCount = Object.values(quotas).reduce((sum, rem) => sum + rem, 0);
          const batchCount = Math.min(25, remainingCount);
          const distribution = allocateDifficultyCounts(quotas, batchCount);
          let batch = [];
          try {
            const res = await global.ARApi.aiRequest({
              action: 'generate_mcqs',
              chapterId: chapter.id,
              count: batchCount,
              distribution,
              preferNotesText: batchIndex > 0,
              lockScope: `${examType}:${chapter.id}`
            });
            batch = Array.isArray(res.questions) ? res.questions : [];
          } catch (batchErr) {
            if (batchErr && (batchErr.code === 'NCERT_PDF_REQUIRED' || batchErr.code === 'MASTERY_LOCK_ACTIVE')) {
              throw batchErr;
            }
            geminiStoppedEarly = true;
            global.ARApp?.showToast(
              generatedQuestions.length > 0
                ? `${generatedQuestions.length} fresh AI Qs ready — topping up remaining from NCERT Chapter Bank...`
                : 'Gemini busy/limited — preparing exam from NCERT Chapter Bank...',
              'info'
            );
            break;
          }
          batchIndex++;
          await global.ARStorage.mergeQuestions(batch);

          const before = generatedQuestions.length;
          for (const q of batch) {
            const diff = q.difficulty === 'Difficult' ? 'Hard' : (q.difficulty || 'Moderate');
            if (quotas[diff] > 0 && !generatedIds.includes(q.id)) {
              generatedQuestions.push(q);
              generatedIds.push(q.id);
              quotas[diff]--;
            } else if (generatedQuestions.length < freshTarget && !generatedIds.includes(q.id)) {
              const fallbackDiff = Object.keys(quotas).find((k) => quotas[k] > 0);
              if (fallbackDiff) {
                generatedQuestions.push(q);
                generatedIds.push(q.id);
                quotas[fallbackDiff]--;
              }
            }
          }

          onProgress({ generated: generatedQuestions.length, total: freshTarget });

          if (generatedQuestions.length === before) {
            stalledBatches++;
            if (stalledBatches >= 2) break;
          } else {
            stalledBatches = 0;
          }
        }
      }

      try {
        const res = await global.ARApi.prepareExam({
          examType,
          chapterId: chapter.id,
          questionCount: targetCount,
          questionIds: generatedIds.length > 0 ? generatedIds : (effectiveUseLocked ? activeLock.questionIds : undefined),
          useGemini: effectiveUseGemini && !geminiStoppedEarly && generatedIds.length === 0,
          usedGemini: effectiveUseGemini || generatedIds.length > 0,
          useLockedPaper: effectiveUseLocked,
          useParentDoc: effectiveUseParentDoc,
          parentDocSetIndex,
          parentDocAllInOne,
          difficulty
        });
        if (res && res.exam) {
          prepared = res.exam;
          await global.ARStorage.mergeQuestions(res.exam.questions || []);
        }
      } catch (prepErr) {
        if (prepErr && ['NCERT_PDF_REQUIRED', 'MASTERY_LOCK_ACTIVE', 'STRICT_STUDY_ORDER', 'CHAPTER_LOCKED'].includes(prepErr.code)) {
          throw prepErr;
        }
        prepared = null;
      }
    }

    if (!prepared) {
      const pool = allLocalQs.filter((q) => !q.disabledByParent);

      let selected = [];
      let localTitle = '';
      let resolvedSetIdx = null;
      let resolvedAllInOne = false;
      if (effectiveUseParentDoc && parentDocQs.length > 0) {
        if (examType === 'daily_chapter') {
          if (parentDocAllInOne || docSets.length <= 1) {
            selected = shuffleArray(parentDocQs);
            resolvedAllInOne = true;
            localTitle = `Daily MCQ Exam (${selected.length} Qs) — ${chapter.title}`;
          } else {
            const firstPending = docSets.find((s) => !doneSetArr.includes(s.setIndex))?.setIndex || 0;
            const chosenIdx = Number.isInteger(parentDocSetIndex) && parentDocSetIndex >= 0 && parentDocSetIndex < docSets.length
              ? parentDocSetIndex
              : firstPending;
            const chosenSet = docSets[chosenIdx] || docSets[0];
            selected = shuffleArray(chosenSet.questions);
            resolvedSetIdx = chosenSet.setIndex;
            localTitle = `Daily MCQ Set ${chosenSet.setIndex + 1}/${docSets.length} (Q${chosenSet.startNum}–${chosenSet.endNum}) — ${chapter.title}`;
          }
        } else if (['Easy', 'Moderate', 'Hard'].includes(difficulty)) {
          const diffQs = parentDocQs.filter((q) => {
            const d = q.difficulty === 'Difficult' ? 'Hard' : (q.difficulty || 'Moderate');
            return d === difficulty;
          });
          selected = shuffleArray(diffQs.length > 0 ? diffQs : parentDocQs);
          localTitle = `Chapter Test • ${difficulty} (${selected.length} Qs) — ${chapter.title}`;
        } else {
          const desired = Math.min(parentDocQs.length, Number(questionCount) || 25);
          selected = selectLocalBalancedQuestions(parentDocQs, subjects, desired, {
            Easy: Math.round(desired * 0.4),
            Moderate: Math.round(desired * 0.4),
            Hard: desired - Math.round(desired * 0.4) - Math.round(desired * 0.4)
          });
          localTitle = `Chapter Test (${selected.length} Qs) — ${chapter.title}`;
        }
      } else if (effectiveUseLocked && Array.isArray(activeLock?.questionIds) && activeLock.questionIds.length > 0) {
        const allMap = new Map((await global.ARStorage.getQuestions()).map((q) => [q.id, q]));
        for (const q of pool) allMap.set(q.id, q);
        selected = activeLock.questionIds.map((id) => allMap.get(id)).filter(Boolean);
      }
      if (selected.length === 0) {
        const dist = examType === 'daily_chapter' ? { Easy: 40, Moderate: 40, Hard: 20 } : null;
        selected = selectLocalBalancedQuestions(pool, subjects, Math.min(questionCount, pool.length), dist);
      }
      if (selected.length === 0) throw new Error('No offline questions available for this chapter.');

      const now = Date.now();
      const durationSec = selected.length * 70;
      prepared = {
        attemptId: `local_${examType}_${now}`,
        examType,
        chapterId: chapter.id,
        subjectId: section.id,
        title: localTitle || (examType === 'daily_chapter'
          ? `Daily Chapter Exam — ${chapter.title}${effectiveUseLocked ? ' (Retake)' : ''}`
          : `Chapter Test (${selected.length} Qs) — ${chapter.title}${effectiveUseLocked ? ' (Retake)' : ''}`),
        marksPerQuestion: 1,
        negativeMarking: false,
        negativeMarkValue: 0,
        durationSec,
        questionLimitSec: 70,
        lockAnswerOnSelect: true,
        usedGemini: effectiveUseGemini || effectiveUseLocked,
        usedParentDoc: effectiveUseParentDoc,
        parentDocBatchId: effectiveUseParentDoc ? parentDocBatchId : null,
        parentDocSetIndex: resolvedSetIdx,
        parentDocAllInOne: resolvedAllInOne,
        startedAtMs: now,
        deadlineMs: now + durationSec * 1000,
        questions: selected,
        offlinePrepared: true
      };
    }

    if ((effectiveUseGemini || prepared.usedGemini) && !effectiveUseLocked && !prepared.usedParentDoc && global.ARStorage.updateGeminiLock) {
      await global.ARStorage.updateGeminiLock({
        examType,
        chapterId: chapter.id,
        attemptId: prepared.attemptId,
        title: prepared.title,
        questionIds: (prepared.questions || []).map((q) => q.id),
        totalQuestions: (prepared.questions || []).length,
        usedGemini: true,
        isSubmission: false
      });
    }

    activeExam = {
      id: prepared.attemptId,
      attemptId: prepared.attemptId,
      clientAttemptId: prepared.attemptId,
      examType: prepared.examType,
      chapterId: prepared.chapterId,
      subjectId: prepared.subjectId,
      title: prepared.title,
      startedAtMs: prepared.startedAtMs,
      deadlineMs: prepared.deadlineMs,
      durationSec: prepared.durationSec,
      marksPerQuestion: prepared.marksPerQuestion || 1,
      negativeMarking: Boolean(prepared.negativeMarking),
      negativeMarkValue: Number(prepared.negativeMarkValue || 0),
      questionLimitSec: Number(prepared.questionLimitSec) || 70,
      lockAnswerOnSelect: prepared.lockAnswerOnSelect !== false,
      usedGemini: Boolean(prepared.usedGemini || effectiveUseGemini || effectiveUseLocked),
      usedParentDoc: Boolean(prepared.usedParentDoc || effectiveUseParentDoc),
      parentDocBatchId: prepared.parentDocBatchId || (effectiveUseParentDoc ? parentDocBatchId : null),
      parentDocSetIndex: Number.isInteger(prepared.parentDocSetIndex) ? prepared.parentDocSetIndex : (Number.isInteger(parentDocSetIndex) ? parentDocSetIndex : null),
      parentDocAllInOne: Boolean(prepared.parentDocAllInOne || parentDocAllInOne),
      questionDeadlines: prepared.questionDeadlines || {},
      timedOutQuestions: {},
      questions: prepared.questions,
      answers: {},
      markedReview: {},
      questionTimes: {},
      currentIndex: 0,
      lastSwitchMs: Date.now(),
      offlinePrepared: Boolean(prepared.offlinePrepared)
    };

    ensureCurrentQuestionDeadline();
    await persistExam();
    enterExamSimulator(container);
  }

  async function launchSelectedChaptersExam(container, chapterIds, difficultyMode = 'Mixed', onProgress = () => {}) {
    if (!navigator.onLine || !global.ARApi?.getCsrfToken()) {
      throw new Error('Connect online and sign in to generate Gemini questions.');
    }

    const subjects = await global.ARStorage.getSubjects();
    sectionNameLookup = {
      pyq: 'JMI PYQ',
      ...Object.fromEntries(subjects.map((s) => [s.id, s.shortName || s.name]))
    };
    const chapters = subjects.flatMap((subject) => (subject.chapters || []).map((chapter) => ({
      ...chapter,
      subjectId: chapter.subjectId || subject.id,
      subjectName: subject.shortName || subject.name,
      section: subject
    })));
    const selectedChapters = chapterIds.map((chapterId) => chapters.find((chapter) => chapter.id === chapterId));
    if (selectedChapters.some((chapter) => !chapter)) throw new Error('One of the selected chapters could not be found.');

    const missingPdfChapters = selectedChapters.filter((ch) => !ch.ncertPdf || !ch.ncertPdf.uploadId);
    if (missingPdfChapters.length > 0) {
      throw createNcertRequiredError(missingPdfChapters);
    }

    const questionCount = 25;
    const baseCount = Math.floor(questionCount / selectedChapters.length);
    const remainder = questionCount % selectedChapters.length;
    const targetCounts = selectedChapters.map((_ch, idx) => baseCount + (idx < remainder ? 1 : 0));
    const perChapterQuotas = allocateSelectedChapterQuotas(targetCounts, difficultyMode);
    const questionIds = [];
    const generatedQuestions = [];
    let requestCount = 0;

    for (const [chapterIndex, chapter] of selectedChapters.entries()) {
      const remainingQuotas = { ...perChapterQuotas[chapterIndex] };
      let stalledBatches = 0;

      while (Object.values(remainingQuotas).some((remaining) => remaining > 0)) {
        if (requestCount >= 45) {
          throw new Error('Gemini hourly limit reached before the paper was complete. Select fewer chapters or try again later.');
        }
        const remainingCount = Object.values(remainingQuotas).reduce((sum, remaining) => sum + remaining, 0);
        const batchCount = Math.min(10, remainingCount);
        const distribution = allocateDifficultyCounts(remainingQuotas, batchCount);
        let response;
        try {
          response = await global.ARApi.aiRequest({
            action: 'generate_mcqs',
            chapterId: chapter.id,
            count: batchCount,
            distribution
          });
        } catch (error) {
          throw new Error(`${chapter.title}: ${error.message || 'Gemini request failed.'}`);
        }
        requestCount++;

        const batch = Array.isArray(response.questions) ? response.questions : [];
        await global.ARStorage.mergeQuestions(batch);
        const beforeBatch = generatedQuestions.length;
        for (const question of batch) {
          const difficulty = question.difficulty === 'Difficult' ? 'Hard' : question.difficulty;
          if (remainingQuotas[difficulty] > 0 && !questionIds.includes(question.id)) {
            generatedQuestions.push(question);
            questionIds.push(question.id);
            remainingQuotas[difficulty]--;
          }
        }

        if (generatedQuestions.length === beforeBatch) {
          stalledBatches++;
          if (stalledBatches >= 4) {
            const missing = Object.entries(remainingQuotas)
              .filter(([, count]) => count > 0)
              .map(([difficulty, count]) => `${count} ${difficulty}`)
              .join(', ');
            throw new Error(`${chapter.title}: Gemini could not produce new ${missing} questions. No exam was started.`);
          }
        } else {
          stalledBatches = 0;
        }

        onProgress({
          generated: generatedQuestions.length,
          total: questionCount,
          chapter: chapter.title,
          chapterName: chapter.subjectName,
          chapterIndex: chapterIndex + 1,
          chapterTotal: selectedChapters.length
        });
      }
    }

    if (generatedQuestions.length !== questionCount) {
      throw new Error(`Gemini generated ${generatedQuestions.length} of ${questionCount} questions. No exam was started.`);
    }

    const response = await global.ARApi.prepareExam({
      examType: 'selected_chapters',
      chapterIds,
      questionIds,
      difficultyMode
    });
    const prepared = response && response.exam;
    if (!prepared || !Array.isArray(prepared.questions) || prepared.questions.length !== questionCount) {
      throw new Error(`Gemini did not return a complete ${questionCount}-question paper. Please try again.`);
    }
    await global.ARStorage.mergeQuestions(prepared.questions);

    activeExam = {
      id: prepared.attemptId,
      attemptId: prepared.attemptId,
      clientAttemptId: prepared.attemptId,
      examType: prepared.examType,
      difficultyMode,
      chapterId: null,
      chapterIds: prepared.chapterIds || chapterIds,
      subjectId: null,
      title: prepared.title,
      startedAtMs: prepared.startedAtMs,
      deadlineMs: prepared.deadlineMs,
      durationSec: prepared.durationSec,
      questionLimitSec: Number(prepared.questionLimitSec) || 70,
      lockAnswerOnSelect: Boolean(prepared.lockAnswerOnSelect !== undefined ? prepared.lockAnswerOnSelect : true),
      questionDeadlines: {},
      timedOutQuestions: {},
      marksPerQuestion: prepared.marksPerQuestion || 1,
      negativeMarking: Boolean(prepared.negativeMarking),
      negativeMarkValue: Number(prepared.negativeMarkValue || 0),
      questions: prepared.questions,
      answers: {},
      markedReview: {},
      questionTimes: {},
      currentIndex: 0,
      lastSwitchMs: Date.now(),
      offlinePrepared: false
    };

    ensureCurrentQuestionDeadline();
    await persistExam();
    enterExamSimulator(container);
  }

  function ensureCurrentQuestionDeadline() {
    if (!activeExam || !activeExam.questionLimitSec) return false;
    activeExam.questionDeadlines = activeExam.questionDeadlines || {};
    activeExam.timedOutQuestions = activeExam.timedOutQuestions || {};
    const question = activeExam.questions[activeExam.currentIndex];
    if (!question || activeExam.timedOutQuestions[question.id] || activeExam.questionDeadlines[question.id]) return false;
    activeExam.questionDeadlines[question.id] = Date.now() + activeExam.questionLimitSec * 1000;
    return true;
  }

  async function advanceAfterQuestionTimeout(container) {
    if (!activeExam || questionAdvanceLock) return;
    const question = activeExam.questions[activeExam.currentIndex];
    if (!question || activeExam.timedOutQuestions?.[question.id] || Date.now() < activeExam.questionDeadlines?.[question.id]) return;

    questionAdvanceLock = true;
    try {
      activeExam.timedOutQuestions = activeExam.timedOutQuestions || {};
      activeExam.timedOutQuestions[question.id] = true;
      recordCurrentQuestionTime();
      if (activeExam.currentIndex >= activeExam.questions.length - 1) {
        await finalizeExamSubmission(container, true);
        return;
      }
      activeExam.currentIndex++;
      ensureCurrentQuestionDeadline();
      await persistExam();
      renderExamWorkspace(container);
    } finally {
      questionAdvanceLock = false;
    }
  }

  async function getLocalFullMockLockStatus() {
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
    const stats = global.ARAnalytics.buildChapterAndSubjectStats({
      subjects, questions, attempts, mockExams, mistakes, chapterStates, chapterTests, dailyChapterExams
    });
    return global.ARAnalytics.getFullMockUnlockStatus(stats);
  }

  async function launchRetakeExam(container, sourceReport) {
    if (!sourceReport) throw new Error('Saved test record not found.');
    if ((sourceReport.examType || 'mock_exam') === 'mock_exam') {
      const mockLock = await getLocalFullMockLockStatus();
      if (mockLock.locked) {
        throw new Error(`Full JMI Mock Test is locked until all ${mockLock.totalChapters} chapters are completed (${mockLock.chaptersCompleted}/${mockLock.totalChapters} done).`);
      }
    }
    stopExamTimer();
    const subjects = await global.ARStorage.getSubjects();
    sectionNameLookup = {
      pyq: 'JMI PYQ',
      ...Object.fromEntries(subjects.map((s) => [s.id, s.shortName || s.name]))
    };

    const sourceAttemptId = sourceReport.attemptId || sourceReport.id;
    let prepared = null;

    if (navigator.onLine && global.ARApi?.getCsrfToken() && sourceAttemptId && !String(sourceAttemptId).startsWith('local_')) {
      try {
        const res = await global.ARApi.prepareExam({
          examType: sourceReport.examType || 'mock_exam',
          chapterId: sourceReport.chapterId || undefined,
          chapterIds: sourceReport.chapterIds || undefined,
          retakeFromAttemptId: sourceAttemptId,
          useGemini: false
        });
        if (res && res.exam) {
          prepared = res.exam;
          await global.ARStorage.mergeQuestions(res.exam.questions || []);
        }
      } catch (_err) {
        prepared = null;
      }
    }

    if (!prepared) {
      let extracted = Array.isArray(sourceReport.items)
        ? sourceReport.items.map((it) => it.questionSnapshot).filter(Boolean)
        : [];
      if (extracted.length === 0 && Array.isArray(sourceReport.questionsSnapshot)) {
        extracted = sourceReport.questionsSnapshot.filter(Boolean);
      }
      if (extracted.length === 0 && Array.isArray(sourceReport.questionIds)) {
        const qMap = new Map((await global.ARStorage.getQuestions()).map((q) => [q.id, q]));
        extracted = sourceReport.questionIds.map((id) => qMap.get(id)).filter(Boolean);
      }
      if (extracted.length === 0) {
        throw new Error('Is test ke saved questions offline available nahi hain. Internet se connect karke try karein.');
      }

      const now = Date.now();
      const qLimit = Number(sourceReport.questionLimitSec) || 70;
      const durationSec = extracted.length * qLimit;
      const baseTitle = String(sourceReport.title || 'Saved Exam').replace(/\s*\(Retake\)\s*$/i, '').trim();
      prepared = {
        attemptId: `local_retake_${now}`,
        examType: sourceReport.examType || 'mock_exam',
        chapterId: sourceReport.chapterId || null,
        chapterIds: sourceReport.chapterIds || [],
        subjectId: sourceReport.subjectId || null,
        title: `${baseTitle} (Retake)`,
        marksPerQuestion: sourceReport.marksPerQuestion || 1,
        negativeMarking: Boolean(sourceReport.negativeMarkingApplied ?? sourceReport.negativeMarking),
        negativeMarkValue: Number(sourceReport.negativeMarkValue || 0),
        durationSec,
        questionLimitSec: qLimit,
        lockAnswerOnSelect: true,
        usedGemini: Boolean(sourceReport.usedGemini),
        startedAtMs: now,
        deadlineMs: now + durationSec * 1000,
        questions: extracted,
        offlinePrepared: true
      };
    }

    activeExam = {
      id: prepared.attemptId,
      attemptId: prepared.attemptId,
      clientAttemptId: prepared.attemptId,
      examType: prepared.examType,
      chapterId: prepared.chapterId || null,
      chapterIds: prepared.chapterIds || [],
      subjectId: prepared.subjectId || null,
      title: prepared.title,
      startedAtMs: prepared.startedAtMs,
      deadlineMs: prepared.deadlineMs,
      durationSec: prepared.durationSec,
      questionLimitSec: Number(prepared.questionLimitSec) || 70,
      lockAnswerOnSelect: prepared.lockAnswerOnSelect !== false,
      usedGemini: Boolean(prepared.usedGemini || sourceReport.usedGemini),
      questionDeadlines: {},
      timedOutQuestions: {},
      marksPerQuestion: prepared.marksPerQuestion || 1,
      negativeMarking: Boolean(prepared.negativeMarking),
      negativeMarkValue: Number(prepared.negativeMarkValue || 0),
      questions: prepared.questions,
      answers: {},
      markedReview: {},
      questionTimes: {},
      currentIndex: 0,
      lastSwitchMs: Date.now(),
      offlinePrepared: Boolean(prepared.offlinePrepared)
    };

    ensureCurrentQuestionDeadline();
    await persistExam();
    enterExamSimulator(container);
  }

  async function renderExamView(container, options = {}) {
    stopExamTimer();
    const [settings, subjects, questions, savedExam, mockHistory, mistakes, attempts, chapterStates, chapterTests, dailyChapterExams] = await Promise.all([
      global.ARStorage.getSettings(),
      global.ARStorage.getSubjects(),
      global.ARStorage.getQuestions(),
      global.ARStorage.getActiveExam(),
      global.ARStorage.getAllMockResults(),
      global.ARStorage.getAllMistakes(),
      global.ARStorage.getAllAttempts(),
      global.ARStorage.getAllChapterStates(),
      global.ARStorage.getChapterTestResults(),
      global.ARStorage.getDailyChapterExamResults()
    ]);
    const chStatsSummary = global.ARAnalytics.buildChapterAndSubjectStats({
      subjects, questions, attempts, mockExams: mockHistory, mistakes, chapterStates, chapterTests, dailyChapterExams
    });
    const syllabusLock = global.ARAnalytics.getFullMockUnlockStatus(chStatsSummary);
    const pendingMistakesCount = (mistakes || []).filter((m) => !m.revised).length;
    const mistakesLockLimit = Number(settings.mistakesLockLimit || 5);
    const mistakesLocked = Boolean(settings.mistakesLockEnabled && pendingMistakesCount >= mistakesLockLimit);

    sectionNameLookup = Object.fromEntries(subjects.map((s) => [s.id, s.shortName || s.name]));

    if (savedExam && savedExam.questions && savedExam.questions.length > 0) {
      if (Date.now() >= savedExam.deadlineMs) {
        activeExam = savedExam;
        await finalizeExamSubmission(container, true);
        return;
      }
      if (options.autoResume && !(syllabusLock.locked && savedExam.examType === 'mock_exam')) {
        activeExam = savedExam;
        activeExam.lastSwitchMs = Date.now();
        enterExamSimulator(container);
        return;
      }
    }

    const availableCount = questions.length;
    const configuredTotal = settings.examTotalQuestions || 100;
    const effectiveTotal = Math.min(configuredTotal, availableCount);
    const totalSec = effectiveTotal * 70;
    const durationLabel = global.ARTimer.formatHumanDuration(totalSec);
    const esc = global.ARAnalytics.escapeHtml;
    const savedMockBlocked = Boolean(savedExam && savedExam.examType === 'mock_exam' && syllabusLock.locked);

    const resumeBanner = savedExam ? `
      <div class="notice-banner is-warning" style="margin-bottom:18px;justify-content:space-between;align-items:center;flex-wrap:wrap;">
        <div>
          <strong>Unfinished Examination Found</strong><br>
          <span class="small-note">${esc(savedExam.title)} • Remaining: ${global.ARTimer.formatDuration(Math.ceil((savedExam.deadlineMs - Date.now()) / 1000))}</span>
        </div>
        <div class="row-wrap">
          <button type="button" class="btn btn-primary btn-sm" id="exam-resume-btn" ${savedMockBlocked ? 'disabled' : ''}>
            ${savedMockBlocked ? 'Locked 🔒' : 'Resume Exam'}
          </button>
          <button type="button" class="btn btn-danger btn-sm" id="exam-discard-btn">Discard</button>
        </div>
      </div>
    ` : '';

    const pendingSubjectsHtml = syllabusLock.locked
      ? syllabusLock.pendingSubjects.slice(0, 6).map((s) => (
          `<span class="badge badge-neutral">${esc(s.shortName || s.name)}: ${s.completedChapters}/${s.totalChapters}</span>`
        )).join(' ')
      : '';

    const syllabusLockBanner = syllabusLock.locked ? `
      <div class="notice-banner is-warning" style="margin-bottom:18px;flex-direction:column;align-items:stretch;gap:10px;">
        <div class="row-wrap" style="justify-content:space-between;align-items:center;gap:10px;">
          <div>
            <strong>🔒 Full JMI Mock Test Locked (${syllabusLock.chaptersCompleted} / ${syllabusLock.totalChapters} Chapters Complete)</strong><br>
            <span class="small-note">Jab tak har chapter ke 5/5 sections complete nahi hote (${syllabusLock.remainingChapters} chapters baaki hain), Full JMI Mock Test option nahi khulega.</span>
          </div>
          <button type="button" class="btn btn-primary btn-sm" id="exam-go-learn">Complete Chapters &rarr;</button>
        </div>
        <div class="progress-track" style="height:8px;">
          <div class="progress-fill" style="width:${syllabusLock.progressPct}%;"></div>
        </div>
        ${pendingSubjectsHtml ? `<div class="row-wrap" style="gap:6px;">${pendingSubjectsHtml}</div>` : ''}
      </div>
    ` : '';

    container.innerHTML = `
      <div class="page-header">
        <div>
          <h1 class="page-title">Full JMI Mock Examination</h1>
          <p class="page-subtitle">Pre-frozen ${effectiveTotal}-question exam (${durationLabel} • 70s/question) — continues seamlessly even offline.</p>
        </div>
        <button type="button" class="btn btn-secondary btn-sm" id="exam-home-btn">&larr; Home</button>
      </div>

      ${syllabusLockBanner}
      ${resumeBanner}

      ${!syllabusLock.locked && mistakesLocked ? `
        <div class="notice-banner is-warning" style="margin-bottom:18px;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;">
          <div>
            <strong>Pending Mistakes Lock Active (Parent Rule)</strong><br>
            <span class="small-note">Abhi ${pendingMistakesCount} pending mistakes hain (limit: ${mistakesLockLimit}). Naya Full Mock start karne se pehle Mistake Notebook revise karein.</span>
          </div>
          <button type="button" class="btn btn-primary btn-sm" id="exam-go-mistakes">Review Mistakes &rarr;</button>
        </div>
      ` : ''}

      <div class="grid-2" style="align-items:start;">
        <div class="card">
          <h2 class="section-heading">Mock Examination Configuration</h2>
          <div class="grid-2" style="gap:12px;margin-bottom:16px;">
            <div class="stat-tile">
              <div class="stat-label">Questions</div>
              <div class="stat-val">${effectiveTotal}</div>
              <div class="stat-hint">Bank: ${availableCount} verified Qs</div>
            </div>
            <div class="stat-tile">
              <div class="stat-label">Duration</div>
              <div class="stat-val">${durationLabel}</div>
              <div class="stat-hint">70s per question</div>
            </div>
            <div class="stat-tile">
              <div class="stat-label">Marks / Q</div>
              <div class="stat-val">+${settings.marksPerQuestion}</div>
              <div class="stat-hint">Auto-scored</div>
            </div>
            <div class="stat-tile">
              <div class="stat-label">Negative Marking</div>
              <div class="stat-val">None (0)</div>
              <div class="stat-hint">JMI Rule: No Minus Marking</div>
            </div>
          </div>

          <button type="button" class="btn btn-primary btn-lg" style="width:100%;" id="exam-start-btn" ${(effectiveTotal === 0 || syllabusLock.locked || mistakesLocked) ? 'disabled' : ''}>
            ${syllabusLock.locked
              ? `🔒 Locked — Complete All ${syllabusLock.totalChapters} Chapters (${syllabusLock.chaptersCompleted}/${syllabusLock.totalChapters})`
              : (mistakesLocked
                ? `Locked — Revise Mistakes First (${pendingMistakesCount}/${mistakesLockLimit})`
                : `Download &amp; Start Mock Exam (${effectiveTotal} Qs)`)}
          </button>
        </div>

        <div class="card card-sky">
          <h2 class="section-heading">Offline-Resilient Exam Rules</h2>
          <ul class="concept-list" style="margin-top:0;">
            <li><strong>Pre-Frozen Paper:</strong> All ${effectiveTotal} questions are validated, locked, and saved to IndexedDB before the clock starts.</li>
            <li><strong>70s Per Question:</strong> Each question has a 70-second timer; total time is ${durationLabel}.</li>
            <li><strong>Answer Lock:</strong> Once you select an option, it locks automatically and cannot be changed.</li>
            <li><strong>Offline Safe &amp; Auto-Submit:</strong> Continues offline and submits automatically at <code>00:00</code>.</li>
          </ul>
        </div>
      </div>

      <div class="card" style="margin-top:20px;">
        <div class="row-wrap" style="justify-content:space-between;margin-bottom:10px;">
          <h2 class="section-heading" style="margin:0;">Mock Test History (${mockHistory.length})</h2>
          <span class="small-note">Purana koi bhi Mock Test dekh kar dubara de sakte hain</span>
        </div>
        ${mockHistory.length > 0 ? `
          <div class="table-wrap">
            <table class="data-table">
              <thead><tr><th>Date</th><th>Title</th><th>Score</th><th>Accuracy</th><th>Time</th><th>Actions</th></tr></thead>
              <tbody>
                ${mockHistory.slice(0, 15).map((m) => `
                  <tr>
                    <td>${new Date(m.submittedAt).toLocaleDateString()}</td>
                    <td><strong>${esc(m.title)}</strong></td>
                    <td><strong>${m.correctCount ?? m.score}/${m.totalQuestions ?? m.maxScore} (${m.percentage}%)</strong></td>
                    <td>${m.accuracy}%</td>
                    <td>${global.ARTimer.formatHumanDuration(m.timeUsedSec || 0)}</td>
                    <td>
                      <div class="row-wrap" style="gap:6px;">
                        <button type="button" class="btn btn-subtle btn-sm" data-mh-rep="${esc(m.id || m.attemptId)}">Report</button>
                        <button type="button" class="btn btn-primary btn-sm" data-mh-retake="${esc(m.id || m.attemptId)}" ${syllabusLock.locked ? 'disabled title="Complete all chapters to unlock Mock Test"' : ''}>${syllabusLock.locked ? 'Locked 🔒' : 'Retake'}</button>
                      </div>
                    </td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        ` : '<p class="small-note" style="margin:0;">No mock tests completed yet.</p>'}
      </div>
    `;

    container.querySelector('#exam-go-learn')?.addEventListener('click', () => global.ARApp.navigate('learn'));
    container.querySelector('#exam-go-mistakes')?.addEventListener('click', () => global.ARApp.navigate('mistakes'));
    container.querySelectorAll('[data-mh-rep]').forEach((btn) => {
      btn.addEventListener('click', () => global.ARApp.navigate('results', { reportId: btn.getAttribute('data-mh-rep') }));
    });
    container.querySelectorAll('[data-mh-retake]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.getAttribute('data-mh-retake');
        const target = mockHistory.find((m) => (m.id === id || m.attemptId === id));
        if (!target) return;
        btn.disabled = true;
        btn.textContent = 'Starting...';
        try {
          await launchRetakeExam(container, target);
        } catch (err) {
          global.ARApp.showToast(err.message || 'Could not retake this mock test.', 'danger');
          btn.disabled = false;
          btn.textContent = 'Retake';
        }
      });
    });

    container.querySelector('#exam-home-btn').addEventListener('click', () => global.ARApp.navigate('dashboard'));
    container.querySelector('#exam-resume-btn')?.addEventListener('click', () => {
      if (savedExam?.examType === 'mock_exam' && syllabusLock.locked) {
        global.ARApp.showToast(`Full JMI Mock Test locked (${syllabusLock.chaptersCompleted}/${syllabusLock.totalChapters} chapters).`, 'warning');
        return;
      }
      activeExam = savedExam;
      activeExam.lastSwitchMs = Date.now();
      enterExamSimulator(container);
    });
    container.querySelector('#exam-discard-btn')?.addEventListener('click', async () => {
      const ok = await global.ARApp.confirmDialog('Discard Active Exam?', 'Clear saved answers for this unfinished exam?', 'Discard');
      if (ok) {
        await global.ARStorage.clearActiveExam();
        renderExamView(container);
      }
    });

    container.querySelector('#exam-start-btn').addEventListener('click', async () => {
      if (syllabusLock.locked) {
        global.ARApp.showToast(`Full JMI Mock Test locked! Complete all ${syllabusLock.totalChapters} chapters first.`, 'warning');
        return;
      }
      if (savedExam) {
        const ok = await global.ARApp.confirmDialog('Start New Mock Exam?', 'This will replace your unfinished exam.');
        if (!ok) return;
      }

      const btn = container.querySelector('#exam-start-btn');
      btn.disabled = true;
      btn.textContent = 'Freezing & Downloading Paper...';

      let prepared = null;
      if (navigator.onLine && global.ARApi?.getCsrfToken()) {
        try {
          const res = await global.ARApi.prepareExam({ examType: 'mock_exam' });
          if (res && res.exam) {
            prepared = res.exam;
            await global.ARStorage.mergeQuestions(res.exam.questions || []);
          }
        } catch (err) {
          if (err && (err.code === 'SYLLABUS_INCOMPLETE' || err.status === 403)) {
            global.ARApp.showToast(err.message || 'Complete all chapters first to unlock Full JMI Mock Test.', 'warning');
            btn.disabled = true;
            btn.textContent = '🔒 Locked — Complete All Chapters First';
            return;
          }
          prepared = null;
        }
      }

      if (!prepared) {
        const selectedQuestions = selectLocalBalancedQuestions(questions, subjects, effectiveTotal);
        const now = Date.now();
        const durationSec = selectedQuestions.length * 70;
        prepared = {
          attemptId: `local_mock_${now}`,
          examType: 'mock_exam',
          title: `${settings.examTitle} — Mock Test`,
          startedAtMs: now,
          deadlineMs: now + durationSec * 1000,
          durationSec,
          questionLimitSec: 70,
          lockAnswerOnSelect: true,
          marksPerQuestion: settings.marksPerQuestion || 1,
          negativeMarking: false,
          negativeMarkValue: 0,
          questions: selectedQuestions,
          offlinePrepared: true
        };
      }

      activeExam = {
        id: prepared.attemptId,
        attemptId: prepared.attemptId,
        clientAttemptId: prepared.attemptId,
        examType: 'mock_exam',
        chapterId: null,
        subjectId: null,
        title: prepared.title,
        startedAtMs: prepared.startedAtMs,
        deadlineMs: prepared.deadlineMs,
        durationSec: prepared.durationSec,
        questionLimitSec: Number(prepared.questionLimitSec) || 70,
        lockAnswerOnSelect: prepared.lockAnswerOnSelect !== false,
        questionDeadlines: {},
        timedOutQuestions: {},
        marksPerQuestion: prepared.marksPerQuestion || 1,
        negativeMarking: Boolean(prepared.negativeMarking),
        negativeMarkValue: Number(prepared.negativeMarkValue || 0),
        questions: prepared.questions,
        answers: {},
        markedReview: {},
        questionTimes: {},
        currentIndex: 0,
        lastSwitchMs: Date.now(),
        offlinePrepared: Boolean(prepared.offlinePrepared)
      };

      ensureCurrentQuestionDeadline();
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
    submittingLock = false;
    ensureCurrentQuestionDeadline();
    global.document.body.classList.add('exam-mode-active');
    renderExamWorkspace(container);
    hydrateExamBookmarks(container);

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
        if (activeExam && activeExam.questionLimitSec) {
          const question = activeExam.questions[activeExam.currentIndex];
          const questionPill = container.querySelector('#exam-question-timer-pill');
          const questionText = container.querySelector('#exam-question-timer-text');
          const isExpired = Boolean(activeExam.timedOutQuestions?.[question.id]);
          const remaining = isExpired
            ? 0
            : Math.ceil(Math.max(0, (activeExam.questionDeadlines[question.id] - Date.now()) / 1000));
          if (questionText) questionText.textContent = global.ARTimer.formatDuration(remaining);
          if (questionPill) {
            questionPill.classList.toggle('is-warning', remaining <= 30 && remaining > 10);
            questionPill.classList.toggle('is-critical', remaining <= 10);
          }
          if (remaining === 0 && !isExpired) advanceAfterQuestionTimeout(container);
        }
        if (activeExam) {
          const curQ = activeExam.questions[activeExam.currentIndex];
          const paceEl = container.querySelector('#exam-q-pace-badge');
          if (curQ && paceEl) {
            const curDelta = activeExam.lastSwitchMs ? Math.max(0, Math.round((Date.now() - activeExam.lastSwitchMs) / 1000)) : 0;
            const elapsed = (activeExam.questionTimes?.[curQ.id] || 0) + curDelta;
            paceEl.className = `badge ${elapsed <= 45 ? 'badge-success' : elapsed <= 65 ? 'badge-warning' : 'badge-danger'}`;
            paceEl.textContent = elapsed <= 45 ? `On Pace: ${elapsed}s / 70s` : elapsed <= 65 ? `Wrap Up: ${elapsed}s / 70s` : `Slow (${elapsed}s) — Mark & Move`;
          }
        }
      },
      onExpire: () => finalizeExamSubmission(container, true)
    });
    examTimer.start();
  }

  function renderExamWorkspace(container) {
    if (!activeExam) return;
    if (ensureCurrentQuestionDeadline()) persistExam();
    const esc = global.ARAnalytics.escapeHtml;
    const total = activeExam.questions.length;
    const idx = activeExam.currentIndex;
    const q = activeExam.questions[idx];
    const selected = activeExam.answers[q.id];
    const isMarked = Boolean(activeExam.markedReview[q.id]);
    const isStarred = examBookmarkedSet.has(q.id);

    const answeredCount = Object.keys(activeExam.answers).length;
    const markedCount = Object.keys(activeExam.markedReview).filter((k) => activeExam.markedReview[k]).length;
    const unattemptedCount = total - answeredCount;
    const remSec = Math.ceil(Math.max(0, activeExam.deadlineMs - Date.now()) / 1000);

    const isLockedMode = Boolean(activeExam.lockAnswerOnSelect !== false);
    const isAnswerLocked = isLockedMode && selected !== undefined;
    const isQuestionExpired = Boolean(
      activeExam.questionLimitSec &&
      (activeExam.timedOutQuestions?.[q.id] || Date.now() >= activeExam.questionDeadlines?.[q.id])
    );
    const optionsDisabled = isAnswerLocked || isQuestionExpired;

    const optionsHtml = q.options.map((opt, i) => `
      <button type="button" class="option-btn ${selected === i ? 'is-selected' : ''} ${optionsDisabled ? 'is-locked' : ''}" data-exam-opt="${i}" ${optionsDisabled ? 'disabled' : ''}>
        <span class="option-key">${LETTERS[i]}</span>
        <span class="option-label">${esc(opt)}</span>
      </button>
    `).join('');

    const paletteButtons = activeExam.questions.map((item, pIdx) => {
      const stateCls = getPaletteStateClass(item);
      const curCls = pIdx === idx ? 'is-current' : '';
      return `<button type="button" class="palette-btn ${stateCls} ${curCls}" data-palette-idx="${pIdx}">${pIdx + 1}</button>`;
    }).join('');

    container.innerHTML = `
      <div class="exam-topbar" role="region" aria-label="Examination Status Bar">
        <div>
          <div style="font-weight:800;font-size:0.96rem;">${esc(activeExam.title)}</div>
          <div style="font-size:0.78rem;color:var(--sky-200);">
            Q ${idx + 1}/${total} • Attempted ${answeredCount}/${total} • ${navigator.onLine ? 'Online Auto-Save' : 'Offline Safe Mode'}
          </div>
        </div>

        <div class="row-wrap" style="gap:10px;">
            ${activeExam.questionLimitSec ? `
              <div id="exam-question-timer-pill" class="exam-timer-pill" aria-live="off">
                <span>Question:</span>
                <span id="exam-question-timer-text">${global.ARTimer.formatDuration(Math.ceil(Math.max(0, (activeExam.questionDeadlines[q.id] - Date.now()) / 1000)))}</span>
              </div>
            ` : ''}
          <div id="exam-timer-pill" class="exam-timer-pill" aria-live="off">
            <span>Left:</span>
            <span id="exam-timer-text">${global.ARTimer.formatDuration(remSec)}</span>
          </div>
          <button type="button" class="btn btn-sky btn-sm" id="exam-submit-top-btn">Submit</button>
        </div>
      </div>

      <div class="exam-layout">
        <div class="card">
          <div class="question-meta-bar">
            <div class="row-wrap" style="gap:6px;">
              <span class="badge badge-navy">Q${idx + 1}</span>
              <span class="badge badge-sky">${esc(sectionNameLookup[q.subject || q.subjectId] || q.subject || '')}</span>
              <span class="badge badge-neutral">${esc(q.difficulty === 'Difficult' ? 'Hard' : (q.difficulty || 'Moderate'))}</span>
              <span class="badge badge-success" id="exam-q-pace-badge">${activeExam.questionTimes?.[q.id] || 0}s / 70s</span>
              ${isAnswerLocked ? '<span class="badge badge-warning">Answer Locked</span>' : ''}
              ${isQuestionExpired && !isAnswerLocked ? '<span class="badge badge-danger">Time Up (70s)</span>' : ''}
            </div>
            ${isMarked ? '<span class="badge badge-review">Marked for Review</span>' : ''}
          </div>

          <div class="question-text">${esc(q.question)}</div>
          <div class="options-list">${optionsHtml}</div>

          <div class="question-nav-footer">
            <div class="row-wrap" style="gap:8px;">
              <button type="button" class="btn btn-secondary btn-sm" id="exam-roughpad-toggle">&#9999;&#65039; Rough Pad</button>
              <button type="button" class="btn ${isStarred ? 'btn-warning' : 'btn-subtle'} btn-sm" id="exam-bookmark-btn">
                ${isStarred ? '★ Starred' : '☆ Star'}
              </button>
              <button type="button" class="btn btn-secondary btn-sm" id="exam-mark-btn">
                ${isMarked ? 'Unmark Review' : 'Mark for Review'}
              </button>
              ${!isLockedMode ? `
                <button type="button" class="btn btn-ghost btn-sm" id="exam-clear-btn" ${selected === undefined ? 'disabled' : ''}>
                  Clear Response
                </button>
              ` : '<span class="small-note">Selected option cannot be changed</span>'}
            </div>
            <div class="row-wrap" style="gap:8px;">
              <button type="button" class="btn btn-secondary" id="exam-prev-btn" ${idx === 0 ? 'disabled' : ''}>&larr; Prev</button>
              ${idx < total - 1
                ? '<button type="button" class="btn btn-primary" id="exam-next-btn">Save &amp; Next &rarr;</button>'
                : '<button type="button" class="btn btn-success" id="exam-finish-btn">Review &amp; Submit</button>'}
            </div>
          </div>
          <div id="exam-roughpad-wrap" class="hidden" style="margin-top:14px;"></div>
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
        if (isLockedMode && activeExam.answers[q.id] !== undefined) {
          return;
        }
        if (activeExam.questionLimitSec && (activeExam.timedOutQuestions?.[q.id] || Date.now() >= activeExam.questionDeadlines[q.id])) {
          await advanceAfterQuestionTimeout(container);
          return;
        }
        activeExam.answers[q.id] = Number(btn.getAttribute('data-exam-opt'));
        recordCurrentQuestionTime();
        await persistExam();
        renderExamWorkspace(container);
      });
    });

    let examPadInstance = null;
    container.querySelector('#exam-roughpad-toggle')?.addEventListener('click', () => {
      const wrap = container.querySelector('#exam-roughpad-wrap');
      if (!wrap) return;
      const willOpen = wrap.classList.contains('hidden');
      wrap.classList.toggle('hidden', !willOpen);
      if (willOpen && !examPadInstance && global.ARStudentTools) {
        examPadInstance = global.ARStudentTools.createRoughPadWidget(wrap);
      } else if (willOpen && examPadInstance) {
        examPadInstance.resize();
      }
    });

    container.querySelector('#exam-mark-btn').addEventListener('click', async () => {
      activeExam.markedReview[q.id] = !activeExam.markedReview[q.id];
      recordCurrentQuestionTime();
      await persistExam();
      renderExamWorkspace(container);
    });

    container.querySelector('#exam-bookmark-btn')?.addEventListener('click', async (e) => {
      if (!global.ARStorage?.toggleBookmarkedQuestion) return;
      const nowStarred = await global.ARStorage.toggleBookmarkedQuestion(q.id);
      if (nowStarred) examBookmarkedSet.add(q.id);
      else examBookmarkedSet.delete(q.id);
      examBookmarkLoaded = true;
      e.currentTarget.className = `btn ${nowStarred ? 'btn-warning' : 'btn-subtle'} btn-sm`;
      e.currentTarget.textContent = nowStarred ? '★ Starred' : '☆ Star';
    });

    container.querySelector('#exam-clear-btn')?.addEventListener('click', async () => {
      if (isLockedMode) return;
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

    container.querySelector('#exam-next-btn')?.addEventListener('click', async () => {
      if (activeExam.currentIndex < total - 1) {
        recordCurrentQuestionTime();
        activeExam.currentIndex++;
        await persistExam();
        renderExamWorkspace(container);
      }
    });

    container.querySelectorAll('[data-palette-idx]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        recordCurrentQuestionTime();
        activeExam.currentIndex = Number(btn.getAttribute('data-palette-idx'));
        await persistExam();
        renderExamWorkspace(container);
      });
    });

    container.querySelector('#exam-palette-toggle')?.addEventListener('click', () => {
      paletteOpenMobile = !paletteOpenMobile;
      renderExamWorkspace(container);
    });

    container.querySelector('#exam-pause-exit-btn')?.addEventListener('click', async () => {
      recordCurrentQuestionTime();
      await persistExam();
      stopExamTimer();
      global.ARApp.showToast('Examination saved locally. Resume anytime.', 'success');
      global.ARApp.navigate('dashboard');
    });

    const openSubmitModal = () => promptSubmitConfirmation(container);
    container.querySelector('#exam-submit-top-btn').addEventListener('click', openSubmitModal);
    container.querySelector('#exam-submit-side-btn')?.addEventListener('click', openSubmitModal);
    container.querySelector('#exam-finish-btn')?.addEventListener('click', openSubmitModal);
  }

  async function promptSubmitConfirmation(container) {
    if (!activeExam) return;
    const total = activeExam.questions.length;
    const attempted = Object.keys(activeExam.answers).length;
    const marked = Object.keys(activeExam.markedReview).filter((k) => activeExam.markedReview[k]).length;

    const ok = await global.ARApp.confirmDialog(
      'Submit Examination?',
      `
        <div class="grid-3" style="gap:10px;margin-bottom:12px;">
          <div class="stat-tile"><div class="stat-label">Attempted</div><div class="stat-val" style="color:var(--success-text);">${attempted}</div></div>
          <div class="stat-tile"><div class="stat-label">Unattempted</div><div class="stat-val">${total - attempted}</div></div>
          <div class="stat-tile"><div class="stat-label">Marked</div><div class="stat-val" style="color:var(--review-text);">${marked}</div></div>
        </div>
        <p style="margin:0;">Your answers will be scored and detailed analysis generated.</p>
      `,
      'Submit Now'
    );
    if (ok) await finalizeExamSubmission(container, false);
  }

  async function finalizeExamSubmission(container, autoSubmitted = false) {
    if (!activeExam || submittingLock) return;
    submittingLock = true;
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
        subject: q.subject || q.subjectId,
        chapter: q.chapter || q.chapterId,
        topic: q.topic || 'Core Concept',
        difficulty: q.difficulty || 'Moderate',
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

    let report = {
      id: exam.id,
      attemptId: exam.attemptId,
      clientAttemptId: exam.clientAttemptId || exam.id,
      examType: exam.examType || 'mock_exam',
      chapterId: exam.chapterId || null,
      chapterIds: exam.chapterIds || [],
      subjectId: exam.subjectId || null,
      assignedTestId: exam.assignedTestId || null,
      title: exam.title,
      usedGemini: Boolean(exam.usedGemini),
      startedAt: exam.startedAtMs,
      deadlineAt: exam.deadlineMs,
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
      marksPerQuestion: marksPerQ,
      negativeMarkingApplied: Boolean(exam.negativeMarking),
      negativeMarkValue: negVal,
      timeUsedSec,
      durationSec: exam.durationSec,
      questionLimitSec: exam.questionLimitSec || null,
      avgTimePerQuestionSec,
      items,
      rawAnswers: exam.answers,
      rawQuestionTimes: exam.questionTimes,
      rawMarkedReview: exam.markedReview
    };

    let syncedOnSubmit = false;
    if (navigator.onLine && !exam.offlinePrepared && global.ARApi?.getCsrfToken()) {
      try {
        const res = await global.ARApi.submitExam({
          attemptId: exam.attemptId,
          clientAttemptId: exam.clientAttemptId,
          answers: exam.answers,
          questionTimes: exam.questionTimes,
          markedReview: exam.markedReview,
          autoSubmitted,
          submittedAt
        });
        if (res && res.report) {
          report = { ...report, ...res.report, id: res.report.attemptId || report.id };
          syncedOnSubmit = true;
        }
      } catch (_err) {
        syncedOnSubmit = false;
      }
    }

    if (report.examType === 'mock_exam') {
      await global.ARStorage.saveMockResult(report, syncedOnSubmit);
    } else {
      await global.ARStorage.saveChapterTestResult({
        ...report,
        isWrongRetry: Boolean(exam.isWrongRetry),
        usedParentDoc: Boolean(exam.usedParentDoc),
        parentDocBatchId: exam.parentDocBatchId || null,
        parentDocSetIndex: Number.isInteger(exam.parentDocSetIndex) ? exam.parentDocSetIndex : null,
        parentDocAllInOne: Boolean(exam.parentDocAllInOne)
      }, syncedOnSubmit);
    }
    // Auto-mark any correctly answered mistake questions as revised (essential for Retry Wrong & 100% accuracy sync!)
    if (Array.isArray(report.items) && global.ARStorage?.updateMistake) {
      const correctIds = report.items.filter((it) => it && it.isCorrect && it.questionId).map((it) => it.questionId);
      if (correctIds.length > 0) {
        const allMis = await global.ARStorage.getAllMistakes().catch(() => []);
        const pendingSet = new Set(allMis.filter((m) => m && !m.revised).map((m) => m.questionId));
        for (const qid of correctIds) {
          if (pendingSet.has(qid)) {
            await global.ARStorage.updateMistake(qid, {
              revised: true,
              revisedAt: Date.now(),
              lastAttemptDate: global.ARStorage.todayKey(),
              lastAttemptAt: Date.now()
            }).catch(() => {});
          }
        }
      }
    }
    if (!syncedOnSubmit && navigator.onLine && global.ARStorage?.syncWithServer) {
      await global.ARStorage.syncWithServer().catch(() => {});
    }

    if (exam.usedParentDoc && exam.chapterId && global.ARStorage.saveChapterState) {
      const bId = exam.parentDocBatchId || 'parent_doc';
      const curState = await global.ARStorage.getChapterState(exam.chapterId);
      const patch = {};
      if (exam.examType === 'chapter_test') {
        patch.chapterTestDone = true;
        patch.parentDocChapterTestDoneFor = bId;
      } else if (exam.examType === 'daily_chapter') {
        patch.dailyMcqDone = true;
        const allLocal = (await global.ARStorage.getQuestions()).filter((q) => (q.chapter || q.chapterId) === exam.chapterId && q.isParentDoc && !q.disabledByParent);
        const totalSets = Math.max(1, Math.ceil(allLocal.length / 100));
        if (exam.parentDocAllInOne || totalSets === 1) {
          patch.parentDocDailySetsBatch = bId;
          patch.parentDocCompletedSets = Array.from({ length: totalSets }, (_, i) => i);
          patch.parentDocDailyTestDoneFor = bId;
        } else if (Number.isInteger(exam.parentDocSetIndex)) {
          const prevSets = curState?.parentDocDailySetsBatch === bId && Array.isArray(curState?.parentDocCompletedSets)
            ? curState.parentDocCompletedSets
            : [];
          const nextSets = [...new Set([...prevSets, exam.parentDocSetIndex])].sort((a, b) => a - b);
          patch.parentDocDailySetsBatch = bId;
          patch.parentDocCompletedSets = nextSets;
          if (Array.from({ length: totalSets }, (_, i) => i).every((idx) => nextSets.includes(idx))) {
            patch.parentDocDailyTestDoneFor = bId;
          }
        }
      }
      if (Object.keys(patch).length > 0) {
        await global.ARStorage.saveChapterState(exam.chapterId, patch);
      }
    }
    await global.ARStorage.clearActiveExam();

    global.ARApp.showToast(
      syncedOnSubmit
        ? (autoSubmitted ? 'Time expired — submitted & synced!' : 'Submitted & synced to cloud!')
        : 'Saved locally — will sync automatically when online.',
      syncedOnSubmit ? 'success' : 'warning'
    );

    if (report.examType === 'mock_exam') {
      global.ARApp.navigate('results', { reportId: report.id });
    } else {
      global.ARApp.navigate('results', { reportId: report.id, customReport: report });
    }
  }

  async function launchPyqPaperExam(container, yearOrAll, opts = {}) {
    stopExamTimer();
    const cfg = (typeof opts === 'number') ? { questionCount: opts } : (opts || {});
    const isAllYears = String(yearOrAll || '').toLowerCase() === 'all';
    const cleanYear = isAllYears ? 'all' : Number(yearOrAll);
    const syllabusSubjectId = cfg.syllabusSubjectId ? String(cfg.syllabusSubjectId).trim() : '';
    const syllabusChapterId = cfg.syllabusChapterId ? String(cfg.syllabusChapterId).trim() : '';
    const syllabusTrack = cfg.syllabusTrack ? String(cfg.syllabusTrack).trim() : '';
    const filterLabel = cfg.filterLabel ? String(cfg.filterLabel).trim() : '';
    const preserveOrder = cfg.preserveOrder !== false;
    const questionCount = cfg.questionCount ?? 'all';

    let prepared = null;
    let onlineErr = null;
    if (navigator.onLine && global.ARApi?.getCsrfToken()) {
      try {
        const prepRes = await global.ARApi.prepareExam({
          examType: 'pyq_paper',
          pyqYear: cleanYear,
          questionCount,
          syllabusSubjectId,
          syllabusChapterId,
          syllabusTrack,
          filterLabel,
          preserveOrder
        });
        prepared = prepRes && prepRes.exam;
      } catch (err) {
        onlineErr = err;
        prepared = null;
      }
    }
    const [settings, subjects, allQs] = await Promise.all([
      global.ARStorage.getSettings(),
      global.ARStorage.getSubjects(),
      global.ARStorage.getQuestions()
    ]);
    sectionNameLookup = {
      pyq: 'JMI PYQ',
      ...Object.fromEntries((subjects || []).map((s) => [s.id, s.shortName || s.name]))
    };
    if (!prepared) {
      const pyqChapterId = isAllYears ? 'pyq-all' : `pyq-${cleanYear}`;
      let pool = (allQs || []).filter((q) => (isAllYears ? (q.isPyq || String(q.chapterId || '').startsWith('pyq-')) : q.chapterId === pyqChapterId) && !q.disabledByParent);
      if (syllabusSubjectId) pool = pool.filter((q) => q.syllabusSubjectId === syllabusSubjectId);
      if (syllabusChapterId) pool = pool.filter((q) => q.syllabusChapterId === syllabusChapterId);
      if (syllabusTrack) pool = pool.filter((q) => q.syllabusTrack === syllabusTrack);
      pool.sort((a, b) => (Number(a.pyqYear) || 0) - (Number(b.pyqYear) || 0) || (Number(a.questionNumber) || 999) - (Number(b.questionNumber) || 999));
      const picked = (questionCount === 'all' || Number(questionCount) >= pool.length) ? pool : pool.slice(0, Math.max(1, Number(questionCount) || pool.length));
      if (picked.length === 0) {
        throw onlineErr || new Error('Offline mode: No cached PYQ JSON questions found for this selection.');
      }
      const durationSec = picked.length * 70;
      const attemptId = `pyqoff_${Date.now().toString(36)}`;
      prepared = {
        attemptId,
        examType: 'pyq_paper',
        title: isAllYears ? `JMI PYQ${filterLabel ? ` • ${filterLabel}` : ''} (${picked.length} Qs)` : `JMI ${cleanYear} PYQ${filterLabel ? ` • ${filterLabel}` : ''} (${picked.length} Qs)`,
        startedAtMs: Date.now(),
        deadlineMs: Date.now() + durationSec * 1000,
        durationSec,
        questionLimitSec: 70,
        lockAnswerOnSelect: true,
        marksPerQuestion: settings.marksPerQuestion || 1,
        negativeMarking: false,
        negativeMarkValue: 0,
        questions: picked
      };
    }

    if (!prepared || !Array.isArray(prepared.questions) || prepared.questions.length === 0) {
      throw new Error('Could not prepare PYQ examination.');
    }

    activeExam = {
      id: prepared.attemptId,
      attemptId: prepared.attemptId,
      clientAttemptId: prepared.attemptId,
      examType: prepared.examType,
      chapterId: syllabusChapterId || null,
      subjectId: syllabusSubjectId || 'pyq',
      title: prepared.title,
      startedAtMs: prepared.startedAtMs,
      deadlineMs: prepared.deadlineMs,
      durationSec: prepared.durationSec,
      questionLimitSec: Number(prepared.questionLimitSec) || 70,
      lockAnswerOnSelect: prepared.lockAnswerOnSelect !== false,
      questionDeadlines: {},
      timedOutQuestions: {},
      marksPerQuestion: prepared.marksPerQuestion || 1,
      negativeMarking: Boolean(prepared.negativeMarking),
      negativeMarkValue: Number(prepared.negativeMarkValue || 0),
      questions: prepared.questions,
      answers: {},
      markedReview: {},
      questionTimes: {},
      currentIndex: 0,
      lastSwitchMs: Date.now(),
      offlinePrepared: !navigator.onLine
    };

    ensureCurrentQuestionDeadline();
    await persistExam();
    enterExamSimulator(container);
  }

  async function launchParentAssignedTest(container, assignedTest) {
    if (!assignedTest || !Array.isArray(assignedTest.chapterIds) || assignedTest.chapterIds.length === 0) {
      throw new Error('Parent assigned test has no chapters.');
    }
    stopExamTimer();
    const [settings, subjects, allQuestions, mistakes] = await Promise.all([
      global.ARStorage.getSettings(),
      global.ARStorage.getSubjects(),
      global.ARStorage.getQuestions(),
      global.ARStorage.getAllMistakes()
    ]);
    sectionNameLookup = Object.fromEntries(subjects.map((s) => [s.id, s.shortName || s.name]));

    let prepared = null;
    if (navigator.onLine && global.ARApi?.getCsrfToken()) {
      try {
        const res = await global.ARApi.prepareExam({
          examType: 'parent_assigned_test',
          assignedTestId: assignedTest.testId,
          chapterIds: assignedTest.chapterIds,
          questionCount: assignedTest.questionCount || 25,
          difficultyMode: assignedTest.difficultyMode || 'Mixed',
          mistakesOnly: Boolean(assignedTest.mistakesOnly)
        });
        if (res && res.exam) {
          prepared = res.exam;
          await global.ARStorage.mergeQuestions(res.exam.questions || []);
        }
      } catch (_err) {
        prepared = null;
      }
    }

    if (!prepared) {
      const customList = Array.isArray(assignedTest.customQuestions) ? assignedTest.customQuestions : [];
      let selected = [];
      if (customList.length > 0) {
        selected = customList.slice(0, 400);
      } else {
        const chSet = new Set(assignedTest.chapterIds);
        const qMap = new Map(allQuestions.map((q) => [q.id, q]));
        let pool = [];
        if (assignedTest.mistakesOnly) {
          pool = mistakes
            .filter((m) => chSet.has(m.chapter) && m.question)
            .map((m) => qMap.get(m.questionId) || ({
              id: m.questionId,
              subjectId: m.subject,
              chapterId: m.chapter,
              subject: m.subject,
              chapter: m.chapter,
              topic: m.topic || 'Core Concept',
              difficulty: m.difficulty || 'Moderate',
              question: m.question,
              options: m.options || [],
              correctIndex: Number(m.correctIndex || 0),
              explanation: m.explanation || ''
            }));
        }
        if (pool.length < (assignedTest.questionCount || 25)) {
          const seen = new Set(pool.map((q) => q.id));
          const extra = allQuestions.filter((q) => chSet.has(q.chapterId || q.chapter) && !seen.has(q.id));
          pool = [...pool, ...extra];
        }
        const target = Math.min(pool.length, Number(assignedTest.questionCount || 25));
        selected = selectLocalBalancedQuestions(pool, subjects, target, null);
      }
      if (selected.length === 0) throw new Error('No questions available for this Parent Assigned Test yet.');
      const now = Date.now();
      const durationSec = selected.length * 70;
      prepared = {
        attemptId: `local_pat_${now}`,
        examType: 'parent_assigned_test',
        assignedTestId: assignedTest.testId,
        chapterIds: assignedTest.chapterIds,
        title: assignedTest.title || 'Parent Assigned Test',
        marksPerQuestion: settings.marksPerQuestion || 1,
        negativeMarking: false,
        negativeMarkValue: 0,
        durationSec,
        questionLimitSec: 70,
        lockAnswerOnSelect: true,
        startedAtMs: now,
        deadlineMs: now + durationSec * 1000,
        questions: selected,
        offlinePrepared: true
      };
    }

    activeExam = {
      id: prepared.attemptId,
      attemptId: prepared.attemptId,
      clientAttemptId: prepared.attemptId,
      examType: 'parent_assigned_test',
      assignedTestId: assignedTest.testId,
      chapterId: null,
      chapterIds: prepared.chapterIds || assignedTest.chapterIds,
      subjectId: null,
      title: prepared.title,
      startedAtMs: prepared.startedAtMs,
      deadlineMs: prepared.deadlineMs,
      durationSec: prepared.durationSec,
      questionLimitSec: Number(prepared.questionLimitSec) || 70,
      lockAnswerOnSelect: prepared.lockAnswerOnSelect !== false,
      questionDeadlines: {},
      timedOutQuestions: {},
      marksPerQuestion: prepared.marksPerQuestion || 1,
      negativeMarking: Boolean(prepared.negativeMarking),
      negativeMarkValue: Number(prepared.negativeMarkValue || 0),
      questions: prepared.questions,
      answers: {},
      markedReview: {},
      questionTimes: {},
      currentIndex: 0,
      lastSwitchMs: Date.now(),
      offlinePrepared: Boolean(prepared.offlinePrepared)
    };

    ensureCurrentQuestionDeadline();
    await persistExam();
    enterExamSimulator(container);
  }

  async function launchWrongRetryExam(container, sourceReport) {
    if (!sourceReport || !Array.isArray(sourceReport.items) || sourceReport.items.length === 0) {
      throw new Error('No question records found for this test.');
    }
    const wrongItems = sourceReport.items.filter((it) => it && !it.isCorrect);
    if (wrongItems.length === 0) {
      throw new Error('Saare questions pehle se sahi hain — koi wrong question retry ke liye nahi hai!');
    }
    stopExamTimer();
    const [settings, subjects, allQuestions] = await Promise.all([
      global.ARStorage.getSettings(),
      global.ARStorage.getSubjects(),
      global.ARStorage.getQuestions()
    ]);
    sectionNameLookup = {
      pyq: 'JMI PYQ',
      ...Object.fromEntries(subjects.map((s) => [s.id, s.shortName || s.name]))
    };
    const qMap = new Map(allQuestions.map((q) => [q.id, q]));
    const selected = wrongItems.map((it, idx) => {
      const snap = it.questionSnapshot || {};
      const fromBank = qMap.get(it.questionId) || {};
      return {
        id: it.questionId || fromBank.id || `retry_q_${idx}`,
        subjectId: it.subject || snap.subject || snap.subjectId || fromBank.subjectId || sourceReport.subjectId || 'general',
        chapterId: it.chapter || snap.chapter || snap.chapterId || fromBank.chapterId || sourceReport.chapterId || 'general',
        subject: it.subject || snap.subject || fromBank.subject || sourceReport.subjectId || 'general',
        chapter: it.chapter || snap.chapter || fromBank.chapter || sourceReport.chapterId || 'general',
        topic: it.topic || snap.topic || fromBank.topic || 'Retry Concept',
        difficulty: it.difficulty || snap.difficulty || fromBank.difficulty || 'Moderate',
        question: snap.question || fromBank.question || it.question || 'Question',
        options: Array.isArray(snap.options) && snap.options.length > 0 ? snap.options : (fromBank.options || it.options || []),
        correctIndex: Number.isInteger(it.correctIndex) ? it.correctIndex : Number(snap.correctIndex ?? fromBank.correctIndex ?? 0),
        explanation: snap.explanation || fromBank.explanation || it.explanation || '',
        concept: snap.concept || fromBank.concept || ''
      };
    }).filter((q) => q.question && q.options.length >= 2);

    if (selected.length === 0) throw new Error('Retry questions could not be loaded.');
    const now = Date.now();
    const durationSec = selected.length * 70;
    activeExam = {
      id: `local_wretry_${now}`,
      attemptId: `local_wretry_${now}`,
      clientAttemptId: `local_wretry_${now}`,
      examType: sourceReport.examType || 'chapter_test',
      chapterId: sourceReport.chapterId || selected[0]?.chapterId || null,
      chapterIds: sourceReport.chapterIds || (sourceReport.chapterId ? [sourceReport.chapterId] : []),
      subjectId: sourceReport.subjectId || selected[0]?.subjectId || null,
      title: `Retry Wrong (${selected.length} Qs • 70s/Q) — ${sourceReport.title || 'Test'}`,
      isWrongRetry: true,
      startedAtMs: now,
      deadlineMs: now + durationSec * 1000,
      durationSec,
      questionLimitSec: 70,
      lockAnswerOnSelect: true,
      questionDeadlines: {},
      timedOutQuestions: {},
      marksPerQuestion: settings.marksPerQuestion || 1,
      negativeMarking: false,
      negativeMarkValue: 0,
      questions: selected,
      answers: {},
      markedReview: {},
      questionTimes: {},
      currentIndex: 0,
      lastSwitchMs: now,
      offlinePrepared: true
    };
    ensureCurrentQuestionDeadline();
    await persistExam();
    enterExamSimulator(container);
  }

  global.ARExamination = {
    renderExamView,
    launchPreparedChapterExam,
    launchSelectedChaptersExam,
    launchPyqPaperExam,
    launchRetakeExam,
    launchWrongRetryExam,
    launchParentAssignedTest,
    stopExamTimer
  };
})(window);
