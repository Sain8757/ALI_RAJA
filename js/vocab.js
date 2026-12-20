/* =========================================================
   ALI RAJA | vocab.js
   Chapter Vocabulary Builder & Global Glossary:
   - English Word, English Meaning, Hindi Meaning, Easy Hindi Definition,
     Example Sentence, Pronunciation
   - Word of the Day, Save Word, Favourites, Search, Daily Vocab Test
   - Tappable difficult-word highlighting & popup in Notes
   ========================================================= */

(function (global) {
  'use strict';

  function getUserId() {
    return global.ARAuth?.getCurrentUser()?.userId || 'ali.raja';
  }

  function isFlagged(word, field) {
    const uid = getUserId();
    return Array.isArray(word[field]) && word[field].includes(uid);
  }

  function pickWordsOfDay(allWords, count = 5) {
    if (!Array.isArray(allWords) || allWords.length === 0) return [];
    const today = global.ARStorage.todayKey();
    let hash = 0;
    for (let i = 0; i < today.length; i++) hash = (hash * 31 + today.charCodeAt(i)) >>> 0;
    const out = [];
    const used = new Set();
    const limit = Math.min(count, allWords.length);
    for (let step = 0; out.length < limit && step < allWords.length * 2; step++) {
      const idx = (hash + step * 7) % allWords.length;
      const item = allWords[idx];
      if (!item || used.has(item.wordId || item.word)) continue;
      used.add(item.wordId || item.word);
      out.push(item);
    }
    return out;
  }

  function pickWordOfDay(allWords) {
    return pickWordsOfDay(allWords, 1)[0] || null;
  }

  function isWordEnriched(word) {
    return Boolean(
      word &&
      Array.isArray(word.meanings) && word.meanings.length >= 4 &&
      Array.isArray(word.synonyms) && word.synonyms.length >= 3 &&
      Array.isArray(word.antonyms) && word.antonyms.length >= 3 &&
      String(word.ncertLine || '').trim()
    );
  }

  function renderLexicalDetailsHtml(word, esc) {
    const meanings = Array.isArray(word.meanings) ? word.meanings.filter(Boolean).slice(0, 4) : [];
    const synonyms = Array.isArray(word.synonyms) ? word.synonyms.filter(Boolean).slice(0, 3) : [];
    const antonyms = Array.isArray(word.antonyms) ? word.antonyms.filter(Boolean).slice(0, 3) : [];

    return `
      <div class="vocab-details-stack">
        ${meanings.length > 0 ? `
          <div class="vocab-meanings-box">
            <div class="small-note" style="font-weight:700;color:var(--navy-900);margin-bottom:4px;">4 Meanings</div>
            <ol class="vocab-meanings-list">
              ${meanings.map((m) => `<li>${esc(m)}</li>`).join('')}
            </ol>
          </div>
        ` : ''}
        ${(synonyms.length > 0 || antonyms.length > 0) ? `
          <div class="vocab-syn-ant-grid">
            ${synonyms.length > 0 ? `
              <div class="vocab-pill-group">
                <span class="small-note" style="font-weight:700;color:var(--success-text);">Synonyms (3):</span>
                <div class="row-wrap" style="gap:5px;margin-top:4px;">
                  ${synonyms.map((s) => `<span class="badge badge-success">${esc(s)}</span>`).join('')}
                </div>
              </div>
            ` : ''}
            ${antonyms.length > 0 ? `
              <div class="vocab-pill-group">
                <span class="small-note" style="font-weight:700;color:var(--danger-text);">Antonyms (3):</span>
                <div class="row-wrap" style="gap:5px;margin-top:4px;">
                  ${antonyms.map((a) => `<span class="badge badge-danger">${esc(a)}</span>`).join('')}
                </div>
              </div>
            ` : ''}
          </div>
        ` : ''}
        ${word.ncertLine ? `
          <div class="vocab-ncert-line">
            <span class="small-note" style="font-weight:700;color:var(--navy-900);">NCERT Line:</span>
            <span>"${esc(word.ncertLine)}"</span>
          </div>
        ` : ''}
      </div>
    `;
  }

  function renderWordCard(word, esc, opts = {}) {
    const saved = isFlagged(word, 'savedByUsers');
    const fav = isFlagged(word, 'favouriteByUsers');
    const mastered = isFlagged(word, 'masteredByUsers');
    const expanded = Boolean(opts.expanded);

    return `
      <article class="card card-compact vocab-card vocab-acc-card ${expanded ? 'is-expanded' : ''}" data-word-id="${esc(word.wordId)}">
        <div class="vocab-acc-header">
          <button type="button" class="vocab-acc-trigger" data-vocab-expand="${esc(word.wordId)}" aria-expanded="${expanded ? 'true' : 'false'}">
            <span class="vocab-acc-chevron" aria-hidden="true">&#9662;</span>
            <div style="min-width:0;flex:1;display:flex;align-items:baseline;gap:6px;flex-wrap:wrap;">
              ${Number(opts.indexNum) > 0 ? `<span class="badge badge-neutral" style="font-size:0.74rem;padding:2px 7px;">${Number(opts.indexNum)}.</span>` : ''}
              <strong style="font-size:1.02rem;color:var(--navy-900);">${esc(word.word)}</strong>
              ${word.pronunciation ? `<span class="small-note">/${esc(word.pronunciation)}/</span>` : ''}
            </div>
          </button>
          <div class="row-wrap" style="gap:5px;">
            <button type="button" class="btn btn-sm btn-subtle" data-vocab-speak="${esc(word.wordId)}" title="Listen pronunciation">
              &#128266;
            </button>
            <button type="button" class="btn btn-sm ${saved ? 'btn-primary' : 'btn-subtle'}" data-vocab-act="toggle_save" data-vocab-id="${esc(word.wordId)}">
              ${saved ? '✓ Saved' : 'Save'}
            </button>
            <button type="button" class="btn btn-sm ${mastered ? 'btn-success' : 'btn-subtle'}" data-vocab-act="mark_mastered" data-vocab-id="${esc(word.wordId)}">
              ${mastered ? 'Mastered' : 'Got It'}
            </button>
          </div>
        </div>
        ${expanded ? `
          <div class="vocab-acc-body">
            <div class="row-wrap" style="justify-content:space-between;align-items:center;margin-bottom:6px;gap:6px;">
              <div style="font-size:0.92rem;color:var(--navy-800);font-weight:700;">
                Hindi: ${esc(word.hindiMeaning || '—')}
                ${word.hindiDefinition ? `— <span class="small-note" style="font-weight:500;">${esc(word.hindiDefinition)}</span>` : ''}
              </div>
              <button type="button" class="btn btn-sm ${fav ? 'btn-warning' : 'btn-subtle'}" data-vocab-act="toggle_favourite" data-vocab-id="${esc(word.wordId)}">
                ${fav ? '★ Fav' : '☆ Fav'}
              </button>
            </div>
            ${word.englishMeaning ? `
              <div style="font-size:0.9rem;color:var(--text-primary);margin-bottom:8px;">
                <strong>English:</strong> ${esc(word.englishMeaning)}
              </div>
            ` : ''}
            ${renderLexicalDetailsHtml(word, esc)}
            ${(word.exampleSentence || word.hindiExample) ? `
              <div class="small-note" style="font-style:italic;margin-top:8px;">
                <strong>Example:</strong> ${esc(word.exampleSentence || '')}
                ${word.hindiExample ? `<div style="font-style:normal;color:var(--teal-700);font-weight:600;margin-top:2px;">${esc(word.hindiExample)}</div>` : ''}
              </div>
            ` : ''}
          </div>
        ` : ''}
      </article>
    `;
  }

  function openWordPopup(word) {
    if (!word) return;
    const esc = global.ARAnalytics.escapeHtml;
    const saved = isFlagged(word, 'savedByUsers');
    const bodyHtml = `
      <div class="stack" style="gap:10px;">
        <div>
          <span class="badge badge-sky">${word.pronunciation ? '/' + esc(word.pronunciation) + '/' : 'Glossary Word'}</span>
        </div>
        <div>
          <div class="small-note" style="font-weight:700;">English Definition</div>
          <div>${esc(word.englishMeaning)}</div>
        </div>
        <div style="background:var(--sky-50);padding:10px 12px;border-radius:10px;border:1px solid var(--border-sky);">
          <div class="small-note" style="font-weight:700;color:var(--navy-900);">Hindi Meaning &amp; Easy Definition</div>
          <div><strong>${esc(word.hindiMeaning)}</strong></div>
          ${word.hindiDefinition ? `<div class="small-note" style="margin-top:4px;">${esc(word.hindiDefinition)}</div>` : ''}
        </div>
        ${renderLexicalDetailsHtml(word, esc)}
        ${word.exampleSentence ? `
          <div>
            <div class="small-note" style="font-weight:700;">Example</div>
            <div style="font-style:italic;">"${esc(word.exampleSentence)}"</div>
          </div>
        ` : ''}
      </div>
    `;

    const dlgBody = global.ARApp.openCustomDialog(word.word, bodyHtml, [
      { label: '🔊 Listen', className: 'btn btn-subtle', id: 'vpop-speak-btn' },
      { label: saved ? 'Saved ✓' : 'Save Word', className: 'btn btn-primary', id: 'vpop-save-btn' },
      { label: 'Close', className: 'btn btn-secondary', close: true }
    ]);

    global.document.getElementById('vpop-speak-btn')?.addEventListener('click', () => {
      global.ARSpeech?.speakBilingual(
        `${word.word}. ${word.englishMeaning || ''}`,
        `${word.hindiMeaning || ''}. ${word.hindiDefinition || ''}`
      );
    });

    global.document.getElementById('vpop-save-btn')?.addEventListener('click', async () => {
      await toggleWordFlag(word.wordId, 'toggle_save');
      global.ARApp.closeDialog();
      global.ARApp.showToast(`Updated saved word "${word.word}".`, 'success');
    });
    return dlgBody;
  }

  async function toggleWordFlag(wordId, action) {
    const all = await global.ARStorage.getAllVocabulary();
    const target = all.find((w) => w.wordId === wordId);
    if (!target) return null;
    const uid = getUserId();
    const field = action === 'toggle_save' ? 'savedByUsers' : (action === 'toggle_favourite' ? 'favouriteByUsers' : 'masteredByUsers');
    const arr = Array.isArray(target[field]) ? [...target[field]] : [];
    const idx = arr.indexOf(uid);
    const active = idx < 0;
    if (idx >= 0) arr.splice(idx, 1);
    else arr.push(uid);
    target[field] = arr;
    await global.ARStorage.saveVocabularyList([target]);

    if (!String(wordId || '').startsWith('dict_')) {
      if (global.ARStorage.syncVocabularyFlag) {
        await global.ARStorage.syncVocabularyFlag(wordId, action, active, field);
      } else if (navigator.onLine && global.ARApi?.getCsrfToken() && global.ARAuth?.isStudent()) {
        global.ARApi.updateVocabularyFlag(wordId, action).catch(() => {});
      }
    }
    return target;
  }

  /**
   * Highlight glossary words inside plain text safely so tapping them opens the meaning popup.
   */
  function linkifyText(text, glossaryWords) {
    const esc = global.ARAnalytics.escapeHtml;
    const safe = esc(text || '');
    if (!Array.isArray(glossaryWords) || glossaryWords.length === 0) return safe;

    const cleanWords = glossaryWords
      .filter((w) => w && w.word && w.word.length >= 3)
      .sort((a, b) => b.word.length - a.word.length)
      .slice(0, 20);

    if (cleanWords.length === 0) return safe;
    const map = new Map(cleanWords.map((w) => [w.word.toLowerCase(), w]));
    const escapedTerms = cleanWords.map((w) => w.word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    const regex = new RegExp(`\\b(${escapedTerms.join('|')})\\b`, 'gi');

    return safe.replace(regex, (match) => {
      const entry = map.get(match.toLowerCase());
      if (!entry) return match;
      return `<button type="button" class="glossary-term-btn" data-glossary-word="${esc(entry.wordId)}">${match}</button>`;
    });
  }

  function bindGlossaryTaps(rootEl, glossaryWords) {
    const map = new Map((glossaryWords || []).map((w) => [w.wordId, w]));
    rootEl.querySelectorAll('[data-glossary-word]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const word = map.get(btn.getAttribute('data-glossary-word'));
        if (word) openWordPopup(word);
      });
    });
  }

  async function renderChapterVocabTab(panel, rootContainer, chapter, chState, onRefresh) {
    const esc = global.ARAnalytics.escapeHtml;
    const [words, settings] = await Promise.all([
      global.ARStorage.getAllVocabulary(chapter.id),
      global.ARStorage.getSettings()
    ]);
    const secPerWord = Math.max(0, Number(settings?.vocabSecPerWord ?? 60));
    let searchTerm = '';
    let filterMode = 'all';
    let activeLetter = 'all';
    const expandedIds = new Set();
    let vocabTimerCtrl = null;

    function draw() {
      const enrichedCount = words.filter(isWordEnriched).length;
      const needsUpgrade = words.length < 25 || enrichedCount < 25;
      const indexMap = new Map();
      const letterCounts = new Map();
      words.forEach((w, idx) => {
        indexMap.set(w.wordId, idx + 1);
        const firstCh = String(w.word || '').trim().charAt(0).toUpperCase();
        if (/^[A-Z]$/.test(firstCh)) {
          letterCounts.set(firstCh, (letterCounts.get(firstCh) || 0) + 1);
        }
      });
      const availableLetters = [...letterCounts.keys()].sort();
      if (activeLetter !== 'all' && !letterCounts.has(activeLetter)) {
        activeLetter = 'all';
      }

      const visible = words.filter((w) => {
        if (filterMode === 'saved' && !isFlagged(w, 'savedByUsers')) return false;
        if (filterMode === 'fav' && !isFlagged(w, 'favouriteByUsers')) return false;
        if (filterMode === 'pending' && isFlagged(w, 'masteredByUsers')) return false;
        if (filterMode === 'mastered' && !isFlagged(w, 'masteredByUsers')) return false;
        if (activeLetter !== 'all') {
          const firstCh = String(w.word || '').trim().charAt(0).toUpperCase();
          if (firstCh !== activeLetter) return false;
        }
        if (searchTerm) {
          const hay = `${w.word} ${w.englishMeaning} ${w.hindiMeaning} ${(w.meanings || []).join(' ')} ${(w.synonyms || []).join(' ')} ${(w.antonyms || []).join(' ')} ${w.ncertLine || ''}`.toLowerCase();
          if (!hay.includes(searchTerm.toLowerCase())) return false;
        }
        return true;
      });
      const allExpanded = visible.length > 0 && visible.every((w) => expandedIds.has(w.wordId));
      const vocabReqSec = words.length > 0 ? words.length * secPerWord : 0;

      const hasNcertPdf = Boolean(chapter.ncertPdf && chapter.ncertPdf.uploadId);

      panel.innerHTML = `
        <div class="stack">
          ${!hasNcertPdf && words.length === 0 ? `
            <div class="notice-banner is-warning">
              <div>
                <strong>NCERT Book PDF Upload Nahi Hai:</strong> Is chapter ki Vocabulary generate karne ke liye pehle Parent Portal se NCERT Book PDF (ya Claude JSON Vocab) upload karein.
              </div>
            </div>
          ` : ''}
          <div class="card card-sky">
            <div class="row-wrap" style="justify-content:space-between;margin-bottom:10px;">
              <div>
                <h2 class="section-heading" style="margin:0;">Vocabulary Builder (${words.length} Words)</h2>
                <p class="small-note" style="margin:4px 0 0;">Includes 4 meanings, Hindi definition, 3 synonyms, 3 antonyms &amp; NCERT line per word.</p>
              </div>
              <div class="row-wrap" style="gap:8px;">
                <span class="badge ${words.length >= 25 && enrichedCount >= 25 ? 'badge-success' : 'badge-warning'}">
                  ${enrichedCount}/${Math.max(25, words.length)} Full Entries
                </span>
                <button type="button" class="btn ${chState.vocabDone ? 'btn-success' : 'btn-primary'} btn-sm" id="vb-toggle-done" ${words.length === 0 && !chState.vocabDone && !chState.vocabDoneByParent ? 'disabled' : ''}>
                  ${chState.vocabDone ? '✓ Vocabulary Complete' : 'Mark Vocabulary Complete'}
                </button>
              </div>
            </div>

            ${words.length > 0 ? '<div id="vb-timer-host" style="margin-bottom:10px;"></div>' : ''}

            <div class="row-wrap" style="justify-content:space-between;gap:8px;">
              <input id="vb-search" type="search" class="input" style="max-width:260px;" placeholder="Search word, synonym, meaning..." value="${esc(searchTerm)}">
              <div class="row-wrap" style="gap:6px;">
                <button type="button" class="filter-chip ${filterMode === 'all' ? 'active' : ''}" data-vb-filter="all">All (${words.length})</button>
                <button type="button" class="filter-chip ${filterMode === 'pending' ? 'active' : ''}" data-vb-filter="pending">Pending</button>
                <button type="button" class="filter-chip ${filterMode === 'mastered' ? 'active' : ''}" data-vb-filter="mastered">Mastered</button>
                <button type="button" class="filter-chip ${filterMode === 'saved' ? 'active' : ''}" data-vb-filter="saved">Saved</button>
                <button type="button" class="filter-chip ${filterMode === 'fav' ? 'active' : ''}" data-vb-filter="fav">Favourites</button>
                <button type="button" class="btn btn-subtle btn-sm" id="vb-expand-all" ${visible.length === 0 ? 'disabled' : ''}>
                  ${allExpanded ? 'Collapse All' : 'Expand All'}
                </button>
                <button type="button" class="btn btn-secondary btn-sm" id="vb-gen-btn" ${!navigator.onLine ? 'disabled' : ''}>
                  ${navigator.onLine ? (needsUpgrade ? 'Generate / Upgrade 25+ Words (AI)' : 'Generate More Words (AI)') : 'Offline (Internet Needed for AI)'}
                </button>
                <button type="button" class="btn btn-primary btn-sm" id="vb-quiz-btn" ${words.length < 4 ? 'disabled' : ''}>
                  Quick Vocab Test
                </button>
                <button type="button" class="btn btn-sky btn-sm" id="vb-syn-match-btn" ${words.filter((w) => (w.synonyms || []).length > 0 || (w.antonyms || []).length > 0).length < 4 ? 'disabled' : ''}>
                  Synonym / Antonym Game
                </button>
                <button type="button" class="btn btn-secondary btn-sm" id="vb-blank-btn" ${words.length < 4 ? 'disabled' : ''}>
                  Fill in Blank
                </button>
                <button type="button" class="btn btn-secondary btn-sm" id="vb-spell-btn" ${words.length === 0 ? 'disabled' : ''}>
                  Spelling Dictation
                </button>
              </div>
            </div>

            ${availableLetters.length > 0 ? `
              <div class="row-wrap" style="gap:5px;margin-top:10px;padding-top:10px;border-top:1px solid var(--border);align-items:center;">
                <span class="small-note" style="font-weight:700;margin-right:4px;">A–Z Filter:</span>
                <button type="button" class="filter-chip ${activeLetter === 'all' ? 'active' : ''}" data-vb-letter="all">All (${words.length})</button>
                ${availableLetters.map((lt) => `
                  <button type="button" class="filter-chip ${activeLetter === lt ? 'active' : ''}" data-vb-letter="${esc(lt)}" title="${letterCounts.get(lt)} word(s) starting with ${esc(lt)}">
                    ${esc(lt)} (${letterCounts.get(lt)})
                  </button>
                `).join('')}
              </div>
            ` : ''}
          </div>

          ${visible.length === 0 ? `
            <div class="card empty-state">
              <h3>${words.length === 0 ? 'No Vocabulary Generated Yet' : 'No Matching Words'}</h3>
              <p class="small-note">
                ${words.length === 0
                  ? (navigator.onLine ? 'Tap "Generate Chapter Glossary (AI)" above to build your bilingual English-Hindi word list for offline revision.' : 'Connect to the internet once to generate and download this chapter’s vocabulary.')
                  : 'Clear the search or switch filters above.'}
              </p>
            </div>
          ` : `
            <div class="small-note" style="margin-bottom:4px;">Showing ${visible.length} of ${words.length} words • Tap a word for meanings, synonyms &amp; example:</div>
            <div class="stack" style="gap:8px;">
              ${visible.map((w) => renderWordCard(w, esc, { expanded: expandedIds.has(w.wordId), indexNum: indexMap.get(w.wordId) })).join('')}
            </div>
          `}
        </div>
      `;

      if (words.length > 0 && global.ARPractice?.attachSectionStudyTimer) {
        const reqMin = Math.round(vocabReqSec / 60);
        vocabTimerCtrl = global.ARPractice.attachSectionStudyTimer({
          panel,
          chapterId: chapter.id,
          timeField: 'vocabTimeSec',
          doneField: 'vocabDone',
          parentOverrideField: 'vocabDoneByParent',
          chState,
          requiredSeconds: vocabReqSec,
          toggleBtnSelector: '#vb-toggle-done',
          hostSelector: '#vb-timer-host',
          label: 'Vocabulary',
          subHint: vocabReqSec > 0
            ? `${words.length} words × ${secPerWord}s = ${reqMin} min active vocab study ke baad Mark Complete unlock hoga (tab switch/90s idle par pause).`
            : '',
          doneLabel: '✓ Vocabulary Complete',
          idleLabel: 'Mark Vocabulary Complete'
        });
      } else {
        vocabTimerCtrl = null;
      }

      panel.querySelector('#vb-toggle-done')?.addEventListener('click', async () => {
        if (words.length === 0 && !chState.vocabDone && !chState.vocabDoneByParent) return;
        if (vocabTimerCtrl && !vocabTimerCtrl.isUnlocked()) return;
        if (vocabTimerCtrl) vocabTimerCtrl.flush();
        const next = !chState.vocabDone;
        await global.ARStorage.saveChapterState(chapter.id, {
          vocabDone: next,
          vocabTimeSec: vocabTimerCtrl ? vocabTimerCtrl.getTotalSec() : Number(chState.vocabTimeSec || 0)
        });
        global.ARApp.showToast(next ? 'Vocabulary marked complete!' : 'Vocabulary unmarked.', 'success');
        if (onRefresh) onRefresh();
      });

      panel.querySelector('#vb-search')?.addEventListener('input', (e) => {
        searchTerm = e.target.value;
        const pos = e.target.selectionStart;
        draw();
        const nextInput = panel.querySelector('#vb-search');
        if (nextInput) {
          nextInput.focus({ preventScroll: true });
          if (typeof pos === 'number') nextInput.setSelectionRange(pos, pos);
        }
      });

      panel.querySelectorAll('[data-vb-filter]').forEach((btn) => {
        btn.addEventListener('click', () => {
          filterMode = btn.getAttribute('data-vb-filter');
          draw();
        });
      });

      panel.querySelectorAll('[data-vb-letter]').forEach((btn) => {
        btn.addEventListener('click', () => {
          activeLetter = btn.getAttribute('data-vb-letter') || 'all';
          draw();
        });
      });

      panel.querySelector('#vb-gen-btn')?.addEventListener('click', async () => {
        if (!chapter.ncertPdf || !chapter.ncertPdf.uploadId) {
          global.ARApp.showNcertRequiredPopup([chapter], { chapterId: chapter.id });
          return;
        }
        const btn = panel.querySelector('#vb-gen-btn');
        btn.disabled = true;
        btn.textContent = 'Generating glossary from NCERT PDF...';
        try {
          const res = await global.ARApi.aiRequest({
            action: 'vocabulary',
            chapterId: chapter.id,
            forceMore: !needsUpgrade
          });
          if (Array.isArray(res.glossary)) {
            await global.ARStorage.saveVocabularyList(res.glossary);
            words.length = 0;
            words.push(...res.glossary);
            global.ARApp.showToast(`Saved ${res.glossary.length} words for offline use!`, 'success');
            draw();
          }
        } catch (err) {
          if (err && err.code === 'NCERT_PDF_REQUIRED') {
            global.ARApp.showNcertRequiredPopup([chapter], { chapterId: chapter.id });
          } else {
            global.ARApp.showToast(err.message || 'Could not generate vocabulary.', 'danger');
          }
          btn.disabled = false;
          btn.textContent = needsUpgrade ? 'Generate / Upgrade 25+ Words (AI)' : 'Generate More Words (AI)';
        }
      });

      panel.querySelector('#vb-quiz-btn')?.addEventListener('click', () => {
        openVocabTestModal(words, chapter.id, onRefresh);
      });

      panel.querySelector('#vb-syn-match-btn')?.addEventListener('click', () => {
        openSynonymAntonymGame(words, chapter.id, onRefresh);
      });

      panel.querySelector('#vb-blank-btn')?.addEventListener('click', () => {
        openVocabBlankModal(words, chapter.id, onRefresh);
      });

      panel.querySelector('#vb-spell-btn')?.addEventListener('click', () => {
        openVocabSpellingModal(words, chapter.id, onRefresh);
      });

      panel.querySelectorAll('[data-vocab-speak]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const w = words.find((item) => item.wordId === btn.getAttribute('data-vocab-speak'));
          if (w) {
            global.ARSpeech?.speakBilingual(
              `${w.word}. ${w.englishMeaning || ''}`,
              `${w.hindiMeaning || ''}. ${w.hindiDefinition || ''}`
            );
          }
        });
      });

      panel.querySelectorAll('[data-vocab-act]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          await toggleWordFlag(btn.getAttribute('data-vocab-id'), btn.getAttribute('data-vocab-act'));
          draw();
        });
      });

      panel.querySelectorAll('[data-vocab-expand]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const wid = btn.getAttribute('data-vocab-expand');
          if (!wid) return;
          if (expandedIds.has(wid)) expandedIds.delete(wid);
          else expandedIds.add(wid);
          draw();
        });
      });

      panel.querySelector('#vb-expand-all')?.addEventListener('click', () => {
        if (allExpanded) {
          visible.forEach((w) => expandedIds.delete(w.wordId));
        } else {
          visible.forEach((w) => expandedIds.add(w.wordId));
        }
        draw();
      });
    }

    draw();
  }

  async function recordVocabMistake({
    wordObj,
    quizMode = 'quick',
    quizTitle = 'Quick Vocab Test',
    questionText = '',
    options = [],
    correctIndex = 0,
    selectedIndex = 0,
    typedAnswer = null,
    chapterId = null,
    explanation = ''
  }) {
    if (!wordObj || !wordObj.wordId || !global.ARStorage?.upsertMistake) return;
    const chId = chapterId || wordObj.chapterId || 'vocab-general';
    const expText = explanation || [
      wordObj.englishMeaning ? `English: ${wordObj.englishMeaning}` : '',
      wordObj.hindiMeaning ? `Hindi: ${wordObj.hindiMeaning}` : '',
      wordObj.hindiDefinition ? `(${wordObj.hindiDefinition})` : '',
      wordObj.ncertLine || wordObj.ncertExample ? `Example: ${wordObj.ncertLine || wordObj.ncertExample}` : ''
    ].filter(Boolean).join(' • ');
    const snap = {
      id: `voc_${quizMode}_${wordObj.wordId}`,
      subject: 'vocab',
      chapter: chId,
      topic: quizTitle,
      difficulty: quizMode === 'spelling' || quizMode === 'blank' ? 'Hard' : 'Moderate',
      question: questionText,
      options: options.slice(0, 4),
      correctIndex,
      explanation: expText,
      concept: wordObj.word,
      vocabWordId: wordObj.wordId,
      vocabWord: wordObj.word,
      vocabQuizMode: quizMode,
      hindiMeaning: wordObj.hindiMeaning || '',
      englishMeaning: wordObj.englishMeaning || ''
    };
    await global.ARStorage.upsertMistake(snap, selectedIndex, global.ARStorage.todayKey(), {
      sourceMode: `vocab_${quizMode}`,
      sourceTitle: quizTitle,
      typedAnswer: typedAnswer || null,
      detail: typedAnswer ? `Typed: "${typedAnswer}"` : '',
      syncImmediate: true
    });
  }

  function buildSpellingDistractors(correctWord, typedWord, wordsPool = []) {
    const clean = String(correctWord || '').trim();
    const typed = String(typedWord || '').trim();
    const opts = [clean];
    const addOpt = (cand) => {
      const s = String(cand || '').trim();
      if (!s || opts.some((o) => o.toLowerCase() === s.toLowerCase())) return;
      opts.push(s);
    };
    if (typed) addOpt(typed);
    if (clean.length >= 4) {
      addOpt(clean.slice(0, 2) + clean.charAt(3) + clean.charAt(2) + clean.slice(4));
      addOpt(clean.replace(/e/i, 'a'));
      addOpt(clean.slice(0, -1) + (clean.endsWith('s') ? 'es' : 's'));
    }
    for (const w of wordsPool) {
      if (opts.length >= 4) break;
      if (w?.word && w.word.toLowerCase() !== clean.toLowerCase()) addOpt(w.word);
    }
    while (opts.length < 4) opts.push(`${clean}${opts.length}`);
    const finalOpts = opts.slice(0, 4).sort(() => Math.random() - 0.5);
    const correctIndex = finalOpts.findIndex((o) => o.toLowerCase() === clean.toLowerCase());
    const selectedIndex = typed ? finalOpts.findIndex((o) => o.toLowerCase() === typed.toLowerCase()) : -1;
    return {
      options: finalOpts,
      correctIndex: correctIndex >= 0 ? correctIndex : 0,
      selectedIndex: selectedIndex >= 0 ? selectedIndex : (correctIndex === 0 ? 1 : 0)
    };
  }

  async function finalizeVocabQuizSession({ quizMode, quizTitle, chapterId, total, correct, wrongItems }) {
    const pct = total > 0 ? Math.round((correct / total) * 100) : 0;
    let chTitle = '';
    if (chapterId && global.ARStorage?.getSubjects) {
      try {
        const subs = await global.ARStorage.getSubjects();
        for (const s of subs) {
          const found = (s.chapters || []).find((c) => c.id === chapterId);
          if (found) { chTitle = found.title; break; }
        }
      } catch (_e) {}
    }
    if (global.ARStorage?.saveVocabTestResult) {
      await global.ARStorage.saveVocabTestResult({
        quizMode,
        quizTitle,
        chapterId: chapterId || null,
        chapterTitle: chTitle,
        total,
        correct,
        wrongCount: wrongItems.length,
        accuracy: pct,
        wrongWords: wrongItems.map((w) => ({
          wordId: w.wordId,
          word: w.word,
          hindiMeaning: w.hindiMeaning || ''
        }))
      });
    }
    return pct;
  }

  function renderVocabQuizCompletionHtml(esc, badgeLabel, score, total, pct, wrongItems) {
    return `
      <div style="text-align:center;padding:12px 0;">
        <div class="badge ${pct >= 60 ? 'badge-success' : 'badge-warning'}">${esc(badgeLabel)}</div>
        <h3 style="margin:10px 0 4px;color:var(--navy-900);">${score} / ${total} (${pct}%)</h3>
        <p class="small-note">
          ${wrongItems.length > 0
            ? `${wrongItems.length} galat word(s) <strong>Revision &amp; Mistakes (Vocab Category)</strong> aur <strong>History</strong> me save ho gaye hain.`
            : '100% Shabash! Koi galti nahi hui.'}
        </p>
        ${wrongItems.length > 0 ? `
          <div class="row-wrap" style="justify-content:center;gap:6px;margin:8px 0 12px;">
            ${wrongItems.slice(0, 6).map((w) => `<span class="badge badge-danger">${esc(w.word)}</span>`).join('')}
          </div>
          <button type="button" class="btn btn-warning btn-sm" id="vq-open-mistakes-btn">Revise ${wrongItems.length} Wrong Word(s) &rarr;</button>
        ` : ''}
      </div>
    `;
  }

  function bindVocabMistakeShortcut(bodyEl) {
    bodyEl.querySelector('#vq-open-mistakes-btn')?.addEventListener('click', () => {
      global.ARApp?.closeDialog?.();
      global.ARApp?.navigate?.('mistakes', { sourceFilter: 'vocab' });
    });
  }

  function openVocabTestModal(words, chapterId = null, onComplete = null) {
    const esc = global.ARAnalytics.escapeHtml;
    const pool = [...words].sort(() => Math.random() - 0.5).slice(0, Math.min(10, words.length));
    if (pool.length < 2) {
      global.ARApp.showToast('Need at least 2 vocabulary words for a quiz.', 'warning');
      return;
    }

    let idx = 0;
    let score = 0;
    const wrongItems = [];
    let completed = false;

    function renderStep(bodyEl) {
      if (idx >= pool.length) {
        const pct = Math.round((score / pool.length) * 100);
        bodyEl.innerHTML = renderVocabQuizCompletionHtml(esc, 'Quick Vocab Test Complete', score, pool.length, pct, wrongItems);
        bindVocabMistakeShortcut(bodyEl);
        if (!completed) {
          completed = true;
          finalizeVocabQuizSession({
            quizMode: 'quick',
            quizTitle: 'Quick Vocab Test',
            chapterId,
            total: pool.length,
            correct: score,
            wrongItems
          }).catch(() => {});
          if (chapterId && pct >= 60) {
            global.ARStorage.saveChapterState(chapterId, { vocabDone: true }).then(() => {
              if (onComplete) onComplete();
            });
          }
        }
        return;
      }

      const w = pool[idx];
      const distractors = words.filter((x) => x.wordId !== w.wordId).sort(() => Math.random() - 0.5).slice(0, 3);
      const options = [w, ...distractors].sort(() => Math.random() - 0.5);
      const optionLabels = options.map((opt) => `${opt.englishMeaning}${opt.hindiMeaning ? ` (${opt.hindiMeaning})` : ''}`);
      const correctIdx = options.findIndex((o) => o.wordId === w.wordId);

      bodyEl.innerHTML = `
        <div class="small-note" style="margin-bottom:8px;">Question ${idx + 1} of ${pool.length}</div>
        <h3 style="margin:0 0 12px;color:var(--navy-900);">What is the meaning of "<strong>${esc(w.word)}</strong>"?</h3>
        <div class="options-list">
          ${optionLabels.map((lbl, i) => `
            <button type="button" class="option-btn" data-vq-opt="${i}">
              <span class="option-key">${['A', 'B', 'C', 'D'][i]}</span>
              <span class="option-label">${esc(lbl)}</span>
            </button>
          `).join('')}
        </div>
        <div id="vq-fb" class="small-note" style="margin-top:10px;"></div>
      `;

      bodyEl.querySelectorAll('[data-vq-opt]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const pickedIdx = Number(btn.getAttribute('data-vq-opt'));
          const picked = options[pickedIdx];
          const ok = picked.wordId === w.wordId;
          if (ok) {
            score++;
          } else {
            wrongItems.push(w);
            recordVocabMistake({
              wordObj: w,
              quizMode: 'quick',
              quizTitle: 'Quick Vocab Test',
              questionText: `What is the meaning of "${w.word}"?`,
              options: optionLabels,
              correctIndex: correctIdx,
              selectedIndex: pickedIdx,
              chapterId
            }).catch(() => {});
          }
          bodyEl.querySelectorAll('[data-vq-opt]').forEach((b, i) => {
            b.disabled = true;
            if (options[i].wordId === w.wordId) b.classList.add('is-correct');
            else if (b === btn) b.classList.add('is-wrong');
          });
          bodyEl.querySelector('#vq-fb').innerHTML = ok
            ? '<span style="color:var(--success-text);font-weight:700;">Correct!</span>'
            : `<span style="color:var(--danger-text);font-weight:700;">Saved to Revision • Meaning: ${esc(w.englishMeaning)} (${esc(w.hindiMeaning)})</span>`;
          quizModal.scheduleNext(() => {
            idx++;
            renderStep(bodyEl);
          }, 900);
        });
      });
    }

    const quizModal = mountVocabQuizDialog('Daily Vocabulary Test');
    renderStep(quizModal.host);
  }

  function mountVocabQuizDialog(title) {
    const dlgBody = global.ARApp.openCustomDialog(title, '<div class="vocab-quiz-host"></div>', [
      { label: 'Close', className: 'btn btn-secondary', close: true }
    ]);
    const host = dlgBody?.querySelector('.vocab-quiz-host') || dlgBody;
    let closed = false;
    let pendingTimer = null;
    const dlg = document.getElementById('app-dialog');
    const onClose = () => {
      closed = true;
      if (pendingTimer) {
        clearTimeout(pendingTimer);
        pendingTimer = null;
      }
    };
    dlg?.addEventListener('close', onClose, { once: true });
    return {
      host,
      scheduleNext(fn, delayMs) {
        if (pendingTimer) clearTimeout(pendingTimer);
        pendingTimer = setTimeout(() => {
          pendingTimer = null;
          if (!closed && host && host.isConnected) fn();
        }, delayMs);
      }
    };
  }

  function openSynonymAntonymGame(words, chapterId = null, onComplete = null) {
    const esc = global.ARAnalytics.escapeHtml;
    const eligible = words.filter((w) => (Array.isArray(w.synonyms) && w.synonyms.length > 0) || (Array.isArray(w.antonyms) && w.antonyms.length > 0));
    if (eligible.length < 4) {
      global.ARApp.showToast('Generate enriched vocabulary words (with synonyms & antonyms) first.', 'warning');
      return;
    }

    const pool = [...eligible].sort(() => Math.random() - 0.5).slice(0, Math.min(10, eligible.length));
    let idx = 0;
    let score = 0;
    const wrongItems = [];
    let completed = false;

    function renderRound(bodyEl) {
      if (idx >= pool.length) {
        const pct = Math.round((score / pool.length) * 100);
        bodyEl.innerHTML = renderVocabQuizCompletionHtml(esc, 'Synonym / Antonym Match Complete', score, pool.length, pct, wrongItems);
        bindVocabMistakeShortcut(bodyEl);
        if (!completed) {
          completed = true;
          finalizeVocabQuizSession({
            quizMode: 'synonym',
            quizTitle: 'Synonym / Antonym Match',
            chapterId,
            total: pool.length,
            correct: score,
            wrongItems
          }).catch(() => {});
          if (chapterId && pct >= 60) {
            global.ARStorage.saveChapterState(chapterId, { vocabDone: true }).then(() => {
              if (onComplete) onComplete();
            });
          }
        }
        return;
      }

      const w = pool[idx];
      const hasSyn = Array.isArray(w.synonyms) && w.synonyms.length > 0;
      const hasAnt = Array.isArray(w.antonyms) && w.antonyms.length > 0;
      const askSyn = hasSyn && (!hasAnt || idx % 2 === 0);
      const correctTerm = askSyn ? w.synonyms[0] : w.antonyms[0];

      const otherTerms = words
        .filter((x) => x.wordId !== w.wordId)
        .flatMap((x) => [...(x.synonyms || []), ...(x.antonyms || []), x.word])
        .map((t) => String(t || '').trim())
        .filter((t) => t && t.toLowerCase() !== correctTerm.toLowerCase());
      const uniqueDistractors = [...new Set(otherTerms)].sort(() => Math.random() - 0.5).slice(0, 3);
      while (uniqueDistractors.length < 3) uniqueDistractors.push(`Option ${uniqueDistractors.length + 1}`);
      const options = [correctTerm, ...uniqueDistractors].sort(() => Math.random() - 0.5);
      const correctIdx = options.indexOf(correctTerm);

      bodyEl.innerHTML = `
        <div class="row-wrap" style="justify-content:space-between;margin-bottom:8px;">
          <span class="small-note">Round ${idx + 1} of ${pool.length}</span>
          <span class="badge ${askSyn ? 'badge-success' : 'badge-danger'}">${askSyn ? 'Pick Synonym' : 'Pick Antonym'}</span>
        </div>
        <h3 style="margin:0 0 12px;color:var(--navy-900);">
          Which word is ${askSyn ? 'a <strong>Synonym</strong> (similar meaning)' : 'an <strong>Antonym</strong> (opposite meaning)'} of "<strong>${esc(w.word)}</strong>"?
        </h3>
        <div class="options-list">
          ${options.map((opt, i) => `
            <button type="button" class="option-btn" data-sag-opt="${i}">
              <span class="option-key">${['A', 'B', 'C', 'D'][i]}</span>
              <span class="option-label">${esc(opt)}</span>
            </button>
          `).join('')}
        </div>
        <div id="sag-fb" class="small-note" style="margin-top:10px;"></div>
      `;

      bodyEl.querySelectorAll('[data-sag-opt]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const pickedIdx = Number(btn.getAttribute('data-sag-opt'));
          const picked = options[pickedIdx];
          const ok = picked === correctTerm;
          if (ok) {
            score++;
          } else {
            wrongItems.push(w);
            recordVocabMistake({
              wordObj: w,
              quizMode: 'synonym',
              quizTitle: 'Synonym / Antonym Match',
              questionText: `Which word is ${askSyn ? 'a Synonym (similar meaning)' : 'an Antonym (opposite)'} of "${w.word}"?`,
              options,
              correctIndex: correctIdx >= 0 ? correctIdx : 0,
              selectedIndex: pickedIdx,
              chapterId,
              explanation: `${askSyn ? 'Synonym' : 'Antonym'} of "${w.word}" is "${correctTerm}". Meaning: ${w.englishMeaning || ''} (${w.hindiMeaning || ''}).`
            }).catch(() => {});
          }
          bodyEl.querySelectorAll('[data-sag-opt]').forEach((b, i) => {
            b.disabled = true;
            if (options[i] === correctTerm) b.classList.add('is-correct');
            else if (b === btn) b.classList.add('is-wrong');
          });
          bodyEl.querySelector('#sag-fb').innerHTML = ok
            ? '<span style="color:var(--success-text);font-weight:700;">Correct!</span>'
            : `<span style="color:var(--danger-text);font-weight:700;">Saved to Revision • Answer: ${esc(correctTerm)}</span>`;
          quizModal.scheduleNext(() => {
            idx++;
            renderRound(bodyEl);
          }, 900);
        });
      });
    }

    const quizModal = mountVocabQuizDialog('Synonym & Antonym Match');
    renderRound(quizModal.host);
  }

  function openVocabBlankModal(words, chapterId = null, onComplete = null) {
    if (words.length < 4) {
      global.ARApp.showToast('Need at least 4 vocabulary words for Fill in the Blank.', 'warning');
      return;
    }
    const esc = global.ARAnalytics.escapeHtml;
    const escapeRegExp = (str) => String(str || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const pool = [...words].sort(() => Math.random() - 0.5).slice(0, Math.min(10, words.length));
    let idx = 0;
    let score = 0;
    const wrongItems = [];
    let completed = false;

    function buildPrompt(w) {
      const sentence = String(w.ncertExample || w.ncertLine || '').trim();
      const target = String(w.word || '').trim();
      if (sentence && target) {
        const re = new RegExp(`\\b${escapeRegExp(target)}\\b`, 'i');
        if (re.test(sentence)) return sentence.replace(re, '______');
      }
      return `Meaning: "${w.englishMeaning || ''}" (${w.hindiMeaning || ''}) -> ______`;
    }

    function renderBlankStep(bodyEl) {
      if (idx >= pool.length) {
        const pct = Math.round((score / pool.length) * 100);
        bodyEl.innerHTML = renderVocabQuizCompletionHtml(esc, 'Fill-in-the-Blank Complete', score, pool.length, pct, wrongItems);
        bindVocabMistakeShortcut(bodyEl);
        if (!completed) {
          completed = true;
          finalizeVocabQuizSession({
            quizMode: 'blank',
            quizTitle: 'NCERT Fill-in-the-Blank',
            chapterId,
            total: pool.length,
            correct: score,
            wrongItems
          }).catch(() => {});
          if (chapterId && pct >= 60) {
            global.ARStorage.saveChapterState(chapterId, { vocabDone: true }).then(() => {
              if (onComplete) onComplete();
            });
          }
        }
        return;
      }

      const w = pool[idx];
      const distractors = words.filter((x) => x.wordId !== w.wordId).sort(() => Math.random() - 0.5).slice(0, 3);
      const options = [w, ...distractors].sort(() => Math.random() - 0.5);
      const optionLabels = options.map((opt) => opt.word);
      const correctIdx = options.findIndex((o) => o.wordId === w.wordId);
      const promptText = buildPrompt(w);

      bodyEl.innerHTML = `
        <div class="row-wrap" style="justify-content:space-between;margin-bottom:8px;">
          <span class="small-note">Blank ${idx + 1} of ${pool.length}</span>
          <span class="badge badge-sky">NCERT Context</span>
        </div>
        <div class="card card-compact" style="margin-bottom:12px;background:var(--sky-50);">
          <p style="margin:0;font-weight:700;color:var(--navy-900);font-size:1rem;">${esc(promptText)}</p>
          <p class="small-note" style="margin:6px 0 0;">Hint: ${esc(w.hindiMeaning || w.englishMeaning || '')}</p>
        </div>
        <div class="options-list">
          ${optionLabels.map((lbl, i) => `
            <button type="button" class="option-btn" data-vbk-opt="${i}">
              <span class="option-key">${['A', 'B', 'C', 'D'][i]}</span>
              <span class="option-label">${esc(lbl)}</span>
            </button>
          `).join('')}
        </div>
        <div id="vbk-fb" class="small-note" style="margin-top:10px;"></div>
      `;

      bodyEl.querySelectorAll('[data-vbk-opt]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const pickedIdx = Number(btn.getAttribute('data-vbk-opt'));
          const picked = options[pickedIdx];
          const ok = picked.wordId === w.wordId;
          if (ok) {
            score++;
          } else {
            wrongItems.push(w);
            recordVocabMistake({
              wordObj: w,
              quizMode: 'blank',
              quizTitle: 'NCERT Fill-in-the-Blank',
              questionText: `Fill in the blank: ${promptText}`,
              options: optionLabels,
              correctIndex: correctIdx >= 0 ? correctIdx : 0,
              selectedIndex: pickedIdx,
              chapterId
            }).catch(() => {});
          }
          bodyEl.querySelectorAll('[data-vbk-opt]').forEach((b, i) => {
            b.disabled = true;
            if (options[i].wordId === w.wordId) b.classList.add('is-correct');
            else if (b === btn) b.classList.add('is-wrong');
          });
          bodyEl.querySelector('#vbk-fb').innerHTML = ok
            ? '<span style="color:var(--success-text);font-weight:700;">Correct!</span>'
            : `<span style="color:var(--danger-text);font-weight:700;">Saved to Revision • Correct word: ${esc(w.word)}</span>`;
          quizModal.scheduleNext(() => {
            idx++;
            renderBlankStep(bodyEl);
          }, 900);
        });
      });
    }

    const quizModal = mountVocabQuizDialog('NCERT Fill-in-the-Blank Quiz');
    renderBlankStep(quizModal.host);
  }

  function openVocabSpellingModal(words, chapterId = null, onComplete = null) {
    if (words.length === 0) return;
    const esc = global.ARAnalytics.escapeHtml;
    const pool = [...words].sort(() => Math.random() - 0.5).slice(0, Math.min(8, words.length));
    let idx = 0;
    let score = 0;
    const wrongItems = [];
    let completed = false;

    function speakTarget(w) {
      global.ARSpeech?.speak(`Spell the word: ${w.word}`, 'en-IN');
    }

    function renderSpellStep(bodyEl) {
      if (idx >= pool.length) {
        const pct = Math.round((score / pool.length) * 100);
        bodyEl.innerHTML = renderVocabQuizCompletionHtml(esc, 'Spelling Dictation Complete', score, pool.length, pct, wrongItems);
        bindVocabMistakeShortcut(bodyEl);
        if (!completed) {
          completed = true;
          finalizeVocabQuizSession({
            quizMode: 'spelling',
            quizTitle: 'Spelling Dictation',
            chapterId,
            total: pool.length,
            correct: score,
            wrongItems
          }).catch(() => {});
          if (chapterId && pct >= 60) {
            global.ARStorage.saveChapterState(chapterId, { vocabDone: true }).then(() => {
              if (onComplete) onComplete();
            });
          }
        }
        return;
      }

      const w = pool[idx];
      const targetWord = String(w.word || '').trim();
      const firstLetter = targetWord.charAt(0).toUpperCase();

      bodyEl.innerHTML = `
        <div class="row-wrap" style="justify-content:space-between;margin-bottom:8px;">
          <span class="small-note">Word ${idx + 1} of ${pool.length}</span>
          <button type="button" class="btn btn-sky btn-sm" id="vsp-hear-btn">&#128266; Hear Word</button>
        </div>
        <div class="card card-compact" style="margin-bottom:12px;background:var(--sky-50);">
          <div class="small-note"><strong>Meaning:</strong> ${esc(w.englishMeaning || '')}</div>
          <div class="small-note" style="margin-top:4px;"><strong>Hindi:</strong> ${esc(w.hindiMeaning || '')}</div>
          <div class="small-note" style="margin-top:4px;"><strong>Clue:</strong> Starts with <strong>${esc(firstLetter)}</strong> • ${targetWord.length} letters</div>
        </div>
        <div class="row-wrap" style="gap:8px;align-items:center;">
          <input type="text" class="input" id="vsp-input" placeholder="Type exact spelling..." autocomplete="off" autocorrect="off" autocapitalize="none" spellcheck="false" style="flex:1;min-width:180px;">
          <button type="button" class="btn btn-primary" id="vsp-check-btn">Check</button>
        </div>
        <div id="vsp-fb" class="small-note" style="margin-top:10px;"></div>
      `;

      speakTarget(w);
      bodyEl.querySelector('#vsp-hear-btn').addEventListener('click', () => speakTarget(w));

      const submitSpelling = () => {
        const inputEl = bodyEl.querySelector('#vsp-input');
        const checkBtn = bodyEl.querySelector('#vsp-check-btn');
        if (!inputEl || checkBtn.disabled) return;
        const typed = String(inputEl.value || '').trim();
        if (!typed) {
          global.ARApp.showToast('Type the spelling first.', 'warning');
          return;
        }
        checkBtn.disabled = true;
        inputEl.disabled = true;
        const ok = typed.toLowerCase() === targetWord.toLowerCase();
        if (ok) {
          score++;
        } else {
          wrongItems.push(w);
          const dist = buildSpellingDistractors(targetWord, typed, words);
          recordVocabMistake({
            wordObj: w,
            quizMode: 'spelling',
            quizTitle: 'Spelling Dictation',
            questionText: `Choose correct spelling for "${w.hindiMeaning || w.englishMeaning || targetWord}" (you typed "${typed}"):`,
            options: dist.options,
            correctIndex: dist.correctIndex,
            selectedIndex: dist.selectedIndex,
            typedAnswer: typed,
            chapterId
          }).catch(() => {});
        }
        bodyEl.querySelector('#vsp-fb').innerHTML = ok
          ? `<span style="color:var(--success-text);font-weight:700;">✓ Correct! (${esc(targetWord)})</span>`
          : `<span style="color:var(--danger-text);font-weight:700;">Saved to Revision • Correct spelling: ${esc(targetWord)}</span>`;
        quizModal.scheduleNext(() => {
          idx++;
          renderSpellStep(bodyEl);
        }, 1200);
      };

      bodyEl.querySelector('#vsp-check-btn').addEventListener('click', submitSpelling);
      bodyEl.querySelector('#vsp-input').addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          submitSpelling();
        }
      });
    }

    const quizModal = mountVocabQuizDialog('Audio Spelling & Dictation');
    renderSpellStep(quizModal.host);
  }

  async function renderVocabularyHub(container) {
    const esc = global.ARAnalytics.escapeHtml;
    const words = await global.ARStorage.getAllVocabulary();
    const wod = pickWordOfDay(words);
    let search = '';
    let tab = 'all';
    const expandedIds = new Set();

    function draw() {
      const list = words.filter((w) => {
        if (tab === 'saved' && !isFlagged(w, 'savedByUsers')) return false;
        if (tab === 'fav' && !isFlagged(w, 'favouriteByUsers')) return false;
        if (tab === 'pending' && isFlagged(w, 'masteredByUsers')) return false;
        if (tab === 'mastered' && !isFlagged(w, 'masteredByUsers')) return false;
        if (search) {
          const hay = `${w.word} ${w.englishMeaning} ${w.hindiMeaning} ${(w.meanings || []).join(' ')} ${(w.synonyms || []).join(' ')} ${(w.antonyms || []).join(' ')} ${w.ncertLine || ''}`.toLowerCase();
          if (!hay.includes(search.toLowerCase())) return false;
        }
        return true;
      });
      const shown = list.slice(0, 80);
      const allExpanded = shown.length > 0 && shown.every((w) => expandedIds.has(w.wordId));

      container.innerHTML = `
        <div class="page-header">
          <div>
            <h1 class="page-title">Vocabulary Builder</h1>
            <p class="page-subtitle">English &amp; Easy Hindi glossary stored offline across your chapters.</p>
          </div>
          <div class="row-wrap">
            <button type="button" class="btn btn-secondary btn-sm" id="vh-open-dict">Dictionary</button>
            <button type="button" class="btn btn-primary btn-sm" id="vh-daily-test" ${words.length < 2 ? 'disabled' : ''}>Daily Vocab Test</button>
            <button type="button" class="btn btn-secondary btn-sm" id="vh-back">&larr; Back</button>
          </div>
        </div>

        ${wod ? `
          <div class="card card-navy" style="margin-bottom:18px;">
            <span class="badge badge-sky">Word of the Day</span>
            <h2 style="margin:8px 0 4px;">${esc(wod.word)} ${wod.pronunciation ? `<span style="font-size:0.9rem;color:var(--sky-200);">/${esc(wod.pronunciation)}/</span>` : ''}</h2>
            <p style="margin:0 0 6px;color:var(--sky-100);">${esc(wod.englishMeaning)}</p>
            <div style="font-size:0.95rem;"><strong>Hindi:</strong> ${esc(wod.hindiMeaning)} ${wod.hindiDefinition ? `— ${esc(wod.hindiDefinition)}` : ''}</div>
          </div>
        ` : ''}

        <div class="card card-compact" style="margin-bottom:16px;">
          <div class="row-wrap" style="justify-content:space-between;">
            <input id="vh-search" type="search" class="input" style="max-width:280px;" placeholder="Search vocabulary..." value="${esc(search)}">
            <div class="row-wrap" style="gap:6px;">
              <button type="button" class="filter-chip ${tab === 'all' ? 'active' : ''}" data-vh-tab="all">All (${words.length})</button>
              <button type="button" class="filter-chip ${tab === 'pending' ? 'active' : ''}" data-vh-tab="pending">Pending</button>
              <button type="button" class="filter-chip ${tab === 'mastered' ? 'active' : ''}" data-vh-tab="mastered">Mastered</button>
              <button type="button" class="filter-chip ${tab === 'saved' ? 'active' : ''}" data-vh-tab="saved">Saved</button>
              <button type="button" class="filter-chip ${tab === 'fav' ? 'active' : ''}" data-vh-tab="fav">Favourites</button>
              <button type="button" class="btn btn-subtle btn-sm" id="vh-expand-all" ${shown.length === 0 ? 'disabled' : ''}>
                ${allExpanded ? 'Collapse All' : 'Expand All'}
              </button>
            </div>
          </div>
        </div>

        ${list.length === 0 ? `
          <div class="card empty-state">
            <h3>No Words Here Yet</h3>
            <p class="small-note">Open any chapter and tap "Vocabulary Builder" to generate and save words offline.</p>
          </div>
        ` : `
          <div class="small-note" style="margin-bottom:6px;">Kisi bhi word par tap karein meaning, Hindi definition, synonyms &amp; example dekhne ke liye:</div>
          <div class="stack" style="gap:8px;">
            ${shown.map((w) => renderWordCard(w, esc, { expanded: expandedIds.has(w.wordId) })).join('')}
          </div>
        `}
      `;

      container.querySelector('#vh-back').addEventListener('click', () => global.ARApp.navigate('practice'));
      container.querySelector('#vh-open-dict')?.addEventListener('click', () => global.ARApp.navigate('dictionary'));
      container.querySelector('#vh-daily-test')?.addEventListener('click', () => openVocabTestModal(words));
      container.querySelector('#vh-search')?.addEventListener('input', (e) => {
        const pos = e.target.selectionStart;
        search = e.target.value;
        draw();
        const inp = container.querySelector('#vh-search');
        if (inp) {
          inp.focus({ preventScroll: true });
          if (typeof pos === 'number') inp.setSelectionRange(pos, pos);
        }
      });
      container.querySelectorAll('[data-vh-tab]').forEach((b) => {
        b.addEventListener('click', () => { tab = b.getAttribute('data-vh-tab'); draw(); });
      });
      container.querySelectorAll('[data-vocab-act]').forEach((b) => {
        b.addEventListener('click', async () => {
          await toggleWordFlag(b.getAttribute('data-vocab-id'), b.getAttribute('data-vocab-act'));
          draw();
        });
      });
      container.querySelectorAll('[data-vocab-expand]').forEach((b) => {
        b.addEventListener('click', () => {
          const wid = b.getAttribute('data-vocab-expand');
          if (!wid) return;
          if (expandedIds.has(wid)) expandedIds.delete(wid);
          else expandedIds.add(wid);
          draw();
        });
      });
      container.querySelector('#vh-expand-all')?.addEventListener('click', () => {
        if (allExpanded) shown.forEach((w) => expandedIds.delete(w.wordId));
        else shown.forEach((w) => expandedIds.add(w.wordId));
        draw();
      });
      container.querySelectorAll('[data-vocab-speak]').forEach((b) => {
        b.addEventListener('click', () => {
          const w = words.find((item) => item.wordId === b.getAttribute('data-vocab-speak'));
          if (w) {
            global.ARSpeech?.speakBilingual(
              `${w.word}. ${w.englishMeaning || ''}`,
              `${w.hindiMeaning || ''}. ${w.hindiDefinition || ''}`
            );
          }
        });
      });
    }

    draw();
  }

  global.ARVocab = {
    pickWordOfDay,
    pickWordsOfDay,
    openWordPopup,
    linkifyText,
    bindGlossaryTaps,
    renderChapterVocabTab,
    renderVocabularyHub,
    openVocabTestModal
  };
})(window);
