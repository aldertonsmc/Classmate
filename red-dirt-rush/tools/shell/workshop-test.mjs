// node tools/shell/workshop-test.mjs : builds every workshop job 400 times per year and checks the text and the sums.
import { KINDS } from '../../js/workshop.js';
let bad = 0, n = 0; const fail = (k, y, why, z) => { if (bad++ < 20) console.log(`FAIL ${k} year ${y}: ${why}\n   `, z.story, '|', z.html.slice(0, 120)); };
const fx = { sound: new Proxy({}, { get: () => () => {} }), auto() {} };
// a tiny stand-in DOM: enough for mount() to wire up and for check() to report the working line
const el = () => new Proxy({ style: { setProperty() {} }, classList: { add() {}, remove() {}, toggle() {}, contains: () => false }, dataset: {}, value: '0', textContent: '' }, { get: (t, k) => k in t ? t[k] : k === 'querySelectorAll' ? () => [] : k === 'querySelector' ? () => el() : () => {} });
for (const [k, make] of Object.entries(KINDS)) for (let y = 2; y <= 6; y++) for (let i = 0; i < 400; i++) {
  const z = make(y); n++;
  if (!z.story || !z.html || !z.stat || !z.topic || !z.title) { fail(k, y, 'missing field', z); continue; }
  if (/NaN|undefined|Infinity|null|\.\d{3,}/.test(z.story + z.html.replace(/<svg[\s\S]*?<\/svg>/g, ''))) { fail(k, y, 'silly value', z); continue; }
  const r = z.mount(el(), fx).check();
  if (!r.working || /NaN|undefined|Infinity|\.\d{3,}/.test(r.working)) fail(k, y, 'bad working: ' + r.working, z);
  if (r.right) fail(k, y, 'untouched job counted as right', z);
  if (z.story.length > 150) fail(k, y, 'story too long', z);
}
console.log(bad ? `${bad} problems in ${n} jobs` : `all ${n} workshop jobs fine`); process.exit(bad ? 1 : 0);
