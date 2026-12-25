/* Wing Run: number line questions for Through Ball. There are no answers to choose from: he has to find the place.
   Each question is a line from lo to hi and a target on it, all counted in units of the last decimal place (dp).
   div: how many equal parts the line has. marks: how much of it is drawn, which fades as the levels go up. */
(function () {
  const WR = (window.WR = window.WR || {});
  const R = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
  const pick = (a) => a[R(0, a.length - 1)];
  const show = WR.show;
  const MARKS = [["all"], ["all"], ["some"], ["some"], ["ticks"], ["ticks"], ["half"], ["half"], ["ends"], ["half", "ends"]];
  const inside = (l, t) => { const u = (t - l.lo) / (l.hi - l.lo); return u >= 0.12 && u <= 0.95; };
  const line = (lo, hi, dp = 0, div = 10) => ({ lo, hi, dp, div });
  // keeps trying until the target sits comfortably on the line
  const place = (l, make) => { let q, i = 0; do q = make(l); while (!inside(l, q.target) && ++i < 400); return Object.assign({}, l, q); };

  // How to find t on a line: the mark to start from, and how far on. near: the marks named, lit up when the answer is shown.
  const locate = (l, t) => {
    const gap = (l.hi - l.lo) / l.div, a = l.lo + Math.floor((t - l.lo) / gap + 1e-9) * gap, b = a + gap, at = (n) => show(n, l.dp), k = Math.round((t - a) / gap * 10);
    if (Math.abs(t - a) < 1e-9) { // on a mark
      const n = Math.round((t - l.lo) / gap), left = l.div - n, mid = n * 2 === l.div;
      const from = mid ? `${at(t)} is halfway between ${at(l.lo)} and ${at(l.hi)}` : n <= left ? `Each mark is ${at(gap)}. Count ${n} from ${at(l.lo)}` : `Each mark is ${at(gap)}. Count ${left} back from ${at(l.hi)}`;
      return { how: from, near: mid ? [l.lo, l.hi] : [n <= left ? l.lo : l.hi] };
    }
    return { how: `${at(t)} is ${k === 5 ? `halfway between ${at(a)} and ${at(b)}` : k < 5 ? `${at(t - a)} past ${at(a)}` : `${at(b - t)} short of ${at(b)}`}`, near: k === 5 ? [a, b] : [k < 5 ? a : b] };
  };
  const find = (l, step, say) => place(l, () => { const t = l.lo + R(1, (l.hi - l.lo) / step - 1) * step, s = say ? say(t) : show(t, l.dp); return { target: t, text: `Find ${s}`, explain: say ? `${s} is ${show(t, l.dp)}` : `${s} goes here`, ...locate(l, t) }; });
  // fine: extra decimal places in the number being rounded
  const round = (l, unit, fine = 0) => place(l, () => {
    const k = 10 ** fine, n = R(l.lo * k + 1, l.hi * k - 1), u = unit * k, t = Math.round(n / u) * unit, places = l.dp - Math.round(Math.log10(unit));
    if (n % u === 0) return { target: l.lo };
    const to = places > 0 ? `${places} decimal place${places > 1 ? "s" : ""}` : places === 0 ? "the nearest whole number" : `the nearest ${show(unit / 10 ** l.dp)}`;
    return { target: t, text: `Round ${show(n, l.dp + fine)} to ${to}`, explain: `${show(n, l.dp + fine)} rounds to ${show(t, l.dp)}`, how: (() => { const lo = Math.floor(n / u) * unit; return `${show(n, l.dp + fine)} is between ${show(lo, l.dp)} and ${show(lo + unit, l.dp)}, ${n % u * 2 === u ? "exactly halfway, so round up" : `and nearer ${show(t, l.dp)}`}`; })() };
  });
  const more = (l, step) => place(l, () => { const a = l.lo + R(1, (l.hi - l.lo) / step - 1) * step, d = R(2, 5) * step, up = Math.random() < 0.5, t = up ? a + d : a - d; return { target: t, text: `${show(d, l.dp)} ${up ? "more" : "less"} than ${show(a, l.dp)}`, explain: `${show(a, l.dp)} ${up ? "+" : "−"} ${show(d, l.dp)} = ${show(t, l.dp)}`, how: `Start at ${show(a, l.dp)} and count ${up ? "on" : "back"} ${d / step} jumps of ${show(step, l.dp)}`, near: [a] }; });
  const halfway = (l, step) => place(l, () => { const a = l.lo + R(0, (l.hi - l.lo) / step - 2) * step, b = a + R(1, Math.floor((l.hi - a) / step / 2)) * 2 * step; return b > l.hi ? { target: l.lo } : { target: (a + b) / 2, text: `Halfway between ${show(a, l.dp)} and ${show(b, l.dp)}`, explain: `${show((a + b) / 2, l.dp)} is halfway`, how: `They are ${show(b - a, l.dp)} apart. Half of that is ${show((b - a) / 2, l.dp)}, so go ${show((b - a) / 2, l.dp)} on from ${show(a, l.dp)}`, near: [a, b] }; });
  // fractions sit on a line cut into d parts for each whole; n/d is held exactly by counting in d parts
  const fraction = (dens, wholes = 1) => { const d = pick(dens), l = { lo: 0, hi: d * wholes, dp: 0, div: d * wholes, frac: d }; return place(l, () => { const n = R(1, d * wholes - 1), w = Math.floor(n / d), r = n % d; if (!r) return { target: 0 }; const s = (w ? w + " " : "") + r + "/" + d; return { target: n, text: `Find ${s}`, explain: w ? `${s}: ${w} whole${w > 1 ? "s" : ""} and ${r} of ${d} equal parts` : `${s}: ${r} of ${d} equal parts`, how: `The line is cut into ${wholes > 1 ? `${d} parts for each whole` : `${d} equal parts`}. Count ${wholes > 1 && w ? `${r} past ${w}` : r}` }; }); };
  const percentOf = () => { const hi = pick([200, 300, 400, 500]), p = pick([20, 25, 30, 40, 60, 70, 75, 80, 90]), t = (hi * p) / 100; return place(line(0, hi), () => ({ target: t, text: `${p}% of ${hi}`, explain: `${p}% of ${hi} = ${t}`, how: p === 25 ? `25% is a quarter: ${hi} ÷ 4` : p === 75 ? `25% is ${hi / 4}, so 75% is 3 × ${hi / 4}` : `10% is ${hi / 10}, so ${p}% is ${p / 10} × ${hi / 10}` })); };
  const across = (l) => place(l, () => { const a = R(5, 40), b = R(5, 60), up = Math.random() < 0.6, t = up ? b - a : -a - Math.min(b, 45 - a > 0 ? 45 - a : 0); return up ? { target: t, text: `−${a} + ${b}`, explain: `−${a} + ${b} = ${show(t)}`, how: b > a ? `${a} takes you up to 0, then ${b - a} more` : `Start at −${a} and go ${b} up towards 0` } : b <= 45 - a ? { target: -a - b, text: `−${a} − ${b}`, explain: `−${a} − ${b} = ${show(-a - b)}`, how: `Start at −${a} and go ${b} further from 0` } : { target: l.lo }; });
  const about = () => place(line(0, 10000), () => { const a = R(2, 9), b = R(2, 4), n = a * 100 + pick([-3, -2, -1, 1, 2, 3]), m = b * 10 + pick([-1, 1]); return { target: a * b * 1000, text: `About how much is ${n} × ${m}?`, explain: `About ${a * 100} × ${b * 10} = ${show(a * b * 1000)}`, how: `${n} is close to ${a * 100}, and ${m} is close to ${b * 10}` }; });

  const hundred = () => { const h = R(1, 8) * 100; return line(h, h + 100); }, thousand = () => { const h = R(1, 8) * 1000; return line(h, h + 1000); }, whole = (dp) => { const w = R(1, 8) * 10 ** dp; return line(w, w + 10 ** dp, dp); };
  const YEARS = {
    3: [() => find(line(0, 100), 10), () => find(hundred(), 10), () => round(line(0, 100), 10), () => round(hundred(), 10), () => find(line(0, 1000), 50), () => round(line(0, 1000), 100), () => find(hundred(), 5), () => more(hundred(), 10), () => pick([() => find(line(0, 1000), 10), () => halfway(hundred(), 10)])(),
      () => pick([() => round(hundred(), 10), () => round(line(0, 1000), 100), () => find(line(0, 1000), 10), () => more(line(0, 1000), 50), () => halfway(hundred(), 10)])()],
    4: [() => find(line(0, 1000), 50), () => round(line(0, 1000), 100), () => find(thousand(), 100), () => round(thousand(), 100), () => round(line(0, 10000), 1000), () => find(line(0, 10, 1), 1), () => find(line(-10, 10), 1), () => pick([() => find(whole(1), 1), () => round(line(0, 10), 1, 1)])(), () => pick([() => find(line(0, 10000), 100), () => find(line(0, 100, 2), 5)])(),
      () => pick([() => round(thousand(), 100), () => find(line(0, 10000), 100), () => find(line(-10, 10), 1), () => find(line(0, 100, 2), 1), () => round(line(0, 10), 1, 1), () => halfway(thousand(), 100)])()],
    5: [() => round(line(0, 10000), 1000), () => find(whole(1), 1), () => fraction([4, 5, 8, 10]), () => find(line(0, 100, 2), 5), () => { const h = R(1, 8) * 10000; return round(line(h, h + 10000), 1000); }, () => find(line(-20, 20), 1), () => find(line(0, 100, 2), 5, (t) => t + "%"), () => find(line(0, 1000000), 10000), () => round(whole(1), 1, 1),
      () => pick([() => fraction([3, 4, 5, 6, 8]), () => find(line(0, 100, 2), 1, (t) => t + "%"), () => find(line(0, 1000000), 10000), () => round(whole(1), 1, 1), () => find(line(-20, 20), 1), () => halfway(whole(1), 1)])()],
    6: [() => fraction([4, 5, 6, 8, 10]), () => find(line(0, 10000000), 500000), () => { const h = R(1, 8) * 1000000; return round(line(h, h + 1000000), 100000); }, () => fraction([3, 4, 5], 2), () => find(line(-50, 50), 5), percentOf, () => pick([() => find(line(0, 1000, 3), 25), () => round(whole(2), 10, 1)])(), () => across(line(-50, 50)), about,
      () => pick([() => fraction([5, 6, 7, 8, 9], 2), percentOf, () => across(line(-50, 50)), about, () => find(line(0, 1000, 3), 5), () => find(line(0, 10000000), 100000), () => halfway(line(-50, 50), 5)])()],
  };
  const gen = (y) => (level) => { const lv = Math.max(1, Math.min(10, level)), q = YEARS[y][lv - 1](); return Object.assign(q, { marks: pick(MARKS[lv - 1]), answer: q.target, options: [] }); };

  const TOPIC = { 3: "Rounding and placing numbers to 1,000", 4: "Numbers to 10,000, decimals and negatives", 5: "Fractions, decimals, percentages, big numbers", 6: "Fractions, percentages, negatives, estimating" };
  for (const y of [3, 4, 5, 6]) {
    const p = { id: `y${y}-pass`, year: y, name: "Through Ball", topic: TOPIC[y], gen: gen(y), colour: "#ff9f43", modes: ["pass"], passes: 8, think: [1, 10] };
    WR.YEARS[y].packs.splice(1, 0, p); WR.ALL.push(p);
  }

  // Where a point u (0 to 1) along the line is, as a number he can read. Steps are a hundredth of the line.
  WR.lineValue = (q, u) => { const range = q.hi - q.lo, k = range < 100 ? 2 : 0; return show(Math.round((q.lo + u * range) * 10 ** k), q.dp + k); };
  WR.lineGap = (q, u) => { const range = q.hi - q.lo, k = range < 100 ? 2 : 0; return show(Math.round(u * range * 10 ** k), q.dp + k); };
  // the marks to draw: { u, label, big }
  WR.lineMarks = (q) => {
    const out = [], label = (i) => { const v = q.lo + ((q.hi - q.lo) * i) / q.div; if (!q.frac) return show(Math.round(v), q.dp); const w = Math.floor(i / q.frac), r = i % q.frac; return r ? (w ? w + " " : "") + r + "/" + q.frac : String(w); };
    for (let i = 0; i <= q.div; i++) {
      const end = i === 0 || i === q.div, mid = i * 2 === q.div;
      if (!end && (q.marks === "ends" || (q.marks === "half" && !mid))) continue;
      out.push({ u: i / q.div, big: end || mid, label: end || q.marks === "all" || (q.marks === "some" && mid) ? label(i) : "" });
    }
    return out;
  };
})();
