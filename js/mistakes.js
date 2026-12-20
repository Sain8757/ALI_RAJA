/* =========================================================
   ALI RAJA | mistakes.js
   Categorized AI Revision, Mistake Notebook & Test History:
   - Captures mistakes from Chapter Tests, Daily MCQ Exams, Mocks,
     PYQs, Practice, and all 4 Vocabulary Quizzes (Quick Vocab,
     Synonym/Antonym, Fill in Blank, Spelling Dictation)
   - Categorized tabs: Pending Revision -> Revision Completed,
     All Mistakes, and Exam & Vocab Test History
   - Per-question revision timeline, Quick Flashcard Revision,
     Voice narration, AI 10-Q Remediation & auto-completion
   ========================================================= */

(function (global) {
  'use strict';

  const LETTERS = ['A', 'B', 'C', 'D'];
  let filterSubject = 'all';
  let filterChapter = 'all';
  let filterStatus = 'pending';
  let filterSource = 'all';
  let searchQuery = '';

  function classifyMistakeSource(m) {
    const mode = String(m?.sourceMode || '').toLowerCase();
    const qid = String(m?.questionId || '').toLowerCase();
    if (m?.subject === 'vocab' || mode.startsWith('vocab') || qid.startsWith('voc_')) return 'vocab';
    if (mode === 'daily_chapter') return 'daily_chapter';
    if (mode === 'chapter_test') return 'chapter_test';
    if (mode === 'mock_exam' || mode === 'pyq_paper' || mode === 'parent_assigned_test') return 'mock_pyq';
    return 'practice';
  }

  function sourceLabelFor(m) {
    const mode = String(m?.sourceMode || '').toLowerCase();
    if (mode === 'daily_chapter') return { text: 'Daily MCQ Exam', cls: 'badge-sky' };
    if (mode === 'chapter_test') return { text: 'Chapter Test', cls: 'badge-navy' };
    if (mode === 'mock_exam') return { text: 'Full Mock', cls: 'badge-navy' };
    if (mode === 'pyq_paper') return { text: 'JMI PYQ', cls: 'badge-warning' };
    if (mode === 'parent_assigned_test') return { text: 'Parent Test', cls: 'badge-warning' };
    if (mode === 'vocab_quick' || m?.vocabQuizMode === 'quick') return { text: 'Quick Vocab Test', cls: 'badge-sky' };
    if (mode === 'vocab_synonym' || m?.vocabQuizMode === 'synonym') return { text: 'Vocab Syn/Ant', cls: 'badge-sky' };
    if (mode === 'vocab_blank' || m?.vocabQuizMode === 'blank') return { text: 'Vocab Blank', cls: 'badge-sky' };
    if (mode === 'vocab_spelling' || m?.vocabQuizMode === 'spelling') return { text: 'Vocab Spelling', cls: 'badge-warning' };
    if (classifyMistakeSource(m) === 'vocab') return { text: 'Vocabulary Test', cls: 'badge-sky' };
    return { text: 'Practice', cls: 'badge-neutral' };
  }

  function formatHistoryEvent(evt, esc) {
    if (!evt) return '';
    const when = evt.at ? new Date(evt.at).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' }) : (evt.dateKey || '');
    let label = 'Updated';
    let tone = 'badge-neutral';
    if (evt.action === 'missed') {
      const pickedOpt = Number.isInteger(evt.selectedIndex) && evt.selectedIndex >= 0 && evt.selectedIndex <= 3
        ? ` (Option ${LETTERS[evt.selectedIndex]})`
        : '';
      label = `Missed${evt.title ? ` in ${evt.title}` : ''}${pickedOpt}${evt.detail ? ` — ${evt.detail}` : ''}`;
      tone = 'badge-danger';
    } else if (evt.action === 'retried_pass') {
      label = 'Retried & Solved Correctly ✓ → Revision Completed';
      tone = 'badge-success';
    } else if (evt.action === 'marked_revised') {
      label = 'Marked Revision Completed ✓';
      tone = 'badge-success';
    } else if (evt.action === 'reopened') {
      label = 'Moved back to Pending Revision';
      tone = 'badge-warning';
    } else if (evt.action === 'ai_remedy') {
      label = 'AI Concept Diagnosis generated';
      tone = 'badge-sky';
    }
    return `
      <div class="row-wrap" style="justify-content:space-between;gap:6px;padding:4px 0;border-bottom:1px dashed var(--border-light);">
        <span class="badge ${tone}" style="font-size:0.7rem;white-space:normal;text-align:left;">${esc(label)}</span>
        <span class="small-note" style="font-size:0.72rem;">${esc(when)}</span>
      </div>
    `;
  }

  async function renderMistakeNotebook(container, params = {}) {
    if (params && params.sourceFilter) {
      filterSource = params.sourceFilter;
      filterStatus = 'pending';
    }

    const [subjects, mistakes, chapterTests, dailyExams, mockExams, vocabHistory] = await Promise.all([
      global.ARStorage.getSubjects(),
      global.ARStorage.getAllMistakes(),
      global.ARStorage.getChapterTestResults ? global.ARStorage.getChapterTestResults() : [],
      global.ARStorage.getDailyChapterExamResults ? global.ARStorage.getDailyChapterExamResults() : [],
      global.ARStorage.getAllMockResults ? global.ARStorage.getAllMockResults() : [],
      global.ARStorage.getVocabTestHistory ? global.ARStorage.getVocabTestHistory() : []
    ]);

    const esc = global.ARAnalytics.escapeHtml;
    const subMap = { vocab: 'Vocabulary & Word Bank' };
    const chMap = { 'vocab-general': 'All Chapters Vocab', general: 'General' };
    for (const s of subjects) {
      subMap[s.id] = s.name;
      for (const c of (s.chapters || [])) chMap[c.id] = c.title;
    }

    const availableChapters = filterSubject === 'all'
      ? subjects.flatMap((s) => s.chapters || [])
      : (filterSubject === 'vocab'
        ? subjects.flatMap((s) => s.chapters || [])
        : (subjects.find((s) => s.id === filterSubject)?.chapters || []));

    const sourceCounts = { all: mistakes.length, chapter_test: 0, daily_chapter: 0, vocab: 0, mock_pyq: 0, practice: 0 };
    for (const m of mistakes) {
      const cat = classifyMistakeSource(m);
      sourceCounts[cat] = (sourceCounts[cat] || 0) + 1;
    }

    const bySourceAndSubject = mistakes.filter((m) => {
      if (filterSource !== 'all' && classifyMistakeSource(m) !== filterSource) return false;
      if (filterSubject !== 'all' && m.subject !== filterSubject) return false;
      if (filterChapter !== 'all' && m.chapter !== filterChapter) return false;
      if (searchQuery) {
        const hay = `${m.question || ''} ${m.topic || ''} ${m.vocabWord || ''} ${m.hindiMeaning || ''} ${m.explanation || ''} ${chMap[m.chapter] || ''}`.toLowerCase();
        if (!hay.includes(searchQuery.toLowerCase())) return false;
      }
      return true;
    });

    const filtered = bySourceAndSubject.filter((m) => {
      if (filterStatus === 'pending') return !m.revised;
      if (filterStatus === 'revised') return Boolean(m.revised);
      return true;
    });

    const pendingCount = mistakes.filter((m) => !m.revised).length;
    const revisedCount = mistakes.filter((m) => Boolean(m.revised)).length;
    const scopedPendingCount = bySourceAndSubject.filter((m) => !m.revised).length;
    const scopedRevisedCount = bySourceAndSubject.filter((m) => Boolean(m.revised)).length;
    const masteryPct = mistakes.length > 0 ? Math.round((revisedCount / mistakes.length) * 100) : 100;

    // Combined chronological Exam & Vocab Test History
    const combinedSessionHistory = [
      ...(chapterTests || []).map((ex) => ({
        kind: ex.examType === 'pyq_paper' ? 'mock_pyq' : 'chapter_test',
        badge: ex.examType === 'pyq_paper' ? 'PYQ' : (ex.examType === 'parent_assigned_test' ? 'Parent Test' : 'Chapter Test'),
        badgeCls: 'badge-navy',
        title: ex.title || chMap[ex.chapterId] || 'Chapter Test',
        subtitle: chMap[ex.chapterId] || subMap[ex.subjectId] || '',
        chapterId: ex.chapterId || null,
        total: ex.totalQuestions || 0,
        correct: ex.correctCount || 0,
        wrongCount: ex.incorrectCount || 0,
        accuracy: ex.accuracy ?? ex.percentage ?? 0,
        submittedAt: Number(ex.submittedAt || 0),
        wrongWords: []
      })),
      ...(dailyExams || []).map((ex) => ({
        kind: 'daily_chapter',
        badge: 'Daily MCQ Exam',
        badgeCls: 'badge-sky',
        title: ex.title || chMap[ex.chapterId] || 'Daily 100-Q Exam',
        subtitle: chMap[ex.chapterId] || subMap[ex.subjectId] || '',
        chapterId: ex.chapterId || null,
        total: ex.totalQuestions || 0,
        correct: ex.correctCount || 0,
        wrongCount: ex.incorrectCount || 0,
        accuracy: ex.accuracy ?? ex.percentage ?? 0,
        submittedAt: Number(ex.submittedAt || 0),
        wrongWords: []
      })),
      ...(mockExams || []).map((ex) => ({
        kind: 'mock_pyq',
        badge: 'Full Mock',
        badgeCls: 'badge-navy',
        title: ex.title || 'JMI Full Mock Exam',
        subtitle: `${ex.totalQuestions || 100}-Question Full Syllabus`,
        chapterId: null,
        total: ex.totalQuestions || 0,
        correct: ex.correctCount || 0,
        wrongCount: ex.incorrectCount || 0,
        accuracy: ex.accuracy ?? ex.percentage ?? 0,
        submittedAt: Number(ex.submittedAt || 0),
        wrongWords: []
      })),
      ...(vocabHistory || []).map((vt) => ({
        kind: 'vocab',
        badge: vt.quizTitle || 'Quick Vocab Test',
        badgeCls: 'badge-warning',
        title: vt.chapterTitle ? `${vt.quizTitle} — ${vt.chapterTitle}` : (vt.quizTitle || 'Vocabulary Test'),
        subtitle: vt.wrongWords?.length ? `Wrong: ${vt.wrongWords.slice(0, 4).map((w) => w.word).join(', ')}` : 'Clean vocabulary run!',
        chapterId: vt.chapterId || null,
        total: vt.total || 0,
        correct: vt.correct || 0,
        wrongCount: vt.wrongCount || 0,
        accuracy: vt.accuracy || 0,
        submittedAt: Number(vt.submittedAt || 0),
        wrongWords: vt.wrongWords || []
      }))
    ].sort((a, b) => (b.submittedAt || 0) - (a.submittedAt || 0));

    // Identify weak topics / weak vocab from pending mistakes
    const topicCounts = {};
    for (const m of mistakes.filter((x) => !x.revised)) {
      const cat = classifyMistakeSource(m) === 'vocab' ? `Vocab: ${m.vocabWord || m.topic}` : `${m.topic || 'Core Concept'} (${chMap[m.chapter] || m.chapter})`;
      topicCounts[cat] = (topicCounts[cat] || 0) + (m.wrongCount || 1);
    }
    const weakTopics = Object.entries(topicCounts).sort((a, b) => b[1] - a[1]).slice(0, 6);

    const statusTabList = [
      { id: 'pending', label: `Pending Revision (${scopedPendingCount})` },
      { id: 'revised', label: `Revision Completed (${scopedRevisedCount})` },
      { id: 'all', label: `All Mistakes (${bySourceAndSubject.length})` },
      { id: 'history', label: `Exam & Vocab History (${combinedSessionHistory.length})` }
    ];

    const sourceChipList = [
      { id: 'all', label: `All Sources (${sourceCounts.all})` },
      { id: 'chapter_test', label: `Chapter Tests (${sourceCounts.chapter_test})` },
      { id: 'daily_chapter', label: `Daily MCQ Exams (${sourceCounts.daily_chapter})` },
      { id: 'vocab', label: `Vocabulary Tests (${sourceCounts.vocab})` },
      { id: 'mock_pyq', label: `Mocks & PYQs (${sourceCounts.mock_pyq})` },
      { id: 'practice', label: `Practice (${sourceCounts.practice})` }
    ];

    container.innerHTML = `
      <div class="page-header">
        <div>
          <h1 class="page-title">Revision &amp; Mistake Notebook</h1>
          <p class="page-subtitle">Chapter Test, Daily MCQ Exam aur Quick Vocab Test ki galtiyan yahan categorize aur revise hoti hain.</p>
        </div>
        <div class="row-wrap" style="gap:8px;">
          <button type="button" class="btn btn-secondary btn-sm" id="mis-back-btn">&larr; Home</button>
          <button type="button" class="btn btn-sky btn-sm" id="mis-flashcard-btn" ${pendingCount === 0 ? 'disabled' : ''}>
            &#127183; Flashcard Revision (${pendingCount})
          </button>
          <button type="button" class="btn btn-primary btn-sm" id="mis-practice-all" ${filtered.length === 0 || filterStatus === 'history' ? 'disabled' : ''}>
            Practice ${filtered.length} Listed
          </button>
        </div>
      </div>

      <div class="grid-4" style="margin-bottom:14px;">
        <div class="stat-tile">
          <div class="stat-label">Needs Revision</div>
          <div class="stat-val" style="color:var(--warning-text);">${pendingCount}</div>
          <div class="stat-hint">Pending questions &amp; words</div>
        </div>
        <div class="stat-tile">
          <div class="stat-label">Revision Completed</div>
          <div class="stat-val" style="color:var(--success-text);">${revisedCount}</div>
          <div class="stat-hint">${masteryPct}% mastered ✓</div>
        </div>
        <div class="stat-tile">
          <div class="stat-label">Exam &amp; Daily MCQ</div>
          <div class="stat-val" style="color:var(--sky-700);">${sourceCounts.chapter_test + sourceCounts.daily_chapter}</div>
          <div class="stat-hint">Chapter + Daily 100Q misses</div>
        </div>
        <div class="stat-tile">
          <div class="stat-label">Vocab Test Misses</div>
          <div class="stat-val" style="color:var(--navy-900);">${sourceCounts.vocab}</div>
          <div class="stat-hint">${(vocabHistory || []).length} vocab tests logged</div>
        </div>
      </div>

      ${mistakes.length > 0 ? `
        <div class="card card-compact card-sky" style="margin-bottom:14px;">
          <div class="row-wrap" style="justify-content:space-between;align-items:center;margin-bottom:6px;">
            <strong style="color:var(--navy-900);font-size:0.9rem;">Revision Mastery Progress: ${revisedCount} / ${mistakes.length} Completed</strong>
            <span class="badge ${masteryPct >= 80 ? 'badge-success' : 'badge-sky'}">${masteryPct}%</span>
          </div>
          <div class="progress-track"><div class="progress-fill" style="width:${masteryPct}%;background:linear-gradient(90deg, #10b981, #059669);"></div></div>
        </div>
      ` : ''}

      ${weakTopics.length > 0 ? `
        <div class="card card-compact" style="margin-bottom:14px;border-left:4px solid #f59e0b;">
          <h2 class="section-heading" style="margin-bottom:8px;font-size:0.95rem;">Weakest Topics &amp; Words (Revise First)</h2>
          <div class="row-wrap" style="gap:6px;">
            ${weakTopics.map(([label, cnt]) => `<span class="badge badge-warning">${esc(label)} • ${cnt}x</span>`).join('')}
          </div>
        </div>
      ` : ''}

      <div class="row-wrap" style="gap:8px;margin-bottom:12px;">
        ${statusTabList.map((st) => `
          <button type="button" class="filter-chip ${filterStatus === st.id ? 'active' : ''}" data-mis-tab="${st.id}">${esc(st.label)}</button>
        `).join('')}
      </div>

      ${filterStatus !== 'history' ? `
        <div class="card card-compact" style="margin-bottom:16px;">
          <div class="row-wrap" style="gap:6px;margin-bottom:12px;">
            ${sourceChipList.map((sc) => `
              <button type="button" class="filter-chip ${filterSource === sc.id ? 'active' : ''}" data-mis-src="${sc.id}">${esc(sc.label)}</button>
            `).join('')}
          </div>
          <div class="mis-filter-grid">
            <div class="form-field">
              <label class="form-label" for="mis-sub-filter">Category / Section</label>
              <select id="mis-sub-filter" class="select">
                <option value="all">All Categories</option>
                <option value="vocab" ${filterSubject === 'vocab' ? 'selected' : ''}>Vocabulary &amp; Word Bank</option>
                ${subjects.map((s) => `<option value="${esc(s.id)}" ${filterSubject === s.id ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}
              </select>
            </div>
            <div class="form-field">
              <label class="form-label" for="mis-ch-filter">Chapter</label>
              <select id="mis-ch-filter" class="select">
                <option value="all">All Chapters</option>
                ${availableChapters.map((c) => `<option value="${esc(c.id)}" ${filterChapter === c.id ? 'selected' : ''}>${esc(c.title)}</option>`).join('')}
              </select>
            </div>
            <div class="form-field mis-search-field">
              <label class="form-label" for="mis-search">Search Mistake / Word</label>
              <input id="mis-search" type="search" class="input" placeholder="Search question, word, topic..." value="${esc(searchQuery)}">
            </div>
          </div>
        </div>
      ` : ''}

      ${filterStatus === 'history' ? `
        <div class="card">
          <div class="row-wrap" style="justify-content:space-between;align-items:center;margin-bottom:10px;">
            <div>
              <h2 class="section-heading" style="margin:0;">Chapter Test, Daily MCQ &amp; Vocab Test History</h2>
              <p class="small-note" style="margin:3px 0 0;">Har submitted exam aur vocab quiz ka score, accuracy aur galat sawal yahan record rehta hai.</p>
            </div>
            <span class="badge badge-navy">${combinedSessionHistory.length} Sessions</span>
          </div>
          ${combinedSessionHistory.length === 0 ? `
            <div class="empty-state">
              <h3>Abhi koi Test ya Vocab Quiz History nahi hai</h3>
              <p class="small-note">Jaise hi Chapter Test, Daily MCQ Exam, Mock ya Quick Vocab Test complete karenge, poori history yahan dikhegi.</p>
            </div>
          ` : `
            <div class="stack" style="gap:10px;">
              ${combinedSessionHistory.slice(0, 60).map((ses) => `
                <article class="card card-compact ${ses.wrongCount > 0 ? 'card-sky' : ''}" style="border-left:4px solid ${ses.wrongCount > 0 ? '#f59e0b' : '#10b981'};">
                  <div class="row-wrap" style="justify-content:space-between;align-items:center;gap:8px;">
                    <div>
                      <div class="row-wrap" style="gap:6px;margin-bottom:4px;">
                        <span class="badge ${ses.badgeCls}">${esc(ses.badge)}</span>
                        <span class="badge ${ses.accuracy >= 75 ? 'badge-success' : (ses.accuracy >= 50 ? 'badge-warning' : 'badge-danger')}">${ses.correct}/${ses.total} (${ses.accuracy}%)</span>
                        ${ses.wrongCount > 0 ? `<span class="badge badge-danger">${ses.wrongCount} Galat</span>` : '<span class="badge badge-success">All Correct ✓</span>'}
                      </div>
                      <strong style="color:var(--navy-900);">${esc(ses.title)}</strong>
                      ${ses.subtitle ? `<div class="small-note">${esc(ses.subtitle)}</div>` : ''}
                    </div>
                    <div class="row-wrap" style="gap:6px;align-items:center;">
                      <span class="small-note">${ses.submittedAt ? new Date(ses.submittedAt).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) : ''}</span>
                      ${ses.wrongCount > 0 ? `
                        <button type="button" class="btn btn-primary btn-sm" data-hist-revise="${esc(ses.kind)}" data-hist-ch="${esc(ses.chapterId || '')}">Revise Wrong</button>
                      ` : ''}
                    </div>
                  </div>
                </article>
              `).join('')}
            </div>
          `}
        </div>
      ` : filtered.length === 0 ? `
        <div class="card empty-state">
          <h3>${filterStatus === 'revised' ? 'Abhi Koi Revision Completed Nahi Hai' : (mistakes.length === 0 ? 'Koi Galti Saved Nahi Hai ✓' : 'Is Filter Mein Koi Mistake Nahi Mili')}</h3>
          <p class="small-note">
            ${filterStatus === 'pending'
              ? 'Shabash! Is category mein saari galtiyan Revision Completed ho chuki hain.'
              : 'Chapter Test, Daily MCQ Exam, Mock ya Quick Vocab Test me jo bhi question galat hoga wo turant yahan categorize hoke save hoga.'}
          </p>
        </div>
      ` : `
        <div class="stack">
          ${filtered.map((m) => {
            const srcTag = sourceLabelFor(m);
            const histList = Array.isArray(m.revisionHistory) ? [...m.revisionHistory].reverse() : [];
            const isVocab = classifyMistakeSource(m) === 'vocab';
            return `
              <article class="card ${m.revised ? 'mis-card-done' : ''}" style="border-left:4px solid ${m.revised ? '#10b981' : '#f59e0b'};">
                <div class="row-wrap" style="justify-content:space-between;margin-bottom:10px;">
                  <div class="row-wrap" style="gap:6px;">
                    <span class="badge ${srcTag.cls}">${esc(srcTag.text)}</span>
                    <span class="badge badge-navy">${esc(subMap[m.subject] || m.subject)}</span>
                    <span class="badge badge-sky">${esc(chMap[m.chapter] || m.chapter)}</span>
                    <span class="badge ${m.revised ? 'badge-success' : 'badge-warning'}">${m.revised ? '✅ Revision Completed' : `Missed ${m.wrongCount || 1}x`}</span>
                  </div>
                  <span class="small-note">${esc(m.lastAttemptDate || '')}${m.revised && m.revisedAt ? ` • Done ${new Date(m.revisedAt).toLocaleDateString()}` : ''}</span>
                </div>

                ${m.sourceTitle ? `<div class="small-note" style="margin-bottom:4px;font-weight:700;color:var(--sky-700);">From: ${esc(m.sourceTitle)}</div>` : ''}
                <h3 style="margin:4px 0 10px;font-size:1.05rem;color:var(--navy-900);">${esc(m.question)}</h3>

                ${isVocab && (m.vocabWord || m.hindiMeaning) ? `
                  <div class="row-wrap" style="gap:6px;margin-bottom:8px;">
                    ${m.vocabWord ? `<span class="badge badge-navy">Word: ${esc(m.vocabWord)}</span>` : ''}
                    ${m.hindiMeaning ? `<span class="badge badge-sky">Hindi: ${esc(m.hindiMeaning)}</span>` : ''}
                    ${m.typedAnswer ? `<span class="badge badge-danger">Typed: "${esc(m.typedAnswer)}"</span>` : ''}
                  </div>
                ` : ''}

                <div class="grid-2" style="gap:10px;margin-bottom:10px;">
                  <div class="notice-banner is-warning" style="padding:10px 12px;">
                    <div>
                      <strong>Your Answer:</strong><br>
                      <span>${m.typedAnswer
                        ? esc(m.typedAnswer)
                        : (m.lastSelectedIndex !== undefined && m.lastSelectedIndex !== null && m.options?.[m.lastSelectedIndex]
                          ? `${LETTERS[m.lastSelectedIndex]}. ${esc(m.options[m.lastSelectedIndex])}`
                          : '—')}</span>
                    </div>
                  </div>
                  <div class="notice-banner" style="padding:10px 12px;background:var(--success-bg);border-color:var(--success-border);color:var(--success-text);">
                    <div>
                      <strong>Correct Answer:</strong><br>
                      <span>${LETTERS[m.correctIndex]}. ${esc(m.options?.[m.correctIndex] || '')}</span>
                    </div>
                  </div>
                </div>

                ${m.explanation ? `
                  <div class="small-note" style="background:var(--bg-subtle);padding:11px 13px;border-radius:var(--radius-sm);margin-bottom:10px;">
                    <strong>Explanation:</strong> ${esc(m.explanation)}
                  </div>
                ` : ''}

                ${m.aiRemediation ? `
                  <div class="card card-compact card-sky" style="margin-bottom:10px;">
                    <div class="small-note" style="font-weight:800;color:var(--navy-900);">AI Concept Diagnosis: ${esc(m.aiRemediation.underlyingConcept)}</div>
                    <p class="small-note" style="margin:4px 0;">${esc(m.aiRemediation.simpleMistakeExplanation)}</p>
                    <div class="small-note"><strong>Recommended Topic:</strong> ${esc(m.aiRemediation.recommendedTopic)}</div>
                  </div>
                ` : ''}

                ${histList.length > 0 ? `
                  <details style="margin-bottom:10px;background:var(--bg-subtle);border-radius:10px;padding:6px 10px;">
                    <summary class="small-note" style="cursor:pointer;font-weight:700;color:var(--navy-900);">Revision &amp; Mistake History (${histList.length} event${histList.length > 1 ? 's' : ''})</summary>
                    <div style="margin-top:6px;">
                      ${histList.map((evt) => formatHistoryEvent(evt, esc)).join('')}
                    </div>
                  </details>
                ` : ''}

                <div class="row-wrap" style="justify-content:space-between;">
                  <span class="small-note">Reassessed passes: <strong>${m.revisedSuccessCount || 0}</strong></span>
                  <div class="row-wrap" style="gap:6px;">
                    <button type="button" class="btn btn-subtle btn-sm" data-listen-mis="${esc(m.questionId)}" title="Listen question &amp; answer">&#128266; Listen</button>
                    ${m.chapter && !m.chapter.startsWith('vocab-') && m.chapter !== 'general' ? `<button type="button" class="btn btn-subtle btn-sm" data-open-ch="${esc(m.chapter)}" data-open-tab="${isVocab ? 'vocab' : 'notes'}">${isVocab ? 'Vocab List' : 'Chapter'}</button>` : ''}
                    <button type="button" class="btn btn-secondary btn-sm" data-send-doubt="${esc(m.questionId)}" ${!navigator.onLine ? 'disabled' : ''}>Ask Parent</button>
                    ${!isVocab ? `
                      <button type="button" class="btn btn-sky btn-sm" data-ai-remedy="${esc(m.questionId)}" ${!navigator.onLine ? 'disabled' : ''}>
                        ${navigator.onLine ? 'AI Explain &amp; 10 Qs' : 'Offline'}
                      </button>
                    ` : ''}
                    <button type="button" class="btn btn-primary btn-sm" data-retry-id="${esc(m.questionId)}">Retry</button>
                    <button type="button" class="btn ${m.revised ? 'btn-warning' : 'btn-success'} btn-sm" data-toggle-revised="${esc(m.questionId)}">
                      ${m.revised ? 'Move to Pending' : 'Mark Completed ✓'}
                    </button>
                  </div>
                </div>
              </article>
            `;
          }).join('')}
        </div>
      `}
    `;

    container.querySelector('#mis-back-btn').addEventListener('click', () => global.ARApp.navigate('dashboard'));

    container.querySelectorAll('[data-mis-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        filterStatus = btn.getAttribute('data-mis-tab') || 'pending';
        renderMistakeNotebook(container);
      });
    });

    container.querySelectorAll('[data-mis-src]').forEach((btn) => {
      btn.addEventListener('click', () => {
        filterSource = btn.getAttribute('data-mis-src') || 'all';
        renderMistakeNotebook(container);
      });
    });

    container.querySelector('#mis-sub-filter')?.addEventListener('change', (e) => {
      filterSubject = e.target.value;
      filterChapter = 'all';
      renderMistakeNotebook(container);
    });
    container.querySelector('#mis-ch-filter')?.addEventListener('change', (e) => {
      filterChapter = e.target.value;
      renderMistakeNotebook(container);
    });
    container.querySelector('#mis-search')?.addEventListener('input', (e) => {
      searchQuery = e.target.value;
      const pos = e.target.selectionStart;
      renderMistakeNotebook(container).then(() => {
        const nextInp = container.querySelector('#mis-search');
        if (nextInp) {
          nextInp.focus({ preventScroll: true });
          if (typeof pos === 'number') nextInp.setSelectionRange(pos, pos);
        }
      });
    });

    container.querySelectorAll('[data-hist-revise]').forEach((btn) => {
      btn.addEventListener('click', () => {
        filterSubject = 'all';
        searchQuery = '';
        filterStatus = 'pending';
        filterSource = btn.getAttribute('data-hist-revise') || 'all';
        const ch = btn.getAttribute('data-hist-ch');
        filterChapter = ch || 'all';
        renderMistakeNotebook(container);
      });
    });

    container.querySelector('#mis-flashcard-btn')?.addEventListener('click', () => {
      const deck = (filtered.length > 0 && filterStatus === 'pending' ? filtered : mistakes.filter((m) => !m.revised));
      if (deck.length === 0) return;
      openFlashcardRevisionModal(deck, subMap, chMap, () => renderMistakeNotebook(container));
    });

    container.querySelector('#mis-practice-all')?.addEventListener('click', () => {
      const practicePool = filtered.filter((m) => Array.isArray(m.options) && m.options.length === 4);
      if (practicePool.length === 0) {
        global.ARApp.showToast('No MCQ options available to practice in this filter.', 'warning');
        return;
      }
      const asQuestions = practicePool.map((m) => ({
        id: m.questionId,
        subject: m.subject,
        chapter: m.chapter,
        topic: m.topic,
        difficulty: m.difficulty || 'Moderate',
        question: m.question,
        options: m.options,
        correctIndex: m.correctIndex,
        explanation: m.explanation,
        concept: m.concept || ''
      }));
      global.ARApp.navigate('practice', {
        customQuestions: asQuestions,
        customTitle: 'Mistake Revision',
        onReassessComplete: async (_passed, summary) => {
          const solvedIds = Array.isArray(summary?.correctQuestionIds) ? summary.correctQuestionIds : [];
          for (const qid of solvedIds) {
            await global.ARStorage.updateMistake(qid, {
              incrementSuccess: true,
              revised: true
            });
          }
          if (solvedIds.length > 0) {
            global.ARApp.showToast(`${solvedIds.length} mistake(s) Revision Completed me shift ho gaye ✓`, 'success');
          }
        }
      });
    });

    container.querySelectorAll('[data-listen-mis]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = mistakes.find((m) => m.questionId === btn.getAttribute('data-listen-mis'));
        if (!target) return;
        const ansText = target.options?.[target.correctIndex] || '';
        global.ARSpeech?.speakBilingual(
          `${target.question}. Correct answer is ${ansText}.`,
          target.explanation || ''
        );
      });
    });

    container.querySelectorAll('[data-open-ch]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const ch = btn.getAttribute('data-open-ch');
        const tab = btn.getAttribute('data-open-tab') || 'notes';
        global.ARApp.navigate('chapter', { chapterId: ch, tab });
      });
    });

    container.querySelectorAll('[data-send-doubt]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const qid = btn.getAttribute('data-send-doubt');
        const target = mistakes.find((m) => m.questionId === qid);
        if (!target) return;
        btn.disabled = true;
        btn.textContent = 'Sending...';
        try {
          await global.ARApi.sendStudentDoubt({
            chapterId: target.chapter,
            chapterTitle: chMap[target.chapter] || target.chapter,
            subjectName: subMap[target.subject] || target.subject,
            questionId: qid,
            questionText: target.question,
            note: `Mistake (${target.topic || 'Concept'}) samajhna hai`
          });
          btn.textContent = 'Doubt Sent ✓';
          global.ARApp.showToast('Doubt Parent Portal par bhej diya gaya hai!', 'success');
        } catch (err) {
          btn.disabled = false;
          btn.textContent = 'Ask Parent';
          global.ARApp.showToast(err.message || 'Could not send doubt.', 'warning');
        }
      });
    });

    container.querySelectorAll('[data-toggle-revised]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const qid = btn.getAttribute('data-toggle-revised');
        const target = mistakes.find((m) => m.questionId === qid);
        if (!target) return;
        await global.ARStorage.updateMistake(qid, { revised: !target.revised });
        global.ARApp.showToast(
          !target.revised ? 'Revision Completed me shift ho gaya ✓' : 'Pending Revision me wapas bheja gaya.',
          'success'
        );
        renderMistakeNotebook(container);
      });
    });

    container.querySelectorAll('[data-retry-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const qid = btn.getAttribute('data-retry-id');
        const target = mistakes.find((m) => m.questionId === qid);
        if (target) openRetryModal(target, () => renderMistakeNotebook(container));
      });
    });

    container.querySelectorAll('[data-ai-remedy]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const qid = btn.getAttribute('data-ai-remedy');
        const target = mistakes.find((m) => m.questionId === qid);
        if (!target) return;
        btn.disabled = true;
        btn.textContent = 'Analyzing & generating 10 Qs...';
        try {
          const res = await global.ARApi.aiRequest({
            action: 'mistake_remediation',
            questionId: qid,
            chapterId: target.chapter,
            mistakeSnapshot: target
          });
          const rem = res.remediation;
          await global.ARStorage.updateMistake(qid, {
            aiRemediation: {
              underlyingConcept: rem.underlyingConcept,
              simpleMistakeExplanation: rem.simpleMistakeExplanation,
              revisionNotes: rem.revisionNotes,
              recommendedTopic: rem.recommendedTopic,
              reassessmentQuestionIds: (rem.reassessmentQuestions || []).map((q) => q.id),
              generatedAt: Date.now()
            }
          });
          if (Array.isArray(rem.reassessmentQuestions) && rem.reassessmentQuestions.length > 0) {
            await global.ARStorage.mergeQuestions(rem.reassessmentQuestions);
          }
          openRemediationModal(target, rem, () => renderMistakeNotebook(container));
        } catch (err) {
          global.ARApp.showToast(err.message || 'AI remediation failed.', 'danger');
          btn.disabled = false;
          btn.textContent = 'AI Explain & 10 Qs';
        }
      });
    });
  }

  function openFlashcardRevisionModal(deck, subMap, chMap, onDone) {
    const esc = global.ARAnalytics.escapeHtml;
    let idx = 0;
    let revealed = false;
    let completedInDeck = 0;

    function drawCard(bodyEl) {
      if (idx >= deck.length) {
        bodyEl.innerHTML = `
          <div style="text-align:center;padding:16px 0;">
            <div class="badge badge-success">Flashcard Revision Complete ✓</div>
            <h3 style="margin:10px 0 4px;color:var(--navy-900);">${completedInDeck} / ${deck.length} Marked Completed</h3>
            <p class="small-note">Sabhi mastered questions ab <strong>Revision Completed</strong> tab mein dikhenge.</p>
          </div>
        `;
        if (typeof onDone === 'function') onDone();
        return;
      }

      const m = deck[idx];
      const srcTag = sourceLabelFor(m);
      const ansText = `${LETTERS[m.correctIndex]}. ${m.options?.[m.correctIndex] || ''}`;

      bodyEl.innerHTML = `
        <div class="row-wrap" style="justify-content:space-between;margin-bottom:10px;">
          <span class="small-note">Card ${idx + 1} of ${deck.length}</span>
          <div class="row-wrap" style="gap:6px;">
            <span class="badge ${srcTag.cls}">${esc(srcTag.text)}</span>
            <span class="badge badge-sky">${esc(chMap[m.chapter] || subMap[m.subject] || m.subject)}</span>
          </div>
        </div>
        <div class="card card-sky" style="margin-bottom:12px;">
          <h3 style="margin:0 0 8px;color:var(--navy-900);">${esc(m.question)}</h3>
          ${m.hindiMeaning ? `<div class="small-note"><strong>Hindi:</strong> ${esc(m.hindiMeaning)}</div>` : ''}
        </div>
        ${!revealed ? `
          <button type="button" class="btn btn-primary" style="width:100%;" id="fc-reveal-btn">Tap to Reveal Answer &amp; Explanation</button>
        ` : `
          <div class="card" style="border-left:4px solid #10b981;margin-bottom:12px;background:var(--success-bg);">
            <strong style="color:var(--success-text);">Answer: ${esc(ansText)}</strong>
            ${m.explanation ? `<p class="small-note" style="margin:6px 0 0;color:var(--navy-900);">${esc(m.explanation)}</p>` : ''}
          </div>
          <div class="row-wrap" style="justify-content:space-between;gap:8px;">
            <button type="button" class="btn btn-subtle btn-sm" id="fc-speak-btn">&#128266; Listen</button>
            <div class="row-wrap" style="gap:8px;">
              <button type="button" class="btn btn-secondary btn-sm" id="fc-again-btn">Keep Pending ↻</button>
              <button type="button" class="btn btn-success btn-sm" id="fc-gotit-btn">Got It (Completed) ✓</button>
            </div>
          </div>
        `}
      `;

      bodyEl.querySelector('#fc-reveal-btn')?.addEventListener('click', () => {
        revealed = true;
        drawCard(bodyEl);
      });
      bodyEl.querySelector('#fc-speak-btn')?.addEventListener('click', () => {
        global.ARSpeech?.speakBilingual(`${m.question}. Answer: ${ansText}`, m.explanation || '');
      });
      bodyEl.querySelector('#fc-again-btn')?.addEventListener('click', () => {
        revealed = false;
        idx++;
        drawCard(bodyEl);
      });
      bodyEl.querySelector('#fc-gotit-btn')?.addEventListener('click', async () => {
        await global.ARStorage.updateMistake(m.questionId, {
          incrementSuccess: true,
          revised: true
        });
        completedInDeck++;
        revealed = false;
        idx++;
        drawCard(bodyEl);
      });
    }

    const dlgBody = global.ARApp.openCustomDialog('Quick Flashcard Revision', '<div></div>', [
      { label: 'Close', className: 'btn btn-secondary', close: true }
    ]);
    drawCard(dlgBody);
  }

  function openRemediationModal(mistake, rem, onDone) {
    const esc = global.ARAnalytics.escapeHtml;
    const qs = Array.isArray(rem.reassessmentQuestions) ? rem.reassessmentQuestions : [];
    const html = `
      <div class="stack" style="gap:12px;">
        <div>
          <span class="badge badge-navy">Concept: ${esc(rem.underlyingConcept)}</span>
          <span class="badge badge-sky">Topic: ${esc(rem.recommendedTopic)}</span>
        </div>
        <p style="margin:0;">${esc(rem.simpleMistakeExplanation)}</p>
        ${Array.isArray(rem.revisionNotes) && rem.revisionNotes.length > 0 ? `
          <div style="background:var(--sky-50);padding:12px;border-radius:10px;">
            <strong class="small-note" style="color:var(--navy-900);">Quick Revision Notes:</strong>
            <ul class="concept-list" style="margin:6px 0 0;">
              ${rem.revisionNotes.map((n) => `<li>${esc(n)}</li>`).join('')}
            </ul>
          </div>
        ` : ''}
        <p class="small-note" style="margin:0;">
          Ready to prove mastery? Complete <strong>${qs.length} fresh questions</strong> on this concept (not repeating the original question).
        </p>
      </div>
    `;

    global.ARApp.openCustomDialog('AI Mistake Remediation', html, [
      { label: 'Later', className: 'btn btn-secondary', close: true },
      ...(qs.length > 0 ? [{ label: `Start ${qs.length} Fresh Reassessment Qs`, className: 'btn btn-primary', id: 'rem-start-qs' }] : [])
    ]);

    global.document.getElementById('rem-start-qs')?.addEventListener('click', async () => {
      global.ARApp.closeDialog();
      global.ARApp.navigate('practice', {
        customQuestions: qs,
        customTitle: `Reassessment: ${rem.underlyingConcept}`,
        onReassessComplete: async (passed) => {
          if (passed) {
            await global.ARStorage.updateMistake(mistake.questionId, {
              incrementSuccess: true,
              revised: true
            });
          }
          if (onDone) onDone();
        }
      });
    });
  }

  function openRetryModal(mistake, onDone) {
    const esc = global.ARAnalytics.escapeHtml;
    const bodyHtml = `
      <p style="font-weight:700;color:var(--navy-900);margin-top:0;">${esc(mistake.question)}</p>
      <div class="options-list" id="retry-options">
        ${(mistake.options || []).map((opt, idx) => `
          <button type="button" class="option-btn" data-retry-opt="${idx}">
            <span class="option-key">${LETTERS[idx]}</span>
            <span class="option-label">${esc(opt)}</span>
          </button>
        `).join('')}
      </div>
      <div id="retry-feedback" class="hidden" style="margin-top:14px;"></div>
    `;

    const dialogBody = global.ARApp.openCustomDialog('Retry Saved Mistake', bodyHtml, [
      { label: 'Close', className: 'btn btn-secondary', close: true }
    ]);

    dialogBody.querySelectorAll('[data-retry-opt]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const chosen = Number(btn.getAttribute('data-retry-opt'));
        const isCorrect = chosen === mistake.correctIndex;
        dialogBody.querySelectorAll('[data-retry-opt]').forEach((b, idx) => {
          b.disabled = true;
          if (idx === mistake.correctIndex) b.classList.add('is-correct');
          else if (idx === chosen) b.classList.add('is-wrong');
        });

        await global.ARStorage.recordAttempt({
          questionId: mistake.questionId,
          subject: mistake.subject,
          chapter: mistake.chapter,
          topic: mistake.topic,
          selectedIndex: chosen,
          correctIndex: mistake.correctIndex,
          isCorrect,
          mode: 'mistake_retry',
          timeSpentSec: 20,
          questionSnapshot: isCorrect ? null : mistake
        });

        if (isCorrect) {
          await global.ARStorage.updateMistake(mistake.questionId, {
            incrementSuccess: true,
            revisedSuccessCount: (mistake.revisedSuccessCount || 0) + 1,
            revised: true
          });
        }

        const fb = dialogBody.querySelector('#retry-feedback');
        fb.classList.remove('hidden');
        fb.innerHTML = `
          <div class="explanation-box ${isCorrect ? 'is-correct' : 'is-wrong'}">
            <strong>${isCorrect ? 'Sahi! Pending se hatke Revision Completed me move ho gaya ✓' : `Keep reviewing — correct option is ${LETTERS[mistake.correctIndex]}.`}</strong>
            <p style="margin:6px 0 0;">${esc(mistake.explanation)}</p>
          </div>
        `;
        if (typeof onDone === 'function') onDone();
      });
    });
  }

  global.ARMistakes = { renderMistakeNotebook };
})(window);
