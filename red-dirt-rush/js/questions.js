// Red Dirt Rush: start gate questions by Australian school year (2 to 6). Maths first.
// Every generator returns { prompt, choices:[string], answerIndex, topic }.
const R = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
const pick = a => a[Math.floor(Math.random() * a.length)];
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const r2 = x => Math.round(x * 100) / 100;
const dollars = c => '$' + (c / 100).toFixed(2);            // from cents
const money = c => (c < 100 ? c + 'c' : (c % 100 === 0 ? '$' + c / 100 : dollars(c)));
const dec = x => String(r2(x));
const comma = n => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');

// numeric question: answer + believable wrong numbers; pads with near misses; never negative, never duplicate
function num(prompt, ans, wrong, topic, fmt = String, step = 1) {
  ans = r2(ans);
  const seen = new Set([fmt(ans)]); const out = [];
  const add = w => { w = r2(w); const f = fmt(w); if (w >= 0 && Number.isFinite(w) && !seen.has(f) && !(ans > 0 && w === 0)) { seen.add(f); out.push(w); } };
  wrong.forEach(add);
  for (let d = 1; out.length < 3 && d < 50; d++) { add(ans + d * step); if (out.length < 3) add(ans - d * step); }
  return pack(prompt, fmt(ans), out.slice(0, 3).map(fmt), topic);
}
function str(prompt, ans, wrong, topic) {
  const val = f => { const m = /^(\d+)\/(\d+)$/.exec(f); return m ? (m[1] / m[2]).toFixed(6) : f; };
  const w = [], vals = [val(ans)];
  for (const x of wrong) if (!vals.includes(val(x))) { vals.push(val(x)); w.push(x); }
  return pack(prompt, ans, w.slice(0, 3), topic);
}
function pack(prompt, ans, wrong, topic) {
  const choices = shuffle([ans, ...wrong]);
  return { prompt, choices, answerIndex: choices.indexOf(ans), topic };
}
const clock = (h, m) => ((h - 1 + 12) % 12 + 1) + ':' + String(m).padStart(2, '0');
const frac = (n, d) => n + '/' + d;

// ---------- shared building blocks ----------
function times(tables, maxB, topic = 'Times tables') {
  const a = pick(tables), b = R(2, maxB);
  const [x, y] = Math.random() < 0.5 ? [a, b] : [b, a];
  return num(`${x} × ${y}`, a * b, [a * (b + 1), a * (b - 1), (a + 1) * b, a * b + 10, a + b], topic);
}
function divide(tables, maxB) {
  const a = pick(tables), b = R(2, maxB);
  return num(`${a * b} ÷ ${a}`, b, [b + 1, b - 1, b + 2, a], 'Division');
}
function addTo(lo, hi, topic = 'Addition') {
  const a = R(lo, hi), b = R(lo, hi);
  return num(`${a} + ${b}`, a + b, [a + b + 10, a + b - 10, a + b + 1, a + b - 1, a + b + 2], topic);
}
function subFrom(lo, hi, topic = 'Subtraction') {
  const a = R(lo, hi), b = R(Math.max(1, Math.floor(lo / 2)), a - 1);
  return num(`${a} − ${b}`, a - b, [a - b + 10, a - b - 10, a - b + 1, a - b - 1, a - b + 2], topic);
}
function change(noteDollars, maxCents, stepC, item) {
  const cost = R(2, Math.floor(maxCents / stepC)) * stepC, note = noteDollars * 100, ans = note - cost;
  return num(`${item} cost ${dollars(cost)}. You pay with $${noteDollars}. How much change?`, ans,
    [ans + 100, ans - 100, ans + 50, note - cost + 10, cost], 'Money', dollars, stepC);
}
const ITEMS = ['New grips', 'A chain', 'Goggles', 'A tyre tube', 'Brake pads', 'A number plate', 'Chain lube', 'Gloves'];

// ---------- Year 2 ----------
const Y2 = [
  () => { const a = R(2, 10), b = R(2, 10); return num(`${a} + ${b}`, a + b, [a + b + 1, a + b - 1, a + b + 2, a + b - 2], 'Number facts'); },
  () => { const a = R(6, 20), b = R(1, Math.min(9, a - 1)); return num(`${a} − ${b}`, a - b, [a - b + 1, a - b - 1, a - b + 2, a + b], 'Number facts'); },
  () => { const a = R(1, 9); return num(`${a} + ? = 10`, 10 - a, [10 - a + 1, 10 - a - 1, a], 'Number facts'); },
  () => { const a = R(1, 8) * 10 + R(1, 9), b = R(1, 9); return num(`${a} + ${b}`, a + b, [a + b + 10, a + b - 1, a + b + 1, a + b - 10], 'Addition'); },
  () => { const a = R(1, 8) * 10, b = R(1, 9 - a / 10) * 10; return num(`${a} + ${b}`, a + b, [a + b + 10, a + b - 10, (a + b) / 10], 'Addition'); },
  () => times([2, 5, 10], 10),
  () => times([2, 5, 10], 10),
  () => { const s = pick([2, 5, 10]), a = s * R(1, 6); return num(`What comes next?  ${a}, ${a + s}, ${a + 2 * s}, ?`, a + 3 * s, [a + 3 * s + 1, a + 4 * s, a + 2 * s + 1, a + 3 * s - 1], 'Counting patterns'); },
  () => { const t = R(1, 9), o = R(0, 9); return num(`${t} tens and ${o} ones make`, t * 10 + o, [o * 10 + t, t + o, t * 10 + o + 10, t * 100 + o], 'Place value'); },
  () => { const t = R(1, 9), o = R(1, 9), n = t * 10 + o; return num(`How many tens in ${n}?`, t, [o, t + 1, t - 1, t + o], 'Place value'); },
  () => { const n = R(2, 10) * 2; return num(`Half of ${n}`, n / 2, [n / 2 + 1, n / 2 - 1, n * 2, n - 2], 'Fractions'); },
  () => { const n = R(1, 5) * 4; return num(`One quarter of ${n}`, n / 4, [n / 2, n / 4 + 1, n - 4, n / 4 + 2], 'Fractions'); },
  () => { const a = pick([5, 10, 20, 50]), b = pick([5, 10, 20, 50]), c = pick([5, 10, 20]); return num(`${a}c + ${b}c + ${c}c`, a + b + c, [a + b + c + 10, a + b + c - 5, a + b, a + b + c + 5], 'Money', money, 5); },
  () => { const d = R(1, 5), n = d * 2; return num(`How many 50c coins make $${d}?`, n, [d, n + 1, n + 2, d * 5], 'Money'); },
  () => { const h = R(1, 12); return str(`What time is half an hour after ${h} o'clock?`, clock(h, 30), [clock(h + 1, 0), clock(h + 1, 30), clock(h - 1, 30), clock(h, 15)], 'Time'); },
  () => { const h = R(1, 11), n = R(1, 3); return str(`It is ${h} o'clock. What time will it be in ${n} hour${n > 1 ? 's' : ''}?`, clock(h + n, 0), [clock(h + n + 1, 0), clock(h + n - 1 || 12, 0) === clock(h + n, 0) ? clock(h + n + 2, 0) : clock(h + n - 1, 0), clock(h + n, 30), clock(h + n + 2, 0)], 'Time'); },
  () => { const a = R(3, 9), b = R(2, a - 1); return num(`A ramp is ${a} m long. Another is ${b} m long. How much longer is the first?`, a - b, [a + b, a - b + 1, a - b - 1, a - b + 2], 'Measurement', x => x + ' m'); },
];

// ---------- Year 3 ----------
const Y3 = [
  () => times([2, 3, 4, 5, 10], 10),
  () => times([3, 4], 10),
  () => times([2, 3, 4, 5, 10], 10),
  () => divide([2, 3, 4, 5, 10], 10),
  () => addTo(12, 99),
  () => { const a = R(10, 80) * 10, b = R(2, 9) * 10; return num(`${a} + ${b}`, a + b, [a + b + 100, a + b - 10, a + b + 10, a + b - 100], 'Addition'); },
  () => subFrom(20, 99),
  () => { const h = R(1, 9), t = R(0, 9), o = R(0, 9), n = h * 100 + t * 10 + o; return num(`${h} hundreds, ${t} tens and ${o} ones make`, n, [h * 100 + o * 10 + t, t * 100 + h * 10 + o, h * 10 + t + o, n + 100, n + 10], 'Place value'); },
  () => { const n = R(101, 989), k = pick([10, 100]); return num(`${k} more than ${n}`, n + k, [n + (k === 10 ? 100 : 10), n + 1, n - k, n + 2 * k], 'Place value'); },
  () => { const d = pick([2, 3, 4, 5]), q = R(2, 6), n = d * q; return num(`One ${['', '', 'half', 'third', 'quarter', 'fifth'][d]} of ${n}`, q, [q + 1, q - 1, n - d, q * 2, d], 'Fractions'); },
  () => { const d = pick([3, 4, 5, 6, 8]), n = R(1, d - 1); return str(`A track is cut into ${d} equal parts. You have ridden ${n}. What fraction is that?`, frac(n, d), [frac(d, n), frac(d - n, d) === frac(n, d) ? frac(n + 1, d + 1) : frac(d - n, d), frac(n, d + 1), frac(n + 1, d + 2), frac(1, d + 2)], 'Fractions'); },
  () => change(pick([5, 10]), 450, 50, pick(ITEMS)),
  () => { const a = R(2, 9) * 50, b = R(2, 9) * 50; return num(`${dollars(a)} + ${dollars(b)}`, a + b, [a + b + 100, a + b - 50, a + b + 50, a + b - 100], 'Money', dollars, 50); },
  () => { const h = R(1, 11), m = pick([0, 15, 30]), add = pick([15, 30]); const t = m + add; return str(`A race starts at ${clock(h, m)} and takes ${add} minutes. When does it end?`, clock(h + Math.floor(t / 60), t % 60), [clock(h + 1, m), clock(h, (m + 45) % 60), clock(h + 1, (t + 15) % 60), clock(h, (t + 30) % 60), clock(h + 2, t % 60)], 'Time'); },
  () => { const n = R(1, 5); return num(`How many minutes in ${n} hour${n > 1 ? 's' : ''}?`, n * 60, [n * 100, n * 30, n * 60 + 30, n * 10, n * 60 - 20], 'Time'); },
  () => { const m = R(2, 9); return num(`A jump is ${m} m long. How many centimetres is that?`, m * 100, [m * 10, m * 1000, m * 100 + 100, m + 100], 'Measurement', x => comma(x) + ' cm'); },
  () => { const a = R(2, 9), b = R(2, 9); return num(`${a} laps of a ${b * 10} m pump track is how many metres?`, a * b * 10, [a * b, a * b * 10 + 10 * a, a * b * 10 - 10 * b, (a + b) * 10], 'Measurement', x => x + ' m', 10); },
];

// ---------- Year 4 ----------
const Y4 = [
  () => times([6, 7, 8, 9], 10),
  () => times([3, 4, 6, 7, 8, 9], 10),
  () => times([6, 7, 8, 9], 9),
  () => divide([3, 4, 6, 7, 8, 9], 10),
  () => addTo(120, 890),
  () => subFrom(200, 999),
  () => { const n = R(1, 9) * 1000 + R(0, 9) * 100 + R(0, 9) * 10 + R(0, 9); const p = pick([[1000, 'thousands'], [100, 'hundreds'], [10, 'tens']]); const d = Math.floor(n / p[0]) % 10; const ds = String(n).split('').map(Number); return num(`Which digit is in the ${p[1]} place of ${comma(n)}?`, d, ds.filter(x => x !== d).concat([(d + 1) % 10, (d + 3) % 10, (d + 5) % 10]), 'Place value'); },
  () => { const n = R(12, 98) * 10 + R(1, 9), k = pick([10, 100]); const ans = Math.round(n / k) * k; if (n % k === k / 2) return num(`Round ${n + 1} to the nearest ${k}`, Math.round((n + 1) / k) * k, [ans - k, ans + 2 * k, n + 1 - ((n + 1) % 10)], 'Rounding', String, k); return num(`Round ${n} to the nearest ${k}`, ans, [ans + k, ans - k, k === 10 ? Math.round(n / 100) * 100 : Math.round(n / 10) * 10, ans + 2 * k], 'Rounding', String, k); },
  () => { const [n, d] = pick([[1, 2], [1, 3], [1, 4], [2, 3], [3, 4], [1, 5], [2, 5]]), k = pick([2, 3, 4]); return str(`Which fraction is equal to ${frac(n, d)}?`, frac(n * k, d * k), [frac(n * k + 1, d * k), frac(n * k, d * k + k), frac(n + k, d + k), frac(n * k, d * k + 1)].filter(f => { const [a, b] = f.split('/').map(Number); return a * d !== b * n && a < b + 3; }).concat([frac(d * k, n * k + 7), frac(1, d * k + 5), frac(n * k + 2, d * k + 9)]), 'Fractions'); },
  () => { const d = pick([3, 4, 5, 8, 10]), n = R(2, d - 1), q = R(2, 6); return num(`${frac(n, d)} of ${d * q}`, n * q, [q, d * q - n, n * q + q, n + q, n * q - 1], 'Fractions'); },
  () => { const a = R(1, 9), b = R(1, 9); return num(`${a / 10} + ${b / 10}`, (a + b) / 10, [a + b, (a + b) / 100, (a + b + 1) / 10, (a + b - 1) / 10], 'Decimals', dec, 0.1); },
  () => { const n = R(1, 9); return str(`Which decimal is the same as ${n}/10?`, '0.' + n, [n + '.0', '0.0' + n, '1.' + n, n + '.10'], 'Decimals'); },
  () => change(pick([20, 50]), 1900, 5, pick(ITEMS)),
  () => { const c = R(3, 9) * 50 + 25, n = R(2, 4); return num(`${n} tear-offs at ${dollars(c)} each cost`, c * n, [c * n + 100, c * n - 50, c * (n + 1), c * n + 25, c + n * 100], 'Money', dollars, 25); },
  () => { const h = R(1, 10), m = pick([10, 20, 40, 45, 50]), add = pick([25, 35, 40, 50]); const t = m + add; return str(`Practice starts at ${clock(h, m)} and runs for ${add} minutes. When does it finish?`, clock(h + Math.floor(t / 60), t % 60), [clock(h + 1, m), clock(h + Math.floor(t / 60), (t + 10) % 60), clock(h + Math.floor(t / 60) + 1, t % 60), clock(h, t % 60), clock(h + Math.floor(t / 60), (t + 50) % 60)], 'Time'); },
  () => { const k = R(2, 9), h = pick([0, 250, 500, 750]); const km = k + h / 1000; return num(`A trail is ${dec(km)} km long. How many metres is that?`, k * 1000 + h, [k * 100 + h / 10, k * 1000 + h / 10, k * 1000 + h + 1000, k * 10000 + h, k * 1000 + h + 500], 'Measurement', x => comma(x) + ' m', 250); },
  () => { const a = R(4, 12), b = R(3, 9); return num(`A pit bay is ${a} m long and ${b} m wide. What is its perimeter?`, 2 * (a + b), [a + b, a * b, 2 * (a + b) + 2, 2 * a + b, 2 * (a + b) - 2].filter(x => x !== 2 * (a + b)), 'Measurement', x => x + ' m', 2); },
];

// ---------- Year 5 ----------
const pct = () => pick([[10, 10], [25, 4], [50, 2], [20, 5]]);
const Y5 = [
  () => times([6, 7, 8, 9, 11, 12], 12),
  () => divide([6, 7, 8, 9, 12], 12),
  () => { const a = R(12, 49), b = R(3, 9); return num(`${a} × ${b}`, a * b, [a * b + b, a * b - b, a * b + 10, a * (b + 1), a * b - 10], 'Multiplication'); },
  () => { const a = R(11, 98) / 10, b = R(11, 98) / 10; return num(`${dec(a)} + ${dec(b)}`, a + b, [a + b + 1, a + b - 0.1, a + b + 0.1, a + b - 1, r2(a + b) * 10], 'Decimals', dec, 0.1); },
  () => { const a = R(31, 98) / 10, b = R(11, Math.round(a * 10) - 5) / 10; return num(`${dec(a)} − ${dec(b)}`, a - b, [a - b + 1, a - b + 0.1, a - b - 0.1, a + b], 'Decimals', dec, 0.1); },
  () => { const a = R(12, 98) / 10; return num(`${dec(a)} × 10`, a * 10, [a * 100, a, r2(a + 10), a * 10 + 10], 'Decimals', dec, 1); },
  () => { const [p, d] = pct(), q = R(2, 12) * (d === 4 ? 1 : 2), n = q * d; return num(`${p}% of ${n}`, q, [n - p > 0 ? n - p : q + 3, q * 2, q + d, Math.round(q / 2) || q + 5, q + 1], 'Percentages'); },
  () => { const [p, f] = pick([[50, '1/2'], [25, '1/4'], [10, '1/10'], [75, '3/4'], [20, '1/5']]); return str(`${p}% is the same as which fraction?`, f, ['1/2', '1/4', '1/10', '3/4', '1/5', '1/3'].filter(x => x !== f).sort(() => Math.random() - 0.5), 'Percentages'); },
  () => { const d = pick([5, 6, 8, 10, 12]), a = R(1, d - 2), b = R(1, d - 1 - a); return str(`${frac(a, d)} + ${frac(b, d)}`, frac(a + b, d), [frac(a + b, 2 * d), frac(a + b + 1, d), frac(a * b, d) === frac(a + b, d) ? frac(a + b + 2, d) : frac(a * b, d), frac(a + b, d + 1), frac(a + b + 2, 2 * d + 1), frac(a + b + 1, d + 3), frac(1, d + 7)], 'Fractions'); },
  () => { const a = R(2, 9), b = R(2, 6), c = R(2, 6); return num(`${a} + ${b} × ${c}`, a + b * c, [(a + b) * c, a * b + c, a + b + c, a + b * c + c], 'Order of operations'); },
  () => { const b = R(2, 6), c = R(2, 6), a = b * c + R(2, 12); return num(`${a} − ${b} × ${c}`, a - b * c, [(a - b) * c, a - b - c > 0 ? a - b - c : a, a - b * c + b, a - b * c + 1], 'Order of operations'); },
  () => { const s = R(3, 12) * 5, t = R(2, 5); return num(`A trail bike covers ${s * t} km in ${t} hours. What is its speed?`, s, [s * t, s + t, s + 5, s - 5, s * 2], 'Speed', x => x + ' km/h', 5); },
  () => { const s = R(4, 15), t = R(3, 9); return num(`You ride ${s * t} m in ${t} seconds. How many metres each second?`, s, [s + 1, s - 1, s * t - t, s + t, t], 'Speed', x => x + ' m/s'); },
  () => { const a = R(4, 12), b = R(3, 9); return num(`A landing ramp is ${a} m by ${b} m. What is its area?`, a * b, [2 * (a + b), a + b, a * b + a, a * b - b, a * b + 10].filter(x => x !== a * b), 'Measurement', x => x + ' m²'); },
  () => { const [p, d] = pick([[10, 10], [50, 2], [25, 4]]), price = R(2, 9) * 20; const off = price / d; return num(`A $${price} helmet is ${p}% off. What is the sale price?`, price - off, [off, price - p > 0 ? price - p : price + 10, price - off + 10, price + off, price - off - 5], 'Money', x => '$' + dec(x), 5); },
  () => change(pick([50, 100]), 4500, 5, pick(ITEMS)),
  () => { const n = R(2, 9) * 1000 + R(1, 9) * 100 + R(1, 9) * 10 + R(0, 9); const ans = Math.round(n / 1000) * 1000; if (n % 1000 === 500) return times([7, 8], 12); return num(`Round ${comma(n)} to the nearest thousand`, ans, [ans + 1000, ans - 1000, Math.round(n / 100) * 100, ans + 2000], 'Rounding', comma, 1000); },
  () => { const m = R(1, 4), s = R(5, 55); return num(`A lap takes ${m} min ${s} s. How many seconds is that?`, m * 60 + s, [m * 100 + s, m * 60 + s + 60, m * 60 + s - 10, m + s, m * 60 + s + 10], 'Time', x => x + ' s'); },
];

// ---------- Year 6 ----------
const Y6 = [
  () => { const a = R(2, 9), b = R(2, 9), c = R(2, 6); return num(`(${a} + ${b}) × ${c}`, (a + b) * c, [a + b * c, a * c + b, a + b + c, (a + b) * c + c, (a + b) * (c + 1)], 'Order of operations'); },
  () => { const c = R(2, 6), q = R(2, 9), a = R(1, c * q - 1), b = c * q - a, d = R(2, 9); return num(`${d} + (${a} + ${b}) ÷ ${c}`, d + q, [d + q + 1, q, r2((d + a + b) / c) === d + q ? d + q + 3 : Math.round((d + a + b) / c), d + q + c, d + q - 1], 'Order of operations'); },
  () => { const a = R(3, 9), b = R(2, 5), c = R(2, 9); return num(`${a} × ${b} − ${c} + ${a}²`, a * b - c + a * a, [a * b - c + 2 * a, a * (b - c) + a * a > 0 ? a * b - c + a * a + a : a * a, a * b + c + a * a, a * b - c + a * a - 1], 'Order of operations'); },
  () => { const p = pick([5, 10, 15, 20, 25, 30, 40, 75]), n = R(2, 12) * 20; return num(`${p}% of ${n}`, n * p / 100, [n * p / 100 + n / 20, n - p > 0 ? n - p : n, n * p / 1000, n * (100 - p) / 100, n * p / 100 + 2], 'Percentages', dec); },
  () => { const p = pick([10, 20, 25, 30, 40]), price = R(3, 12) * 20; const ans = price * (100 - p) / 100; return num(`A $${price} set of tyres is ${p}% off. What do you pay?`, ans, [price * p / 100, price - p, ans + 10, ans - 10, price + price * p / 100], 'Percentages', x => '$' + dec(x), 5); },
  () => { const s = R(2, 19), n = R(11, 19); return num(`You got ${s} out of 20 gate starts right. What percentage is that?`, s * 5, [s, s * 5 + 5, 100 - s * 5, s * 2, s * 5 - 5].filter(x => x !== s * 5), 'Percentages', x => x + '%', 5); },
  () => { const a = R(12, 98) / 10, b = R(2, 9); return num(`${dec(a)} × ${b}`, a * b, [a * b * 10, a * b + b / 10, a * b - 1, a * b + 1, r2(a * b / 10)], 'Decimals', dec, 0.1); },
  () => { const a = R(101, 989) / 100, k = pick([10, 100]); return num(`${dec(a)} × ${k}`, a * k, [a * (k === 10 ? 100 : 10), a, a * k * 10, r2(a + k)], 'Decimals', dec, 1); },
  () => { const b = R(2, 9), q = R(12, 98) / 10; return num(`${dec(r2(q * b))} ÷ ${b}`, q, [q * 10, r2(q / 10), q + 1, q + 0.1, q - 0.1], 'Decimals', dec, 0.1); },
  () => { const [d1, d2] = pick([[2, 4], [2, 6], [3, 6], [2, 8], [4, 8], [5, 10], [2, 10], [3, 9], [3, 12], [4, 12]]); const k = d2 / d1, a = R(1, d1 - 1), b = R(1, d2 - a * k - 1 > 0 ? d2 - a * k - 1 : 1); const n = a * k + b; return str(`${frac(a, d1)} + ${frac(b, d2)}`, frac(n, d2), [frac(a + b, d1 + d2), frac(a + b, d2) === frac(n, d2) ? frac(n + 2, d2) : frac(a + b, d2), frac(n + 1, d2), frac(n, d1 + d2), frac(n + 2, d2 + 1)], 'Fractions'); },
  () => { const d = pick([3, 4, 5, 6, 8]), n = R(2, d - 1), q = R(3, 12); return num(`${frac(n, d)} of ${d * q} litres of fuel`, n * q, [q, d * q - n * q === n * q ? q + 1 : d * q - n * q, n * q + q, n * q - q > 0 ? n * q - q + 1 : n * q + 2, n + q], 'Fractions', x => x + ' L'); },
  () => { const s = R(4, 14) * 5, t = pick([0.5, 1.5, 2, 2.5, 3, 4]); return num(`At ${s} km/h, how far do you ride in ${dec(t)} hours?`, s * t, [s + t, r2(s / t), s * t + s, s * t - 5, s * t + 10], 'Speed', x => dec(x) + ' km', 5); },
  () => { const s = R(3, 12) * 10, t = R(2, 6); return num(`A track is ${s * t} km of desert. At ${s} km/h, how many hours will it take?`, t, [t + 1, t - 1, t * 2, t + 0.5, s / 10], 'Speed', x => dec(x) + ' h'); },
  () => { const s = R(6, 20), t = R(5, 12); return num(`A rider clears a ${s * t} m straight in ${t} s. What is the average speed?`, s, [s + 2, s - 1, s * 2, s + t, t], 'Speed', x => x + ' m/s'); },
  () => { const f = R(10, 16), r = R(40, 52); const k = pick([2, 3, 4]); return num(`Sprockets are in the ratio 1 : ${k}. The front has ${f} teeth. How many teeth on the rear?`, f * k, [f + k, f * k + f, f * (k - 1) === f * k ? f : f * k - k, f * k + 2, f * (k + 1) + 1], 'Ratio'); },
  () => { const n = pick([3, 4, 5]); const base = R(40, 70); const ts = Array.from({ length: n }, () => base + R(-6, 6)); const sum = ts.reduce((a, b) => a + b, 0); const adj = (n - sum % n) % n; ts[0] += adj; const mean = (sum + adj) / n; return num(`Lap times: ${ts.join(' s, ')} s. What is the average lap?`, mean, [mean + 1, mean - 1, mean + 2, Math.max(...ts), Math.min(...ts)], 'Averages', x => x + ' s'); },
  () => { const a = R(11, 25); return num(`${a}²`, a * a, [a * 2, a * a + a, a * a - a, a * a + 10, (a + 1) * (a + 1)], 'Number facts'); },
  () => change(100, 8900, 5, pick(ITEMS)),
  () => { const a = R(13, 39), b = R(11, 19); return num(`${a} × ${b}`, a * b, [a * b + a, a * b - b, a * b + 10, a * b - 10, a * b + b], 'Multiplication'); },
];

const BANK = { 2: Y2, 3: Y3, 4: Y4, 5: Y5, 6: Y6 };
export const YEARS = [2, 3, 4, 5, 6];
let last = '';
export function makeQuestion(year) {
  year = Math.min(6, Math.max(2, Math.round(+year) || 4));
  // mostly the rider's own year, sometimes a confidence builder from the year below
  const bank = (year > 2 && Math.random() < 0.15) ? BANK[year - 1] : BANK[year];
  for (let i = 0; i < 8; i++) {
    const q = pick(bank)();
    if (q && q.choices.length >= 3 && q.answerIndex >= 0 && q.prompt !== last) { last = q.prompt; return q; }
  }
  return num('6 × 7', 42, [48, 36, 49], 'Times tables');
}
export function generatorsFor(year) { return BANK[year]; }
