/* =========================================================
   ALI RAJA | dictionary.js
   Bilingual English + Hindi Dictionary (Offline + Live Gemini AI)
   - Instant offline search across Vocabulary Bank & recent searches
   - Live AI lookup for any English or Hindi/Roman word
   - Part of speech, Phonetics, 4 meanings, 3 synonyms, 3 antonyms
   - One-tap listen (English + Hindi) & click any synonym/antonym
   ========================================================= */

(function (global) {
  'use strict';

  const RECENT_KV_KEY = 'dictionaryRecentEntries';

  async function getRecentEntries() {
    const list = await global.ARStorage.getKV(RECENT_KV_KEY, []);
    return Array.isArray(list) ? list : [];
  }

  async function saveRecentEntry(entry) {
    if (!entry || !entry.word) return;
    const prev = await getRecentEntries();
    const norm = String(entry.word).trim().toLowerCase();
    const filtered = prev.filter((item) => String(item.word || '').trim().toLowerCase() !== norm);
    const next = [{ ...entry, savedAt: Date.now() }, ...filtered].slice(0, 40);
    await global.ARStorage.setKV(RECENT_KV_KEY, next);
  }

  function renderEntryCard(entry, esc, options = {}) {
    const speechReady = global.ARSpeech && global.ARSpeech.isSupported();
    const meanings = Array.isArray(entry.meanings) && entry.meanings.length > 0
      ? entry.meanings
      : [entry.englishMeaning].filter(Boolean);
    const synonyms = Array.isArray(entry.synonyms) ? entry.synonyms.slice(0, 3) : [];
    const antonyms = Array.isArray(entry.antonyms) ? entry.antonyms.slice(0, 3) : [];

    return `
      <div class="card dict-result-card">
        <div class="row-wrap" style="justify-content:space-between;align-items:flex-start;gap:12px;">
          <div>
            <div class="row-wrap" style="gap:8px;align-items:center;">
              <h2 style="margin:0;color:var(--navy-900);font-size:1.45rem;">${esc(entry.word)}</h2>
              ${entry.partOfSpeech ? `<span class="badge badge-sky">${esc(entry.partOfSpeech)}</span>` : ''}
              ${entry.pronunciation ? `<span class="small-note">${esc(entry.pronunciation)}</span>` : ''}
            </div>
            ${entry.hindiMeaning ? `
              <div style="margin-top:6px;font-size:1.05rem;font-weight:700;color:var(--teal-700);">
                Hindi: ${esc(entry.hindiMeaning)}
              </div>
            ` : ''}
          </div>
          <div class="row-wrap" style="gap:6px;">
            ${speechReady ? `
              <button type="button" class="btn btn-secondary btn-sm" data-dict-speak="${esc(entry.word)}" data-dict-lang="en-IN">&#128266; Word</button>
              <button type="button" class="btn btn-secondary btn-sm" data-dict-speak-slow-bilingual="1">&#128266; Slow Eng + Hindi</button>
            ` : ''}
            ${options.showSave !== false ? `
              <button type="button" class="btn btn-primary btn-sm" data-dict-save-wb="${esc(entry.word)}">+ Save Word</button>
            ` : ''}
          </div>
        </div>

        <div class="card card-compact card-sky" style="margin-top:12px;">
          <div><strong>English Definition:</strong> ${esc(entry.englishMeaning || '—')}</div>
          ${entry.hindiDefinition ? `<div style="margin-top:6px;"><strong>Hindi Definition:</strong> ${esc(entry.hindiDefinition)}</div>` : ''}
        </div>

        ${meanings.length > 0 ? `
          <div style="margin-top:12px;">
            <div class="small-note" style="font-weight:700;color:var(--navy-900);margin-bottom:6px;">4 Meanings &amp; Uses</div>
            <div class="vocab-meanings-grid">
              ${meanings.slice(0, 4).map((m, idx) => `
                <div class="vocab-meaning-pill"><strong>${idx + 1}.</strong> ${esc(m.replace(/^\d+\.\s*/, ''))}</div>
              `).join('')}
            </div>
          </div>
        ` : ''}

        ${(synonyms.length > 0 || antonyms.length > 0) ? `
          <div class="vocab-syn-ant-grid" style="margin-top:12px;">
            <div class="vocab-syn-box">
              <div class="small-note" style="font-weight:700;color:var(--success-text);margin-bottom:6px;">Synonyms (Tap to search)</div>
              <div class="row-wrap" style="gap:6px;">
                ${synonyms.length ? synonyms.map((s) => `<button type="button" class="dict-link-chip is-syn" data-dict-jump="${esc(s)}">${esc(s)}</button>`).join('') : '<span class="small-note">—</span>'}
              </div>
            </div>
            <div class="vocab-ant-box">
              <div class="small-note" style="font-weight:700;color:var(--danger-text);margin-bottom:6px;">Antonyms (Tap to search)</div>
              <div class="row-wrap" style="gap:6px;">
                ${antonyms.length ? antonyms.map((a) => `<button type="button" class="dict-link-chip is-ant" data-dict-jump="${esc(a)}">${esc(a)}</button>`).join('') : '<span class="small-note">—</span>'}
              </div>
            </div>
          </div>
        ` : ''}

        ${entry.exampleSentence ? `
          <div class="vocab-ncert-line" style="margin-top:12px;">
            <strong>Example:</strong> ${esc(entry.exampleSentence)}
          </div>
        ` : ''}
      </div>
    `;
  }

  async function renderDictionary(container, initialQuery = '') {
    const esc = global.ARAnalytics.escapeHtml;
    const [vocabWords, recentEntries] = await Promise.all([
      global.ARStorage.getAllVocabulary(),
      getRecentEntries()
    ]);

    let query = String(initialQuery || '').trim();
    let liveResult = null;
    let searching = false;
    let errorMsg = '';

    function bindResultActions(scope) {
      scope.querySelectorAll('[data-dict-speak]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const text = btn.getAttribute('data-dict-speak');
          const lang = btn.getAttribute('data-dict-lang') || 'en-IN';
          global.ARSpeech?.speak(text, lang, 0.78);
        });
      });

      scope.querySelectorAll('[data-dict-speak-slow-bilingual]').forEach((btn) => {
        btn.addEventListener('click', () => {
          if (!liveResult) return;
          const eng = `${liveResult.word}. ${liveResult.englishMeaning || ''}`;
          const hin = `${liveResult.hindiMeaning || ''}. ${liveResult.hindiDefinition || ''}`;
          global.ARSpeech?.speakBilingual(eng, hin);
        });
      });

      scope.querySelectorAll('[data-dict-jump]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const targetWord = btn.getAttribute('data-dict-jump');
          if (targetWord) performSearch(targetWord);
        });
      });

      scope.querySelectorAll('[data-dict-save-wb]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          if (!liveResult) return;
          const uid = global.ARAuth?.getCurrentUser()?.userId || 'ali';
          const wordId = `dict_${String(liveResult.word).toLowerCase().replace(/[^a-z0-9]+/g, '_')}`;
          await global.ARStorage.saveVocabularyList([{
            wordId,
            chapterId: 'dictionary-saved',
            subjectId: 'english-grammar',
            word: liveResult.word,
            englishMeaning: liveResult.englishMeaning,
            hindiMeaning: liveResult.hindiMeaning,
            hindiDefinition: liveResult.hindiDefinition,
            meanings: liveResult.meanings || [],
            synonyms: liveResult.synonyms || [],
            antonyms: liveResult.antonyms || [],
            ncertLine: liveResult.exampleSentence || '',
            exampleSentence: liveResult.exampleSentence || '',
            pronunciation: liveResult.pronunciation || '',
            savedByUsers: [uid],
            favouriteByUsers: [],
            masteredByUsers: []
          }]);
          btn.textContent = 'Saved ✓';
          btn.disabled = true;
          global.ARApp.showToast(`"${liveResult.word}" saved to your Word Bank!`, 'success');
        });
      });
    }

    async function performSearch(rawWord) {
      const term = String(rawWord || '').trim();
      if (!term) return;
      query = term;
      errorMsg = '';

      // 1. Check recent offline dictionary cache & chapter vocabulary first
      const lower = term.toLowerCase();
      const recentHit = (await getRecentEntries()).find((e) => String(e.word || '').toLowerCase() === lower);
      if (recentHit) {
        liveResult = recentHit;
        draw();
        return;
      }

      const localVocabHit = vocabWords.find((w) => String(w.word || '').toLowerCase() === lower);
      if (localVocabHit) {
        liveResult = localVocabHit;
        draw();
        return;
      }

      if (!navigator.onLine || !global.ARApi?.getCsrfToken()) {
        errorMsg = 'Offline Mode: Exact word not in local bank yet. Connect online to look up new words.';
        draw();
        return;
      }

      searching = true;
      draw();
      try {
        const res = await global.ARApi.aiRequest({ action: 'dictionary', word: term });
        if (res && res.entry) {
          liveResult = res.entry;
          await saveRecentEntry(res.entry);
        }
      } catch (err) {
        errorMsg = err.message || 'Could not look up this word.';
      } finally {
        searching = false;
        draw();
      }
    }

    async function draw() {
      const latestRecent = await getRecentEntries();
      const lowerQ = query.trim().toLowerCase();
      const offlineMatches = lowerQ
        ? vocabWords.filter((w) =>
            `${w.word} ${w.hindiMeaning} ${w.englishMeaning}`.toLowerCase().includes(lowerQ)
          ).slice(0, 8)
        : [];

      container.innerHTML = `
        <div class="page-header">
          <div>
            <span class="badge badge-navy">English &harr; Hindi Dictionary</span>
            <h1 class="page-title" style="margin-top:6px;">ALI RAJA Smart Dictionary</h1>
            <p class="page-subtitle">Search any English or Hindi word for Hindi + English definitions, 4 meanings, 3 synonyms, 3 antonyms &amp; audio.</p>
          </div>
          <div class="row-wrap" style="gap:8px;">
            <button type="button" class="btn btn-secondary btn-sm" id="dict-vocab-link">Vocabulary Builder</button>
            <button type="button" class="btn btn-secondary btn-sm" id="dict-back-btn">&larr; Back</button>
          </div>
        </div>

        <form id="dict-search-form" class="card card-sky" style="margin-bottom:18px;">
          <label class="form-label" for="dict-search-input">Type any word (English ya Roman Hindi)</label>
          <div class="row-wrap" style="gap:10px;align-items:stretch;">
            <input id="dict-search-input" type="search" class="input" style="flex:1;min-width:210px;" value="${esc(query)}" placeholder="e.g. Combustion, Constitution, Courage, Imandari..." required>
            <button type="submit" class="btn btn-primary" ${searching ? 'disabled' : ''}>
              ${searching ? 'Searching...' : 'Find Meaning'}
            </button>
          </div>
          ${latestRecent.length > 0 ? `
            <div class="row-wrap" style="gap:6px;margin-top:10px;align-items:center;">
              <span class="small-note">Recent:</span>
              ${latestRecent.slice(0, 8).map((r) => `
                <button type="button" class="filter-chip" data-dict-recent="${esc(r.word)}">${esc(r.word)}</button>
              `).join('')}
            </div>
          ` : ''}
        </form>

        ${errorMsg ? `<div class="notice-banner is-warning" style="margin-bottom:16px;">${esc(errorMsg)}</div>` : ''}

        ${liveResult ? `<div id="dict-live-host" style="margin-bottom:18px;">${renderEntryCard(liveResult, esc)}</div>` : ''}

        ${offlineMatches.length > 0 ? `
          <div class="card" style="margin-bottom:18px;">
            <h2 class="section-heading">Matching Chapter Vocabulary (${offlineMatches.length})</h2>
            <div class="stack" style="gap:10px;">
              ${offlineMatches.map((w) => `
                <div class="card card-compact row-wrap" style="justify-content:space-between;align-items:center;gap:10px;">
                  <div>
                    <strong style="color:var(--navy-900);">${esc(w.word)}</strong>
                    <span class="small-note" style="margin-left:6px;">(${esc(w.hindiMeaning || '')}) — ${esc(w.englishMeaning || '')}</span>
                  </div>
                  <button type="button" class="btn btn-secondary btn-sm" data-dict-recent="${esc(w.word)}">Open Full</button>
                </div>
              `).join('')}
            </div>
          </div>
        ` : (!liveResult && !searching ? `
          <div class="card">
            <h2 class="section-heading">Offline Chapter Word Bank (${vocabWords.length} Words Ready)</h2>
            <p class="small-note" style="margin-top:0;">Tap any word below or type above to look up any word in English &amp; Hindi:</p>
            <div class="row-wrap" style="gap:8px;">
              ${(vocabWords.slice(0, 18).length > 0 ? vocabWords.slice(0, 18).map((w) => w.word) : ['Constitution', 'Combustion', 'Sovereign', 'Friction', 'Linear', 'Biodiversity', 'Secularism', 'Metallurgy'])
                .map((word) => `<button type="button" class="filter-chip" data-dict-recent="${esc(word)}">${esc(word)}</button>`)
                .join('')}
            </div>
          </div>
        ` : '')}
      `;

      container.querySelector('#dict-back-btn')?.addEventListener('click', () => global.ARApp.goBack('dashboard'));
      container.querySelector('#dict-vocab-link')?.addEventListener('click', () => global.ARApp.navigate('vocab'));
      container.querySelector('#dict-search-form')?.addEventListener('submit', (e) => {
        e.preventDefault();
        const val = container.querySelector('#dict-search-input')?.value || '';
        performSearch(val);
      });
      container.querySelectorAll('[data-dict-recent]').forEach((btn) => {
        btn.addEventListener('click', () => performSearch(btn.getAttribute('data-dict-recent')));
      });

      bindResultActions(container);
    }

    await draw();
    if (query) {
      performSearch(query);
    }
  }

  global.ARDictionary = {
    renderDictionary
  };
})(window);
