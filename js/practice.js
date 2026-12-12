/* =========================================================
   ALI RAJA | practice.js
   10 Independent Sections (110 Exact Chapters/Topics)
   Dedicated Chapter Page per chapter with 5 Tabs:
   Notes | Important Concepts | MCQ Practice | Chapter Test | Revision
   ========================================================= */

(function (global) {
  'use strict';

  const LETTERS = ['A', 'B', 'C', 'D'];
  const CHAPTER_TEST_QUESTION_COUNT = 20;
  const PRACTICE_BATCH_SIZE = 20;
  const TARGET_ROTATION_POOL_SIZE = 500;
  let activeSession = null;
  let activeChapterTest = null;
  let currentSectionFilter = 'all';
  let currentChapterSearch = '';

  function syllabusBadge(status) {
    if (status === 'verified_official') {
      return '<span class="badge badge-success">Verified JMI Syllabus</span>';
    }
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
    if (diff === 'Difficult') return '<span class="badge badge-warning">Difficult</span>';
    return '<span class="badge badge-navy">Moderate</span>';
  }

  function revisionBadge(status) {
    if (status === 'Revised' || status === 'Completed') return `<span class="badge badge-success">${status}</span>`;
    if (status === 'Weak — Needs Revision') return '<span class="badge badge-danger">Weak — Needs Revision</span>';
    if (status === 'In Progress') return '<span class="badge badge-sky">In Progress</span>';
    return '<span class="badge badge-neutral">Not Started</span>';
  }

  function getChapterFullPool(chapterId, subjectId, curatedQuestions) {
    if (global.ARGenerator && typeof global.ARGenerator.buildChapterRotationalPool === 'function') {
      return global.ARGenerator.buildChapterRotationalPool(
        chapterId,
        subjectId,
        curatedQuestions,
        TARGET_ROTATION_POOL_SIZE
      );
    }
    return (curatedQuestions || []).filter((q) => q.chapter === chapterId);
  }

  function shuffleArray(items) {
    const shuffled = [...items];
    for (let index = shuffled.length - 1; index > 0; index--) {
      const swapIndex = Math.floor(Math.random() * (index + 1));
      [shuffled[index], shuffled[swapIndex]] = [shuffled[swapIndex], shuffled[index]];
    }
    return shuffled;
  }

  async function renderSubjectsAndChapters(container, options = {}) {
    const mode = options.mode || 'practice';
    if (options.subjectFilter) currentSectionFilter = options.subjectFilter;

    if (options.chapterId) {
      if (options.customQuestions) {
        await startChapterPractice(container, options.chapterId, options.difficulty || 'All', options.customQuestions, options.customTitle);
        return;
      }
      await renderChapterPage(container, options.chapterId, options.tab || (mode === 'practice' ? 'practice' : 'notes'));
      return;
    }

    const [subjects, questions, attempts, mockExams, mistakes, chapterStates, chapterTests] = await Promise.all([
      global.ARStorage.getSubjects(),
      global.ARStorage.getQuestions(),
      global.ARStorage.getAllAttempts(),
      global.ARStorage.getAllMockResults(),
      global.ARStorage.getAllMistakes(),
      global.ARStorage.getAllChapterStates(),
      global.ARStorage.getChapterTestResults()
    ]);

    const stats = global.ARAnalytics.buildChapterAndSubjectStats({
      subjects,
      questions,
      attempts,
      mockExams,
      mistakes,
      chapterStates,
      chapterTests
    });

    const esc = global.ARAnalytics.escapeHtml;
    const filteredSections = currentSectionFilter === 'all'
      ? subjects
      : subjects.filter((s) => s.id === currentSectionFilter);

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
      const visibleChapters = (sub.chapters || []).filter((ch) => {
        if (!qTerm) return true;
        return `${ch.bookCode || ''} ${ch.title} ${ch.pages || ''}`.toLowerCase().includes(qTerm);
      });

      if (visibleChapters.length === 0) return '';

      const chaptersHtml = visibleChapters.map((ch) => {
        const chStat = stats.chapterStats[ch.id] || {
          totalQuestionsInBank: 0,
          uniquePracticed: 0,
          attemptsCount: 0,
          accuracy: 0,
          progressPct: 0,
          revisionStatus: 'Not Started',
          testsCount: 0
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
              <span class="badge badge-neutral">${chStat.totalQuestionsInBank} MCQs</span>
              ${chStat.testsCount > 0 ? `<span class="badge badge-sky">${chStat.testsCount} Test(s)</span>` : ''}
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

            <div class="row-wrap" style="margin-top:auto;padding-top:4px;">
              <button type="button" class="btn btn-primary btn-sm" data-open-chapter="${esc(ch.id)}" data-open-tab="notes">
                Open Chapter Page
              </button>
              <button type="button" class="btn btn-secondary btn-sm" data-open-chapter="${esc(ch.id)}" data-open-tab="practice" ${chStat.totalQuestionsInBank === 0 ? 'disabled' : ''}>
                Practice MCQs
              </button>
              <button type="button" class="btn btn-subtle btn-sm" data-open-chapter="${esc(ch.id)}" data-open-tab="test" ${chStat.totalQuestionsInBank === 0 ? 'disabled' : ''}>
                Chapter Test
              </button>
            </div>
          </article>
        `;
      }).join('');

      return `
        <section style="margin-bottom:28px;">
          <div class="section-heading" style="flex-wrap:wrap;">
            <span>${esc(sub.bookHeading || sub.name)}</span>
            <span class="badge badge-navy">${subStat.completedChapters}/${subStat.totalChapters} Done</span>
          </div>
          <div class="grid-2">
            ${chaptersHtml}
          </div>
        </section>
      `;
    }).join('');

    container.innerHTML = `
      <div class="page-header">
        <div>
          <h1 class="page-title">${mode === 'learn' ? 'Master Syllabus — 10 Independent Sections' : 'Chapter-wise Practice & Chapter Tests'}</h1>
          <p class="page-subtitle">Meer Academic Press JMI & AMU Entrance Guide 2027–28 (${stats.totalChapters} exact chapters/topics preserved independently).</p>
        </div>
        <button type="button" class="btn btn-secondary btn-sm" data-back-dash>&larr; Dashboard</button>
      </div>

      <div class="notice-banner" style="margin-bottom:16px;">
        <div>
          <strong>Reference Syllabus Notice:</strong> These 10 sections and ${stats.totalChapters} chapters follow the supplied Meer Academic Press Entrance Guide 2027–28 (Old NCERT and New NCERT kept strictly separate). They are a reference syllabus, not proof of the official JMI 2027 exam syllabus. Exam weightage/frequency stays <em>Unverified</em> until confirmed from official previous-year papers in <strong>Admin</strong>.
        </div>
      </div>

      <div class="row-wrap" style="justify-content:space-between;margin-bottom:14px;">
        <input id="chap-search-input" type="search" class="input" style="max-width:340px;" placeholder="Search any chapter or topic..." value="${esc(currentChapterSearch)}">
        <span class="small-note">Completed: <strong>${stats.chaptersCompleted} / ${stats.totalChapters}</strong> chapters</span>
      </div>

      ${tabsHtml}
      ${sectionsHtml || '<div class="card empty-state"><h3>No matching chapters</h3><p>Clear the search box or switch sections above.</p></div>'}
    `;

    container.querySelector('[data-back-dash]').addEventListener('click', () => global.ARApp.navigate('dashboard'));
    container.querySelector('#chap-search-input').addEventListener('input', (e) => {
      currentChapterSearch = e.target.value;
      renderSubjectsAndChapters(container, { mode });
    });

    container.querySelectorAll('[data-sub]').forEach((btn) => {
      btn.addEventListener('click', () => {
        currentSectionFilter = btn.getAttribute('data-sub');
        renderSubjectsAndChapters(container, { mode });
      });
    });

    container.querySelectorAll('[data-open-chapter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const chId = btn.getAttribute('data-open-chapter');
        const tab = btn.getAttribute('data-open-tab') || 'notes';
        renderChapterPage(container, chId, tab);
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
    const [{ section, chapter, subjects }, questions, attempts, mockExams, mistakes, chapterStates, chapterTests, questionRotation, practiceRotation] = await Promise.all([
      findChapterAndSection(chapterId),
      global.ARStorage.getQuestions(),
      global.ARStorage.getAllAttempts(),
      global.ARStorage.getAllMockResults(),
      global.ARStorage.getAllMistakes(),
      global.ARStorage.getAllChapterStates(),
      global.ARStorage.getChapterTestResults(chapterId),
      global.ARStorage.getChapterQuestionRotation(chapterId),
      global.ARStorage.getChapterPracticeRotation(chapterId)
    ]);

    if (!chapter || !section) {
      global.ARApp.showToast('Chapter not found.', 'warning');
      return renderSubjectsAndChapters(container, { mode: 'learn' });
    }

    const stats = global.ARAnalytics.buildChapterAndSubjectStats({
      subjects,
      questions,
      attempts,
      mockExams,
      mistakes,
      chapterStates,
      chapterTests
    });

    const chStat = stats.chapterStats[chapterId];
    const curatedQuestions = questions.filter((q) => q.chapter === chapterId);
    const chQuestions = getChapterFullPool(chapterId, section.id, curatedQuestions);
    const currentQuestionIds = new Set(chQuestions.map((q) => q.id));
    const usedQuestionIds = new Set((questionRotation.usedQuestionIds || []).filter((id) => currentQuestionIds.has(id)));
    const unseenQuestionCount = chQuestions.length - usedQuestionIds.size;
    const usedPracticeIds = new Set((practiceRotation.usedQuestionIds || []).filter((id) => currentQuestionIds.has(id)));
    const unseenPracticeCount = chQuestions.length - usedPracticeIds.size;
    const chMistakes = mistakes.filter((m) => m.chapter === chapterId);
    const chState = chapterStates[chapterId] || {
      notesRead: false,
      conceptsReviewed: false,
      revisionMarked: false,
      customNotes: ''
    };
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
            Completion: <strong>${chStat.progressPct}%</strong> •
            Accuracy: <strong>${chStat.attemptsCount > 0 ? chStat.accuracy + '%' : '—'}</strong> •
            Status: <strong>${esc(chStat.revisionStatus)}</strong>
          </p>
        </div>
        <div class="row-wrap">
          <button type="button" class="btn btn-secondary btn-sm" id="cp-back-section">&larr; ${esc(section.shortName || section.name)}</button>
        </div>
      </div>

      <div class="progress-track" style="margin-bottom:16px;">
        <div class="progress-fill" style="width:${chStat.progressPct}%;"></div>
      </div>

      <div class="chapter-tabs" role="tablist" aria-label="Chapter Sections">
        <button type="button" class="chapter-tab-btn ${activeTab === 'notes' ? 'active' : ''}" data-cp-tab="notes">1. Notes</button>
        <button type="button" class="chapter-tab-btn ${activeTab === 'concepts' ? 'active' : ''}" data-cp-tab="concepts">2. Important Concepts</button>
        <button type="button" class="chapter-tab-btn ${activeTab === 'practice' ? 'active' : ''}" data-cp-tab="practice">3. MCQ Practice (${chQuestions.length})</button>
        <button type="button" class="chapter-tab-btn ${activeTab === 'test' ? 'active' : ''}" data-cp-tab="test">4. Chapter Test</button>
        <button type="button" class="chapter-tab-btn ${activeTab === 'revision' ? 'active' : ''}" data-cp-tab="revision">5. Revision</button>
      </div>

      <div id="cp-tab-panel"></div>

      <div class="row-wrap" style="justify-content:space-between;margin-top:20px;">
        ${prevChapter
          ? `<button type="button" class="btn btn-secondary btn-sm" data-jump-ch="${esc(prevChapter.id)}">&larr; ${esc(prevChapter.title)}</button>`
          : '<span></span>'}
        ${nextChapter
          ? `<button type="button" class="btn btn-secondary btn-sm" data-jump-ch="${esc(nextChapter.id)}">${esc(nextChapter.title)} &rarr;</button>`
          : '<span></span>'}
      </div>
    `;

    container.querySelector('#cp-back-section').addEventListener('click', () => {
      currentSectionFilter = section.id;
      renderSubjectsAndChapters(container, { mode: 'learn', subjectFilter: section.id });
    });

    container.querySelectorAll('[data-cp-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        renderChapterPage(container, chapterId, btn.getAttribute('data-cp-tab'));
      });
    });

    container.querySelectorAll('[data-jump-ch]').forEach((btn) => {
      btn.addEventListener('click', () => {
        renderChapterPage(container, btn.getAttribute('data-jump-ch'), activeTab);
      });
    });

    const panel = container.querySelector('#cp-tab-panel');
    if (activeTab === 'notes') {
      renderNotesTab(panel, container, chapter, chState);
    } else if (activeTab === 'concepts') {
      renderConceptsTab(panel, container, chapter, chState);
    } else if (activeTab === 'practice') {
      renderPracticeLauncherTab(panel, container, section, chapter, chQuestions, practiceRotation, unseenPracticeCount);
    } else if (activeTab === 'test') {
      renderChapterTestTab(panel, container, section, chapter, chQuestions, chStat.testHistory, questionRotation, unseenQuestionCount);
    } else {
      renderRevisionTab(panel, container, chapter, chStat, chState, chMistakes);
    }
  }

  function renderNotesTab(panel, rootContainer, chapter, chState) {
    const esc = global.ARAnalytics.escapeHtml;
    panel.innerHTML = `
      <div class="stack">
        <div class="card">
          <div class="row-wrap" style="justify-content:space-between;margin-bottom:10px;">
            <h2 class="section-heading" style="margin:0;">Chapter Notes</h2>
            ${syllabusBadge(chapter.syllabusStatus)}
          </div>
          <p style="margin:0 0 12px;color:var(--text-secondary);">${esc(chapter.notes || chapter.introduction)}</p>
          <div class="row-wrap" style="justify-content:space-between;padding-top:12px;border-top:1px solid var(--border-light);">
            <span class="small-note">Book Reference: <strong>${esc(chapter.bookCode || '')}</strong> ${chapter.pages ? `(Pages ${esc(chapter.pages)})` : ''}</span>
            <button type="button" class="btn ${chState.notesRead ? 'btn-success' : 'btn-primary'} btn-sm" id="cp-toggle-notes">
              ${chState.notesRead ? '✓ Notes Read' : 'Mark Notes as Read'}
            </button>
          </div>
        </div>

        <div class="card card-sky">
          <h2 class="section-heading">My Personal Notes (Saved Locally)</h2>
          <textarea id="cp-custom-notes" class="textarea" placeholder="Write key formulas, shortcuts, or doubts from your Meer Academic Press book here...">${esc(chState.customNotes || '')}</textarea>
          <div class="row-wrap" style="margin-top:10px;justify-content:flex-end;">
            <button type="button" class="btn btn-primary btn-sm" id="cp-save-notes">Save Personal Notes</button>
          </div>
        </div>
      </div>
    `;

    panel.querySelector('#cp-toggle-notes').addEventListener('click', async () => {
      await global.ARStorage.saveChapterState(chapter.id, { notesRead: !chState.notesRead });
      global.ARApp.showToast(!chState.notesRead ? 'Notes marked as read!' : 'Notes unmarked.', 'success');
      renderChapterPage(rootContainer, chapter.id, 'notes');
    });

    panel.querySelector('#cp-save-notes').addEventListener('click', async () => {
      const val = panel.querySelector('#cp-custom-notes').value;
      await global.ARStorage.saveChapterState(chapter.id, { customNotes: val, notesRead: true });
      global.ARApp.showToast('Personal notes saved!', 'success');
      renderChapterPage(rootContainer, chapter.id, 'notes');
    });
  }

  function renderConceptsTab(panel, rootContainer, chapter, chState) {
    const esc = global.ARAnalytics.escapeHtml;
    panel.innerHTML = `
      <div class="card card-sky">
        <div class="row-wrap" style="justify-content:space-between;margin-bottom:10px;">
          <h2 class="section-heading" style="margin:0;">Important Concepts & Takeaways</h2>
          <button type="button" class="btn ${chState.conceptsReviewed ? 'btn-success' : 'btn-primary'} btn-sm" id="cp-toggle-concepts">
            ${chState.conceptsReviewed ? '✓ Concepts Reviewed' : 'Mark Concepts Reviewed'}
          </button>
        </div>
        <ul class="concept-list">
          ${(chapter.importantConcepts || []).map((c) => `<li>${esc(c)}</li>`).join('')}
        </ul>
      </div>
    `;

    panel.querySelector('#cp-toggle-concepts').addEventListener('click', async () => {
      await global.ARStorage.saveChapterState(chapter.id, { conceptsReviewed: !chState.conceptsReviewed });
      global.ARApp.showToast(!chState.conceptsReviewed ? 'Important concepts marked reviewed!' : 'Unmarked.', 'success');
      renderChapterPage(rootContainer, chapter.id, 'concepts');
    });
  }

  function renderPracticeLauncherTab(panel, rootContainer, section, chapter, chQuestions, practiceRotation = { cycleNumber: 1 }, unseenPracticeCount = chQuestions.length) {
    const easy = chQuestions.filter((q) => q.difficulty === 'Easy').length;
    const mod = chQuestions.filter((q) => q.difficulty === 'Moderate').length;
    const diff = chQuestions.filter((q) => q.difficulty === 'Difficult').length;

    if (chQuestions.length === 0) {
      panel.innerHTML = `
        <div class="card empty-state">
          <h3>No MCQs Added for This Chapter Yet</h3>
          <p class="small-note">Use the Administrator panel to add or JSON-import MCQs directly into this exact chapter.</p>
          <button type="button" class="btn btn-primary btn-sm" id="cp-go-admin">Add Questions in Admin</button>
        </div>
      `;
      panel.querySelector('#cp-go-admin').addEventListener('click', () => global.ARApp.navigate('admin'));
      return;
    }

    panel.innerHTML = `
      <div class="card">
        <h2 class="section-heading">MCQ Practice Mode (With Instant Explanations)</h2>
        <p class="small-note" style="margin-top:0;">
          Rotational Practice selects up to <strong>${PRACTICE_BATCH_SIZE}</strong> unseen questions per set (with rotated A/B/C/D options). Pool size: <strong>${chQuestions.length}</strong> • Round: <strong>#${Math.max(1, Number(practiceRotation.cycleNumber) || 1)}</strong> • Unseen left: <strong>${unseenPracticeCount}</strong>.
        </p>
        <div class="row-wrap">
          <button type="button" class="btn btn-primary" data-cp-diff="All">Start Rotational Practice (${Math.min(PRACTICE_BATCH_SIZE, unseenPracticeCount || chQuestions.length)} Qs)</button>
          <button type="button" class="btn btn-secondary" data-cp-diff="Easy" ${easy === 0 ? 'disabled' : ''}>Easy (${easy})</button>
          <button type="button" class="btn btn-secondary" data-cp-diff="Moderate" ${mod === 0 ? 'disabled' : ''}>Moderate (${mod})</button>
          <button type="button" class="btn btn-secondary" data-cp-diff="Difficult" ${diff === 0 ? 'disabled' : ''}>Difficult (${diff})</button>
        </div>
      </div>
    `;

    panel.querySelectorAll('[data-cp-diff]').forEach((btn) => {
      btn.addEventListener('click', () => {
        startChapterPractice(rootContainer, chapter.id, btn.getAttribute('data-cp-diff'));
      });
    });
  }

  function renderChapterTestTab(panel, rootContainer, section, chapter, chQuestions, testHistory, questionRotation, unseenQuestionCount) {
    const esc = global.ARAnalytics.escapeHtml;
    const nextTestCount = Math.min(CHAPTER_TEST_QUESTION_COUNT, unseenQuestionCount || chQuestions.length);
    panel.innerHTML = `
      <div class="stack">
        <div class="card">
          <h2 class="section-heading">Chapter-wise Assessment Test</h2>
          ${chQuestions.length > 0 ? `
            <p class="small-note" style="margin-top:0;">
              Each test selects up to <strong>${CHAPTER_TEST_QUESTION_COUNT}</strong> unseen questions in rotational order (with shuffled A/B/C/D options). Round <strong>#${Math.max(1, Number(questionRotation.cycleNumber) || 1)}</strong> • Pool: <strong>${chQuestions.length}</strong> • Unseen left: <strong>${unseenQuestionCount}</strong>.
            </p>
            <button type="button" class="btn btn-primary" id="cp-start-test">Start Chapter Test (${nextTestCount} Qs)</button>
          ` : `
            <p class="small-note" style="margin:0;">Add MCQs to this chapter in Admin first to unlock its Chapter Test.</p>
          `}
        </div>

        <div class="card">
          <h2 class="section-heading">Chapter Test Performance History</h2>
          ${testHistory.length > 0 ? `
            <div class="table-wrap">
              <table class="data-table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Score</th>
                    <th>Accuracy</th>
                    <th>Time</th>
                  </tr>
                </thead>
                <tbody>
                  ${testHistory.map((t) => `
                    <tr>
                      <td>${new Date(t.submittedAt).toLocaleString()}</td>
                      <td><strong>${t.correctCount}/${t.totalQuestions} (${t.percentage}%)</strong></td>
                      <td>${t.accuracy}%</td>
                      <td>${global.ARTimer.formatHumanDuration(t.timeUsedSec)}</td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
          ` : '<p class="small-note" style="margin:0;">No Chapter Test attempts recorded for this chapter yet.</p>'}
        </div>
      </div>
    `;

    const startBtn = panel.querySelector('#cp-start-test');
    if (startBtn) {
      startBtn.addEventListener('click', async () => {
        await startChapterTestSession(rootContainer, section, chapter, chQuestions, questionRotation);
      });
    }
  }

  function renderRevisionTab(panel, rootContainer, chapter, chStat, chState, chMistakes) {
    const esc = global.ARAnalytics.escapeHtml;
    const pendingMistakes = chMistakes.filter((m) => !m.revised);
    panel.innerHTML = `
      <div class="stack">
        <div class="card card-sky">
          <div class="row-wrap" style="justify-content:space-between;margin-bottom:12px;">
            <h2 class="section-heading" style="margin:0;">Chapter Revision Checklist</h2>
            <button type="button" class="btn ${chState.revisionMarked ? 'btn-success' : 'btn-primary'} btn-sm" id="cp-toggle-rev">
              ${chState.revisionMarked ? '✓ Chapter Revised' : 'Mark Chapter as Revised'}
            </button>
          </div>
          <div class="grid-4">
            <div class="stat-tile"><div class="stat-label">Notes Read</div><div class="stat-val">${chState.notesRead ? '✓' : '—'}</div></div>
            <div class="stat-tile"><div class="stat-label">Concepts</div><div class="stat-val">${chState.conceptsReviewed ? '✓' : '—'}</div></div>
            <div class="stat-tile"><div class="stat-label">MCQs Practiced</div><div class="stat-val">${chStat.uniquePracticed}/${chStat.totalQuestionsInBank}</div></div>
            <div class="stat-tile"><div class="stat-label">Accuracy</div><div class="stat-val">${chStat.attemptsCount > 0 ? chStat.accuracy + '%' : '—'}</div></div>
          </div>
        </div>

        <div class="card">
          <div class="row-wrap" style="justify-content:space-between;margin-bottom:10px;">
            <h2 class="section-heading" style="margin:0;">Chapter Mistakes to Revise (${pendingMistakes.length})</h2>
            <button type="button" class="btn btn-secondary btn-sm" id="cp-open-mistakes">Open Mistake Notebook</button>
          </div>
          ${pendingMistakes.length > 0 ? `
            <div class="stack" style="gap:10px;">
              ${pendingMistakes.map((m) => `
                <div class="card card-compact">
                  <div style="font-weight:700;color:var(--navy-900);margin-bottom:6px;">${esc(m.question)}</div>
                  <div class="small-note">Correct Answer: <strong style="color:var(--success-text);">${LETTERS[m.correctIndex]}. ${esc(m.options[m.correctIndex])}</strong></div>
                  <div class="small-note" style="margin-top:4px;">${esc(m.explanation)}</div>
                </div>
              `).join('')}
            </div>
          ` : '<p class="small-note" style="margin:0;">No pending mistakes for this chapter!</p>'}
        </div>
      </div>
    `;

    panel.querySelector('#cp-toggle-rev').addEventListener('click', async () => {
      await global.ARStorage.saveChapterState(chapter.id, { revisionMarked: !chState.revisionMarked });
      global.ARApp.showToast(!chState.revisionMarked ? 'Chapter marked as revised!' : 'Revision mark removed.', 'success');
      renderChapterPage(rootContainer, chapter.id, 'revision');
    });

    panel.querySelector('#cp-open-mistakes').addEventListener('click', () => {
      global.ARApp.navigate('mistakes');
    });
  }

  // ---------------- Chapter Test Session ----------------
  async function startChapterTestSession(container, section, chapter, questions, questionRotation) {
    const batch = (global.ARGenerator && typeof global.ARGenerator.selectRotationalBatch === 'function')
      ? global.ARGenerator.selectRotationalBatch(questions, questionRotation, CHAPTER_TEST_QUESTION_COUNT)
      : (() => {
          const currentQuestionIds = new Set(questions.map((q) => q.id));
          const usedQuestionIds = new Set((questionRotation.usedQuestionIds || []).filter((id) => currentQuestionIds.has(id)));
          const unseenQuestions = questions.filter((q) => !usedQuestionIds.has(q.id));
          const startsNewCycle = unseenQuestions.length === 0;
          const questionPool = startsNewCycle ? questions : unseenQuestions;
          const selected = shuffleArray(questionPool).slice(0, CHAPTER_TEST_QUESTION_COUNT);
          return {
            questions: selected,
            cycleNumber: Math.max(1, Number(questionRotation.cycleNumber) || 1) + (startsNewCycle ? 1 : 0),
            nextUsedQuestionIds: startsNewCycle ? selected.map((q) => q.id) : [...usedQuestionIds, ...selected.map((q) => q.id)]
          };
        })();

    const selectedQuestions = batch.questions;
    await global.ARStorage.saveChapterQuestionRotation(chapter.id, {
      cycleNumber: batch.cycleNumber,
      usedQuestionIds: batch.nextUsedQuestionIds
    });

    activeChapterTest = {
      section,
      chapter,
      questions: selectedQuestions,
      index: 0,
      answers: {},
      startedAt: Date.now()
    };
    renderChapterTestRunner(container);
  }

  function renderChapterTestRunner(container) {
    const t = activeChapterTest;
    if (!t) return;
    const esc = global.ARAnalytics.escapeHtml;
    const q = t.questions[t.index];
    const selected = t.answers[q.id];
    const answeredCount = Object.keys(t.answers).length;

    container.innerHTML = `
      <div class="question-shell">
        <div class="page-header" style="margin-bottom:14px;">
          <div>
            <span class="badge badge-navy">Chapter Test</span>
            <h1 class="page-title" style="font-size:1.25rem;margin-top:6px;">${esc(t.chapter.title)}</h1>
            <p class="page-subtitle">Answered ${answeredCount} of ${t.questions.length}</p>
          </div>
          <div class="row-wrap">
            <button type="button" class="btn btn-secondary btn-sm" id="ct-cancel-btn">Cancel</button>
            <button type="button" class="btn btn-success btn-sm" id="ct-submit-btn">Submit Chapter Test</button>
          </div>
        </div>

        <div class="card">
          <div class="question-meta-bar">
            <span class="badge badge-navy">Question ${t.index + 1} / ${t.questions.length}</span>
            ${difficultyBadge(q.difficulty)}
          </div>
          <div class="question-text">${esc(q.question)}</div>
          <div class="options-list">
            ${q.options.map((opt, idx) => `
              <button type="button" class="option-btn ${selected === idx ? 'is-selected' : ''}" data-ct-opt="${idx}">
                <span class="option-key">${LETTERS[idx]}</span>
                <span class="option-label">${esc(opt)}</span>
              </button>
            `).join('')}
          </div>

          <div class="question-nav-footer">
            <button type="button" class="btn btn-secondary" id="ct-prev-btn" ${t.index === 0 ? 'disabled' : ''}>&larr; Previous</button>
            ${t.index < t.questions.length - 1
              ? '<button type="button" class="btn btn-primary" id="ct-next-btn">Next &rarr;</button>'
              : '<button type="button" class="btn btn-success" id="ct-finish-btn">Submit Chapter Test</button>'}
          </div>
        </div>
      </div>
    `;

    container.querySelector('#ct-cancel-btn').addEventListener('click', () => {
      activeChapterTest = null;
      renderChapterPage(container, t.chapter.id, 'test');
    });

    container.querySelectorAll('[data-ct-opt]').forEach((btn) => {
      btn.addEventListener('click', () => {
        t.answers[q.id] = Number(btn.getAttribute('data-ct-opt'));
        renderChapterTestRunner(container);
      });
    });

    container.querySelector('#ct-prev-btn').addEventListener('click', () => {
      if (t.index > 0) {
        t.index--;
        renderChapterTestRunner(container);
      }
    });

    const nextBtn = container.querySelector('#ct-next-btn');
    if (nextBtn) {
      nextBtn.addEventListener('click', () => {
        if (t.index < t.questions.length - 1) {
          t.index++;
          renderChapterTestRunner(container);
        }
      });
    }

    const submitFn = async () => {
      const timeUsedSec = Math.max(1, Math.round((Date.now() - t.startedAt) / 1000));
      let correctCount = 0;
      let attemptedCount = 0;
      const items = t.questions.map((item, idx) => {
        const sel = t.answers[item.id] !== undefined ? t.answers[item.id] : null;
        const ok = sel !== null && sel === item.correctIndex;
        if (sel !== null) attemptedCount++;
        if (ok) correctCount++;
        return {
          number: idx + 1,
          questionId: item.id,
          selectedIndex: sel,
          correctIndex: item.correctIndex,
          isCorrect: ok,
          timeSpentSec: Math.round(timeUsedSec / t.questions.length),
          questionSnapshot: item
        };
      });

      const percentage = Math.round((correctCount / t.questions.length) * 100);
      const accuracy = attemptedCount > 0 ? Math.round((correctCount / attemptedCount) * 100) : 0;

      await global.ARStorage.saveChapterTestResult({
        id: `ct-${Date.now()}`,
        chapterId: t.chapter.id,
        subjectId: t.section.id,
        totalQuestions: t.questions.length,
        attemptedCount,
        correctCount,
        percentage,
        accuracy,
        timeUsedSec,
        submittedAt: Date.now(),
        items
      });

      activeChapterTest = null;
      global.ARApp.showToast(`Chapter Test scored ${correctCount}/${t.questions.length} (${percentage}%)!`, percentage >= 70 ? 'success' : 'warning');
      renderChapterPage(container, t.chapter.id, 'test');
    };

    container.querySelector('#ct-submit-btn').addEventListener('click', submitFn);
    const fin = container.querySelector('#ct-finish-btn');
    if (fin) fin.addEventListener('click', submitFn);
  }

  // ---------------- Untimed MCQ Practice Mode ----------------
  async function startChapterPractice(container, chapterId, difficulty = 'All', customQuestions = null, customTitle = null) {
    const [{ section, chapter }, allQuestions, practiceRotation] = await Promise.all([
      findChapterAndSection(chapterId),
      global.ARStorage.getQuestions(),
      global.ARStorage.getChapterPracticeRotation(chapterId)
    ]);

    let pool = customQuestions || getChapterFullPool(chapterId, section ? section.id : '', allQuestions);
    if (!customQuestions && difficulty !== 'All') {
      pool = pool.filter((q) => q.difficulty === difficulty);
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
      roundLabel = ` • Rotation Round #${batch.cycleNumber}`;
      await global.ARStorage.saveChapterPracticeRotation(chapterId, {
        cycleNumber: batch.cycleNumber,
        usedQuestionIds: batch.nextUsedQuestionIds
      });
    }

    activeSession = {
      title: customTitle || (chapter ? chapter.title : 'Practice Session'),
      subtitle: section ? `${section.name} • Difficulty: ${difficulty}${roundLabel}` : 'Mixed Revision Practice',
      chapterId,
      difficulty,
      questions: sessionQuestions,
      index: 0,
      answers: {},
      checked: {},
      savedIds: new Set(),
      questionEnterMs: Date.now(),
      submitted: false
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

    const navDots = s.questions.map((item, idx) => {
      let cls = 'palette-btn state-unanswered';
      if (s.checked[item.id]) {
        cls = s.answers[item.id] === item.correctIndex ? 'palette-btn state-answered' : 'palette-btn';
      }
      if (idx === s.index) cls += ' is-current';
      const wrongStyle = s.checked[item.id] && s.answers[item.id] !== item.correctIndex
        ? 'style="background:var(--danger-solid);border-color:var(--danger-solid);color:#fff;"'
        : '';
      return `<button type="button" class="${cls}" ${wrongStyle} data-q-idx="${idx}" aria-label="Question ${idx + 1}">${idx + 1}</button>`;
    }).join('');

    const optionsHtml = q.options.map((opt, i) => {
      let cls = 'option-btn';
      if (isChecked) {
        if (i === q.correctIndex) cls += ' is-correct';
        else if (i === selected) cls += ' is-wrong';
      } else if (i === selected) {
        cls += ' is-selected';
      }
      return `
        <button type="button" class="${cls}" data-opt="${i}" ${isChecked ? 'disabled' : ''}>
          <span class="option-key">${LETTERS[i]}</span>
          <span class="option-label">${esc(opt)}</span>
        </button>
      `;
    }).join('');

    const explanationHtml = isChecked ? `
      <div class="explanation-box ${isCorrect ? 'is-correct' : 'is-wrong'}">
        <div style="font-weight:800;margin-bottom:6px;color:${isCorrect ? 'var(--success-text)' : 'var(--danger-text)'};">
          ${isCorrect ? 'Correct! Well done.' : `Not quite — the correct answer is Option ${LETTERS[q.correctIndex]}.`}
        </div>
        <p style="margin:0;color:var(--text-primary);">${esc(q.explanation)}</p>
        ${q.concept ? `<p style="margin:10px 0 0;font-size:0.88rem;color:var(--navy-900);"><strong>Key Concept:</strong> ${esc(q.concept)}</p>` : ''}
      </div>
    ` : '';

    container.innerHTML = `
      <div class="question-shell">
        <div class="page-header" style="margin-bottom:14px;">
          <div>
            <h1 class="page-title" style="font-size:1.3rem;">${esc(s.title)}</h1>
            <p class="page-subtitle">${esc(s.subtitle)} • Checked ${answeredCount}/${s.questions.length}</p>
          </div>
          <div class="row-wrap">
            <button type="button" class="btn btn-secondary btn-sm" id="prac-exit-btn">&larr; Chapter</button>
            <button type="button" class="btn btn-primary btn-sm" id="prac-submit-btn">Finish Practice</button>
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

          <div class="options-list">${optionsHtml}</div>
          ${explanationHtml}

          <div class="question-nav-footer">
            <button type="button" class="btn btn-secondary" id="prac-prev-btn" ${s.index === 0 ? 'disabled' : ''}>&larr; Previous</button>
            <span class="small-note">${isChecked ? 'Saved automatically' : 'Tap an option to check answer'}</span>
            ${s.index < s.questions.length - 1
              ? '<button type="button" class="btn btn-primary" id="prac-next-btn">Next &rarr;</button>'
              : '<button type="button" class="btn btn-success" id="prac-finish-btn">Submit Practice</button>'}
          </div>
        </div>

        <div class="card card-compact" style="margin-top:16px;">
          <div class="small-note" style="font-weight:700;margin-bottom:10px;">Question Navigator</div>
          <div style="display:flex;flex-wrap:wrap;gap:8px;">${navDots}</div>
        </div>
      </div>
    `;

    container.querySelector('#prac-exit-btn').addEventListener('click', () => {
      const chId = s.chapterId;
      activeSession = null;
      if (chId && chId !== 'custom') renderChapterPage(container, chId, 'practice');
      else renderSubjectsAndChapters(container, { mode: 'practice' });
    });

    const finishFn = () => {
      s.submitted = true;
      renderPracticeQuestion(container);
    };
    container.querySelector('#prac-submit-btn').addEventListener('click', finishFn);
    const finishBtn = container.querySelector('#prac-finish-btn');
    if (finishBtn) finishBtn.addEventListener('click', finishFn);

    container.querySelector('#prac-prev-btn').addEventListener('click', () => {
      if (s.index > 0) {
        s.index--;
        s.questionEnterMs = Date.now();
        renderPracticeQuestion(container);
      }
    });

    const nextBtn = container.querySelector('#prac-next-btn');
    if (nextBtn) {
      nextBtn.addEventListener('click', () => {
        if (s.index < s.questions.length - 1) {
          s.index++;
          s.questionEnterMs = Date.now();
          renderPracticeQuestion(container);
        }
      });
    }

    container.querySelectorAll('[data-q-idx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        s.index = Number(btn.getAttribute('data-q-idx'));
        s.questionEnterMs = Date.now();
        renderPracticeQuestion(container);
      });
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
            subject: q.subject,
            chapter: q.chapter,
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

    container.innerHTML = `
      <div class="question-shell">
        <div class="card card-navy" style="text-align:center;margin-bottom:18px;">
          <span class="badge badge-sky">Practice Complete</span>
          <h1 class="hero-title" style="margin-top:10px;">${correct.length} / ${s.questions.length} Correct</h1>
          <p class="hero-sub" style="margin:6px auto 0;">
            Accuracy on attempted questions: <strong>${accuracy}%</strong>.
            ${wrong.length > 0 ? `${wrong.length} incorrect question(s) have been saved to your Mistake Notebook.` : 'Perfect accuracy on this set!'}
          </p>
        </div>

        <div class="card">
          <div class="row-wrap" style="justify-content:center;">
            ${wrong.length > 0 ? `<button type="button" class="btn btn-primary" id="prac-retry-wrong">Retry ${wrong.length} Incorrect Question(s)</button>` : ''}
            <button type="button" class="btn btn-secondary" id="prac-restart-all">Practice Again</button>
            <button type="button" class="btn btn-subtle" id="prac-back-chapters">Back to Chapter</button>
          </div>
        </div>
      </div>
    `;

    const retryBtn = container.querySelector('#prac-retry-wrong');
    if (retryBtn) {
      retryBtn.addEventListener('click', () => {
        startChapterPractice(container, s.chapterId, s.difficulty, wrong, `${s.title} — Retry Incorrect`);
      });
    }

    container.querySelector('#prac-restart-all').addEventListener('click', () => {
      startChapterPractice(container, s.chapterId, s.difficulty, s.questions, s.title);
    });

    container.querySelector('#prac-back-chapters').addEventListener('click', () => {
      const chId = s.chapterId;
      activeSession = null;
      if (chId && chId !== 'custom') renderChapterPage(container, chId, 'practice');
      else renderSubjectsAndChapters(container, { mode: 'practice' });
    });
  }

  global.ARPractice = {
    renderSubjectsAndChapters,
    renderChapterPage,
    startChapterPractice
  };
})(window);
