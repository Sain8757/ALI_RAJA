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
    const next = [{ ...entry, savedAt: Date.now() }, ...filtered].slice(0, 80);
    await global.ARStorage.setKV(RECENT_KV_KEY, next);
  }

  function buildDictionaryWordId(rawWord) {
    const clean = String(rawWord || '').trim().toLowerCase();
    const asciiSlug = clean.replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 60);
    const hasNonAscii = /[^\x00-\x7f]/.test(clean);
    if (asciiSlug && !hasNonAscii) return `dict_${asciiSlug}`;
    let hash = 2166136261;
    for (let i = 0; i < clean.length; i++) {
      hash ^= clean.charCodeAt(i);
      hash = Math.imul(hash, 16777619) >>> 0;
    }
    const prefix = asciiSlug ? `${asciiSlug}_` : '';
    return `dict_${prefix}u${hash.toString(36)}`;
  }

  async function autoSaveEntryToOfflineWordBank(entry) {
    if (!entry || !entry.word || !global.ARStorage?.saveVocabularyList) return null;
    const uid = global.ARAuth?.getCurrentUser()?.userId || 'ali.raja';
    const wordId = buildDictionaryWordId(entry.word);
    const hindiList = Array.isArray(entry.hindiMeanings) ? entry.hindiMeanings : [];
    const doc = {
      wordId,
      chapterId: entry.chapterId || 'dictionary-saved',
      subjectId: entry.subjectId || 'english-grammar',
      word: entry.word,
      englishMeaning: entry.englishMeaning || '',
      hindiMeaning: entry.hindiMeaning || hindiList[0] || '',
      hindiDefinition: entry.hindiDefinition || '',
      hindiMeanings: hindiList,
      hindiExample: entry.hindiExample || '',
      meanings: entry.meanings || [],
      synonyms: entry.synonyms || [],
      antonyms: entry.antonyms || [],
      ncertLine: entry.exampleSentence || entry.ncertLine || '',
      exampleSentence: entry.exampleSentence || '',
      pronunciation: entry.pronunciation || '',
      savedByUsers: [uid],
      favouriteByUsers: Array.isArray(entry.favouriteByUsers) ? entry.favouriteByUsers : [],
      masteredByUsers: Array.isArray(entry.masteredByUsers) ? entry.masteredByUsers : []
    };
    try {
      await global.ARStorage.saveVocabularyList([doc]);
    } catch (_e) {}
    return doc;
  }

  function buildAutoDictionarySpeech(entry) {
    if (!entry) return '';
    const w = String(entry.word || '').trim();
    const hindi = [];
    if (Array.isArray(entry.hindiMeanings)) {
      for (const m of entry.hindiMeanings) {
        const clean = String(m || '').replace(/^\d+[.)]\s*/, '').trim();
        if (clean && !hindi.includes(clean)) hindi.push(clean);
      }
    }
    if (hindi.length < 2 && entry.hindiMeaning) {
      const hm = String(entry.hindiMeaning).trim();
      if (hm && !hindi.includes(hm)) hindi.push(hm);
    }
    if (hindi.length < 2 && entry.hindiDefinition) {
      const hd = String(entry.hindiDefinition).trim();
      if (hd && !hindi.includes(hd)) hindi.push(hd);
    }
    const topTwo = hindi.slice(0, 2);
    const meaningPart = topTwo.length > 0 ? `अर्थ: ${topTwo.join(', या ')}।` : '';
    const def = String(entry.hindiDefinition || entry.englishMeaning || '').trim();
    const defPart = def ? `परिभाषा: ${def}` : '';
    const ex = String(entry.hindiExample || entry.exampleSentence || entry.ncertLine || '').trim();
    const exPart = ex ? `उदाहरण: ${ex}` : '';
    return [w ? `${w}.` : '', meaningPart, defPart, exPart].filter(Boolean).join(' ').slice(0, 500);
  }

  function speakDictionaryAuto(entry) {
    const line = buildAutoDictionarySpeech(entry);
    if (!line || !global.ARSpeech || !global.ARSpeech.isSupported()) return;
    global.ARSpeech.speak(line, 'hi-IN', 1.0, { voiceName: 'Aoede' });
  }

  function mergeDictionaryEntries(primary, secondary) {
    if (!primary) return secondary || null;
    if (!secondary) return primary;
    const pickList = (a, b) => (Array.isArray(a) && a.length >= (Array.isArray(b) ? b.length : 0) ? a : (Array.isArray(b) ? b : []));
    return {
      ...secondary,
      ...primary,
      word: primary.word || secondary.word,
      partOfSpeech: primary.partOfSpeech || secondary.partOfSpeech || '',
      pronunciation: primary.pronunciation || secondary.pronunciation || '',
      englishMeaning: primary.englishMeaning || secondary.englishMeaning || '',
      hindiMeaning: primary.hindiMeaning || secondary.hindiMeaning || '',
      hindiDefinition: primary.hindiDefinition || secondary.hindiDefinition || '',
      hindiMeanings: pickList(primary.hindiMeanings, secondary.hindiMeanings),
      meanings: pickList(primary.meanings, secondary.meanings),
      synonyms: pickList(primary.synonyms, secondary.synonyms),
      antonyms: pickList(primary.antonyms, secondary.antonyms),
      exampleSentence: primary.exampleSentence || secondary.exampleSentence || primary.ncertLine || secondary.ncertLine || '',
      ncertLine: primary.ncertLine || secondary.ncertLine || primary.exampleSentence || secondary.exampleSentence || '',
      hindiExample: primary.hindiExample || secondary.hindiExample || ''
    };
  }

  function hasFullHindiDetails(entry) {
    return Boolean(
      entry &&
      Array.isArray(entry.hindiMeanings) &&
      entry.hindiMeanings.length >= 3 &&
      (entry.hindiExample || entry.exampleSentence)
    );
  }

  function buildEntryDetailsHtml(entry, esc, options = {}) {
    const speechReady = global.ARSpeech && global.ARSpeech.isSupported();
    const meanings = Array.isArray(entry.meanings) && entry.meanings.length > 0
      ? entry.meanings
      : [entry.englishMeaning].filter(Boolean);
    const synonyms = Array.isArray(entry.synonyms) ? entry.synonyms.slice(0, 3) : [];
    const antonyms = Array.isArray(entry.antonyms) ? entry.antonyms.slice(0, 3) : [];
    const entryKey = options.entryKey || String(entry.word || '').trim().toLowerCase();
    const showEnrich = options.showEnrichButton && !hasFullHindiDetails(entry) && navigator.onLine;

    return `
      ${options.includeHeaderMeta ? `
        <div class="row-wrap" style="gap:6px;align-items:center;margin-bottom:8px;">
          ${entry.partOfSpeech ? `<span class="badge badge-sky">${esc(entry.partOfSpeech)}</span>` : ''}
          ${entry.pronunciation ? `<span class="small-note">${esc(entry.pronunciation)}</span>` : ''}
          ${entry.hindiMeaning ? `<span class="badge badge-success">${esc(entry.hindiMeaning)}</span>` : ''}
          ${speechReady ? `
            <button type="button" class="btn btn-secondary btn-sm" data-dict-speak-bilingual="${esc(entryKey)}">&#128266; Eng + Hindi</button>
          ` : ''}
          ${showEnrich ? `
            <button type="button" class="btn btn-subtle btn-sm" data-dict-enrich="${esc(entry.word)}">&#10024; 4 Hindi Meanings (AI)</button>
          ` : ''}
        </div>
      ` : ''}

      <div class="card card-compact card-sky" style="${options.includeHeaderMeta ? 'margin-top:6px;' : 'margin-top:12px;'}">
        <div><strong>English Definition:</strong> ${esc(entry.englishMeaning || '—')}</div>
        ${entry.hindiDefinition ? `<div style="margin-top:6px;"><strong>Hindi Definition:</strong> ${esc(entry.hindiDefinition)}</div>` : (entry.hindiMeaning && !options.includeHeaderMeta ? `<div style="margin-top:6px;"><strong>Hindi:</strong> ${esc(entry.hindiMeaning)}</div>` : '')}
      </div>

      ${Array.isArray(entry.hindiMeanings) && entry.hindiMeanings.length > 0 ? `
        <div style="margin-top:10px;">
          <div class="small-note" style="font-weight:700;color:var(--teal-700);margin-bottom:6px;">हिंदी अर्थ (Hindi Meanings)</div>
          <div class="vocab-meanings-grid">
            ${entry.hindiMeanings.slice(0, 4).map((m, idx) => `
              <div class="vocab-meaning-pill"><strong>${idx + 1}.</strong> ${esc(m.replace(/^\d+[.)]\s*/, ''))}</div>
            `).join('')}
          </div>
        </div>
      ` : ''}

      ${meanings.length > 0 ? `
        <div style="margin-top:10px;">
          <div class="small-note" style="font-weight:700;color:var(--navy-900);margin-bottom:6px;">Meanings &amp; Uses</div>
          <div class="vocab-meanings-grid">
            ${meanings.slice(0, 4).map((m, idx) => `
              <div class="vocab-meaning-pill"><strong>${idx + 1}.</strong> ${esc(String(m).replace(/^\d+\.\s*/, ''))}</div>
            `).join('')}
          </div>
        </div>
      ` : ''}

      ${(synonyms.length > 0 || antonyms.length > 0) ? `
        <div class="vocab-syn-ant-grid" style="margin-top:10px;">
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

      ${(entry.exampleSentence || entry.ncertLine || entry.hindiExample) ? `
        <div class="vocab-ncert-line" style="margin-top:10px;">
          <div class="row-wrap" style="justify-content:space-between;align-items:center;gap:8px;margin-bottom:4px;">
            <strong>Example:</strong>
            ${speechReady ? `<button type="button" class="btn btn-secondary btn-sm" data-dict-speak-example="${esc(entryKey)}">&#128266; Listen Example</button>` : ''}
          </div>
          ${(entry.exampleSentence || entry.ncertLine) ? `<div>${esc(entry.exampleSentence || entry.ncertLine)}</div>` : ''}
          ${entry.hindiExample ? `<div style="margin-top:4px;color:var(--teal-700);font-weight:600;">${esc(entry.hindiExample)}</div>` : ''}
        </div>
      ` : ''}
    `;
  }

  function renderEntryCard(entry, esc, options = {}) {
    const speechReady = global.ARSpeech && global.ARSpeech.isSupported();
    const entryKey = String(entry.word || '').trim().toLowerCase();
    const showEnrich = !hasFullHindiDetails(entry) && navigator.onLine;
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
              <button type="button" class="btn btn-secondary btn-sm" data-dict-speak-bilingual="${esc(entryKey)}">&#128266; Slow Eng + Hindi</button>
            ` : ''}
            ${showEnrich ? `
              <button type="button" class="btn btn-subtle btn-sm" data-dict-enrich="${esc(entry.word)}">&#10024; 4 Hindi Meanings (AI)</button>
            ` : ''}
            ${options.showSave !== false ? `
              <button type="button" class="btn btn-primary btn-sm" data-dict-save-wb="${esc(entry.word)}">+ Save Word</button>
            ` : ''}
          </div>
        </div>
        ${buildEntryDetailsHtml(entry, esc, { entryKey, includeHeaderMeta: false })}
      </div>
    `;
  }

  function renderWordAccordionCard(entry, esc, isExpanded, entryKey) {
    const speechReady = global.ARSpeech && global.ARSpeech.isSupported();
    return `
      <div class="card vocab-acc-card is-compact ${isExpanded ? 'is-expanded' : ''}" data-dict-card="${esc(entryKey)}">
        <div class="vocab-acc-header">
          <button type="button" class="vocab-acc-trigger" data-dict-acc-toggle="${esc(entryKey)}" aria-expanded="${isExpanded ? 'true' : 'false'}">
            <strong style="font-size:1rem;color:var(--navy-900);">${esc(entry.word)}</strong>
          </button>
          <div class="row-wrap" style="gap:6px;align-items:center;">
            ${speechReady ? `<button type="button" class="btn btn-subtle btn-sm" data-dict-speak="${esc(entry.word)}" data-dict-lang="en-IN" title="Pronounce ${esc(entry.word)}">&#128266;</button>` : ''}
            <button type="button" class="vocab-acc-chevron" data-dict-acc-toggle="${esc(entryKey)}" aria-label="${isExpanded ? 'Collapse' : 'Expand'} ${esc(entry.word)}">&#9662;</button>
          </div>
        </div>
        ${isExpanded ? `
          <div class="vocab-acc-body">
            ${buildEntryDetailsHtml(entry, esc, { entryKey, includeHeaderMeta: true, showEnrichButton: true })}
          </div>
        ` : ''}
      </div>
    `;
  }

  async function renderDictionary(container, initialQuery = '') {
    const esc = global.ARAnalytics.escapeHtml;
    const [vocabWords, initialRecent] = await Promise.all([
      global.ARStorage.getAllVocabulary(),
      getRecentEntries()
    ]);

    let recentEntries = initialRecent;
    let query = String(initialQuery || '').trim();
    let activeLetter = 'all';
    let azFilterText = '';
    let showAllWhenUnfiltered = false;
    let liveResult = null;
    let searching = false;
    let errorMsg = '';
    const expandedKeys = new Set();

    function buildOfflineCollection() {
      const offlineMap = new Map();
      [...recentEntries, ...vocabWords].forEach((item) => {
        const w = String(item?.word || '').trim();
        if (!w) return;
        const key = w.toLowerCase();
        offlineMap.set(key, mergeDictionaryEntries(offlineMap.get(key), item));
      });
      const allOfflineSorted = [...offlineMap.values()].sort((a, b) =>
        String(a.word || '').localeCompare(String(b.word || ''))
      );
      return { offlineMap, allOfflineSorted };
    }

    function resolveEntryByKey(key) {
      const cleanKey = String(key || '').trim().toLowerCase();
      if (liveResult && String(liveResult.word || '').trim().toLowerCase() === cleanKey) {
        return liveResult;
      }
      const { offlineMap } = buildOfflineCollection();
      return offlineMap.get(cleanKey) || liveResult || null;
    }

    function bindResultActions(scope) {
      scope.querySelectorAll('[data-dict-speak]').forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          const text = btn.getAttribute('data-dict-speak');
          const lang = btn.getAttribute('data-dict-lang') || 'en-IN';
          global.ARSpeech?.primeForGesture?.();
          global.ARSpeech?.speak(text, lang, 0.78);
        });
      });

      scope.querySelectorAll('[data-dict-speak-bilingual]').forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          const target = resolveEntryByKey(btn.getAttribute('data-dict-speak-bilingual'));
          if (!target) return;
          global.ARSpeech?.primeForGesture?.();
          const eng = `${target.word}. ${target.englishMeaning || ''}`;
          const hin = `${target.hindiMeaning || ''}. ${target.hindiDefinition || ''}`;
          global.ARSpeech?.speakBilingual(eng, hin);
        });
      });

      scope.querySelectorAll('[data-dict-speak-example]').forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          const target = resolveEntryByKey(btn.getAttribute('data-dict-speak-example'));
          if (!target) return;
          global.ARSpeech?.primeForGesture?.();
          global.ARSpeech?.speakBilingual(
            target.exampleSentence || target.ncertLine || '',
            target.hindiExample || ''
          );
        });
      });

      scope.querySelectorAll('[data-dict-jump]').forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          const targetWord = btn.getAttribute('data-dict-jump');
          if (targetWord) performSearch(targetWord);
        });
      });

      scope.querySelectorAll('[data-dict-enrich]').forEach((btn) => {
        btn.addEventListener('click', async (e) => {
          e.stopPropagation();
          const word = btn.getAttribute('data-dict-enrich');
          if (!word) return;
          btn.disabled = true;
          btn.textContent = 'Loading Hindi meanings...';
          await enrichWordInPlace(word);
        });
      });

      scope.querySelectorAll('[data-dict-save-wb]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          if (!liveResult) return;
          const savedDoc = await autoSaveEntryToOfflineWordBank(liveResult);
          if (savedDoc && !vocabWords.some((v) => v.wordId === savedDoc.wordId)) {
            vocabWords.push(savedDoc);
          }
          btn.textContent = 'Saved ✓';
          btn.disabled = true;
          global.ARApp.showToast(`"${liveResult.word}" saved to your Word Bank!`, 'success');
        });
      });

      scope.querySelectorAll('[data-dict-acc-toggle]').forEach((trigger) => {
        trigger.addEventListener('click', () => {
          const key = trigger.getAttribute('data-dict-acc-toggle');
          if (!key) return;
          const wasExpanded = expandedKeys.has(key);
          if (wasExpanded) expandedKeys.delete(key);
          else expandedKeys.add(key);

          const card = scope.closest('[data-dict-card]') || scope.querySelector(`[data-dict-card="${CSS.escape(key)}"]`);
          const entry = resolveEntryByKey(key);
          if (card && entry) {
            const temp = document.createElement('div');
            temp.innerHTML = renderWordAccordionCard(entry, esc, !wasExpanded, key);
            const nextCard = temp.firstElementChild;
            if (nextCard) {
              card.replaceWith(nextCard);
              bindResultActions(nextCard);
              syncExpandAllButton();
              return;
            }
          }
          drawAzListOnly();
        });
      });
    }

    async function enrichWordInPlace(rawWord) {
      const term = String(rawWord || '').trim();
      if (!term || !navigator.onLine || !global.ARApi?.getCsrfToken()) {
        global.ARApp?.showToast?.('Internet connection required to load extra AI meanings.', 'warning');
        return;
      }
      try {
        const res = await global.ARApi.aiRequest({ action: 'dictionary', word: term, requireHindiMeanings: true });
        if (res && res.entry) {
          await saveRecentEntry(res.entry);
          recentEntries = await getRecentEntries();
          const savedDoc = await autoSaveEntryToOfflineWordBank(res.entry);
          if (savedDoc) {
            const idx = vocabWords.findIndex((v) => v.wordId === savedDoc.wordId);
            if (idx >= 0) vocabWords[idx] = savedDoc;
            else vocabWords.push(savedDoc);
          }
          const lower = term.toLowerCase();
          if (liveResult && String(liveResult.word || '').toLowerCase() === lower) {
            liveResult = res.entry;
            const liveHost = container.querySelector('#dict-live-host');
            if (liveHost) {
              liveHost.innerHTML = renderEntryCard(liveResult, esc);
              bindResultActions(liveHost);
            }
          }
          const card = container.querySelector(`[data-dict-card="${CSS.escape(lower)}"]`);
          if (card) {
            const temp = document.createElement('div');
            temp.innerHTML = renderWordAccordionCard(res.entry, esc, true, lower);
            const nextCard = temp.firstElementChild;
            if (nextCard) {
              card.replaceWith(nextCard);
              bindResultActions(nextCard);
            }
          }
        }
      } catch (err) {
        global.ARApp?.showToast?.(err?.message || 'Could not load extra AI details.', 'danger');
      }
    }

    async function performSearch(rawWord, opts = {}) {
      const term = String(rawWord || '').trim();
      if (!term) return;
      const shouldSpeak = opts.autoSpeak !== false;
      if (shouldSpeak) global.ARSpeech?.primeForGesture?.();
      query = term;
      errorMsg = '';

      // 1. Instant local-first lookup (0 ms!) across Recent Dictionary + Offline Word Bank / Vocabulary
      const lower = term.toLowerCase();
      const { offlineMap } = buildOfflineCollection();
      const localHit = offlineMap.get(lower);
      if (localHit && !opts.forceAi && (localHit.hindiMeaning || localHit.englishMeaning || (Array.isArray(localHit.meanings) && localHit.meanings.length > 0))) {
        liveResult = localHit;
        draw();
        if (shouldSpeak) speakDictionaryAuto(liveResult);
        return;
      }

      if (!navigator.onLine || !global.ARApi?.getCsrfToken()) {
        if (localHit) {
          liveResult = localHit;
          draw();
          if (shouldSpeak) speakDictionaryAuto(liveResult);
        } else {
          errorMsg = 'Offline Mode: Exact word not in local bank yet. Connect online to look up new words.';
          draw();
        }
        return;
      }

      searching = true;
      draw();
      try {
        const res = await global.ARApi.aiRequest({ action: 'dictionary', word: term, requireHindiMeanings: true });
        if (res && res.entry) {
          liveResult = res.entry;
          await saveRecentEntry(res.entry);
          recentEntries = await getRecentEntries();
          const savedDoc = await autoSaveEntryToOfflineWordBank(res.entry);
          if (savedDoc) {
            const idx = vocabWords.findIndex((v) => v.wordId === savedDoc.wordId);
            if (idx >= 0) vocabWords[idx] = savedDoc;
            else vocabWords.push(savedDoc);
          }
          if (shouldSpeak) speakDictionaryAuto(liveResult);
        }
      } catch (err) {
        errorMsg = err.message || 'Could not look up this word.';
      } finally {
        searching = false;
        draw();
      }
    }

    function getFilteredAzWords(allOfflineSorted) {
      const f = azFilterText.trim().toLowerCase();
      let list = activeLetter === 'all'
        ? allOfflineSorted
        : allOfflineSorted.filter((item) => String(item.word || '').trim().charAt(0).toUpperCase() === activeLetter);
      if (f) {
        list = list.filter((item) => String(item.word || '').toLowerCase().includes(f));
      }
      const totalBeforeCap = list.length;
      const capped = activeLetter === 'all' && !f && !showAllWhenUnfiltered && list.length > 50
        ? list.slice(0, 50)
        : list;
      return { visibleWords: capped, totalBeforeCap };
    }

    function syncExpandAllButton() {
      const btn = container.querySelector('#dict-az-expand-all');
      if (!btn) return;
      const { allOfflineSorted } = buildOfflineCollection();
      const { visibleWords } = getFilteredAzWords(allOfflineSorted);
      const allOpen = visibleWords.length > 0 && visibleWords.every((w) => expandedKeys.has(String(w.word || '').trim().toLowerCase()));
      btn.textContent = allOpen ? 'Collapse All' : 'Expand All';
      btn.disabled = visibleWords.length === 0;
    }

    function drawAzListOnly() {
      const host = container.querySelector('#dict-az-list-host');
      if (!host) {
        draw();
        return;
      }
      const { allOfflineSorted } = buildOfflineCollection();
      const { visibleWords, totalBeforeCap } = getFilteredAzWords(allOfflineSorted);
      host.innerHTML = visibleWords.length === 0 ? `
        <p class="small-note" style="margin:0;">No saved words match "${esc(azFilterText || activeLetter)}" yet. Search or tap words in Revision/Mistakes to auto-save!</p>
      ` : `
        <div class="stack" style="gap:7px;">
          ${visibleWords.map((w) => {
            const key = String(w.word || '').trim().toLowerCase();
            return renderWordAccordionCard(w, esc, expandedKeys.has(key), key);
          }).join('')}
        </div>
        ${totalBeforeCap > visibleWords.length ? `
          <div style="margin-top:10px;text-align:center;">
            <button type="button" class="btn btn-secondary btn-sm" id="dict-az-show-all">Show All ${totalBeforeCap} Words</button>
          </div>
        ` : ''}
      `;
      bindResultActions(host);
      host.querySelector('#dict-az-show-all')?.addEventListener('click', () => {
        showAllWhenUnfiltered = true;
        drawAzListOnly();
      });
      syncExpandAllButton();
    }

    function draw() {
      const { allOfflineSorted } = buildOfflineCollection();
      const letterCounts = new Map();
      allOfflineSorted.forEach((item) => {
        const first = String(item.word || '').trim().charAt(0).toUpperCase();
        if (/^[A-Z]$/.test(first)) {
          letterCounts.set(first, (letterCounts.get(first) || 0) + 1);
        }
      });
      const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
      const { visibleWords, totalBeforeCap } = getFilteredAzWords(allOfflineSorted);
      const allOpen = visibleWords.length > 0 && visibleWords.every((w) => expandedKeys.has(String(w.word || '').trim().toLowerCase()));

      const lowerQ = query.trim().toLowerCase();
      const offlineMatches = lowerQ
        ? allOfflineSorted.filter((w) =>
            `${w.word} ${w.hindiMeaning} ${w.englishMeaning}`.toLowerCase().includes(lowerQ)
          ).slice(0, 12)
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
          ${recentEntries.length > 0 ? `
            <div class="row-wrap" style="gap:6px;margin-top:10px;align-items:center;">
              <span class="small-note">Recent:</span>
              ${recentEntries.slice(0, 8).map((r) => `
                <button type="button" class="filter-chip" data-dict-recent="${esc(r.word)}">${esc(r.word)}</button>
              `).join('')}
            </div>
          ` : ''}
        </form>

        ${errorMsg ? `<div class="notice-banner is-warning" style="margin-bottom:16px;">${esc(errorMsg)}</div>` : ''}

        ${liveResult ? `<div id="dict-live-host" style="margin-bottom:18px;">${renderEntryCard(liveResult, esc)}</div>` : ''}

        ${offlineMatches.length > 0 ? `
          <div class="card" style="margin-bottom:18px;">
            <h2 class="section-heading" style="margin-bottom:8px;">Matching Saved Words (${offlineMatches.length})</h2>
            <div class="stack" style="gap:7px;">
              ${offlineMatches.map((w) => {
                const key = String(w.word || '').trim().toLowerCase();
                return renderWordAccordionCard(w, esc, expandedKeys.has(key), key);
              }).join('')}
            </div>
          </div>
        ` : ''}

        <div class="card">
          <div class="dict-az-toolbar">
            <div>
              <h2 class="section-heading" style="margin:0;">Saved Offline A&ndash;Z Dictionary (${allOfflineSorted.length} Words)</h2>
              <span class="small-note">Tap A&ndash;Z letter to filter &bull; Tap any word to expand right here</span>
            </div>
            <button type="button" class="btn btn-subtle btn-sm" id="dict-az-expand-all" ${visibleWords.length === 0 ? 'disabled' : ''}>
              ${allOpen ? 'Collapse All' : 'Expand All'}
            </button>
          </div>
          <div class="dict-az-bar" role="tablist" aria-label="Filter saved words A to Z">
            <button type="button" class="dict-az-btn ${activeLetter === 'all' ? 'active' : ''}" data-dict-az="all">All (${allOfflineSorted.length})</button>
            ${ALPHABET.map((ltr) => {
              const cnt = letterCounts.get(ltr) || 0;
              return `<button type="button" class="dict-az-btn ${activeLetter === ltr ? 'active' : ''}" data-dict-az="${ltr}" ${cnt === 0 ? 'disabled' : ''} title="${cnt} words">${ltr}</button>`;
            }).join('')}
          </div>
          ${allOfflineSorted.length > 6 ? `
            <div style="margin-bottom:10px;">
              <input id="dict-az-filter" type="search" class="input" style="max-width:300px;" placeholder="Quick filter words (e.g. abs...)" value="${esc(azFilterText)}">
            </div>
          ` : ''}
          <div id="dict-az-list-host">
            ${visibleWords.length === 0 ? `
              <p class="small-note" style="margin:0;">No saved words under "${esc(activeLetter)}" yet. Search or tap words in Revision/Mistakes to auto-save!</p>
            ` : `
              <div class="stack" style="gap:7px;">
                ${visibleWords.map((w) => {
                  const key = String(w.word || '').trim().toLowerCase();
                  return renderWordAccordionCard(w, esc, expandedKeys.has(key), key);
                }).join('')}
              </div>
              ${totalBeforeCap > visibleWords.length ? `
                <div style="margin-top:10px;text-align:center;">
                  <button type="button" class="btn btn-secondary btn-sm" id="dict-az-show-all">Show All ${totalBeforeCap} Words</button>
                </div>
              ` : ''}
            `}
          </div>
        </div>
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
      container.querySelectorAll('[data-dict-az]').forEach((btn) => {
        btn.addEventListener('click', () => {
          activeLetter = btn.getAttribute('data-dict-az') || 'all';
          showAllWhenUnfiltered = false;
          draw();
        });
      });
      container.querySelector('#dict-az-filter')?.addEventListener('input', (e) => {
        azFilterText = e.target.value || '';
        drawAzListOnly();
      });
      container.querySelector('#dict-az-expand-all')?.addEventListener('click', () => {
        const { allOfflineSorted: currentAll } = buildOfflineCollection();
        const { visibleWords: curVisible } = getFilteredAzWords(currentAll);
        const curOpen = curVisible.length > 0 && curVisible.every((w) => expandedKeys.has(String(w.word || '').trim().toLowerCase()));
        if (curOpen) {
          curVisible.forEach((w) => expandedKeys.delete(String(w.word || '').trim().toLowerCase()));
        } else {
          curVisible.forEach((w) => expandedKeys.add(String(w.word || '').trim().toLowerCase()));
        }
        drawAzListOnly();
      });
      container.querySelector('#dict-az-show-all')?.addEventListener('click', () => {
        showAllWhenUnfiltered = true;
        drawAzListOnly();
      });

      bindResultActions(container);
    }

    draw();
    if (query) {
      performSearch(query, { autoSpeak: false });
    }
  }

  // =========================================================
  // Floating "D" Quick Hindi Dictionary (Revision & Mistakes)
  // =========================================================
  const FLOATING_STOP_WORDS = new Set([
    'that', 'this', 'with', 'from', 'your', 'have', 'what', 'when', 'where', 'which',
    'will', 'would', 'should', 'could', 'there', 'their', 'about', 'after', 'before',
    'because', 'between', 'under', 'above', 'below', 'while', 'during', 'through',
    'each', 'other', 'some', 'such', 'only', 'also', 'more', 'most', 'very', 'just',
    'been', 'being', 'were', 'they', 'them', 'then', 'than', 'into', 'over', 'both',
    'answer', 'correct', 'wrong', 'question', 'explanation', 'chapter', 'revision',
    'mistake', 'mistakes', 'section', 'pending', 'completed', 'complete', 'practice',
    'notebook', 'option', 'options', 'total', 'score', 'marked', 'today'
  ]);

  const FLOATING_POS_LS_KEY = 'ar_fdict_fab_pos_v1';
  const FLOATING_PANEL_POS_LS_KEY = 'ar_fdict_panel_pos_v1';
  const FLOATING_HIDDEN_LS_KEY = 'ar_fdict_hidden_v1';

  function loadFloatingHidden() {
    try {
      return global.localStorage?.getItem(FLOATING_HIDDEN_LS_KEY) === '1';
    } catch (_e) {
      return false;
    }
  }

  function saveFloatingHidden(val) {
    try {
      if (val) global.localStorage?.setItem(FLOATING_HIDDEN_LS_KEY, '1');
      else global.localStorage?.removeItem(FLOATING_HIDDEN_LS_KEY);
    } catch (_e) {}
  }

  function loadSavedPos(lsKey) {
    try {
      const raw = global.localStorage?.getItem(lsKey);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (typeof parsed?.left === 'number' && typeof parsed?.top === 'number') {
        return parsed;
      }
    } catch (_e) {}
    return null;
  }

  function savePos(lsKey, left, top) {
    try {
      global.localStorage?.setItem(lsKey, JSON.stringify({ left, top }));
    } catch (_e) {}
  }

  function clampAndApplyPos(el, pos, pad = 8) {
    if (!el || !pos) return;
    const rect = el.getBoundingClientRect();
    const w = rect.width || 48;
    const h = rect.height || 48;
    const maxL = Math.max(pad, window.innerWidth - w - pad);
    const maxT = Math.max(58, window.innerHeight - h - 12);
    const left = Math.min(maxL, Math.max(pad, pos.left));
    const top = Math.min(maxT, Math.max(56, pos.top));
    el.style.left = `${Math.round(left)}px`;
    el.style.top = `${Math.round(top)}px`;
    el.style.right = 'auto';
    el.style.bottom = 'auto';
  }

  function makeDraggable(targetEl, handleEl, lsKey, onMovedOrTap) {
    if (!targetEl || !handleEl) return;
    let dragging = false;
    let moved = false;
    let startX = 0;
    let startY = 0;
    let origLeft = 0;
    let origTop = 0;
    let activePointerId = null;

    handleEl.addEventListener('pointerdown', (e) => {
      if (e.button !== undefined && e.button !== 0) return;
      const target = e.target;
      if (target instanceof Element && target.closest('button:not(#floating-dict-fab), input')) {
        return;
      }
      dragging = true;
      moved = false;
      activePointerId = e.pointerId;
      startX = e.clientX;
      startY = e.clientY;
      const rect = targetEl.getBoundingClientRect();
      origLeft = rect.left;
      origTop = rect.top;
      if (typeof handleEl.setPointerCapture === 'function') {
        try { handleEl.setPointerCapture(e.pointerId); } catch (_err) {}
      }
    });

    handleEl.addEventListener('pointermove', (e) => {
      if (!dragging || (activePointerId !== null && e.pointerId !== activePointerId)) return;
      const dx = e.clientX - startX;
      const dy = e.clientY - startY;
      if (!moved && Math.hypot(dx, dy) > 6) {
        moved = true;
        targetEl.classList.add('is-dragging');
      }
      if (moved) {
        clampAndApplyPos(targetEl, { left: origLeft + dx, top: origTop + dy });
      }
    });

    const finishDrag = (e) => {
      if (!dragging || (activePointerId !== null && e.pointerId !== activePointerId)) return;
      dragging = false;
      activePointerId = null;
      targetEl.classList.remove('is-dragging');
      if (moved) {
        const rect = targetEl.getBoundingClientRect();
        savePos(lsKey, rect.left, rect.top);
        if (onMovedOrTap) onMovedOrTap(true);
      } else if (onMovedOrTap) {
        onMovedOrTap(false);
      }
    };

    handleEl.addEventListener('pointerup', finishDrag);
    handleEl.addEventListener('pointercancel', finishDrag);
  }

  const floatingState = {
    allowed: false,
    hidden: loadFloatingHidden(),
    open: false,
    tapMode: true,
    loading: false,
    query: '',
    result: null,
    error: '',
    pageWords: [],
    fabEl: null,
    panelEl: null,
    docListenerBound: false,
    suppressNextFabClick: false
  };

  function isFloatingContextAllowed(route, params = {}) {
    if (!global.ARAuth || !global.ARAuth.isStudent || !global.ARAuth.isStudent()) return false;
    if (route === 'mistakes') return true;
    if (route === 'chapter') {
      const tab = String(params?.tab || '').trim();
      return tab === 'revision' || tab === 'notes' || tab === 'ncert';
    }
    return false;
  }

  function extractWordsFromText(rawText, limit = 12) {
    const tokens = String(rawText || '').match(/\b[A-Za-z]{4,22}\b/g) || [];
    const counts = new Map();
    for (const raw of tokens) {
      const lower = raw.toLowerCase();
      if (FLOATING_STOP_WORDS.has(lower)) continue;
      if (!counts.has(lower)) counts.set(lower, { word: raw, count: 0 });
      counts.get(lower).count += 1;
    }
    return [...counts.values()]
      .sort((a, b) => (b.word.length - a.word.length) || (a.count - b.count))
      .slice(0, limit)
      .map((item) => item.word);
  }

  function extractPageWords() {
    const pdfShell = document.getElementById('ar-pdf-reader-shell');
    const pdfPageText = pdfShell?.dataset?.currentPageText || '';
    if (pdfPageText.trim().length > 15) {
      const pdfWords = extractWordsFromText(pdfPageText, 12);
      if (pdfWords.length > 0) return pdfWords;
    }
    const main = document.getElementById('main-content');
    if (!main) return [];
    return extractWordsFromText(main.innerText || main.textContent || '', 12);
  }

  function extractWordFromPoint(clientX, clientY) {
    let node = null;
    let offset = 0;
    let caretRect = null;

    if (typeof document.caretRangeFromPoint === 'function') {
      const range = document.caretRangeFromPoint(clientX, clientY);
      if (range && range.startContainer) {
        node = range.startContainer;
        offset = range.startOffset;
        try { caretRect = range.getBoundingClientRect(); } catch (_e) {}
      }
    } else if (typeof document.caretPositionFromPoint === 'function') {
      const pos = document.caretPositionFromPoint(clientX, clientY);
      if (pos && pos.offsetNode) {
        node = pos.offsetNode;
        offset = pos.offset;
      }
    }

    if (!node || node.nodeType !== 3) return '';
    if (caretRect && (Math.abs(caretRect.top - clientY) > 36 || clientX < caretRect.left - 24 || clientX > caretRect.right + 24)) {
      return '';
    }

    const txt = String(node.nodeValue || '');
    if (!txt) return '';
    const isWordChar = (ch) => /[A-Za-z0-9'\-\u0900-\u097F]/.test(ch);
    let idx = Math.min(Math.max(0, offset), Math.max(0, txt.length - 1));
    if (!isWordChar(txt[idx]) && idx > 0 && isWordChar(txt[idx - 1])) {
      idx -= 1;
    }
    if (!isWordChar(txt[idx])) return '';

    let start = idx;
    let end = idx + 1;
    while (start > 0 && isWordChar(txt[start - 1])) start -= 1;
    while (end < txt.length && isWordChar(txt[end])) end += 1;

    return txt.slice(start, end).replace(/^['-]+|['-]+$/g, '').trim();
  }

  function buildHindiMeaningsList(entry) {
    if (!entry) return [];
    const list = [];
    if (Array.isArray(entry.hindiMeanings)) {
      for (const item of entry.hindiMeanings) {
        const clean = String(item || '').replace(/^\d+[.)]\s*/, '').trim();
        if (clean && !list.includes(clean)) list.push(clean);
      }
    }
    if (list.length < 3 && entry.hindiMeaning) {
      const hm = String(entry.hindiMeaning).trim();
      if (hm && !list.includes(hm)) list.push(hm);
    }
    if (list.length < 3 && entry.hindiDefinition) {
      const hd = String(entry.hindiDefinition).trim();
      if (hd && !list.includes(hd)) list.push(hd);
    }
    if (list.length < 3 && Array.isArray(entry.meanings)) {
      for (const m of entry.meanings) {
        const clean = String(m || '').replace(/^\d+[.)]\s*/, '').trim();
        if (clean && /[\u0900-\u097F]/.test(clean) && !list.includes(clean)) {
          list.push(clean);
        }
      }
    }
    return list.slice(0, 4);
  }

  function syncInlineRestoreButton() {
    document.getElementById('fdict-inline-restore')?.remove();
    if (!floatingState.allowed || !floatingState.hidden) return;
    const headerRow = document.querySelector('#main-content .page-header > .row-wrap:last-child');
    if (!headerRow) return;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.id = 'fdict-inline-restore';
    btn.className = 'btn btn-subtle btn-sm';
    btn.textContent = 'Show D Icon';
    btn.title = 'Bring back Floating Hindi Dictionary';
    btn.addEventListener('click', () => {
      floatingState.hidden = false;
      saveFloatingHidden(false);
      renderFloatingPanel();
      global.ARApp?.showToast?.('Floating D icon wapas aa gaya!', 'success');
    });
    headerRow.prepend(btn);
  }

  function hideFloatingFab() {
    floatingState.open = false;
    floatingState.hidden = true;
    saveFloatingHidden(true);
    renderFloatingPanel();
    global.ARApp?.showToast?.('Floating D hata diya gaya — upar "Show D Icon" se wapas laa sakte hain.', 'info');
  }

  function renderFabContents(fab) {
    if (floatingState.open) {
      fab.innerHTML = '<span>&times;</span>';
    } else {
      fab.innerHTML = `
        <span>D</span>
        <span class="fdict-fab-badge">HI</span>
        <span role="button" tabindex="0" class="fdict-fab-hide" id="fdict-fab-hide-btn" aria-label="Hide Floating D" title="Hide Floating D">&times;</span>
      `;
      const hideBtn = fab.querySelector('#fdict-fab-hide-btn');
      hideBtn?.addEventListener('click', (ev) => {
        ev.stopPropagation();
        hideFloatingFab();
      });
      hideBtn?.addEventListener('keydown', (ev) => {
        if (ev.key === 'Enter' || ev.key === ' ') {
          ev.preventDefault();
          ev.stopPropagation();
          hideFloatingFab();
        }
      });
    }
  }

  function ensureFloatingDom() {
    if (!floatingState.fabEl) {
      const fab = document.createElement('button');
      fab.type = 'button';
      fab.id = 'floating-dict-fab';
      fab.className = 'fdict-fab hidden';
      fab.setAttribute('aria-label', 'Open Floating Hindi Dictionary');
      fab.title = 'Drag to move • Tap for Hindi Dictionary';
      renderFabContents(fab);

      makeDraggable(fab, fab, FLOATING_POS_LS_KEY, (didMove) => {
        if (didMove) {
          floatingState.suppressNextFabClick = true;
          setTimeout(() => { floatingState.suppressNextFabClick = false; }, 120);
        }
      });

      fab.addEventListener('click', (ev) => {
        if (floatingState.suppressNextFabClick) {
          floatingState.suppressNextFabClick = false;
          return;
        }
        if (ev.target instanceof Element && ev.target.closest('#fdict-fab-hide-btn')) {
          return;
        }
        const selText = typeof window.getSelection === 'function' ? String(window.getSelection().toString() || '').trim() : '';
        floatingState.open = !floatingState.open;
        if (floatingState.open) {
          floatingState.pageWords = extractPageWords();
          renderFloatingPanel();
          if (selText && selText.length <= 200) {
            lookupFloatingWord(selText);
          } else {
            setTimeout(() => document.getElementById('fdict-input')?.focus(), 40);
          }
        } else {
          renderFloatingPanel();
        }
      });
      document.body.appendChild(fab);
      floatingState.fabEl = fab;
      const savedFabPos = loadSavedPos(FLOATING_POS_LS_KEY);
      if (savedFabPos) clampAndApplyPos(fab, savedFabPos);
    }

    if (!floatingState.panelEl) {
      const panel = document.createElement('aside');
      panel.id = 'floating-dict-panel';
      panel.className = 'fdict-panel hidden';
      panel.setAttribute('aria-label', 'Floating Hindi Dictionary');
      document.body.appendChild(panel);
      floatingState.panelEl = panel;
    }

    if (!floatingState.docListenerBound) {
      floatingState.docListenerBound = true;
      window.addEventListener('resize', () => {
        if (floatingState.fabEl && !floatingState.fabEl.classList.contains('hidden')) {
          const pos = loadSavedPos(FLOATING_POS_LS_KEY);
          if (pos) clampAndApplyPos(floatingState.fabEl, pos);
        }
        if (floatingState.panelEl && !floatingState.panelEl.classList.contains('hidden')) {
          const pPos = loadSavedPos(FLOATING_PANEL_POS_LS_KEY);
          if (pPos) clampAndApplyPos(floatingState.panelEl, pPos);
        }
      });
      document.addEventListener('click', (e) => {
        if (!floatingState.allowed || !floatingState.open || !floatingState.tapMode) return;
        const target = e.target;
        if (!(target instanceof Element)) return;
        if (target.closest('#floating-dict-panel, #floating-dict-fab, #app-dialog, button, a, input, select, textarea, label, summary, header, nav')) {
          return;
        }
        const main = document.getElementById('main-content');
        if (!main || !main.contains(target)) return;

        const tappedWord = extractWordFromPoint(e.clientX, e.clientY);
        if (tappedWord && tappedWord.length >= 2) {
          lookupFloatingWord(tappedWord);
        }
      });
    }
  }

  async function lookupFloatingWord(rawText, opts = {}) {
    const term = String(rawText || '').trim().slice(0, 200);
    if (!term) return;
    const shouldSpeak = opts.autoSpeak !== false;
    if (shouldSpeak) global.ARSpeech?.primeForGesture?.();
    floatingState.query = term;
    floatingState.error = '';

    const lower = term.toLowerCase();
    const [recentList, vocabWords] = await Promise.all([
      getRecentEntries(),
      global.ARStorage.getAllVocabulary()
    ]);
    const recentHit = recentList.find((e) => String(e.word || '').toLowerCase() === lower);
    const vocabHit = vocabWords.find((w) => String(w.word || '').toLowerCase() === lower);
    const localHit = mergeDictionaryEntries(recentHit, vocabHit);

    if (localHit && (localHit.hindiMeaning || localHit.englishMeaning || (Array.isArray(localHit.hindiMeanings) && localHit.hindiMeanings.length > 0))) {
      floatingState.result = localHit;
      floatingState.loading = false;
      renderFloatingPanel();
      if (shouldSpeak) speakDictionaryAuto(floatingState.result);

      if (!hasFullHindiDetails(localHit) && navigator.onLine && global.ARApi?.getCsrfToken()) {
        global.ARApi.aiRequest({ action: 'dictionary', word: term, requireHindiMeanings: true })
          .then(async (res) => {
            if (!res || !res.entry) return;
            await saveRecentEntry(res.entry);
            await autoSaveEntryToOfflineWordBank(res.entry);
            if (floatingState.open && String(floatingState.query || '').toLowerCase() === lower) {
              floatingState.result = res.entry;
              renderFloatingPanel();
            }
          })
          .catch(() => {});
      }
      return;
    }

    if (!navigator.onLine || !global.ARApi?.getCsrfToken()) {
      floatingState.result = null;
      floatingState.error = 'Offline Mode: Naya word search karne ke liye internet zaroori hai.';
      floatingState.loading = false;
      renderFloatingPanel();
      return;
    }

    floatingState.loading = true;
    renderFloatingPanel();
    try {
      const res = await global.ARApi.aiRequest({
        action: 'dictionary',
        word: term,
        requireHindiMeanings: true
      });
      if (res && res.entry) {
        floatingState.result = res.entry;
        await saveRecentEntry(res.entry);
        await autoSaveEntryToOfflineWordBank(res.entry);
        if (shouldSpeak) speakDictionaryAuto(floatingState.result);
      } else {
        floatingState.error = 'Meaning load nahi ho paayi.';
      }
    } catch (err) {
      floatingState.error = err.message || 'Could not look up this word.';
    } finally {
      floatingState.loading = false;
      renderFloatingPanel();
    }
  }

  function renderFloatingPanel() {
    ensureFloatingDom();
    const esc = global.ARAnalytics.escapeHtml;
    const { fabEl, panelEl } = floatingState;

    if (!floatingState.allowed || floatingState.hidden) {
      fabEl.classList.add('hidden');
      panelEl.classList.add('hidden');
      document.body.classList.remove('fdict-tap-active');
      syncInlineRestoreButton();
      return;
    }

    fabEl.classList.remove('hidden');
    fabEl.classList.toggle('is-open', floatingState.open);
    renderFabContents(fabEl);
    const savedFabPos = loadSavedPos(FLOATING_POS_LS_KEY);
    if (savedFabPos) clampAndApplyPos(fabEl, savedFabPos);
    syncInlineRestoreButton();

    document.body.classList.toggle('fdict-tap-active', floatingState.open && floatingState.tapMode);

    if (!floatingState.open) {
      panelEl.classList.add('hidden');
      return;
    }

    panelEl.classList.remove('hidden');
    const savedPanelPos = loadSavedPos(FLOATING_PANEL_POS_LS_KEY);
    if (savedPanelPos) clampAndApplyPos(panelEl, savedPanelPos);
    const hindiList = buildHindiMeaningsList(floatingState.result);
    const speechReady = global.ARSpeech && global.ARSpeech.isSupported();

    panelEl.innerHTML = `
      <div class="fdict-head" id="fdict-drag-head" title="Drag to move window">
        <div class="fdict-head-title">
          <span class="fdict-d-pill">D</span>
          <span>Hindi Dictionary</span>
        </div>
        <div class="row-wrap" style="gap:6px;align-items:center;">
          <button type="button" class="fdict-tap-toggle ${floatingState.tapMode ? 'is-on' : ''}" id="fdict-tap-toggle">
            ${floatingState.tapMode ? '👆 Tap Word: ON' : 'Tap Word: OFF'}
          </button>
          <button type="button" class="fdict-tap-toggle" id="fdict-hide-all-btn" title="Hide Floating D Icon">Hide D</button>
          <button type="button" class="fdict-close" id="fdict-close-btn" aria-label="Close Floating Dictionary">&times;</button>
        </div>
      </div>

      <div class="fdict-body">
        <form id="fdict-form" class="fdict-form">
          <input id="fdict-input" type="search" class="input" value="${esc(floatingState.query)}" placeholder="Word ya sentence likhein / screen par tap karein..." required>
          <button type="submit" class="btn btn-primary btn-sm" ${floatingState.loading ? 'disabled' : ''}>
            ${floatingState.loading ? '...' : 'Meaning'}
          </button>
        </form>

        ${floatingState.loading ? `
          <div class="fdict-result">
            <div class="small-note" style="font-weight:700;color:var(--navy-900);">"${esc(floatingState.query)}" ki Hindi meanings dhoondh rahe hain...</div>
          </div>
        ` : floatingState.error ? `
          <div class="notice-banner is-warning" style="padding:8px 10px;font-size:0.78rem;">${esc(floatingState.error)}</div>
        ` : floatingState.result ? `
          <div class="fdict-result">
            <div class="fdict-word-row">
              <div class="row-wrap" style="gap:6px;align-items:center;">
                <h3 class="fdict-word-title">${esc(floatingState.result.word)}</h3>
                ${floatingState.result.partOfSpeech ? `<span class="badge badge-sky">${esc(floatingState.result.partOfSpeech)}</span>` : ''}
              </div>
              <div class="row-wrap" style="gap:5px;">
                ${speechReady ? `<button type="button" class="btn btn-secondary btn-sm" id="fdict-speak-btn">&#128266;</button>` : ''}
                <span class="badge badge-success" style="font-size:0.65rem;">Auto-Saved ✓</span>
              </div>
            </div>
            ${(floatingState.result.hindiDefinition || floatingState.result.englishMeaning) ? `
              <div class="fdict-def-box">
                <strong style="color:var(--navy-900);font-size:0.75rem;">Definition (परिभाषा):</strong>
                ${floatingState.result.hindiDefinition ? `<div style="margin-top:2px;font-weight:600;">${esc(floatingState.result.hindiDefinition)}</div>` : ''}
                ${floatingState.result.englishMeaning ? `<div class="small-note" style="margin-top:2px;">${esc(floatingState.result.englishMeaning)}</div>` : ''}
              </div>
            ` : ''}
            ${hindiList.length > 0 ? `
              <div class="fdict-hindi-list">
                ${hindiList.map((m, i) => `
                  <div class="fdict-hindi-item">
                    <span class="fdict-hindi-num">${i + 1}</span>
                    <span>${esc(m)}</span>
                  </div>
                `).join('')}
              </div>
            ` : `<div class="small-note">Hindi meaning available nahi hai.</div>`}
            ${(floatingState.result.exampleSentence || floatingState.result.ncertLine || floatingState.result.hindiExample) ? `
              <div class="fdict-example-box">
                <div class="fdict-example-head">
                  <strong style="color:var(--success-text);font-size:0.75rem;">Example (Udaaharan):</strong>
                  ${speechReady ? `<button type="button" class="btn btn-secondary btn-sm" id="fdict-speak-ex-btn" style="min-height:24px;padding:2px 8px;font-size:0.7rem;">&#128266; Example Suno</button>` : ''}
                </div>
                ${(floatingState.result.exampleSentence || floatingState.result.ncertLine) ? `<div>${esc(floatingState.result.exampleSentence || floatingState.result.ncertLine)}</div>` : ''}
                ${floatingState.result.hindiExample ? `<div style="color:var(--teal-700);font-weight:700;">${esc(floatingState.result.hindiExample)}</div>` : ''}
              </div>
            ` : ''}
          </div>
        ` : `
          <div class="fdict-result">
            <div class="small-note" style="color:var(--navy-900);font-weight:600;margin:0;">
              Revision ya Mistake me jis <strong>word</strong> par dikkat ho, bas screen par us word par <strong>tap</strong> karein — turant 3–4 Hindi meanings dikhengi!
            </div>
          </div>
        `}

        ${floatingState.pageWords.length > 0 ? `
          <div>
            <div class="small-note" style="font-weight:700;margin-bottom:4px;">Screen Words (Tap for Hindi meaning):</div>
            <div class="fdict-chips">
              ${floatingState.pageWords.map((w) => `<button type="button" class="fdict-chip" data-fdict-word="${esc(w)}">${esc(w)}</button>`).join('')}
            </div>
          </div>
        ` : ''}
      </div>
    `;

    const dragHead = panelEl.querySelector('#fdict-drag-head');
    if (dragHead) makeDraggable(panelEl, dragHead, FLOATING_PANEL_POS_LS_KEY);

    panelEl.querySelector('#fdict-close-btn')?.addEventListener('click', () => {
      floatingState.open = false;
      renderFloatingPanel();
    });

    panelEl.querySelector('#fdict-hide-all-btn')?.addEventListener('click', () => {
      hideFloatingFab();
    });

    panelEl.querySelector('#fdict-tap-toggle')?.addEventListener('click', () => {
      floatingState.tapMode = !floatingState.tapMode;
      renderFloatingPanel();
    });

    panelEl.querySelector('#fdict-form')?.addEventListener('submit', (ev) => {
      ev.preventDefault();
      const val = panelEl.querySelector('#fdict-input')?.value || '';
      lookupFloatingWord(val);
    });

    panelEl.querySelectorAll('[data-fdict-word]').forEach((chip) => {
      chip.addEventListener('click', () => {
        const word = chip.getAttribute('data-fdict-word');
        if (word) lookupFloatingWord(word);
      });
    });

    panelEl.querySelector('#fdict-speak-btn')?.addEventListener('click', () => {
      if (!floatingState.result) return;
      global.ARSpeech?.primeForGesture?.();
      speakDictionaryAuto(floatingState.result);
    });

    panelEl.querySelector('#fdict-speak-ex-btn')?.addEventListener('click', () => {
      if (!floatingState.result) return;
      const exEn = floatingState.result.exampleSentence || floatingState.result.ncertLine || '';
      const exHi = floatingState.result.hindiExample || '';
      global.ARSpeech?.speakBilingual(exEn, exHi);
    });
  }

  function syncFloatingContext(route, params = {}) {
    floatingState.allowed = isFloatingContextAllowed(route, params);
    if (!floatingState.allowed) {
      floatingState.open = false;
    } else if (floatingState.open) {
      floatingState.pageWords = extractPageWords();
    }
    renderFloatingPanel();
  }

  global.ARDictionary = {
    renderDictionary,
    syncFloatingContext,
    extractWordsFromText,
    buildDictionaryWordId,
    refreshFloatingPageWords: () => {
      if (!floatingState.allowed || !floatingState.open) return;
      floatingState.pageWords = extractPageWords();
      if (!floatingState.result && !floatingState.loading) {
        renderFloatingPanel();
      }
    },
    openFloatingDictionary: (initialWord = '') => {
      floatingState.allowed = true;
      floatingState.hidden = false;
      saveFloatingHidden(false);
      floatingState.open = true;
      floatingState.pageWords = extractPageWords();
      renderFloatingPanel();
      if (initialWord) lookupFloatingWord(initialWord);
    }
  };
})(window);
