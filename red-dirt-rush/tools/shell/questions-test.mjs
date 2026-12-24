// node tools/shell/questions-test.mjs : generates 2,000 questions per year from every generator and checks them.
import { generatorsFor, makeQuestion, YEARS } from '../../js/questions.js';
let bad = 0; const topics = {};
const fail = (y, q, why) => { if (bad++ < 25) console.log(`FAIL year ${y}: ${why}\n   `, JSON.stringify(q)); };
function check(y, q) {
  if (!q || typeof q.prompt !== 'string' || !q.prompt.trim()) return fail(y, q, 'no prompt');
  if (!Array.isArray(q.choices) || q.choices.length < 3 || q.choices.length > 4) return fail(y, q, 'needs 3 or 4 choices');
  if (!(q.answerIndex >= 0 && q.answerIndex < q.choices.length)) return fail(y, q, 'bad answerIndex');
  if (new Set(q.choices).size !== q.choices.length) return fail(y, q, 'duplicate choices');
  if (!q.topic) return fail(y, q, 'no topic');
  for (const c of q.choices) {
    if (typeof c !== 'string' || !c.trim()) return fail(y, q, 'choice not a string');
    if (/NaN|undefined|Infinity|null|-\d|e[+-]\d/.test(c)) return fail(y, q, 'silly value ' + c);
    if (/\.\d{3,}/.test(c)) return fail(y, q, 'too many decimals ' + c);
    if (/^\d+\/0$|^0\/\d+$/.test(c)) return fail(y, q, 'silly fraction ' + c);
    if (/^\d+:\d\d$/.test(c)) { const [h, m] = c.split(':').map(Number); if (h < 1 || h > 12 || m > 59) return fail(y, q, 'silly time ' + c); }
  }
  if (/NaN|undefined|Infinity|-\d/.test(q.prompt)) return fail(y, q, 'silly prompt');
  // fractions: no two choices of equal value
  const fr = q.choices.map(c => /^(\d+)\/(\d+)$/.exec(c)).filter(Boolean).map(m => m[1] / m[2]);
  if (fr.length === q.choices.length && new Set(fr.map(v => v.toFixed(6))).size !== fr.length && /equal|\+/.test(q.prompt)) return fail(y, q, 'two fractions with the same value');
  // independent arithmetic check for plain sums
  const m = /^(\d+(?:\.\d+)?) ([+−×÷]) (\d+(?:\.\d+)?)$/.exec(q.prompt);
  if (m) {
    const a = +m[1], b = +m[3]; const v = { '+': a + b, '−': a - b, '×': a * b, '÷': a / b }[m[2]];
    if (Math.abs(parseFloat(q.choices[q.answerIndex]) - v) > 1e-6) return fail(y, q, 'wrong answer, expected ' + v);
    if (q.choices.filter(c => Math.abs(parseFloat(c) - v) < 1e-6).length !== 1) return fail(y, q, 'not exactly one right answer');
  }
  (topics[y] ||= {})[q.topic] = (topics[y][q.topic] || 0) + 1;
}
let n = 0;
for (const y of YEARS) {
  const gens = generatorsFor(y);
  for (let i = 0; i < 2000; i++) { let q; try { q = gens[i % gens.length](); } catch (e) { fail(y, null, 'threw ' + e.message + ' in generator ' + (i % gens.length)); continue; } check(y, q); n++; }
  for (let i = 0; i < 300; i++) { check(y, makeQuestion(y)); n++; }
}
for (const y of YEARS) console.log(`Year ${y}:`, Object.entries(topics[y]).map(([k, v]) => `${k} ${v}`).join(', '));
console.log(bad ? `\n${bad} FAILURES in ${n}` : `\nAll ${n} questions passed`);
process.exit(bad ? 1 : 0);
