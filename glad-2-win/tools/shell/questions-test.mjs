// node tools/shell/questions-test.mjs : generates 3,000 questions per year from every generator and checks them
// for sums, level (Australian Curriculum v9 limits per year), reading length, money sense, plurals and working lines.
import { generatorsFor, makeQuestion, timeLimit, YEARS, PRICES, MAX_PROMPT } from '../../js/questions.js';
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
process.exit(bad ? 1 : 0);
