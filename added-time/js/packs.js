/* Wing Run: topic packs. Each pack makes a question for a difficulty step from 1 to 10. */
(function () {
  const WR = (window.WR = window.WR || {});
  const R = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
  const pick = (a) => a[R(0, a.length - 1)];
  const shuffle = (a) => {
    for (let i = a.length - 1; i > 0; i--) {
      const j = R(0, i);
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };

  // Builds a question with three unique answer options, one per lane.
  function make(text, answer, wrong, explain) {
    const opts = [answer];
    // The first wrong answer is the most likely slip, so it always appears.
    for (const w of wrong.slice(0, 1).concat(shuffle(wrong.slice(1)))) {
      if (opts.length < 3 && Number.isFinite(w) && w >= 0 && !opts.includes(w)) opts.push(w);
    }
    let guard = 0;
    while (opts.length < 3 && guard++ < 60) {
      const step = answer >= 100 ? pick([10, -10, 100, -100, 20]) : pick([1, -1, 2, -2, 10, -10]);
      const w = answer + step;
      if (w >= 0 && !opts.includes(w)) opts.push(w);
    }
    return { text, answer, options: shuffle(opts), explain };
  }

  const r10 = (n) => Math.round(n / 10) * 10;
  const r100 = (n) => Math.round(n / 100) * 100;

  function rounding(level) {
    const kinds = {
      1: ["t2"], 2: ["t2"], 3: ["t3"], 4: ["t3"], 5: ["h3"], 6: ["h3"],
      7: ["t3", "h3"], 8: ["rev10", "t3"], 9: ["hi", "rev100", "h3"], 10: ["t3", "h3", "rev10", "rev100", "hi"],
    };
    const kind = pick(kinds[level] || kinds[10]);
    let n, ans;
    if (kind === "t2") {
      do { n = R(11, 98); } while (n % 10 === 0 || (level === 1 && n % 10 === 5));
      ans = r10(n);
      const other = ans > n ? ans - 10 : ans + 10;
      return make(`Round ${n} to the nearest 10`, ans, [other, ans + 20, ans - 20], `${n} rounds to ${ans}`);
    }
    if (kind === "t3") {
      do { n = R(101, 989); } while (n % 10 === 0 || (level === 3 && (n % 10 === 5 || n % 100 >= 95)));
      ans = r10(n);
      const other = ans > n ? ans - 10 : ans + 10;
      return make(`Round ${n} to the nearest 10`, ans, [other, r100(n), ans + 10, ans - 10], `${n} rounds to ${ans}`);
    }
    if (kind === "h3") {
      do { n = R(101, 949); } while (n % 100 === 0 || (level === 5 && n % 100 >= 45 && n % 100 <= 55));
      ans = r100(n);
      const other = ans > n ? ans - 100 : ans + 100;
      return make(`Round ${n} to the nearest 100`, ans, [other, r10(n), ans + 100], `${n} rounds to ${ans}`);
    }
    if (kind === "hi") {
      n = R(950, 999);
      return make(`Round ${n} to the nearest 100`, 1000, [900, r10(n) === 1000 ? 990 : r10(n), 100], `${n} rounds to 1000`);
    }
    if (kind === "rev10") {
      const t = R(2, 98) * 10;
      ans = t + pick([-5, -4, -3, -2, -1, 1, 2, 3, 4]);
      return make(`Which number rounds to ${t}? (nearest 10)`, ans, [t + R(5, 9), t - R(6, 9)], `${ans} rounds to ${t}`);
    }
    // rev100
    const t = R(2, 9) * 100;
    do { ans = t + R(-50, 49); } while (ans === t);
    return make(`Which number rounds to ${t}? (nearest 100)`, ans, [t + R(50, 99), t - R(51, 99)], `${ans} rounds to ${t}`);
  }

  function bonds(level) {
    const lv = level === 10 ? R(6, 9) : level;
    let a, total, wrongSteps;
    if (lv === 1) { total = 10; a = R(1, 9); wrongSteps = [1, -1, 2, -2]; }
    else if (lv === 2) { total = 20; a = R(1, 19); wrongSteps = [1, -1, 10, -10, 2]; }
    else if (lv === 3) { total = 100; a = R(1, 9) * 10; wrongSteps = [10, -10, 20, -20]; }
    else if (lv === 4) { total = 1000; a = R(1, 9) * 100; wrongSteps = [100, -100, 200, -200]; }
    else if (lv === 5) { total = 100; a = R(1, 19) * 5; wrongSteps = [10, -10, 5, -5]; }
    else if (lv === 6 || lv === 8) { total = 100; do { a = R(11, 89); } while (a % 10 === 0); wrongSteps = [10, 10, -10, 1, -1]; }
    else if (lv === 7) { total = 1000; a = R(1, 19) * 50; wrongSteps = [100, -100, 50, -50]; }
    else { total = 1000; a = R(1, 99) * 10; wrongSteps = [100, 100, -100, 10, -10]; }
    const ans = total - a;
    const wrong = wrongSteps.map((s) => ans + s).filter((w) => w > 0 && w < total);
    const text = lv === 8 ? `${total} − ${a} = ?` : `${a} + ? = ${total}`;
    const explain = lv === 8 ? `${total} − ${a} = ${ans}` : `${a} + ${ans} = ${total}`;
    return make(text, ans, wrong, explain);
  }

  // One times table, T, from 1 to 12. Starts with plain facts, then missing numbers, division and counting on.
  const table = (T) => (level) => {
    const kinds = {
      1: ["mul"], 2: ["mul"], 3: ["mul"], 4: ["miss", "mul"], 5: ["div", "mul"], 6: ["mul", "miss", "div"],
      7: ["seq", "div", "miss"], 8: ["tens", "mul"], 9: ["divq", "tens", "miss"], 10: ["mul", "miss", "div", "seq", "tens", "divq"],
    };
    let kind = pick(kinds[level] || kinds[10]);
    if (kind === "tens" && T > 10) kind = "mul"; // 110 × 7 is beyond a times table game
    const n = level === 1 ? R(1, 5) : level === 2 ? R(2, 10) : R(2, 12);
    const p = T * n;
    if (kind === "mul") {
      const t = level >= 3 && Math.random() < 0.5 ? `${n} × ${T} = ?` : `${T} × ${n} = ?`;
      return make(t, p, [p + T, p - T, p + 1, p - 1, p + 2], `${T} × ${n} = ${p}`);
    }
    if (kind === "miss") return make(`${T} × ? = ${p}`, n, [n + 1, n - 1, n + 2], `${T} × ${n} = ${p}`);
    if (kind === "div") return make(`${p} ÷ ${T} = ?`, n, [n + 1, n - 1, n + 2], `${p} ÷ ${T} = ${n}`);
    if (kind === "divq") return make(`? ÷ ${T} = ${n}`, p, [p + T, p - T, n + T, p + 1], `${p} ÷ ${T} = ${n}`);
    if (kind === "seq") {
      const s = R(1, 9) * T;
      return make(`${s}, ${s + T}, ${s + 2 * T}, ?`, s + 3 * T, [s + 3 * T - 1, s + 3 * T + 1, s + 4 * T, s + 3 * T + 2], `Counting in ${T}s: ${s + 2 * T} then ${s + 3 * T}`);
    }
    const m = R(2, 9); // tens
    const q = T * 10 * m;
    const t = Math.random() < 0.5 ? `${T * 10} × ${m} = ?` : `${T} × ${m * 10} = ?`;
    return make(t, q, [q + T * 10, q - T * 10, T * m, q + 10], `${T} × ${m} = ${T * m}, so the answer is ${q}`);
  };

  // race: how many correct answers finish the race. travel: seconds a gate takes to arrive [at the start, at its fastest, quicker per correct answer].
  // think: seconds that count as an instant answer, and as a slow one. Modes that reward quick answers use this.
  WR.PACKS = [
    { id: "round", name: "Rounding Road", topic: "Rounding to 10 and 100", gen: rounding, colour: "#ffd23f", race: 15, travel: [6.2, 3.4, 0.07], think: [1.4, 9] },
    { id: "bonds", name: "Bonds Arena", topic: "Number bonds to 10, 100 and 1000", gen: bonds, colour: "#5ad1ff", race: 15, travel: [4.6, 2.3, 0.08], think: [1.2, 8] },
  ];
  // Times Table Park: one pack for each table, so each keeps its own records.
  WR.TABLES = [];
  for (let T = 1; T <= 12; T++) WR.TABLES.push({ id: "times" + T, table: T, name: T + " times table", topic: T + " times table", gen: table(T), colour: "#ff8a5b", race: 10, travel: [4.3, 2.0, 0.09], think: [0.9, 7] });
  WR.ALL = WR.PACKS.concat(WR.TABLES);
  WR.packById = (id) => WR.ALL.find((p) => p.id === id);
  WR.shuffle = shuffle;
})();
