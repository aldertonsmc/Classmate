// Glad 2 Win: start gate questions by Australian school year (2 to 6). Maths only.
//
// Levels follow the Australian Curriculum: Mathematics, Version 9.0 content descriptions (codes in the comments below).
// Source read when this bank was rebuilt (Queensland's published sequence of the national v9 content descriptions):
//   https://www.qcaa.qld.edu.au/downloads/aciqv9/mathematics/curriculum/ac9_maths_p-6_cd_sequence.pdf
// Official home of the curriculum, for checking: https://v9.australiancurriculum.edu.au/
// What that means here:
//   Year 2  add and subtract one- and two-digit numbers (N04), facts to 20 (A02), twos facts by doubling and halving (A03),
//           equal groups of 2, 5, 10 as repeated addition (N05), numbers to 1000 (N01, N02), halves and quarters of small
//           collections (N03, M02), money (N06), clock to the hour, half and quarter hour (M04). No x or ÷ sign.
//   Year 3  facts for 3, 4, 5, 10 and twos (A03), two- and three-digit addition and subtraction (N03), naming fractions and
//           unit fractions (halves, thirds, quarters, fifths) of small collections (N02), dollars and cents with change in
//           whole dollars (M06), hours, minutes, seconds (M03, M04). No adding of fractions and no tenths of a quantity.
//   Year 4  facts to 10 x 10 (A02), x and ÷ by 10 and 100 (N05), tenths and hundredths (N01), equivalent fractions (N03),
//           rounding (N07), perimeter (M02), durations (M03), fractions that make one whole and tenths of a quantity (N03, N04).
//   Year 5  factors and multiples (N02), comparing decimals and fractions (N01, N03), 10%, 25%, 50% (N04), fractions with the
//           same or related denominators (N05), remainders (N07), unknowns in x and ÷ (A02), area and perimeter (M02), 24-hour time (M03).
//   Year 6  integers (N01), primes and squares (N02), decimals to thousandths: + and − (N04), x and ÷ by 10, 100, 1000 (N06),
//           fractions with related denominators + and − and fractions of a quantity (N05), percentages of a quantity and
//           discounts of 10%, 20%, 25%, 50% (N07), brackets and combined operations with three steps (A02), metric
//           conversions (M01), rectangle area, also for shapes made of two rectangles (M02), timetables (M03).
//           Year 6 is weighted evenly by topic and has no one-step facts; it never borrows easier items from Year 5.
//   Speed, ratio and averages are Year 7 and above in v9, so they are not asked here. Triangle area is not asked either:
//   the summary above (from the one document read, the QCAA sequence PDF) lists rectangle area only for Year 6.
//   Every question has exactly four choices.
//
// Every generator returns { prompt, choices:[string], answerIndex, topic, working, slow?, pic? }.
// makeQuestion adds { year, seconds } (the time limit: see timeLimit).
const R = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
const pick = a => a[Math.floor(Math.random() * a.length)];
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const r2 = x => Math.round(x * 1000) / 1000;
const dollars = c => '$' + (c / 100).toFixed(2);                                   // from cents, always two places
const money = c => (c < 100 ? c + 'c' : (c % 100 === 0 ? '$' + c / 100 : dollars(c)));   // 50c, $3, $3.50
const dec = x => String(r2(x));
const n1 = (n, word, plural = word + 's') => `${n} ${n === 1 ? word : plural}`;    // "1 ten", "3 tens"
const clock = (h, m) => ((h - 1 + 12) % 12 + 1) + ':' + String(m).padStart(2, '0');
const frac = (n, d) => n + '/' + d;
// "a" or "an" before a number, by how it is said: an 8, an 11, an 18, an 80, an 800 (but a 10, a 12, a 100, a 1100)
export function aAn(n, cap = false) {
  const t = String(n).replace(/^\$/, '').split('.')[0];
  const an = /^8/.test(t) || /^1[18](\d{3})?$/.test(t);
  return (cap ? 'A' : 'a') + (an ? 'n' : '') + ' ' + n;
}

// ---------- workings: the steps a teacher would say, never just the sum again ----------
const places = n => { const out = []; for (let p = 1; n > 0; p *= 10, n = Math.floor(n / 10)) if (n % 10) out.unshift((n % 10) * p); return out; };   // 86 -> [80, 6]
const UNIT = { 10: 'ten', 100: 'hundred', 1000: 'thousand' };
const chain = (a, parts, sign) => { let t = a; return parts.map((p, i) => { const n = sign > 0 ? t + p : t - p, s = `${i ? 'then ' : ''}${t} ${sign > 0 ? '+' : '−'} ${p} = ${n}`; t = n; return s; }).join(', '); };
export function addSteps(a, b) {
  const s = a + b; if (b > a) [a, b] = [b, a];
  if (a <= 10 && b <= 10) {
    if (a === b) return doubleSteps(a);
    if (a === 10) return `1 ten and ${n1(b, 'one')} make ${s}`;
    if (s > 10) return `${a} + ${10 - a} = 10, then 10 + ${b - (10 - a)} = ${s}`;
    return `Count on ${b} from ${a}: ${Array.from({ length: b }, (_, i) => a + i + 1).join(', ')}`;
  }
  const parts = places(b);
  if (parts.length > 1) return chain(a, parts, 1);
  if (b < 10) { const o = a % 10;
    if (!o) return `${n1(a / 10, 'ten')} and ${n1(b, 'one')} make ${s}`;
    if (o + b > 10) return chain(a, [10 - o, b - (10 - o)], 1);
    return `Ones: ${o} + ${b} = ${o + b}, so ${a} + ${b} = ${s}`; }
  const u = b >= 1000 ? 1000 : b >= 100 ? 100 : 10, x = Math.floor(a / u), y = b / u;
  return `${n1(x, UNIT[u])} + ${n1(y, UNIT[u])} = ${n1(x + y, UNIT[u])}, so ${a} + ${b} = ${s}`;
}
export function subSteps(a, b) {
  const d = a - b, parts = places(b);
  if (parts.length > 1) return chain(a, parts, -1);
  if (b < 10) { const o = a % 10;
    if (a <= 10) return b <= 5 ? `Count back ${b} from ${a}: ${Array.from({ length: b }, (_, i) => a - i - 1).join(', ')}` : `Think addition: ${b} + ${d} = ${a}, so ${a} − ${b} = ${d}`;
    if (o === b) return `Take away all ${n1(b, 'one')} from ${a}: ${d}`;
    if (o > b) return `Ones: ${o} − ${b} = ${o - b}, so ${a} − ${b} = ${d}`;
    if (o) return chain(a, [o, b - o], -1);
    return `Break a ten: 10 − ${b} = ${10 - b}, so ${a} − ${b} = ${d}`; }
  const u = b >= 1000 ? 1000 : b >= 100 ? 100 : 10, x = Math.floor(a / u), y = b / u;
  return `${n1(x, UNIT[u])} − ${n1(y, UNIT[u])} = ${n1(x - y, UNIT[u])}, so ${a} − ${b} = ${d}`;
}
const MUL_ORDER = [10, 100, 2, 5, 9, 11, 4, 3, 6, 12, 8, 7];
export function mulSteps(x, y) {
  let k = MUL_ORDER.find(k => k === x || k === y); if (k == null) return `${x} × ${y}: ${Array.from({ length: Math.min(x, y) }, (_, i) => Math.max(x, y) * (i + 1)).join(', ')}`;
  const m = k === x ? y : x, p = k * m;
  switch (k) {
    case 10: return m <= 10 ? `${n1(m, 'ten')} make ${p}` : `Each digit moves one place left: ${p}`;
    case 100: return `Each digit moves two places left: ${p}`;
    case 2: return doubleSteps(m);
    case 5: return `10 × ${m} = ${10 * m}, and half of ${10 * m} is ${p}`;
    case 9: return `10 × ${m} = ${10 * m}, then ${10 * m} − ${m} = ${p}`;
    case 11: return `10 × ${m} = ${10 * m}, then ${10 * m} + ${m} = ${p}`;
    case 4: return `Double ${m} is ${2 * m}, and double ${2 * m} is ${p}`;
    case 3: return `2 × ${m} = ${2 * m}, then ${2 * m} + ${m} = ${p}`;
    case 6: return `5 × ${m} = ${5 * m}, then ${5 * m} + ${m} = ${p}`;
    case 12: return `10 × ${m} = ${10 * m} and 2 × ${m} = ${2 * m}, so ${10 * m} + ${2 * m} = ${p}`;
    case 8: return `Double ${m} three times: ${2 * m}, ${4 * m}, ${p}`;
    default: return `5 × ${m} = ${5 * m} and 2 × ${m} = ${2 * m}, so ${5 * m} + ${2 * m} = ${p}`;
  }
}
// from a up to b: "37 + 3 = 40, then 40 + 25 = 65: 3 + 25 = 28"
export function countUp(a, b) {
  const n = b - a, ten = Math.ceil((a + 1) / 10) * 10;
  if (n <= 5) return `Count on from ${a}: ${Array.from({ length: n }, (_, i) => a + i + 1).join(', ')}. That is ${n}`;
  if (a % 10 === 0 || ten >= b) return subSteps(b, a);
  return `${a} + ${ten - a} = ${ten}, then ${ten} + ${b - ten} = ${b}: ${ten - a} + ${b - ten} = ${n}`;
}
export function doubleSteps(n) {
  const t = Math.floor(n / 10) * 10, o = n % 10;
  if (t && o) return `Double ${t} is ${2 * t}, double ${o} is ${2 * o}: ${2 * n}`;
  if (t) return `Double ${n1(t / 10, 'ten')} is ${n1(t / 5, 'ten')}: ${2 * n}`;
  if (n > 5) return `Double 5 is 10, double ${n - 5} is ${2 * (n - 5)}: ${2 * n}`;
  return `Count on ${n} from ${n}: ${Array.from({ length: n }, (_, i) => n + i + 1).join(', ')}`;
}
export function halfSteps(n) {
  const t = Math.floor(n / 10) * 10, o = n % 10, h = n / 2;
  if (t && o) return `Half of ${t} is ${t / 2}, half of ${o} is ${o / 2}: ${h}`;
  if (t && (t / 10) % 2 === 0) return `Half of ${n1(t / 10, 'ten')} is ${n1(t / 20, 'ten')}: ${h}`;
  if (t > 10) return `Half of ${t - 10} is ${(t - 10) / 2}, half of 10 is 5: ${h}`;
  return `Two equal parts: ${h} + ${h} = ${n}`;
}
const skip = (s, n) => `Count in ${s}s, ${n} times: ${Array.from({ length: n }, (_, i) => s * (i + 1)).join(', ')}`;
const changeUp = (c, note) => { const T = Math.ceil(c / 10) * 10, d = note - c;   // whole dollars: count up from the price to the note
  if (d <= 5) return `Count up from $${c}: ${Array.from({ length: d }, (_, i) => '$' + (c + i + 1)).join(', ')}. That is $${d}`;
  if (c % 10 && T < note) return `$${c} + $${T - c} = $${T}, then $${T} + $${note - T} = $${note}: $${T - c} + $${note - T} = $${d}`;
  return `Count up from $${c} to $${note}: ${c} + ${d} = ${note}`; };
const bareSteps = (prompt, fallback) => { const m = /^(\d+) ([+−×]) (\d+)$/.exec(prompt); return m ? (m[2] === '+' ? addSteps(+m[1], +m[3]) : m[2] === '−' ? subSteps(+m[1], +m[3]) : mulSteps(+m[1], +m[3])) : fallback; };

// numeric question. Wrong answers are the likely mistakes passed in; any that are absurd are dropped:
// never negative, never zero when the answer is not, never at or above o.max (for change: the money handed over),
// never more than ten times the answer or less than a tenth of it. Near misses pad the list when needed.
function num(prompt, ans, wrong, topic, o = {}) {
  const fmt = o.fmt || String, step = o.step || 1; ans = r2(ans);
  const seen = new Set([fmt(ans)]), out = [];
  const ok = w => w >= 0 && Number.isFinite(w) && !(ans > 0 && w === 0) && !(o.max != null && w >= o.max) && w <= ans * 10 + 10 && !(ans >= 10 && w < ans / 10) && (!o.valid || o.valid(w));
  const add = w => { w = r2(w); const f = fmt(w); if (ok(w) && !seen.has(f)) { seen.add(f); out.push(w); } };
  wrong.forEach(add);
  // the answer is the smallest, second, third and largest of the four equally often (so "pick a middle one" never pays):
  // choose how many wrong answers are smaller, take the likely mistakes on each side first, then near misses
  const lows = out.filter(w => w < ans), highs = out.filter(w => w > ans);
  const grow = (list, sign, want) => { for (let d = 1; d < 60 && list.length < want; d++) { const n0 = out.length; add(ans + sign * d * step); if (out.length > n0) list.push(out[out.length - 1]); } };
  let nLow = R(0, 3); grow(lows, -1, nLow); nLow = Math.min(nLow, lows.length); grow(highs, 1, 3 - nLow);
  if (highs.length < 3 - nLow) { nLow = 3 - highs.length; grow(lows, -1, nLow); }
  const three = [...lows.slice(0, nLow), ...highs.slice(0, 3 - nLow)];
  return pack(prompt, fmt(ans), three.slice(0, 3).map(fmt), topic, { ...o, working: o.working || bareSteps(prompt, `${prompt} = ${fmt(ans)}`) });
}
// text answers (fractions, times): no two choices with the same value
function str(prompt, ans, wrong, topic, o = {}) {
  const val = f => { const m = /^(\d+)\/(\d+)$/.exec(f); return m ? (m[1] / m[2]).toFixed(6) : /^\d+(\.\d+)?$/.test(f) ? (+f).toFixed(6) : f; };
  const w = [], vals = [val(ans)];
  for (const x of wrong) if (!vals.includes(val(x))) { vals.push(val(x)); w.push(x); }
  return pack(prompt, ans, w.slice(0, 3), topic, { ...o, working: o.working || `The answer is ${ans}` });
}
function pack(prompt, ans, wrong, topic, o) {
  const choices = shuffle([ans, ...wrong]);
  const q = { prompt, choices, answerIndex: choices.indexOf(ans), topic, working: o.working };
  if (o.slow) q.slow = true; if (o.pic) q.pic = o.pic;
  return q;
}

// ---------- the parts counter: what things really cost ----------
// [name, plural (1 = "cost", 0 = "costs"), lowest $, highest $]
export const PRICES = [
  ['A sticker', 0, 1, 4], ['A valve cap', 0, 1, 3], ['A drink bottle', 0, 4, 9], ['A bell', 0, 5, 9], ['A tyre tube', 0, 8, 15], ['Chain lube', 0, 9, 18],
  ['A number plate', 0, 10, 19], ['Grips', 1, 12, 25], ['Brake pads', 1, 15, 35], ['A chain', 0, 21, 45], ['Gloves', 1, 22, 40], ['Goggles', 1, 25, 60],
  ['Knee pads', 1, 30, 55], ['A jersey', 0, 35, 70], ['Boots', 1, 60, 95]];
const NOTES = [5, 10, 20, 50, 100];
// change from the next note up. stepC is the smallest coin step in the price; notes are the ones this year may be handed.
function change(notes, stepC, o = {}) {
  for (let i = 0; i < 40; i++) {
    const [name, plural, lo, hi] = pick(PRICES);
    const cost = R(lo * 100 / stepC, hi * 100 / stepC) * stepC, note = NOTES.find(n => n * 100 > cost);
    if (!note || !notes.includes(note) || note * 100 - cost < stepC) continue;
    const paid = note * 100, ans = paid - cost, cents = cost % 100, fmt = stepC >= 100 ? money : dollars;
    const up = Math.ceil(cost / 100) * 100;   // count up: to the next dollar, then to the note
    const working = cents ? (paid > up ? `${dollars(cost)} + ${money(up - cost)} = $${up / 100}, then + $${(paid - up) / 100} = $${note}` : `Count up from ${dollars(cost)} to $${note}: ${dollars(cost)} + ${money(up - cost)} = $${note}`) : changeUp(cost / 100, note);
    return num(`${name} ${plural ? 'cost' : 'costs'} ${fmt(cost)}. You pay $${note}. How much change?`, ans,
      [ans + 100, ans - 100, cents ? paid - up + cents : ans + 200, ans + (stepC >= 100 ? 2 : 10) * (stepC >= 100 ? 100 : 1), ans - stepC], 'Money', { fmt, step: stepC, max: paid, working, ...o });
  }
  return num('$10 − $6', 4, [5, 3, 6], 'Money', { fmt: x => '$' + x });
}

// ---------- shared building blocks ----------
function times(tables, maxB, topic = 'Times tables') {
  const a = pick(tables), b = R(2, maxB);
  const [x, y] = Math.random() < 0.5 ? [a, b] : [b, a];
  return num(`${x} × ${y}`, a * b, [a * (b + 1), a * (b - 1), (a + 1) * b, a * b + 10, a + b], topic);
}
function divide(tables, maxB) {
  const a = pick(tables), b = R(2, maxB);
  return num(`${a * b} ÷ ${a}`, b, [b + 1, b - 1, b + 2, a], 'Division', { working: `${a} × ${b} = ${a * b}, so ${a * b} ÷ ${a} = ${b}` });
}
function addTo(lo, hi, lo2 = lo, hi2 = hi, topic = 'Addition') {
  const a = R(lo, hi), b = R(lo2, hi2);
  return num(`${a} + ${b}`, a + b, [a + b + 10, a + b - 10, a + b + 1, a + b - 1, a + b + 2], topic);
}
function subFrom(lo, hi, lo2, hi2, topic = 'Subtraction') {
  const a = R(lo, hi), b = R(lo2, Math.min(hi2, a - 1));
  return num(`${a} − ${b}`, a - b, [a - b + 10, a - b - 10, a - b + 1, a - b - 1, a - b + 2], topic);
}
function pattern(steps, maxStart) {
  const s = pick(steps), a = s * R(1, maxStart);
  return num(`What comes next?  ${a}, ${a + s}, ${a + 2 * s}, ?`, a + 3 * s, [a + 3 * s + 1, a + 4 * s, a + 2 * s + 1, a + 3 * s - 1], 'Counting patterns', { working: `Count on in ${s}s: ${a + 2 * s} + ${s} = ${a + 3 * s}` });
}
const dots = (n, perRow) => Array.from({ length: Math.ceil(n / perRow) }, (_, i) => '●'.repeat(Math.min(perRow, n - i * perRow))).join('\n');
const FRAC_WORD = { 2: 'half', 3: 'third', 4: 'quarter', 5: 'fifth', 10: 'tenth' };

// ---------- Year 2 ----------
const Y2 = [
  () => { const a = R(2, 10), b = R(2, 10); return num(`${a} + ${b}`, a + b, [a + b + 1, a + b - 1, a + b + 2, a + b - 2], 'Number facts'); },
  () => { const a = R(6, 20), b = R(1, Math.min(9, a - 1)); return num(`${a} − ${b}`, a - b, [a - b + 1, a - b - 1, a - b + 2, a - b - 2], 'Number facts'); },
  () => { const t = pick([10, 10, 20]), a = R(1, t - 1); return num(`${a} + ? = ${t}`, t - a, [t - a + 1, t - a - 1, t - a + 2, t - a - 2], 'Number facts', { working: countUp(a, t) }); },
  () => { const a = R(1, 8) * 10 + R(1, 9), b = R(1, 9); return num(`${a} + ${b}`, a + b, [a + b + 10, a + b - 1, a + b + 1, a + b - 10], 'Addition'); },
  () => { const a = R(1, 8) * 10, b = R(1, 9 - a / 10) * 10; return num(`${a} + ${b}`, a + b, [a + b + 10, a + b - 10, a + b + 20], 'Addition', { working: `${n1(a / 10, 'ten')} + ${n1(b / 10, 'ten')} = ${n1((a + b) / 10, 'ten')} = ${a + b}` }); },
  () => { const t1 = R(1, 7), t2 = R(1, 8 - t1), o1 = R(1, 8), o2 = R(1, 9 - o1), a = t1 * 10 + o1, b = t2 * 10 + o2; return num(`${a} + ${b}`, a + b, [a + b + 10, a + b - 10, a + b + 1, a + b - 1], 'Addition', { working: `Tens: ${t1 * 10} + ${t2 * 10} = ${(t1 + t2) * 10}. Ones: ${o1} + ${o2} = ${o1 + o2}. So ${a + b}` }); },
  () => { const a = R(21, 99), b = R(1, 9); return num(`${a} − ${b}`, a - b, [a - b + 10, a - b - 1, a - b + 1, a - b - 10], 'Subtraction'); },
  () => { const n = R(2, 10); return num(`Double ${n}`, n * 2, [n * 2 + 1, n * 2 - 1, n * 2 + 2, n + 2], 'Doubles and halves', { working: doubleSteps(n) }); },
  () => { const n = R(2, 10) * 2; return num(`Half of ${n}`, n / 2, [n / 2 + 1, n / 2 - 1, n / 2 + 2, n - 2], 'Doubles and halves', { working: n > 10 ? halfSteps(n) : `Half means 2 equal parts: ${n / 2} + ${n / 2} = ${n}` }); },
  () => { const n = R(2, 5), s = pick([2, 5, 10]); return num(`${n} groups of ${s}`, n * s, [(n + 1) * s, (n - 1) * s, n + s, n * s + 1], 'Equal groups', { working: skip(s, n) }); },
  () => pattern([2, 5, 10], 6),
  () => { const t = R(1, 9), o = R(1, 9); return num(`${n1(t, 'ten')} and ${n1(o, 'one')} make`, t * 10 + o, [o * 10 + t, t + o, t * 10 + o + 10, t * 10 + o + 1], 'Place value', { working: `${t * 10} + ${o} = ${t * 10 + o}` }); },
  () => { const h = R(1, 9), t = R(1, 9), o = R(1, 9), n = h * 100 + t * 10 + o; return num(`${n1(h, 'hundred')}, ${n1(t, 'ten')} and ${n1(o, 'one')} make`, n, [h * 100 + o * 10 + t, t * 100 + h * 10 + o, n + 10, n + 100], 'Place value', { working: `${h * 100} + ${t * 10} + ${o} = ${n}` }); },
  () => { const t = R(2, 9), o = R(1, 9), n = t * 10 + o; return num(`How many tens in ${n}?`, t, [o, t + 1, t - 1, t + o], 'Place value', { working: `${n} is ${n1(t, 'ten')} and ${n1(o, 'one')}` }); },
  () => { const n = pick([4, 8, 12]); return num(`One quarter of ${n}`, n / 4, [n / 2, n / 4 + 1, n / 4 + 2, 4], 'Fractions', { pic: dots(n, 4), working: `${n} shared into 4 equal groups is ${n / 4} in each` }); },
  () => { const cs = shuffle([5, 10, 20, 50]).slice(0, R(2, 3)).sort((a, b) => b - a), t = cs.reduce((a, b) => a + b, 0); return num(cs.map(c => c + 'c').join(' + '), t, [t + 10, t - 5, t + 5, t - 10], 'Money', { fmt: money, step: 5, working: `Start with the biggest coin and count on: ${cs.map((_, i) => money(cs.slice(0, i + 1).reduce((a, b) => a + b, 0))).join(', ')}` }); },
  () => { const [c, t] = pick([[50, 100], [50, 200], [20, 100], [10, 50], [10, 100]]), n = t / c; return num(`How many ${c}c coins make ${money(t)}?`, n, [n + 1, n - 1, n + 2, n * 2], 'Money', { working: n <= 5 ? `Count in ${c}s: ${Array.from({ length: n }, (_, i) => c * (i + 1)).join(', ')}. That is ${n} coins` : `Count in ${c}s to ${t}: that is ${n} coins` }); },
  () => change([5, 10], 100),
  () => { const h = R(1, 12); return str(`What time is half an hour after ${h} o'clock?`, clock(h, 30), [clock(h + 1, 0), clock(h + 1, 30), clock(h - 1, 30), clock(h, 15)], 'Time', { working: `Half an hour is 30 minutes, so it is ${clock(h, 30)}` }); },
  () => { const h = R(1, 12), past = Math.random() < 0.5; return str(`What time is quarter ${past ? 'past' : 'to'} ${h}?`, past ? clock(h, 15) : clock(h - 1, 45), past ? [clock(h, 45), clock(h, 30), clock(h + 1, 15), clock(h, 25)] : [clock(h, 45), clock(h, 15), clock(h - 1, 15), clock(h, 30)], 'Time', { working: past ? `Quarter past is 15 minutes after ${h} o'clock: ${clock(h, 15)}` : `Quarter to is 15 minutes before ${h} o'clock: ${clock(h - 1, 45)}` }); },
  () => { const h = R(1, 11), n = R(1, 3); return str(`It is ${h} o'clock. What time is it in ${n1(n, 'hour')}?`, clock(h + n, 0), [clock(h + n + 1, 0), clock(h + n - 1, 0), clock(h + n, 30), clock(h + n + 2, 0)].filter(x => x !== clock(h, 0)), 'Time', { working: `Count on ${n1(n, 'hour')} from ${h}: ${Array.from({ length: n }, (_, i) => clock(h + i + 1, 0)).join(', ')}` }); },
  () => { const n = pick([6, 10, 14, 16, 18]); return num(`One half of ${n}`, n / 2, [n / 2 + 1, n / 2 - 1, n / 2 + 2, 2], 'Fractions', { pic: dots(n, n / 2), working: `${n} shared into 2 equal groups is ${n / 2} in each` }); },
  () => { const n = R(12, 88), up = Math.random() < 0.5; return num(`10 ${up ? 'more' : 'less'} than ${n}`, up ? n + 10 : n - 10, [up ? n + 1 : n - 1, up ? n - 10 : n + 10, up ? n + 20 : n - 20, n], 'Place value', { working: `The ones stay the same. ${n1(Math.floor(n / 10), 'ten')} ${up ? 'and 1 more' : 'take 1'} is ${n1(Math.floor(n / 10) + (up ? 1 : -1), 'ten')}: ${up ? n + 10 : n - 10}` }); },
  () => { const s = pick([2, 5, 10]), a = s * R(5, 10); return num(`What comes next?  ${a}, ${a - s}, ${a - 2 * s}, ?`, a - 3 * s, [a - 3 * s + 1, a - 4 * s, a - 2 * s - 1, a - 3 * s - 1], 'Counting patterns', { working: `Count back in ${s}s: ${a - 2 * s} − ${s} = ${a - 3 * s}` }); },
  () => { const ns = shuffle([R(101, 299), R(300, 599), R(600, 899), R(900, 999)]), big = Math.max(...ns); return str('Which number is the largest?', String(big), ns.filter(x => x !== big).map(String), 'Place value', { working: `${big} has the most hundreds` }); },
  () => { const n = R(2, 4), a = pick([2, 5, 10]); return num(`${n} riders have ${a} stickers each. How many stickers?`, n * a, [n + a, n * a + a, n * a - a, n * a + 1], 'Equal groups', { working: skip(a, n) }); },
  () => { const h = R(1, 12); return str(`Long hand on 6. Short hand just past ${h}. What time is it?`, clock(h, 30), [clock(h, 6), clock(h + 1, 30), clock(6, 0), clock(h, 0)].filter(x => x !== clock(h, 30)), 'Time', { working: `The long hand on 6 means half past: ${clock(h, 30)}` }); },
  () => { const w = R(2, 4); return num(`How many days in ${w} weeks?`, w * 7, [w * 7 + 1, w * 5, w * 7 - 2, w * 10], 'Time', { working: `${Array(w).fill(7).join(' + ')} = ${w * 7}` }); },
  () => { const a = R(11, 19), b = R(2, 8); return num(`You had ${a} bolts and used ${b}. How many are left?`, a - b, [a + b, a - b + 1, a - b - 1, a - b + 2], 'Subtraction', { working: subSteps(a, b) }); },
  () => { const a = R(4, 9), b = R(2, a - 1); return num(`A ramp is ${a} m. A log is ${b} m. How much longer is the ramp?`, a - b, [a + b, a - b + 1, a - b - 1, a - b + 2], 'Measurement', { fmt: x => x + ' m', working: `Count up from ${b} to ${a}: ${b <  a - 5 ? `${b} + ${a - b} = ${a}` : Array.from({ length: a - b }, (_, i) => b + i + 1).join(', ')}. That is ${a - b} m` }); },
];

// ---------- Year 3 ----------
const Y3 = [
  () => times([2, 3, 4, 5, 10], 10),
  () => times([3, 4], 10),
  () => times([2, 3, 4, 5, 10], 10),
  () => divide([2, 3, 4, 5, 10], 10),
  () => { const t1 = R(2, 6), t2 = R(1, 2), o1 = R(4, 9), o2 = R(11 - o1, 9), a = t1 * 10 + o1, b = t2 * 10 + o2; return num(`${a} + ${b}`, a + b, [a + b + 10, a + b - 10, a + b + 1, a + b - 1], 'Addition', { working: `${a} + ${t2 * 10} = ${a + t2 * 10}, then + ${o2} = ${a + b}` }); },
  () => { const a = R(10, 80) * 10, b = R(2, 9) * 10; return num(`${a} + ${b}`, a + b, [a + b + 100, a + b - 10, a + b + 10, a + b - 100], 'Addition'); },
  () => subFrom(30, 99, 11, 49),
  () => { const b = R(20, 99), a = R(5, b - 5); return num(`${a} + ? = ${b}`, b - a, [b - a + 10, b - a - 10, b - a + 1, b - a - 1], 'Addition', { working: `${b} − ${a} = ${b - a}, so ${a} + ${b - a} = ${b}` }); },
  () => { const h = R(1, 9), t = R(1, 9), o = R(1, 9), n = h * 100 + t * 10 + o; return num(`${n1(h, 'hundred')}, ${n1(t, 'ten')} and ${n1(o, 'one')} make`, n, [h * 100 + o * 10 + t, t * 100 + h * 10 + o, n + 100, n + 10], 'Place value', { working: `${h * 100} + ${t * 10} + ${o} = ${n}` }); },
  () => { const n = R(101, 889), k = pick([10, 100]); return num(`${k} more than ${n}`, n + k, [n + (k === 10 ? 100 : 10), n + 1, n - k, n + 2 * k], 'Place value', { working: addSteps(n, k) }); },
  () => { const d = pick([2, 3, 4, 5]), q = R(2, 5), n = d * q; return num(`One ${FRAC_WORD[d]} of ${n}`, q, [q + 1, q - 1, n - d, q * 2, d], 'Fractions', { working: `${n} shared into ${d} equal groups is ${q} in each` }); },
  () => { const d = pick([3, 4, 5, 10]), n = R(1, d - 1); return str(`A track has ${d} equal parts. You have ridden ${n}. What fraction?`, frac(n, d), [frac(d - n, d), frac(n, d + 1), frac(n + 1, d + 2), frac(1, d + 2), frac(n + 1, d)].filter(x => !/^(\d+)\/\1$/.test(x)), 'Fractions', { working: `${n} out of ${d} equal parts is ${frac(n, d)}` }); },
  () => { const d = pick([2, 3, 4, 5]); return str(`A pizza is cut into ${d} equal parts. What is each part called?`, 'one ' + FRAC_WORD[d], [2, 3, 4, 5, 10].filter(x => x !== d).map(x => 'one ' + FRAC_WORD[x]).slice(0, 3), 'Fractions', { working: `Each part is 1 out of ${d}, written 1/${d}: one ${FRAC_WORD[d]}` }); },
  () => change([5, 10, 20, 50], 100),
  () => { const a = R(2, 9) * 50, b = R(2, 9) * 50; return num(`${dollars(a)} + ${dollars(b)}`, a + b, [a + b + 100, a + b - 50, a + b + 50, a + b - 100], 'Money', { fmt: dollars, step: 50, working: `Dollars: ${Math.floor(a / 100)} + ${Math.floor(b / 100)} = ${Math.floor(a / 100) + Math.floor(b / 100)}. Cents: ${a % 100} + ${b % 100} = ${a % 100 + b % 100}. So ${dollars(a + b)}` }); },
  () => { const d = R(1, 9), c = pick([5, 20, 50, 75]); return num(`How many cents in ${dollars(d * 100 + c)}?`, d * 100 + c, [d * 10 + c, d + c, d * 100 + c + 100, d * 1000 + c], 'Money', { fmt: x => x + 'c', working: `$${d} is ${d * 100}c, and ${d * 100} + ${c} = ${d * 100 + c}c` }); },
  () => { const h = R(1, 11), m = pick([0, 15, 30]), add = pick([15, 30]), t = m + add, ans = clock(h + Math.floor(t / 60), t % 60); return str(`A race starts at ${clock(h, m)} and takes ${add} minutes. When does it end?`, ans, [clock(h + 1, m), clock(h, (m + 45) % 60), clock(h + 1, (t + 15) % 60), clock(h, (t + 30) % 60), clock(h + 2, t % 60)], 'Time', { working: `${clock(h, m)} and ${add} minutes more is ${ans}` }); },
  () => { const n = R(1, 5); return num(`How many minutes in ${n1(n, 'hour')}?`, n * 60, [n * 100, n * 30, n * 60 + 30, n * 10, n * 60 - 20], 'Time', { working: n === 1 ? 'The long hand goes once round the clock: 60 minutes' : `1 hour is 60 minutes, and ${n} × 60 = ${n * 60}` }); },
  () => { const n = R(2, 3); return num(`How many seconds in ${n} minutes?`, n * 60, [n * 100, n * 30, n * 60 + 30, n * 60 - 20], 'Time', { working: `1 minute is 60 seconds, and ${n} × 60 = ${n * 60}` }); },
  () => { const m = R(2, 9); return num(`A jump is ${m} m long. How many centimetres is that?`, m * 100, [m * 10, m * 1000, m * 100 + 100, m + 100], 'Measurement', { fmt: x => x + ' cm', working: `1 m is 100 cm, so ${m} m is ${m * 100} cm` }); },
  () => { const a = pick([2, 3, 4, 5]), b = R(2, 9); return num(`${a} laps of ${aAn(b * 10)} m track is how many metres?`, a * b * 10, [a * b, a * b * 10 + 10 * a, a * b * 10 - 10 * b, (a + b) * 10], 'Measurement', { fmt: x => x + ' m', step: 10, working: `${a} × ${b} tens = ${a * b} tens = ${a * b * 10} m` }); },
];

// ---------- Year 4 ----------
const Y4 = [
  () => times([6, 7, 8, 9], 10),
  () => times([3, 4, 6, 7, 8, 9], 10),
  () => { const a = pick([6, 7, 8, 9]), b = R(3, 9); return num(`${b} rows of ${a} bikes. How many bikes?`, a * b, [a * (b + 1), a * (b - 1), (a + 1) * b, a + b], 'Times tables', { working: mulSteps(b, a) }); },
  () => divide([3, 4, 6, 7, 8, 9], 10),
  () => { const a = R(12, 98), k = pick([10, 100]); return num(`${a} × ${k}`, a * k, [a * (k === 10 ? 100 : 10), a + k, a * k + k, a * k - k], 'Multiply by 10 and 100', { working: `Each digit moves ${k === 10 ? 'one place' : 'two places'} left: ${a * k}` }); },
  () => { const a = R(2, 9), b = R(2, 9) * 10; return num(`${a} × ${b}`, a * b, [a * b / 10, a * b + b, a * b - b, a * b + 10], 'Multiples of ten', { step: 10, working: `${a} × ${b / 10} = ${a * b / 10}, so ${a} × ${b} = ${a * b}` }); },
  () => { const a = R(12, 98) * 10; return num(`${a} ÷ 10`, a / 10, [a / 10 + 10, a / 10 - 1, a / 10 + 1], 'Multiply by 10 and 100', { working: `Each digit moves one place right: ${a / 10}` }); },
  () => addTo(120, 890, 12, 89),
  () => subFrom(200, 999, 12, 89),
  () => { const b = R(5, 10) * 10, a = R(12, b - 11); return num(`? + ${a} = ${b}`, b - a, [b - a + 10, b - a - 10, b - a + 1, b - a - 1], 'Addition', { working: countUp(a, b) }); },
  () => { const n = R(1, 9) * 1000 + R(0, 9) * 100 + R(0, 9) * 10 + R(0, 9); const p = pick([[1000, 'thousands'], [100, 'hundreds'], [10, 'tens']]); const d = Math.floor(n / p[0]) % 10; const ds = String(n).split('').map(Number);
    return num(`Which digit is in the ${p[1]} place of ${n}?`, d, shuffle(ds.filter(x => x !== d)).concat([(d + 1) % 10, (d + 3) % 10, (d + 5) % 10]), 'Place value', { valid: w => Number.isInteger(w) && w >= 0 && w <= 9, working: places(n).length < 2 ? `${n} is ${n / 1000} thousands, with no hundreds, tens or ones: the digit is ${d}` : `${n} = ${places(n).join(' + ')}: ${d ? `the ${p[1]} digit is ${d}` : `no ${p[1]}, so the digit is 0`}` }); },
  () => { let n = R(12, 98) * 10 + R(1, 9); const k = pick([10, 100]); if (n % k === k / 2) n += 1; const ans = Math.round(n / k) * k, dn = Math.floor(n / k) * k; return num(`Round ${n} to the nearest ${k}`, ans, [ans === dn ? dn + k : dn, ans + k, ans - k, k === 10 ? Math.round(n / 100) * 100 : Math.round(n / 10) * 10], 'Rounding', { step: k, working: `${n} is between ${dn} and ${dn + k}, and closer to ${ans}` }); },
  () => { const [n, d] = pick([[1, 2], [1, 3], [1, 4], [2, 3], [3, 4], [1, 5], [2, 5]]), k = pick([2, 3, 4]); return str(`Which fraction is equal to ${frac(n, d)}?`, frac(n * k, d * k), [frac(n * k, d * k + k), frac(n + k, d + k), frac(n * k + 1, d * k), frac(n, d * k)], 'Fractions', { working: `Multiply top and bottom by ${k}: ${frac(n, d)} = ${frac(n * k, d * k)}` }); },
  () => { const d = pick([3, 4, 5, 6, 8, 10]), n = R(1, d - 1); return str(`${frac(n, d)} + ? = 1 whole`, frac(d - n, d), [frac(n, d), frac(d - n + 1, d), frac(1, d), frac(d - n, d + 1), frac(d - n - 1 || d + 1, d)].filter(x => x !== frac(d - n, d)), 'Fractions', { working: `${frac(n, d)} + ${frac(d - n, d)} = ${frac(d, d)}, which is 1 whole` }); },
  () => { const q = R(2, 9), n = q * 10; return num(`One tenth of ${n}`, q, [q + 1, q - 1, n - 10, q * 2, 10], 'Fractions', { working: `${n} shared into 10 equal groups is ${q} in each` }); },
  () => { const n = R(1, 9); return str(`What is ${n1(n, 'tenth')} as a decimal?`, '0.' + n, [n + '.0', '0.0' + n, '1.' + n, n + '.10'], 'Decimals', { working: `${n}/10 is ${n1(n, 'tenth')}: 0.${n}` }); },
  () => { const n = R(11, 99); if (n % 10 === 0) return times([6, 7, 8], 9); return str(`Which decimal is the same as ${n}/100?`, '0.' + n, [(n / 10).toFixed(1), '0.0' + n, n + '.0', '0.' + String(n).split('').reverse().join('')], 'Decimals', { working: `${n}/100 is ${n} hundredths: 0.${n}` }); },
  () => { const [f, d] = pick([['1/2', '0.5'], ['1/4', '0.25'], ['3/4', '0.75'], ['1/10', '0.1']]); return str(`Which decimal is the same as ${f}?`, d, ['0.5', '0.25', '0.75', '0.1', '0.4'].filter(x => x !== d), 'Decimals', { working: { '1/2': '1/2 is 5 tenths: 0.5', '1/4': '1/4 is half of 0.5: 0.25', '3/4': '1/4 is 0.25, and 3 lots of 0.25 make 0.75', '1/10': 'One tenth goes in the first decimal place: 0.1' }[f] }); },
  () => { const a = R(1, 8), s = pick([0.5, 0.25]); const seq = [0, 1, 2, 3].map(i => r2(a + i * s)); return num(`What comes next?  ${seq[0]}, ${seq[1]}, ${seq[2]}, ?`, seq[3], [seq[3] + s, seq[2] + 1, seq[3] + 1, r2(seq[3] - s / 2)], 'Counting patterns', { fmt: dec, step: s, working: `Count on in ${s === 0.5 ? 'halves' : 'quarters'}: ${seq[2]} + ${s} = ${seq[3]}` }); },
  () => change([10, 20], 10),
  () => { const c = R(3, 9) * 100 + 50, n = R(2, 4); return num(`${n} tear-offs at ${dollars(c)} each cost`, c * n, [c * n + 100, c * n - 50, c * (n + 1), c * n + 50, (c - 50) * n], 'Money', { fmt: dollars, step: 50, working: `${n} × $${(c - 50) / 100} = $${(c - 50) * n / 100}, and ${n} × 50c = ${money(n * 50)}: ${dollars(c * n)}` }); },
  () => { const h = R(1, 10), m = pick([10, 20, 40, 45, 50]), add = pick([25, 35, 40, 50]), t = m + add, ans = clock(h + Math.floor(t / 60), t % 60); return str(`Practice starts at ${clock(h, m)} and runs for ${add} minutes. When does it end?`, ans, [clock(h + 1, m), clock(h + Math.floor(t / 60), (t + 10) % 60), clock(h + Math.floor(t / 60) + 1, t % 60), clock(h, t % 60), clock(h + Math.floor(t / 60), (t + 50) % 60)], 'Time',
    { working: t >= 60 ? `${60 - m} minutes gets to ${clock(h + 1, 0)}, then ${t - 60} more: ${ans}` : `${m} + ${add} = ${t} minutes past ${h}: ${ans}` }); },
  () => { const h = R(1, 3), m = pick([5, 10, 15, 20, 25, 40, 45]); return num(`How many minutes is ${n1(h, 'hour')} ${m} minutes?`, h * 60 + m, [h * 100 + m, h * 60 + m + 60, h + m, h * 60 + m + 10], 'Time', { working: `${h} × 60 = ${h * 60}, and ${h * 60} + ${m} = ${h * 60 + m}` }); },
  () => { const k = R(2, 9), h = pick([0, 500]); return num(`A trail is ${dec(k + h / 1000)} km long. How many metres is that?`, k * 1000 + h, [k * 100 + h / 10, k * 1000 + h + 1000, k * 1000 + (h ? 50 : 500), k * 1000 + h - 500], 'Measurement', { fmt: x => x + ' m', step: 500, working: `1 km is 1000 m, so ${dec(k + h / 1000)} km is ${k * 1000 + h} m` }); },
  () => { const a = R(4, 12), b = R(3, 9); return num(`A pit bay is ${a} m long and ${b} m wide. What is its perimeter?`, 2 * (a + b), [a + b, a * b, 2 * (a + b) + 2, 2 * a + b, 2 * (a + b) - 2].filter(x => x !== 2 * (a + b)), 'Measurement', { fmt: x => x + ' m', step: 2, working: `Two long sides and two short: ${2 * a} + ${2 * b} = ${2 * (a + b)} m` }); },
];

// ---------- Year 5 ----------
// "Which is the largest?": the largest is as often the longest number as the shortest, so "shorter is bigger" (and
// "longer is bigger") both fail. len = how many decimal places the largest has (1, 2 or 3), picked evenly.
export function largestDecimal(len = R(1, 3)) {
  const a = R(3, 9), b = R(1, 9), c = R(1, 9), lo = R(1, a - 1), t = n => (n / 1000).toFixed(3).replace(/0+$/, '');   // n in thousandths
  let big, rest;
  if (len === 1) { big = a * 100; rest = [lo * 100 + b * 10 + c, lo * 100 + c, a * 10 + c]; }                 // 0.7 | 0.41, 0.401, 0.071
  else if (len === 2) { big = a * 100 + b * 10; rest = [a * 100, (a - 1) * 100 + 90 + c, a * 100 + (b > 1 ? R(1, b - 1) * 10 : 0) + c] ; if (rest[2] >= big || rest[2] === rest[0]) rest[2] = a * 10 + b; }   // 0.62 | 0.6, 0.599, 0.605
  else { const h = pick([0, 0, b]); big = a * 100 + h * 10 + c; rest = [a * 100, h ? a * 100 + h * 10 : lo * 100 + 90, (a - 1) * 100 + 90 + (c % 9) + 1 > big ? a * 10 + c : (a - 1) * 100 + pick([5, 9]) * 10]; }   // 0.705 | 0.7, 0.69, 0.65
  rest = [...new Set(rest)].filter(x => x < big && x > 0);
  for (let i = 1; rest.length < 3; i++) { const x = big - i * 11; if (x > 0 && !rest.includes(x)) rest.push(x); }
  const all = [big, ...rest].sort((x, y) => y - x);
  return str('Which is the largest?', t(big), rest.map(t), 'Decimals', { working: `Give each 3 places: ${all.map(x => (x / 1000).toFixed(3)).join(', ')}. ${(big / 1000).toFixed(3)} is the largest` });
}
const Y5 = [
  () => times([6, 7, 8, 9], 10),
  () => divide([6, 7, 8, 9], 10),
  () => { const a = R(2, 9), b = R(2, 9); return num(`${a * 10} × ${b * 10}`, a * b * 100, [a * b * 10, a * b * 100 + 100, (a + 1) * b * 100, a * b * 1000], 'Multiplication', { step: 100, working: `${a} × ${b} = ${a * b}, then two zeros: ${a * b * 100}` }); },
  () => { const a = R(12, 29), b = R(2, 6), t = Math.floor(a / 10) * 10, o = a % 10; if (!o) return times([7, 8, 9], 10); return num(`${a} × ${b}`, a * b, [a * b + b, a * b - b, a * b + 10, t * b + o, a * b - 10], 'Multiplication', { slow: true, working: `${t} × ${b} = ${t * b} and ${o} × ${b} = ${o * b}, together ${a * b}` }); },
  () => { const b = R(3, 9), q = R(2, 9), r = R(1, b - 1), a = b * q + r; return num(`${a} ÷ ${b}: what is the remainder?`, r, [r + 1, r - 1, q, b - r, r + 2], 'Division', { working: `${b} × ${q} = ${b * q}, and ${a} − ${b * q} = ${r} left over` }); },
  () => { const n = pick([12, 18, 20, 24, 30, 36, 40, 48]), fs = [], non = []; for (let i = 3; i <= n / 2; i++) (n % i ? non : fs).push(i); const f = pick(fs); return num(`Which number is a factor of ${n}?`, f, shuffle(non.filter(x => x < 20)), 'Factors and multiples', { valid: w => Number.isInteger(w) && w > 1 && n % w !== 0, working: `${n} ÷ ${f} = ${n / f} with nothing left over` }); },
  () => { const m = pick([6, 7, 8, 9]), k = R(3, 9), a = m * k; return num(`Which number is a multiple of ${m}?`, a, [a + 1, a - 1, a + 2, a - 2], 'Factors and multiples', { valid: w => w % m !== 0, working: `${a} is in the ${m} times table: ${m} × ${k} = ${a}` }); },
  () => { const a = pick([6, 7, 8, 9]), b = R(3, 9); return Math.random() < 0.5 ? num(`? × ${a} = ${a * b}`, b, [b + 1, b - 1, b + 2, a], 'Unknowns', { working: `Undo the × with ÷: ${a * b} ÷ ${a} = ${b}` }) : num(`${a * b} ÷ ? = ${b}`, a, [a + 1, a - 1, a + 2, b].filter(x => x !== a), 'Unknowns', { working: `${a} × ${b} = ${a * b}, so ${a * b} ÷ ${a} = ${b}` }); },
  () => largestDecimal(),
  () => { const [p, d, w] = pick([[10, 10, 'one tenth'], [25, 4, 'one quarter'], [50, 2, 'one half']]), q = R(2, 12) * (d === 4 ? 1 : 2), n = q * d; return num(`${p}% of ${n}`, q, [n - p > 0 ? n - p : q + 3, q * 2, q + d, Math.round(q / 2) || q + 5, q + 1], 'Percentages', { working: `${p}% is ${w}, and ${n} ÷ ${d} = ${q}` }); },
  () => { const [p, f] = pick([[50, '1/2'], [25, '1/4'], [10, '1/10'], [75, '3/4'], [20, '1/5']]); return str(`${p}% is the same as which fraction?`, f, shuffle(['1/2', '1/4', '1/10', '3/4', '1/5', '1/3'].filter(x => x !== f)), 'Percentages', { working: `${p}% means ${p} out of 100, which is ${f}` }); },
  () => { const [p, d] = pick([[50, '0.5'], [25, '0.25'], [10, '0.1'], [75, '0.75'], [1, '0.01']]); return str(`${p}% is the same as which decimal?`, d, ['0.5', '0.25', '0.1', '0.75', '0.01', '0.05'].filter(x => x !== d).slice(0, 3), 'Percentages', { working: `${p}% means ${p} hundredths: ${d}` }); },
  () => { const d = pick([5, 6, 8, 10, 12]), a = R(1, d - 2), b = R(1, d - 1 - a); return str(`${frac(a, d)} + ${frac(b, d)}`, frac(a + b, d), [frac(a + b, 2 * d), frac(a + b + 1, d), frac(a * b, d), frac(a + b, d + 1), frac(a + b + 2, 2 * d + 1), frac(1, d + 7)], 'Fractions', { working: `Same size parts, so add the tops: ${a} + ${b} = ${a + b}, giving ${frac(a + b, d)}` }); },
  () => { const [d1, d2] = pick([[2, 4], [2, 8], [4, 8], [5, 10], [2, 6], [3, 6]]), k = d2 / d1, b = R(1, d2 - k - 1), n = k + b; return str(`${frac(1, d1)} + ${frac(b, d2)}`, frac(n, d2), [frac(1 + b, d1 + d2), frac(1 + b, d2), frac(n + 1, d2), frac(n, d1 + d2)], 'Fractions', { slow: true, working: `${frac(1, d1)} = ${frac(k, d2)}, and ${frac(k, d2)} + ${frac(b, d2)} = ${frac(n, d2)}` }); },
  () => { const d = pick([6, 8, 10, 12]), h = d / 2, pool = shuffle([...Array(d - 1)].map((_, i) => i + 1).filter(x => x !== h)), a = pool[0], b = pool[1], best = Math.max(a, b, h), ans = best === h ? '1/2' : frac(best, d); return str('Which fraction is the largest?', ans, ['1/2', frac(a, d), frac(b, d), frac(1, 2 * d)].filter(x => x !== ans), 'Fractions', { working: `1/2 = ${frac(h, d)}, so the largest is ${ans}` }); },
  () => { const s = R(4, 12), t = R(3, 9); return num(`You ride ${s * t} m in ${t} seconds. How many metres each second?`, s, [s + 1, s - 1, s + 2, t].filter(x => x !== s), 'Division', { fmt: x => x + ' m', working: `Share ${s * t} m over ${t} seconds: ${t} × ${s} = ${s * t}, so ${s} m each second` }); },
  () => { const a = R(4, 12), b = R(3, 9); return num(`A landing ramp is ${a} m by ${b} m. What is its area?`, a * b, [2 * (a + b), a + b, a * b + a, a * b - b, a * b + 10].filter(x => x !== a * b), 'Measurement', { fmt: x => x + ' m²', working: `Area is length × width: ${a} × ${b} = ${a * b} m²` }); },
  () => { const s = R(3, 9), a = s * R(2, 4); return num(`A paddock is ${a} m by ${s} m. How much fence goes round it?`, 2 * (a + s), [a + s, a * s, 2 * a + s, 2 * (a + s) + 2].filter(x => x !== 2 * (a + s)), 'Measurement', { fmt: x => x + ' m', step: 2, working: `Two long sides and two short: ${2 * a} + ${2 * s} = ${2 * (a + s)} m` }); },
  () => { const h = R(1, 11), m = String(pick([0, 15, 20, 30, 40, 45])).padStart(2, '0'); return str(`What is ${h}:${m} pm in 24-hour time?`, `${h + 12}:${m}`, [`${h + 10}:${m}`, `${String(h).padStart(2, '0')}:${m}`, `${h + 11}:${m}`, `${h + 2}:${m}`], 'Time', { working: `After midday add 12 hours: ${h} + 12 = ${h + 12}, so ${h + 12}:${m}` }); },
  () => { const m = R(1, 4), s = R(1, 11) * 5; return num(`A lap takes ${m} min ${s} s. How many seconds is that?`, m * 60 + s, [m * 100 + s, m * 60 + s + 60, m * 60 + s - 10, m * 60 + s + 10], 'Time', { fmt: x => x + ' s', working: `${m} × 60 = ${m * 60}, and ${m * 60} + ${s} = ${m * 60 + s} s` }); },
  () => { const c = R(6, 15), n = R(3, 5); return num(`${n} tyre tubes at $${c} each cost`, c * n, [c * n + c, c * n - c, c * n + 10, c + n], 'Money', { fmt: x => '$' + x, working: `${mulSteps(n, c)}: $${c * n}` }); },
  () => change([20, 50], 50, { slow: true }),
  () => { let n = R(2, 9) * 1000 + R(1, 9) * 100 + R(1, 9) * 10 + R(0, 9); if (n % 1000 === 500) n += 10; const ans = Math.round(n / 1000) * 1000, dn = Math.floor(n / 1000) * 1000; return num(`Round ${n} to the nearest thousand`, ans, [ans === dn ? dn + 1000 : dn, ans + 1000, ans - 1000, Math.round(n / 100) * 100], 'Rounding', { step: 1000, working: `${n} is between ${dn} and ${dn + 1000}, and closer to ${ans}` }); },
];

// ---------- Year 6 ----------
const deg = x => (x < 0 ? '−' + (-x) : x) + '°C';
const dur = m => [m >= 60 ? Math.floor(m / 60) + ' h' : '', m % 60 ? (m % 60) + ' min' : ''].filter(Boolean).join(' ');
const Y6 = [
  // order of operations: always three steps (AC9M6A02)
  () => { const b = R(3, 9), c = R(3, 9), a = R(12, 40), d = R(2, 9); return num(`${a} + ${b} × ${c} − ${d}`, a + b * c - d, [(a + b) * c - d, a + b * (c - d) > 0 ? a + b * (c - d) : a + b + c, a + b * c + d, a + b + c - d], 'Order of operations', { slow: true, working: `Multiply first: ${b} × ${c} = ${b * c}. Then ${a} + ${b * c} − ${d} = ${a + b * c - d}` }); },
  () => { const a = R(6, 15), b = R(4, 12), c = R(3, 8), d = R(5, 20); return num(`(${a} + ${b}) × ${c} − ${d}`, (a + b) * c - d, [a + b * c - d, (a + b) * (c - 1), (a + b) * c + d, (a + b) * c - d + c], 'Order of operations', { slow: true, working: `Brackets first: ${a + b}. Then ${a + b} × ${c} = ${(a + b) * c}, take ${d}: ${(a + b) * c - d}` }); },
  () => { const s = R(4, 12), q = R(3, 9), a = R(2, s - 2), c = R(3, 12); return num(`${s * q} ÷ (${a} + ${s - a}) + ${c}`, q + c, [q, q + c + 1, q + c - 1, q * c], 'Order of operations', { slow: true, working: `Brackets first: ${s}. Then ${s * q} ÷ ${s} = ${q}, add ${c}: ${q + c}` }); },
  () => { const x = R(4, 15), a = R(3, 12), c = R(3, 9), t = (x + a) * c; return num(`(? + ${a}) × ${c} = ${t}`, x, [x + 1, x - 1, x + a, x + 2], 'Unknowns', { slow: true, working: `${t} ÷ ${c} = ${x + a}, then ${x + a} − ${a} = ${x}` }); },
  () => { const x = R(6, 20), c = R(3, 9), b = R(5, Math.min(30, x * c - 4)); return num(`? × ${c} − ${b} = ${x * c - b}`, x, [x + 1, x - 1, x + 2, x - 2], 'Unknowns', { slow: true, working: `${x * c - b} + ${b} = ${x * c}, then ${x * c} ÷ ${c} = ${x}` }); },
  // squares and primes (AC9M6N02)
  () => { const a = R(6, 12), b = R(2, 5); return num(`${a}² − ${b}²`, a * a - b * b, [(a - b) * (a - b), a * a - b, a * 2 - b * 2, a * a - b * b + 10], 'Square numbers', { slow: true, working: `${a} × ${a} = ${a * a} and ${b} × ${b} = ${b * b}, so ${a * a} − ${b * b} = ${a * a - b * b}` }); },
  () => { const p = pick([23, 29, 31, 37, 41, 43, 47, 53, 59, 61, 67, 71, 73, 79, 83, 89, 97]); return num('Which is a prime number?', p, shuffle([21, 27, 33, 39, 49, 51, 57, 63, 69, 77, 81, 87, 91, 93]), 'Prime numbers', { valid: w => { for (let i = 2; i * i <= w; i++) if (w % i === 0) return true; return false; }, working: `${p} has only two factors: 1 and ${p}` }); },
  // integers (AC9M6N01)
  () => { const t = R(1, 9), d = R(t + 2, t + 14); return str(`It is ${t}°C. The temperature drops ${d} degrees. What is it now?`, deg(t - d), [deg(d - t), deg(-(d + t)), deg(t - d - 1), deg(d + t)], 'Integers', { working: `${t} down to 0, then ${d - t} more below zero: ${deg(t - d)}` }); },
  () => { const a = -R(3, 12), r = R(Math.abs(a) + 2, Math.abs(a) + 12); return str(`A diver is at ${deg(a).replace('°C', ' m')}. She rises ${r} m. Where is she now?`, (a + r) + ' m', ['−' + (a + r) + ' m', '−' + (r - a) + ' m', (r - a) + ' m', (a + r + 1) + ' m'], 'Integers', { working: `${Math.abs(a)} m up to 0, then ${a + r} m more: ${a + r} m` }); },
  () => { const ns = shuffle([-R(11, 19), -R(6, 10), -R(1, 5), R(1, 9)]), lo = Math.min(...ns), f = x => (x < 0 ? '−' + (-x) : String(x)); return str('Which number is the smallest?', f(lo), ns.filter(x => x !== lo).map(f), 'Integers', { working: `${f(lo)} is furthest left on the number line` }); },
  // percentages of a quantity and discounts (AC9M6N07)
  () => { const [p, w, f] = pick([[10, '10% is one tenth', n => n / 10], [20, '10% is one tenth, so double it', n => n / 5], [25, '25% is one quarter', n => n / 4], [5, '10% is one tenth, so halve it', n => n / 20], [75, '25% is one quarter, so take three of them', n => n * 3 / 4], [30, '10% is one tenth, so take three of them', n => n * 3 / 10]]), n = R(3, 20) * 40; return num(`${p}% of ${n}`, f(n), [f(n) / 2, f(n) * 2, n - f(n), f(n) + 10, f(n) - 10].filter(x => x !== f(n) && x > 0), 'Percentages', { working: `${w}: ${f(n)}` }); },
  () => { const p = pick([10, 20, 25, 50]), [item, pl] = pick([['A jersey', 0], ['Goggles', 1], ['A helmet', 0], ['Boots', 1], ['Knee pads', 1]]), price = R(3, 12) * 20, off = price * p / 100; return num(`${item} ${pl ? 'were' : 'was'} $${price}. Now ${p}% off. What do you pay?`, price - off, [off, price - p > 0 ? price - p : price - 5, price - off + 10, price - off - 10], 'Percentages', { fmt: x => '$' + dec(x), step: 5, max: price, slow: true, working: `${p}% of $${price} is $${off}, and $${price} − $${off} = $${price - off}` }); },
  () => { const [of, k] = pick([[20, 5], [25, 4], [50, 2]]), s = R(3, of - 3); return num(`${s} out of ${of} gate starts were right. What percentage?`, s * k, [s, s * k + k, 100 - s * k, s * k - k, s * k + 10].filter(x => x !== s * k && x > 0), 'Percentages', { fmt: x => x + '%', step: k, max: 101, working: `${s}/${of} = ${s * k}/100, which is ${s * k}%` }); },
  // decimals to thousandths (AC9M6N04, N06)
  () => { let m = R(105, 895); if (m % 10 === 0) m += 5; const a = m / 100, b = pick([11, 12, 13, 14, 15, 16, 17, 18, 19, 21, 23, 24, 26, 27, 28, 32, 34, 35, 36, 43, 47]) / 10; return num(`${dec(a)} + ${dec(b)}`, a + b, [a + b / 10, a + b + 1, a + b - 0.1, a + b + 0.1, a + b - 1], 'Decimals', { fmt: dec, step: 0.01, slow: true, working: `Line up the points: ${dec(a)} + ${b.toFixed(2)} = ${dec(a + b)}` }); },
  () => { let a10 = R(31, 98); if (a10 % 10 === 0) a10 += 3; const a = a10 / 10; let n = R(105, Math.round(a * 100) - 60); if (n % 10 === 0) n += 5; const b = n / 100; return num(`${dec(a)} − ${dec(b)}`, a - b, [a - b + 1, a - b + 0.1, a - b - 0.1, a - b + 0.9, a - b + 0.01], 'Decimals', { fmt: dec, step: 0.01, slow: true, working: `Line up the points: ${a.toFixed(2)} − ${dec(b)} = ${dec(a - b)}` }); },
  () => { let n = R(101, 989); if (n % 10 === 0) n += 1; const a = n / 1000, k = pick([10, 100, 1000]); return num(`${dec(a)} × ${k}`, a * k, [a * k * 10, a * k / 10, a * k / 100, a * k * 100].filter(x => x < 10000), 'Decimals', { fmt: dec, working: `Each digit moves ${k === 10 ? 'one place' : k === 100 ? 'two places' : 'three places'} left: ${dec(a * k)}` }); },
  () => { let n = R(12, 98) * 10 + R(1, 9); const k = pick([100, 1000]); return num(`${dec(n / 10)} ÷ ${k / 10}`, n / k, [n / k * 10, n / k / 10, n / k * 100], 'Decimals', { fmt: dec, step: 0.001, working: `Each digit moves ${k === 100 ? 'one place' : 'two places'} right: ${dec(n / k)}` }); },
  () => { const d = shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9]).slice(0, 3), n = `${pick([1, 2, 3, 4, 5, 6, 7, 8, 9].filter(x => !d.includes(x)))}.${d.join('')}`, i = R(0, 2), nm = ['tenths', 'hundredths', 'thousandths']; return str(`In ${n}, what is the ${d[i]} worth?`, `${d[i]} ${nm[i]}`, [`${d[i]} ${nm[(i + 1) % 3]}`, `${d[i]} ${nm[(i + 2) % 3]}`, `${d[i]} ones`], 'Decimals', { working: `${n}: the ${d[i]} is in the ${nm[i]} place` }); },
  // fractions: related denominators and fractions of a quantity (AC9M6N05)
  () => { const [d1, d2] = pick([[2, 6], [3, 6], [2, 8], [4, 8], [5, 10], [2, 10], [3, 9], [3, 12], [4, 12]]), k = d2 / d1, a = R(1, d1 - 1), b = R(1, Math.max(1, d2 - a * k - 1)), n = a * k + b; return str(`${frac(a, d1)} + ${frac(b, d2)}`, frac(n, d2), [frac(a + b, d1 + d2), frac(a + b, d2), frac(n + 1, d2), frac(n, d1 + d2), frac(n + 2, d2 + 1)], 'Fractions', { slow: true, working: `${frac(a, d1)} = ${frac(a * k, d2)}, and ${frac(a * k, d2)} + ${frac(b, d2)} = ${frac(n, d2)}` }); },
  () => { const [d1, d2] = pick([[2, 6], [3, 6], [2, 8], [4, 8], [5, 10], [2, 10], [3, 9], [4, 12]]), k = d2 / d1, a = R(1, d1 - 1), b = R(1, a * k - 1), n = a * k - b; return str(`${frac(a, d1)} − ${frac(b, d2)}`, frac(n, d2), [frac(Math.abs(a - b) || 1, Math.abs(d1 - d2)), frac(n + 1, d2), frac(a * k + b, d2), frac(n, d1), frac(n + 2, d2 + 3), frac(n + 2, d2), frac(1, d2 + 1), frac(n + 3, d2 + 5)], 'Fractions', { slow: true, working: `${frac(a, d1)} = ${frac(a * k, d2)}, and ${frac(a * k, d2)} − ${frac(b, d2)} = ${frac(n, d2)}` }); },
  () => { const d = pick([3, 4, 5, 6, 8]), n = R(2, d - 1), q = R(4, 12); return num(`${frac(n, d)} of ${d * q} litres of fuel`, n * q, [q, d * q - n * q, n * q + q, n * q - q, n + q].filter(x => x !== n * q), 'Fractions', { fmt: x => x + ' L', slow: true, working: `${frac(1, d)} of ${d * q} is ${q}, and ${n} × ${q} = ${n * q} L` }); },
  // measurement (AC9M6M01, M02)
  () => { const [big, small, k, name] = pick([['km', 'm', 1000, 'metres'], ['kg', 'g', 1000, 'grams'], ['L', 'mL', 1000, 'millilitres'], ['m', 'cm', 100, 'centimetres']]); let n = R(105, 995); if (n % 10 === 0) n += 5; const x = n / 100; return num(`How many ${name} in ${dec(x)} ${big}?`, x * k, [x * k / 10, x * k * 10, Math.floor(x) * k + (n % 100), x * k + k], 'Measurement', { fmt: v => dec(v) + ' ' + small, working: `1 ${big} is ${k} ${small}, and ${dec(x)} × ${k} = ${dec(x * k)} ${small}` }); },
  () => { const a = R(6, 15), b = R(4, 9); return num(`A pit area is ${a * b} m². It is ${b} m wide. How long is it?`, a, [a + 1, a - 1, a * b - b, a + b].filter(x => x !== a), 'Measurement', { fmt: x => x + ' m', max: a * b, working: `Area is length × width, so ${a * b} ÷ ${b} = ${a} m` }); },
  () => { const a = R(8, 12), b = R(5, 9), c = R(2, 4), d = R(2, 4); return num(`${aAn(a, true)} m by ${b} m yard has ${aAn(c)} m by ${d} m shed in it. Area left?`, a * b - c * d, [a * b, a * b + c * d, a * b - c - d, 2 * (a + b) - c * d, a * b - c * d - 10].filter(x => x !== a * b - c * d && x > 0), 'Measurement', { fmt: x => x + ' m²', slow: true, working: `${a} × ${b} = ${a * b} and ${c} × ${d} = ${c * d}, so ${a * b} − ${c * d} = ${a * b - c * d} m²` }); },
  // time and money in two steps
  () => { const h = R(7, 10), m = pick([35, 40, 45, 50]), d = pick([35, 45, 50, 75, 85, 95, 105, 135]), t = m + d, eh = h + Math.floor(t / 60), em = t % 60; return str(`A bus leaves at ${clock(h, m)} and arrives at ${clock(eh, em)}. How long is the trip?`, dur(d), [dur(d + 10), dur(d + 60), dur(d - 10), dur(d + 20)], 'Time', { slow: true, working: `${60 - m} min to ${clock(h + 1, 0)}, then ${dur(d - (60 - m))} more: ${dur(d)}` }); },
  () => { const n = R(3, 6), c = R(6, 15), e = R(18, 45), t = n * c + e; return num(`${n} tyre tubes at $${c} each and a $${e} chain. What is the total?`, t, [t - c, t + c, n * (c + e) < t * 9 ? n * e + c : t + 10, c + e, t + 10].filter(x => x !== t), 'Money', { fmt: x => '$' + x, slow: true, working: `${n} × $${c} = $${n * c}, and $${n * c} + $${e} = $${t}` }); },
];

const BANK = { 2: Y2, 3: Y3, 4: Y4, 5: Y5, 6: Y6 };
export const YEARS = [2, 3, 4, 5, 6];
// longest prompt a rider of that year is asked to read at the gate
export const MAX_PROMPT = { 2: 60, 3: 70, 4: 80, 5: 80, 6: 80 };
// seconds on the clock: younger riders get longer, every 12 characters of reading adds a second, two-step sums add five
const BASE_S = { 2: 15, 3: 14, 4: 12, 5: 11, 6: 10 };
export function timeLimit(q, year) {
  year = Math.min(6, Math.max(2, Math.round(+year) || 4));
  return Math.min(35, BASE_S[year] + Math.ceil(q.prompt.length / 12) + (q.slow ? 5 : 0));
}
let last = '';
const stem = p => String(p).replace(/\d+/g, '#');   // the same kind of question never comes twice in a row
// Floor: from Year 4 up a one-step fact with a 1 or 2 in it ("4 × 2") is below the year and is never asked.
const belowFloor = (q, year) => { if (year < 4) return false; const m = /^(\d+) [×÷] (\d+)$/.exec(q.prompt); return !!m && (Math.min(+m[1], +m[2]) <= 2 || (/×/.test(q.prompt) && (+m[1] === 10 || +m[2] === 10))); };
// makeQuestion(year, topics?) : topics is the rider's own record ({ topic: { right, total } }); topics they get wrong come up more often.
export function makeQuestion(year, topics) {
  year = Math.min(6, Math.max(2, Math.round(+year) || 4));
  // mostly the rider's own year, sometimes a confidence builder from the year below (never from above)
  // Year 6 is the top of the bank and stays there: easier items made the oldest rider feel unstretched
  const from = (year > 2 && year < 6 && Math.random() < 0.15) ? year - 1 : year, bank = BANK[from];
  const okQ = c => c && c.choices.length === 4 && c.answerIndex >= 0 && !belowFloor(c, year);
  const need = t => { const x = topics && topics[t]; return x && x.total >= 2 ? 0.35 + 1.6 * (1 - x.right / x.total) : 0.9; };
  let q = null; const cands = [];
  for (let i = 0; i < 14 && cands.length < (topics ? 3 : 1); i++) {
    const c = pick(bank)();
    if (okQ(c) && c.prompt !== last && stem(c.prompt) !== stem(last) && !cands.some(x => x.topic === c.topic)) cands.push(c);
  }
  if (cands.length) { let tot = cands.reduce((a, c) => a + need(c.topic), 0), r = Math.random() * tot; q = cands.find(c => (r -= need(c.topic)) <= 0) || cands[0]; }
  if (!q) for (let i = 0; i < 30 && !q; i++) { const c = pick(bank)(); if (okQ(c)) q = c; }
  if (!q) q = year <= 2 ? num('5 + 5', 10, [11, 9, 15], 'Number facts') : num('4 × 5', 20, [25, 16, 24], 'Times tables');
  last = q.prompt; q.year = year; q.seconds = timeLimit(q, year);
  return q;
}

// ---------- quick questions: asked on a straight, mid-race, for nitro. One step, three choices, about three seconds. ----------
// Each kind has a key (for the rider's own record of that kind), a topic (for the grown-ups page) and a maker that
// returns [prompt, answer, likely mistakes, working].
const T = (a, lo, hi) => { const b = R(lo, hi), f = Math.random() < 0.5; return [f ? `${a} × ${b}` : `${b} × ${a}`, a * b, [a * (b + 1), a * (b - 1), (a + 1) * b, (a - 1) * b, a * b + 2], mulSteps(a, b)]; };
const D = (a, lo, hi) => { const b = R(lo, hi); return [`${a * b} ÷ ${a}`, b, [b + 1, b - 1, b + 2, a], `${a} × ${b} = ${a * b}, so ${a * b} ÷ ${a} = ${b}`]; };
const table = (a, lo, hi) => ['x' + a, 'Times tables', () => T(a, lo, hi)];
const QUICK = {
  2: [
    ['add20', 'Addition', () => { const a = R(4, 9), b = R(3, 9); return [`${a} + ${b}`, a + b, [a + b + 1, a + b - 1, a + b + 2, a + b - 2], addSteps(a, b)]; }],
    ['sub20', 'Subtraction', () => { const a = R(11, 18), b = R(3, 9); return [`${a} − ${b}`, a - b, [a - b + 1, a - b - 1, a - b + 2], subSteps(a, b)]; }],
    ['double', 'Number facts', () => { const n = R(6, 15); return [`Double ${n}`, 2 * n, [2 * n + 2, 2 * n - 2, 2 * n + 1, n + 2], doubleSteps(n)]; }],
    ['ten', 'Place value', () => { const n = R(12, 85), up = Math.random() < 0.6; return [`${n} ${up ? '+' : '−'} 10`, up ? n + 10 : n - 10, [up ? n + 1 : n - 1, up ? n + 20 : n - 20, up ? n - 10 : n + 10], `10 ${up ? 'more' : 'less'} than ${n} is ${up ? n + 10 : n - 10}`]; }],
    ['bond', 'Number facts', () => { const t = pick([10, 20]), a = R(t === 10 ? 2 : 6, t - 2); return [`${a} + ? = ${t}`, t - a, [t - a + 1, t - a - 1, t - a + 2, t - a + 10], countUp(a, t)]; }],
  ],
  3: [
    table(2, 6, 10), table(3, 3, 10), table(4, 3, 10), table(5, 4, 10), table(10, 4, 10),
    ['add', 'Addition', () => { const a = R(25, 88), b = R(11 - a % 10, 9); return [`${a} + ${b}`, a + b, [a + b + 10, a + b - 10, a + b + 1, a + b - 1], addSteps(a, b)]; }],
    ['sub', 'Subtraction', () => { const a = R(22, 95), b = Math.min(9, R(a % 10 + 1, 9)); return [`${a} − ${b}`, a - b, [a - b + 10, a - b - 10, a - b + 1, a - b - 1], subSteps(a, b)]; }],
    ['double', 'Number facts', () => { const n = R(15, 45); return [`Double ${n}`, 2 * n, [2 * n + 10, 2 * n - 10, 2 * n + 2, 2 * n - 2], doubleSteps(n)]; }],
    ['half', 'Number facts', () => { const n = 2 * R(11, 45); return [`Half of ${n}`, n / 2, [n / 2 + 10, n / 2 - 10, n / 2 + 1, n / 2 + 5], halfSteps(n)]; }],
  ],
  4: [
    table(3, 6, 9), table(4, 6, 9), table(6, 3, 9), table(7, 3, 9), table(8, 3, 9), table(9, 3, 9),
    ['div', 'Division', () => D(R(3, 9), 3, 9)],
    ['add', 'Addition', () => { const a = R(26, 79), b = R(13, 99 - a > 13 ? Math.min(48, 99 - a) : 14); return [`${a} + ${b}`, a + b, [a + b + 10, a + b - 10, a + b + 1, a + b - 1], addSteps(a, b)]; }],
    ['x10', 'Place value', () => { const n = R(13, 98), k = pick([10, 100]); return [`${n} × ${k}`, n * k, [n * k * 10, n * k / 10, (n + 1) * k, n * k + k], mulSteps(n, k)]; }],
  ],
  5: [
    table(6, 6, 12), table(7, 6, 12), table(8, 6, 12), table(9, 6, 12), table(11, 6, 12), table(12, 6, 12),
    ['div', 'Division', () => D(R(6, 12), 6, 12)],
    ['dec10', 'Decimals', () => { const n = r2(R(1, 9) + R(1, 9) / 10), k = pick([10, 100]); return [`${dec(n)} × ${k}`, n * k, [n * k * 10, n * k / 10, n * k + k], `Each digit moves ${k === 10 ? 'one place' : 'two places'} left: ${dec(n * k)}`]; }],
    ['half', 'Number facts', () => { const n = pick([30, 50, 70, 90, 110, 130, 150]); return [`Half of ${n}`, n / 2, [n / 2 + 10, n / 2 - 10, n / 2 + 5, n / 2 - 5], halfSteps(n)]; }],
    ['sq', 'Square numbers', () => { const n = R(4, 10); return [`${n} × ${n}`, n * n, [n * n + n, n * n - n, n * (n + 1) + 1, 2 * n], mulSteps(n, n)]; }],
  ],
  6: [
    table(11, 7, 12), table(12, 6, 12), table(7, 7, 12), table(8, 7, 12), table(9, 7, 12),
    ['sq', 'Square numbers', () => { const n = R(6, 12); return [`${n}²`, n * n, [n * n + n, n * n - n, 2 * n, n * n + 2 * n], mulSteps(n, n)]; }],
    ['div', 'Division', () => D(R(7, 12), 7, 12)],
    ['pct', 'Percentages', () => { const p = pick([10, 20, 25, 50, 75]), k = 100 / (p === 75 ? 25 : p), n = k * R(3, 12) * (p === 10 ? pick([1, 5]) : 1), a = n * p / 100; return [`${p}% of ${n}`, a, [a * 2, a / 2, a + k, n / 10, n - a], p === 75 ? `25% of ${n} is ${n / 4}, and 3 × ${n / 4} = ${a}` : `${p}% is 1/${k}: ${n} ÷ ${k} = ${a}`]; }],
    ['frac', 'Fractions', () => { const d = pick([3, 4, 5, 8]), n = d * R(4, 12); return [`1/${d} of ${n}`, n / d, [n / d + 1, n / d - 1, n / d + d, n - d], `Share ${n} into ${d} equal parts: ${d} × ${n / d} = ${n}`]; }],
    ['dec', 'Decimals', () => { const a = R(2, 9), b = R(3, 9); return [`0.${a} × ${b}`, a * b / 10, [a * b, a * b / 100, (a * b + b) / 10, (a * b - a) / 10], `${a} × ${b} = ${a * b}, so 0.${a} × ${b} = ${dec(a * b / 10)}`]; }],
  ],
};
export const QUICK_KEYS = Object.fromEntries(Object.entries(QUICK).map(([y, a]) => [y, a.map(x => x[0])]));
let lastQuick = '';
// quickQuestion(year, record?) -> { prompt:'7 × 8 = ?', choices:[three strings], answerIndex, topic, key, value, working, year }
// record is the rider's own picture of each kind ({ key: { n, acc 0..1, ms } }, kept by the store): kinds they are slow or
// wrong on come up more, kinds they have nailed come up less. The level never drops below the year's own list.
export function quickQuestion(year, record) {
  year = Math.min(6, Math.max(2, Math.round(+year) || 4));
  const kinds = QUICK[year], k0 = year + ':';
  const w = kinds.map(([key]) => { const r = record && record[k0 + key]; if (!r || !r.n) return 1.3;
    if (r.n >= 3 && r.acc > 0.9 && r.ms < 1600) return 0.4;
    return 0.8 + 2.6 * (1 - r.acc) + 1.4 * Math.max(0, Math.min(1, (r.ms - 1500) / 2500)); });
  let q = null;
  for (let i = 0; i < 12 && !q; i++) {
    let r = Math.random() * w.reduce((a, b) => a + b, 0), j = w.findIndex(x => (r -= x) <= 0); if (j < 0) j = 0;
    const [key, topic, make] = kinds[j], [p, ans, wrong, working] = make(), a = r2(ans), prompt = /\?/.test(p) ? p : /^[\d.]+[ ²]/.test(p) && !/of/.test(p) ? p + ' = ?' : p + '?';
    if (prompt === lastQuick) continue;
    // the gates stand smallest to largest, so the right one must be first, middle and last equally often:
    // pick how many wrong answers are smaller (0, 1 or 2) first, then fill each side from the likely mistakes, then near misses
    const st = Number.isInteger(a) ? 1 : 0.1, lows = [], highs = [];
    for (const x of shuffle(wrong.slice(0, 3)).concat(wrong.slice(3), shuffle([a + st, a - st, a + 2 * st, a - 2 * st]), [a + 3 * st, a - 3 * st, a + 10 * st, a - 10 * st, a + 4 * st, a - 4 * st])) {
      const v = r2(x); if (!(v > 0) || v === a || lows.includes(v) || highs.includes(v) || v > a * 10 + 10 || (a >= 10 && v < a / 10)) continue; (v < a ? lows : highs).push(v); }
    const nLow = Math.min(R(0, 2), lows.length), out = [...lows.slice(0, nLow), ...highs.slice(0, 2 - nLow)];
    if (out.length < 2) continue;
    const choices = shuffle([a, ...out]).sort((x, y) => x - y).map(dec);   // in order, small to large: quicker to scan at speed
    q = { prompt, choices, answerIndex: choices.indexOf(dec(a)), topic, key: k0 + key, value: a, working, year };
  }
  lastQuick = q.prompt;
  return q;
}
// "So close" is only said when it was: a numeric answer within one step or a tenth of the right one
export function nearMiss(picked, answer) {
  const n = s => { const m = /^\$?(-?\d+(?:\.\d+)?)(?:\s?[a-zA-Z%°]*)$/.exec(String(picked === s ? picked : s).trim()); return m ? +m[1] : NaN; };
  const a = n(answer), b = n(picked); if (!Number.isFinite(a) || !Number.isFinite(b) || a === b) return false;
  return Math.abs(a - b) <= Math.max(1, Math.abs(a) * 0.1) + 1e-9 && !(Math.abs(a) < 2 && Math.abs(a - b) >= 0.5);
}
export function generatorsFor(year) { return BANK[year]; }
