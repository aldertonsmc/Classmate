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
  if (z.story.length > (y <= 3 ? 100 : 130)) fail(k, y, 'story too long: ' + z.story.length, z);
  const T = z.story + ' ' + r.working;
  // level: Australian Curriculum v9. Year 2 adds and subtracts; decimals from Year 4; percentages from Year 5; ratio is Year 7
  if (y === 2 && /multipl|times|×|÷|%|\d\.\d|\//.test(T)) fail(k, y, 'Year 2 job needs more than adding and taking away', z);
  if (y <= 3 && /%|\d\.\d(?!\d)/.test(T.replace(/\$\d+\.\d\d/g, ''))) fail(k, y, 'decimals or percentages below Year 4', z);
  if (y <= 4 && /%/.test(T)) fail(k, y, 'percentages below Year 5', z);
  if (/ratio|\d : \d/i.test(T)) fail(k, y, 'ratio is above Year 6', z);
  if (/in total/.test(z.story) && /multipl/.test(z.story)) fail(k, y, '"in total" with "multiply" contradicts itself', z);
  if (/\b1 (psi more|litres|bolts|teeth\b.*times)/.test(z.story)) fail(k, y, 'plural after 1', z);
  if (/(grips|pads)\. It costs|(chain|lever|filter|oil|plug|tube|spokes)\. They cost/.test(z.story)) fail(k, y, 'cost does not agree with the part', z);
  if (k === 'sprocket') { const { rack, ok } = z.test; let pairs = 0; for (let i = 0; i < rack.length; i++) for (let j = i + 1; j < rack.length; j++) if (ok(rack[i], rack[j])) pairs++;
    if (pairs !== 1) fail(k, y, pairs + ' right pairs on the rack (want exactly 1)', z); if (new Set(rack).size !== rack.length || rack.length < 5) fail(k, y, 'rack has repeats or too few sprockets', z);
    if (y === 2 && Math.max(...rack) > 10) fail(k, y, 'Year 2 sprocket above 10', z); }
  // round 5: tyre jobs never add or share pressures between tyres; the answer is on the pump's scale and is not where the pump starts
  if (k === 'tyres') { if (/altogether|to share|for both|in total|compressor has/i.test(z.story)) fail(k, y, 'tyre pressures do not add', z);
    const t = z.test, mx = +/max="(\d+)"/.exec(z.html)[1]; if (!(t.target > t.start && t.target <= mx && Number.isInteger(t.target))) fail(k, y, `target ${t.target} is off the pump (${t.start} to ${mx})`, z);
    if (y === 6 && !/\d\/\d of the rear/.test(z.story)) fail(k, y, 'Year 6 tyre job is a fraction of the rear pressure', z); }
  // round 9: anything the rider chooses between is distinct in value (2.5 and 2.50 are the same), and no working step does nothing
  { const labs = [...z.html.matchAll(/<button class="(?:spr|bolt)"[^>]*>(?:[\s\S]*?)<b>([^<]+)<\/b><\/button>/g)].map(m => m[1]); const vs = labs.map(v => isNaN(+v) ? v : (+v).toFixed(6));
    if (new Set(vs).size !== vs.length) fail(k, y, 'two choices with the same value: ' + labs.join(', '), z);
    if ((k === 'sprocket' || k === 'bolts') && labs.length < 5) fail(k, y, 'choices not found in the job', z); }
  if (/[+−] \$?0c?(?![\d.])|[×÷] 1(?![\d.])/.test(r.working)) fail(k, y, 'working has a step that does nothing: ' + r.working, z);
  if (k === 'tyres') { const m = /(\d+) psi/.exec(z.story); if (y === 2 && +m[1] > 20) fail(k, y, 'Year 2 tyre sum above 20', z); }
}
console.log(bad ? `${bad} problems in ${n} jobs` : `all ${n} workshop jobs fine`); process.exit(bad ? 1 : 0);
