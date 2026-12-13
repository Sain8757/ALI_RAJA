/* =========================================================
   ALI RAJA | practice.js
   10 Independent Sections (110 Exact Chapters/Topics)
   5 Independent Chapter Sections:
   1. AI Notes | 2. Daily MCQ Exam | 3. Chapter Test |
   4. Revision & Mistakes | 5. Vocabulary Builder
   ========================================================= */

(function (global) {
  'use strict';

  const LETTERS = ['A', 'B', 'C', 'D'];
  const PRACTICE_BATCH_SIZE = 20;
  const TARGET_ROTATION_POOL_SIZE = 500;
  let activeSession = null;
  let currentSectionFilter = 'all';
  let currentChapterSearch = '';

  function syllabusBadge(status) {
    if (status === 'verified_official') return '<span class="badge badge-success">Verified JMI Syllabus</span>';
    return '<span class="badge badge-sky">Reference Book Syllabus</span>';
  }

  function importanceBadge(imp) {
    if (imp === 'high') return '<span class="badge badge-danger">High Exam Weight</span>';
    if (imp === 'moderate') return '<span class="badge badge-warning">Moderate Weight</span>';
    if (imp === 'low') return '<span class="badge badge-neutral">Low Weight</span>';
    return '<span class="badge badge-neutral">Weight: Unverified</span>';
  }

  function difficultyBadge(diff) {
    if (diff === 'Easy') return '<span class="badge badge-success">Easy</span>';
    if (diff === 'Hard' || diff === 'Difficult') return '<span class="badge badge-warning">Hard</span>';
    return '<span class="badge badge-navy">Moderate</span>';
  }

  function revisionBadge(status) {
    if (status === 'Completed' || status === 'Revised') return `<span class="badge badge-success">${status}</span>`;
    if (status === 'Weak — Needs Revision') return '<span class="badge badge-danger">Weak — Needs Revision</span>';
    if (status === 'In Progress') return '<span class="badge badge-sky">In Progress</span>';
    return '<span class="badge badge-neutral">Not Started</span>';
  }

  function getChapterFullPool(chapterId, subjectId, curatedQuestions) {
    if (global.ARGenerator && typeof global.ARGenerator.buildChapterRotationalPool === 'function') {
      return global.ARGenerator.buildChapterRotationalPool(chapterId, subjectId, curatedQuestions, TARGET_ROTATION_POOL_SIZE);
    }
    return (curatedQuestions || []).filter((q) => (q.chapter || q.chapterId) === chapterId);
  }

  function shuffleArray(items) {
    const shuffled = [...items];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    return shuffled;
  }

  async function renderSubjectsAndChapters(container, options = {}) {
    const mode = options.mode || 'learn';
    if (options.subjectFilter) currentSectionFilter = options.subjectFilter;

    if (options.chapterId) {
      if (options.customQuestions) {
        await startChapterPractice(container, options.chapterId, options.difficulty || 'All', options.customQuestions, options.customTitle, options.onReassessComplete);
        return;
      }
      await renderChapterPage(container, options.chapterId, options.tab || 'notes');
      return;
    }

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

    const esc = global.ARAnalytics.escapeHtml;
    const filteredSections = currentSectionFilter === 'all' ? subjects : subjects.filter((s) => s.id === currentSectionFilter);

    const tabsHtml = `
      <div class="subject-tabs" role="tablist" aria-label="Filter by Independent Section">
        <button type="button" class="filter-chip ${currentSectionFilter === 'all' ? 'active' : ''}" data-sub="all">
          All 10 Sections (${stats.totalChapters})
        </button>
        ${subjects.map((s) => `
          <button type="button" class="filter-chip ${currentSectionFilter === s.id ? 'active' : ''}" data-sub="${esc(s.id)}">
            ${esc(s.shortName || s.name)} (${(s.chapters || []).length})
          </button>
        `).join('')}
      </div>
    `;

    const sectionsHtml = filteredSections.map((sub) => {
      const subStat = stats.subjectStats.find((st) => st.id === sub.id) || { completedChapters: 0, totalChapters: (sub.chapters || []).length };
      const qTerm = currentChapterSearch.trim().toLowerCase();
      const visibleChapters = (sub.chapters || []).filter((ch) => !qTerm || `${ch.bookCode || ''} ${ch.title} ${ch.pages || ''}`.toLowerCase().includes(qTerm));
      if (visibleChapters.length === 0) return '';

      const chaptersHtml = visibleChapters.map((ch) => {
        const chStat = stats.chapterStats[ch.id] || {
          totalQuestionsInBank: 0, attemptsCount: 0, accuracy: 0, progressPct: 0, revisionStatus: 'Not Started', sectionsCompletedCount: 0
        };
        return `
          <article class="card chapter-card">
            <div class="row-wrap" style="justify-content:space-between;">
              <span class="small-note" style="font-weight:700;color:var(--sky-700);">
                ${esc(ch.bookCode || '')} ${ch.pages ? `• pp. ${esc(ch.pages)}` : ''}
              </span>
              <div class="row-wrap" style="gap:6px;">
                ${difficultyBadge(ch.difficulty)}
                ${revisionBadge(chStat.revisionStatus)}
              </div>
            </div>

            <div>
              <h3 class="chapter-title">${esc(ch.title)}</h3>
              <p class="small-note" style="margin:5px 0 0;">${esc(sub.name)}</p>
            </div>

            <div class="row-wrap" style="gap:6px;">
              ${syllabusBadge(ch.syllabusStatus)}
              ${importanceBadge(ch.examImportance)}
              <span class="badge badge-neutral">${chStat.sectionsCompletedCount}/5 Sections</span>
            </div>

            <div>
              <div class="bar-chart-label" style="font-size:0.82rem;margin-bottom:6px;">
                <span>Completion: ${chStat.progressPct}%</span>
                <span>Accuracy: ${chStat.attemptsCount > 0 ? chStat.accuracy + '%' : '—'}</span>
              </div>
              <div class="progress-track">
                <div class="progress-fill" style="width:${chStat.progressPct}%;"></div>
              </div>
            </div>

            <div class="row-wrap" style="margin-top:auto;padding-top:4px;gap:6px;">
              <button type="button" class="btn btn-primary btn-sm" data-open-chapter="${esc(ch.id)}" data-open-tab="notes">Open Chapter</button>
              <button type="button" class="btn btn-secondary btn-sm" data-open-chapter="${esc(ch.id)}" data-open-tab="daily_mcq">Daily MCQ</button>
              <button type="button" class="btn btn-subtle btn-sm" data-open-chapter="${esc(ch.id)}" data-open-tab="test">Test</button>
            </div>
          </article>
        `;
      }).join('');

      return `
        <section class="learn-subject-group" style="margin-bottom:28px;">
          <div class="section-heading" style="flex-wrap:wrap;">
            <span>${esc(sub.shortName || sub.name)} • ${subStat.totalChapters} chapters</span>
            <span class="badge badge-navy">${subStat.completedChapters}/${subStat.totalChapters} Done</span>
          </div>
          <div class="grid-2">${chaptersHtml}</div>
        </section>
      `;
    }).join('');

    container.innerHTML = `
      <div class="page-header learn-hero">
        <div>
          <span class="learn-kicker">YOUR LEARNING LIBRARY</span>
          <h1 class="page-title">${mode === 'learn' ? 'Choose a subject' : 'Chapter practice'}</h1>
          <p class="page-subtitle">Browse your 10 subjects, search for a chapter, and keep track of your progress.</p>
        </div>
        <div class="learn-hero-side">
          <div class="learn-unit-count"><strong>${stats.totalChapters}</strong><span>chapters to explore</span></div>
          <button type="button" class="btn btn-secondary btn-sm" data-back-dash>
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 12H5"/><path d="m12 19-7-7 7-7"/></svg>
            Home
          </button>
        </div>
      </div>

      <div class="learn-tools">
        <label class="learn-search-wrap" for="chap-search-input">
          <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/></svg>
          <input id="chap-search-input" type="search" class="input" placeholder="Find a chapter..." value="${esc(currentChapterSearch)}">
        </label>
        <span class="learn-progress-count"><strong>${stats.chaptersCompleted}</strong> of ${stats.totalChapters} chapters completed</span>
      </div>

      ${tabsHtml}
      ${sectionsHtml || '<div class="card empty-state"><h3>No matching chapters</h3><p>Clear the search box or switch sections above.</p></div>'}
    `;

    container.querySelector('[data-back-dash]').addEventListener('click', () => global.ARApp.navigate('dashboard'));
    container.querySelector('#chap-search-input').addEventListener('input', async (e) => {
      currentChapterSearch = e.target.value;
      const cursorPosition = e.target.selectionStart;
      await renderSubjectsAndChapters(container, { mode });
      const searchInput = container.querySelector('#chap-search-input');
      searchInput.focus({ preventScroll: true });
      searchInput.setSelectionRange(cursorPosition, cursorPosition);
    });
    container.querySelectorAll('[data-sub]').forEach((btn) => {
      btn.addEventListener('click', () => {
        global.ARApp.navigate('learn', { subjectFilter: btn.getAttribute('data-sub') });
      });
    });
    container.querySelectorAll('[data-open-chapter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        global.ARApp.navigate('chapter', {
          chapterId: btn.getAttribute('data-open-chapter'),
          tab: btn.getAttribute('data-open-tab') || 'notes'
        });
      });
    });
  }

  async function findChapterAndSection(chapterId) {
    const subjects = await global.ARStorage.getSubjects();
    for (const s of subjects) {
      const ch = (s.chapters || []).find((c) => c.id === chapterId);
      if (ch) return { section: s, chapter: ch, subjects };
    }
    return { section: null, chapter: null, subjects };
  }

  async function renderChapterPage(container, chapterId, activeTab = 'notes') {
    const [
      { section, chapter, subjects },
      questions,
      attempts,
      mockExams,
      mistakes,
      chapterStates,
      chapterTests,
      dailyChapterExams,
      aiNotesDoc,
      glossaryWords,
      practiceRotation
    ] = await Promise.all([
      findChapterAndSection(chapterId),
      global.ARStorage.getQuestions(),
      global.ARStorage.getAllAttempts(),
      global.ARStorage.getAllMockResults(),
      global.ARStorage.getAllMistakes(),
      global.ARStorage.getAllChapterStates(),
      global.ARStorage.getChapterTestResults(chapterId),
      global.ARStorage.getDailyChapterExamResults(chapterId),
      global.ARStorage.getDownloadedAiNotes(chapterId),
      global.ARStorage.getAllVocabulary(chapterId),
      global.ARStorage.getChapterPracticeRotation(chapterId)
    ]);

    if (!chapter || !section) {
      global.ARApp.showToast('Chapter not found.', 'warning');
      return renderSubjectsAndChapters(container, { mode: 'learn' });
    }

    // Record lastVisitedAt without marking chapter completed
    await global.ARStorage.saveChapterState(chapterId, { lastVisitedAt: Date.now() });
    const refreshedStates = await global.ARStorage.getAllChapterStates();

    const stats = global.ARAnalytics.buildChapterAndSubjectStats({
      subjects, questions, attempts, mockExams, mistakes, chapterStates: refreshedStates, chapterTests, dailyChapterExams
    });

    const chStat = stats.chapterStats[chapterId];
    const curatedQuestions = questions.filter((q) => (q.chapter || q.chapterId) === chapterId);
    const chQuestions = getChapterFullPool(chapterId, section.id, curatedQuestions);
    const chMistakes = mistakes.filter((m) => m.chapter === chapterId);
    const chState = refreshedStates[chapterId] || {};
    const esc = global.ARAnalytics.escapeHtml;

    const sectionChapters = section.chapters || [];
    const curPos = sectionChapters.findIndex((c) => c.id === chapterId);
    const prevChapter = curPos > 0 ? sectionChapters[curPos - 1] : null;
    const nextChapter = curPos >= 0 && curPos < sectionChapters.length - 1 ? sectionChapters[curPos + 1] : null;

    container.innerHTML = `
      <div class="page-header">
        <div>
          <div class="row-wrap" style="gap:6px;margin-bottom:8px;">
            <span class="badge badge-navy">${esc(section.name)}</span>
            ${chapter.bookCode ? `<span class="badge badge-sky">${esc(chapter.bookCode)}${chapter.pages ? ` • pp. ${esc(chapter.pages)}` : ''}</span>` : ''}
            ${difficultyBadge(chapter.difficulty)}
            ${importanceBadge(chapter.examImportance)}
          </div>
          <h1 class="page-title">${esc(chapter.title)}</h1>
          <p class="page-subtitle">
            Sections Completed: <strong>${chStat.sectionsCompletedCount}/5 (${chStat.progressPct}%)</strong> •
            Accuracy: <strong>${chStat.attemptsCount > 0 ? chStat.accuracy + '%' : '—'}</strong> •
            ${esc(chStat.revisionStatus)}
          </p>
        </div>
        <div class="row-wrap" style="gap:8px;">
          <button type="button" class="btn btn-sky btn-sm" id="cp-buddy-btn">Ask AI Buddy</button>
          <button type="button" class="btn btn-secondary btn-sm" id="cp-back-section">&larr; ${esc(section.shortName || section.name)}</button>
        </div>
      </div>

      <div class="progress-track" style="margin-bottom:16px;">
        <div class="progress-fill" style="width:${chStat.progressPct}%;"></div>
      </div>

      <div class="chapter-tabs" role="tablist" aria-label="Chapter 5 Sections">
        <button type="button" class="chapter-tab-btn ${activeTab === 'notes' ? 'active' : ''}" data-cp-tab="notes">
          ${chStat.aiNotesDone ? '✓ ' : ''}1. AI Notes
        </button>
        <button type="button" class="chapter-tab-btn ${activeTab === 'daily_mcq' ? 'active' : ''}" data-cp-tab="daily_mcq">
          ${chStat.dailyMcqDone ? '✓ ' : ''}2. Daily MCQ Exam
        </button>
        <button type="button" class="chapter-tab-btn ${activeTab === 'test' ? 'active' : ''}" data-cp-tab="test">
          ${chStat.chapterTestDone ? '✓ ' : ''}3. Chapter Test
        </button>
        <button type="button" class="chapter-tab-btn ${activeTab === 'revision' ? 'active' : ''}" data-cp-tab="revision">
          ${chStat.revisionDone ? '✓ ' : ''}4. Revision &amp; Mistakes
        </button>
        <button type="button" class="chapter-tab-btn ${activeTab === 'vocab' ? 'active' : ''}" data-cp-tab="vocab">
          ${chStat.vocabDone ? '✓ ' : ''}5. Vocabulary (${glossaryWords.length})
        </button>
      </div>

      <div id="cp-tab-panel"></div>

      <div class="row-wrap" style="justify-content:space-between;margin-top:20px;">
        ${prevChapter ? `<button type="button" class="btn btn-secondary btn-sm" data-jump-ch="${esc(prevChapter.id)}">&larr; ${esc(prevChapter.title)}</button>` : '<span></span>'}
        ${nextChapter ? `<button type="button" class="btn btn-secondary btn-sm" data-jump-ch="${esc(nextChapter.id)}">${esc(nextChapter.title)} &rarr;</button>` : '<span></span>'}
      </div>
    `;

    container.querySelector('#cp-back-section').addEventListener('click', () => {
      global.ARApp.goBack('learn', { subjectFilter: section.id });
    });
    container.querySelector('#cp-buddy-btn').addEventListener('click', () => {
      global.ARStudyBuddy.openStudyBuddy({ chapter });
    });
    container.querySelectorAll('[data-cp-tab]').forEach((btn) => {
      btn.addEventListener('click', () => global.ARApp.navigate('chapter', {
        chapterId,
        tab: btn.getAttribute('data-cp-tab')
      }));
    });
    container.querySelectorAll('[data-jump-ch]').forEach((btn) => {
      btn.addEventListener('click', () => global.ARApp.navigate('chapter', {
        chapterId: btn.getAttribute('data-jump-ch'),
        tab: activeTab
      }));
    });

    const panel = container.querySelector('#cp-tab-panel');
    if (activeTab === 'notes') {
      renderAiNotesTab(panel, container, section, chapter, chState, aiNotesDoc, glossaryWords, chQuestions);
    } else if (activeTab === 'daily_mcq') {
      renderDailyMcqExamTab(panel, container, section, chapter, chQuestions, dailyChapterExams, practiceRotation);
    } else if (activeTab === 'test') {
      renderChapterTestTab(panel, container, section, chapter, chQuestions, chStat.testHistory);
    } else if (activeTab === 'revision') {
      renderRevisionTab(panel, container, chapter, chStat, chState, chMistakes);
    } else {
      global.ARVocab.renderChapterVocabTab(panel, container, chapter, chState, () => renderChapterPage(container, chapterId, 'vocab'));
    }
  }

  function renderAiNotesTab(panel, rootContainer, section, chapter, chState, aiNotesDoc, glossaryWords, chQuestions) {
    const esc = global.ARAnalytics.escapeHtml;
    const linkify = (txt) => (global.ARVocab ? global.ARVocab.linkifyText(txt, glossaryWords) : esc(txt));
    const c = aiNotesDoc && aiNotesDoc.content ? aiNotesDoc.content : null;

    panel.innerHTML = `
      <div class="stack">
        <div class="card card-sky">
          <div class="row-wrap" style="justify-content:space-between;margin-bottom:10px;">
            <div>
              <h2 class="section-heading" style="margin:0;">Gemini AI Teacher &amp; Reference Notes</h2>
              <p class="small-note" style="margin:4px 0 0;">
                ${c ? 'Saved offline on this device. Tap highlighted words for English &amp; Hindi meanings.' : 'Generate comprehensive notes, Hindi explanations, formulas, and examples with Gemini AI.'}
              </p>
            </div>
            <div class="row-wrap" style="gap:8px;">
              <button type="button" class="btn btn-primary btn-sm" id="cp-gen-ai-notes" ${!navigator.onLine ? 'disabled' : ''}>
                ${!navigator.onLine ? 'Offline (AI Needs Internet)' : (c ? 'Refresh AI Notes' : 'Generate AI Notes')}
              </button>
              <button type="button" class="btn btn-secondary btn-sm" id="cp-download-offline">
                ${aiNotesDoc?.downloadedOffline ? '✓ Saved Offline' : 'Save Offline'}
              </button>
              <button type="button" class="btn ${chState.aiNotesDone || chState.notesRead ? 'btn-success' : 'btn-subtle'} btn-sm" id="cp-toggle-notes">
                ${chState.aiNotesDone || chState.notesRead ? '✓ Notes Complete' : 'Mark Notes Complete'}
              </button>
            </div>
          </div>
        </div>

        <div class="card">
          <div class="row-wrap" style="justify-content:space-between;margin-bottom:8px;">
            <h3 style="margin:0;color:var(--navy-900);">Textbook Summary (${esc(chapter.bookCode || '')} ${chapter.pages ? `pp. ${esc(chapter.pages)}` : ''})</h3>
            ${syllabusBadge(chapter.syllabusStatus)}
          </div>
          <p style="margin:0 0 10px;color:var(--text-secondary);">${linkify(chapter.notes || chapter.introduction)}</p>
          ${(chapter.importantConcepts || []).length > 0 ? `
            <ul class="concept-list" style="margin:0;">
              ${chapter.importantConcepts.map((pt) => `<li>${linkify(pt)}</li>`).join('')}
            </ul>
          ` : ''}
        </div>

        ${c ? `
          <div class="card">
            <h3 style="margin:0 0 8px;color:var(--navy-900);">Short Notes</h3>
            <p style="margin:0;">${linkify(c.shortNotes)}</p>
          </div>

          ${(c.detailedNotes || []).length > 0 ? `
            <div class="card">
              <h3 style="margin:0 0 8px;color:var(--navy-900);">Detailed Explanation</h3>
              ${c.detailedNotes.map((p) => `<p style="margin:0 0 10px;">${linkify(p)}</p>`).join('')}
            </div>
          ` : ''}

          <div class="grid-2">
            ${(c.bulletPoints || []).length > 0 ? `
              <div class="card">
                <h3 style="margin:0 0 8px;color:var(--navy-900);">Bullet-Point Key Notes</h3>
                <ul class="concept-list" style="margin:0;">${c.bulletPoints.map((b) => `<li>${linkify(b)}</li>`).join('')}</ul>
              </div>
            ` : ''}

            ${(c.easyHindiExplanation || []).length > 0 ? `
              <div class="card card-sky">
                <h3 style="margin:0 0 8px;color:var(--navy-900);">Easy Hindi Explanation (आसान हिंदी में)</h3>
                <ul class="concept-list" style="margin:0;">${c.easyHindiExplanation.map((h) => `<li>${esc(h)}</li>`).join('')}</ul>
              </div>
            ` : ''}
          </div>

          ${(c.importantDefinitions || []).length > 0 ? `
            <div class="card">
              <h3 style="margin:0 0 8px;color:var(--navy-900);">Important Definitions</h3>
              <div class="stack" style="gap:8px;">
                ${c.importantDefinitions.map((d) => `
                  <div class="card card-compact"><strong>${esc(d.term)}:</strong> ${linkify(d.definition)}</div>
                `).join('')}
              </div>
            </div>
          ` : ''}

          ${(c.formulas || []).length > 0 ? `
            <div class="card">
              <h3 style="margin:0 0 8px;color:var(--navy-900);">Formulas &amp; Rules</h3>
              <div class="stack" style="gap:8px;">
                ${c.formulas.map((f) => `
                  <div class="card card-compact">
                    <strong>${esc(f.name)}:</strong> <code>${esc(f.formula)}</code>
                    <div class="small-note" style="margin-top:4px;">${esc(f.explanation)}</div>
                  </div>
                `).join('')}
              </div>
            </div>
          ` : ''}

          ${(c.examples || []).length > 0 ? `
            <div class="card">
              <h3 style="margin:0 0 8px;color:var(--navy-900);">Solved Examples</h3>
              <div class="stack" style="gap:10px;">
                ${c.examples.map((ex) => `
                  <div class="card card-compact">
                    <strong>${esc(ex.title)}</strong>
                    <div style="margin:4px 0;"><em>Q:</em> ${esc(ex.problem)}</div>
                    <div class="small-note"><em>Solution:</em> ${esc(ex.solution)}</div>
                  </div>
                `).join('')}
              </div>
            </div>
          ` : ''}

          <div class="grid-2">
            ${(c.examOrientedPoints || []).length > 0 ? `
              <div class="card">
                <h3 style="margin:0 0 8px;color:var(--navy-900);">Exam-Oriented Points</h3>
                <ul class="concept-list" style="margin:0;">${c.examOrientedPoints.map((p) => `<li>${linkify(p)}</li>`).join('')}</ul>
              </div>
            ` : ''}
            ${(c.lastMinuteRevision || []).length > 0 ? `
              <div class="card card-sky">
                <h3 style="margin:0 0 8px;color:var(--navy-900);">Last-Minute Revision</h3>
                <ul class="concept-list" style="margin:0;">${c.lastMinuteRevision.map((r) => `<li>${linkify(r)}</li>`).join('')}</ul>
              </div>
            ` : ''}
          </div>
        ` : ''}

        <div class="card card-sky">
          <h3 style="margin:0 0 8px;color:var(--navy-900);">My Personal Notes (Saved Offline &amp; Cloud Synced)</h3>
          <textarea id="cp-custom-notes" class="textarea" placeholder="Write shortcuts, formulas, or book highlights here...">${esc(chState.customNotes || '')}</textarea>
          <div class="row-wrap" style="margin-top:10px;justify-content:flex-end;">
            <button type="button" class="btn btn-primary btn-sm" id="cp-save-notes">Save Personal Notes</button>
          </div>
        </div>
      </div>
    `;

    if (global.ARVocab) global.ARVocab.bindGlossaryTaps(panel, glossaryWords);

    panel.querySelector('#cp-toggle-notes').addEventListener('click', async () => {
      const next = !(chState.aiNotesDone || chState.notesRead);
      await global.ARStorage.saveChapterState(chapter.id, { aiNotesDone: next, notesRead: next });
      global.ARApp.showToast(next ? 'AI Notes marked complete!' : 'AI Notes unmarked.', 'success');
      renderChapterPage(rootContainer, chapter.id, 'notes');
    });

    panel.querySelector('#cp-save-notes').addEventListener('click', async () => {
      const val = panel.querySelector('#cp-custom-notes').value;
      await global.ARStorage.saveChapterState(chapter.id, { customNotes: val });
      global.ARApp.showToast('Personal notes saved!', 'success');
    });

    panel.querySelector('#cp-download-offline').addEventListener('click', async () => {
      if (aiNotesDoc) {
        await global.ARStorage.saveDownloadedAiNotes(chapter.id, aiNotesDoc);
      } else {
        await global.ARStorage.saveDownloadedAiNotes(chapter.id, {
          id: `localnotes_${chapter.id}`,
          chapterId: chapter.id,
          subjectId: section.id,
          content: {
            shortNotes: chapter.notes || chapter.introduction || '',
            bulletPoints: chapter.importantConcepts || []
          }
        });
      }
      if (chQuestions.length > 0) await global.ARStorage.mergeQuestions(chQuestions.slice(0, 100));
      global.ARApp.showToast('Chapter notes & questions cached for offline study!', 'success');
      renderChapterPage(rootContainer, chapter.id, 'notes');
    });

    panel.querySelector('#cp-gen-ai-notes')?.addEventListener('click', async () => {
      const btn = panel.querySelector('#cp-gen-ai-notes');
      btn.disabled = true;
      btn.textContent = 'Generating AI Notes...';
      try {
        const res = await global.ARApi.aiRequest({
          action: 'notes',
          chapterId: chapter.id,
          forceRefresh: Boolean(c)
        });
        if (res.aiNotes) await global.ARStorage.saveDownloadedAiNotes(chapter.id, res.aiNotes);
        if (Array.isArray(res.glossary)) await global.ARStorage.saveVocabularyList(res.glossary);
        global.ARApp.showToast('Gemini AI Notes & Glossary saved offline!', 'success');
        renderChapterPage(rootContainer, chapter.id, 'notes');
      } catch (err) {
        global.ARApp.showToast(err.message || 'Could not generate AI notes.', 'danger');
        btn.disabled = false;
        btn.textContent = c ? 'Refresh AI Notes' : 'Generate AI Notes';
      }
    });
  }

  function renderDailyMcqExamTab(panel, rootContainer, section, chapter, chQuestions, dailyHistory, practiceRotation) {
    panel.innerHTML = `
      <div class="stack">
        <div class="card card-navy">
          <div class="row-wrap" style="justify-content:space-between;">
            <div>
              <span class="badge badge-sky">100 Qs • 120 Min • 72s Avg Benchmark</span>
              <h2 style="margin:8px 0 4px;">Daily Chapter MCQ Examination</h2>
              <p style="margin:0;color:var(--sky-100);font-size:0.92rem;">
                Distribution: <strong>40 Easy • 40 Moderate • 20 Hard</strong>. Move freely between questions (never locked at 72s), mark for review, and auto-save offline!
              </p>
            </div>
            <div class="row-wrap" style="gap:8px;">
              <button type="button" class="btn btn-sky" id="dc-start-btn" ${chQuestions.length === 0 ? 'disabled' : ''}>
                Start 100-Q Daily Exam
              </button>
            </div>
          </div>
          ${navigator.onLine ? `
            <label class="row-wrap" style="margin-top:12px;font-size:0.86rem;color:var(--sky-100);">
              <input type="checkbox" id="dc-use-gemini" checked>
              Generate fresh daily questions with Gemini AI before starting (when online)
            </label>
          ` : `
            <p class="small-note" style="margin:10px 0 0;color:var(--sky-200);">Offline Mode: Uses locally cached questions &amp; procedural variants without requiring internet.</p>
          `}
        </div>

        <div class="card">
          <h3 class="section-heading">Quick Untimed Practice (20 Qs / Batch)</h3>
          <p class="small-note" style="margin-top:0;">
            Relaxed practice with instant explanations. Pool: <strong>${chQuestions.length}</strong> • Round #${Math.max(1, Number(practiceRotation.cycleNumber) || 1)}.
          </p>
          <div class="row-wrap" style="gap:8px;">
            <button type="button" class="btn btn-primary btn-sm" data-cp-diff="All" ${chQuestions.length === 0 ? 'disabled' : ''}>Practice 20 Qs</button>
            <button type="button" class="btn btn-secondary btn-sm" data-cp-diff="Easy">Easy</button>
            <button type="button" class="btn btn-secondary btn-sm" data-cp-diff="Moderate">Moderate</button>
            <button type="button" class="btn btn-secondary btn-sm" data-cp-diff="Hard">Hard</button>
          </div>
        </div>

        ${dailyHistory.length > 0 ? `
          <div class="card">
            <h3 class="section-heading">Daily Chapter Exam History</h3>
            <div class="table-wrap">
              <table class="data-table">
                <thead><tr><th>Date</th><th>Score</th><th>Accuracy</th><th>Sync</th></tr></thead>
                <tbody>
                  ${dailyHistory.slice(0, 8).map((d) => `
                    <tr>
                      <td>${new Date(d.submittedAt).toLocaleDateString()}</td>
                      <td><strong>${d.correctCount}/${d.totalQuestions} (${d.percentage}%)</strong></td>
                      <td>${d.accuracy}%</td>
                      <td><span class="badge ${d.syncStatus === 'synced' ? 'badge-success' : 'badge-warning'}">${d.syncStatus === 'synced' ? 'Synced' : 'Local'}</span></td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
          </div>
        ` : ''}
      </div>
    `;

    panel.querySelector('#dc-start-btn')?.addEventListener('click', async () => {
      const useGemini = Boolean(panel.querySelector('#dc-use-gemini')?.checked) && navigator.onLine;
      const btn = panel.querySelector('#dc-start-btn');
      btn.disabled = true;
      btn.textContent = 'Preparing 100-Q Exam...';
      try {
        await global.ARExamination.launchPreparedChapterExam(rootContainer, {
          examType: 'daily_chapter',
          section,
          chapter,
          questionCount: 100,
          durationMinutes: 120,
          useGemini,
          fallbackPool: chQuestions
        });
      } catch (err) {
        global.ARApp.showToast(err.message || 'Could not start exam.', 'danger');
        btn.disabled = false;
        btn.textContent = 'Start 100-Q Daily Exam';
      }
    });

    panel.querySelectorAll('[data-cp-diff]').forEach((btn) => {
      btn.addEventListener('click', () => startChapterPractice(rootContainer, chapter.id, btn.getAttribute('data-cp-diff')));
    });
  }

  function renderChapterTestTab(panel, rootContainer, section, chapter, chQuestions, testHistory) {
    panel.innerHTML = `
      <div class="stack">
        <div class="card">
          <h2 class="section-heading">Adaptive Chapter Test Engine</h2>
          <p class="small-note" style="margin-top:0;">
            Every new attempt builds a fresh paper avoiding recent questions, adapting difficulty to your performance, and targeting past mistakes.
          </p>
          ${navigator.onLine ? `
            <label class="row-wrap" style="margin-bottom:12px;font-size:0.86rem;font-weight:600;">
              <input type="checkbox" id="ct-use-gemini" checked>
              Include fresh Gemini AI conceptual &amp; application questions (online)
            </label>
          ` : ''}
          <div class="row-wrap" style="gap:10px;">
            <button type="button" class="btn btn-primary" data-ct-size="25" ${chQuestions.length === 0 ? 'disabled' : ''}>25 Questions (~30m)</button>
            <button type="button" class="btn btn-secondary" data-ct-size="50" ${chQuestions.length === 0 ? 'disabled' : ''}>50 Questions (~60m)</button>
            <button type="button" class="btn btn-secondary" data-ct-size="100" ${chQuestions.length === 0 ? 'disabled' : ''}>100 Questions (120m)</button>
          </div>
        </div>

        <div class="card">
          <h2 class="section-heading">Chapter Test History</h2>
          ${testHistory.length > 0 ? `
            <div class="table-wrap">
              <table class="data-table">
                <thead><tr><th>Date</th><th>Score</th><th>Accuracy</th><th>Time</th><th>Sync</th></tr></thead>
                <tbody>
                  ${testHistory.map((t) => `
                    <tr>
                      <td>${new Date(t.submittedAt).toLocaleString()}</td>
                      <td><strong>${t.correctCount}/${t.totalQuestions} (${t.percentage}%)</strong></td>
                      <td>${t.accuracy}%</td>
                      <td>${global.ARTimer.formatHumanDuration(t.timeUsedSec)}</td>
                      <td><span class="badge ${t.syncStatus === 'synced' ? 'badge-success' : 'badge-warning'}">${t.syncStatus === 'synced' ? 'Synced' : 'Local'}</span></td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
          ` : '<p class="small-note" style="margin:0;">No Chapter Test attempts recorded yet.</p>'}
        </div>
      </div>
    `;

    panel.querySelectorAll('[data-ct-size]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const size = Number(btn.getAttribute('data-ct-size'));
        const useGemini = Boolean(panel.querySelector('#ct-use-gemini')?.checked) && navigator.onLine;
        btn.disabled = true;
        btn.textContent = `Preparing ${size} Qs...`;
        try {
          await global.ARExamination.launchPreparedChapterExam(rootContainer, {
            examType: 'chapter_test',
            section,
            chapter,
            questionCount: size,
            durationMinutes: Math.max(20, Math.round((size * 72) / 60)),
            useGemini,
            fallbackPool: chQuestions
          });
        } catch (err) {
          global.ARApp.showToast(err.message || 'Could not start chapter test.', 'danger');
          btn.disabled = false;
        }
      });
    });
  }

  function renderRevisionTab(panel, rootContainer, chapter, chStat, chState, chMistakes) {
    const esc = global.ARAnalytics.escapeHtml;
    const pendingMistakes = chMistakes.filter((m) => !m.revised);

    panel.innerHTML = `
      <div class="stack">
        <div class="card card-sky">
          <div class="row-wrap" style="justify-content:space-between;margin-bottom:12px;">
            <h2 class="section-heading" style="margin:0;">5-Section Chapter Completion</h2>
            <button type="button" class="btn ${chStat.revisionDone ? 'btn-success' : 'btn-primary'} btn-sm" id="cp-toggle-rev">
              ${chStat.revisionDone ? '✓ Revision Complete' : 'Mark Revision Complete'}
            </button>
          </div>
          <div class="grid-3" style="gap:10px;">
            <div class="stat-tile"><div class="stat-label">1. AI Notes</div><div class="stat-val">${chStat.aiNotesDone ? '✓' : '—'}</div></div>
            <div class="stat-tile"><div class="stat-label">2. Daily MCQ</div><div class="stat-val">${chStat.dailyMcqDone ? '✓' : '—'}</div></div>
            <div class="stat-tile"><div class="stat-label">3. Chapter Test</div><div class="stat-val">${chStat.chapterTestDone ? '✓' : '—'}</div></div>
            <div class="stat-tile"><div class="stat-label">4. Revision</div><div class="stat-val">${chStat.revisionDone ? '✓' : '—'}</div></div>
            <div class="stat-tile"><div class="stat-label">5. Vocabulary</div><div class="stat-val">${chStat.vocabDone ? '✓' : '—'}</div></div>
            <div class="stat-tile"><div class="stat-label">Accuracy</div><div class="stat-val">${chStat.attemptsCount > 0 ? chStat.accuracy + '%' : '—'}</div></div>
          </div>
        </div>

        <div class="card">
          <div class="row-wrap" style="justify-content:space-between;margin-bottom:10px;">
            <h2 class="section-heading" style="margin:0;">Chapter Mistakes (${pendingMistakes.length} Pending)</h2>
            <button type="button" class="btn btn-secondary btn-sm" id="cp-open-mistakes">Full Mistake Notebook</button>
          </div>
          ${pendingMistakes.length > 0 ? `
            <div class="stack" style="gap:10px;">
              ${pendingMistakes.map((m) => `
                <div class="card card-compact">
                  <div style="font-weight:700;color:var(--navy-900);margin-bottom:6px;">${esc(m.question)}</div>
                  <div class="small-note">Correct: <strong style="color:var(--success-text);">${LETTERS[m.correctIndex]}. ${esc(m.options?.[m.correctIndex] || '')}</strong></div>
                  <div class="small-note" style="margin-top:4px;">${esc(m.explanation)}</div>
                </div>
              `).join('')}
            </div>
          ` : '<p class="small-note" style="margin:0;">No pending mistakes in this chapter!</p>'}
        </div>
      </div>
    `;

    panel.querySelector('#cp-toggle-rev').addEventListener('click', async () => {
      const next = !chStat.revisionDone;
      await global.ARStorage.saveChapterState(chapter.id, { revisionDone: next, revisionMarked: next });
      global.ARApp.showToast(next ? 'Revision marked complete!' : 'Unmarked.', 'success');
      renderChapterPage(rootContainer, chapter.id, 'revision');
    });

    panel.querySelector('#cp-open-mistakes').addEventListener('click', () => global.ARApp.navigate('mistakes'));
  }

  async function renderPracticeHub(container) {
    const [mistakes, vocab] = await Promise.all([
      global.ARStorage.getAllMistakes(),
      global.ARStorage.getAllVocabulary()
    ]);
    const pendingMistakes = mistakes.filter((m) => !m.revised).length;

    container.innerHTML = `
      <div class="page-header">
        <div>
          <h1 class="page-title">Practice Hub</h1>
          <p class="page-subtitle">Choose how you want to practice today.</p>
        </div>
      </div>

      <div class="grid-2" style="margin-bottom:20px;">
        <button type="button" class="action-card" id="ph-daily20">
          <div>
            <span class="badge badge-sky">Warmup</span>
            <h2 class="action-card-title" style="margin-top:10px;">Daily 20 Mixed Challenge</h2>
            <p class="action-card-desc">Quick 20-question mixed practice across your syllabus.</p>
          </div>
          <div class="action-card-meta"><span>Keep streak alive</span><span>Play &rarr;</span></div>
        </button>

        <button type="button" class="action-card" id="ph-mistakes">
          <div>
            <span class="badge badge-warning">${pendingMistakes} Pending</span>
            <h2 class="action-card-title" style="margin-top:10px;">AI Mistake Notebook</h2>
            <p class="action-card-desc">AI explanations &amp; 10 fresh reassessment questions per mistake.</p>
          </div>
          <div class="action-card-meta"><span>Master weak spots</span><span>Review &rarr;</span></div>
        </button>

        <button type="button" class="action-card" id="ph-vocab">
          <div>
            <span class="badge badge-navy">${vocab.length} Words</span>
            <h2 class="action-card-title" style="margin-top:10px;">Vocabulary Builder</h2>
            <p class="action-card-desc">English &amp; Easy Hindi meanings, saved words &amp; daily vocab quiz.</p>
          </div>
          <div class="action-card-meta"><span>Offline glossary</span><span>Open &rarr;</span></div>
        </button>

        <button type="button" class="action-card" id="ph-buddy">
          <div>
            <span class="badge badge-sky">Gemini AI</span>
            <h2 class="action-card-title" style="margin-top:10px;">AI Study Buddy</h2>
            <p class="action-card-desc">Ask doubts, get Hindi explanations, examples, or quick quizzes.</p>
          </div>
          <div class="action-card-meta"><span>${navigator.onLine ? 'Online Ready' : 'Requires Internet'}</span><span>Ask &rarr;</span></div>
        </button>
      </div>

      <div class="card">
        <div class="row-wrap" style="justify-content:space-between;">
          <div>
            <h2 class="section-heading" style="margin:0;">Chapter-by-Chapter MCQ Practice</h2>
            <p class="small-note" style="margin:4px 0 0;">Browse all 110 chapters for Daily 100Q MCQ exams or untimed practice.</p>
          </div>
          <button type="button" class="btn btn-primary" id="ph-browse-chapters">Browse Chapters &rarr;</button>
        </div>
      </div>
    `;

    container.querySelector('#ph-daily20').addEventListener('click', () => global.ARApp.navigate('daily'));
    container.querySelector('#ph-mistakes').addEventListener('click', () => global.ARApp.navigate('mistakes'));
    container.querySelector('#ph-vocab').addEventListener('click', () => global.ARApp.navigate('vocab'));
    container.querySelector('#ph-buddy').addEventListener('click', () => global.ARStudyBuddy.openStudyBuddy({}));
    container.querySelector('#ph-browse-chapters').addEventListener('click', () => renderSubjectsAndChapters(container, { mode: 'practice' }));
  }

  async function renderTestsHub(container) {
    const [mockExams, chapterTests, dailyChapterExams, activeExam] = await Promise.all([
      global.ARStorage.getAllMockResults(),
      global.ARStorage.getChapterTestResults(),
      global.ARStorage.getDailyChapterExamResults(),
      global.ARStorage.getActiveExam()
    ]);

    container.innerHTML = `
      <div class="page-header">
        <div>
          <h1 class="page-title">Tests &amp; Examinations</h1>
          <p class="page-subtitle">Pre-frozen, offline-resilient examinations with automatic cloud sync.</p>
        </div>
      </div>

      ${activeExam ? `
        <div class="notice-banner is-warning" style="margin-bottom:16px;justify-content:space-between;">
          <div><strong>Active Exam Saved:</strong> ${global.ARAnalytics.escapeHtml(activeExam.title)}</div>
          <button type="button" class="btn btn-primary btn-sm" id="th-resume">Resume Now</button>
        </div>
      ` : ''}

      <div class="grid-3" style="margin-bottom:20px;">
        <button type="button" class="action-card action-card-featured" id="th-mock">
          <div>
            <span class="badge badge-sky">100 Qs • 120 Min</span>
            <h2 class="action-card-title" style="margin-top:10px;">Full JMI Mock Exam</h2>
            <p class="action-card-desc">Mixed subjects &amp; difficulty, validated before start, works offline.</p>
          </div>
          <div class="action-card-meta"><span>${mockExams.length} completed</span><span>Launch &rarr;</span></div>
        </button>

        <button type="button" class="action-card" id="th-chapter-test">
          <div>
            <span class="badge badge-navy">25 / 50 / 100 Qs</span>
            <h2 class="action-card-title" style="margin-top:10px;">Adaptive Chapter Test</h2>
            <p class="action-card-desc">Pick any chapter for a fresh adaptive assessment.</p>
          </div>
          <div class="action-card-meta"><span>${chapterTests.length} completed</span><span>Choose &rarr;</span></div>
        </button>

        <button type="button" class="action-card" id="th-results">
          <div>
            <span class="badge badge-success">Analytics</span>
            <h2 class="action-card-title" style="margin-top:10px;">Results &amp; Progress</h2>
            <p class="action-card-desc">Subject, chapter, and time breakdown across all tests.</p>
          </div>
          <div class="action-card-meta"><span>${dailyChapterExams.length} daily exams</span><span>View &rarr;</span></div>
        </button>
      </div>
    `;

    container.querySelector('#th-resume')?.addEventListener('click', () => global.ARApp.navigate('exam', { autoResume: true }));
    container.querySelector('#th-mock').addEventListener('click', () => global.ARApp.navigate('exam'));
    container.querySelector('#th-chapter-test').addEventListener('click', () => global.ARApp.navigate('learn'));
    container.querySelector('#th-results').addEventListener('click', () => global.ARApp.navigate('performance'));
  }

  // ---------------- Untimed MCQ Practice Mode ----------------
  async function startChapterPractice(container, chapterId, difficulty = 'All', customQuestions = null, customTitle = null, onReassessComplete = null) {
    const [{ section, chapter }, allQuestions, practiceRotation] = await Promise.all([
      findChapterAndSection(chapterId),
      global.ARStorage.getQuestions(),
      global.ARStorage.getChapterPracticeRotation(chapterId)
    ]);

    let pool = customQuestions || getChapterFullPool(chapterId, section ? section.id : '', allQuestions);
    if (!customQuestions && difficulty !== 'All') {
      pool = pool.filter((q) => {
        const d = q.difficulty === 'Difficult' ? 'Hard' : q.difficulty;
        return d === difficulty;
      });
    }

    if (pool.length === 0) {
      global.ARApp.showToast(`No ${difficulty} questions available in this chapter yet.`, 'warning');
      return;
    }

    let sessionQuestions = pool;
    let roundLabel = '';
    if (!customQuestions) {
      const batch = (global.ARGenerator && typeof global.ARGenerator.selectRotationalBatch === 'function')
        ? global.ARGenerator.selectRotationalBatch(pool, practiceRotation, PRACTICE_BATCH_SIZE)
        : { questions: shuffleArray(pool).slice(0, PRACTICE_BATCH_SIZE), cycleNumber: 1, nextUsedQuestionIds: [] };
      sessionQuestions = batch.questions;
      roundLabel = ` • Round #${batch.cycleNumber}`;
      await global.ARStorage.saveChapterPracticeRotation(chapterId, {
        cycleNumber: batch.cycleNumber,
        usedQuestionIds: batch.nextUsedQuestionIds
      });
    }

    activeSession = {
      title: customTitle || (chapter ? chapter.title : 'Practice Session'),
      subtitle: section ? `${section.name} • ${difficulty}${roundLabel}` : 'Revision Practice',
      chapterId,
      difficulty,
      questions: sessionQuestions,
      index: 0,
      answers: {},
      checked: {},
      savedIds: new Set(),
      questionEnterMs: Date.now(),
      submitted: false,
      onReassessComplete
    };

    renderPracticeQuestion(container);
  }

  function renderPracticeQuestion(container) {
    const s = activeSession;
    if (!s) return;
    const esc = global.ARAnalytics.escapeHtml;

    if (s.submitted) {
      renderPracticeSummary(container);
      return;
    }

    const q = s.questions[s.index];
    const selected = s.answers[q.id];
    const isChecked = Boolean(s.checked[q.id]);
    const isCorrect = isChecked && selected === q.correctIndex;
    const answeredCount = Object.keys(s.checked).length;
    const progressPct = Math.round((answeredCount / s.questions.length) * 100);

    container.innerHTML = `
      <div class="question-shell">
        <div class="page-header" style="margin-bottom:14px;">
          <div>
            <h1 class="page-title" style="font-size:1.3rem;">${esc(s.title)}</h1>
            <p class="page-subtitle">${esc(s.subtitle)} • Checked ${answeredCount}/${s.questions.length}</p>
          </div>
          <div class="row-wrap">
            <button type="button" class="btn btn-secondary btn-sm" id="prac-exit-btn">&larr; Back</button>
            <button type="button" class="btn btn-primary btn-sm" id="prac-submit-btn">Finish</button>
          </div>
        </div>

        <div class="progress-track" style="margin-bottom:16px;">
          <div class="progress-fill" style="width:${progressPct}%;"></div>
        </div>

        <div class="card">
          <div class="question-meta-bar">
            <span class="badge badge-navy">Question ${s.index + 1} of ${s.questions.length}</span>
            <div class="row-wrap" style="gap:6px;">
              ${difficultyBadge(q.difficulty)}
              <span class="badge badge-neutral">${esc(q.topic)}</span>
            </div>
          </div>

          <div class="question-text">${esc(q.question)}</div>

          <div class="options-list">
            ${q.options.map((opt, i) => {
              let cls = 'option-btn';
              if (isChecked) {
                if (i === q.correctIndex) cls += ' is-correct';
                else if (i === selected) cls += ' is-wrong';
              } else if (i === selected) cls += ' is-selected';
              return `
                <button type="button" class="${cls}" data-opt="${i}" ${isChecked ? 'disabled' : ''}>
                  <span class="option-key">${LETTERS[i]}</span>
                  <span class="option-label">${esc(opt)}</span>
                </button>
              `;
            }).join('')}
          </div>

          ${isChecked ? `
            <div class="explanation-box ${isCorrect ? 'is-correct' : 'is-wrong'}">
              <div style="font-weight:800;margin-bottom:6px;">
                ${isCorrect ? 'Correct! Well done.' : `Correct answer: Option ${LETTERS[q.correctIndex]}.`}
              </div>
              <p style="margin:0;">${esc(q.explanation)}</p>
            </div>
          ` : ''}

          <div class="question-nav-footer">
            <button type="button" class="btn btn-secondary" id="prac-prev-btn" ${s.index === 0 ? 'disabled' : ''}>&larr; Previous</button>
            ${s.index < s.questions.length - 1
              ? '<button type="button" class="btn btn-primary" id="prac-next-btn">Next &rarr;</button>'
              : '<button type="button" class="btn btn-success" id="prac-finish-btn">Submit Practice</button>'}
          </div>
        </div>
      </div>
    `;

    container.querySelector('#prac-exit-btn').addEventListener('click', () => {
      const chId = s.chapterId;
      activeSession = null;
      if (chId && chId !== 'custom') renderChapterPage(container, chId, 'daily_mcq');
      else global.ARApp.navigate('mistakes');
    });

    const finishFn = () => { s.submitted = true; renderPracticeQuestion(container); };
    container.querySelector('#prac-submit-btn').addEventListener('click', finishFn);
    container.querySelector('#prac-finish-btn')?.addEventListener('click', finishFn);

    container.querySelector('#prac-prev-btn').addEventListener('click', () => {
      if (s.index > 0) { s.index--; s.questionEnterMs = Date.now(); renderPracticeQuestion(container); }
    });
    container.querySelector('#prac-next-btn')?.addEventListener('click', () => {
      if (s.index < s.questions.length - 1) { s.index++; s.questionEnterMs = Date.now(); renderPracticeQuestion(container); }
    });

    container.querySelectorAll('[data-opt]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        if (s.checked[q.id]) return;
        const chosen = Number(btn.getAttribute('data-opt'));
        const spentSec = Math.max(2, Math.round((Date.now() - s.questionEnterMs) / 1000));
        s.answers[q.id] = chosen;
        s.checked[q.id] = true;
        if (!s.savedIds.has(q.id)) {
          s.savedIds.add(q.id);
          await global.ARStorage.recordAttempt({
            questionId: q.id,
            subject: q.subject || q.subjectId,
            chapter: q.chapter || q.chapterId,
            topic: q.topic,
            selectedIndex: chosen,
            correctIndex: q.correctIndex,
            isCorrect: chosen === q.correctIndex,
            mode: 'practice',
            timeSpentSec: spentSec,
            questionSnapshot: q
          });
        }
        renderPracticeQuestion(container);
      });
    });
  }

  function renderPracticeSummary(container) {
    const s = activeSession;
    const attempted = s.questions.filter((q) => s.checked[q.id]);
    const correct = attempted.filter((q) => s.answers[q.id] === q.correctIndex);
    const wrong = attempted.filter((q) => s.answers[q.id] !== q.correctIndex);
    const accuracy = attempted.length > 0 ? Math.round((correct.length / attempted.length) * 100) : 0;

    if (typeof s.onReassessComplete === 'function') {
      s.onReassessComplete(accuracy >= 70);
    }

    container.innerHTML = `
      <div class="question-shell">
        <div class="card card-navy" style="text-align:center;margin-bottom:18px;">
          <span class="badge badge-sky">Practice Complete</span>
          <h1 class="hero-title" style="margin-top:10px;">${correct.length} / ${s.questions.length} Correct</h1>
          <p class="hero-sub" style="margin:6px auto 0;">Accuracy: <strong>${accuracy}%</strong></p>
        </div>
        <div class="card" style="text-align:center;">
          <div class="row-wrap" style="justify-content:center;">
            ${wrong.length > 0 ? `<button type="button" class="btn btn-primary" id="prac-retry-wrong">Retry ${wrong.length} Wrong</button>` : ''}
            <button type="button" class="btn btn-secondary" id="prac-back-chapters">Done</button>
          </div>
        </div>
      </div>
    `;

    container.querySelector('#prac-retry-wrong')?.addEventListener('click', () => {
      startChapterPractice(container, s.chapterId, s.difficulty, wrong, `${s.title} — Retry`);
    });
    container.querySelector('#prac-back-chapters').addEventListener('click', () => {
      const chId = s.chapterId;
      activeSession = null;
      if (chId && chId !== 'custom') renderChapterPage(container, chId, 'daily_mcq');
      else global.ARApp.navigate('mistakes');
    });
  }

  global.ARPractice = {
    renderSubjectsAndChapters,
    renderChapterPage,
    renderPracticeHub,
    renderTestsHub,
    startChapterPractice
  };
})(window);
