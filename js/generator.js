/* =========================================================
   ALI RAJA | generator.js
   JMI / AMU Class 9 Entrance Rotational Engine &
   Deterministic 500-Question Math / Numerical Science Generator
   ========================================================= */

(function (global) {
  'use strict';

  function hashSeed(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function makeRng(seedStr) {
    let s = hashSeed(seedStr) || 123456789;
    return function next() {
      s ^= s << 13;
      s ^= s >>> 17;
      s ^= s << 5;
      return (s >>> 0) / 4294967296;
    };
  }

  function randInt(rng, min, max) {
    return min + Math.floor(rng() * (max - min + 1));
  }

  function gcd(a, b) {
    let x = Math.abs(a);
    let y = Math.abs(b);
    while (y !== 0) {
      const t = x % y;
      x = y;
      y = t;
    }
    return x || 1;
  }

  function fracStr(num, den) {
    if (den < 0) {
      num = -num;
      den = -den;
    }
    const g = gcd(num, den);
    num /= g;
    den /= g;
    return den === 1 ? String(num) : `${num}/${den}`;
  }

  function buildUniqueOptions(correctVal, candidateDistractors, rng, formatFn = String) {
    const correctText = formatFn(correctVal);
    const seen = new Set([correctText]);
    const distractors = [];

    for (const d of candidateDistractors) {
      const txt = formatFn(d);
      if (txt && !seen.has(txt)) {
        seen.add(txt);
        distractors.push(txt);
        if (distractors.length === 3) break;
      }
    }

    let step = 1;
    while (distractors.length < 3) {
      const numeric = Number(correctVal);
      const fallback = Number.isFinite(numeric)
        ? formatFn(numeric + (step % 2 === 0 ? step : -step))
        : `${correctText} (${step})`;
      if (!seen.has(fallback)) {
        seen.add(fallback);
        distractors.push(fallback);
      }
      step++;
    }

    const combined = [correctText, ...distractors];
    const indices = [0, 1, 2, 3];
    for (let i = indices.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [indices[i], indices[j]] = [indices[j], indices[i]];
    }
    const options = indices.map((idx) => combined[idx]);
    const correctIndex = indices.indexOf(0);
    return { options, correctIndex };
  }

  function shuffleArray(items) {
    const copy = [...items];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  function shuffleOptionsForQuestion(q) {
    if (!q || !Array.isArray(q.options) || q.options.length !== 4) return q;
    const indices = [0, 1, 2, 3];
    for (let i = indices.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [indices[i], indices[j]] = [indices[j], indices[i]];
    }
    return {
      ...q,
      options: indices.map((idx) => q.options[idx]),
      correctIndex: indices.indexOf(q.correctIndex)
    };
  }

  const GENERATOR_TEMPLATES = {
    'math-old-01': (rng, v) => {
      if (v % 3 === 0) {
        const a = randInt(rng, 2, 11);
        const b = randInt(rng, a + 1, 17);
        const g = gcd(a, b);
        const n = a / g;
        const d = b / g;
        const ans = `-${d}/${n}`;
        const { options, correctIndex } = buildUniqueOptions(
          ans,
          [`${d}/${n}`, `${n}/${d}`, `-${n}/${d}`, `-${d + 1}/${n}`],
          rng
        );
        return {
          topic: 'Additive & Multiplicative Inverse',
          difficulty: 'Easy',
          question: `What is the multiplicative inverse (reciprocal) of -${n}/${d}?`,
          options,
          correctIndex,
          explanation: `Keep the negative sign and swap numerator and denominator: reciprocal of -${n}/${d} is -${d}/${n}.`,
          concept: 'Reciprocal of -a/b is -b/a.'
        };
      }
      if (v % 3 === 1) {
        const p = randInt(rng, 1, 5);
        const q = randInt(rng, 4, 9);
        const r = randInt(rng, 1, 5);
        const s = randInt(rng, 4, 9);
        const sum = fracStr(p * s + r * q, q * s);
        const { options, correctIndex } = buildUniqueOptions(
          sum,
          [fracStr(p + r, q + s), fracStr(p * s - r * q, q * s), fracStr(p * r, q * s), fracStr(p * s + r * q + 1, q * s)],
          rng
        );
        return {
          topic: 'Operations on Rational Numbers',
          difficulty: 'Moderate',
          question: `Evaluate: ${p}/${q} + ${r}/${s}`,
          options,
          correctIndex,
          explanation: `Common denominator is ${q * s}: (${p * s} + ${r * q}) / ${q * s} = ${sum}.`,
          concept: 'Use a common denominator before adding fractions.'
        };
      }
      const a = randInt(rng, 1, 4);
      const b = randInt(rng, a + 2, 8);
      const mid = fracStr(a * 2 + 1, b * 2);
      const { options, correctIndex } = buildUniqueOptions(
        mid,
        [fracStr(a, b), fracStr(a + 1, b), fracStr(a + 2, b * 2), fracStr(a * 2 + 3, b * 2)],
        rng
      );
      return {
        topic: 'Rational Numbers Between Two Numbers',
        difficulty: 'Moderate',
        question: `Find the rational number lying exactly halfway between ${a}/${b} and ${a + 1}/${b}.`,
        options,
        correctIndex,
        explanation: `Midpoint = (${a}/${b} + ${a + 1}/${b}) / 2 = ${mid}.`,
        concept: 'Midpoint between x and y is (x + y) / 2.'
      };
    },

    'math-old-02': (rng, v) => {
      const x = randInt(rng, 2, 18);
      if (v % 2 === 0) {
        const a = randInt(rng, 2, 9);
        const b = randInt(rng, 3, 25);
        const rhs = a * x + b;
        const { options, correctIndex } = buildUniqueOptions(x, [x + 1, x - 1, x + 2, x + 3], rng);
        return {
          topic: 'Solving Linear Equations',
          difficulty: 'Easy',
          question: `Solve for x: ${a}x + ${b} = ${rhs}`,
          options,
          correctIndex,
          explanation: `${a}x = ${rhs} - ${b} = ${a * x}, so x = ${a * x} / ${a} = ${x}.`,
          concept: 'Transpose constant terms first, then divide by coefficient.'
        };
      }
      const n = randInt(rng, 10, 45);
      const sum = 3 * n + 3;
      const largest = n + 2;
      const { options, correctIndex } = buildUniqueOptions(largest, [n, n + 1, n + 3, n + 4], rng);
      return {
        topic: 'Word Problems on Consecutive Numbers',
        difficulty: 'Moderate',
        question: `The sum of three consecutive integers is ${sum}. What is the largest integer?`,
        options,
        correctIndex,
        explanation: `x + (x+1) + (x+2) = ${sum} => 3x + 3 = ${sum} => x = ${n}. Largest = ${n} + 2 = ${largest}.`,
        concept: 'Represent consecutive integers as x, x + 1, x + 2.'
      };
    },

    'math-old-03': (rng, v) => {
      if (v % 3 === 0) {
        const sides = randInt(rng, 5, 220);
        const sum = (sides - 2) * 180;
        const { options, correctIndex } = buildUniqueOptions(sum, [sum - 180, sum + 180, sides * 180, 360], rng, (val) => `${val} degrees`);
        return {
          topic: 'Polygon Angle Sum Property',
          difficulty: 'Easy',
          question: `What is the sum of all interior angles of a convex polygon with ${sides} sides?`,
          options,
          correctIndex,
          explanation: `Interior angle sum = (n - 2) x 180 = (${sides} - 2) x 180 = ${sum} degrees.`,
          concept: 'Interior angle sum = (n - 2) x 180 degrees.'
        };
      }
      if (v % 3 === 1) {
        const a = randInt(rng, 40, 115);
        const b = randInt(rng, 50, 120);
        const c = randInt(rng, 45, 110);
        const d = 360 - (a + b + c);
        if (d > 15 && d < 175) {
          const { options, correctIndex } = buildUniqueOptions(d, [d + 10, d - 10, 180 - d > 0 ? 180 - d : d + 20, d + 15], rng, (val) => `${val} degrees`);
          return {
            topic: 'Angle Sum of Quadrilateral',
            difficulty: 'Easy',
            question: `Three interior angles of a quadrilateral measure ${a} degrees, ${b} degrees, and ${c} degrees. Find the fourth angle.`,
            options,
            correctIndex,
            explanation: `Sum of angles in a quadrilateral is 360 degrees: 360 - (${a} + ${b} + ${c}) = ${d} degrees.`,
            concept: 'Sum of the 4 interior angles of a quadrilateral is 360 degrees.'
          };
        }
      }
      const angA = randInt(rng, 25, 155);
      const angB = 180 - angA;
      const { options, correctIndex } = buildUniqueOptions(angB, [angA, angB + 10, Math.max(10, angB - 10), 360 - angA], rng, (val) => `${val} degrees`);
      return {
        topic: 'Parallelogram Adjacent Angles',
        difficulty: 'Moderate',
        question: `In a parallelogram PQRS, if angle P = ${angA} degrees (variant #${v}), find its adjacent angle Q.`,
        options,
        correctIndex,
        explanation: `Adjacent angles of a parallelogram are supplementary: 180 - ${angA} = ${angB} degrees.`,
        concept: 'Adjacent angles of a parallelogram add up to 180 degrees.'
      };
    },

    'math-old-05': (rng) => {
      const a = randInt(rng, 6, 20);
      const b = randInt(rng, 8, 25);
      const c = randInt(rng, 10, 30);
      const d = randInt(rng, 5, 22);
      const e = randInt(rng, 12, 35);
      const nums = [a, b, c, d, e];
      const range = Math.max(...nums) - Math.min(...nums);
      const { options, correctIndex } = buildUniqueOptions(range, [range + 2, range - 1, Math.max(...nums), Math.min(...nums)], rng);
      return {
        topic: 'Range of Data',
        difficulty: 'Easy',
        question: `Find the range of the observations: ${nums.join(', ')}.`,
        options,
        correctIndex,
        explanation: `Range = Max (${Math.max(...nums)}) - Min (${Math.min(...nums)}) = ${range}.`,
        concept: 'Range = Highest observation - Lowest observation.'
      };
    },

    'math-old-06': (rng, v) => {
      const n = randInt(rng, 11, 240);
      if (v % 3 === 0) {
        const sq = n * n;
        const { options, correctIndex } = buildUniqueOptions(n, [n + 1, n - 1, n + 2, n - 2], rng);
        return {
          topic: 'Square Roots',
          difficulty: 'Easy',
          question: `What is the square root of ${sq}?`,
          options,
          correctIndex,
          explanation: `${n} x ${n} = ${sq}, so sqrt(${sq}) = ${n}.`,
          concept: 'Square root reverses squaring.'
        };
      }
      if (v % 3 === 1) {
        const k = randInt(rng, 6, 220);
        const between = 2 * k;
        const { options, correctIndex } = buildUniqueOptions(between, [between + 1, between - 1, k, k * 2 + 2], rng);
        return {
          topic: 'Properties of Square Numbers',
          difficulty: 'Moderate',
          question: `How many non-square natural numbers lie between ${k}^2 and ${k + 1}^2?`,
          options,
          correctIndex,
          explanation: `There are 2n natural numbers between n^2 and (n+1)^2: 2 x ${k} = ${between}.`,
          concept: 'Count between n^2 and (n+1)^2 is 2n.'
        };
      }
      const m = randInt(rng, 5, 220);
      const oddSum = m * m;
      const { options, correctIndex } = buildUniqueOptions(oddSum, [oddSum + m, oddSum - m, 2 * m, (m + 1) * (m + 1)], rng);
      return {
        topic: 'Sum of Odd Natural Numbers',
        difficulty: 'Easy',
        question: `What is the sum of the first ${m} consecutive odd natural numbers starting from 1?`,
        options,
        correctIndex,
        explanation: `The sum of the first n odd natural numbers equals n^2 = ${m}^2 = ${oddSum}.`,
        concept: '1 + 3 + 5 + ... (n terms) = n^2.'
      };
    },

    'math-old-07': (rng, v) => {
      if (v % 2 === 0) {
        const n = randInt(rng, 3, 280);
        const cube = n * n * n;
        const { options, correctIndex } = buildUniqueOptions(n, [n + 1, n - 1, n + 2, n + 3], rng);
        return {
          topic: 'Cubes and Cube Roots',
          difficulty: 'Easy',
          question: `Find the cube root of ${cube.toLocaleString('en-US')}.`,
          options,
          correctIndex,
          explanation: `${n}^3 = ${cube}, so cbrt(${cube}) = ${n}.`,
          concept: 'Prime factorisation in triples gives the cube root.'
        };
      }
      const num = randInt(rng, 12, 650);
      const u = num % 10;
      const unitCube = (u * u * u) % 10;
      const { options, correctIndex } = buildUniqueOptions(unitCube, [(unitCube + 1) % 10, (unitCube + 2) % 10, (unitCube + 3) % 10, (unitCube + 4) % 10], rng);
      return {
        topic: 'Unit Digit of Cubes',
        difficulty: 'Easy',
        question: `What is the unit digit of the cube of ${num}?`,
        options,
        correctIndex,
        explanation: `Unit digit of ${num} is ${u}, and ${u}^3 = ${u * u * u}, which ends in ${unitCube}.`,
        concept: 'Unit digit of n^3 depends only on the unit digit of n.'
      };
    },

    'math-old-08': (rng, v) => {
      if (v % 2 === 0) {
        const cp = randInt(rng, 4, 30) * 100;
        const pct = [10, 12, 15, 20, 25][v % 5];
        const sp = cp + (cp * pct) / 100;
        const { options, correctIndex } = buildUniqueOptions(sp, [cp + pct, sp + 50, sp - 50, cp - (cp * pct) / 100], rng, (val) => `Rs. ${val}`);
        return {
          topic: 'Profit and Loss',
          difficulty: 'Moderate',
          question: `An item is bought for Rs. ${cp} and sold at a profit of ${pct}%. Find its selling price.`,
          options,
          correctIndex,
          explanation: `Profit = ${pct}% of ${cp} = Rs. ${(cp * pct) / 100}. Selling Price = ${cp} + ${(cp * pct) / 100} = Rs. ${sp}.`,
          concept: 'SP = CP x (100 + Profit%) / 100.'
        };
      }
      const p = randInt(rng, 2, 15) * 1000;
      const r = randInt(rng, 4, 12);
      const t = randInt(rng, 2, 5);
      const si = (p * r * t) / 100;
      const { options, correctIndex } = buildUniqueOptions(si, [si + 100, si - 100, (p * r) / 100, si * 2], rng, (val) => `Rs. ${val}`);
      return {
        topic: 'Simple Interest',
        difficulty: 'Easy',
        question: `Find the Simple Interest on Rs. ${p} at ${r}% per annum for ${t} years.`,
        options,
        correctIndex,
        explanation: `SI = (P x R x T) / 100 = (${p} x ${r} x ${t}) / 100 = Rs. ${si}.`,
        concept: 'SI = (P x R x T) / 100.'
      };
    },

    'math-old-09': (rng, v) => {
      if (v % 2 === 0) {
        const a = randInt(rng, 15, 95);
        const b = randInt(rng, 2, 9);
        const ans = (a + b) * (a + b) - (a - b) * (a - b);
        const { options, correctIndex } = buildUniqueOptions(ans, [ans + 4, 2 * a * b, a * a - b * b, ans - 2], rng);
        return {
          topic: 'Standard Algebraic Identities',
          difficulty: 'Moderate',
          question: `Using algebraic identities, evaluate (${a + b})^2 - (${a - b})^2.`,
          options,
          correctIndex,
          explanation: `Using x^2 - y^2 = (x + y)(x - y): (${a + b} + ${a - b})(${a + b} - (${a - b})) = ${2 * a} x ${2 * b} = ${ans}.`,
          concept: '(a+b)^2 - (a-b)^2 = 4ab.'
        };
      }
      const s = randInt(rng, 4, 12);
      const ans = s * s - 2;
      const { options, correctIndex } = buildUniqueOptions(ans, [s * s, s * s + 2, s * s - 4, 2 * s], rng);
      return {
        topic: 'Identity Applications',
        difficulty: 'Difficult',
        question: `If x + 1/x = ${s}, find the value of x^2 + 1/x^2.`,
        options,
        correctIndex,
        explanation: `Square both sides: x^2 + 2 + 1/x^2 = ${s * s}, so x^2 + 1/x^2 = ${s * s} - 2 = ${ans}.`,
        concept: 'x^2 + 1/x^2 = (x + 1/x)^2 - 2.'
      };
    },

    'math-old-10': (rng) => {
      const f = randInt(rng, 4, 42);
      const vtx = randInt(rng, 4, 42);
      const e = f + vtx - 2;
      const { options, correctIndex } = buildUniqueOptions(e, [e + 2, e - 2, f + vtx, e + 1], rng);
      return {
        topic: "Euler's Formula",
        difficulty: 'Easy',
        question: `A convex polyhedron has ${f} faces and ${vtx} vertices. Using Euler's formula, find its number of edges.`,
        options,
        correctIndex,
        explanation: `F + V - E = 2 => ${f} + ${vtx} - E = 2 => E = ${f + vtx} - 2 = ${e}.`,
        concept: 'F + V - E = 2.'
      };
    },

    'math-old-11': (rng, v) => {
      if (v % 2 === 0) {
        const a = randInt(rng, 6, 20);
        const b = randInt(rng, 6, 20);
        const h = randInt(rng, 2, 12) * 2;
        const area = ((a + b) * h) / 2;
        const { options, correctIndex } = buildUniqueOptions(area, [(a + b) * h, area + h, a * b, area / 2], rng, (val) => `${val} sq cm`);
        return {
          topic: 'Area of Trapezium',
          difficulty: 'Moderate',
          question: `The parallel sides of a trapezium are ${a} cm and ${b} cm, and the height between them is ${h} cm. Find its area.`,
          options,
          correctIndex,
          explanation: `Area = 1/2 x (${a} + ${b}) x ${h} = ${area} sq cm.`,
          concept: 'Area of trapezium = 1/2 x (sum of parallel sides) x height.'
        };
      }
      const r = randInt(rng, 1, 5) * 7;
      const h = randInt(rng, 5, 20);
      const csa = 2 * (22 / 7) * r * h;
      const { options, correctIndex } = buildUniqueOptions(csa, [csa / 2, csa + 22, (22 / 7) * r * r * h, csa * 2], rng, (val) => `${val} sq cm`);
      return {
        topic: 'Cylinder Surface Area',
        difficulty: 'Moderate',
        question: `A right circular cylinder has radius ${r} cm and height ${h} cm. Taking pi = 22/7, find its curved surface area.`,
        options,
        correctIndex,
        explanation: `CSA = 2 * pi * r * h = 2 x (22/7) x ${r} x ${h} = ${csa} sq cm.`,
        concept: 'Cylinder CSA = 2 * pi * r * h.'
      };
    },

    'math-old-12': (rng, v) => {
      const base = randInt(rng, 2, 15);
      const m = randInt(rng, 2, 22);
      const n = randInt(rng, 2, 22);
      if (v % 2 === 0) {
        const ans = `${base}^${m + n}`;
        const { options, correctIndex } = buildUniqueOptions(ans, [`${base}^${m * n}`, `${base}^${Math.abs(m - n) + 1}`, `${base * 2}^${m + n}`, `${base}^${m + n + 1}`], rng);
        return {
          topic: 'Laws of Exponents',
          difficulty: 'Easy',
          question: `Simplify in exponential form: ${base}^${m} x ${base}^${n}`,
          options,
          correctIndex,
          explanation: `Using a^m x a^n = a^(m+n): ${base}^(${m}+${n}) = ${ans}.`,
          concept: 'When multiplying powers with the same base, add the exponents.'
        };
      }
      const total = m + n;
      const ans = `${base}^${m}`;
      const { options, correctIndex } = buildUniqueOptions(ans, [`${base}^${total + n}`, `${base}^${n + 1}`, `${base}^${m + 1}`, `${base}^${total}`], rng);
      return {
        topic: 'Division of Powers',
        difficulty: 'Easy',
        question: `Simplify in exponential form: ${base}^${total} / ${base}^${n}`,
        options,
        correctIndex,
        explanation: `Using a^p / a^q = a^(p-q): ${base}^(${total}-${n}) = ${ans}.`,
        concept: 'When dividing powers with the same base, subtract the exponents.'
      };
    },

    'math-old-13': (rng, v) => {
      if (v % 2 === 0) {
        const w1 = [6, 8, 9, 10, 12, 15][v % 6];
        const d1 = [10, 12, 15, 18, 20][Math.floor(v / 6) % 5];
        const prod = w1 * d1;
        const divisors = [4, 5, 6, 8, 9, 10, 12, 15, 18, 20, 24, 30].filter((x) => prod % x === 0 && x !== w1);
        const w2 = divisors[v % divisors.length] || w1;
        const d2 = prod / w2;
        const { options, correctIndex } = buildUniqueOptions(d2, [d2 + 2, d2 + 4, Math.max(1, d2 - 2), d1], rng, (val) => `${val} days`);
        return {
          topic: 'Inverse Proportion',
          difficulty: 'Moderate',
          question: `If ${w1} workers can finish a task in ${d1} days, how many days will ${w2} workers take at the same pace?`,
          options,
          correctIndex,
          explanation: `Inverse proportion: ${w1} x ${d1} = ${w2} x d => d = ${prod} / ${w2} = ${d2} days.`,
          concept: 'More workers take fewer days: x1 * y1 = x2 * y2.'
        };
      }
      const unitCost = randInt(rng, 12, 45);
      const q1 = randInt(rng, 4, 12);
      const q2 = randInt(rng, q1 + 2, 20);
      const c1 = unitCost * q1;
      const c2 = unitCost * q2;
      const { options, correctIndex } = buildUniqueOptions(c2, [c2 + unitCost, c2 - unitCost, c1 + unitCost, c2 + 20], rng, (val) => `Rs. ${val}`);
      return {
        topic: 'Direct Proportion',
        difficulty: 'Easy',
        question: `If ${q1} pens cost Rs. ${c1}, what is the cost of ${q2} such pens?`,
        options,
        correctIndex,
        explanation: `Cost of 1 pen = ${c1} / ${q1} = Rs. ${unitCost}. Cost of ${q2} pens = ${q2} x ${unitCost} = Rs. ${c2}.`,
        concept: 'Direct proportion: x1 / y1 = x2 / y2.'
      };
    },

    'math-old-14': (rng) => {
      const p = randInt(rng, 2, 34);
      const q = randInt(rng, p + 1, 48);
      const b = p + q;
      const c = p * q;
      const ans = `(x + ${p})(x + ${q})`;
      const { options, correctIndex } = buildUniqueOptions(ans, [`(x - ${p})(x - ${q})`, `(x + ${p})(x - ${q})`, `(x + ${b})(x + 1)`, `(x + ${p + 1})(x + ${q})`], rng);
      return {
        topic: 'Factorisation by Splitting Middle Term',
        difficulty: 'Moderate',
        question: `Factorise: x^2 + ${b}x + ${c}`,
        options,
        correctIndex,
        explanation: `${p} + ${q} = ${b} and ${p} x ${q} = ${c}, so x^2 + ${b}x + ${c} = ${ans}.`,
        concept: 'Split b into p + q such that pq = c.'
      };
    },

    'math-old-15': (rng) => {
      const x = randInt(rng, -40, 40) || 3;
      const y = randInt(rng, -40, 40) || -4;
      const quad = x > 0 && y > 0 ? 'First quadrant' : x < 0 && y > 0 ? 'Second quadrant' : x < 0 && y < 0 ? 'Third quadrant' : 'Fourth quadrant';
      const { options, correctIndex } = buildUniqueOptions(quad, ['First quadrant', 'Second quadrant', 'Third quadrant', 'Fourth quadrant'], rng);
      return {
        topic: 'Cartesian Coordinates',
        difficulty: 'Easy',
        question: `In which quadrant does the point (${x}, ${y}) lie?`,
        options,
        correctIndex,
        explanation: `Sign is (${x > 0 ? '+' : '-'}, ${y > 0 ? '+' : '-'}), which lies in the ${quad}.`,
        concept: 'Quadrants: I(+,+), II(-,+), III(-,-), IV(+,-).'
      };
    },

    'math-old-16': (rng) => {
      const a = randInt(rng, 1, 9);
      const b = randInt(rng, 0, 9);
      const c = randInt(rng, 0, 9);
      const rem = (a + b + c) % 9;
      const d = rem === 0 ? 0 : 9 - rem;
      const { options, correctIndex } = buildUniqueOptions(d, [(d + 1) % 10, (d + 3) % 10, (d + 5) % 10, (d + 7) % 10], rng);
      return {
        topic: 'Divisibility Rules',
        difficulty: 'Moderate',
        question: `Find the smallest digit x so that the 4-digit number ${a}${b}${c}x is divisible by 9.`,
        options,
        correctIndex,
        explanation: `Digit sum = ${a} + ${b} + ${c} + x = ${a + b + c} + x. Smallest digit x making this a multiple of 9 is ${d}.`,
        concept: 'A number is divisible by 9 iff its digit sum is divisible by 9.'
      };
    },

    'math-new-09': (rng) => {
      const triples = [[3, 4, 5], [5, 12, 13], [8, 15, 17], [7, 24, 25], [9, 40, 41], [11, 60, 61]];
      const k = randInt(rng, 1, 95);
      const base = triples[randInt(rng, 0, triples.length - 1)];
      const a = base[0] * k;
      const b = base[1] * k;
      const c = base[2] * k;
      const { options, correctIndex } = buildUniqueOptions(c, [c + 1, c - 1, a + b, c + 2], rng, (val) => `${val} cm`);
      return {
        topic: 'Baudhayana-Pythagoras Theorem',
        difficulty: 'Moderate',
        question: `A right-angled triangle has legs of lengths ${a} cm and ${b} cm. Find its hypotenuse.`,
        options,
        correctIndex,
        explanation: `Hypotenuse = sqrt(${a}^2 + ${b}^2) = sqrt(${a * a + b * b}) = ${c} cm.`,
        concept: 'a^2 + b^2 = c^2 in any right triangle.'
      };
    },

    'math-new-14': (rng) => {
      const b = randInt(rng, 6, 48);
      const h = randInt(rng, 4, 36) * 2;
      const area = (b * h) / 2;
      const { options, correctIndex } = buildUniqueOptions(area, [b * h, area + b, area + h, Math.max(2, area - 4)], rng, (val) => `${val} sq cm`);
      return {
        topic: 'Area of Triangle & Parallelogram',
        difficulty: 'Easy',
        question: `Find the area of a triangle with base ${b} cm and height ${h} cm.`,
        options,
        correctIndex,
        explanation: `Area = 1/2 x base x height = 1/2 x ${b} x ${h} = ${area} sq cm.`,
        concept: 'Area of triangle = 1/2 x b x h.'
      };
    },

    // --- Numerical Science Generators ---
    'sci-old-08': (rng) => {
      const area = randInt(rng, 2, 28);
      const pressure = randInt(rng, 5, 110);
      const force = area * pressure;
      const { options, correctIndex } = buildUniqueOptions(pressure, [pressure + 5, pressure * 2, force, Math.max(1, pressure - 5)], rng, (val) => `${val} Pa`);
      return {
        topic: 'Force and Pressure Calculation',
        difficulty: 'Moderate',
        question: `A force of ${force} N acts uniformly on a surface of area ${area} m^2. Calculate the pressure exerted.`,
        options,
        correctIndex,
        explanation: `Pressure = Force / Area = ${force} N / ${area} m^2 = ${pressure} Pa.`,
        concept: 'Pressure (Pa) = Force (N) / Area (m^2).'
      };
    },

    'sci-old-10': (rng) => {
      const freq = randInt(rng, 3, 110);
      const time = randInt(rng, 2, 18);
      const osc = freq * time;
      const { options, correctIndex } = buildUniqueOptions(freq, [osc, freq + 2, Math.max(1, freq - 2), time], rng, (val) => `${val} Hz`);
      return {
        topic: 'Frequency of Vibration',
        difficulty: 'Moderate',
        question: `A vibrating object completes ${osc} oscillations in ${time} seconds. What is its frequency?`,
        options,
        correctIndex,
        explanation: `Frequency = Oscillations / Time = ${osc} / ${time} = ${freq} Hz.`,
        concept: 'Frequency (Hz) = Number of oscillations / Time (seconds).'
      };
    },

    'sci-old-13': (rng, v) => {
      if (v % 3 === 0) {
        const dist = randInt(rng, 10, 400);
        const total = dist * 2;
        const { options, correctIndex } = buildUniqueOptions(total, [dist, total + 10, Math.max(5, total - 10), dist + 5], rng, (val) => `${val} cm`);
        return {
          topic: 'Plane Mirror Image Distance',
          difficulty: 'Easy',
          question: `An object is placed ${dist} cm in front of a plane mirror. What is the distance between the object and its image?`,
          options,
          correctIndex,
          explanation: `The image forms ${dist} cm behind the mirror, so object-to-image distance = ${dist} + ${dist} = ${total} cm.`,
          concept: 'Object distance = Image distance from a plane mirror.'
        };
      }
      if (v % 3 === 1) {
        const glance = randInt(rng, 10, 79);
        const inc = 90 - glance;
        const { options, correctIndex } = buildUniqueOptions(inc, [glance, inc * 2, 180 - inc, inc + 5], rng, (val) => `${val} degrees`);
        return {
          topic: 'Reflection Geometry',
          difficulty: 'Moderate',
          question: `A ray of light hits a plane mirror at an angle of ${glance} degrees with the mirror surface. What is the angle of reflection?`,
          options,
          correctIndex,
          explanation: `Angle of incidence with the normal = 90 - ${glance} = ${inc} degrees, so angle of reflection = ${inc} degrees.`,
          concept: 'Angle of incidence is measured from the normal (90 deg to surface).'
        };
      }
      const inc = randInt(rng, 5, 85);
      const { options, correctIndex } = buildUniqueOptions(inc, [90 - inc, inc * 2, 180 - inc, Math.max(2, inc - 3)], rng, (val) => `${val} degrees`);
      return {
        topic: 'Laws of Reflection',
        difficulty: 'Easy',
        question: `If a light ray strikes a plane mirror making an angle of incidence of ${inc} degrees with the normal, what is the angle of reflection?`,
        options,
        correctIndex,
        explanation: `By the first law of reflection, angle of reflection equals angle of incidence (${inc} degrees).`,
        concept: 'Angle of incidence (i) = Angle of reflection (r).'
      };
    },

    'sci-old-11': (rng, v) => {
      if (v % 2 === 0) {
        const rate = randInt(rng, 2, 24);
        const t1 = randInt(rng, 2, 15);
        const mult = randInt(rng, 2, 7);
        const m1 = rate * t1;
        const t2 = t1 * mult;
        const ans = m1 * mult;
        const { options, correctIndex } = buildUniqueOptions(ans, [m1 + mult, ans + rate, Math.max(2, ans - rate), m1 * (mult + 1)], rng, (val) => `${val} mg`);
        return {
          topic: 'Electroplating & Chemical Effects',
          difficulty: 'Moderate',
          question: `In an electroplating cell, a steady current deposits ${m1} mg of copper on a cathode in ${t1} minutes. How much copper will be deposited in ${t2} minutes with the same current?`,
          options,
          correctIndex,
          explanation: `Time increases by a factor of ${t2} / ${t1} = ${mult}, so mass deposited = ${m1} x ${mult} = ${ans} mg.`,
          concept: 'Mass deposited during electroplating is directly proportional to time for steady current.'
        };
      }
      const current = randInt(rng, 2, 28);
      const sec = randInt(rng, 5, 95);
      const charge = current * sec;
      const { options, correctIndex } = buildUniqueOptions(charge, [charge + current, Math.max(2, charge - sec), current + sec, charge * 2], rng, (val) => `${val} C`);
      return {
        topic: 'Electric Conduction in Liquids',
        difficulty: 'Moderate',
        question: `Through an acidic copper sulphate electrolyte, a steady current of ${current} A flows for ${sec} seconds. How much electric charge passes through the solution?`,
        options,
        correctIndex,
        explanation: `Charge Q = Current x Time = ${current} A x ${sec} s = ${charge} C.`,
        concept: 'Electrolytes conduct electricity via moving ions; Q = I x t.'
      };
    },

    'sci-new-04': (rng, v) => {
      if (v % 2 === 0) {
        const power = randInt(rng, 10, 95);
        const sec = randInt(rng, 4, 55);
        const heat = power * sec;
        const { options, correctIndex } = buildUniqueOptions(heat, [heat + power, Math.max(10, heat - sec), power + sec, heat * 2], rng, (val) => `${val} J`);
        return {
          topic: 'Heating Effect of Electric Current',
          difficulty: 'Moderate',
          question: `A nichrome heating coil produces heat energy at the steady rate of ${power} J every second. How much total heat is produced in ${sec} seconds?`,
          options,
          correctIndex,
          explanation: `Heat energy = Power x Time = ${power} J/s x ${sec} s = ${heat} J.`,
          concept: 'Electric current flowing through a high-resistance wire produces heat (heating effect).'
        };
      }
      const current = randInt(rng, 2, 32);
      const resistance = randInt(rng, 2, 42);
      const voltage = current * resistance;
      const { options, correctIndex } = buildUniqueOptions(voltage, [voltage + current, Math.max(2, voltage - resistance), current + resistance, voltage * 2], rng, (val) => `${val} V`);
      return {
        topic: 'Electromagnet & Circuit Voltage',
        difficulty: 'Moderate',
        question: `An insulated copper coil (electromagnet) has resistance ${resistance} ohms and carries a current of ${current} A. What voltage is supplied across the coil?`,
        options,
        correctIndex,
        explanation: `Voltage V = Current x Resistance = ${current} x ${resistance} = ${voltage} V.`,
        concept: 'A current-carrying coil acts as an electromagnet whose strength grows with current and coil turns.'
      };
    },

    'sci-new-11': (rng) => {
      const speed = randInt(rng, 20, 115);
      const hrs = randInt(rng, 2, 14);
      const dist = speed * hrs;
      const { options, correctIndex } = buildUniqueOptions(dist, [dist + speed, dist - speed, speed + hrs, dist + 10], rng, (val) => `${val} km`);
      return {
        topic: 'Speed, Distance and Time',
        difficulty: 'Easy',
        question: `A train moves at a uniform speed of ${speed} km/h. How much distance will it cover in ${hrs} hours?`,
        options,
        correctIndex,
        explanation: `Distance = Speed x Time = ${speed} x ${hrs} = ${dist} km.`,
        concept: 'Distance = Speed x Time.'
      };
    }
  };

  // Map Ganita Prakash & Curiosity sibling chapters cleanly to matching numerical generators
  const TEMPLATE_ALIASES = {
    'math-old-04': 'math-old-03',
    'math-new-01': 'math-old-06',
    'math-new-02': 'math-old-12',
    'math-new-03': 'math-old-16',
    'math-new-04': 'math-old-03',
    'math-new-05': 'math-old-16',
    'math-new-06': 'math-old-09',
    'math-new-07': 'math-old-13',
    'math-new-08': 'math-old-01',
    'math-new-10': 'math-old-08',
    'math-new-11': 'math-old-03',
    'math-new-12': 'math-old-05',
    'math-new-13': 'math-old-02',
    'sci-old-09': 'sci-old-08',
    'sci-new-05': 'sci-old-08',
    'sci-new-06': 'sci-old-08',
    'sci-new-10': 'sci-old-13'
  };

  function resolveGeneratorKey(chapterId) {
    if (GENERATOR_TEMPLATES[chapterId]) return chapterId;
    if (TEMPLATE_ALIASES[chapterId] && GENERATOR_TEMPLATES[TEMPLATE_ALIASES[chapterId]]) {
      return TEMPLATE_ALIASES[chapterId];
    }
    return null;
  }

  function hasProceduralGenerator(chapterId) {
    return resolveGeneratorKey(chapterId) !== null;
  }

  function generateVariantQuestion(chapterId, subjectId, variantIndex) {
    const key = resolveGeneratorKey(chapterId);
    if (!key) return null;
    const rng = makeRng(`${chapterId}:v${variantIndex}`);
    const built = GENERATOR_TEMPLATES[key](rng, variantIndex);
    if (!built) return null;

    // Clean any explanatory phrasing if present
    let explanation = built.explanation;
    if (chapterId === 'math-old-01' && built.question.includes('reciprocal') && built.explanation.includes('Wait:')) {
      const ans = built.options[built.correctIndex];
      explanation = `A reciprocal keeps the same negative sign and swaps numerator and denominator, giving ${ans}.`;
    }

    return {
      id: `gen-${chapterId}-${String(variantIndex).padStart(3, '0')}`,
      subject: subjectId,
      chapter: chapterId,
      topic: built.topic,
      difficulty: built.difficulty,
      question: built.question,
      options: built.options,
      correctIndex: built.correctIndex,
      explanation,
      concept: built.concept,
      source: 'Generated JMI/AMU Rotational Practice Variant'
    };
  }

  function buildChapterRotationalPool(chapterId, subjectId, curatedQuestions, targetCount = 500) {
    const curated = (curatedQuestions || []).filter((q) => (q.chapter || q.chapterId) === chapterId);
    if (!hasProceduralGenerator(chapterId)) {
      return curated;
    }

    const pool = [...curated];
    const seenTexts = new Set(curated.map((q) => String(q.question || '').trim().toLowerCase()));
    let variantIndex = 1;
    let attempts = 0;

    while (pool.length < targetCount && attempts < targetCount * 15) {
      const candidate = generateVariantQuestion(chapterId, subjectId, variantIndex++);
      attempts++;
      if (!candidate) break;
      const norm = candidate.question.trim().toLowerCase();
      if (!seenTexts.has(norm)) {
        seenTexts.add(norm);
        pool.push(candidate);
      }
    }
    return pool;
  }

  function selectRotationalBatch(pool, rotationState = {}, batchSize = 20) {
    const poolIds = new Set(pool.map((q) => q.id));
    const usedIds = new Set((rotationState.usedQuestionIds || []).filter((id) => poolIds.has(id)));
    const unseen = pool.filter((q) => !usedIds.has(q.id));
    const startsNewCycle = unseen.length === 0;
    const sourcePool = startsNewCycle ? pool : unseen;
    const selectedRaw = shuffleArray(sourcePool).slice(0, Math.min(batchSize, sourcePool.length));

    const cycleNumber = Math.max(1, Number(rotationState.cycleNumber) || 1) + (startsNewCycle ? 1 : 0);
    const nextUsedIds = startsNewCycle
      ? selectedRaw.map((q) => q.id)
      : [...usedIds, ...selectedRaw.map((q) => q.id)];

    // Rotate A/B/C/D options cleanly so student learns concepts rather than option letters
    const selectedQuestions = selectedRaw.map((q) => shuffleOptionsForQuestion(q));

    return {
      questions: selectedQuestions,
      startsNewCycle,
      cycleNumber,
      nextUsedQuestionIds: nextUsedIds,
      remainingUnseenAfter: Math.max(0, pool.length - nextUsedIds.length)
    };
  }

  function buildBalancedParentDocSets(docQuestions, setSize = 100) {
    const clean = (Array.isArray(docQuestions) ? docQuestions : [])
      .filter((q) => q && q.isParentDoc && !q.disabledByParent)
      .slice()
      .sort((a, b) => String(a.id || '').localeCompare(String(b.id || ''), undefined, { numeric: true }));

    if (clean.length === 0) return [];
    const easy = clean.filter((q) => String(q.difficulty || '').toLowerCase() === 'easy');
    const hard = clean.filter((q) => {
      const d = String(q.difficulty || '').toLowerCase();
      return d === 'hard' || d === 'difficult';
    });
    const mod = clean.filter((q) => {
      const d = String(q.difficulty || '').toLowerCase();
      return d !== 'easy' && d !== 'hard' && d !== 'difficult';
    });

    const ordered = [];
    const buckets = [
      { list: easy, idx: 0, weight: easy.length },
      { list: mod, idx: 0, weight: mod.length },
      { list: hard, idx: 0, weight: hard.length }
    ];
    while (ordered.length < clean.length) {
      let best = null;
      for (const b of buckets) {
        if (b.idx >= b.list.length) continue;
        const ratio = b.idx / b.weight;
        if (!best || ratio < best.ratio) {
          best = { bucket: b, ratio };
        }
      }
      if (!best) break;
      ordered.push(best.bucket.list[best.bucket.idx++]);
    }

    const size = Math.max(10, Number(setSize) || 100);
    const sets = [];
    for (let start = 0; start < ordered.length; start += size) {
      const slice = ordered.slice(start, start + size);
      sets.push({
        setIndex: sets.length,
        startNum: start + 1,
        endNum: start + slice.length,
        questions: slice
      });
    }
    return sets;
  }

  global.ARGenerator = {
    hasProceduralGenerator,
    buildChapterRotationalPool,
    selectRotationalBatch,
    buildBalancedParentDocSets,
    shuffleOptionsForQuestion,
    shuffleArray
  };
})(window);
