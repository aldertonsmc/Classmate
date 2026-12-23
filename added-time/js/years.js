/* Wing Run: school years. Which topics each year plays, how big the numbers are and how long there is to think.
   Topics follow the National Curriculum for maths in England; Year 3 also follows topics taught in class.
   Every pack has the same shape as in js/packs.js, so every game mode works with every year. */
(function () {
  const WR = (window.WR = window.WR || {});
  const R = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
  const pick = (a) => a[R(0, a.length - 1)];
  const gcd = (a, b) => (b ? gcd(b, a % b) : a);

  // ----- writing numbers. Decimals are held as whole numbers of tenths, hundredths or thousandths, so sums are always exact -----
  const show = (n, dp = 0) => {
    const s = String(Math.abs(n)).padStart(dp + 1, "0"), whole = s.slice(0, s.length - dp).replace(/\B(?=(\d{3})+$)/g, ","), part = dp ? s.slice(-dp).replace(/0+$/, "") : "";
    return (n < 0 ? "−" : "") + whole + (part ? "." + part : "");
  };

  WR.show = show;

  // Three answers from a right one and a list of likely slips. The first slip always appears. same() says whether two answers are worth the same.
  function choose(text, answer, wrong, explain, spare) {
    const opts = [answer];
    const add = (w) => { if (opts.length < 3 && w !== null && w !== undefined && !opts.includes(w)) opts.push(w); };
    wrong.slice(0, 1).concat(WR.shuffle(wrong.slice(1))).forEach(add);
    for (let i = 0; opts.length < 3 && i < 200; i++) add(spare(i));
    return { text, answer, options: WR.shuffle(opts), explain };
  }
  // the answer is a number: ans and the slips are in units of the last decimal place
  function num(text, ans, wrong, explain, dp = 0, below = false) {
    const ok = (n) => Number.isInteger(n) && (below || n >= 0) && n !== ans, a = Math.abs(ans);
    const step = a >= 100000 ? 10000 : a >= 10000 ? 1000 : a >= 1000 ? 100 : a >= 100 ? 10 : 1;
    return choose(text, show(ans, dp), wrong.filter(ok).map((n) => show(n, dp)), explain, () => { const n = ans + pick([1, -1, 2, -2, 10]) * step; return ok(n) ? show(n, dp) : null; });
  }
  // the answer is a fraction [top, bottom]: a slip that is worth the same is never offered as wrong
  const F = (n, d) => (d === 1 ? String(n) : n + "/" + d);
  const M = (n, d) => (n > d ? Math.floor(n / d) + (n % d ? " " + F(n % d, d) : "") : F(n, d)); // as a mixed number
  function frac(text, ans, wrong, explain, write = F) {
    const vals = [ans[0] / ans[1]];
    const ok = ([n, d]) => {
      if (!(n > 0 && d > 0) || vals.some((v) => Math.abs(v - n / d) < 1e-9)) return null;
      vals.push(n / d); return write(n, d);
    };
    const opts = [write(...ans)], list = wrong.slice(0, 1).concat(WR.shuffle(wrong.slice(1)));
    for (const w of list) if (opts.length < 3) { const t = ok(w); if (t) opts.push(t); }
    for (let i = 0; opts.length < 3 && i < 200; i++) { const t = ok([ans[0] + pick([1, -1, 2, 3]), ans[1] + pick([0, 0, 1, 2])]); if (t) opts.push(t); }
    return { text, answer: opts[0], options: WR.shuffle(opts), explain };
  }
  // the answer is one of three things on show
  const which = (text, right, wrongs, explain) => ({ text, answer: right, options: WR.shuffle([right].concat(wrongs.slice(0, 2))), explain });
  // a list of question kinds for each of the ten levels
  const ladder = (levels, kinds) => (level) => kinds[pick(levels[Math.max(1, Math.min(10, level)) - 1])](level);
  const some = (make, good) => { let q, i = 0; do q = make(); while (!good(q) && ++i < 500); return q; };

  // ----- rounding -----
  const PLACE = { 1: "whole number", 10: "10", 100: "100", 1000: "1,000", 10000: "10,000", 100000: "100,000", 1000000: "1,000,000" };
  // n has dp decimal places and is rounded to the nearest unit (counted in the same small units)
  function round(lo, hi, unit, dp = 0, easy = false) {
    const n = some(() => R(lo, hi), (n) => { const r = n % unit; return r !== 0 && n % 10 !== 0 && !(easy && r >= unit * 0.4 && r <= unit * 0.6) && (dp < 2 || unit === 10 ** dp || Math.round(n / unit) % 10 !== 0); });
    const ans = Math.round(n / unit) * unit, other = ans > n ? ans - unit : ans + unit;
    const places = Math.round(dp - Math.log10(unit)); // decimal places left, when there are any
    const to = places > 0 ? places + (places === 1 ? " decimal place" : " decimal places") : "the nearest " + PLACE[unit / 10 ** dp];
    const slips = [other];
    if (unit > 10) slips.push(Math.round(n / (unit / 10)) * (unit / 10)); else slips.push(ans + unit * 2);
    if (n > unit * 10) slips.push(Math.round(n / (unit * 10)) * unit * 10); else slips.push(ans + unit * 2);
    return num(`Round ${show(n, dp)} to ${to}`, ans, slips, `${show(n, dp)} rounds to ${show(ans, dp)}`, dp);
  }
  function unround(lo, hi, unit) {
    const t = R(lo, hi) * unit, h = unit / 2, fine = unit / 100 >= 1 ? unit / 100 : 1;
    const near = (a, b) => Math.round(R(a, b) / fine) * fine;
    const ans = some(() => t + near(-h, h - fine), (n) => n !== t && n >= t - h && n < t + h);
    return which(`Which number rounds to ${show(t)}? (nearest ${PLACE[unit]})`, show(ans), [show(t + near(h + fine, unit - fine)), show(t - near(h + fine, unit - fine))], `${show(ans)} rounds to ${show(t)}`);
  }
  const round4 = ladder([["a"], ["b"], ["c"], ["d"], ["e"], ["f"], ["d", "f", "r"], ["g"], ["g", "r", "h"], ["b", "d", "f", "g", "r", "h"]], {
    a: () => round(101, 989, 10, 0, true), b: () => round(1001, 9889, 10), c: () => round(1001, 9889, 100, 0, true), d: () => round(1001, 9949, 100),
    e: () => round(1001, 9499, 1000, 0, true), f: () => round(1001, 9499, 1000), g: () => round(11, 299, 10, 1), h: () => round(9501, 9989, 1000), r: () => pick([() => unround(11, 98, 100), () => unround(2, 9, 1000)])(),
  });
  const round5 = ladder([["a"], ["b"], ["c"], ["d"], ["e"], ["f"], ["g"], ["h"], ["r", "e", "g"], ["b", "c", "e", "f", "g", "h", "r"]], {
    a: () => round(1001, 9499, 1000), b: () => round(10001, 98999, 100), c: () => round(10001, 98999, 1000), d: () => round(10001, 94999, 10000), e: () => round(100001, 949999, 10000),
    f: () => round(101, 4999, 100, 2), g: () => round(101, 4999, 10, 2), h: () => round(100001, 949999, 100000), r: () => pick([() => unround(11, 98, 1000), () => unround(2, 9, 10000)])(),
  });
  // about how big is this answer?
  function estimate() {
    const a = R(2, 9), b = R(2, 9), n = a * 100 + pick([-3, -2, -1, 1, 2, 3]), m = b * 10 + pick([-1, 1]);
    const ans = a * b * 1000;
    return num(`About how much is ${n} × ${m}?`, ans, [ans / 10, ans * 10, (a + 3) * b * 1000], `${a * 100} × ${b * 10} = ${show(ans)}`);
  }
  const round6 = ladder([["a"], ["b"], ["c"], ["d"], ["e"], ["f"], ["g"], ["r"], ["s", "f"], ["b", "c", "e", "f", "g", "r", "s"]], {
    a: () => round(100001, 949999, 10000), b: () => round(1000001, 9499999, 100000), c: () => round(1000001, 9499999, 1000000), d: () => round(101, 4999, 10, 2), e: () => round(1001, 9999, 10, 3),
    f: () => round(1001, 9999, 100, 3), g: () => round(1000001, 9499999, 10000), r: () => pick([() => unround(11, 98, 10000), () => unround(2, 9, 1000000)])(), s: estimate,
  });

  // ----- number bonds: total and parts share the same decimal places; a is a multiple of step -----
  function bond(total, step, dp = 0, take = false) {
    const a = some(() => R(1, total / step - 1) * step, (a) => step === 1 ? a % 10 !== 0 : (a / step) % 10 !== 0 || total / step <= 10), ans = total - a;
    // forgetting the exchange leaves the answer one too big in the next column up
    const wrong = [ans + step * 10, ans - step * 10, ans + step, ans - step, ans + step * 100].filter((w) => w > 0 && w < total);
    const A = show(a, dp), T = show(total, dp), X = show(ans, dp);
    return take ? num(`${T} − ${A} = ?`, ans, wrong, `${T} − ${A} = ${X}`, dp) : num(`${A} + ? = ${T}`, ans, wrong, `${A} + ${X} = ${T}`, dp);
  }
  const bonds4 = ladder([["a"], ["b"], ["c"], ["d"], ["e"], ["f"], ["g"], ["h"], ["i"], ["c", "e", "f", "g", "h", "i"]], {
    a: () => bond(100, 1), b: () => bond(1000, 50), c: () => bond(1000, 10), d: () => bond(10, 1, 1), e: () => bond(1000, 1), f: () => bond(10000, 100), g: () => bond(100, 1, 1),
    h: () => pick([() => bond(1000, 1, 0, true), () => bond(100, 1, 1, true)])(), i: () => bond(100, 1, 2),
  });
  const bonds5 = ladder([["a"], ["b"], ["c"], ["d"], ["e"], ["f"], ["g"], ["h"], ["i"], ["c", "d", "e", "f", "g", "h", "i"]], {
    a: () => bond(100, 1, 1), b: () => bond(1000, 1), c: () => bond(100, 1, 2), d: () => bond(10000, 10), e: () => bond(1000, 1, 2), f: () => bond(1000000, 10000), g: () => bond(1000, 1, 1),
    h: () => pick([() => bond(1000, 1, 2, true), () => bond(10000, 10, 0, true)])(), i: () => bond(1000, 1, 3),
  });

  // ----- times tables, one table T at a time -----
  const mul = (T, a, b, u, v, tail) => { // T times n, with either side made 10, 100 or 1,000 times bigger
    const p = T * a * b * u * v, l = T * u, r = a * b * v;
    return num(Math.random() < 0.5 ? `${show(l)} × ${show(r)} = ?` : `${show(r)} × ${show(l)} = ?`, p, [p * 10, p / 10, p + l, p - l].filter((x) => Number.isInteger(x) && x > 0), `${T} × ${a * b} = ${T * a * b}, so ${show(l)} × ${show(r)} = ${show(p)}` + (tail || ""));
  };
  const facts = (T) => ({
    mul: (lv) => { const n = lv === 1 ? R(2, 10) : R(2, 12), p = T * n; return num(Math.random() < 0.5 ? `${n} × ${T} = ?` : `${T} × ${n} = ?`, p, [p + T, p - T, p + 1, p - 1, p + 2], `${T} × ${n} = ${p}`); },
    miss: () => { const n = R(2, 12), p = T * n; return num(`${T} × ? = ${p}`, n, [n + 1, n - 1, n + 2], `${T} × ${n} = ${p}`); },
    div: () => { const n = R(2, 12), p = T * n; return num(`${p} ÷ ${T} = ?`, n, [n + 1, n - 1, n + 2], `${p} ÷ ${T} = ${n}`); },
    divq: () => { const n = R(2, 12), p = T * n; return num(`? ÷ ${T} = ${n}`, p, [p + T, p - T, n + T, p + 1], `${p} ÷ ${T} = ${n}`); },
    tens: () => mul(T, R(2, 9), 1, ...pick([[10, 1], [1, 10]])),
    hundreds: () => mul(T, R(2, 9), 1, ...pick([[100, 1], [1, 100]])),
    both: () => mul(T, R(2, 9), 1, 10, 10),
    big: () => mul(T, R(2, 9), 1, ...pick([[10, 100], [100, 10], [1000, 1], [1, 1000]])),
    three: () => { const a = R(2, 3), b = R(2, 4), p = T * a * b; return num(`${a} × ${T} × ${b} = ?`, p, [T * a + b, p + T, p - T, T * (a + b)], `${a} × ${T} = ${a * T}, then ${a * T} × ${b} = ${p}`); },
    divtens: () => { const n = R(2, 9), k = pick([10, 100]), p = T * n * k; return num(`${show(p)} ÷ ${T} = ?`, n * k, [n * k * 10, (n * k) / 10, (n + 1) * k, (n - 1) * k], `${T * n} ÷ ${T} = ${n}, so ${show(p)} ÷ ${T} = ${show(n * k)}`); },
    long: () => { const n = R(13, 49), p = T * n, t = Math.floor(n / 10) * 10; return num(`${n} × ${T} = ?`, p, [p + T, p - T, p + 10, p - 10, t * T + (n % 10)], `${t} × ${T} = ${t * T} and ${n % 10} × ${T} = ${(n % 10) * T}, so ${n} × ${T} = ${p}`); },
    dec: () => { const n = R(2, 12), p = T * n, l = Math.random() < 0.5; return num(l ? `${show(T, 1)} × ${n} = ?` : `${show(n, 1)} × ${T} = ?`, p, [p * 10, p + (l ? T : n), Math.max(1, p - (l ? T : n))], `${T} × ${n} = ${p}, so the answer is ${show(p, 1)}`, 1); },
    dec2: () => { const n = R(2, 9), p = T * n; return num(`${show(T, 2)} × ${n} = ?`, p, [p * 10, p * 100, p + T], `${T} × ${n} = ${p}, so the answer is ${show(p, 2)}`, 2); },
    decdiv: () => { const n = R(2, 12), p = T * n; return num(`${show(p, 1)} ÷ ${T} = ?`, n, [n * 10, n + 1, n - 1], `${p} ÷ ${T} = ${n}, so ${show(p, 1)} ÷ ${T} = ${show(n, 1)}`, 1); },
  });
  const table4 = (T) => ladder([["mul"], ["mul"], ["miss", "mul"], ["div", "mul"], ["div", "miss", "mul"], ["divq", "div"], ["tens", "mul"], ["three", "div"], ["tens", "three", "divq"], ["mul", "div", "miss", "divq", "tens", "three"]], facts(T));
  const table5 = (T) => ladder([["mul", "div"], ["div", "miss"], ["tens"], ["hundreds"], ["divq", "tens"], ["divtens"], ["both"], ["long"], ["both", "divtens", "long"], ["div", "hundreds", "divtens", "both", "long"]], facts(T));
  const table6 = (T) => ladder([["mul", "div"], ["both", "tens"], ["divtens"], ["long"], ["dec"], ["big"], ["decdiv"], ["dec2"], ["dec", "decdiv", "long"], ["both", "divtens", "long", "dec", "big", "decdiv", "dec2"]], facts(T));

  // ----- column subtraction: any width, with decimals for Year 6 -----
  function columnPack(width, dp, wants) {
    return (level) => {
      const [min, max, zero] = wants[level - 1], lo = 10 ** (width - 1), hi = 10 ** width - 1;
      const at = (n) => show(n, dp);
      let a, b, i = 0, good = false;
      do {
        a = R(2 * lo + 1, hi); b = R(lo, a - lo);
        const st = WR.columnSteps(a, b, { width, dp }).steps, n = st.filter((s) => /^Exchange/.test(s.answer)).length;
        const chain = st.some((s, k) => k && /^Exchange/.test(s.answer) && /^Exchange/.test(st[k - 1].answer));
        good = n >= min && n <= max && chain === !!zero && b % 10 !== 0 && (dp ? a % 10 !== 0 || level > 6 : true);
      } while (!good && ++i < 6000);
      const ans = a - b;
      return { text: `${at(a)} − ${at(b)}`, answer: at(ans), options: WR.shuffle([at(ans), at(ans + 10), at(ans + lo)]), explain: `${at(a)} − ${at(b)} = ${at(ans)}` };
    };
  }

  // ----- place value (Year 4) -----
  const shift = (n, k, div) => { // times or divided by 10 or 100
    const dp = div ? k : 0, unit = 10 ** k, ans = div ? n : n * unit;
    return num(div ? `${show(n)} ÷ ${unit} = ?` : `${show(n)} × ${unit} = ?`, ans, div ? [n * 10, k === 2 ? n / 10 : n * 100].filter(Number.isInteger) : [ans / 10, ans * 10], `${show(n)} ${div ? "÷" : "×"} ${unit} = ${show(ans, dp)}`, dp);
  };
  const roman = (n) => { let s = ""; for (const [v, r] of [[100, "C"], [90, "XC"], [50, "L"], [40, "XL"], [10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"]]) while (n >= v) { s += r; n -= v; } return s; };
  const place4 = ladder([["more"], ["more", "worth"], ["worth", "times"], ["times", "count"], ["big", "count"], ["div"], ["neg", "count"], ["roman", "neg"], ["div", "bigdec"], ["more", "worth", "times", "count", "div", "neg", "roman", "bigdec"]], {
    more: (lv) => { const k = lv === 1 ? 1000 : pick([10, 100, 1000]), n = R(1100, 8890), up = Math.random() < 0.5, a = up ? n + k : n - k; return num(`${show(k)} ${up ? "more" : "less"} than ${show(n)}`, a, [up ? n + k / 10 : n - k / 10, up ? n - k : n + k, k < 1000 ? (up ? n + k * 10 : n - k * 10) : n + 100], `${show(n)} ${up ? "+" : "−"} ${show(k)} = ${show(a)}`); },
    worth: () => { const n = some(() => R(1001, 9999), (n) => new Set(String(n)).size === 4 && !String(n).includes("0")), i = R(0, 2), d = Number(String(n)[i]), a = d * 10 ** (3 - i); return num(`What is the ${d} worth in ${show(n)}?`, a, [a / 10, a * 10 > 9999 ? d : a * 10, d], `In ${show(n)} the ${d} is worth ${show(a)}`); },
    times: () => shift(R(11, 99), pick([1, 2]), false),
    div: () => { const k = pick([1, 2]); return shift(some(() => R(2, 99), (n) => n % 10 !== 0), k, true); },
    count: () => { const k = pick([6, 7, 9, 25, 1000]), s = R(1, k === 1000 ? 5 : 7) * k, a = s + 3 * k; return num(`${show(s)}, ${show(s + k)}, ${show(s + 2 * k)}, ?`, a, k === 1000 ? [a - 900, a + 1000] : [a + 1, a - 1, a + k, a + 2], `Counting in ${show(k)}s: ${show(s + 2 * k)} then ${show(a)}`); },
    big: () => { const d = WR.shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9]).slice(0, 4), v = (o) => Number(o.map((i) => d[i]).join("")), l = [v([0, 1, 2, 3]), v([0, 2, 1, 3]), v([0, 3, 2, 1])].sort((x, y) => y - x); return which("Which number is the largest?", show(l[0]), [show(l[1]), show(l[2])], `${show(l[0])} is larger than ${show(l[1])} and ${show(l[2])}`); },
    bigdec: () => { const w = R(1, 9), t = R(1, 7), v = [w * 100 + (t + 1) * 10 + R(1, 4), w * 100 + t * 10 + R(5, 9), w * 100 + R(1, 9)]; return which("Which number is the largest?", show(v[0], 2), [show(v[1], 2), show(v[2], 2)], `${show(v[0], 2)} has the most tenths, so it is the largest`); },
    neg: () => { if (Math.random() < 0.5) { const a = R(1, 6), b = R(a + 1, a + 8); return num(`${a} − ${b} = ?`, a - b, [b - a, a - b - 1, a - b + 1], `Counting back ${b} from ${a} goes past 0 to ${show(a - b)}`, 0, true); } const k = pick([1, 2, 3, 5]), s = k * R(0, 2), a = s - 3 * k; return num(`${s}, ${show(s - k)}, ${show(s - 2 * k)}, ?`, a, [a + 2 * k, a - k, -a], `Counting back in ${k}s: ${show(s - 2 * k)} then ${show(a)}`, 0, true); },
    roman: () => { const n = R(4, 100), swap = [n + 10, n - 10, n + 2, n - 2, n + 20].filter((v) => v > 0); return num(`${roman(n)} = ? (Roman numerals)`, n, swap, `${roman(n)} is ${n}`); },
  });

  // ----- fractions -----
  const ofAmount = (dens, unit, most) => { const d = pick(dens), n = unit ? 1 : R(2, d - 1) || 1, k = R(2, most), a = n * k; return num(`${F(n, d)} of ${d * k}`, a, unit ? [k + 1, k - 1, d, k * 2] : [k, a + k, a - k, d * k - a], `${d * k} ÷ ${d} = ${k}` + (n > 1 ? `, and ${k} × ${n} = ${a}` : "")); };
  const sameDen = (dens, over, take) => {
    const d = pick(dens);
    if (take) { const a = R(3, d - 1 + (over ? d : 0)), b = R(1, Math.min(a, d) - 1); return frac(`${F(a, d)} − ${F(b, d)} = ?`, [a - b, d], [[a - b + 1, d], [a + b, d], [a - b - 1, d]], `Keep the bottom number: ${F(a, d)} − ${F(b, d)} = ${F(a - b, d)}`); }
    const s = over ? R(d + 1, 2 * d - 2) : R(2, d - 1), a = over ? R(s - d + 1, d - 1) : R(1, s - 1), b = s - a;
    return frac(`${F(a, d)} + ${F(b, d)} = ?`, [s, d], [[s, 2 * d], [s + 1, d], [s - 1, d]], `Keep the bottom number: ${F(a, d)} + ${F(b, d)} = ${F(s, d)}`);
  };
  const fromOne = (dens) => { const d = pick(dens), a = R(1, d - 1); return frac(`1 − ${F(a, d)} = ?`, [d - a, d], [[a, d], [d - a + 1, d], [d - a - 1, d]], `1 is ${F(d, d)}, and ${F(d, d)} − ${F(a, d)} = ${F(d - a, d)}`); };
  const equal = (bases, most) => { const [n, d] = pick(bases), k = R(2, most); return frac(`Which is the same as ${F(n, d)}?`, [n * k, d * k], [[n + k, d + k], [n * k + 1, d * k], [n * k, d * k + 1], [n * k, d * (k + 1)]], `Multiply top and bottom by ${k}: ${F(n, d)} = ${F(n * k, d * k)}`); };
  const largest = (list, why) => { const l = list.slice().sort((a, b) => b[0] / b[1] - a[0] / a[1]); return which("Which fraction is the largest?", F(...l[0]), [F(...l[1]), F(...l[2])], why(l)); };
  const unitLargest = () => largest(WR.shuffle([2, 3, 4, 5, 6, 7, 8, 10]).slice(0, 3).map((d) => [1, d]), (l) => `${F(...l[0])} is the largest: fewer parts means bigger parts`);
  const sameLargest = () => { const d = R(5, 10); return largest(WR.shuffle([...Array(d - 1).keys()]).slice(0, 3).map((n) => [n + 1, d]), (l) => `The parts are the same size, so ${F(...l[0])} is the largest`); };
  const tenth = () => { const n = R(1, 9); return frac(`${n} ÷ 10 = ?`, [n, 10], [[10, n], [n, 100], [n + 1, 10], [1, n]], `${n} ÷ 10 = ${F(n, 10)}`); };
  const decOf = (kinds) => { // a fraction as a decimal, in thousandths
    const [n, d] = pick(kinds)(), a = (n * 1000) / d, slip = d === 10 ? n * 10 : d === 100 ? n * 100 : n * 100 + d * 10;
    return num(`${F(n, d)} as a decimal`, a, [slip, a >= 100 ? Math.round(a / 10) : a * 10, a + 100, a > 100 ? a - 100 : a + 50], `${F(n, d)} = ${show(a, 3)}`, 3);
  };
  const T10 = () => [R(1, 9), 10], T100 = () => some(() => [R(1, 99), 100], ([n]) => n % 10 !== 0), QH = () => pick([[1, 4], [1, 2], [3, 4]]), FIFTH = () => [R(1, 4), 5], EIGHTH = () => [pick([1, 3, 5, 7]), 8], T1000 = () => some(() => [R(1, 999), 1000], ([n]) => n % 10 !== 0);
  const SMALL = [[1, 2], [1, 3], [1, 4], [2, 3], [3, 4], [1, 5]], MORE = SMALL.concat([[2, 5], [3, 5], [4, 5], [5, 6], [3, 8], [3, 10]]);

  const frac3 = ladder([["unit"], ["ularge"], ["add"], ["take"], ["tenth", "slarge"], ["same"], ["one", "add"], ["non"], ["same", "non"], ["unit", "ularge", "add", "take", "tenth", "same", "one", "non"]], {
    unit: () => ofAmount([2, 3, 4, 5, 10], true, 6), ularge: unitLargest, slarge: sameLargest, add: () => sameDen([4, 5, 6, 7, 8, 9, 10], false), take: () => sameDen([5, 6, 7, 8, 9, 10], false, true),
    tenth, same: () => equal(SMALL.slice(0, 5), 4), one: () => fromOne([3, 4, 5, 6, 8, 10]), non: () => ofAmount([3, 4, 5, 8], false, 6),
  });
  const frac4 = ladder([["unit"], ["add"], ["dec"], ["take", "one"], ["same"], ["non"], ["over"], ["quarters", "hund"], ["same", "non", "hund"], ["non", "same", "over", "take", "dec", "quarters", "hund"]], {
    unit: () => ofAmount([3, 4, 5, 6, 7, 8, 9], true, 12), non: () => ofAmount([3, 4, 5, 6, 7, 8], false, 9), add: () => sameDen([5, 6, 7, 8, 9, 10, 12], false), over: () => sameDen([5, 6, 7, 8, 9], true), take: () => sameDen([5, 7, 8, 9], true, true),
    one: () => fromOne([5, 7, 8, 9, 12]), same: () => equal(MORE, 6), dec: () => decOf([T10]), quarters: () => decOf([QH]), hund: () => decOf([T100]),
  });
  const asPercent = (kinds) => { const [n, d] = pick(kinds)(), a = (n * 100) / d; const list = [d === 10 ? n : n * 10 + (d < 10 ? d : 0), a + 10, a - 10, a + 5].filter((v) => v > 0 && v < 100 && v !== a); return choose(`${F(n, d)} as a percentage`, a + "%", list.map((v) => v + "%"), `${F(n, d)} = ${F(a, 100)} = ${a}%`, () => R(1, 99) + "%"); };
  const percentDec = () => { const p = some(() => R(1, 99), (p) => p % 10 !== 0 || p < 90); return num(`${p}% as a decimal`, p * 10, [p < 100 ? p * 100 : p, p, p * 10 + 100], `${p}% = ${F(p, 100)} = ${show(p, 2)}`, 3); };
  const mixed = () => { const d = R(2, 9), w = R(1, 4), r = some(() => R(1, d - 1), (r) => gcd(r, d) === 1), n = w * d + r; return frac(`${F(n, d)} as a mixed number`, [n, d], [[n + d, d], [w * d + (r % (d - 1)) + 1, d], [n - 1, d], [n + 1, d]].filter(([a, b]) => a > b && a % b), `${n} ÷ ${d} = ${w} remainder ${r}, so ${F(n, d)} = ${M(n, d)}`, M); };
  const improper = () => { const d = R(2, 9), w = R(1, 4), r = some(() => R(1, d - 1), (r) => gcd(r, d) === 1), n = w * d + r; return frac(`${M(n, d)} as a top-heavy fraction`, [n, d], [[w * 10 + r, d], [w + r + d, d], [n + d, d], [n - 1, d]].filter(([a, b]) => a > b && a % b), `${w} × ${d} + ${r} = ${n}, so it is ${F(n, d)}`); };
  const addTo = (unlike, take) => { // unlike: bottoms that share no easy link, for Year 6
    const [b, d] = pick(unlike ? [[2, 3], [3, 4], [2, 5], [3, 5], [4, 5], [4, 6], [6, 8]] : [[2, 4], [2, 6], [2, 8], [3, 6], [3, 9], [4, 8], [5, 10], [2, 10], [4, 12], [6, 12]]);
    const L = (b * d) / gcd(b, d);
    const [p, q] = some(() => [R(1, b - 1), R(1, d - 1)], ([p, q]) => gcd(p, b) === 1 && gcd(q, d) === 1 && (take ? p / b > q / d : p / b + q / d < 1));
    const s = take ? (p * L) / b - (q * L) / d : (p * L) / b + (q * L) / d, op = take ? "−" : "+";
    const wrong = take ? [[Math.abs(p - q) || 1, Math.abs(b - d)], [s + 1, L], [s + 2, L]] : [[p + q, b + d], [p + q, L], [s + 1, L], [s - 1, L]];
    return frac(`${F(p, b)} ${op} ${F(q, d)} = ?`, [s, L], wrong, `${F((p * L) / b, L)} ${op} ${F((q * L) / d, L)} = ${F(s, L)}`);
  };
  const timesWhole = () => { const [n, d] = some(() => [R(1, 5), R(3, 11)], ([n, d]) => n < d && gcd(n, d) === 1 && d > 2 * n), k = R(2, Math.floor((d - 1) / n)); return frac(`${F(n, d)} × ${k} = ?`, [n * k, d], [[n * k, d * k], [n, d * k], [n * k + 1, d], [n + k, d]], `${n} × ${k} = ${n * k}, so ${F(n, d)} × ${k} = ${F(n * k, d)}`); };
  const relatedLargest = () => largest(some(() => { const d = pick([8, 10, 12]); return WR.shuffle([[1, 2], [R(1, d - 1), d], d === 10 ? [R(1, 4), 5] : [R(1, 3), 4]]); }, (l) => new Set(l.map(([n, d]) => n / d)).size === 3), (l) => `${F(...l[0])} is the largest`);
  const frac5 = ladder([["dec", "same"], ["pct"], ["mixed"], ["pdec"], ["add"], ["improper", "mixed"], ["times"], ["large", "take"], ["pctq", "thou"], ["same", "pct", "mixed", "pdec", "add", "take", "improper", "times", "large", "pctq", "thou"]], {
    dec: () => decOf([T10, T100, QH]), same: () => equal(MORE, 9), pct: () => asPercent([T10, T100]), pctq: () => asPercent([QH, FIFTH, () => pick([[7, 20], [9, 20], [3, 25], [8, 25], [11, 50], [3, 20]])]), mixed, improper, pdec: percentDec,
    add: () => addTo(false), take: () => addTo(false, true), times: timesWhole, large: relatedLargest, thou: () => decOf([T1000]),
  });
  const simplest = () => { const [n, d] = pick(MORE.concat([[5, 8], [7, 10], [5, 9], [4, 7], [2, 9]])), k = R(2, 8); return frac(`Simplify ${F(n * k, d * k)}`, [n, d], [[n, d + 1], [n + 1, d + 1], [n + 1, d], [n * k - k + 1, d * k - k + 1]], `Divide top and bottom by ${k}: ${F(n * k, d * k)} = ${F(n, d)}`); };
  const timesFrac = () => { const [a, b, c, d] = some(() => [R(1, 3), R(2, 6), R(1, 4), R(2, 6)], ([a, b, c, d]) => a < b && c < d && gcd(a, b) === 1 && gcd(c, d) === 1); return frac(`${F(a, b)} × ${F(c, d)} = ?`, [a * c, b * d], [[a + c, b + d], [a * c, b + d], [a * d, b * c], [a * c + 1, b * d]], `Multiply the tops and the bottoms: ${F(a * c, b * d)}`); };
  const divWhole = () => { const [n, d] = pick([[1, 2], [1, 3], [1, 4], [2, 3], [3, 4], [1, 5], [2, 5], [3, 5]]), k = R(2, 5); return frac(`${F(n, d)} ÷ ${k} = ?`, [n, d * k], [[n * k, d], [n, d + k], [n + 1, d * k], [k, d * n]], `Multiply the bottom by ${k}: ${F(n, d * k)}`); };
  const frac6 = ladder([["simple"], ["non"], ["add"], ["dec"], ["take"], ["mulf"], ["divw"], ["add", "take", "eighth"], ["mulf", "divw", "mixed"], ["simple", "add", "take", "eighth", "mulf", "divw", "mixed", "non"]], {
    simple: simplest, non: () => ofAmount([3, 4, 5, 6, 7, 8, 9], false, 12), add: () => addTo(true), take: () => addTo(true, true), dec: () => decOf([T100, FIFTH, QH, T1000]), eighth: () => decOf([EIGHTH]), mulf: timesFrac, divw: divWhole, mixed: () => pick([mixed, improper])(),
  });

  // ----- squares, cubes, factors and primes (Year 5) -----
  const PRIMES = [2, 3, 5, 7, 11, 13, 17, 19], prime = (n) => n > 1 && ![2, 3, 5, 7].some((p) => n !== p && n % p === 0);
  const factorPair = (n) => { for (let i = 2; i * i <= n; i++) if (n % i === 0) return [i, n / i]; return [1, n]; };
  const prime5 = ladder([["sq"], ["mult"], ["fact"], ["sq", "prime"], ["cube"], ["prime"], ["common"], ["bigprime", "cube"], ["sqsum", "common"], ["sq", "cube", "mult", "fact", "prime", "bigprime", "common", "sqsum"]], {
    sq: () => { const n = R(2, 12); return num(`${n}² = ?`, n * n, [n * 2, n * n + n, n * n - n, n * n + 1], `${n}² = ${n} × ${n} = ${n * n}`); },
    cube: () => { const n = pick([2, 3, 4, 5, 10]); return num(`${n}³ = ?`, n ** 3, [n * 3, n * n, n ** 3 + n, n ** 3 - n], `${n}³ = ${n} × ${n} × ${n} = ${show(n ** 3)}`); },
    sqsum: () => { const [a, b] = some(() => [R(2, 9), R(2, 9)], ([a, b]) => a !== b); return num(`${a}² + ${b}² = ?`, a * a + b * b, [(a + b) * 2, (a + b) ** 2, a * a + b * b + a, a * a + b * 2], `${a * a} + ${b * b} = ${a * a + b * b}`); },
    mult: () => { const k = pick([3, 4, 6, 7, 8, 9]), n = k * R(4, 12), w = some(() => [n + R(1, k - 1), n - R(1, k - 1)], () => true); return which(`Which is a multiple of ${k}?`, show(n), w.map((v) => show(v)), `${k} × ${n / k} = ${n}`); },
    fact: () => { const n = pick([12, 16, 18, 20, 24, 28, 30, 32, 36, 40, 42, 48, 54, 56, 60, 72]), all = [...Array(n - 1).keys()].map((i) => i + 2).filter((i) => i < n && i <= 20), ok = pick(all.filter((i) => n % i === 0)); return which(`Which is a factor of ${n}?`, String(ok), WR.shuffle(all.filter((i) => n % i && i > 2 && i < 16)).slice(0, 2).map(String), `${ok} × ${n / ok} = ${n}`); },
    prime: () => { const p = pick(PRIMES), w = WR.shuffle([4, 6, 8, 9, 10, 12, 14, 15, 16, 18, 20]).slice(0, 2); return which("Which is a prime number?", String(p), w.map(String), `${p} is prime: only 1 and ${p} go into it`); },
    bigprime: () => { const p = some(() => R(21, 97), prime), w = WR.shuffle([21, 27, 33, 39, 49, 51, 57, 63, 69, 77, 81, 87, 91, 93]).slice(0, 2), [a, b] = factorPair(w[0]); return which("Which is a prime number?", String(p), w.map(String), `${p} is prime. ${w[0]} is not: ${a} × ${b} = ${w[0]}`); },
    common: () => { const g = pick([3, 4, 5, 6, 7, 8]), [a, b] = some(() => [R(2, 5), R(2, 6)], ([a, b]) => a !== b && gcd(a, b) === 1), n = g * a, m = g * b; const w = WR.shuffle([2, 3, 4, 5, 6, 7, 8, 9, 10, 12].filter((v) => n % v || m % v)); return which(`Which is a factor of both ${n} and ${m}?`, String(g), w.slice(0, 2).map(String), `${g} × ${a} = ${n} and ${g} × ${b} = ${m}`); },
  });

  // ----- percentages and ratio (Year 6) -----
  const percentOf = (list, k) => { const p = pick(list), base = k * R(2, 12), a = (base * p) / 100; return num(`${p}% of ${show(base)}`, a * 10, [base, (a + base / 10) * 10, a * 20, a * 5].filter((v) => Number.isInteger(v) && v !== a * 10), p === 10 ? `${show(base)} ÷ 10 = ${show(a * 10, 1)}` : `10% is ${show(base, 1)}, so ${p}% is ${show(a * 10, 1)}`, 1); };
  const percent6 = ladder([["ten"], ["easy"], ["equiv"], ["mid"], ["recipe"], ["hard"], ["ratio"], ["off"], ["part", "ratio"], ["mid", "equiv", "recipe", "hard", "ratio", "off", "part"]], {
    ten: () => percentOf([10, 50], 20), easy: () => percentOf([20, 25, 30, 75], 20), mid: () => percentOf([40, 60, 70, 80, 90, 5], 20), hard: () => percentOf([15, 35, 45, 65, 85], 20),
    equiv: () => pick([() => asPercent([QH, FIFTH, T10]), percentDec])(),
    recipe: () => { const a = R(2, 5), b = some(() => R(2, 9), (b) => b !== a), each = R(2, 12) * 5, L = a * each; return choose(`${a} pens cost ${L}p. How much are ${b}?`, b * each + "p", [L + b, L + (b - a) * 10, (b + 1) * each, L * b].filter((v) => v > 0 && v !== b * each).map((v) => v + "p"), `1 pen costs ${each}p, so ${b} cost ${b * each}p`, () => (b + R(1, 5)) * each + "p"); },
    ratio: () => { const [a, b] = some(() => [R(1, 5), R(2, 7)], ([a, b]) => a < b && gcd(a, b) === 1), k = R(2, 9), n = (a + b) * k; return num(`Share ${n} in the ratio ${a}:${b}. Bigger share?`, b * k, [a * k, Math.round(n / 2), (b + 1) * k, (b - 1) * k], `${n} ÷ ${a + b} = ${k}, and ${k} × ${b} = ${b * k}`); },
    off: () => { const p = pick([10, 20, 25, 50]), base = 20 * R(2, 10), a = base - (base * p) / 100; return choose(`£${base} with ${p}% off`, "£" + a, [base - p, (base * p) / 100, a + 5, a - 5].filter((v) => v > 0 && v !== a).map((v) => "£" + v), `${p}% of £${base} is £${base - a}, so it costs £${a}`, () => "£" + (a + R(1, 9))); },
    part: () => { const p = pick([10, 20, 25, 50]), w = R(2, 12) * (p === 25 ? 1 : 2), base = (w * 100) / p; return num(`${p}% of a number is ${w}. What is the number?`, base, [Math.round((w * p) / 100) || w * 2, w * p, base + w, base * 2], `${100 / p} × ${w} = ${base}`); },
  });

  // ----- order of operations and algebra (Year 6) -----
  const rules6 = ladder([["bod"], ["solve1"], ["brack"], ["neg"], ["bod2"], ["seq", "sub"], ["solve2"], ["cross", "neg"], ["hcf", "square"], ["bod2", "brack", "neg", "sub", "solve2", "cross", "hcf", "square", "seq"]], {
    bod: () => { const [a, b, c] = [R(2, 9), R(2, 6), R(2, 6)]; return num(`${a} + ${b} × ${c} = ?`, a + b * c, [(a + b) * c, a + b + c, a * b + c], `Multiply first: ${b} × ${c} = ${b * c}, then ${a} + ${b * c} = ${a + b * c}`); },
    bod2: () => { const c = R(2, 6), q = R(2, 6), b = c * q, A = some(() => R(b + 1, b + 20), (v) => (v - b) % c === 0); return num(`${A} − ${b} ÷ ${c} = ?`, A - q, [(A - b) / c, A - b - c > 0 ? A - b - c : A + q, A - q + 1], `Divide first: ${b} ÷ ${c} = ${q}, then ${A} − ${q} = ${A - q}`); },
    brack: () => { const [a, b, c] = [R(2, 9), R(2, 9), R(2, 6)]; return num(`(${a} + ${b}) × ${c} = ?`, (a + b) * c, [a + b * c, a * c + b, (a + b) * c + c], `Brackets first: ${a + b} × ${c} = ${(a + b) * c}`); },
    square: () => { const a = R(2, 5), b = R(2, 6); return num(`${a} × ${b}² = ?`, a * b * b, [(a * b) ** 2, a * b * 2, a + b * b], `${b}² = ${b * b}, then ${a} × ${b * b} = ${a * b * b}`); },
    solve1: () => { const x = R(3, 15); if (Math.random() < 0.5) { const k = R(3, 15); return num(`n + ${k} = ${x + k}. What is n?`, x, [x + 2 * k, x + 1, x - 1], `${x + k} − ${k} = ${x}`); } const k = R(3, 9); return num(`${k}n = ${k * x}. What is n?`, x, [k * x - k, x + 1, x - 1], `${k * x} ÷ ${k} = ${x}`); },
    solve2: () => { const x = R(2, 10), k = R(2, 6), m = R(1, 12); return num(`${k}n + ${m} = ${k * x + m}. What is n?`, x, [x + 1, x - 1, k * x, x + 2], `${k * x + m} − ${m} = ${k * x}, then ${k * x} ÷ ${k} = ${x}`); },
    sub: () => { const a = R(2, 9), k = R(2, 6), m = R(1, 9); return num(`a = ${a}. What is ${k}a + ${m}?`, k * a + m, [k * 10 + a + m, k + a + m, k * (a + m)], `${k} × ${a} = ${k * a}, then add ${m}: ${k * a + m}`); },
    neg: () => { const a = R(1, 9), b = R(1, 12); if (Math.random() < 0.5) return num(`−${a} + ${b} = ?`, b - a, [-(a + b), a + b, a - b, b - a + 1], `Counting up ${b} from −${a} gives ${show(b - a)}`, 0, true); return num(`−${a} − ${b} = ?`, -a - b, [b - a, a - b, a + b], `Counting down ${b} from −${a} gives ${show(-a - b)}`, 0, true); },
    cross: () => { const a = R(2, 12), b = some(() => R(2, 15), (b) => b !== a); return num(`From −${a}°C to ${b}°C is a rise of?`, a + b, [Math.abs(b - a), a + b + 1, a + b - 1], `${a} up to zero and ${b} more: ${a + b}`); },
    seq: () => { const s = R(1, 20), k = R(3, 12), up = Math.random() < 0.6, g = (i) => s + (up ? k : -k) * i; return num(`${show(g(0))}, ${show(g(1))}, ${show(g(2))}, ?`, g(3), [g(3) + (up ? 1 : -1), g(4), g(3) - (up ? 1 : -1), -g(3)], `The rule is ${up ? "add" : "subtract"} ${k}: ${show(g(3))}`, 0, true); },
    hcf: () => { const g = R(3, 9), [a, b] = some(() => [R(2, 4), R(3, 6)], ([a, b]) => a !== b && gcd(a, b) === 1), n = g * a, m = g * b; if (Math.random() < 0.6) return num(`Highest common factor of ${n} and ${m}`, g, [2, 1, g * 2, 3, g + 1], `${g} × ${a} = ${n} and ${g} × ${b} = ${m}`); const p = pick([[4, 6], [6, 8], [3, 5], [4, 5], [6, 9], [8, 12], [5, 6], [10, 15]]), L = (p[0] * p[1]) / gcd(...p); return num(`Lowest common multiple of ${p[0]} and ${p[1]}`, L, [p[0] * p[1], L * 2, p[0] + p[1], gcd(...p)], `${p[0]} × ${L / p[0]} = ${L} and ${p[1]} × ${L / p[1]} = ${L}`); },
  });

  // ----- the four years -----
  // think and travel are as in js/packs.js; learn: the tables that year's children are working on; sums: sums in a game of Beat the Defender
  const tables = (y, make, think, travel) => { const l = []; for (let T = 1; T <= 12; T++) l.push({ id: `y${y}-times${T}`, table: T, name: T + " times table", topic: T + " times table", gen: make(T), colour: "#ff8a5b", race: 10, travel, think }); return l; };
  const P = (id, name, topic, gen, colour, think, travel, race = 10) => ({ id, name, topic, gen, colour, race, travel, think });
  const D = (id, topic, gen, think, sums, cols) => ({ id, name: "Beat the Defender", topic, gen, colour: "#6ee7a8", modes: ["defend"], think, sums, cols });
  const C = { round: "#ffd23f", bonds: "#5ad1ff", frac: "#c59bff", extra: "#ff7bac", more: "#5ad1ff" };
  const sub3 = WR.packById("subtract"), round3 = WR.packById("round"), bonds3 = WR.packById("bonds");
  sub3.sums = 5; sub3.cols = { width: 3, dp: 0 };

  WR.YEARS = {
    3: { packs: [sub3, round3, bonds3, P("y3-frac", "Fractions Final", "Fractions of amounts, adding and comparing", frac3, C.frac, [1.8, 11], [7, 4, 0.07])],
      tables: WR.TABLES, tableNote: "Year 3 learns the 3, 4 and 8 times tables.", learn: [3, 4, 8] },
    4: { packs: [
      D("y4-subtract", "Column subtraction with 4-digit numbers", columnPack(4, 0, [[0, 0], [1, 1], [1, 1], [2, 2], [2, 2], [2, 3], [3, 3], [2, 3, 1], [2, 3, 1], [2, 3, 1]]), [1.7, 9], 4, { width: 4, dp: 0 }),
      P("y4-round", "Rounding Road", "Rounding to 10, 100 and 1,000, and decimals", round4, C.round, [1.6, 9.5], [6.4, 3.6, 0.07], 15),
      P("y4-bonds", "Bonds Arena", "Bonds to 1, 10, 100, 1,000 and 10,000", bonds4, C.bonds, [1.6, 10], [6.4, 3.6, 0.07], 15),
      P("y4-frac", "Fractions Final", "Equal fractions, adding, amounts and decimals", frac4, C.frac, [1.8, 11], [7, 4, 0.07]),
      P("y4-place", "Place Value Pitch", "4-digit numbers, × and ÷ by 10, negatives, Roman numerals", place4, C.extra, [1.7, 10], [6.6, 3.8, 0.07]),
    ], tables: tables(4, table4, [0.8, 6], [4, 2, 0.09]), tableNote: "Year 4 learns every table up to 12 × 12.", learn: [6, 7, 9, 11, 12] },
    5: { packs: [
      D("y5-subtract", "Column subtraction with 5-digit numbers", columnPack(5, 0, [[1, 1], [2, 2], [2, 2], [2, 3], [3, 3], [3, 3], [3, 4], [2, 3, 1], [3, 4, 1], [3, 4, 1]]), [1.5, 8], 3, { width: 5, dp: 0 }),
      P("y5-round", "Rounding Road", "Rounding up to 1,000,000, and decimals", round5, C.round, [1.8, 10.5], [6.8, 4, 0.07], 15),
      P("y5-bonds", "Bonds Arena", "Bonds with decimals and big numbers", bonds5, C.bonds, [1.8, 11], [7, 4, 0.07], 15),
      P("y5-frac", "Fractions Final", "Fractions, decimals and percentages", frac5, C.frac, [2, 13], [7.6, 4.6, 0.07]),
      P("y5-prime", "Prime League", "Squares, cubes, factors and prime numbers", prime5, C.extra, [1.6, 11], [6.8, 4, 0.07]),
    ], tables: tables(5, table5, [1, 7.5], [4.8, 2.6, 0.09]), tableNote: "Year 5 uses the tables with tens, hundreds and 2-digit numbers.", learn: [] },
    6: { packs: [
      D("y6-subtract", "Column subtraction with decimals", columnPack(4, 2, [[1, 1], [1, 1], [2, 2], [2, 2], [2, 3], [3, 3], [3, 3], [2, 3, 1], [2, 3, 1], [2, 3, 1]]), [1.4, 7.5], 4, { width: 4, dp: 2 }),
      P("y6-round", "Rounding Road", "Rounding up to 10,000,000, decimals and estimating", round6, C.round, [2, 11], [7, 4.2, 0.07], 15),
      P("y6-frac", "Fractions Final", "Adding, multiplying, dividing and simplifying", frac6, C.frac, [2.4, 16], [8.4, 5.2, 0.07]),
      P("y6-percent", "Percentage Play-offs", "Percentages, ratio and sharing", percent6, C.bonds, [2.2, 15], [8.2, 5, 0.07]),
      P("y6-rules", "Rules of the Game", "Order of operations, negatives and algebra", rules6, C.extra, [2, 13], [7.6, 4.6, 0.07]),
    ], tables: tables(6, table6, [1.2, 9], [5.4, 3, 0.09]), tableNote: "Year 6 uses the tables with big numbers and decimals.", learn: [] },
  };
  WR.ALL = [];
  for (const y of [3, 4, 5, 6]) for (const p of WR.YEARS[y].packs.concat(WR.YEARS[y].tables)) { p.year = y; WR.ALL.push(p); }
  // the year being played, and what is on its menu
  WR.year = () => WR.YEARS[WR.store.data.year];

  // ----- writing answers: 3/4 is set out as a proper fraction, one number above the other -----
  WR.rich = function (el, text) {
    el.textContent = "";
    String(text).split(/(\d+\/\d+)/).forEach((t, i) => {
      if (i % 2 === 0) { if (t) el.append(t); return; }
      const f = document.createElement("span"), [n, d] = t.split("/"), top = document.createElement("i"), bot = document.createElement("i");
      f.className = "frac"; f.setAttribute("role", "img"); f.setAttribute("aria-label", n + " over " + d);
      top.textContent = n; bot.textContent = d; f.append(top, bot); el.append(f);
    });
  };
  // the same on a canvas: centred on (x, y), in the largest size up to fs that fits the width and height
  WR.fillAnswer = function (c, text, x, y, fs, width, height) {
    const m = /^(?:(\d+) )?(\d+)\/(\d+)$/.exec(text), font = (s) => { c.font = `900 ${s}px system-ui, sans-serif`; };
    c.textAlign = "center"; c.textBaseline = "middle";
    font(fs);
    if (!m) {
      const w = c.measureText(text).width;
      if (w > width) font((fs * width) / w);
      c.fillText(text, x, y);
      return;
    }
    let s = Math.min(fs, height * 0.5);
    font(s);
    const half = () => Math.max(c.measureText(m[2]).width, c.measureText(m[3]).width), lead = () => (m[1] ? c.measureText(m[1]).width * 1.35 : 0);
    const full = half() + lead() * 1.1;
    if (full > width) { s *= width / full; font(s); }
    const f = half(), l = lead() * 1.1, fx = x + l / 2;
    c.fillText(m[2], fx, y - s * 0.53); c.fillText(m[3], fx, y + s * 0.57);
    c.fillRect(fx - f * 0.56, y - s * 0.045, f * 1.12, s * 0.09);
    if (m[1]) { font(s * 1.35); c.fillText(m[1], x - f * 0.6 - s * 0.08, y); }
  };
})();
