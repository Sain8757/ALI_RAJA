/* =========================================================
   ALI RAJA | mistakes.js
   AI Revision and Mistake Notebook:
   - Saves original question, selected answer, correct answer
   - Weak-topic identification
   - AI remediation: underlying concept, simple explanation,
     revision notes, recommended topic, and 10 fresh reassessment Qs
   ========================================================= */

(function (global) {
  'use strict';

  const LETTERS = ['A', 'B', 'C', 'D'];
  let filterSubject = 'all';
  let filterChapter = 'all';
  let filterStatus = 'pending';

  async function renderMistakeNotebook(container) {
    const [subjects, mistakes] = await Promise.all([
      global.ARStorage.getSubjects(),
      global.ARStorage.getAllMistakes()
    ]);

    const esc = global.ARAnalytics.escapeHtml;
    const subMap = {};
    const chMap = {};
    for (const s of subjects) {
      subMap[s.id] = s.name;
      for (const c of (s.chapters || [])) chMap[c.id] = c.title;
    }

    const availableChapters = filterSubject === 'all'
      ? subjects.flatMap((s) => s.chapters || [])
      : (subjects.find((s) => s.id === filterSubject)?.chapters || []);

    const filtered = mistakes.filter((m) => {
      if (filterSubject !== 'all' && m.subject !== filterSubject) return false;
      if (filterChapter !== 'all' && m.chapter !== filterChapter) return false;
      if (filterStatus === 'pending' && m.revised) return false;
      if (filterStatus === 'revised' && !m.revised) return false;
      return true;
    });

    const pendingCount = mistakes.filter((m) => !m.revised).length;
    const revisedCount = mistakes.filter((m) => m.revised).length;

    // Identify weak topics from pending mistakes
    const topicCounts = {};
    for (const m of mistakes.filter((x) => !x.revised)) {
      const key = `${m.topic || 'Core Concept'} (${chMap[m.chapter] || m.chapter})`;
      topicCounts[key] = (topicCounts[key] || 0) + (m.wrongCount || 1);
    }
    const weakTopics = Object.entries(topicCounts).sort((a, b) => b[1] - a[1]).slice(0, 5);

    container.innerHTML = `
      <div class="page-header">
        <div>
          <h1 class="page-title">Revision &amp; Mistake Notebook</h1>
          <p class="page-subtitle">Understand why a mistake happened, revise the concept, and pass 10 fresh reassessment questions.</p>
        </div>
        <div class="row-wrap">
          <button type="button" class="btn btn-secondary btn-sm" id="mis-back-btn">&larr; Home</button>
          <button type="button" class="btn btn-primary btn-sm" id="mis-practice-all" ${filtered.length === 0 ? 'disabled' : ''}>
            Practice ${filtered.length} Listed
          </button>
        </div>
      </div>

      <div class="grid-3" style="margin-bottom:18px;">
        <div class="stat-tile">
          <div class="stat-label">Total Mistakes</div>
          <div class="stat-val">${mistakes.length}</div>
          <div class="stat-hint">Auto-saved across all tests</div>
        </div>
        <div class="stat-tile">
          <div class="stat-label">Needs Revision</div>
          <div class="stat-val" style="color:var(--warning-text);">${pendingCount}</div>
          <div class="stat-hint">Focus here first</div>
        </div>
        <div class="stat-tile">
          <div class="stat-label">Mastered</div>
          <div class="stat-val" style="color:var(--success-text);">${revisedCount}</div>
          <div class="stat-hint">Reassessed &amp; revised</div>
        </div>
      </div>

      ${weakTopics.length > 0 ? `
        <div class="card card-sky" style="margin-bottom:18px;">
          <h2 class="section-heading" style="margin-bottom:8px;">Identified Weak Topics</h2>
          <div class="row-wrap" style="gap:8px;">
            ${weakTopics.map(([label, cnt]) => `<span class="badge badge-warning">${esc(label)} • ${cnt} miss(es)</span>`).join('')}
          </div>
        </div>
      ` : ''}

      <div class="card card-compact" style="margin-bottom:18px;">
        <div class="form-grid" style="grid-template-columns:repeat(3, minmax(0, 1fr));">
          <div class="form-field">
            <label class="form-label" for="mis-sub-filter">Section</label>
            <select id="mis-sub-filter" class="select">
              <option value="all">All 10 Sections</option>
              ${subjects.map((s) => `<option value="${esc(s.id)}" ${filterSubject === s.id ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}
            </select>
          </div>
          <div class="form-field">
            <label class="form-label" for="mis-ch-filter">Chapter / Topic</label>
            <select id="mis-ch-filter" class="select">
              <option value="all">All Chapters</option>
              ${availableChapters.map((c) => `<option value="${esc(c.id)}" ${filterChapter === c.id ? 'selected' : ''}>${esc(c.title)}</option>`).join('')}
            </select>
          </div>
          <div class="form-field">
            <label class="form-label" for="mis-status-filter">Status</label>
            <select id="mis-status-filter" class="select">
              <option value="pending" ${filterStatus === 'pending' ? 'selected' : ''}>Pending (${pendingCount})</option>
              <option value="revised" ${filterStatus === 'revised' ? 'selected' : ''}>Revised (${revisedCount})</option>
              <option value="all" ${filterStatus === 'all' ? 'selected' : ''}>All (${mistakes.length})</option>
            </select>
          </div>
        </div>
      </div>

      ${filtered.length === 0 ? `
        <div class="card empty-state">
          <h3>${mistakes.length === 0 ? 'No Mistakes Saved Yet!' : 'No Mistakes Match These Filters'}</h3>
          <p class="small-note">Whenever you miss a question in Practice, Daily Exams, Chapter Tests, or Mocks, it appears here automatically.</p>
        </div>
      ` : `
        <div class="stack">
          ${filtered.map((m) => `
            <article class="card">
              <div class="row-wrap" style="justify-content:space-between;margin-bottom:10px;">
                <div class="row-wrap" style="gap:6px;">
                  <span class="badge badge-navy">${esc(subMap[m.subject] || m.subject)}</span>
                  <span class="badge badge-sky">${esc(chMap[m.chapter] || m.chapter)}</span>
                  <span class="badge ${m.revised ? 'badge-success' : 'badge-warning'}">${m.revised ? 'Mastered' : `Missed ${m.wrongCount || 1}x`}</span>
                </div>
                <span class="small-note">${esc(m.lastAttemptDate || '')}</span>
              </div>

              <h3 style="margin:4px 0 10px;font-size:1.05rem;color:var(--navy-900);">${esc(m.question)}</h3>

              <div class="grid-2" style="gap:10px;margin-bottom:10px;">
                <div class="notice-banner is-warning" style="padding:10px 12px;">
                  <div>
                    <strong>Your Answer:</strong><br>
                    <span>${m.lastSelectedIndex !== undefined && m.options?.[m.lastSelectedIndex] ? `${LETTERS[m.lastSelectedIndex]}. ${esc(m.options[m.lastSelectedIndex])}` : '—'}</span>
                  </div>
                </div>
                <div class="notice-banner" style="padding:10px 12px;background:var(--success-bg);border-color:var(--success-border);color:var(--success-text);">
                  <div>
                    <strong>Correct Answer:</strong><br>
                    <span>${LETTERS[m.correctIndex]}. ${esc(m.options?.[m.correctIndex] || '')}</span>
                  </div>
                </div>
              </div>

              <div class="small-note" style="background:var(--bg-subtle);padding:11px 13px;border-radius:var(--radius-sm);margin-bottom:12px;">
                <strong>Explanation:</strong> ${esc(m.explanation)}
              </div>

              ${m.aiRemediation ? `
                <div class="card card-compact card-sky" style="margin-bottom:12px;">
                  <div class="small-note" style="font-weight:800;color:var(--navy-900);">AI Concept Diagnosis: ${esc(m.aiRemediation.underlyingConcept)}</div>
                  <p class="small-note" style="margin:4px 0;">${esc(m.aiRemediation.simpleMistakeExplanation)}</p>
                  <div class="small-note"><strong>Recommended Topic:</strong> ${esc(m.aiRemediation.recommendedTopic)}</div>
                </div>
              ` : ''}

              <div class="row-wrap" style="justify-content:space-between;">
                <span class="small-note">Reassessed passes: <strong>${m.revisedSuccessCount || 0}</strong></span>
                <div class="row-wrap" style="gap:6px;">
                  <button type="button" class="btn btn-subtle btn-sm" data-open-ch="${esc(m.chapter)}">Chapter</button>
                  <button type="button" class="btn btn-secondary btn-sm" data-send-doubt="${esc(m.questionId)}" ${!navigator.onLine ? 'disabled' : ''}>Ask Parent</button>
                  <button type="button" class="btn btn-sky btn-sm" data-ai-remedy="${esc(m.questionId)}" ${!navigator.onLine ? 'disabled' : ''}>
                    ${navigator.onLine ? 'AI Explain &amp; 10 Fresh Qs' : 'Offline (AI Needs Internet)'}
                  </button>
                  <button type="button" class="btn btn-primary btn-sm" data-retry-id="${esc(m.questionId)}">Retry</button>
                  <button type="button" class="btn btn-secondary btn-sm" data-toggle-revised="${esc(m.questionId)}">
                    ${m.revised ? 'Unmark' : 'Mark Revised'}
                  </button>
                </div>
              </div>
            </article>
          `).join('')}
        </div>
      `}
    `;

    container.querySelector('#mis-back-btn').addEventListener('click', () => global.ARApp.navigate('dashboard'));
    container.querySelector('#mis-sub-filter').addEventListener('change', (e) => {
      filterSubject = e.target.value;
      filterChapter = 'all';
      renderMistakeNotebook(container);
    });
    container.querySelector('#mis-ch-filter').addEventListener('change', (e) => {
      filterChapter = e.target.value;
      renderMistakeNotebook(container);
    });
    container.querySelector('#mis-status-filter').addEventListener('change', (e) => {
      filterStatus = e.target.value;
      renderMistakeNotebook(container);
    });

    container.querySelector('#mis-practice-all').addEventListener('click', () => {
      const asQuestions = filtered.map((m) => ({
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
      global.ARApp.navigate('practice', { customQuestions: asQuestions, customTitle: 'Mistake Revision' });
    });

    container.querySelectorAll('[data-open-ch]').forEach((btn) => {
      btn.addEventListener('click', () => global.ARApp.navigate('chapter', { chapterId: btn.getAttribute('data-open-ch'), tab: 'notes' }));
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
        global.ARApp.showToast(!target.revised ? 'Marked as revised!' : 'Moved back to pending.', 'success');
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
          btn.textContent = 'AI Explain & 10 Fresh Qs';
        }
      });
    });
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
      await global.ARStorage.updateMistake(mistake.questionId, {
        revisedSuccessCount: (mistake.revisedSuccessCount || 0) + 1
      });
      global.ARApp.navigate('practice', {
        customQuestions: qs,
        customTitle: `Reassessment: ${rem.underlyingConcept}`,
        onReassessComplete: async (passed) => {
          if (passed) {
            await global.ARStorage.updateMistake(mistake.questionId, { revised: true });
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
        ${mistake.options.map((opt, idx) => `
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
            revisedSuccessCount: (mistake.revisedSuccessCount || 0) + 1,
            revised: true
          });
        }

        const fb = dialogBody.querySelector('#retry-feedback');
        fb.classList.remove('hidden');
        fb.innerHTML = `
          <div class="explanation-box ${isCorrect ? 'is-correct' : 'is-wrong'}">
            <strong>${isCorrect ? 'Great job! Marked as revised.' : `Keep reviewing — correct option is ${LETTERS[mistake.correctIndex]}.`}</strong>
            <p style="margin:6px 0 0;">${esc(mistake.explanation)}</p>
          </div>
        `;
        if (typeof onDone === 'function') onDone();
      });
    });
  }

  global.ARMistakes = { renderMistakeNotebook };
})(window);
