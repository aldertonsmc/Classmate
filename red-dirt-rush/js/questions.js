// Good 2 Win: start gate questions by Australian school year (2 to 6). Maths only.
//
// Levels follow the Australian Curriculum: Mathematics, Version 9.0 content descriptions (codes in the comments below).
// Source read when this bank was rebuilt (Queensland's published sequence of the national v9 content descriptions):
//   https://www.qcaa.qld.edu.au/downloads/aciqv9/mathematics/curriculum/ac9_maths_p-6_cd_sequence.pdf
// Official home of the curriculum, for checking: https://v9.australiancurriculum.edu.au/
// What that means here:
//   Year 2  add and subtract one- and two-digit numbers (N04), facts to 20 (A02), twos facts by doubling and halving (A03),
//           equal groups of 2, 5, 10 as repeated addition (N05), numbers to 1000 (N01, N02), halves and quarters of small
//           collections (N03, M02), money (N06), clock to the hour, half and quarter hour (M04). No x or ÷ sign.
//   Year 3  facts for 3, 4, 5, 10 and twos (A03), two- and three-digit addition and subtraction (N03), unit fractions (N02),
//           dollars and cents (M06), hours, minutes, seconds (M03, M04).
//   Year 4  facts to 10 x 10 (A02), x and ÷ by 10 and 100 (N05), tenths and hundredths (N01), equivalent fractions (N03),
//           rounding (N07), perimeter (M02), durations (M03).
//   Year 5  factors and multiples (N02), comparing decimals and fractions (N01, N03), 10%, 25%, 50% (N04), fractions with the
//           same or related denominators (N05), remainders (N07), unknowns in x and ÷ (A02), area and perimeter (M02), 24-hour time (M03).
//   Year 6  integers (N01), primes and squares (N02), decimals + and − (N04), decimals x and ÷ by 10, 100 (N06), percentages and
//           discounts (N07), brackets and combined operations (A02), metric conversions (M01), rectangle area (M02), timetables (M03).
//   Speed, ratio and averages are Year 7 and above in v9, so they are not asked here.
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

// numeric question. Wrong answers are the likely mistakes passed in; any that are absurd are dropped:
// never negative, never zero when the answer is not, never at or above o.max (for change: the money handed over),
// never more than ten times the answer or less than a tenth of it. Near misses pad the list when needed.
function num(prompt, ans, wrong, topic, o = {}) {
  const fmt = o.fmt || String, step = o.step || 1; ans = r2(ans);
  const seen = new Set([fmt(ans)]), out = [];
  const ok = w => w >= 0 && Number.isFinite(w) && !(ans > 0 && w === 0) && !(o.max != null && w >= o.max) && w <= ans * 10 + 10 && !(ans >= 10 && w < ans / 10);
  const add = w => { w = r2(w); const f = fmt(w); if (ok(w) && !seen.has(f)) { seen.add(f); out.push(w); } };
  wrong.forEach(add);
  for (let d = 1; out.length < 3 && d < 60; d++) { add(ans + d * step); if (out.length < 3) add(ans - d * step); }
  return pack(prompt, fmt(ans), out.slice(0, 3).map(fmt), topic, { ...o, working: o.working || `${prompt} = ${fmt(ans)}` });
}
// text answers (fractions, times): no two choices with the same value
function str(prompt, ans, wrong, topic, o = {}) {
  const val = f => { const m = /^(\d+)\/(\d+)$/.exec(f); return m ? (m[1] / m[2]).toFixed(6) : f; };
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
    const working = cents ? `${dollars(cost)} + ${money(up - cost)} = $${up / 100}, then + $${(paid - up) / 100} = $${note}` : `$${note} − $${cost / 100} = $${ans / 100}`;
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
  () => { const t = pick([10, 10, 20]), a = R(1, t - 1); return num(`${a} + ? = ${t}`, t - a, [t - a + 1, t - a - 1, t - a + 2, t - a - 2], 'Number facts', { working: `${a} + ${t - a} = ${t}` }); },
  () => { const a = R(1, 8) * 10 + R(1, 9), b = R(1, 9); return num(`${a} + ${b}`, a + b, [a + b + 10, a + b - 1, a + b + 1, a + b - 10], 'Addition'); },
  () => { const a = R(1, 8) * 10, b = R(1, 9 - a / 10) * 10; return num(`${a} + ${b}`, a + b, [a + b + 10, a + b - 10, a + b + 20], 'Addition', { working: `${n1(a / 10, 'ten')} + ${n1(b / 10, 'ten')} = ${n1((a + b) / 10, 'ten')} = ${a + b}` }); },
  () => { const t1 = R(1, 7), t2 = R(1, 8 - t1), o1 = R(1, 8), o2 = R(1, 9 - o1), a = t1 * 10 + o1, b = t2 * 10 + o2; return num(`${a} + ${b}`, a + b, [a + b + 10, a + b - 10, a + b + 1, a + b - 1], 'Addition', { working: `Tens: ${t1 * 10} + ${t2 * 10} = ${(t1 + t2) * 10}. Ones: ${o1} + ${o2} = ${o1 + o2}. So ${a + b}` }); },
  () => { const a = R(21, 99), b = R(1, 9); return num(`${a} − ${b}`, a - b, [a - b + 10, a - b - 1, a - b + 1, a - b - 10], 'Subtraction'); },
  () => { const n = R(2, 10); return num(`Double ${n}`, n * 2, [n * 2 + 1, n * 2 - 1, n * 2 + 2, n + 2], 'Doubles and halves', { working: `${n} + ${n} = ${n * 2}` }); },
  () => { const n = R(2, 10) * 2; return num(`Half of ${n}`, n / 2, [n / 2 + 1, n / 2 - 1, n / 2 + 2, n - 2], 'Doubles and halves', { working: `${n / 2} + ${n / 2} = ${n}, so half of ${n} is ${n / 2}` }); },
  () => { const n = R(2, 5), s = pick([2, 5, 10]); return num(`${n} groups of ${s}`, n * s, [(n + 1) * s, (n - 1) * s, n + s, n * s + 1], 'Equal groups', { working: `${Array(n).fill(s).join(' + ')} = ${n * s}` }); },
  () => pattern([2, 5, 10], 6),
  () => { const t = R(1, 9), o = R(1, 9); return num(`${n1(t, 'ten')} and ${n1(o, 'one')} make`, t * 10 + o, [o * 10 + t, t + o, t * 10 + o + 10, t * 10 + o + 1], 'Place value', { working: `${t * 10} + ${o} = ${t * 10 + o}` }); },
  () => { const h = R(1, 9), t = R(1, 9), o = R(1, 9), n = h * 100 + t * 10 + o; return num(`${n1(h, 'hundred')}, ${n1(t, 'ten')} and ${n1(o, 'one')} make`, n, [h * 100 + o * 10 + t, t * 100 + h * 10 + o, n + 10, n + 100], 'Place value', { working: `${h * 100} + ${t * 10} + ${o} = ${n}` }); },
  () => { const t = R(2, 9), o = R(1, 9), n = t * 10 + o; return num(`How many tens in ${n}?`, t, [o, t + 1, t - 1, t + o], 'Place value', { working: `${n} is ${n1(t, 'ten')} and ${n1(o, 'one')}` }); },
  () => { const n = pick([4, 8, 12]); return num(`One quarter of ${n}`, n / 4, [n / 2, n / 4 + 1, n / 4 + 2, 4], 'Fractions', { pic: dots(n, 4), working: `${n} shared into 4 equal groups is ${n / 4} in each` }); },
  () => { const cs = shuffle([5, 10, 20, 50]).slice(0, R(2, 3)).sort((a, b) => b - a), t = cs.reduce((a, b) => a + b, 0); return num(cs.map(c => c + 'c').join(' + '), t, [t + 10, t - 5, t + 5, t - 10], 'Money', { fmt: money, step: 5 }); },
  () => { const [c, t] = pick([[50, 100], [50, 200], [20, 100], [10, 50], [10, 100]]), n = t / c; return num(`How many ${c}c coins make ${money(t)}?`, n, [n + 1, n - 1, n + 2, n * 2], 'Money', { working: n <= 5 ? `${Array(n).fill(c + 'c').join(' + ')} = ${money(t)}` : `Count in ${c}s to ${t}: that is ${n} coins` }); },
  () => change([5, 10], 100),
  () => { const h = R(1, 12); return str(`What time is half an hour after ${h} o'clock?`, clock(h, 30), [clock(h + 1, 0), clock(h + 1, 30), clock(h - 1, 30), clock(h, 15)], 'Time', { working: `Half an hour is 30 minutes, so it is ${clock(h, 30)}` }); },
  () => { const h = R(1, 12), past = Math.random() < 0.5; return str(`What time is quarter ${past ? 'past' : 'to'} ${h}?`, past ? clock(h, 15) : clock(h - 1, 45), past ? [clock(h, 45), clock(h, 30), clock(h + 1, 15), clock(h, 25)] : [clock(h, 45), clock(h, 15), clock(h - 1, 15), clock(h, 30)], 'Time', { working: past ? `Quarter past is 15 minutes after ${h} o'clock: ${clock(h, 15)}` : `Quarter to is 15 minutes before ${h} o'clock: ${clock(h - 1, 45)}` }); },
  () => { const h = R(1, 11), n = R(1, 3); return str(`It is ${h} o'clock. What time is it in ${n1(n, 'hour')}?`, clock(h + n, 0), [clock(h + n + 1, 0), clock(h + n - 1, 0), clock(h + n, 30), clock(h + n + 2, 0)].filter(x => x !== clock(h, 0)), 'Time', { working: `${h} + ${n} = ${h + n}, so it is ${clock(h + n, 0)}` }); },
  () => { const a = R(4, 9), b = R(2, a - 1); return num(`A ramp is ${a} m. A log is ${b} m. How much longer is the ramp?`, a - b, [a + b, a - b + 1, a - b - 1, a - b + 2], 'Measurement', { fmt: x => x + ' m', working: `${a} − ${b} = ${a - b}, so the ramp is ${a - b} m longer` }); },
];

// ---------- Year 3 ----------
const Y3 = [
  () => times([2, 3, 4, 5, 10], 10),
  () => times([3, 4], 10),
  () => times([2, 3, 4, 5, 10], 10),
  () => divide([2, 3, 4, 5, 10], 10),
  () => addTo(12, 69, 12, 29),
  () => { const a = R(10, 80) * 10, b = R(2, 9) * 10; return num(`${a} + ${b}`, a + b, [a + b + 100, a + b - 10, a + b + 10, a + b - 100], 'Addition'); },
  () => subFrom(30, 99, 11, 49),
  () => { const b = R(20, 99), a = R(5, b - 5); return num(`${a} + ? = ${b}`, b - a, [b - a + 10, b - a - 10, b - a + 1, b - a - 1], 'Addition', { working: `${b} − ${a} = ${b - a}, so ${a} + ${b - a} = ${b}` }); },
  () => { const h = R(1, 9), t = R(1, 9), o = R(1, 9), n = h * 100 + t * 10 + o; return num(`${n1(h, 'hundred')}, ${n1(t, 'ten')} and ${n1(o, 'one')} make`, n, [h * 100 + o * 10 + t, t * 100 + h * 10 + o, n + 100, n + 10], 'Place value', { working: `${h * 100} + ${t * 10} + ${o} = ${n}` }); },
  () => { const n = R(101, 889), k = pick([10, 100]); return num(`${k} more than ${n}`, n + k, [n + (k === 10 ? 100 : 10), n + 1, n - k, n + 2 * k], 'Place value', { working: `${n} + ${k} = ${n + k}` }); },
  () => { const d = pick([2, 3, 4, 5, 10]), q = R(2, 6), n = d * q; return num(`One ${FRAC_WORD[d]} of ${n}`, q, [q + 1, q - 1, n - d, q * 2, d], 'Fractions', { working: `${n} shared into ${d} equal groups is ${q} in each` }); },
  () => { const d = pick([3, 4, 5, 10]), n = R(1, d - 1); return str(`A track has ${d} equal parts. You have ridden ${n}. What fraction?`, frac(n, d), [frac(d, n), frac(d - n, d), frac(n, d + 1), frac(n + 1, d + 2), frac(1, d + 2)], 'Fractions', { working: `${n} out of ${d} equal parts is ${frac(n, d)}` }); },
  () => { const d = pick([3, 4, 5, 10]), n = R(1, d - 1); return str(`${frac(n, d)} + ? = 1 whole`, frac(d - n, d), [frac(n, d), frac(d - n + 1, d), frac(1, d), frac(d - n, d + 1), frac(d - n - 1 || d, d)], 'Fractions', { working: `${frac(n, d)} + ${frac(d - n, d)} = ${frac(d, d)}, which is 1 whole` }); },
  () => change([5, 10, 20], 50),
  () => { const a = R(2, 9) * 50, b = R(2, 9) * 50; return num(`${dollars(a)} + ${dollars(b)}`, a + b, [a + b + 100, a + b - 50, a + b + 50, a + b - 100], 'Money', { fmt: dollars, step: 50 }); },
  () => { const d = R(1, 9), c = pick([5, 20, 50, 75]); return num(`How many cents in ${dollars(d * 100 + c)}?`, d * 100 + c, [d * 10 + c, d + c, d * 100 + c + 100, d * 1000 + c], 'Money', { fmt: x => x + 'c', working: `$${d} is ${d * 100}c, and ${d * 100} + ${c} = ${d * 100 + c}c` }); },
  () => { const h = R(1, 11), m = pick([0, 15, 30]), add = pick([15, 30]), t = m + add, ans = clock(h + Math.floor(t / 60), t % 60); return str(`A race starts at ${clock(h, m)} and takes ${add} minutes. When does it end?`, ans, [clock(h + 1, m), clock(h, (m + 45) % 60), clock(h + 1, (t + 15) % 60), clock(h, (t + 30) % 60), clock(h + 2, t % 60)], 'Time', { working: `${clock(h, m)} and ${add} minutes more is ${ans}` }); },
  () => { const n = R(1, 5); return num(`How many minutes in ${n1(n, 'hour')}?`, n * 60, [n * 100, n * 30, n * 60 + 30, n * 10, n * 60 - 20], 'Time', { working: n === 1 ? '1 hour is 60 minutes' : `1 hour is 60 minutes, and ${n} × 60 = ${n * 60}` }); },
  () => { const n = R(2, 3); return num(`How many seconds in ${n} minutes?`, n * 60, [n * 100, n * 30, n * 60 + 30, n * 60 - 20], 'Time', { working: `1 minute is 60 seconds, and ${n} × 60 = ${n * 60}` }); },
  () => { const m = R(2, 9); return num(`A jump is ${m} m long. How many centimetres is that?`, m * 100, [m * 10, m * 1000, m * 100 + 100, m + 100], 'Measurement', { fmt: x => x + ' cm', working: `1 m is 100 cm, so ${m} m is ${m * 100} cm` }); },
  () => { const a = pick([2, 3, 4, 5]), b = R(2, 9); return num(`${a} laps of a ${b * 10} m track is how many metres?`, a * b * 10, [a * b, a * b * 10 + 10 * a, a * b * 10 - 10 * b, (a + b) * 10], 'Measurement', { fmt: x => x + ' m', step: 10, working: `${a} × ${b} tens = ${a * b} tens = ${a * b * 10} m` }); },
];

// ---------- Year 4 ----------
const Y4 = [
  () => times([6, 7, 8, 9], 10),
  () => times([3, 4, 6, 7, 8, 9], 10),
  () => times([6, 7, 8, 9], 9),
  () => divide([3, 4, 6, 7, 8, 9], 10),
  () => { const a = R(12, 98), k = pick([10, 100]); return num(`${a} × ${k}`, a * k, [a * (k === 10 ? 100 : 10), a + k, a * k + k], 'Multiply by 10 and 100', { working: `Each digit moves ${k === 10 ? 'one place' : 'two places'} left: ${a * k}` }); },
  () => { const a = R(2, 9), b = R(2, 9) * 10; return num(`${a} × ${b}`, a * b, [a * b / 10, a * b + b, a * b - b, a * b + 10], 'Multiply by 10 and 100', { step: 10, working: `${a} × ${b / 10} = ${a * b / 10}, so ${a} × ${b} = ${a * b}` }); },
  () => { const a = R(12, 98) * 10; return num(`${a} ÷ 10`, a / 10, [a / 10 + 10, a / 10 - 1, a / 10 + 1], 'Multiply by 10 and 100', { working: `Each digit moves one place right: ${a / 10}` }); },
  () => addTo(120, 890, 12, 89),
  () => subFrom(200, 999, 12, 89),
  () => { const b = R(5, 10) * 10, a = R(12, b - 11); return num(`? + ${a} = ${b}`, b - a, [b - a + 10, b - a - 10, b - a + 1, b - a - 1], 'Addition', { working: `${b} − ${a} = ${b - a}` }); },
  () => { const n = R(1, 9) * 1000 + R(0, 9) * 100 + R(0, 9) * 10 + R(0, 9); const p = pick([[1000, 'thousands'], [100, 'hundreds'], [10, 'tens']]); const d = Math.floor(n / p[0]) % 10; const ds = String(n).split('').map(Number);
    return num(`Which digit is in the ${p[1]} place of ${n}?`, d, ds.filter(x => x !== d).concat([(d + 1) % 10, (d + 3) % 10, (d + 5) % 10]), 'Place value', { working: `${n}: the ${p[1]} digit is ${d}` }); },
  () => { let n = R(12, 98) * 10 + R(1, 9); const k = pick([10, 100]); if (n % k === k / 2) n += 1; const ans = Math.round(n / k) * k, dn = Math.floor(n / k) * k; return num(`Round ${n} to the nearest ${k}`, ans, [ans === dn ? dn + k : dn, ans + k, ans - k, k === 10 ? Math.round(n / 100) * 100 : Math.round(n / 10) * 10], 'Rounding', { step: k, working: `${n} is between ${dn} and ${dn + k}, and closer to ${ans}` }); },
  () => { const [n, d] = pick([[1, 2], [1, 3], [1, 4], [2, 3], [3, 4], [1, 5], [2, 5]]), k = pick([2, 3, 4]); return str(`Which fraction is equal to ${frac(n, d)}?`, frac(n * k, d * k), [frac(n * k, d * k + k), frac(n + k, d + k), frac(n * k + 1, d * k), frac(n, d * k)], 'Fractions', { working: `Multiply top and bottom by ${k}: ${frac(n, d)} = ${frac(n * k, d * k)}` }); },
  () => { const n = R(1, 9); return str(`Which decimal is the same as ${n}/10?`, '0.' + n, [n + '.0', '0.0' + n, '1.' + n, n + '.10'], 'Decimals', { working: `${n}/10 is ${n1(n, 'tenth')}: 0.${n}` }); },
  () => { const n = R(11, 99); if (n % 10 === 0) return times([6, 7, 8], 9); return str(`Which decimal is the same as ${n}/100?`, '0.' + n, [(n / 10).toFixed(1), '0.0' + n, n + '.0', '0.' + String(n).split('').reverse().join('')], 'Decimals', { working: `${n}/100 is ${n} hundredths: 0.${n}` }); },
  () => { const [f, d] = pick([['1/2', '0.5'], ['1/4', '0.25'], ['3/4', '0.75'], ['1/10', '0.1']]); return str(`Which decimal is the same as ${f}?`, d, ['0.5', '0.25', '0.75', '0.1', '0.4'].filter(x => x !== d), 'Decimals', { working: `${f} = ${d}` }); },
  () => { const a = R(1, 8), s = pick([0.5, 0.25]); const seq = [0, 1, 2, 3].map(i => r2(a + i * s)); return num(`What comes next?  ${seq[0]}, ${seq[1]}, ${seq[2]}, ?`, seq[3], [seq[3] + s, seq[2] + 1, seq[3] + 1, r2(seq[3] - s / 2)], 'Counting patterns', { fmt: dec, step: s, working: `Count on in ${s === 0.5 ? 'halves' : 'quarters'}: ${seq[2]} + ${s} = ${seq[3]}` }); },
  () => change([10, 20], 10),
  () => { const c = R(3, 9) * 100 + 50, n = R(2, 4); return num(`${n} tear-offs at ${dollars(c)} each cost`, c * n, [c * n + 100, c * n - 50, c * (n + 1), c * n + 50, (c - 50) * n], 'Money', { fmt: dollars, step: 50, working: `${n} × $${(c - 50) / 100} = $${(c - 50) * n / 100}, and ${n} × 50c = ${money(n * 50)}: ${dollars(c * n)}` }); },
  () => { const h = R(1, 10), m = pick([10, 20, 40, 45, 50]), add = pick([25, 35, 40, 50]), t = m + add, ans = clock(h + Math.floor(t / 60), t % 60); return str(`Practice starts at ${clock(h, m)} and runs for ${add} minutes. When does it end?`, ans, [clock(h + 1, m), clock(h + Math.floor(t / 60), (t + 10) % 60), clock(h + Math.floor(t / 60) + 1, t % 60), clock(h, t % 60), clock(h + Math.floor(t / 60), (t + 50) % 60)], 'Time',
    { working: t >= 60 ? `${60 - m} minutes gets to ${clock(h + 1, 0)}, then ${t - 60} more: ${ans}` : `${m} + ${add} = ${t} minutes past ${h}: ${ans}` }); },
  () => { const h = R(1, 3), m = pick([5, 10, 15, 20, 25, 40, 45]); return num(`How many minutes is ${n1(h, 'hour')} ${m} minutes?`, h * 60 + m, [h * 100 + m, h * 60 + m + 60, h + m, h * 60 + m + 10], 'Time', { working: `${h} × 60 = ${h * 60}, and ${h * 60} + ${m} = ${h * 60 + m}` }); },
  () => { const k = R(2, 9), h = pick([0, 500]); return num(`A trail is ${dec(k + h / 1000)} km long. How many metres is that?`, k * 1000 + h, [k * 100 + h / 10, k * 1000 + h + 1000, k * 1000 + (h ? 50 : 500), k * 1000 + h - 500], 'Measurement', { fmt: x => x + ' m', step: 500, working: `1 km is 1000 m, so ${dec(k + h / 1000)} km is ${k * 1000 + h} m` }); },
  () => { const a = R(4, 12), b = R(3, 9); return num(`A pit bay is ${a} m long and ${b} m wide. What is its perimeter?`, 2 * (a + b), [a + b, a * b, 2 * (a + b) + 2, 2 * a + b, 2 * (a + b) - 2].filter(x => x !== 2 * (a + b)), 'Measurement', { fmt: x => x + ' m', step: 2, working: `${a} + ${b} + ${a} + ${b} = ${2 * (a + b)} m` }); },
];

// ---------- Year 5 ----------
const Y5 = [
  () => times([6, 7, 8, 9], 10),
  () => divide([6, 7, 8, 9], 10),
  () => { const a = R(2, 9), b = R(2, 9); return num(`${a * 10} × ${b * 10}`, a * b * 100, [a * b * 10, a * b * 100 + 100, (a + 1) * b * 100, a * b * 1000], 'Multiplication', { step: 100, working: `${a} × ${b} = ${a * b}, then two zeros: ${a * b * 100}` }); },
  () => { const a = R(12, 29), b = R(2, 6), t = Math.floor(a / 10) * 10, o = a % 10; if (!o) return times([7, 8, 9], 10); return num(`${a} × ${b}`, a * b, [a * b + b, a * b - b, a * b + 10, t * b + o, a * b - 10], 'Multiplication', { slow: true, working: `${t} × ${b} = ${t * b} and ${o} × ${b} = ${o * b}, together ${a * b}` }); },
  () => { const b = R(3, 9), q = R(2, 9), r = R(1, b - 1), a = b * q + r; return num(`${a} ÷ ${b}: what is the remainder?`, r, [r + 1, r - 1, q, b - r, r + 2], 'Division', { working: `${b} × ${q} = ${b * q}, and ${a} − ${b * q} = ${r} left over` }); },
  () => { const n = pick([12, 18, 20, 24, 30, 36, 40, 48]), fs = [], non = []; for (let i = 3; i <= n / 2; i++) (n % i ? non : fs).push(i); const f = pick(fs); return num(`Which number is a factor of ${n}?`, f, shuffle(non.filter(x => x < 20)).slice(0, 3), 'Factors and multiples', { working: `${n} ÷ ${f} = ${n / f} with nothing left over` }); },
  () => { const m = pick([6, 7, 8, 9]), k = R(3, 9), a = m * k; return num(`Which number is a multiple of ${m}?`, a, [a + 1, a - 1, a + 2, a - 2], 'Factors and multiples', { working: `${m} × ${k} = ${a}` }); },
  () => { const a = pick([6, 7, 8, 9]), b = R(3, 9); return Math.random() < 0.5 ? num(`? × ${a} = ${a * b}`, b, [b + 1, b - 1, b + 2, a], 'Unknowns', { working: `${a * b} ÷ ${a} = ${b}` }) : num(`${a * b} ÷ ? = ${b}`, a, [a + 1, a - 1, a + 2, b].filter(x => x !== a), 'Unknowns', { working: `${a} × ${b} = ${a * b}, so ${a * b} ÷ ${a} = ${b}` }); },
  () => { const a = R(3, 9), b = R(1, a - 1), c = R(1, 9); return str('Which is the largest?', `0.${a}`, [`0.${b}${c}`, `0.${b}0${c}`, `0.0${a}${c}`], 'Decimals', { working: `0.${a} has the most tenths (${a})` }); },
  () => { const [p, d, w] = pick([[10, 10, 'one tenth'], [25, 4, 'one quarter'], [50, 2, 'one half']]), q = R(2, 12) * (d === 4 ? 1 : 2), n = q * d; return num(`${p}% of ${n}`, q, [n - p > 0 ? n - p : q + 3, q * 2, q + d, Math.round(q / 2) || q + 5, q + 1], 'Percentages', { working: `${p}% is ${w}, and ${n} ÷ ${d} = ${q}` }); },
  () => { const [p, f] = pick([[50, '1/2'], [25, '1/4'], [10, '1/10'], [75, '3/4'], [20, '1/5']]); return str(`${p}% is the same as which fraction?`, f, shuffle(['1/2', '1/4', '1/10', '3/4', '1/5', '1/3'].filter(x => x !== f)), 'Percentages', { working: `${p}% means ${p} out of 100, which is ${f}` }); },
  () => { const [p, d] = pick([[50, '0.5'], [25, '0.25'], [10, '0.1'], [75, '0.75'], [1, '0.01']]); return str(`${p}% is the same as which decimal?`, d, ['0.5', '0.25', '0.1', '0.75', '0.01', '0.05'].filter(x => x !== d).slice(0, 3), 'Percentages', { working: `${p}% means ${p} hundredths: ${d}` }); },
  () => { const d = pick([5, 6, 8, 10, 12]), a = R(1, d - 2), b = R(1, d - 1 - a); return str(`${frac(a, d)} + ${frac(b, d)}`, frac(a + b, d), [frac(a + b, 2 * d), frac(a + b + 1, d), frac(a * b, d), frac(a + b, d + 1), frac(a + b + 2, 2 * d + 1), frac(1, d + 7)], 'Fractions', { working: `Same size parts, so add the tops: ${a} + ${b} = ${a + b}, giving ${frac(a + b, d)}` }); },
  () => { const [d1, d2] = pick([[2, 4], [2, 8], [4, 8], [5, 10], [2, 6], [3, 6]]), k = d2 / d1, b = R(1, d2 - k - 1), n = k + b; return str(`${frac(1, d1)} + ${frac(b, d2)}`, frac(n, d2), [frac(1 + b, d1 + d2), frac(1 + b, d2), frac(n + 1, d2), frac(n, d1 + d2)], 'Fractions', { slow: true, working: `${frac(1, d1)} = ${frac(k, d2)}, and ${frac(k, d2)} + ${frac(b, d2)} = ${frac(n, d2)}` }); },
  () => { const d = pick([4, 6, 8, 10]), h = d / 2, pool = shuffle([...Array(d - 1)].map((_, i) => i + 1).filter(x => x !== h)), a = pool[0], b = pool[1], best = Math.max(a, b, h), ans = best === h ? '1/2' : frac(best, d); return str('Which fraction is the largest?', ans, ['1/2', frac(a, d), frac(b, d)].filter(x => x !== ans), 'Fractions', { working: `1/2 = ${frac(h, d)}, so the largest is ${ans}` }); },
  () => { const s = R(4, 12), t = R(3, 9); return num(`You ride ${s * t} m in ${t} seconds. How many metres each second?`, s, [s + 1, s - 1, s + 2, t].filter(x => x !== s), 'Division', { fmt: x => x + ' m', working: `${s * t} ÷ ${t} = ${s} m each second` }); },
  () => { const a = R(4, 12), b = R(3, 9); return num(`A landing ramp is ${a} m by ${b} m. What is its area?`, a * b, [2 * (a + b), a + b, a * b + a, a * b - b, a * b + 10].filter(x => x !== a * b), 'Measurement', { fmt: x => x + ' m²', working: `Area is length × width: ${a} × ${b} = ${a * b} m²` }); },
  () => { const s = R(3, 9), a = s * R(2, 4); return num(`A paddock is ${a} m by ${s} m. How much fence goes round it?`, 2 * (a + s), [a + s, a * s, 2 * a + s, 2 * (a + s) + 2].filter(x => x !== 2 * (a + s)), 'Measurement', { fmt: x => x + ' m', step: 2, working: `${a} + ${s} + ${a} + ${s} = ${2 * (a + s)} m` }); },
  () => { const h = R(1, 11), m = String(pick([0, 15, 20, 30, 40, 45])).padStart(2, '0'); return str(`What is ${h}:${m} pm in 24-hour time?`, `${h + 12}:${m}`, [`${h + 10}:${m}`, `${String(h).padStart(2, '0')}:${m}`, `${h + 11}:${m}`, `${h + 2}:${m}`], 'Time', { working: `After midday add 12 hours: ${h} + 12 = ${h + 12}, so ${h + 12}:${m}` }); },
  () => { const m = R(1, 4), s = R(1, 11) * 5; return num(`A lap takes ${m} min ${s} s. How many seconds is that?`, m * 60 + s, [m * 100 + s, m * 60 + s + 60, m * 60 + s - 10, m * 60 + s + 10], 'Time', { fmt: x => x + ' s', working: `${m} × 60 = ${m * 60}, and ${m * 60} + ${s} = ${m * 60 + s} s` }); },
  () => { const c = R(6, 15), n = R(3, 5); return num(`${n} tyre tubes at $${c} each cost`, c * n, [c * n + c, c * n - c, c * n + 10, c + n], 'Money', { fmt: x => '$' + x, working: `${n} × $${c} = $${c * n}` }); },
  () => change([20, 50], 50, { slow: true }),
  () => { let n = R(2, 9) * 1000 + R(1, 9) * 100 + R(1, 9) * 10 + R(0, 9); if (n % 1000 === 500) n += 10; const ans = Math.round(n / 1000) * 1000, dn = Math.floor(n / 1000) * 1000; return num(`Round ${n} to the nearest thousand`, ans, [ans === dn ? dn + 1000 : dn, ans + 1000, ans - 1000, Math.round(n / 100) * 100], 'Rounding', { step: 1000, working: `${n} is between ${dn} and ${dn + 1000}, and closer to ${ans}` }); },
];

// ---------- Year 6 ----------
const deg = x => (x < 0 ? '−' + (-x) : x) + '°C';
const dur = m => [m >= 60 ? Math.floor(m / 60) + ' h' : '', m % 60 ? (m % 60) + ' min' : ''].filter(Boolean).join(' ');
const Y6 = [
  () => { const a = R(2, 9), b = R(2, 9), c = R(2, 6); return num(`(${a} + ${b}) × ${c}`, (a + b) * c, [a + b * c, a * c + b, a + b + c, (a + b) * c + c], 'Order of operations', { working: `Brackets first: ${a} + ${b} = ${a + b}, then ${a + b} × ${c} = ${(a + b) * c}` }); },
  () => { const a = R(2, 9), b = R(2, 6), c = R(2, 6); return num(`${a} + ${b} × ${c}`, a + b * c, [(a + b) * c, a * b + c, a + b + c, a + b * c + c], 'Order of operations', { working: `Multiply first: ${b} × ${c} = ${b * c}, then ${a} + ${b * c} = ${a + b * c}` }); },
  () => { const b = R(2, 6), c = R(2, 6), a = b * c + R(2, 12); return num(`${a} − ${b} × ${c}`, a - b * c, [(a - b) * c, a - b - c > 0 ? a - b - c : a, a - b * c + b, a - b * c + 1], 'Order of operations', { working: `Multiply first: ${b} × ${c} = ${b * c}, then ${a} − ${b * c} = ${a - b * c}` }); },
  () => { const x = R(2, 9), a = R(2, 8), c = R(2, 5), t = (x + a) * c; return num(`(? + ${a}) × ${c} = ${t}`, x, [x + 1, x - 1, x + a, x + 2], 'Unknowns', { working: `${t} ÷ ${c} = ${x + a}, then ${x + a} − ${a} = ${x}` }); },
  () => { const a = R(3, 12); return num(`${a}²`, a * a, [a * 2, a * a + a, a * a - a, (a + 1) * (a + 1)], 'Square numbers', { working: `${a}² means ${a} × ${a} = ${a * a}` }); },
  () => { const p = pick([11, 13, 17, 19, 23, 29, 31, 37, 41, 43, 47]); return num('Which is a prime number?', p, shuffle([9, 15, 21, 25, 27, 33, 35, 39, 45, 49]).slice(0, 3), 'Prime numbers', { working: `${p} has only two factors: 1 and ${p}` }); },
  () => { const t = R(1, 6), d = R(t + 1, t + 8); return str(`It is ${t}°C. The temperature drops ${d} degrees. What is it now?`, deg(t - d), [deg(d - t), deg(-(d + t)), deg(t - d - 1), deg(d + t)], 'Integers', { working: `${t} down to 0, then ${d - t} more below zero: ${deg(t - d)}` }); },
  () => { const [p, w, f] = pick([[10, '10% is one tenth', n => n / 10], [20, '10% is one tenth, so double it', n => n / 5], [25, '25% is one quarter', n => n / 4], [50, '50% is one half', n => n / 2], [75, '25% is one quarter, so take three of them', n => n * 3 / 4]]), n = R(2, 12) * 20; return num(`${p}% of ${n}`, f(n), [n - p > 0 ? n - p : n, f(n) / 2, f(n) * 2, n - f(n), f(n) + 5].filter(x => x !== f(n)), 'Percentages', { working: `${w}: ${f(n)}` }); },
  () => { const p = pick([10, 20, 25, 50]), price = R(2, 9) * 20, off = price * p / 100; return num(`$${price} tyres are ${p}% off. What do you pay?`, price - off, [off, price - p > 0 ? price - p : price + 10, price - off + 10, price - off - 10], 'Percentages', { fmt: x => '$' + dec(x), step: 5, max: price, working: `${p}% of $${price} is $${off}, and $${price} − $${off} = $${price - off}` }); },
  () => { const s = R(2, 19); if (s === 10) return times([8, 9], 10); return num(`${s} out of 20 gate starts were right. What percentage?`, s * 5, [s, s * 5 + 5, 100 - s * 5, s * 5 - 5, s * 5 + 10].filter(x => x !== s * 5), 'Percentages', { fmt: x => x + '%', step: 5, max: 101, working: `${s}/20 = ${s * 5}/100, which is ${s * 5}%` }); },
  () => { const a = R(11, 68) / 10, b = R(11, 29) / 10; return num(`${dec(a)} + ${dec(b)}`, a + b, [a + b + 1, a + b - 0.1, a + b + 0.1, a + b - 1], 'Decimals', { fmt: dec, step: 0.1 }); },
  () => { const a = R(31, 98) / 10, b = R(11, Math.min(29, Math.round(a * 10) - 5)) / 10; return num(`${dec(a)} − ${dec(b)}`, a - b, [a - b + 1, a - b + 0.1, a - b - 0.1, a - b - 1], 'Decimals', { fmt: dec, step: 0.1 }); },
  () => { let n = R(101, 989); if (n % 10 === 0) n += 1; const a = n / 100, k = pick([10, 100]); return num(`${dec(a)} × ${k}`, a * k, [a * (k === 10 ? 100 : 10), a * k / 100, a * k * 10], 'Decimals', { fmt: dec, working: `Each digit moves ${k === 10 ? 'one place' : 'two places'} left: ${dec(a * k)}` }); },
  () => { let n = R(12, 98); if (n % 10 === 0) n += 1; return num(`${n} ÷ 10`, n / 10, [n / 100, n * 10, n / 10 + 1], 'Decimals', { fmt: dec, step: 0.1, working: `Each digit moves one place right: ${dec(n / 10)}` }); },
  () => { const [d1, d2] = pick([[2, 4], [2, 6], [3, 6], [2, 8], [4, 8], [5, 10], [2, 10], [3, 9]]), k = d2 / d1, a = R(1, d1 - 1), b = R(1, Math.max(1, d2 - a * k - 1)), n = a * k + b; return str(`${frac(a, d1)} + ${frac(b, d2)}`, frac(n, d2), [frac(a + b, d1 + d2), frac(a + b, d2), frac(n + 1, d2), frac(n, d1 + d2), frac(n + 2, d2 + 1)], 'Fractions', { slow: true, working: `${frac(a, d1)} = ${frac(a * k, d2)}, and ${frac(a * k, d2)} + ${frac(b, d2)} = ${frac(n, d2)}` }); },
  () => { const d = pick([3, 4, 5, 8]), n = R(2, d - 1), q = R(2, 9); return num(`${frac(n, d)} of ${d * q} litres of fuel`, n * q, [q, d * q - n * q, n * q + q, n + q].filter(x => x !== n * q), 'Fractions', { fmt: x => x + ' L', working: `${frac(1, d)} of ${d * q} is ${q}, and ${n} × ${q} = ${n * q} L` }); },
  () => { const [big, small, k, name] = pick([['km', 'm', 1000, 'metres'], ['kg', 'g', 1000, 'grams'], ['L', 'mL', 1000, 'millilitres'], ['m', 'cm', 100, 'centimetres']]); let n = R(11, 95); if (n % 10 === 0) n += 5; const x = n / 10; return num(`How many ${name} in ${dec(x)} ${big}?`, x * k, [x * k / 10, x * k * 10, Math.floor(x) * k + (n % 10), x * k + k], 'Measurement', { fmt: v => dec(v) + ' ' + small, working: `1 ${big} is ${k} ${small}, and ${dec(x)} × ${k} = ${dec(x * k)} ${small}` }); },
  () => { const a = R(4, 12), b = R(3, 9); return num(`A pit area is ${a * b} m². It is ${b} m wide. How long is it?`, a, [a + 1, a - 1, a * b - b, a + b].filter(x => x !== a), 'Measurement', { fmt: x => x + ' m', max: a * b, working: `Area is length × width, so ${a * b} ÷ ${b} = ${a} m` }); },
  () => { const h = R(7, 10), m = pick([35, 40, 45, 50]), d = pick([35, 45, 50, 75, 85, 95]), t = m + d, eh = h + Math.floor(t / 60), em = t % 60; return str(`A bus leaves at ${clock(h, m)} and arrives at ${clock(eh, em)}. How long is the trip?`, dur(d), [dur(d + 10), dur(d + 60), dur(d - 10), dur(d + 20)], 'Time', { slow: true, working: `${60 - m} min to ${clock(h + 1, 0)}, then ${dur(d - (60 - m))} more: ${dur(d)}` }); },
  () => change([50, 100], 50, { slow: true }),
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
export function makeQuestion(year) {
  year = Math.min(6, Math.max(2, Math.round(+year) || 4));
  // mostly the rider's own year, sometimes a confidence builder from the year below (never from above)
  const from = (year > 2 && Math.random() < 0.15) ? year - 1 : year, bank = BANK[from];
  let q = null;
  for (let i = 0; i < 8; i++) {
    const c = pick(bank)();
    if (c && c.choices.length >= 3 && c.answerIndex >= 0 && c.prompt !== last) { q = c; break; }
  }
  if (!q) q = year <= 2 ? num('5 + 5', 10, [11, 9, 15], 'Number facts') : num('4 × 5', 20, [25, 16, 24], 'Times tables');
  last = q.prompt; q.year = year; q.seconds = timeLimit(q, year);
  return q;
}
export function generatorsFor(year) { return BANK[year]; }
