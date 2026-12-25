// Glad 2 Win: the workshop. One hands-on tuning job between races; getting it right gives a small stat bonus next race.
// makePuzzle(year, kind?) -> { kind, title, stat, topic, story, html, mount(root, fx) -> { check() -> { right, working } } }
// fx = { sound: audio, auto(result) } ; a puzzle that finishes by itself (bolts) calls fx.auto.
const R = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
const pick = a => a[Math.floor(Math.random() * a.length)];
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const fx2 = x => Math.round(x * 100) / 100;
const cents = c => (c >= 100 ? '$' + (c % 100 ? (c / 100).toFixed(2) : c / 100) : c + 'c');
export const BONUS = 0.05;
export const STAT_LABEL = { power: 'Power', grip: 'Grip', suspension: 'Suspension', nitro: 'Nitro' };

const tyreSvg = id => `<svg class="tyre" id="${id}" viewBox="0 0 120 120"><g class="tw"><circle cx="60" cy="60" r="46" fill="none" stroke="#17191d" stroke-width="20"/><circle cx="60" cy="60" r="46" fill="none" stroke="#2c3038" stroke-width="20" stroke-dasharray="5 7.04"/><circle cx="60" cy="60" r="33" fill="none" stroke="var(--c)" stroke-width="4"/><g stroke="#cfd6de" stroke-width="2">${Array.from({ length: 12 }, (_, i) => `<path d="M60 60L60 28" transform="rotate(${i * 30} 60 60)"/>`).join('')}</g><circle cx="60" cy="60" r="7" fill="#cfd6de"/></g></svg>`;

// 1. tyre pressure: pump one tyre to the pressure it needs. Each tyre has its own pressure: pressures are never added together.
function tyres(year) {
  let set = 'f', start = 0, other, target, max, story, working, topic;
  if (year <= 3) {
    target = year === 2 ? R(12, 20) : R(26, 48); start = year === 2 ? R(4, target - 3) : R(9, target - 8); other = target + pick([2, 3, 4]); topic = year === 2 ? 'Subtraction' : 'Addition and subtraction';
    story = `The front tyre needs ${target} psi. It has ${start} psi. Pump in what is missing.`; working = `${target} − ${start} = ${target - start}, so pump in ${target - start} more to reach ${target} psi`; max = target + 6;
  } else if (year === 4) {
    set = 'b'; other = R(8, 15); target = other * 2; start = 0; topic = 'Multiplication'; max = 36;
    story = `The front tyre is at ${other} psi. The rear must be exactly twice that. Pump the rear.`; working = `2 × ${other} = ${target}, so the rear needs ${target} psi`;
  } else if (year === 5) {
    other = R(11, 17) * 2; const add = pick([2, 3, 4]); target = other / 2 + add; topic = 'Two-step problems'; max = 30;
    story = `The rear is at ${other} psi. For sand, the front needs half of that plus ${add} psi.`; working = `Half of ${other} is ${other / 2}, and ${other / 2} + ${add} = ${target} psi`;
  } else {
    const [a, b] = pick([[2, 5], [3, 5], [3, 4], [2, 3], [5, 6], [3, 8], [5, 8]]), k = R(Math.ceil(24 / b), Math.floor(40 / b)); other = b * k; target = a * k; topic = 'Fractions'; max = 40;
    story = `The front runs at ${a}/${b} of the rear's ${other} psi. Pump the front.`; working = `1/${b} of ${other} is ${k}, so ${a}/${b} is ${a} × ${k} = ${target} psi`;
  }
  const F = set === 'f';
  return { kind: 'tyres', stat: 'grip', title: 'Tyre pressure', topic, story, test: { target, start, other },
    html: `<div class="wz-tyres"><div class="ty ${F ? 'set' : ''}"><div class="lab">Front</div>${tyreSvg('ty-f')}<b id="ty-fv">${F ? start : other}</b><span>psi</span></div>
      <div class="ty-mid"><div class="lab">Air pump: ${F ? 'front' : 'rear'} tyre</div><input type="range" class="rng" id="ty-r" min="${start}" max="${max}" step="1" value="${start}"><div class="ty-tot">${F ? 'Rear' : 'Front'} tyre: <b>${other} psi</b></div></div>
      <div class="ty ${F ? '' : 'set'}"><div class="lab">Rear</div>${tyreSvg('ty-b')}<b id="ty-bv">${F ? other : start}</b><span>psi</span></div></div>`,
    mount(root, fx) {
      const r = root.querySelector('#ty-r'), fv = root.querySelector('#ty-fv'), bv = root.querySelector('#ty-bv'), tf = root.querySelector('#ty-f .tw'), tb = root.querySelector('#ty-b .tw');
      const sc = v => `scale(${0.8 + 0.2 * Math.min(1, v / max)})`, mine = F ? tf : tb, num = F ? fv : bv;
      const sync = () => { const v = +r.value; num.textContent = v; mine.style.transform = sc(v); fx.sound.air(v / max); };
      r.addEventListener('input', sync); tf.style.transform = sc(F ? start : other); tb.style.transform = sc(F ? other : start);
      return { check: () => ({ right: +r.value === target && +r.value !== start, working }) };
    } };
}

// 2. gearing: pick two sprockets from the rack
function sprocketSvg(n) { const t = Math.max(8, Math.min(22, Math.round(8 + n / 5))); return `<svg viewBox="0 0 100 100"><g fill="currentColor">${Array.from({ length: t }, (_, i) => `<rect x="46" y="3" width="8" height="14" rx="2" transform="rotate(${i * 360 / t} 50 50)"/>`).join('')}<circle cx="50" cy="50" r="38"/></g><circle cx="50" cy="50" r="27" fill="#14171c"/></svg>`; }
function sprockets(year) {
  let a, b, ok, story, working, topic, eq;
  if (year <= 2) {            // Year 2 adds: no multiplication
    a = R(2, 9); do { b = R(2, 9); } while (b === a); const target = a + b; topic = 'Addition';
    ok = (x, y) => x + y === target; eq = (x, y) => `${x} + ${y}`; story = `Pick two sprockets that add to ${target} teeth.`; working = `${a} + ${b} = ${target}`;
  } else if (year <= 4) {
    const tables = year === 3 ? [2, 3, 4, 5, 10] : [6, 7, 8, 9];
    a = pick(tables); do { b = R(3, year === 3 ? 10 : 9); } while (b === a); const target = a * b; topic = 'Times tables';
    ok = (x, y) => x * y === target; eq = (x, y) => `${x} × ${y}`; story = `Pick two sprockets that multiply to make ${target}.`; working = `${a} × ${b} = ${target}`;
  } else if (year === 5) {
    const k = pick([2, 3, 4]); a = R(11, 16); b = a * k; topic = 'Multiplication';
    ok = (x, y) => Math.max(x, y) === Math.min(x, y) * k; eq = (x, y) => `${Math.min(x, y)} × ${k} = ${Math.min(x, y) * k}`; story = `The rear sprocket needs ${k} times as many teeth as the front. Pick the pair.`; working = `${a} × ${k} = ${b}, so front ${a} and rear ${b}`;
  } else {
    const [p, k, w] = pick([[25, 4, 'one quarter'], [50, 2, 'one half'], [20, 5, 'one fifth']]); a = R(9, 14); b = a * k; topic = 'Percentages';
    ok = (x, y) => Math.max(x, y) === Math.min(x, y) * k; eq = (x, y) => `${p}% of ${Math.max(x, y)} = ${fx2(Math.max(x, y) / k)}`; story = `The front sprocket needs ${p}% of the teeth on the rear. Pick the pair.`; working = `${p}% is ${w}, and ${b} ÷ ${k} = ${a}: front ${a}, rear ${b}`;
  }
  const set = new Set([a, b]); let guard = 0;
  while (set.size < 6 && guard++ < 200) { const c = year <= 4 ? R(2, year <= 2 ? 9 : 12) : R(10, 70); if ([...set].every(x => !ok(x, c)) && !ok(c, c)) set.add(c); }
  const rack = shuffle([...set]);
  return { kind: 'sprocket', stat: 'power', title: 'Gearing', topic, story, test: { rack, ok },
    html: `<div class="wz-rack">${rack.map(n => `<button class="spr" data-n="${n}">${sprocketSvg(n)}<b>${n}</b></button>`).join('')}</div><div class="wz-eq" id="sp-eq">Tap two sprockets</div>`,
    mount(root, fx) {
      let sel = [];
      root.querySelector('.wz-rack').addEventListener('click', e => { const s = e.target.closest('.spr'); if (!s || s.disabled) return; const n = +s.dataset.n;
        if (sel.includes(n)) sel = sel.filter(x => x !== n); else { if (sel.length === 2) sel.shift(); sel.push(n); }
        fx.sound.chink(sel.length);
        root.querySelectorAll('.spr').forEach(x => x.classList.toggle('on', sel.includes(+x.dataset.n)));
        root.querySelector('#sp-eq').textContent = sel.length === 2 ? eq(sel[0], sel[1]) : sel.length ? `${sel[0]} and ...` : 'Tap two sprockets'; });
      // "Here is how": the wrong picks are put back and the right pair lights up green
      const reveal = () => { sel = []; root.querySelectorAll('.spr').forEach(x => { const n = +x.dataset.n; x.classList.remove('on'); x.classList.toggle('good', n === a || n === b); x.classList.toggle('dimmed', n !== a && n !== b); });
        const q = root.querySelector('#sp-eq'); q.textContent = eq(a, b); q.classList.add('good'); };
      return { check: () => ({ right: sel.length === 2 && ok(sel[0], sel[1]), working }), reveal };
    } };
}

// 3. fuel: fill the measuring jug to the line by reading the scale (no number is shown while pouring)
function fuel(year) {
  let cap, step, major, unit, target, ask, working, steps, topic = 'Measurement';
  if (year <= 2) { cap = 10; step = 1; major = 2; unit = 'L'; const a = R(2, 5), b = R(1, 4); target = a + b; ask = `Pour ${a} litres, then ${b} ${b === 1 ? 'litre' : 'litres'} more.`; working = `${a} + ${b} = ${target} litres`; topic = 'Addition'; steps = [`Start with ${a} litres`, `${b} more: ${a} + ${b} = ${target}`, `Fill to the ${target} line`]; }
  else if (year === 3) { cap = 1000; step = 100; major = 200; unit = 'mL'; if (Math.random() < 0.5) { target = 500; ask = 'Pour exactly half a litre.'; working = '1 litre is 1000 mL, so half a litre is 500 mL'; steps = ['1 litre = 1000 mL', 'Half of 1000 is 500', 'Fill to the 500 line']; } else { target = pick([300, 700, 900]); ask = `Pour ${target} mL.`; working = `${target} mL is the small line just ${target % 200 ? 'after ' + (target - 100) : 'at ' + target} mL`; steps = ['Each small line is 100 mL', target % 200 ? `${target} is one line above ${target - 100}` : `${target} has its own number`, `Fill to ${target} mL`]; } }
  else if (year === 4) { cap = 2000; step = 100; major = 500; unit = 'L'; const ml = pick([300, 400, 700, 800]); const l = pick([0, 1]); target = l * 1000 + ml; ask = l ? `Pour 1 litre and ${ml} mL.` : `Pour ${ml} mL. The jug is marked in litres.`; working = `${target} mL = ${target / 1000} L`; steps = ['1000 mL = 1 L, so 100 mL = 0.1 L', `${target} mL = ${target / 100} lots of 0.1 L = ${target / 1000} L`, `Each small line is 0.1 L: fill to ${target / 1000}`]; }
  else if (year === 5) { cap = 2000; step = 50; major = 500; unit = 'L'; const t = pick([[250, 'a quarter of a litre'], [750, 'three quarters of a litre'], [1250, '1.25 litres'], [1750, '1.75 litres'], [350, '0.35 litres'], [1450, '1.45 litres']]); target = t[0]; ask = `Pour ${t[1]}.`; working = `${t[1]} = ${target} mL = ${target / 1000} L`; topic = 'Decimals'; steps = ['1 litre = 1000 mL', `${t[1][0].toUpperCase() + t[1].slice(1)} = ${target} mL = ${target / 1000} L`, `Each small line is 0.05 L: fill to ${target / 1000}`]; }
  else { cap = 2000; step = 50; major = 500; unit = 'L'; const p = pick([10, 20, 25, 30, 40, 60, 75]); target = cap * p / 100; ask = `The mix needs ${p}% of this 2 litre jug.`; working = `10% of 2000 mL is 200 mL, so ${p}% is ${target} mL (${target / 1000} L)`; topic = 'Percentages'; steps = ['The jug holds 2 L = 2000 mL', p === 25 || p === 75 ? `25% is a quarter: 2000 ÷ 4 = 500 mL${p === 75 ? ', and 3 × 500 = 1500 mL' : ''}` : `10% of 2000 mL is 200 mL${p > 10 ? `, and ${p / 10} × 200 = ${target} mL` : ''}`, `${target} mL = ${target / 1000} L: fill to ${target / 1000}`]; }
  const n = cap / step, H = 200, y = v => 215 - v / cap * H;
  const ticks = Array.from({ length: n + 1 }, (_, i) => { const v = i * step, big = v % major === 0, mid = !big && v % (major / 2) === 0 && step < major / 2;
    return `<path d="M${big ? 92 : mid ? 104 : 112} ${y(v)}H128" stroke="#fff" stroke-width="${big ? 2.5 : 1.2}" opacity="${big ? 1 : 0.7}"/>${big && v ? `<text x="86" y="${y(v) + 5}" text-anchor="end">${unit === 'L' && cap > 10 ? v / 1000 : v}</text>` : ''}`; }).join('');
  return { kind: 'fuel', stat: 'nitro', title: 'Nitro mix', topic, story: ask + ' Drag up inside the jug to pour.',
    html: `<div class="wz-jug"><svg viewBox="0 0 180 230" id="jug"><defs><clipPath id="jc"><path d="M40 12H130V216a6 6 0 0 1-6 6H46a6 6 0 0 1-6-6Z"/></clipPath></defs>
      <g clip-path="url(#jc)"><rect x="40" y="0" width="90" height="230" fill="#ffffff14"/><rect id="jl" x="40" y="215" width="90" height="230" fill="url(#jg)"/><path id="jw" d="" fill="#7cecff"/></g>
      <defs><linearGradient id="jg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3dd9ff"/><stop offset="1" stop-color="#1687c9"/></linearGradient></defs>
      <path d="M130 6V216a6 6 0 0 1-6 6H46a6 6 0 0 1-6-6V6" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round"/><path d="M130 40h18a14 14 0 0 1 14 14v70a14 14 0 0 1-14 14h-18" fill="none" stroke="#fff" stroke-width="6"/><path d="M40 6l-9-5" stroke="#fff" stroke-width="3" stroke-linecap="round"/>
      <g font-family="Barlow Condensed" font-weight="600" font-size="15" fill="#fff">${ticks}<text x="146" y="214" fill="var(--c)" font-size="17">${unit === 'L' && cap > 10 ? 'litres' : unit === 'L' ? 'litres' : 'mL'}</text></g></svg></div>`,
    mount(root, fx) {
      const svg = root.querySelector('#jug'), lvl = root.querySelector('#jl'); let v = 0, down = false, last = -1;
      const set = e => { const b = svg.getBoundingClientRect(), py = (e.clientY - b.top) / b.height * 230; v = Math.max(0, Math.min(cap, Math.round((215 - py) / H * cap / step) * step)); lvl.setAttribute('y', y(v)); if (v !== last) { last = v; fx.sound.pour(v / cap); } };
      svg.addEventListener('pointerdown', e => { down = true; try { svg.setPointerCapture(e.pointerId); } catch (x) {} set(e); });
      svg.addEventListener('pointermove', e => { if (down) set(e); });
      ['pointerup', 'pointercancel'].forEach(k => svg.addEventListener(k, () => { down = false; }));
      const lab = unit === 'L' && cap > 10 ? target / 1000 + ' L' : target + ' ' + unit;
      // "Here is how": the jug itself fills to the right line and the line is named
      const reveal = () => { v = target; lvl.style.transition = 'y .7s'; lvl.setAttribute('y', y(v)); svg.insertAdjacentHTML('beforeend', `<g class="jmark"><path d="M34 ${y(target)}H136" stroke="#5fe08a" stroke-width="3" stroke-dasharray="6 4"/><rect x="92" y="${y(target) - 24}" width="84" height="20" rx="4" fill="#5fe08a"/><text x="134" y="${y(target) - 9}" text-anchor="middle" font-family="Barlow Condensed" font-weight="800" font-size="15" fill="#0b0d10">${lab}</text></g>`); };
      return { check: () => ({ right: v === target, working, steps }), reveal, set: x => { v = x; lvl.setAttribute('y', y(v)); } };
    } };
}

// 4. head bolts: tighten in the order of the number pattern
function bolts(year) {
  let seq, rule, topic = 'Number patterns', fmt = String;
  const run = (start, step, n = 5) => Array.from({ length: n }, (_, i) => fx2(start + i * step));
  if (year <= 2) { const s = pick([2, 5, 10]); seq = run(s * R(1, 6), s); rule = `Count on in ${s}s`; }
  else if (year === 3) { const s = pick([3, 4, 5]); if (Math.random() < 0.5) { seq = run(s * R(2, 6), s); rule = `Count on in ${s}s`; } else { seq = run(s * R(8, 12), -s); rule = `Count back in ${s}s`; } }
  else if (year === 4) { const s = pick([7, 8, 9, 25]); if (Math.random() < 0.5) { seq = run(s * R(2, 5), s); rule = `Count on in ${s}s`; } else { seq = run(s * R(8, 11), -s); rule = `Count back in ${s}s`; } }
  else if (year === 5) { if (Math.random() < 0.4) { const a = R(2, 6); seq = [a, a * 2, a * 4, a * 8, a * 16]; rule = 'Double each time'; } else { const s = pick([11, 12, 15, 50]); seq = run(s * R(2, 5), s); rule = `Count on in ${s}s`; } }
  else { const s = pick([0.2, 0.25, 0.5, 1.5]); seq = run(fx2(s * R(1, 4)), s); rule = `Add ${s} each time`; topic = 'Decimals'; }
  const order = shuffle(seq.map((v, i) => i));
  return { kind: 'bolts', stat: 'suspension', title: 'Head bolts', topic, story: `Tighten the bolts in pattern order. ${rule}, starting from ${fmt(seq[0])}.`,
    html: `<div class="wz-bolts"><div class="head"></div>${order.map((si, k) => `<button class="bolt" data-i="${si}" style="--a:${k * 72 - 90}deg"><i></i><b>${fmt(seq[si])}</b></button>`).join('')}<div class="wz-eq" id="bl-n">0 of 5 tight</div></div>`,
    mount(root, fx) {
      let next = 0, miss = 0, done = false; const working = `${rule}: ${seq.map(fmt).join(', ')}`;
      root.querySelector('.wz-bolts').addEventListener('click', e => { const b = e.target.closest('.bolt'); if (!b || done || b.classList.contains('tight')) return;
        if (+b.dataset.i === next) { b.classList.add('tight'); fx.sound.ratchet(next); next++; root.querySelector('#bl-n').textContent = `${next} of 5 tight`;
          if (next === seq.length) { done = true; fx.auto({ right: miss <= 1, working }); } }
        else { miss++; fx.sound.deny(); b.animate([{ transform: 'rotate(var(--a)) translateY(calc(-1*var(--r))) rotate(calc(-1*var(--a))) translateX(-.3rem)' }, { transform: 'rotate(var(--a)) translateY(calc(-1*var(--r))) rotate(calc(-1*var(--a))) translateX(.3rem)' }], { duration: 70, iterations: 3 }); } });
      return { check: () => ({ right: done && miss <= 1, working }) };
    } };
}

// 5. parts counter: pay the exact price from notes and coins
function pay(year) {
  let price, den;
  if (year <= 2) { price = R(6, 19) * 100; den = [1000, 500, 200, 100]; }
  else if (year === 3) { price = R(11, 45) * 100 + pick([0, 50, 50]); den = [2000, 1000, 500, 200, 100, 50]; }
  else if (year === 4) { price = R(12, 48) * 100 + pick([10, 20, 30, 40, 60, 70, 80, 90]); den = [2000, 1000, 500, 200, 100, 50, 20, 10]; }
  else { price = R(year === 5 ? 21 : 52, year === 5 ? 68 : 98) * 100 + R(1, 19) * 5; den = [5000, 2000, 1000, 500, 200, 100, 50, 20, 10, 5]; }
  const [part, many] = pick([['fork oil', 0], ['a brake lever', 0], ['a new chain', 0], ['an air filter', 0], ['a set of spokes', 0], ['a spark plug', 0], ['new grips', 1], ['a tyre tube', 0], ['brake pads', 1]]);
  const best = []; let left = price; for (const d of den) while (left >= d) { best.push(d); left -= d; }
  const working = best.map(cents).join(' + ') + ' = ' + cents(price);
  const showTotal = year <= 3;
  return { kind: 'pay', stat: 'power', title: 'Parts counter', topic: 'Money', story: `You need ${part}. ${many ? 'They cost' : 'It costs'} ${cents(price)}. Put the exact money on the counter.`,
    html: `<div class="wz-pay"><div class="till">${den.map(d => `<button class="cash ${d >= 500 ? 'note' : 'coin'} ${d === 100 || d === 200 ? 'gold' : ''} n${d}" data-d="${d}">${cents(d)}</button>`).join('')}</div>
      <div class="counter"><div class="lab">On the counter ${showTotal ? '<b id="py-t">$0</b>' : '<b id="py-t"></b>'}</div><div class="laid" id="py-l"><span class="hint">Tap notes and coins. Tap one here to take it back</span></div></div></div>`,
    mount(root, fx) {
      const laid = []; const L = root.querySelector('#py-l'), T = root.querySelector('#py-t');
      const draw = () => { L.innerHTML = laid.length ? laid.map((d, i) => `<button class="cash sm ${d >= 500 ? 'note' : 'coin'} ${d === 100 || d === 200 ? 'gold' : ''} n${d}" data-i="${i}">${cents(d)}</button>`).join('') : '<span class="hint">Tap notes and coins. Tap one here to take it back</span>'; if (showTotal) T.textContent = cents(laid.reduce((a, b) => a + b, 0)).replace(/^0c$/, '$0'); else T.textContent = laid.length ? laid.length + (laid.length === 1 ? ' piece' : ' pieces') : ''; };
      root.querySelector('.till').addEventListener('click', e => { const b = e.target.closest('.cash'); if (!b || laid.length >= 14) return; laid.push(+b.dataset.d); fx.sound.chink(laid.length % 5); draw(); });
      L.addEventListener('click', e => { const b = e.target.closest('.cash'); if (!b) return; laid.splice(+b.dataset.i, 1); fx.sound.click(); draw(); });
      return { check: () => ({ right: laid.reduce((a, b) => a + b, 0) === price, working }) };
    } };
}

export const KINDS = { tyres, sprocket: sprockets, fuel, bolts, pay };
let lastKind = '';
export function makePuzzle(year, kind) {
  const names = Object.keys(KINDS);
  if (!KINDS[kind]) { do { kind = pick(names); } while (kind === lastKind); }
  lastKind = kind;
  return KINDS[kind](Math.min(6, Math.max(2, Math.round(+year) || 4)));
}
