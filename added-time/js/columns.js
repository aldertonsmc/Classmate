/* Wing Run: column subtraction, worked the way it is taught in class: ones first, then tens, then hundreds,
   exchanging a ten or a hundred when the top digit is too small. Turns a sum into the small steps he answers. */
(function () {
  const WR = (window.WR = window.WR || {});
  // every column there is, biggest first: heading, name, one of them, several of them
  const PLACES = [
    ["TTh", "Ten thousands", "ten thousand", "ten thousands"], ["Th", "Thousands", "thousand", "thousands"], ["H", "Hundreds", "hundred", "hundreds"], ["T", "Tens", "ten", "tens"], ["O", "Ones", "one", "ones"],
    ["t", "Tenths", "tenth", "tenths"], ["h", "Hundredths", "hundredth", "hundredths"],
  ];

  // Each step: { col, ask, options, answer, explain, then } where "then" is the working once it is answered.
  // width: how many columns. dp: how many of them come after the decimal point; a and b are then whole numbers of the smallest column.
  WR.columnSteps = function (a, b, { width = 3, dp = 0 } = {}) {
    const last = width - 1, cols = PLACES.slice(5 + dp - width, 5 + dp);
    const digits = (n) => String(n).padStart(width, "0").split("").map(Number);
    const swap = (c) => "Exchange a " + cols[c][2]; // c: the column the exchange comes from
    const none = () => Array(width).fill(null);
    const top = digits(a), bot = digits(b), steps = [];
    let now = { top: top.slice(), was: none(), ans: none() };
    const copy = (w) => ({ top: w.top.slice(), was: w.was.slice(), ans: w.ans.slice() });
    const start = copy(now);
    const push = (col, ask, answer, wrong, explain, change) => {
      const options = [answer];
      for (const w of wrong) if (options.length < 3 && !options.includes(w)) options.push(w);
      const then = copy(now); change(then);
      steps.push({ col, name: cols[col][1], ask, answer, options: WR.shuffle(options), explain, before: copy(now), then });
      now = then;
    };
    const mark = (w, c, v) => { if (w.was[c] === null) w.was[c] = w.top[c]; w.top[c] = v; };
    const near = (n) => WR.shuffle([n + 1, n - 1, n + 2, n - 2].filter((v) => v >= 0 && v <= 18));
    for (let c = last; c >= 0; c--) {
      const d = bot[c];
      let exchanged = false;
      if (now.top[c] < d) {
        const t = now.top[c], slip = String(d - t); // the usual slip is taking the small digit from the big one
        let from = c - 1;
        while (now.top[from] === 0) from--; // nothing there to exchange, so look further along
        for (; from < c - 1; from++) {
          const k = from, next = cols[k + 1][3];
          push(c, `${t} − ${d}`, swap(k), [swap(c - 1), slip], `There are no ${next} to exchange, so exchange a ${cols[k][2]} for 10 ${next} first`, (w) => { mark(w, k, w.top[k] - 1); mark(w, k + 1, 10); });
        }
        push(c, `${t} − ${d}`, swap(c - 1), [slip, swap(c > 1 ? c - 2 : c)], `${t} is smaller than ${d}, so exchange a ${cols[c - 1][2]}. Now there are ${t + 10} ${cols[c][3]}`, (w) => { mark(w, c - 1, w.top[c - 1] - 1); mark(w, c, t + 10); });
        exchanged = true;
      }
      const t = now.top[c], ans = t - d, others = near(ans).map(String);
      // unless he has just exchanged, he has to decide for himself that he does not need to
      const wrong = exchanged || c === 0 ? others : [swap(c - 1)].concat(others);
      push(c, `${t} − ${d}`, String(ans), wrong, exchanged || c === 0 || t === d ? `${t} − ${d} = ${ans}` : `${t} is bigger than ${d}, so no exchange is needed: ${t} − ${d} = ${ans}`, (w) => { w.ans[c] = ans; });
    }
    return { top, bot, start, steps, heads: cols.map((p) => p[0]), dp };
  };

  // How many exchanges a sum needs, and whether one has to come through an empty tens column.
  const study = (a, b) => {
    const st = WR.columnSteps(a, b).steps, ex = st.filter((s) => /^Exchange/.test(s.answer));
    return { ones: ex.some((s) => s.col === 2), tens: ex.some((s) => s.col === 1), zero: Math.floor(a / 10) % 10 === 0 && ex.some((s) => s.col === 2) };
  };
  const R = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
  const WANT = {
    1: (k) => !k.ones && !k.tens, 2: (k) => k.ones && !k.tens && !k.zero, 3: (k) => k.ones && !k.tens && !k.zero, 4: (k) => !k.ones && k.tens, 5: (k) => k.ones !== k.tens && !k.zero,
    6: (k) => k.ones && k.tens && !k.zero, 7: (k) => k.ones && k.tens && !k.zero, 8: (k) => k.ones && k.tens && !k.zero, 9: (k) => k.zero, 10: (k) => k.ones && (k.tens || k.zero),
  };
  function subtraction(level) {
    let a, b, guard = 0;
    do { a = R(level < 6 ? 230 : 310, 989); b = R(101, a - 101); } while (guard++ < 4000 && (b % 10 === 0 || !WANT[level](study(a, b)) || String(a - b).length < 3));
    const ans = a - b;
    return { text: `${a} − ${b}`, answer: ans, options: WR.shuffle([ans, ans + 10, ans + 100]), explain: `${a} − ${b} = ${ans}` };
  }
  WR.PACKS.unshift({ id: "subtract", name: "Beat the Defender", topic: "Column subtraction with exchanging", gen: subtraction, colour: "#6ee7a8", modes: ["defend"], think: [1.8, 10] });
  WR.ALL.unshift(WR.PACKS[0]);
})();
