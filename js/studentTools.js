/* =========================================================
   ALI RAJA | studentTools.js
   Premium Student Tools for JMI Class 9 Entrance (Class 8):
   1. ARRoughPad     - iPad Apple Pencil & Touch Rough Scratchpad
   2. ARFormulaVault - Maths, Science, History Dates & Grammar Vault
   3. ARSpeedSprint  - 30s Speed Maths & Mental Ability Rapid Fire
   4. ARFocusTimer   - Floating Pomodoro Study Timer (25m / 15m / 5m)
   5. Memory Queue & JMI 2027 100-Marks Readiness helpers
   ========================================================= */

(function (global) {
  'use strict';

  /* =========================================================
     1. iPad / Touch Rough Scratchpad (Apple Pencil + Finger)
     ========================================================= */
  function createRoughPadWidget(containerEl) {
    if (!containerEl) return null;
    containerEl.innerHTML = `
      <div class="roughpad-card">
        <div class="roughpad-toolbar">
          <div class="row-wrap" style="gap:6px;align-items:center;">
            <strong style="font-size:0.86rem;color:var(--navy-900);">Rough Work Pad</strong>
            <button type="button" class="rp-color-dot active" data-rp-color="#0F2547" style="background:#0F2547;" title="Navy Ink"></button>
            <button type="button" class="rp-color-dot" data-rp-color="#0F766E" style="background:#0F766E;" title="Teal Ink"></button>
            <button type="button" class="rp-color-dot" data-rp-color="#DC2626" style="background:#DC2626;" title="Red Ink"></button>
            <button type="button" class="btn btn-secondary btn-sm" data-rp-eraser="1">Eraser</button>
          </div>
          <div class="row-wrap" style="gap:6px;">
            <button type="button" class="btn btn-secondary btn-sm" data-rp-undo="1">Undo</button>
            <button type="button" class="btn btn-danger btn-sm" data-rp-clear="1">Clear</button>
          </div>
        </div>
        <div class="roughpad-canvas-wrap">
          <canvas class="roughpad-canvas" height="260"></canvas>
        </div>
      </div>
    `;

    const canvas = containerEl.querySelector('.roughpad-canvas');
    const wrap = containerEl.querySelector('.roughpad-canvas-wrap');
    const ctx = canvas.getContext('2d');
    const strokes = [];
    let activeStroke = null;
    let currentColor = '#0F2547';
    let eraserMode = false;

    function resizeCanvas() {
      const rect = wrap.getBoundingClientRect();
      const dpr = Math.min(2, global.devicePixelRatio || 1);
      const cssW = Math.max(260, Math.round(rect.width || 500));
      const cssH = 260;
      canvas.width = Math.round(cssW * dpr);
      canvas.height = Math.round(cssH * dpr);
      canvas.style.width = `${cssW}px`;
      canvas.style.height = `${cssH}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      redrawAll();
    }

    function redrawAll() {
      const cssW = parseFloat(canvas.style.width) || 500;
      const cssH = 260;
      ctx.clearRect(0, 0, cssW, cssH);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (const s of strokes) {
        if (!s.points.length) continue;
        ctx.save();
        ctx.globalCompositeOperation = s.eraser ? 'destination-out' : 'source-over';
        ctx.strokeStyle = s.color;
        ctx.lineWidth = s.width;
        ctx.beginPath();
        ctx.moveTo(s.points[0].x, s.points[0].y);
        for (let i = 1; i < s.points.length; i++) {
          ctx.lineTo(s.points[i].x, s.points[i].y);
        }
        if (s.points.length === 1) {
          ctx.lineTo(s.points[0].x + 0.1, s.points[0].y + 0.1);
        }
        ctx.stroke();
        ctx.restore();
      }
    }

    function pointFromEvent(ev) {
      const rect = canvas.getBoundingClientRect();
      return {
        x: ev.clientX - rect.left,
        y: ev.clientY - rect.top
      };
    }

    canvas.addEventListener('pointerdown', (ev) => {
      ev.preventDefault();
      if (canvas.setPointerCapture) {
        try { canvas.setPointerCapture(ev.pointerId); } catch (_e) {}
      }
      const pt = pointFromEvent(ev);
      activeStroke = {
        color: currentColor,
        eraser: eraserMode,
        width: eraserMode ? 18 : (ev.pointerType === 'pen' ? 2.2 : 2.8),
        points: [pt]
      };
      strokes.push(activeStroke);
      redrawAll();
    });

    canvas.addEventListener('pointermove', (ev) => {
      if (!activeStroke) return;
      ev.preventDefault();
      activeStroke.points.push(pointFromEvent(ev));
      redrawAll();
    });

    const endStroke = () => { activeStroke = null; };
    canvas.addEventListener('pointerup', endStroke);
    canvas.addEventListener('pointercancel', endStroke);

    const eraserBtn = containerEl.querySelector('[data-rp-eraser]');
    containerEl.querySelectorAll('[data-rp-color]').forEach((dot) => {
      dot.addEventListener('click', () => {
        eraserMode = false;
        currentColor = dot.getAttribute('data-rp-color') || '#0F2547';
        containerEl.querySelectorAll('[data-rp-color]').forEach((d) => d.classList.toggle('active', d === dot));
        if (eraserBtn) eraserBtn.classList.remove('btn-primary');
      });
    });

    eraserBtn?.addEventListener('click', () => {
      eraserMode = !eraserMode;
      eraserBtn.classList.toggle('btn-primary', eraserMode);
    });

    containerEl.querySelector('[data-rp-undo]')?.addEventListener('click', () => {
      strokes.pop();
      redrawAll();
    });

    containerEl.querySelector('[data-rp-clear]')?.addEventListener('click', () => {
      strokes.length = 0;
      redrawAll();
    });

    global.requestAnimationFrame(resizeCanvas);
    return {
      clear: () => { strokes.length = 0; redrawAll(); },
      resize: resizeCanvas
    };
  }

  /* =========================================================
     2. Formula & Important Dates Pocket Vault (Class 8 NCERT)
     ========================================================= */
  const FORMULA_VAULT_ITEMS = [
    { id: 'fv-m1', cat: 'Maths', title: 'Algebraic Identities (Class 8 Must-Know)', formula: '(a + b)² = a² + 2ab + b²   |   (a - b)² = a² - 2ab + b²   |   a² - b² = (a + b)(a - b)', tip: 'Also: (x + a)(x + b) = x² + (a + b)x + ab' },
    { id: 'fv-m2', cat: 'Maths', title: 'Laws of Exponents & Powers', formula: 'aᵐ × aⁿ = aᵐ⁺ⁿ   |   aᵐ ÷ aⁿ = aᵐ⁻ⁿ   |   (aᵐ)ⁿ = aᵐⁿ   |   a⁻ᵐ = 1/aᵐ   |   a⁰ = 1', tip: 'Remember: (a/b)⁻ᵐ = (b/a)ᵐ' },
    { id: 'fv-m3', cat: 'Maths', title: 'Polygon Angles (Quadrilaterals)', formula: 'Interior Angle Sum = (n - 2) × 180°   |   Exterior Angle Sum (any convex polygon) = 360°', tip: 'Each exterior angle of regular n-gon = 360° / n' },
    { id: 'fv-m4', cat: 'Maths', title: 'Mensuration: Areas of 2D Shapes', formula: 'Trapezium = ½ × (a + b) × h   |   Rhombus = ½ × d₁ × d₂   |   Circle Area = πr², Circumference = 2πr', tip: 'Triangle area = ½ × base × height' },
    { id: 'fv-m5', cat: 'Maths', title: 'Mensuration: 3D Solids (Surface Area & Volume)', formula: 'Cube: TSA = 6a², Vol = a³  |  Cuboid: TSA = 2(lb+bh+hl), Vol = lbh  |  Cylinder: CSA = 2πrh, TSA = 2πr(r+h), Vol = πr²h', tip: '1 m³ = 1000 Litres; 1 cm³ = 1 mL' },
    { id: 'fv-m6', cat: 'Maths', title: 'Percentage, Profit/Loss & Compound Interest', formula: 'Profit% = (Profit/CP)×100   |   Discount = MP - SP   |   CI Amount A = P(1 + R/100)ⁿ', tip: 'Compounded half-yearly: Rate = R/2, Time = 2n' },
    { id: 'fv-m7', cat: 'Maths', title: 'Direct & Inverse Proportion +Euler Formula', formula: 'Direct: x₁/y₁ = x₂/y₂   |   Inverse: x₁y₁ = x₂y₂   |   Euler Polyhedron: F + V - E = 2', tip: 'Speed = Distance / Time (Inverse relation with Time)' },
    { id: 'fv-s1', cat: 'Science', title: 'Force, Pressure & Friction Laws', formula: 'Pressure = Force / Area (SI Unit: Pascal, N/m²)   |   1 kg-wt ≈ 9.8 N', tip: 'Rolling friction < Sliding friction < Static friction' },
    { id: 'fv-s2', cat: 'Science', title: 'Sound Waves: Frequency & Time Period', formula: 'Frequency (f) = 1 / Time Period (T) [Hertz, Hz]   |   Audible Human Range: 20 Hz to 20,000 Hz', tip: 'Loudness depends on Amplitude²; Pitch depends on Frequency' },
    { id: 'fv-s3', cat: 'Science', title: 'Light: Reflection & Multiple Images', formula: 'Angle of Incidence (∠i) = Angle of Reflection (∠r)   |   Images by 2 mirrors at θ° = (360°/θ) - 1', tip: 'Human Eye least distance of distinct vision = 25 cm' },
    { id: 'fv-s4', cat: 'Science', title: 'Combustion, Fuels & Flame Zones', formula: 'Outer Zone (Blue, Complete combustion) = Hottest   |   Middle (Yellow) = Moderate   |   Innermost (Black) = Unburnt wax', tip: 'Calorific Value unit = kJ/kg (Hydrogen highest ~150,000 kJ/kg)' },
    { id: 'fv-s5', cat: 'Science', title: 'Metals, Non-Metals & Chemical Effects', formula: 'Metal + Acid → Salt + H₂ (Pop sound)   |   Metal Oxides = Basic   |   Non-Metal Oxides = Acidic', tip: 'Electroplating uses DC electric current for coating Chromium/Tin/Gold' },
    { id: 'fv-s6', cat: 'Science', title: 'Microorganisms & Crop Production', formula: 'Kharif (June–Sept): Paddy, Maize, Soyabean   |   Rabi (Oct–March): Wheat, Gram, Pea, Mustard', tip: 'Rhizobium fixes N₂ in leguminous root nodules; Fleming discovered Penicillin (1929)' },
    { id: 'fv-h1', cat: 'History Dates', title: 'British East India Company Rise (1600 – 1799)', formula: '1600 Royal Charter • 1757 Battle of Plassey • 1764 Battle of Buxar • 1773 Regulating Act • 1793 Permanent Settlement', tip: 'Tipu Sultan died defending Seringapatam in 1799' },
    { id: 'fv-h2', cat: 'History Dates', title: '1857 Revolt & Social Reformers', formula: '1829 Abolition of Sati (Rammohun Roy) • 1854 Wood’s Despatch • 10 May 1857 Revolt at Meerut • 1856 Widow Remarriage Act', tip: 'Bahadur Shah Zafar was proclaimed leader of the 1857 uprising' },
    { id: 'fv-h3', cat: 'History Dates', title: 'Indian National Movement (1885 – 1947)', formula: '1885 INC Founded • 1905 Bengal Partition • 1919 Jallianwala Bagh • 1920 Non-Cooperation • 1930 Dandi Salt March • 1942 Quit India • 1947 Freedom', tip: '26 Jan 1930 observed as Purna Swaraj Day; Constitution adopted 26 Nov 1949' },
    { id: 'fv-e1', cat: 'English', title: 'Active → Passive Voice Golden Rules', formula: 'Simple Present: is/am/are + V₃   |   Simple Past: was/were + V₃   |   Continuous: being + V₃   |   Perfect: been + V₃', tip: 'Modals (can/must/should) take "modal + be + V₃"' },
    { id: 'fv-e2', cat: 'English', title: 'Direct → Indirect Speech Tense Shifts', formula: 'Present Simple → Past Simple   |   Present Continuous → Past Continuous   |   will → would   |   today → that day', tip: 'Universal truths never change tense in Indirect Speech' },
    { id: 'fv-c1', cat: 'Civics & Geo', title: 'Indian Constitution & Parliament Essentials', formula: '6 Fundamental Rights • 3 Organs (Legislature, Executive, Judiciary) • Lok Sabha (543+2) / Rajya Sabha (245)', tip: 'Dr. B.R. Ambedkar = Chairman of Drafting Committee; Right to Education (Art. 21A)' }
  ];

  async function renderFormulaVault(container) {
    const esc = global.ARAnalytics.escapeHtml;
    const cats = ['All', 'Pinned ★', 'Maths', 'Science', 'History Dates', 'English', 'Civics & Geo'];
    let activeCat = 'All';
    let query = '';
    const pinnedList = await global.ARStorage.getKV('pinnedFormulaIds', []);
    const pinnedSet = new Set(Array.isArray(pinnedList) ? pinnedList : []);

    function draw() {
      const q = query.trim().toLowerCase();
      const visible = FORMULA_VAULT_ITEMS.filter((it) => {
        if (activeCat === 'Pinned ★' && !pinnedSet.has(it.id)) return false;
        else if (activeCat !== 'All' && activeCat !== 'Pinned ★' && it.cat !== activeCat) return false;
        if (q && !`${it.cat} ${it.title} ${it.formula} ${it.tip}`.toLowerCase().includes(q)) return false;
        return true;
      });

      container.innerHTML = `
        <div class="page-header">
          <div>
            <span class="badge badge-navy">Offline Pocket Revision Sheet</span>
            <h1 class="page-title" style="margin-top:6px;">Formulas, Dates &amp; Grammar Vault</h1>
            <p class="page-subtitle">Class 8 NCERT &amp; JMI Entrance key formulas, laws, 1757–1947 timeline &amp; rules — works offline.</p>
          </div>
          <button type="button" class="btn btn-secondary btn-sm" id="fv-back-btn">&larr; Back</button>
        </div>

        <div class="card card-sky" style="margin-bottom:16px;">
          <div class="row-wrap" style="justify-content:space-between;gap:10px;margin-bottom:10px;">
            <input id="fv-search" type="search" class="input" style="max-width:340px;background:var(--white);" value="${esc(query)}" placeholder="Search formula, date, or rule...">
            <span class="small-note">${visible.length} of ${FORMULA_VAULT_ITEMS.length} cards • ${pinnedSet.size} pinned</span>
          </div>
          <div class="row-wrap" style="gap:6px;">
            ${cats.map((c) => `
              <button type="button" class="filter-chip ${activeCat === c ? 'active' : ''}" data-fv-cat="${esc(c)}">${esc(c)}</button>
            `).join('')}
          </div>
        </div>

        <div class="grid-2">
          ${visible.map((it) => {
            const isPinned = pinnedSet.has(it.id);
            return `
              <article class="card card-compact vault-card ${isPinned ? 'is-pinned' : ''}">
                <div class="row-wrap" style="justify-content:space-between;gap:8px;margin-bottom:8px;">
                  <span class="badge badge-navy">${esc(it.cat)}</span>
                  <div class="row-wrap" style="gap:6px;">
                    ${global.ARSpeech?.isSupported() ? `
                      <button type="button" class="btn btn-secondary btn-sm" data-fv-speak="${esc(it.id)}">&#128266;</button>
                    ` : ''}
                    <button type="button" class="btn btn-sm ${isPinned ? 'btn-warning' : 'btn-subtle'}" data-fv-pin="${esc(it.id)}">
                      ${isPinned ? '★ Pinned' : '☆ Pin'}
                    </button>
                  </div>
                </div>
                <h2 style="margin:0 0 8px;font-size:1.02rem;color:var(--navy-900);">${esc(it.title)}</h2>
                <div class="vault-formula-box">${esc(it.formula)}</div>
                <div class="small-note" style="margin-top:8px;"><strong>Quick Tip:</strong> ${esc(it.tip)}</div>
              </article>
            `;
          }).join('')}
        </div>
      `;

      container.querySelector('#fv-back-btn')?.addEventListener('click', () => global.ARApp.goBack('dashboard'));
      container.querySelector('#fv-search')?.addEventListener('input', (ev) => {
        const pos = ev.target.selectionStart;
        query = ev.target.value;
        draw();
        const inp = container.querySelector('#fv-search');
        if (inp) {
          inp.focus({ preventScroll: true });
          if (typeof pos === 'number') inp.setSelectionRange(pos, pos);
        }
      });
      container.querySelectorAll('[data-fv-cat]').forEach((btn) => {
        btn.addEventListener('click', () => {
          activeCat = btn.getAttribute('data-fv-cat');
          draw();
        });
      });
      container.querySelectorAll('[data-fv-pin]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const id = btn.getAttribute('data-fv-pin');
          if (pinnedSet.has(id)) pinnedSet.delete(id);
          else pinnedSet.add(id);
          await global.ARStorage.setKV('pinnedFormulaIds', [...pinnedSet]);
          draw();
        });
      });
      container.querySelectorAll('[data-fv-speak]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const it = FORMULA_VAULT_ITEMS.find((x) => x.id === btn.getAttribute('data-fv-speak'));
          if (it) global.ARSpeech?.speak(`${it.title}. ${it.formula}. ${it.tip}`, 'en-IN', 0.74);
        });
      });
    }

    draw();
  }

  /* =========================================================
     3. Speed Maths & Mental Ability Rapid Sprint (10 Qs, 30s/Q)
     ========================================================= */
  function randInt(min, max) {
    return Math.floor(Math.random() * (max - min + 1)) + min;
  }

  function makeDistinctOptions(correctVal, candidateFn) {
    const correctNum = Number(correctVal);
    const minAllowed = Number.isFinite(correctNum) && correctNum > 0 ? 1 : -9999;
    const set = new Set([String(correctVal)]);
    let guard = 0;
    while (set.size < 4 && guard < 50) {
      guard++;
      const cand = Number(candidateFn());
      if (Number.isFinite(cand) && cand >= minAllowed) {
        set.add(String(cand));
      }
    }
    let step = 1;
    while (set.size < 4) {
      const fallback = (Number.isFinite(correctNum) ? correctNum : 0) + step;
      if (fallback >= minAllowed) set.add(String(fallback));
      step++;
    }
    const arr = [...set].sort(() => Math.random() - 0.5);
    return { options: arr, correctIndex: arr.indexOf(String(correctVal)) };
  }

  function buildSprintQuestion(kind) {
    if (kind === 'squares') {
      const variant = randInt(0, 2);
      if (variant === 0) {
        const n = randInt(12, 30);
        const ans = n * n;
        const { options, correctIndex } = makeDistinctOptions(ans, () => Math.max(2, n + randInt(-3, 3)) ** 2);
        return { prompt: `What is ${n}² ?`, options, correctIndex, exp: `${n} × ${n} = ${ans}` };
      }
      if (variant === 1) {
        const n = randInt(5, 14);
        const ans = n * n * n;
        const { options, correctIndex } = makeDistinctOptions(ans, () => ans + randInt(-25, 35));
        return { prompt: `Find the cube: ${n}³ = ?`, options, correctIndex, exp: `${n} × ${n} × ${n} = ${ans}` };
      }
      const n = randInt(13, 29);
      const sq = n * n;
      const { options, correctIndex } = makeDistinctOptions(n, () => n + randInt(-4, 4));
      return { prompt: `Find √${sq} = ?`, options, correctIndex, exp: `${n}² = ${sq}` };
    }
    if (kind === 'percent') {
      const pctList = [10, 12.5, 20, 25, 30, 40, 50, 75];
      const pct = pctList[randInt(0, pctList.length - 1)];
      const base = randInt(2, 12) * 40;
      const ans = Math.round((pct * base) / 100);
      const { options, correctIndex } = makeDistinctOptions(ans, () => ans + randInt(-20, 25));
      return { prompt: `Calculate ${pct}% of ${base}`, options, correctIndex, exp: `(${pct}/100) × ${base} = ${ans}` };
    }
    if (kind === 'algebra') {
      const x = randInt(2, 15);
      const a = randInt(2, 7);
      const b = randInt(3, 18);
      const rhs = a * x + b;
      const { options, correctIndex } = makeDistinctOptions(x, () => x + randInt(-4, 5));
      return { prompt: `Solve quickly: ${a}x + ${b} = ${rhs}. Find x`, options, correctIndex, exp: `${a}x = ${rhs - b} ⇒ x = ${x}` };
    }
    // JMI Number Series & Mental Ability
    const start = randInt(2, 12);
    const step1 = randInt(3, 8);
    const seq = [start];
    for (let k = 1; k <= 4; k++) seq.push(seq[k - 1] + step1 + (k - 1) * 2);
    const ans = seq[4] + step1 + 8;
    const { options, correctIndex } = makeDistinctOptions(ans, () => ans + randInt(-6, 8));
    return { prompt: `Next number in series: ${seq.join(', ')}, ?`, options, correctIndex, exp: `Differences increase by +2 each step (+${step1 + 8} next) ⇒ ${ans}` };
  }

  function generateSprintDeck(mode) {
    const subModes = ['squares', 'percent', 'algebra', 'series'];
    const qs = [];
    for (let i = 0; i < 10; i++) {
      const kind = mode === 'mixed' ? subModes[i % subModes.length] : mode;
      qs.push(buildSprintQuestion(kind));
    }
    return qs;
  }

  async function renderSpeedSprint(container) {
    const esc = global.ARAnalytics.escapeHtml;
    const modes = [
      { id: 'mixed', title: 'Mixed JMI Mental Maths', desc: 'All-in-one rapid fire mixing Roots, Percentages, Algebra & Series.' },
      { id: 'squares', title: 'Squares, Cubes & Roots', desc: '12²–30², 5³–14³ & square roots for instant recall.' },
      { id: 'percent', title: 'Percentages & Fraction Math', desc: 'Mental percentage & ratio shortcuts in under 15s.' },
      { id: 'algebra', title: 'Linear Equations Speed Drill', desc: 'Fast transposition equations matching Class 8 NCERT.' },
      { id: 'series', title: 'JMI Number Series & IQ', desc: 'Arithmetic & difference pattern series for JMI 9th Entrance.' }
    ];
    let highScores = await global.ARStorage.getKV('sprintHighScores', {});
    let activeSprint = null;
    let tickId = null;

    function stopSprintTick() {
      if (tickId !== null) {
        global.clearInterval(tickId);
        tickId = null;
      }
    }

    function drawMenu() {
      stopSprintTick();
      container.innerHTML = `
        <div class="page-header">
          <div>
            <span class="badge badge-navy">30s/Q Rapid Fire • Works Offline</span>
            <h1 class="page-title" style="margin-top:6px;">Speed Maths &amp; Mental Ability Sprint</h1>
            <p class="page-subtitle">Sharpen calculation speed for JMI Class 9 Entrance (10 questions per round).</p>
          </div>
          <button type="button" class="btn btn-secondary btn-sm" id="sp-back-btn">&larr; Back</button>
        </div>

        <div class="grid-2">
          ${modes.map((m) => `
            <button type="button" class="action-card" data-sp-start="${esc(m.id)}">
              <div>
                <span class="badge badge-sky">Best: ${highScores[m.id] || 0}/10</span>
                <h2 class="action-card-title" style="margin-top:10px;">${esc(m.title)}</h2>
                <p class="action-card-desc">${esc(m.desc)}</p>
              </div>
              <div class="action-card-meta"><span>10 Questions • 30s each</span><span>Start Sprint &rarr;</span></div>
            </button>
          `).join('')}
        </div>
      `;

      container.querySelector('#sp-back-btn')?.addEventListener('click', () => global.ARApp.goBack('practice'));
      container.querySelectorAll('[data-sp-start]').forEach((btn) => {
        btn.addEventListener('click', () => startMode(btn.getAttribute('data-sp-start')));
      });
    }

    function startMode(modeId) {
      const deck = generateSprintDeck(modeId);
      activeSprint = {
        modeId,
        title: modes.find((m) => m.id === modeId)?.title || 'Speed Sprint',
        deck,
        index: 0,
        score: 0,
        streak: 0,
        bestStreak: 0,
        wrongItems: [],
        startedAtMs: Date.now(),
        qSecondsLeft: 30,
        locked: false,
        chosenIdx: null
      };
      renderStep();
    }

    async function finishSprint() {
      stopSprintTick();
      const s = activeSprint;
      const elapsedSec = Math.max(5, Math.round((Date.now() - s.startedAtMs) / 1000));
      const prevBest = Number(highScores[s.modeId] || 0);
      if (s.score > prevBest) {
        highScores = { ...highScores, [s.modeId]: s.score };
        await global.ARStorage.setKV('sprintHighScores', highScores);
      }
      await global.ARStorage.addStudySeconds(elapsedSec);

      container.innerHTML = `
        <div class="stack" style="max-width:680px;margin:0 auto;gap:16px;">
          <div class="card card-navy" style="text-align:center;">
            <span class="badge badge-sky">Sprint Complete!</span>
            <h1 style="margin:10px 0 6px;">Score: ${s.score} / ${s.deck.length}</h1>
            <p style="color:var(--sky-100);margin:0 0 18px;">
              Time: ${elapsedSec}s • Max Streak: ${s.bestStreak} • Personal Best: ${highScores[s.modeId] || s.score}/10
            </p>
            <div class="row-wrap" style="justify-content:center;gap:10px;">
              <button type="button" class="btn btn-sky" id="sp-replay">Play Again</button>
              <button type="button" class="btn btn-secondary" id="sp-menu">All Sprint Modes</button>
              <button type="button" class="btn btn-subtle" id="sp-hub">&larr; Practice Hub</button>
            </div>
          </div>

          ${s.wrongItems.length > 0 ? `
            <div class="card">
              <h2 class="section-heading" style="margin:0 0 10px;">Review Wrong / Timed-Out (${s.wrongItems.length})</h2>
              <div class="stack" style="gap:8px;">
                ${s.wrongItems.map((w) => `
                  <div class="card card-compact">
                    <div style="font-weight:700;color:var(--navy-900);margin-bottom:4px;">${esc(w.prompt)}</div>
                    <div class="small-note">Your answer: <strong style="color:var(--danger-text);">${esc(w.chosenOpt)}</strong> &bull; Correct: <strong style="color:var(--success-text);">${esc(w.correctOpt)}</strong></div>
                    <div class="small-note" style="margin-top:4px;">${esc(w.exp)}</div>
                  </div>
                `).join('')}
              </div>
            </div>
          ` : `
            <div class="card card-sky" style="text-align:center;">
              <strong>10/10 Flawless Speed Run!</strong> Koi galti nahi hui.
            </div>
          `}
        </div>
      `;
      container.querySelector('#sp-replay')?.addEventListener('click', () => startMode(s.modeId));
      container.querySelector('#sp-menu')?.addEventListener('click', drawMenu);
      container.querySelector('#sp-hub')?.addEventListener('click', () => global.ARApp.navigate('practice'));
    }

    function renderStep() {
      stopSprintTick();
      const s = activeSprint;
      if (!s || s.index >= s.deck.length) {
        finishSprint();
        return;
      }
      const q = s.deck[s.index];
      const padId = 'sp-roughpad-host';

      container.innerHTML = `
        <div class="question-shell" style="max-width:740px;margin:0 auto;">
          <div class="row-wrap" style="justify-content:space-between;margin-bottom:12px;">
            <div>
              <span class="badge badge-navy">${esc(s.title)}</span>
              <span class="badge badge-sky" style="margin-left:6px;">Q ${s.index + 1}/${s.deck.length}</span>
              <span class="badge badge-success" style="margin-left:6px;">Streak: ${s.streak}</span>
            </div>
            <div class="row-wrap" style="gap:8px;">
              <span class="badge ${s.qSecondsLeft <= 8 ? 'badge-danger' : 'badge-warning'}" id="sp-timer">${s.qSecondsLeft}s</span>
              <button type="button" class="btn btn-secondary btn-sm" id="sp-quit">Quit</button>
            </div>
          </div>

          <div class="card">
            <div class="question-text">${esc(q.prompt)}</div>
            <div class="options-list">
              ${q.options.map((opt, idx) => {
                let cls = 'option-btn';
                if (s.locked) {
                  if (idx === q.correctIndex) cls += ' is-correct';
                  else if (idx === s.chosenIdx) cls += ' is-wrong';
                }
                return `
                  <button type="button" class="${cls}" data-sp-opt="${idx}" ${s.locked ? 'disabled' : ''}>
                    <span class="option-key">${['A', 'B', 'C', 'D'][idx]}</span>
                    <span class="option-label">${esc(opt)}</span>
                  </button>
                `;
              }).join('')}
            </div>

            ${s.locked ? `
              <div class="explanation-box ${s.chosenIdx === q.correctIndex ? 'is-correct' : 'is-wrong'}">
                <strong>${s.chosenIdx === q.correctIndex ? 'Fast & Correct!' : 'Answer Check:'}</strong> ${esc(q.exp)}
              </div>
              <div style="margin-top:12px;display:flex;justify-content:flex-end;">
                <button type="button" class="btn btn-primary" id="sp-next-q">${s.index < s.deck.length - 1 ? 'Next Question →' : 'See Results'}</button>
              </div>
            ` : ''}

            <details style="margin-top:14px;">
              <summary style="cursor:pointer;font-weight:700;color:var(--navy-900);">Open Quick Rough Pad (Apple Pencil / Touch)</summary>
              <div id="${padId}" style="margin-top:10px;"></div>
            </details>
          </div>
        </div>
      `;

      const detailsEl = container.querySelector('details');
      let padMounted = false;
      detailsEl?.addEventListener('toggle', () => {
        if (detailsEl.open && !padMounted) {
          padMounted = true;
          createRoughPadWidget(container.querySelector(`#${padId}`));
        }
      });

      container.querySelector('#sp-quit')?.addEventListener('click', drawMenu);
      container.querySelector('#sp-next-q')?.addEventListener('click', () => {
        s.index++;
        s.qSecondsLeft = 30;
        s.locked = false;
        s.chosenIdx = null;
        renderStep();
      });

      container.querySelectorAll('[data-sp-opt]').forEach((btn) => {
        btn.addEventListener('click', () => {
          if (s.locked) return;
          stopSprintTick();
          s.locked = true;
          s.chosenIdx = Number(btn.getAttribute('data-sp-opt'));
          if (s.chosenIdx === q.correctIndex) {
            s.score++;
            s.streak++;
            s.bestStreak = Math.max(s.bestStreak, s.streak);
          } else {
            s.streak = 0;
            s.wrongItems.push({
              prompt: q.prompt,
              chosenOpt: q.options[s.chosenIdx] ?? '—',
              correctOpt: q.options[q.correctIndex] ?? '—',
              exp: q.exp || ''
            });
          }
          renderStep();
        });
      });

      if (!s.locked) {
        tickId = global.setInterval(() => {
          if (!container.querySelector('#sp-timer')) {
            stopSprintTick();
            return;
          }
          s.qSecondsLeft--;
          const tEl = container.querySelector('#sp-timer');
          if (tEl) {
            tEl.textContent = `${Math.max(0, s.qSecondsLeft)}s`;
            tEl.className = `badge ${s.qSecondsLeft <= 8 ? 'badge-danger' : 'badge-warning'}`;
          }
          if (s.qSecondsLeft <= 0) {
            stopSprintTick();
            s.locked = true;
            s.chosenIdx = null;
            s.streak = 0;
            s.wrongItems.push({
              prompt: q.prompt,
              chosenOpt: 'Timed out (30s)',
              correctOpt: q.options[q.correctIndex] ?? '—',
              exp: q.exp || ''
            });
            renderStep();
          }
        }, 1000);
      }
    }

    drawMenu();
  }

  /* =========================================================
     4. Floating Pomodoro Study Focus Timer (30m default + Custom + Loop Popup)
     ========================================================= */
  const FOCUS_LS_KEY = 'ar_focus_timer_v1';
  const focusState = {
    modeLabel: 'Deep Study',
    totalSec: 30 * 60,
    remainingSec: 30 * 60,
    endAtMs: null,
    running: false,
    intervalId: null,
    loggedChunkSec: 0
  };

  function persistFocusState() {
    try {
      if (!focusState.running && focusState.remainingSec === focusState.totalSec) {
        global.localStorage?.removeItem(FOCUS_LS_KEY);
        return;
      }
      global.localStorage?.setItem(FOCUS_LS_KEY, JSON.stringify({
        modeLabel: focusState.modeLabel,
        totalSec: focusState.totalSec,
        remainingSec: focusState.remainingSec,
        endAtMs: focusState.endAtMs,
        running: focusState.running,
        loggedChunkSec: focusState.loggedChunkSec
      }));
    } catch (_e) {}
  }

  function playGentleChime() {
    try {
      const AudioCtx = global.AudioContext || global.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(587.33, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.35);
      gain.gain.setValueAtTime(0.14, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.8);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.85);
    } catch (_err) {}
  }

  function formatMmSs(sec) {
    const clean = Math.max(0, Math.floor(sec));
    const m = Math.floor(clean / 60);
    const s = clean % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  function renderFloatingFocusDock() {
    let dock = document.getElementById('ar-focus-dock');
    const heroFocusPill = document.getElementById('dash-hero-focus-live');
    if (heroFocusPill) {
      if (focusState.running) {
        heroFocusPill.textContent = `🎯 Focus: ${formatMmSs(focusState.remainingSec)}`;
        heroFocusPill.classList.remove('hidden');
      } else if (focusState.remainingSec < focusState.totalSec && focusState.remainingSec > 0) {
        heroFocusPill.textContent = `⏸ Focus Paused: ${formatMmSs(focusState.remainingSec)}`;
        heroFocusPill.classList.remove('hidden');
      } else {
        heroFocusPill.classList.add('hidden');
      }
    }
    if (!focusState.running && focusState.remainingSec === focusState.totalSec) {
      if (dock) dock.remove();
      return;
    }
    if (!dock) {
      dock = document.createElement('div');
      dock.id = 'ar-focus-dock';
      dock.className = 'focus-dock';
      document.body.appendChild(dock);
    }
    const esc = global.ARAnalytics?.escapeHtml || ((s) => String(s || ''));
    dock.innerHTML = `
      <button type="button" class="btn btn-subtle btn-sm" id="fd-open-modal" style="padding:3px 8px;">🎯 ${esc(focusState.modeLabel)}</button>
      <strong class="focus-dock-time">${formatMmSs(focusState.remainingSec)}</strong>
      <button type="button" class="btn btn-secondary btn-sm" id="fd-toggle">${focusState.running ? 'Pause' : 'Resume'}</button>
      <button type="button" class="btn btn-ghost btn-sm" style="color:#fff;" id="fd-stop" title="Stop Timer">&times;</button>
    `;
    dock.querySelector('#fd-open-modal')?.addEventListener('click', () => openFocusTimerModal());
    dock.querySelector('#fd-toggle')?.addEventListener('click', () => {
      if (focusState.running) pauseFocusTimer();
      else startFocusTimer();
    });
    dock.querySelector('#fd-stop')?.addEventListener('click', () => {
      stopAndResetFocusTimer();
    });
  }

  function pauseFocusTimer() {
    if (focusState.endAtMs && focusState.running) {
      focusState.remainingSec = Math.max(0, Math.ceil((focusState.endAtMs - Date.now()) / 1000));
    }
    focusState.running = false;
    focusState.endAtMs = null;
    if (focusState.intervalId) {
      global.clearInterval(focusState.intervalId);
      focusState.intervalId = null;
    }
    persistFocusState();
    renderFloatingFocusDock();
  }

  function stopAndResetFocusTimer() {
    pauseFocusTimer();
    focusState.remainingSec = focusState.totalSec;
    persistFocusState();
    renderFloatingFocusDock();
  }

  async function completeFocusSession() {
    const completedTotalSec = focusState.totalSec;
    const completedMins = Math.max(1, Math.round(completedTotalSec / 60));
    const completedLabel = focusState.modeLabel;
    pauseFocusTimer();
    focusState.remainingSec = focusState.totalSec;
    persistFocusState();
    renderFloatingFocusDock();
    playGentleChime();
    try {
      global.ARSpeech?.speak?.(`MashaAllah Ali! ${completedMins} minute ${completedLabel} poora ho gaya. Kya aap phir se timer lagana chahte hain?`, 'hi-IN');
    } catch (_e) {}

    if (completedLabel !== 'Break Time') {
      global.ARStorage?.recordAppActivity?.({ focusSec: completedTotalSec, focusSessions: 1 }).catch(() => {});
      if (navigator.onLine && global.ARApi?.getCsrfToken?.()) {
        global.ARApi.postTelemetry({
          dateKey: global.ARStorage?.todayKey?.(),
          focusSecDelta: completedTotalSec,
          focusSessionsDelta: 1,
          route: history.state?.route || 'dashboard'
        }).catch(() => {});
      }
    }

    if (global.ARApp?.openCustomDialog) {
      const dlgBody = global.ARApp.openCustomDialog(
        '⏰ Focus Timer Complete!',
        `
          <div class="stack" style="gap:12px;text-align:center;">
            <span class="badge badge-success" style="align-self:center;">✓ ${completedMins} Min ${completedLabel} Done!</span>
            <p style="margin:0;color:var(--navy-900);font-weight:700;">Bahut badhiya Ali! Kya ab naya Focus Timer lagana hai?</p>
            <div class="row-wrap" style="justify-content:center;gap:8px;">
              <button type="button" class="btn btn-primary" id="fc-again-30">Set 30m Again</button>
              <button type="button" class="btn btn-secondary btn-sm" id="fc-again-45">Set 45m</button>
              <button type="button" class="btn btn-secondary btn-sm" id="fc-again-15">Set 15m</button>
              <button type="button" class="btn btn-subtle btn-sm" id="fc-again-break">5m Break</button>
            </div>
          </div>
        `,
        [{ label: 'Done for Now', className: 'btn btn-subtle', close: true }]
      );
      dlgBody?.querySelector('#fc-again-30')?.addEventListener('click', () => {
        global.ARApp.closeDialog();
        startFocusTimer(30, 'Deep Study');
      });
      dlgBody?.querySelector('#fc-again-45')?.addEventListener('click', () => {
        global.ARApp.closeDialog();
        startFocusTimer(45, 'Deep Study');
      });
      dlgBody?.querySelector('#fc-again-15')?.addEventListener('click', () => {
        global.ARApp.closeDialog();
        startFocusTimer(15, 'Revision Sprint');
      });
      dlgBody?.querySelector('#fc-again-break')?.addEventListener('click', () => {
        global.ARApp.closeDialog();
        startFocusTimer(5, 'Break Time');
      });
    } else {
      global.ARApp?.showToast?.(`${completedMins}m ${completedLabel} complete! Set timer again?`, 'success');
    }
  }

  function startFocusTimer(minutes = null, label = null) {
    if (typeof minutes === 'number' && minutes > 0) {
      focusState.totalSec = Math.round(minutes * 60);
      focusState.remainingSec = focusState.totalSec;
      focusState.endAtMs = null;
    }
    if (label) focusState.modeLabel = label;
    if (focusState.running && focusState.intervalId) return;
    focusState.running = true;
    focusState.endAtMs = Date.now() + (focusState.remainingSec * 1000);
    persistFocusState();
    renderFloatingFocusDock();

    focusState.intervalId = global.setInterval(() => {
      if (!focusState.running) return;
      focusState.remainingSec = Math.max(0, Math.ceil((focusState.endAtMs - Date.now()) / 1000));
      focusState.loggedChunkSec += 1;
      if (focusState.loggedChunkSec >= 60) {
        focusState.loggedChunkSec = 0;
        if (focusState.modeLabel !== 'Break Time') {
          global.ARStorage?.addStudySeconds?.(60).catch(() => {});
        }
      }
      renderFloatingFocusDock();
      if (focusState.remainingSec <= 0) {
        completeFocusSession();
      }
    }, 1000);
  }

  function restoreFocusTimer() {
    try {
      const raw = global.localStorage?.getItem(FOCUS_LS_KEY);
      if (!raw) return;
      const saved = JSON.parse(raw);
      if (!saved || !saved.totalSec) return;
      focusState.modeLabel = saved.modeLabel || 'Deep Study';
      focusState.totalSec = Number(saved.totalSec) || (30 * 60);
      focusState.loggedChunkSec = Number(saved.loggedChunkSec) || 0;
      if (saved.running && saved.endAtMs) {
        const rem = Math.ceil((Number(saved.endAtMs) - Date.now()) / 1000);
        if (rem <= 0) {
          focusState.remainingSec = 0;
          completeFocusSession();
        } else {
          focusState.remainingSec = rem;
          startFocusTimer(null, focusState.modeLabel);
        }
      } else if (Number(saved.remainingSec) > 0 && Number(saved.remainingSec) < focusState.totalSec) {
        focusState.remainingSec = Number(saved.remainingSec);
        focusState.running = false;
        renderFloatingFocusDock();
      }
    } catch (_e) {}
  }

  function openFocusTimerModal() {
    const dlgBody = global.ARApp.openCustomDialog(
      '🎯 Focus Study Timer',
      `
        <div class="stack" style="gap:14px;text-align:center;">
          <p class="small-note" style="margin:0;">Padhte waqt timer lagayein — Parent &amp; aap dono apna Effective Focus Time dekh sakte hain. Timer poora hone par naya timer set karne ka popup aayega.</p>
          <div style="font-size:2.6rem;font-weight:800;color:var(--navy-900);">${formatMmSs(focusState.remainingSec)}</div>
          <div class="row-wrap" style="justify-content:center;gap:8px;">
            <button type="button" class="btn btn-primary" id="ft-30">30m Focus</button>
            <button type="button" class="btn btn-secondary btn-sm" id="ft-15">15m Quick</button>
            <button type="button" class="btn btn-secondary btn-sm" id="ft-45">45m Deep</button>
            <button type="button" class="btn btn-secondary btn-sm" id="ft-60">60m Exam</button>
            <button type="button" class="btn btn-subtle btn-sm" id="ft-05">5m Break</button>
          </div>
          <div class="row-wrap" style="justify-content:center;gap:8px;align-items:center;">
            <input id="ft-custom-min" type="number" min="1" max="180" class="input" style="max-width:95px;text-align:center;" value="30" aria-label="Custom minutes">
            <button type="button" class="btn btn-sky btn-sm" id="ft-custom-go">Start Custom Min</button>
          </div>
          ${focusState.running ? `<button type="button" class="btn btn-danger btn-sm" id="ft-stop">Stop Current Timer</button>` : ''}
        </div>
      `,
      [{ label: 'Close', className: 'btn btn-secondary', close: true }]
    );
    const launch = (mins, lbl) => {
      global.ARApp.closeDialog();
      startFocusTimer(mins, lbl);
    };
    dlgBody.querySelector('#ft-30')?.addEventListener('click', () => launch(30, 'Deep Study'));
    dlgBody.querySelector('#ft-15')?.addEventListener('click', () => launch(15, 'Revision Sprint'));
    dlgBody.querySelector('#ft-45')?.addEventListener('click', () => launch(45, 'Deep Study'));
    dlgBody.querySelector('#ft-60')?.addEventListener('click', () => launch(60, 'Exam Sprint'));
    dlgBody.querySelector('#ft-05')?.addEventListener('click', () => launch(5, 'Break Time'));
    dlgBody.querySelector('#ft-custom-go')?.addEventListener('click', () => {
      const m = Math.max(1, Math.min(180, Number(dlgBody.querySelector('#ft-custom-min')?.value || 30)));
      launch(m, `${m}m Focus`);
    });
    dlgBody.querySelector('#ft-stop')?.addEventListener('click', () => {
      stopAndResetFocusTimer();
      global.ARApp.closeDialog();
    });
  }

  /* =========================================================
     5. Smart Memory Revision Queue & JMI 2027 100-Marks Meter
     ========================================================= */
  function computeMemoryRevisionQueue({ subjects = [], chapterStates = {}, chapterStats = {}, mistakes = [], allowedChapterIds = null }) {
    const allowedSet = allowedChapterIds instanceof Set
      ? allowedChapterIds
      : (Array.isArray(allowedChapterIds) && allowedChapterIds.length > 0 ? new Set(allowedChapterIds) : null);
    const queue = [];

    for (const sub of subjects) {
      for (const ch of (sub.chapters || [])) {
        if (allowedSet && !allowedSet.has(ch.id)) continue;
        const stats = chapterStats[ch.id] || {};
        const pendingMistakes = mistakes.filter((m) => !m.revised && m.chapter === ch.id).length;

        // Only include chapters that were ACTUALLY attempted/tested (never unassigned/just-visited chapters!)
        if (!stats.attemptsCount || stats.attemptsCount <= 0) continue;

        let priority = 0;
        let reason = '';
        let badgeCls = 'badge-sky';

        if (stats.accuracy < 80) {
          priority += 60 + (80 - stats.accuracy);
          reason = `Accuracy ${stats.accuracy}% (<80% — Revise)`;
          badgeCls = 'badge-danger';
        } else if (stats.accuracy < 90) {
          priority += 35 + (90 - stats.accuracy);
          reason = `Accuracy ${stats.accuracy}% (80–89% — Sunday Rev)`;
          badgeCls = 'badge-warning';
        } else if (pendingMistakes > 0) {
          priority += 20 + pendingMistakes * 5;
          reason = `${pendingMistakes} unrevised mistake${pendingMistakes > 1 ? 's' : ''}`;
          badgeCls = 'badge-warning';
        }

        if (priority > 0) {
          queue.push({
            chapter: ch,
            subjectName: sub.shortName || sub.name,
            reason,
            badgeCls,
            priority,
            tab: pendingMistakes > 0 ? 'revision' : 'test'
          });
        }
      }
    }

    return queue.sort((a, b) => b.priority - a.priority).slice(0, 6);
  }

  function computeJmiEntranceScoreboard(summary, targetDateIso = '2027-05-15') {
    const targetMs = new Date(`${targetDateIso}T09:00:00`).getTime();
    const daysLeft = Number.isFinite(targetMs) ? Math.max(0, Math.ceil((targetMs - Date.now()) / 86400000)) : 0;

    const groups = [
      { key: 'math', label: 'Mathematics', maxMarks: 30, ids: new Set(['math-old', 'math-new']) },
      { key: 'science', label: 'Science', maxMarks: 25, ids: new Set(['science-old', 'science-new']) },
      { key: 'english', label: 'English', maxMarks: 25, ids: new Set(['english-grammar', 'supplementary']) },
      { key: 'sst', label: 'Social Science', maxMarks: 20, ids: new Set(['history', 'geography', 'civics', 'exploring-society']) }
    ];

    const pillars = groups.map((g) => {
      const subs = (summary.subjectStats || []).filter((s) => g.ids.has(s.id));
      const totalCh = subs.reduce((sum, s) => sum + (s.totalChapters || 0), 0);
      const doneCh = subs.reduce((sum, s) => sum + (s.completedChapters || 0), 0);
      const accSubs = subs.filter((s) => s.accuracy !== null);
      const avgAcc = accSubs.length > 0
        ? Math.round(accSubs.reduce((sum, s) => sum + s.accuracy, 0) / accSubs.length)
        : 0;
      const compRatio = totalCh > 0 ? (doneCh / totalCh) : 0;
      // Blend accuracy (70%) + chapter completion (30%) for projected readiness out of maxMarks
      const readinessRatio = accSubs.length > 0 ? (avgAcc / 100) * 0.7 + compRatio * 0.3 : compRatio * 0.6;
      const projectedMarks = Math.min(g.maxMarks, Math.round(readinessRatio * g.maxMarks));
      return {
        ...g,
        avgAcc,
        doneCh,
        totalCh,
        projectedMarks,
        pct: Math.round((projectedMarks / g.maxMarks) * 100)
      };
    });

    const totalProjected = pillars.reduce((sum, p) => sum + p.projectedMarks, 0);
    return {
      targetDateIso,
      daysLeft,
      totalProjected,
      pillars
    };
  }

  global.ARStudentTools = {
    createRoughPadWidget,
    renderFormulaVault,
    renderSpeedSprint,
    openFocusTimerModal,
    startFocusTimer,
    pauseFocusTimer,
    restoreFocusTimer,
    getFocusStatus: () => ({
      running: focusState.running,
      remainingSec: focusState.remainingSec,
      totalSec: focusState.totalSec,
      modeLabel: focusState.modeLabel
    }),
    computeMemoryRevisionQueue,
    computeJmiEntranceScoreboard
  };
})(window);
