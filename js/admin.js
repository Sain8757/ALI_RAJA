/* =========================================================
   ALI RAJA | admin.js
   Administrator & Question Bank Manager:
   - Add / Edit / Delete MCQs across all 10 independent sections
   - Validate & Import / Export JSON Question Banks
   - Edit Chapter Notes, Concepts, Official Syllabus Status &
     Verified PYQ Exam Importance (never assumed equal)
   - Configure Mock Exam Duration, Total Questions, Marking
   - Full Backup & Restore + Local Storage Safety Notice
   ========================================================= */

(function (global) {
  'use strict';

  let activeTab = 'questions';
  let qFilterSubject = 'all';
  let qSearch = '';

  async function renderAdminPanel(container) {
    const [settings, subjects, questions] = await Promise.all([
      global.ARStorage.getSettings(),
      global.ARStorage.getSubjects(),
      global.ARStorage.getQuestions()
    ]);

    const totalChapters = subjects.reduce((sum, s) => sum + (s.chapters || []).length, 0);

    container.innerHTML = `
      <div class="page-header">
        <div>
          <span class="badge badge-navy">Administrator Console</span>
          <h1 class="page-title" style="margin-top:6px;">Question Bank, Master Syllabus &amp; Exam Config</h1>
          <p class="page-subtitle">Manage MCQs across all ${subjects.length} independent sections (${totalChapters} chapters), verify exam weightage, and configure mock rules.</p>
        </div>
        <button type="button" class="btn btn-secondary btn-sm" id="adm-back-btn">&larr; Dashboard</button>
      </div>

      <div class="subject-tabs" role="tablist">
        <button type="button" class="filter-chip ${activeTab === 'questions' ? 'active' : ''}" data-adm-tab="questions">Questions (${questions.length})</button>
        <button type="button" class="filter-chip ${activeTab === 'chapters' ? 'active' : ''}" data-adm-tab="chapters">Sections &amp; Chapters (${totalChapters})</button>
        <button type="button" class="filter-chip ${activeTab === 'exam' ? 'active' : ''}" data-adm-tab="exam">Exam Settings</button>
        <button type="button" class="filter-chip ${activeTab === 'backup' ? 'active' : ''}" data-adm-tab="backup">Backup &amp; Restore</button>
      </div>

      <div id="adm-tab-body"></div>
    `;

    container.querySelector('#adm-back-btn').addEventListener('click', () => global.ARApp.navigate('dashboard'));
    container.querySelectorAll('[data-adm-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeTab = btn.getAttribute('data-adm-tab');
        renderAdminPanel(container);
      });
    });

    const body = container.querySelector('#adm-tab-body');
    if (activeTab === 'questions') renderQuestionsTab(body, container, subjects, questions);
    else if (activeTab === 'chapters') renderChaptersTab(body, container, subjects, questions);
    else if (activeTab === 'exam') renderExamConfigTab(body, container, settings);
    else renderBackupTab(body, container);
  }

  function renderQuestionsTab(body, rootContainer, subjects, questions) {
    const esc = global.ARAnalytics.escapeHtml;
    const subMap = Object.fromEntries(subjects.map((s) => [s.id, s.name]));
    const chMap = {};
    for (const s of subjects) {
      for (const c of (s.chapters || [])) chMap[c.id] = c.title;
    }

    const filtered = questions.filter((q) => {
      if (qFilterSubject !== 'all' && q.subject !== qFilterSubject) return false;
      if (qSearch) {
        const hay = `${q.id} ${q.question} ${q.topic} ${chMap[q.chapter] || ''}`.toLowerCase();
        if (!hay.includes(qSearch.toLowerCase())) return false;
      }
      return true;
    });

    body.innerHTML = `
      <div class="card card-compact" style="margin-bottom:16px;">
        <div class="row-wrap" style="justify-content:space-between;">
          <div class="row-wrap" style="flex:1;">
            <select id="adm-q-sub" class="select" style="max-width:250px;">
              <option value="all">All 10 Sections</option>
              ${subjects.map((s) => `<option value="${esc(s.id)}" ${qFilterSubject === s.id ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}
            </select>
            <input id="adm-q-search" type="search" class="input" style="max-width:280px;" placeholder="Search question, chapter, or topic..." value="${esc(qSearch)}">
          </div>
          <div class="row-wrap">
            <button type="button" class="btn btn-primary btn-sm" id="adm-add-q-btn">+ Add Question</button>
            <button type="button" class="btn btn-secondary btn-sm" id="adm-import-q-btn">Import JSON</button>
            <button type="button" class="btn btn-secondary btn-sm" id="adm-export-q-btn">Export JSON</button>
          </div>
        </div>
      </div>

      <div class="card">
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>ID</th>
                <th>Section / Chapter</th>
                <th>Difficulty</th>
                <th>Question</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              ${filtered.length === 0 ? `
                <tr><td colspan="5" style="text-align:center;padding:24px;">No questions match your filter.</td></tr>
              ` : filtered.slice(0, 150).map((q) => `
                <tr>
                  <td><code>${esc(q.id)}</code></td>
                  <td>
                    <strong>${esc(subMap[q.subject] || q.subject)}</strong><br>
                    <span class="small-note">${esc(chMap[q.chapter] || q.chapter)}</span>
                  </td>
                  <td><span class="badge badge-neutral">${esc(q.difficulty)}</span></td>
                  <td style="min-width:260px;">
                    ${esc(q.question.length > 95 ? q.question.slice(0, 95) + '...' : q.question)}
                    <div class="small-note">Source: ${esc(q.source || 'Sample')}</div>
                  </td>
                  <td style="white-space:nowrap;">
                    <button type="button" class="btn btn-secondary btn-sm" data-edit-q="${esc(q.id)}">Edit</button>
                    <button type="button" class="btn btn-danger btn-sm" data-del-q="${esc(q.id)}">Delete</button>
                  </td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
        ${filtered.length > 150 ? `<p class="small-note" style="margin-top:10px;">Showing first 150 of ${filtered.length} matching questions.</p>` : ''}
      </div>
    `;

    body.querySelector('#adm-q-sub').addEventListener('change', (e) => {
      qFilterSubject = e.target.value;
      renderQuestionsTab(body, rootContainer, subjects, questions);
    });
    body.querySelector('#adm-q-search').addEventListener('input', (e) => {
      qSearch = e.target.value;
      renderQuestionsTab(body, rootContainer, subjects, questions);
    });

    body.querySelector('#adm-add-q-btn').addEventListener('click', () => {
      openQuestionEditorModal(null, subjects, questions, () => renderAdminPanel(rootContainer));
    });

    body.querySelectorAll('[data-edit-q]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const q = questions.find((item) => item.id === btn.getAttribute('data-edit-q'));
        if (q) openQuestionEditorModal(q, subjects, questions, () => renderAdminPanel(rootContainer));
      });
    });

    body.querySelectorAll('[data-del-q]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const qid = btn.getAttribute('data-del-q');
        const ok = await global.ARApp.confirmDialog('Delete Question?', `Remove question "${qid}" from the question bank?`, 'Delete');
        if (!ok) return;
        const next = questions.filter((q) => q.id !== qid);
        await global.ARStorage.saveQuestions(next);
        global.ARApp.showToast('Question deleted.', 'success');
        renderAdminPanel(rootContainer);
      });
    });

    body.querySelector('#adm-export-q-btn').addEventListener('click', () => {
      const payload = {
        meta: { exportedAt: new Date().toISOString(), totalQuestions: questions.length },
        questions
      };
      downloadJson(payload, `ali-raja-questions-${global.ARStorage.todayKey()}.json`);
      global.ARApp.showToast('Question bank exported.', 'success');
    });

    body.querySelector('#adm-import-q-btn').addEventListener('click', () => {
      openJsonImportModal(subjects, questions, () => renderAdminPanel(rootContainer));
    });
  }

  function openQuestionEditorModal(existingQ, subjects, questions, onSaved) {
    const esc = global.ARAnalytics.escapeHtml;
    const isEdit = Boolean(existingQ);
    const defaultSub = existingQ ? existingQ.subject : subjects[0]?.id || 'math-old';

    function chaptersFor(subId) {
      return (subjects.find((s) => s.id === subId)?.chapters) || [];
    }

    const html = `
      <form id="q-edit-form" class="form-grid">
        <div class="form-field">
          <label class="form-label" for="qe-sub">Section</label>
          <select id="qe-sub" class="select" required>
            ${subjects.map((s) => `<option value="${esc(s.id)}" ${defaultSub === s.id ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}
          </select>
        </div>
        <div class="form-field">
          <label class="form-label" for="qe-ch">Chapter / Topic</label>
          <select id="qe-ch" class="select" required></select>
        </div>
        <div class="form-field">
          <label class="form-label" for="qe-topic">Sub-topic</label>
          <input id="qe-topic" class="input" required value="${esc(existingQ ? existingQ.topic : '')}" placeholder="e.g. Linear Equations">
        </div>
        <div class="form-field">
          <label class="form-label" for="qe-diff">Difficulty</label>
          <select id="qe-diff" class="select">
            ${['Easy', 'Moderate', 'Difficult'].map((d) => `<option value="${d}" ${(existingQ?.difficulty || 'Moderate') === d ? 'selected' : ''}>${d}</option>`).join('')}
          </select>
        </div>
        <div class="form-field form-field-full">
          <label class="form-label" for="qe-text">Question Text</label>
          <textarea id="qe-text" class="textarea" required placeholder="Enter the MCQ question...">${esc(existingQ ? existingQ.question : '')}</textarea>
        </div>
        ${[0, 1, 2, 3].map((i) => `
          <div class="form-field">
            <label class="form-label" for="qe-opt-${i}">Option ${['A', 'B', 'C', 'D'][i]}</label>
            <input id="qe-opt-${i}" class="input" required value="${esc(existingQ ? (existingQ.options[i] || '') : '')}">
          </div>
        `).join('')}
        <div class="form-field">
          <label class="form-label" for="qe-correct">Correct Option</label>
          <select id="qe-correct" class="select">
            ${[0, 1, 2, 3].map((i) => `<option value="${i}" ${(existingQ?.correctIndex ?? 0) === i ? 'selected' : ''}>Option ${['A', 'B', 'C', 'D'][i]}</option>`).join('')}
          </select>
        </div>
        <div class="form-field">
          <label class="form-label" for="qe-source">Source / Reference</label>
          <input id="qe-source" class="input" value="${esc(existingQ ? existingQ.source : 'Administrator Verified')}">
        </div>
        <div class="form-field form-field-full">
          <label class="form-label" for="qe-exp">Explanation</label>
          <textarea id="qe-exp" class="textarea" required placeholder="Simple step-by-step explanation for Ali Raja...">${esc(existingQ ? existingQ.explanation : '')}</textarea>
        </div>
      </form>
    `;

    const dialogBody = global.ARApp.openCustomDialog(
      isEdit ? `Edit Question (${existingQ.id})` : 'Add New Question',
      html,
      [
        { label: 'Cancel', className: 'btn btn-secondary', close: true },
        { label: isEdit ? 'Save Changes' : 'Add Question', className: 'btn btn-primary', id: 'qe-save-btn' }
      ]
    );

    const subSel = dialogBody.querySelector('#qe-sub');
    const chSel = dialogBody.querySelector('#qe-ch');
    function populateChapters() {
      const chs = chaptersFor(subSel.value);
      chSel.innerHTML = chs.map((c) => `
        <option value="${esc(c.id)}" ${existingQ && existingQ.chapter === c.id ? 'selected' : ''}>${esc(c.title)}</option>
      `).join('');
    }
    populateChapters();
    subSel.addEventListener('change', populateChapters);

    global.document.querySelector('#qe-save-btn').addEventListener('click', async () => {
      const raw = {
        id: existingQ ? existingQ.id : `${subSel.value}-adm-${Date.now().toString(36)}`,
        subject: subSel.value,
        chapter: chSel.value,
        topic: dialogBody.querySelector('#qe-topic').value,
        difficulty: dialogBody.querySelector('#qe-diff').value,
        question: dialogBody.querySelector('#qe-text').value,
        options: [0, 1, 2, 3].map((i) => dialogBody.querySelector(`#qe-opt-${i}`).value),
        correctIndex: Number(dialogBody.querySelector('#qe-correct').value),
        explanation: dialogBody.querySelector('#qe-exp').value,
        source: dialogBody.querySelector('#qe-source').value
      };

      const validSubs = new Set(subjects.map((s) => s.id));
      const validChs = new Set(subjects.flatMap((s) => (s.chapters || []).map((c) => c.id)));
      const check = global.ARStorage.validateQuestionObject(raw, validSubs, validChs);

      if (!check.valid) {
        global.ARApp.showToast(check.errors[0], 'danger');
        return;
      }

      const nextList = isEdit
        ? questions.map((item) => (item.id === existingQ.id ? check.question : item))
        : [check.question, ...questions];

      await global.ARStorage.saveQuestions(nextList);
      global.ARApp.closeDialog();
      global.ARApp.showToast(isEdit ? 'Question updated!' : 'Question added!', 'success');
      onSaved();
    });
  }

  function openJsonImportModal(subjects, existingQuestions, onDone) {
    const html = `
      <p class="small-note" style="margin-top:0;">
        Upload a <code>.json</code> file or paste JSON containing an array of questions (or <code>{ "questions": [...] }</code>). Every question is validated for 4 options, valid section/chapter IDs, and a valid answer before importing.
      </p>
      <div class="stack">
        <input id="imp-file" type="file" accept=".json,application/json" class="input">
        <textarea id="imp-text" class="textarea" placeholder='Paste JSON here...'></textarea>
        <label class="row-wrap" style="font-size:0.88rem;font-weight:600;">
          <input type="checkbox" id="imp-merge" checked>
          Preserve existing MCQs and merge/update by ID (recommended)
        </label>
        <label class="row-wrap" style="font-size:0.88rem;font-weight:600;">
          <input type="checkbox" id="imp-daily" checked>
          Include uploaded questions in today's Daily Challenge (resets today's challenge progress)
        </label>
        <div id="imp-status" class="small-note"></div>
      </div>
    `;

    const dialogBody = global.ARApp.openCustomDialog('Import Questions JSON', html, [
      { label: 'Cancel', className: 'btn btn-secondary', close: true },
      { label: 'Validate & Import', className: 'btn btn-primary', id: 'imp-run-btn' }
    ]);

    const fileInput = dialogBody.querySelector('#imp-file');
    const textArea = dialogBody.querySelector('#imp-text');
    const statusEl = dialogBody.querySelector('#imp-status');

    fileInput.addEventListener('change', async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      textArea.value = await file.text();
    });

    global.document.querySelector('#imp-run-btn').addEventListener('click', async () => {
      let parsed;
      try {
        parsed = JSON.parse(textArea.value.trim());
      } catch (_err) {
        statusEl.innerHTML = '<span style="color:var(--danger-text);font-weight:700;">Invalid JSON syntax. Please check commas and quotes.</span>';
        return;
      }

      const rawList = Array.isArray(parsed) ? parsed : (Array.isArray(parsed.questions) ? parsed.questions : null);
      if (!rawList) {
        statusEl.innerHTML = '<span style="color:var(--danger-text);font-weight:700;">JSON must be an array or an object with a "questions" array.</span>';
        return;
      }

      const validSubs = new Set(subjects.map((s) => s.id));
      const validChs = new Set(subjects.flatMap((s) => (s.chapters || []).map((c) => c.id)));
      const validated = [];
      const errors = [];

      rawList.forEach((raw, idx) => {
        const res = global.ARStorage.validateQuestionObject(raw, validSubs, validChs);
        if (res.valid) validated.push(res.question);
        else errors.push(`Item #${idx + 1}: ${res.errors.join(' ')}`);
      });

      if (errors.length > 0) {
        statusEl.innerHTML = `<div style="color:var(--danger-text);"><strong>Validation failed (${errors.length} error(s)):</strong><br>${global.ARAnalytics.escapeHtml(errors.slice(0, 4).join(' | '))}</div>`;
        return;
      }

      const mergeMode = dialogBody.querySelector('#imp-merge').checked;
      let finalQuestions;
      if (mergeMode) {
        const byId = new Map(existingQuestions.map((q) => [q.id, q]));
        for (const q of validated) byId.set(q.id, q);
        finalQuestions = Array.from(byId.values());
      } else {
        finalQuestions = validated;
      }

      await global.ARStorage.saveQuestions(finalQuestions);
      const dailyQuestionCount = validated.length > 0 && dialogBody.querySelector('#imp-daily').checked
        ? await global.ARDaily.setTodaysChallengeQuestions(validated)
        : 0;
      global.ARApp.closeDialog();
      const dailyNotice = dailyQuestionCount > 0
        ? ` ${dailyQuestionCount} added to today's Daily Challenge; today's challenge progress was reset.`
        : '';
      global.ARApp.showToast(`Imported ${validated.length} validated question(s)!${dailyNotice}`, 'success');
      onDone();
    });
  }

  function renderChaptersTab(body, rootContainer, subjects, questions) {
    const esc = global.ARAnalytics.escapeHtml;
    body.innerHTML = `
      <div class="notice-banner" style="margin-bottom:16px;">
        <div>
          <strong>Master Syllabus Preservation:</strong> All 10 sections and 110 exact chapters from the Meer Academic Press Entrance Guide 2027–28 are preserved independently. Set <em>Official Status</em> or <em>PYQ Exam Importance</em> only after checking official JMI 2027 notices and verified previous-year papers.
        </div>
      </div>

      <div class="stack">
        ${subjects.map((sub) => `
          <div class="card">
            <h2 class="section-heading">${esc(sub.name)} (${(sub.chapters || []).length} items)</h2>
            <div class="table-wrap">
              <table class="data-table">
                <thead>
                  <tr>
                    <th>Chapter / Topic</th>
                    <th>Official Syllabus</th>
                    <th>PYQ Exam Importance</th>
                    <th>MCQs</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  ${(sub.chapters || []).map((ch) => {
                    const count = questions.filter((q) => q.chapter === ch.id).length;
                    const verified = ch.syllabusStatus === 'verified_official';
                    return `
                      <tr>
                        <td>
                          <strong>${esc(ch.title)}</strong><br>
                          <span class="small-note">${esc(ch.bookCode || '')} • ID: <code>${esc(ch.id)}</code></span>
                        </td>
                        <td>
                          <button type="button" class="btn btn-sm ${verified ? 'btn-success' : 'btn-subtle'}" data-toggle-syl="${esc(ch.id)}">
                            ${verified ? 'Verified Official' : 'Reference Book'}
                          </button>
                        </td>
                        <td>
                          <select class="select" style="min-width:130px;" data-imp-sel="${esc(ch.id)}">
                            <option value="unverified" ${(ch.examImportance || 'unverified') === 'unverified' ? 'selected' : ''}>Unverified</option>
                            <option value="high" ${ch.examImportance === 'high' ? 'selected' : ''}>High (PYQ)</option>
                            <option value="moderate" ${ch.examImportance === 'moderate' ? 'selected' : ''}>Moderate (PYQ)</option>
                            <option value="low" ${ch.examImportance === 'low' ? 'selected' : ''}>Low (PYQ)</option>
                          </select>
                        </td>
                        <td>${count}</td>
                        <td>
                          <button type="button" class="btn btn-secondary btn-sm" data-edit-ch="${esc(ch.id)}">Edit Notes</button>
                        </td>
                      </tr>
                    `;
                  }).join('')}
                </tbody>
              </table>
            </div>
          </div>
        `).join('')}
      </div>
    `;

    body.querySelectorAll('[data-toggle-syl]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const chId = btn.getAttribute('data-toggle-syl');
        const nextSubjects = subjects.map((s) => ({
          ...s,
          chapters: (s.chapters || []).map((c) => c.id === chId ? {
            ...c,
            syllabusStatus: c.syllabusStatus === 'verified_official' ? 'reference_book' : 'verified_official'
          } : c)
        }));
        await global.ARStorage.saveSubjects(nextSubjects);
        global.ARApp.showToast('Syllabus status updated.', 'success');
        renderAdminPanel(rootContainer);
      });
    });

    body.querySelectorAll('[data-imp-sel]').forEach((sel) => {
      sel.addEventListener('change', async () => {
        const chId = sel.getAttribute('data-imp-sel');
        const val = sel.value;
        const nextSubjects = subjects.map((s) => ({
          ...s,
          chapters: (s.chapters || []).map((c) => c.id === chId ? { ...c, examImportance: val } : c)
        }));
        await global.ARStorage.saveSubjects(nextSubjects);
        global.ARApp.showToast('PYQ Exam Importance updated.', 'success');
      });
    });

    body.querySelectorAll('[data-edit-ch]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const chId = btn.getAttribute('data-edit-ch');
        let target = null;
        for (const s of subjects) {
          target = (s.chapters || []).find((c) => c.id === chId);
          if (target) break;
        }
        if (target) openChapterModal(target, subjects, () => renderAdminPanel(rootContainer));
      });
    });
  }

  function openChapterModal(existingCh, subjects, onDone) {
    const esc = global.ARAnalytics.escapeHtml;
    const html = `
      <div class="form-grid">
        <div class="form-field form-field-full">
          <div class="small-note">Chapter (Exact Reference Name): <strong>${esc(existingCh.title)}</strong></div>
        </div>
        <div class="form-field">
          <label class="form-label" for="ch-diff">Difficulty</label>
          <select id="ch-diff" class="select">
            ${['Easy', 'Moderate', 'Difficult'].map((d) => `<option value="${d}" ${(existingCh?.difficulty || 'Moderate') === d ? 'selected' : ''}>${d}</option>`).join('')}
          </select>
        </div>
        <div class="form-field">
          <label class="form-label" for="ch-imp">PYQ Exam Importance</label>
          <select id="ch-imp" class="select">
            <option value="unverified" ${(existingCh?.examImportance || 'unverified') === 'unverified' ? 'selected' : ''}>Unverified</option>
            <option value="high" ${existingCh?.examImportance === 'high' ? 'selected' : ''}>High (PYQ Verified)</option>
            <option value="moderate" ${existingCh?.examImportance === 'moderate' ? 'selected' : ''}>Moderate (PYQ Verified)</option>
            <option value="low" ${existingCh?.examImportance === 'low' ? 'selected' : ''}>Low (PYQ Verified)</option>
          </select>
        </div>
        <div class="form-field form-field-full">
          <label class="form-label" for="ch-notes">Chapter Study Notes</label>
          <textarea id="ch-notes" class="textarea">${esc(existingCh.notes || existingCh.introduction || '')}</textarea>
        </div>
        <div class="form-field form-field-full">
          <label class="form-label" for="ch-concepts">Important Concepts (one per line)</label>
          <textarea id="ch-concepts" class="textarea">${esc((existingCh.importantConcepts || []).join('\n'))}</textarea>
        </div>
      </div>
    `;

    const dialogBody = global.ARApp.openCustomDialog('Edit Chapter Notes & Concepts', html, [
      { label: 'Cancel', className: 'btn btn-secondary', close: true },
      { label: 'Save Chapter', className: 'btn btn-primary', id: 'ch-save-btn' }
    ]);

    global.document.querySelector('#ch-save-btn').addEventListener('click', async () => {
      const notes = dialogBody.querySelector('#ch-notes').value.trim();
      const concepts = dialogBody.querySelector('#ch-concepts').value
        .split('\n').map((l) => l.trim()).filter(Boolean);
      const diff = dialogBody.querySelector('#ch-diff').value;
      const imp = dialogBody.querySelector('#ch-imp').value;

      const nextSubjects = subjects.map((s) => ({
        ...s,
        chapters: (s.chapters || []).map((c) => c.id === existingCh.id ? {
          ...c,
          difficulty: diff,
          examImportance: imp,
          notes: notes || c.notes,
          importantConcepts: concepts.length ? concepts : c.importantConcepts
        } : c)
      }));

      await global.ARStorage.saveSubjects(nextSubjects);
      global.ARApp.closeDialog();
      global.ARApp.showToast('Chapter notes & concepts saved!', 'success');
      onDone();
    });
  }

  function renderExamConfigTab(body, rootContainer, settings) {
    const esc = global.ARAnalytics.escapeHtml;
    body.innerHTML = `
      <div class="card" style="max-width:720px;">
        <h2 class="section-heading">Mock Examination &amp; Study Goal Settings</h2>
        <form id="adm-exam-form" class="form-grid">
          <div class="form-field">
            <label class="form-label" for="cfg-name">Student Name</label>
            <input id="cfg-name" class="input" value="${esc(settings.studentName)}" required>
          </div>
          <div class="form-field">
            <label class="form-label" for="cfg-goal">Daily Question Goal</label>
            <input id="cfg-goal" type="number" min="5" max="200" class="input" value="${settings.dailyQuestionGoal}" required>
          </div>
          <div class="form-field">
            <label class="form-label" for="cfg-total-q">Mock Exam Total Questions</label>
            <input id="cfg-total-q" type="number" min="5" max="200" class="input" value="${settings.examTotalQuestions}" required>
          </div>
          <div class="form-field">
            <label class="form-label" for="cfg-duration">Mock Exam Duration (Minutes)</label>
            <input id="cfg-duration" type="number" min="5" max="240" class="input" value="${settings.examDurationMinutes}" required>
          </div>
          <div class="form-field">
            <label class="form-label" for="cfg-marks">Marks per Correct Answer</label>
            <input id="cfg-marks" type="number" step="0.5" min="1" max="10" class="input" value="${settings.marksPerQuestion}" required>
          </div>
          <div class="form-field">
            <label class="form-label" for="cfg-neg-val">Negative Marks per Wrong Answer</label>
            <input id="cfg-neg-val" type="number" step="0.25" min="0" max="5" class="input" value="${settings.negativeMarkValue}">
          </div>
          <div class="form-field form-field-full">
            <label class="row-wrap" style="font-weight:700;color:var(--navy-900);">
              <input type="checkbox" id="cfg-neg-enable" ${settings.negativeMarking ? 'checked' : ''}>
              Enable Negative Marking (Disabled by default until verified against official JMI rules)
            </label>
          </div>
          <div class="form-field form-field-full">
            <button type="submit" class="btn btn-primary">Save Examination Configuration</button>
          </div>
        </form>
      </div>
    `;

    body.querySelector('#adm-exam-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      await global.ARStorage.saveSettings({
        studentName: body.querySelector('#cfg-name').value.trim() || 'Ali Raja',
        dailyQuestionGoal: Number(body.querySelector('#cfg-goal').value) || 20,
        examTotalQuestions: Number(body.querySelector('#cfg-total-q').value) || 100,
        examDurationMinutes: Number(body.querySelector('#cfg-duration').value) || 120,
        marksPerQuestion: Number(body.querySelector('#cfg-marks').value) || 1,
        negativeMarking: body.querySelector('#cfg-neg-enable').checked,
        negativeMarkValue: Number(body.querySelector('#cfg-neg-val').value) || 0
      });
      global.ARApp.showToast('Configuration saved!', 'success');
      renderAdminPanel(rootContainer);
    });
  }

  function renderBackupTab(body, rootContainer) {
    body.innerHTML = `
      <div class="stack" style="max-width:760px;">
        <div class="notice-banner is-warning">
          <div>
            <strong>Important Local Storage Notice:</strong> All study progress, chapter notes, chapter test scores, mock reports, Mistake Notebook entries, and custom questions are stored locally on this device in IndexedDB. If browser storage is cleared, local progress can be lost. Export a full backup regularly!
          </div>
        </div>

        <div class="card">
          <h2 class="section-heading">Full Data Backup &amp; Restore</h2>
          <p class="small-note" style="margin-top:0;">Download a single JSON backup containing all 10 sections, 110 chapters, questions, chapter progress, tests, mocks, and mistakes.</p>
          <div class="row-wrap" style="margin-bottom:16px;">
            <button type="button" class="btn btn-primary" id="adm-backup-export">Download Full Backup (.json)</button>
          </div>

          <div class="form-field">
            <label class="form-label" for="adm-backup-file">Restore From Backup File</label>
            <input id="adm-backup-file" type="file" accept=".json,application/json" class="input">
          </div>
        </div>

        <div class="card">
          <h2 class="section-heading" style="color:var(--danger-text);">Reset Student Progress</h2>
          <p class="small-note" style="margin-top:0;">Clears practice history, chapter test scores, mock scores, streak, and Mistake Notebook while keeping all 110 chapters and questions intact.</p>
          <button type="button" class="btn btn-danger" id="adm-reset-progress">Clear Student Progress Only</button>
        </div>
      </div>
    `;

    body.querySelector('#adm-backup-export').addEventListener('click', async () => {
      const backup = await global.ARStorage.exportFullBackup();
      downloadJson(backup, `ali-raja-full-backup-${global.ARStorage.todayKey()}.json`);
      global.ARApp.showToast('Full backup downloaded!', 'success');
    });

    body.querySelector('#adm-backup-file').addEventListener('change', async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      try {
        const parsed = JSON.parse(await file.text());
        const ok = await global.ARApp.confirmDialog(
          'Restore Backup?',
          'Restoring this backup will replace current questions, chapters, and student progress on this device.',
          'Restore Now'
        );
        if (!ok) return;
        await global.ARStorage.importFullBackup(parsed);
        global.ARApp.showToast('Backup restored successfully!', 'success');
        renderAdminPanel(rootContainer);
      } catch (err) {
        global.ARApp.showToast(err.message || 'Could not restore backup file.', 'danger');
      }
    });

    body.querySelector('#adm-reset-progress').addEventListener('click', async () => {
      const ok = await global.ARApp.confirmDialog(
        'Reset Student Progress?',
        'This will erase mock scores, chapter tests, practice attempts, and the Mistake Notebook. Questions and chapters will NOT be deleted.',
        'Reset Progress'
      );
      if (!ok) return;
      await global.ARStorage.resetStudentProgress();
      global.ARApp.showToast('Student progress reset.', 'success');
      renderAdminPanel(rootContainer);
    });
  }

  function downloadJson(obj, filename) {
    const blob = new Blob([JSON.stringify(obj, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  global.ARAdmin = { renderAdminPanel };
})(window);
