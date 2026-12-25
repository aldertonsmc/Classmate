// node tools/shell/questions-test.mjs : generates 3,000 questions per year from every generator and checks them
// for sums, level (Australian Curriculum v9 limits per year), reading length, money sense, plurals and working lines.
import { generatorsFor, makeQuestion, timeLimit, YEARS, PRICES, MAX_PROMPT, quickQuestion, QUICK_KEYS, nearMiss, aAn, largestDecimal } from '../../js/questions.js';
// A working must teach the way: it fails when it is only the question's own numbers and the answer in one equation,
// with no new step (a number met on the way), no second equation and no word of explanation.
function lazyWorking(q) { const P = q.prompt, ans = q.choices[q.answerIndex], w = q.working;
  const known = new Set((P + ' ' + ans).match(/\d+(?:\.\d+)?/g) || []);
  const fresh = (w.match(/\d+(?:\.\d+)?/g) || []).some(n => !known.has(n));
  const words = (w.match(/[A-Za-z]{3,}/g) || []).filter(x => !new RegExp('\\b' + x + '\\b', 'i').test(P + ' ' + ans));
  return !fresh && !words.length && (w.match(/=/g) || []).length <= 1; }
let bad = 0; const topics = {}, longest = {}, secs = {};
const fail = (y, q, why) => { if (bad++ < 25) console.log(`FAIL year ${y}: ${why}\n   `, JSON.stringify(q)); };
const cash = s => { const m = /^\$(\d+(?:\.\d\d)?)$/.exec(s); if (m) return Math.round(m[1] * 100); const c = /^(\d+)c$/.exec(s); return c ? +c[1] : null; };
const TABLES = { 3: [2, 3, 4, 5, 10], 4: [2, 3, 4, 5, 6, 7, 8, 9, 10] };
function check(y, q, gen = true) {
  if (!q || typeof q.prompt !== 'string' || !q.prompt.trim()) return fail(y, q, 'no prompt');
  if (!Array.isArray(q.choices) || q.choices.length !== 4) return fail(y, q, 'needs exactly 4 choices');
  if (!(q.answerIndex >= 0 && q.answerIndex < q.choices.length)) return fail(y, q, 'bad answerIndex');
  if (new Set(q.choices).size !== q.choices.length) return fail(y, q, 'duplicate choices');
  if (!q.topic) return fail(y, q, 'no topic');
  const P = q.prompt, ans = q.choices[q.answerIndex];
  for (const c of q.choices) {
    if (typeof c !== 'string' || !c.trim()) return fail(y, q, 'choice not a string');
    if (/NaN|undefined|Infinity|null|-\d|e[+-]\d/.test(c)) return fail(y, q, 'silly value ' + c);
    if (/\.\d{4,}/.test(c)) return fail(y, q, 'too many decimals ' + c);
    if (/^\d+\/0$|^0\/\d+$/.test(c)) return fail(y, q, 'silly fraction ' + c);
    if (/^\d+:\d\d$/.test(c)) { const [h, m] = c.split(':').map(Number); if (h < 1 || h > 23 || m > 59 || (h > 12 && y < 5)) return fail(y, q, 'silly time ' + c); }
  }
  if (/NaN|undefined|Infinity|-\d/.test(P)) return fail(y, q, 'silly prompt');
  // --- working: one line for every question, shown after a wrong answer ---
  if (typeof q.working !== 'string' || q.working.length < 5 || q.working.length > 80 || /\n|NaN|undefined|Infinity|\.\d{4,}/.test(q.working)) return fail(y, q, 'bad working line: ' + q.working);
  if (lazyWorking(q)) return fail(y, q, 'working only repeats the question and the answer: ' + q.working);
  // --- reading load and the clock ---
  if (P.length > MAX_PROMPT[y]) return fail(y, q, `prompt is ${P.length} characters, cap for the year is ${MAX_PROMPT[y]}`);
  if (y === 2 && P.split(/\s+/).some(w => w.replace(/[^a-z]/gi, '').length > 9)) return fail(y, q, 'a word too long for Year 2');
  const s = timeLimit(q, y); if (!(s >= 10 && s <= 35) || s < { 2: 15, 3: 14, 4: 12, 5: 11, 6: 10 }[y] + Math.ceil(P.length / 12)) return fail(y, q, 'time limit ' + s);
  // --- plurals and number style ---
  if (/\b1 (tens|ones|hundreds|hours|minutes|groups|laps|litres|coins|tenths|seconds)\b/.test(P + ' ' + q.working)) return fail(y, q, 'plural after 1');
  if (/\b([2-9]|\d\d+) (ten|one|hundred|hour|minute|group|lap|litre|coin|second)\b/.test(P)) return fail(y, q, 'singular after a number above 1');
  if ([P, ...q.choices].some(t => /\d[ ,]\d{3}\b/.test(t))) return fail(y, q, 'thousands separator (the bank writes 1245, never 1 245)');
  // --- level: nothing above the year ---
  const nums = (P.match(/\d+(?:\.\d+)?/g) || []).map(Number);
  if (y === 2) {
    if (/[×÷%²]/.test(P)) return fail(y, q, 'Year 2 has no ×, ÷, % or squares');
    if (/\d\.\d|\//.test(P + ans)) return fail(y, q, 'Year 2 has no decimals or written fractions');
    if (q.topic !== 'Place value' && nums.some(n => n > 100)) return fail(y, q, 'Year 2 number above 100');
    if (nums.some(n => n > 999)) return fail(y, q, 'Year 2 number above 999');
    const g = /^(\d+) groups of (\d+)$/.exec(P); if (g && (+g[1] > 5 || ![2, 5, 10].includes(+g[2]))) return fail(y, q, 'Year 2 groups are up to 5 lots of 2, 5 or 10');
    const qt = /^One quarter of (\d+)$/.exec(P); if (qt && (![4, 8, 12].includes(+qt[1]) || !q.pic)) return fail(y, q, 'Year 2 quarter needs 4, 8 or 12 and a picture');
    const cn = /coins make (\S+)\?/.exec(P); if (cn && cash(cn[1]) > 200) return fail(y, q, 'Year 2 coin questions go up to $2');
  }
  // round 5 rules: Year 3 does not add fractions or take tenths of a quantity, and its change is in whole dollars; Year 6 has no one-step facts
  if (y === 3 && /\d\/\d+ [+−]|[+−] \?? ?=? ?1 whole|tenth of/i.test(P)) return fail(y, q, 'Year 3 fraction addition or tenths of a quantity (Year 4)');
  if (y === 3 && /change/i.test(P) && /\$\d+\.\d\d\./.test(P)) return fail(y, q, 'Year 3 change is from whole dollars');
  if (y === 3) { const uf = /^One (\w+) of (\d+)$/.exec(P); if (uf && (uf[1] === 'tenth' || +uf[2] > 25)) return fail(y, q, 'Year 3 unit fractions are of small collections'); }
  if (y === 6 && gen) { if (/^\d+ [+−×÷] \d+$/.test(P)) return fail(y, q, 'Year 6 one-step whole number fact');
    if (/^\(\d \+ \d\) × \d$/.test(P)) return fail(y, q, 'Year 6 order of operations needs three steps');
    if (q.topic === 'Order of operations' && (P.match(/[+−×÷]/g) || []).length < 3) return fail(y, q, 'Year 6 order of operations needs three steps');
    if (/triangle/i.test(P)) return fail(y, q, 'triangle area is not in the Year 6 summary the bank was built from'); }
  if (/tyres? .*(altogether|to share)/i.test(P)) return fail(y, q, 'pressures do not add');
  if (y <= 3 && /%|²|\d\.\d(?!\d)/.test(P.replace(/\$\d+\.\d\d/g, ''))) return fail(y, q, 'decimals or percentages below Year 4');
  if (y <= 4 && /%|²/.test(P)) return fail(y, q, 'percentages or squares below Year 5');
  if (y <= 5 && /²(?! )|°C|\(/.test(P.replace(/m²/g, ''))) return fail(y, q, 'squares, integers or brackets below Year 6');
  if (/km\/h|m\/s|ratio|average|\bmean\b/i.test(P)) return fail(y, q, 'speed, ratio and averages are Year 7 and above');
  if (nums.some(n => n >= 10000)) return fail(y, q, 'number of 10 000 or more');
  const mul = /^(\d+) × (\d+)$/.exec(P);
  if (mul && ![+mul[1], +mul[2]].some(n => n === 10 || n === 100)) { const a = +mul[1], b = +mul[2], lo = Math.min(a, b), hi = Math.max(a, b), tens = n => n % 10 === 0;
    if (y === 3 && !(lo <= 10 && hi <= 10 && (TABLES[3].includes(a) || TABLES[3].includes(b)))) return fail(y, q, 'Year 3 facts are the 2, 3, 4, 5 and 10 tables');
    if (y === 4 && !((lo <= 10 && hi <= 10) || hi === 10 || hi === 100 || (lo <= 9 && tens(hi) && hi <= 90))) return fail(y, q, 'Year 4 facts stop at 10 × 10 (or a multiple of ten)');
    if (y >= 5 && !(lo <= 10 || (tens(a) && tens(b)))) return fail(y, q, 'no two-digit by two-digit mental multiplication');
    if (y >= 5 && lo > 6 && hi > 10 && !tens(hi)) return fail(y, q, 'two-digit times a big digit is not a gate sum');
    if (hi > 10 && lo > 1 && !tens(hi) && hi !== 100 && !q.slow && y >= 5) return fail(y, q, 'two-step sum without the longer clock'); }
  if (/^\d+(\.\d+)? × \d+(\.\d+)?$/.test(P) && /\./.test(P) && !/ × 100?0?$/.test(P)) return fail(y, q, 'decimal times a digit is above Year 6');
  // --- money: real prices, the right verb, change that makes sense ---
  const cost = /^(.+?) (costs?) (\$[\d.]+)\. You pay \$(\d+)\./.exec(P);
  if (/change/i.test(P) && !cost) return fail(y, q, 'change question not in the standard form');
  if (cost) {
    const row = PRICES.find(r => r[0] === cost[1]); if (!row) return fail(y, q, 'item is not in the price table');
    if ((cost[2] === 'cost') !== !!row[1]) return fail(y, q, `"${cost[1]} ${cost[2]}" is the wrong plural`);
    const c = cash(cost[3]), paid = +cost[4] * 100;
    if (c < row[2] * 100 || c > row[3] * 100) return fail(y, q, 'price outside the table range');
    if (![5, 10, 20, 50, 100].includes(+cost[4]) || paid <= c || [5, 10, 20, 50, 100].find(n => n * 100 > c) * 100 !== paid) return fail(y, q, 'pay-with note is not the next note up');
    if (y === 2 && (c % 100 || paid > 1000)) return fail(y, q, 'Year 2 change is whole dollars from $5 or $10');
    if (y === 3 && c % 50) return fail(y, q, 'Year 3 prices are to 50c');
    for (const ch of q.choices) { const v = cash(ch); if (v == null) return fail(y, q, 'change choice is not money: ' + ch); if (v >= paid || v <= 0) return fail(y, q, `absurd change ${ch}: more than was paid, or nothing`); }
    if (cash(ans) !== paid - c) return fail(y, q, 'wrong change');
    const style = q.choices.map(ch => /\.\d\d$/.test(ch)); if (new Set(style).size > 1) return fail(y, q, 'mixed money styles in the choices');
  }
  // --- distractors: plausible, never absurd ---
  const plain = q.choices.map(c => /^[^\d−]*(\d+(?:\.\d+)?)[^\d:/]*$/.exec(c)).map(m => m ? +m[1] : null);
  if (plain.every(v => v != null) && !/^(Which|What time)/.test(P)) { const a = plain[q.answerIndex];
    for (const v of plain) { if (a > 0 && v === 0) return fail(y, q, 'zero as a wrong answer'); if (v > a * 10 + 10) return fail(y, q, 'wrong answer more than ten times too big: ' + v); if (a >= 10 && v < a / 10) return fail(y, q, 'wrong answer less than a tenth of the right one: ' + v); } }
  if (/% off/.test(P)) { const price = +/\$(\d+)/.exec(P)[1]; for (const ch of q.choices) if (cash(ch) >= price * 100) return fail(y, q, 'sale price at or above the full price'); }
  // fractions: no two choices of equal value
  const fr = q.choices.map(c => /^(\d+)\/(\d+)$/.exec(c)).filter(Boolean).map(m => m[1] / m[2]);
  if (fr.length === q.choices.length && new Set(fr.map(v => v.toFixed(6))).size !== fr.length) return fail(y, q, 'two fractions with the same value');
  // independent arithmetic check for plain sums
  const m = /^(\d+(?:\.\d+)?) ([+−×÷]) (\d+(?:\.\d+)?)$/.exec(P);
  if (m) {
    const a = +m[1], b = +m[3]; const v = { '+': a + b, '−': a - b, '×': a * b, '÷': a / b }[m[2]];
    if (Math.abs(parseFloat(ans) - v) > 1e-6) return fail(y, q, 'wrong answer, expected ' + v);
    if (q.choices.filter(c => Math.abs(parseFloat(c) - v) < 1e-6).length !== 1) return fail(y, q, 'not exactly one right answer');
    if (y === 2 && v > 100) return fail(y, q, 'Year 2 sum above 100');
    if (y === 3 && /[+−]/.test(m[2]) && Math.max(a, b, v) > 999) return fail(y, q, 'Year 3 sum above 999');
  }
  (topics[y] ||= {})[q.topic] = (topics[y][q.topic] || 0) + 1; longest[y] = Math.max(longest[y] || 0, P.length); (secs[y] ||= []).push(s);
}
let n = 0;
for (const y of YEARS) {
  const gens = generatorsFor(y);
  for (let i = 0; i < 3000; i++) { let q; try { q = gens[i % gens.length](); } catch (e) { fail(y, null, 'threw ' + e.message + ' in generator ' + (i % gens.length)); continue; } check(y, q); n++; }
  // what a rider actually meets: 1,500 gate questions. No kind of question (numbers aside) more than 10% of the time (18% for bare sums), none twice running;
  // Year 6: no topic above 22%, and nothing borrowed from Year 5.
  const stems = {}, tp = {}; let prev = ''; const N = 1500, own = new Set();
  if (y === 6) for (let i = 0; i < 4000; i++) own.add(gens[i % gens.length]().prompt.replace(/\d+/g, '#'));
  for (let i = 0; i < N; i++) { const q = makeQuestion(y); if (q.seconds !== timeLimit(q, y) || q.year !== y) fail(y, q, 'makeQuestion did not set seconds and year'); check(y, q, false); n++;
    const st = q.prompt.replace(/\d+/g, '#'); stems[st] = (stems[st] || 0) + 1; tp[q.topic] = (tp[q.topic] || 0) + 1; if (st === prev) fail(y, q, 'same kind of question twice running'); prev = st;
    if (y === 6 && !own.has(st)) fail(y, q, 'Year 6 was given a question from outside its own list'); }
  for (const [st, c] of Object.entries(stems)) if (c / N > (/^# [+−×÷] #$/.test(st) ? 0.18 : 0.1)) fail(y, { prompt: st }, `one kind of question is ${Math.round(c / N * 100)}% of the gate questions`);
  if (y === 6) for (const [t, c] of Object.entries(tp)) if (c / N > 0.22) fail(y, { prompt: t }, `Year 6 topic ${t} is ${Math.round(c / N * 100)}% of questions`);
  if (y === 6 && Object.keys(tp).length < 9) fail(y, { prompt: Object.keys(tp).join() }, 'Year 6 needs at least 9 topics');
}
for (const y of YEARS) console.log(`Year ${y}: longest prompt ${longest[y]}, clock ${Math.min(...secs[y])} to ${Math.max(...secs[y])} s |`, Object.entries(topics[y] || {}).map(([k, v]) => `${k} ${v}`).join(', '));
console.log(bad ? `\n${bad} FAILURES in ${n}` : `\nAll ${n} questions passed`);
if (bad) process.exitCode = 1;

// ---------- quick questions (asked mid-race for nitro): one step, three choices, at the year's level ----------
// Each prompt is worked out again here, from the text alone, and compared with the answer the game holds.
const solve = P => { let m;
  if ((m = /^([\d.]+) ([+−×÷]) ([\d.]+) = \?$/.exec(P))) { const a = +m[1], b = +m[3]; return { op: m[2], a, b, v: m[2] === '+' ? a + b : m[2] === '−' ? a - b : m[2] === '×' ? a * b : a / b }; }
  if ((m = /^(\d+) \+ \? = (\d+)$/.exec(P))) return { op: 'bond', a: +m[1], b: +m[2], v: m[2] - m[1] };
  if ((m = /^Double (\d+)\?$/.exec(P))) return { op: 'double', a: +m[1], v: 2 * m[1] };
  if ((m = /^Half of (\d+)\?$/.exec(P))) return { op: 'half', a: +m[1], v: m[1] / 2 };
  if ((m = /^(\d+)² = \?$/.exec(P))) return { op: 'sq', a: +m[1], b: +m[1], v: m[1] * m[1] };
  if ((m = /^(\d+)% of (\d+)\?$/.exec(P))) return { op: 'pct', a: +m[1], b: +m[2], v: m[1] * m[2] / 100 };
  if ((m = /^1\/(\d+) of (\d+)\?$/.exec(P))) return { op: 'frac', a: +m[1], b: +m[2], v: m[2] / m[1] };
  return null; };
let qbad = 0; const qfail = (y, q, why) => { bad++; if (qbad++ < 25) console.log(`FAIL quick year ${y}: ${why}\n   `, JSON.stringify(q)); };
const qkeys = {};
for (const y of YEARS) {
  const slot = [0, 0, 0];
  for (let i = 0; i < 4000; i++) {
    const q = quickQuestion(y), P = q.prompt; (qkeys[y] ||= new Set()).add(q.key);
    if (!Array.isArray(q.choices) || q.choices.length !== 3 || new Set(q.choices).size !== 3) { qfail(y, q, 'needs three different choices'); continue; }
    if (q.choices.some(c => typeof c !== 'string' || !/^\d+(\.\d{1,2})?$/.test(c))) { qfail(y, q, 'choice is not a plain number'); continue; }
    if (q.choices.some((c, k) => k && +c <= +q.choices[k - 1])) { qfail(y, q, 'choices not in order'); continue; }
    if (P.length > 14) { qfail(y, q, 'prompt longer than 14 characters'); continue; }
    const s = solve(P); if (!s) { qfail(y, q, 'prompt form not recognised'); continue; }
    if (Math.abs(s.v - +q.choices[q.answerIndex]) > 1e-9 || Math.abs(s.v - q.value) > 1e-9) { qfail(y, q, 'wrong answer, should be ' + s.v); continue; }
    if (lazyWorking(q)) { qfail(y, q, 'working only repeats the sum: ' + q.working); continue; }
    slot[q.answerIndex]++;
    if (!q.topic || !q.key || !q.key.startsWith(y + ':') || typeof q.working !== 'string' || q.working.length < 5 || q.working.length > 60 || /NaN|undefined/.test(q.working)) { qfail(y, q, 'topic, key or working'); continue; }
    if (!Number.isInteger(s.v) && y < 5) { qfail(y, q, 'decimal answer below Year 5'); continue; }
    // level: floors and ceilings per year
    if (y === 2 && (/[×÷%²\/]/.test(P) || s.v > 100 || s.a > 99)) qfail(y, q, 'above Year 2');
    if (y === 3 && s.op === '×' && (![2, 3, 4, 5, 10].some(t => t === s.a || t === s.b) || Math.max(s.a, s.b) > 10 || Math.min(s.a, s.b) < 2)) qfail(y, q, 'Year 3 tables are 2, 3, 4, 5, 10');
    if (y === 3 && /[÷%²]|\d\/\d/.test(P)) qfail(y, q, 'above Year 3');
    if (y >= 4 && (s.op === '×' || s.op === '÷') && Number.isInteger(s.a) && Math.min(s.a, s.b) <= 2) qfail(y, q, 'a fact with 1 or 2 is below the floor from Year 4');
    if (y === 4 && s.op === '×' && Math.max(s.a, s.b) <= 10 && (s.a === 10 || s.b === 10)) qfail(y, q, 'times ten of a single digit is below Year 4');
    if (y === 4 && (/[%²]|\d\/\d|\d\.\d/.test(P) || (s.op === "×" && Math.min(s.a, s.b) > 9 && ![10, 100].includes(s.b)))) qfail(y, q, "above Year 4");
    if (y >= 5 && (s.op === '×' || s.op === '÷') && Number.isInteger(s.a) && s.op === '×' && Math.min(s.a, s.b) < 4) qfail(y, q, 'too easy for Year 5 and 6');
    if (y === 5 && /[%]|\d\/\d/.test(P)) qfail(y, q, 'above Year 5');
    if ((s.op === '×') && Number.isInteger(s.a) && Math.max(s.a, s.b) > 12 && ![10, 100].includes(s.b)) qfail(y, q, 'beyond the twelve times table');
  }
  // the gates stand smallest to largest: the right one must be the first, the middle and the last about a third of the time each
  { const pc = slot.map(c => c / 4000 * 100); console.log(`quick year ${y}: right answer in gate 1 / 2 / 3: ${pc.map(p => p.toFixed(0) + '%').join(' / ')}`);
    pc.forEach((p, k) => { if (p < 25 || p > 42) { bad++; console.log(`FAIL quick year ${y}: gate ${k + 1} holds the right answer ${p.toFixed(1)}% of the time (wanted 25 to 42%)`); } }); }
  if (qkeys[y].size !== QUICK_KEYS[y].length) { bad++; console.log(`FAIL quick year ${y}: only ${qkeys[y].size} of ${QUICK_KEYS[y].length} kinds came up`); }
}
// adaptive: a kind the rider is slow and wrong on comes up at least twice as often as one they have nailed, and never from another year
{ const rec = { '4:x7': { n: 6, acc: 0.2, ms: 3800 }, '4:x3': { n: 6, acc: 1, ms: 900 } }; let weak = 0, strong = 0;
  for (let i = 0; i < 6000; i++) { const q = quickQuestion(4, rec); if (q.key === '4:x7') weak++; if (q.key === '4:x3') strong++; if (!q.key.startsWith('4:')) bad++; }
  if (!(weak > strong * 2)) { bad++; console.log(`FAIL adaptive: weak kind ${weak}, strong kind ${strong}`); } else console.log(`quick questions: adaptive OK (weak kind ${weak}, nailed kind ${strong} of 6000)`); }
// "So close" only for near misses
{ const t = [['15', '12', false], ['13', '12', true], ['91.0', '0.91', false], ['0.9', '0.91', true], ['3/4', '1/2', false], ['56', '54', true], ['63', '56', false], ['$3.50', '$3.40', true]];
  for (const [a, b, want] of t) if (nearMiss(a, b) !== want) { bad++; console.log(`FAIL nearMiss(${a}, ${b}) should be ${want}`); } }
// the start gate never drops below the floor from Year 4 ("4 × 2")
for (const y of [4, 5, 6]) for (let i = 0; i < 4000; i++) { const q = makeQuestion(y, { 'Times tables': { right: 0, total: 5 } }); const m = /^(\d+) [×÷] (\d+)$/.exec(q.prompt); if (m && Math.min(+m[1], +m[2]) <= 2) { bad++; if (qbad++ < 25) console.log('FAIL floor at the gate, year ' + y, q.prompt); } }
console.log(bad ? `\n${bad} problem(s) after the quick-question checks` : 'quick questions: 4,000 per year checked, all sound');
if (bad) process.exitCode = 1;

// ---------- round 8: where the right answer sits, the Year 5 decimals, a / an ----------
// Start gate: four choices. As shown (shuffled) each place holds the answer 20 to 30% of the time; by size (smallest to largest,
// for questions whose choices are all plain numbers) each rank holds it 16 to 34% of the time, so "pick a middle number" does not pay.
for (const y of YEARS) { const N = 6000, shown = [0, 0, 0, 0], rank = [0, 0, 0, 0]; let nr = 0;
  for (let i = 0; i < N; i++) { const q = makeQuestion(y); shown[q.answerIndex]++;
    const v = q.choices.map(c => /^[^\d−]*(\d+(?:\.\d+)?)[^\d:/]*$/.exec(c)).map(m => m ? +m[1] : null); if (v.some(x => x == null)) continue; nr++; rank[v.filter(x => x < v[q.answerIndex]).length]++; }
  const sp = shown.map(c => c / N * 100), rp = rank.map(c => c / nr * 100);
  console.log(`start gate year ${y}: shown place ${sp.map(p => p.toFixed(0) + '%').join(' / ')}, rank by size ${rp.map(p => p.toFixed(0) + '%').join(' / ')}`);
  sp.forEach((p, k) => { if (p < 20 || p > 30) { bad++; console.log(`FAIL start gate year ${y}: place ${k + 1} holds the answer ${p.toFixed(1)}%`); } });
  rp.forEach((p, k) => { if (p < 16 || p > 34) { bad++; console.log(`FAIL start gate year ${y}: size rank ${k + 1} holds the answer ${p.toFixed(1)}%`); } }); }
// Year 5 "Which is the largest?": the largest is the longest number about as often as the shortest, and is truly the largest
{ let shortest = 0, longest = 0, N = 3000;
  for (let i = 0; i < N; i++) { const q = largestDecimal(), a = q.choices[q.answerIndex], L = q.choices.map(c => c.length);
    if (q.choices.length !== 4 || new Set(q.choices.map(Number)).size !== 4 || q.choices.some(c => !/^0\.\d{1,3}$/.test(c) || /0$/.test(c)) || Math.max(...q.choices.map(Number)) !== +a) { bad++; console.log('FAIL largest decimal', JSON.stringify(q)); break; }
    if (a.length === Math.min(...L) && L.filter(l => l === a.length).length === 1) shortest++; if (a.length === Math.max(...L)) longest++; }
  console.log(`Year 5 largest decimal: the answer is the shortest number ${Math.round(shortest / N * 100)}% of the time, the longest ${Math.round(longest / N * 100)}%`);
  if (shortest / N > 0.42 || shortest / N < 0.2 || longest / N < 0.25 || longest / N > 0.5) { bad++; console.log('FAIL largest decimal: length gives the answer away'); } }
// a / an before a number
{ const want = { 8: 'an', 11: 'an', 18: 'an', 80: 'an', 85: 'an', 800: 'an', 8000: 'an', 11000: 'an', 1: 'a', 10: 'a', 12: 'a', 17: 'a', 100: 'a', 110: 'a', 180: 'a', 1100: 'a', 1800: 'a', 7: 'a', 90: 'a' };
  for (const [n, w] of Object.entries(want)) if (aAn(+n) !== `${w} ${n}` || aAn(+n, true) !== `${w[0].toUpperCase() + w.slice(1)} ${n}`) { bad++; console.log(`FAIL aAn(${n}) gave "${aAn(+n)}"`); }
  for (const y of YEARS) for (let i = 0; i < 3000; i++) { const g = generatorsFor(y), q = g[i % g.length](), t = q.prompt + ' ' + q.working;
    for (const m of t.matchAll(/\b(an?) (\d+)\b(?! tens| ones|\/)/gi)) if (aAn(+m[2]).split(' ')[0] !== m[1].toLowerCase()) { bad++; if (qbad++ < 25) console.log(`FAIL a/an year ${y}: "${m[0]}" in`, t); } } }
console.log(bad ? `\n${bad} problem(s) in all` : 'round 8 checks: answer places even, decimals mixed, a / an right');
if (bad) process.exitCode = 1;

// ---------- round 9: exactly one right choice, and no two choices of the same value ----------
// value(): what a choice is worth, however it is written: 0.5 = 0.50 = 1/2 = 2/4, 50c = $0.50, 1 h 30 min = 90 min.
const num9 = s => +String(s).replace('−', '-');
function value(c) { let m; c = String(c).trim();
  if ((m = /^(\d+)\/(\d+)$/.exec(c))) return 'n|' + (m[1] / m[2]).toFixed(6);
  if ((m = /^\$(\d+(?:\.\d+)?)$/.exec(c))) return '$|' + Math.round(m[1] * 100);
  if ((m = /^(\d+)c$/.exec(c))) return '$|' + +m[1];
  if ((m = /^(?:(\d+) h)? ?(?:(\d+) min)?$/.exec(c)) && c) return 'min|' + ((+m[1] || 0) * 60 + (+m[2] || 0));
  if ((m = /^(\d+):(\d\d)$/.exec(c))) return 't|' + (+m[1] * 60 + +m[2]);
  if ((m = /^(−?\d+(?:\.\d+)?)(\D*)$/.exec(c))) return 'n' + m[2].trim() + '|' + num9(m[1]).toFixed(6);
  return 's|' + c.toLowerCase(); }
const numOf = c => { const m = /^(\d+)\/(\d+)$/.exec(c); return m ? m[1] / m[2] : num9(parseFloat(String(c).replace('−', '-').replace(/^\$/, ''))); };
const isPrime = n => { if (n < 2) return false; for (let i = 2; i * i <= n; i++) if (n % i === 0) return false; return true; };
const near = (a, b) => Math.abs(a - b) < 1e-6;
// rightness(): from the words of the question alone, a rule that says whether a choice is right. null when the kind is not recognised.
function rightness(P, choices) { let m; const vals = choices.map(numOf);
  if ((m = /^Which number is a factor of (\d+)\?$/.exec(P))) return c => +m[1] % +c === 0;
  if ((m = /^Which number is a multiple of (\d+)\?$/.exec(P))) return c => +c % +m[1] === 0;
  if (/^Which is a prime number\?$/.test(P)) return c => isPrime(+c);
  if (/^Which (number |fraction )?is the largest\?$/.test(P)) return c => near(numOf(c), Math.max(...vals));
  if (/^Which (number |fraction )?is the smallest\?$/.test(P)) return c => near(numOf(c), Math.min(...vals));
  if ((m = /^Which fraction is equal to (\d+)\/(\d+)\?$/.exec(P))) return c => near(numOf(c), m[1] / m[2]);
  if ((m = /^Which decimal is the same as (\d+)\/(\d+)\?$/.exec(P))) return c => near(+c, m[1] / m[2]);
  if ((m = /^What is (\d+) tenths? as a decimal\?$/.exec(P))) return c => near(+c, m[1] / 10);
  if ((m = /^(\d+)% is the same as which (fraction|decimal)\?$/.exec(P))) return c => near(numOf(c), m[1] / 100);
  if ((m = /^Round (\d+) to the nearest (10|100|thousand)$/.exec(P))) { const k = m[2] === 'thousand' ? 1000 : +m[2], n = +m[1]; return c => +c % k === 0 && Math.abs(+c - n) * 2 <= k && Math.abs(+c - n) === Math.min(...[Math.floor(n / k) * k, Math.ceil(n / k) * k].map(x => Math.abs(x - n))); }
  if ((m = /^Which digit is in the (thousands|hundreds|tens) place of (\d+)\?$/.exec(P))) { const p = { thousands: 1000, hundreds: 100, tens: 10 }[m[1]]; return c => /^\d$/.test(c) && +c === Math.floor(m[2] / p) % 10; }
  if ((m = /^(\d+(?:\.\d+)?) ([+−×÷]) (\d+(?:\.\d+)?)$/.exec(P))) { const a = +m[1], b = +m[3], v = { '+': a + b, '−': a - b, '×': a * b, '÷': a / b }[m[2]]; return c => near(+c, v); }
  if ((m = /^(\d+)\/(\d+) ([+−]) (\d+)\/(\d+)$/.exec(P))) { const v = m[1] / m[2] + (m[3] === '+' ? 1 : -1) * m[4] / m[5]; return c => near(numOf(c), v); }
  if ((m = /^(\d+)\/(\d+) \+ \? = 1 whole$/.exec(P))) return c => near(numOf(c), 1 - m[1] / m[2]);
  if ((m = /^(\d+) \+ \? = (\d+)$/.exec(P)) || (m = /^\? \+ (\d+) = (\d+)$/.exec(P))) return c => +c === m[2] - m[1];
  if ((m = /^\? × (\d+) = (\d+)$/.exec(P))) return c => +c * m[1] === +m[2];
  if ((m = /^(\d+) ÷ \? = (\d+)$/.exec(P))) return c => +c * m[2] === +m[1];
  if ((m = /^\(\? \+ (\d+)\) × (\d+) = (\d+)$/.exec(P))) return c => (+c + +m[1]) * m[2] === +m[3];
  if ((m = /^\? × (\d+) − (\d+) = (\d+)$/.exec(P))) return c => +c * m[1] - m[2] === +m[3];
  if ((m = /^(\d+)% of (\d+)$/.exec(P))) return c => near(+c, m[1] * m[2] / 100);
  if ((m = /^(\d+) ÷ (\d+): what is the remainder\?$/.exec(P))) return c => +c === m[1] % m[2];
  if ((m = /^(Double|Half of) (\d+)$/.exec(P))) return c => near(+c, m[1] === 'Double' ? m[2] * 2 : m[2] / 2);
  if ((m = /^One (half|third|quarter|fifth|tenth) of (\d+)$/.exec(P))) return c => near(+c, m[2] / { half: 2, third: 3, quarter: 4, fifth: 5, tenth: 10 }[m[1]]);
  if ((m = /^(\d+) groups of (\d+)$/.exec(P))) return c => +c === m[1] * m[2];
  if ((m = /^(\d+)² − (\d+)²$/.exec(P))) return c => +c === m[1] * m[1] - m[2] * m[2];
  if ((m = /^(\d+) \+ (\d+) × (\d+) − (\d+)$/.exec(P))) return c => +c === +m[1] + m[2] * m[3] - m[4];
  if ((m = /^\((\d+) \+ (\d+)\) × (\d+) − (\d+)$/.exec(P))) return c => +c === (+m[1] + +m[2]) * m[3] - m[4];
  if ((m = /^(\d+) ÷ \((\d+) \+ (\d+)\) \+ (\d+)$/.exec(P))) return c => +c === m[1] / (+m[2] + +m[3]) + +m[4];
  if ((m = /^What comes next\?  ([\d.]+), ([\d.]+), ([\d.]+), \?$/.exec(P))) return c => near(+c, +m[3] + (m[3] - m[2])) && near(m[3] - m[2], m[2] - m[1]);
  if ((m = /^(\d+) (more|less) than (\d+)$/.exec(P))) return c => +c === +m[3] + (m[2] === 'more' ? 1 : -1) * m[1];
  if ((m = /^What is (\d+):(\d\d) pm in 24-hour time\?$/.exec(P))) return c => c === `${+m[1] + 12}:${m[2]}`;
  if ((m = /^(\d+)\/(\d+) of (\d+) litres/.exec(P))) return c => near(parseFloat(c), m[1] / m[2] * m[3]);
  if ((m = /is (\d+) m (?:long and|by) (\d+) m(?: wide)?\. (What is its perimeter|What is its area|How much fence)/.exec(P))) return c => parseFloat(c) === (/area/.test(m[3]) ? m[1] * m[2] : 2 * (+m[1] + +m[2]));
  return null; }
{ const kinds = {}, seenKind = {}; let audited = 0, total = 0, ubad = 0;
  const ufail = (y, q, why) => { bad++; if (ubad++ < 25) console.log(`FAIL uniqueness year ${y}: ${why}\n   `, JSON.stringify(q)); };
  for (const y of YEARS) { const g = generatorsFor(y);
    for (let i = 0; i < 12000; i++) { const q = i % 3 ? g[i % g.length]() : makeQuestion(y); total++;
      const vs = q.choices.map(value); if (new Set(vs).size !== vs.length) { ufail(y, q, 'two choices have the same value'); continue; }
      const st = q.prompt.replace(/\d+(\.\d+)?/g, '#'); seenKind[st] = (seenKind[st] || 0) + 1;
      const rule = rightness(q.prompt, q.choices); if (!rule) continue; audited++; kinds[st] = (kinds[st] || 0) + 1;
      const right = q.choices.map((c, k) => rule(c) ? k : -1).filter(k => k >= 0);
      if (right.length !== 1) ufail(y, q, `${right.length} right choices (${right.map(k => q.choices[k]).join(', ')}), want exactly 1`);
      else if (right[0] !== q.answerIndex) ufail(y, q, `the right choice is ${q.choices[right[0]]} but the game marks ${q.choices[q.answerIndex]}`);
      if (/^Which digit/.test(q.prompt) && q.choices.some(c => !/^\d$/.test(c))) ufail(y, q, 'a choice that is not a single digit');
      // a working never ends with (or holds) a step that does nothing: + 0, − 0, + $0, × 1
      if (/[+−] \$?0c?(?![\d.])|[×÷] 1(?![\d.])/.test(q.working)) ufail(y, q, 'working has a step that does nothing: ' + q.working); } }
  // the kinds that must be covered by the recomputation (the "which..." kinds and the like)
  for (const st of Object.keys(seenKind)) if (/^Which|^Round/.test(st) && !kinds[st]) ufail(0, { prompt: st }, 'a "Which..." kind the audit cannot recompute');
  for (const y of YEARS) for (let i = 0; i < 4000; i++) { const q = quickQuestion(y), vs = q.choices.map(value); if (new Set(vs).size !== vs.length) ufail(y, q, 'quick question: two choices with the same value'); if (/[+−] \$?0c?(?![\d.])|[×÷] 1(?![\d.])/.test(q.working)) ufail(y, q, 'quick working has a step that does nothing'); }
  console.log(`uniqueness audit: ${total} questions, all choices distinct in value; ${audited} recomputed over ${Object.keys(kinds).length} kinds` + (ubad ? `, ${ubad} FAILURES` : ', exactly one right choice in each'));
  if (bad) process.exitCode = 1; }

// round 10 (critic R6-01): "In 6.961, what is the 6 worth?" - the digit asked about may appear only once in the number
{
  const src = (await import('node:fs')).readFileSync(new URL('../../js/questions.js', import.meta.url), 'utf8');
  const m = src.match(/\(\) => \{ const d = shuffle\(\[1, 2, 3, 4, 5, 6, 7, 8, 9\]\)[^\n]*worth\?[^\n]*/);
  if (!m) throw new Error('place value generator not found');
  const R = (a, b) => a + Math.floor(Math.random() * (b - a + 1)), pick = a => a[Math.floor(Math.random() * a.length)];
  const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const str = (q) => q;
  const gen = new Function('R', 'pick', 'shuffle', 'str', 'return ' + m[0].replace(/,\s*$/, ''))(R, pick, shuffle, str);
  for (let i = 0; i < 20000; i++) { const q = gen(), [, n, d] = q.match(/In ([\d.]+), what is the (\d) worth/); if (n.split(d).length !== 2) throw new Error('digit appears twice: ' + q); }
  console.log('place value: the digit asked about appears once in 20000 of 20000');
}
