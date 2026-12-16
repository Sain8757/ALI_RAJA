/* =========================================================
   ALI RAJA | studybuddy.js
   AI Study Buddy (Gemini-powered, syllabus-focused):
   - Quick Actions: Explain Chapter, Easy Hindi, Example,
     Ask Me Questions, Explain Wrong Answer, Revision Notes
   - Offline-aware: Clearly states internet is required
   ========================================================= */

(function (global) {
  'use strict';

  function openStudyBuddy(options = {}) {
    const esc = global.ARAnalytics.escapeHtml;
    const chapter = options.chapter || null;
    const mistakeContext = options.mistakeContext || null;

    const contextTitle = chapter
      ? `Topic: ${chapter.title}`
      : (mistakeContext ? 'Doubt: Wrong Answer Help' : 'JMI Class 9 Syllabus Buddy');

    const bodyHtml = `
      <div class="stack" style="gap:12px;">
        <div class="row-wrap" style="justify-content:space-between;">
          <span class="badge badge-sky">${esc(contextTitle)}</span>
          <span class="small-note">${navigator.onLine ? 'Online • Gemini AI Ready' : 'Offline • Internet required for new AI responses'}</span>
        </div>

        ${!navigator.onLine ? `
          <div class="notice-banner is-warning">
            <span class="small-note">You are currently offline. New AI Study Buddy responses require an internet connection. Your downloaded AI Notes and offline tests remain available!</span>
          </div>
        ` : ''}

        <div class="row-wrap" style="gap:6px;">
          <button type="button" class="filter-chip" data-sb-act="explain_chapter" ${!navigator.onLine ? 'disabled' : ''}>Explain this chapter</button>
          <button type="button" class="filter-chip" data-sb-act="explain_hindi" ${!navigator.onLine ? 'disabled' : ''}>Explain in easy Hindi</button>
          <button type="button" class="filter-chip" data-sb-act="give_example" ${!navigator.onLine ? 'disabled' : ''}>Give me an example</button>
          <button type="button" class="filter-chip" data-sb-act="ask_questions" ${!navigator.onLine ? 'disabled' : ''}>Ask me questions</button>
          ${mistakeContext ? `<button type="button" class="filter-chip" data-sb-act="explain_wrong_answer" ${!navigator.onLine ? 'disabled' : ''}>Explain my wrong answer</button>` : ''}
          <button type="button" class="filter-chip" data-sb-act="revision_notes" ${!navigator.onLine ? 'disabled' : ''}>Give me revision notes</button>
        </div>

        <div id="sb-chat-log" class="sb-chat-log">
          <div class="sb-msg is-ai">
            Assalamu Alaikum Ali! Ask me anything from your NCERT &amp; JMI Class 9 syllabus, or tap any quick button above.
          </div>
        </div>

        <form id="sb-form" class="row-wrap" style="gap:8px;flex-wrap:nowrap;">
          <input id="sb-input" type="text" class="input" placeholder="${navigator.onLine ? 'Ask your doubt here...' : 'Connect to internet to ask Gemini...'}" ${!navigator.onLine ? 'disabled' : ''} required>
          <button type="submit" class="btn btn-primary" id="sb-send-btn" ${!navigator.onLine ? 'disabled' : ''}>Ask</button>
        </form>
      </div>
    `;

    const dlgBody = global.ARApp.openCustomDialog('AI Study Buddy', bodyHtml, [
      { label: 'Close', className: 'btn btn-secondary', close: true }
    ]);

    const logEl = dlgBody.querySelector('#sb-chat-log');
    const inputEl = dlgBody.querySelector('#sb-input');

    async function sendPrompt(buddyAction, messageText) {
      if (!navigator.onLine) {
        global.ARApp.showToast('Internet is required for new Gemini responses.', 'warning');
        return;
      }
      const userLabel = messageText || buddyAction.replace(/_/g, ' ');
      const uDiv = document.createElement('div');
      uDiv.className = 'sb-msg is-user';
      uDiv.textContent = userLabel;
      logEl.appendChild(uDiv);

      const loadingDiv = document.createElement('div');
      loadingDiv.className = 'sb-msg is-ai';
      loadingDiv.textContent = 'Thinking...';
      logEl.appendChild(loadingDiv);
      logEl.scrollTop = logEl.scrollHeight;

      try {
        const res = await global.ARApi.aiRequest({
          action: 'study_buddy',
          chapterId: chapter ? chapter.id : null,
          buddyAction,
          message: messageText,
          mistakeContext
        });
        loadingDiv.innerHTML = formatBuddyText(res.reply || '');
      } catch (err) {
        loadingDiv.textContent = err.message || 'Could not reach AI Study Buddy.';
      }
      logEl.scrollTop = logEl.scrollHeight;
    }

    dlgBody.querySelectorAll('[data-sb-act]').forEach((btn) => {
      btn.addEventListener('click', () => {
        sendPrompt(btn.getAttribute('data-sb-act'), btn.textContent.trim());
      });
    });

    dlgBody.querySelector('#sb-form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const txt = inputEl.value.trim();
      if (!txt) return;
      inputEl.value = '';
      sendPrompt('custom', txt);
    });

    if (options.initialPrompt && navigator.onLine) {
      sendPrompt('custom', String(options.initialPrompt).trim());
    }
  }

  function formatBuddyText(raw) {
    const esc = global.ARAnalytics.escapeHtml(raw);
    return esc
      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
      .replace(/\n\n/g, '<br><br>')
      .replace(/\n/g, '<br>');
  }

  global.ARStudyBuddy = { openStudyBuddy };
})(window);
