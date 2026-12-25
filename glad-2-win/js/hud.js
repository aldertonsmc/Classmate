// Glad 2 Win: in-race HUD, touch controls and pause menu.
import { audio, buzz } from './audio.js';
import { KEYMAP, KEY_HELP } from './input.js';   // the one keyboard map: the HUD's help line, tacho and coach cards all read it
const ORD = n => ['', 'st', 'nd', 'rd'][n] || 'th';
export const fmtTime = (ms, dp = 1) => { if (ms == null || !isFinite(ms)) return '--:--.-'; const k = 10 ** dp, v = Math.floor(Math.max(0, ms) / 1000 * k) / k, m = Math.floor(v / 60), x = (v - m * 60).toFixed(dp); return m + ':' + (parseFloat(x) < 10 ? '0' : '') + x; };
const ICON = {
  pause: '<svg viewBox="0 0 24 24"><path d="M8 5v14M16 5v14"/></svg>',
  // lean buttons show the bike itself tilting: front wheel up for back, nose down for forward
  back: '<svg class="bk" viewBox="0 0 52 40"><path class="gnd" d="M4 37h44"/><g transform="rotate(-27 12 29)"><circle cx="12" cy="29" r="6.500"/><circle cx="38" cy="29" r="6.500"/><path d="M12 29l8-11h11l7 11M20 18l5 11M29 12l2.500 6M26 12h6M15 16h8"/></g><path class="ar" d="M46 16a14 14 0 0 0-9-11M37 5l1 5M37 5l5-1"/></svg>',
  fwd: '<svg class="bk" viewBox="0 0 52 40"><path class="gnd" d="M4 37h44"/><g transform="rotate(27 40 29)"><circle cx="14" cy="29" r="6.500"/><circle cx="40" cy="29" r="6.500"/><path d="M14 29l8-11h11l7 11M22 18l5 11M31 12l2.500 6M28 12h6M17 16h8"/></g><path class="ar" d="M6 14a14 14 0 0 1 10-10M16 4l-5 0M16 4l-1 5" transform="translate(30 4) rotate(95 11 9)"/></svg>',
};
const TACH = 14;

export function createHud(root, cb = {}) {
  root.innerHTML = `
    <div class="swipe"></div>
    <div class="pill hp h-pos">Pos<b class="p">1</b><sup class="o">st</sup><span class="of">/ 4</span></div>
    <div class="pill hp h-lap"><span class="l">Lap 1 / 3</span><b class="t">0:00.0</b></div>
    <div class="hp h-split"></div>
    <div class="pill hp h-nit"><span class="h-score"><em>Tricks</em><b>0</b></span><span class="nl">Nitro</span><div class="nbar"><i></i></div></div>
    <button class="ib h-pause" aria-label="Pause">${ICON.pause}</button>
    <div class="hp h-prog"></div>
    <div class="hp h-spd"><div class="tach">${'<i></i>'.repeat(TACH)}</div><b>0</b><span>KM/H</span></div>
    <div class="hp h-combo"><svg viewBox="0 0 60 60"><circle cx="30" cy="30" r="26"/><circle class="k" cx="30" cy="30" r="26"/></svg><b>x2</b><span>Combo</span></div>
    <div class="hp h-trick"></div>
    <div class="hp h-msg"></div>
    <div class="hp h-banner"><span></span></div>
    <div class="hp h-crash"><b></b><span>Back on the bike</span></div>
    <div class="h-gate" hidden><div class="gs-q"><small>Nitro gate</small><b></b><i class="gs-t"><u></u></i></div><div class="gs-a"></div><div class="gs-r"></div></div>
    <div class="h-coach" hidden><div class="cc"><small></small><b></b><span></span></div></div>
    <div class="hp h-keys">${KEY_HELP.map(([a, k]) => `${k} ${a.replace(/ \(.*\)/, '').toLowerCase()}`).join(' · ')} · P pause</div>
    <div class="hp h-flip"><svg viewBox="0 0 60 60"><circle cx="30" cy="30" r="25"/><circle class="k" cx="30" cy="30" r="25" pathLength="100"/></svg><b>Flip</b></div>
    <button class="tc t-lb" data-k="back">${ICON.back}<em>Back</em></button>
    <button class="tc t-lf" data-k="fwd">${ICON.fwd}<em>Fwd</em></button>
    <button class="tc t-brk" data-k="brake">Brake</button>
    <button class="tc t-nit" data-k="nitro">Nitro</button>
    <button class="tc t-trk" data-k="trick">Trick<em>tap or swipe</em></button>
    <button class="tc t-gas" data-k="gas">Gas</button>
    <div class="pause" hidden><h2>Paused</h2>
      <button class="btn pri" data-p="resume">Resume</button><button class="btn" data-p="restart">Restart</button>
      <button class="btn" data-p="mute">Sound: on</button><button class="btn" data-p="quit">Quit race</button></div>`;
  const $ = s => root.querySelector(s);
  const el = { p: $('.h-pos .p'), o: $('.h-pos .o'), of: $('.h-pos .of'), posPill: $('.h-pos'), l: $('.h-lap .l'), t: $('.h-lap .t'), nb: $('.nbar'), ni: $('.nbar i'), prog: $('.h-prog'), spd: $('.h-spd b'), tach: [...root.querySelectorAll('.tach i')],
    trick: $('.h-trick'), msg: $('.h-msg'), pause: $('.pause'), trk: $('.t-trk'), nit: $('.t-nit'), keys: $('.h-keys'), score: $('.h-score'), scoreB: $('.h-score b'), combo: $('.h-combo'), comboB: $('.h-combo b'), comboK: $('.h-combo .k'), split: $('.h-split'), banner: $('.h-banner') };
  const flipEl = $('.h-flip'), flipK = $('.h-flip .k'), flipB = $('.h-flip b');
  let game = null, paused = false, active = false, airborne = false, lastPos = 0, trickTimer = 0, msgTimer = 0, comboTimer = 0, mode = 'race', score = 0, shown = 0, bestLap = 0, laps = 0, tachLit = -1, lastLap = 1;
  const held = { gas: false, brake: false, back: false, fwd: false, nitro: false };
  const keys = { gas: false };
  let trickDir = null, trickClear = 0;
  const isTouch = () => matchMedia('(pointer:coarse)').matches || 'ontouchstart' in window || /[?&]touch/.test(location.search);
  root.classList.toggle('touch', isTouch());
  window.addEventListener('touchstart', () => root.classList.add('touch'), { once: true, passive: true });

  function push() {
    if (!game || !active) return;
    game.setInput({ gas: held.gas ? 1 : 0, brake: held.brake ? 1 : 0, lean: (held.fwd ? 1 : 0) - (held.back ? 1 : 0), trick: trickDir, nitro: held.nitro });
  }
  function doTrick(dir) {
    if (!airborne) return;
    trickDir = dir; push(); clearTimeout(trickClear); buzz(12);
    trickClear = setTimeout(() => { trickDir = null; push(); }, 260);
  }
  // buttons: pointer events give true multi-touch
  root.querySelectorAll('.tc').forEach(b => {
    const k = b.dataset.k; let sx = 0, sy = 0, swiped = false;
    const up = e => { if (!b.classList.contains('down')) return; b.classList.remove('down');
      if (k === 'trick') { if (!swiped) doTrick('up'); } else { held[k] = false; push(); } };
    b.addEventListener('pointerdown', e => { e.preventDefault(); audio.unlock(); try { b.setPointerCapture(e.pointerId); } catch (x) {}
      b.classList.add('down'); sx = e.clientX; sy = e.clientY; swiped = false; buzz(k === 'gas' ? 6 : 10);
      if (k !== 'trick') { held[k] = true; if (k === 'nitro' && b.classList.contains('ready')) { audio.nitro(); buzz([15, 30, 40]); } push(); } });
    b.addEventListener('pointermove', e => { if (k !== 'trick' || swiped || !b.classList.contains('down')) return;
      const dx = e.clientX - sx, dy = e.clientY - sy; if (Math.hypot(dx, dy) > 26) { swiped = true; doTrick(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up')); } });
    b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('lostpointercapture', up);
    b.addEventListener('contextmenu', e => e.preventDefault());
  });
  // swipe anywhere on the right half while airborne
  const sw = $('.swipe'); const sws = new Map();
  sw.addEventListener('pointerdown', e => { sws.set(e.pointerId, [e.clientX, e.clientY]); });
  sw.addEventListener('pointermove', e => { const s = sws.get(e.pointerId); if (!s) return; const dx = e.clientX - s[0], dy = e.clientY - s[1];
    if (Math.hypot(dx, dy) > 30) { sws.delete(e.pointerId); doTrick(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up')); } });
  ['pointerup', 'pointercancel'].forEach(n => sw.addEventListener(n, e => sws.delete(e.pointerId)));

  $('.h-pause').addEventListener('click', () => setPaused(true));
  el.pause.addEventListener('click', e => { const a = e.target.closest('[data-p]')?.dataset.p; if (!a) return; audio.click();
    if (a === 'resume') setPaused(false);
    else if (a === 'mute') { audio.toggleMute(); syncMute(); }
    else if (a === 'restart') { setPaused(false, true); cb.onRestart && cb.onRestart(); }
    else if (a === 'quit') { setPaused(false, true); cb.onQuit && cb.onQuit(); } });
  const syncMute = () => { el.pause.querySelector('[data-p=mute]').textContent = 'Sound: ' + (audio.muted ? 'off' : 'on'); };
  function setPaused(p, silent) {
    if (!active && p) return; paused = p; el.pause.hidden = !p; syncMute(); audio.duck(p);
    if (!game) return;
    if (p) { game.pause(); audio.setEngine({ rpm0to1: 0.05, load0to1: 0, speed0to1: 0 }); } else if (!silent) game.resume();
  }
  window.addEventListener('keydown', e => { if (!active) return;
    if (e.key === 'p' || e.key === 'P' || e.key === 'Escape') { setPaused(!paused); e.preventDefault(); }
    if (KEYMAP.gas.includes(e.code)) keys.gas = true; });
  window.addEventListener('keyup', e => { if (KEYMAP.gas.includes(e.code)) keys.gas = false; });
  document.addEventListener('visibilitychange', () => { if (document.hidden && active && !paused) setPaused(true); });
  window.addEventListener('blur', () => { for (const k in held) held[k] = false; keys.gas = false; push(); });

  function setScore(v, bump) { score = v; if (bump || v !== shown) { shown = v; el.scoreB.textContent = v.toLocaleString('en-AU'); if (bump) el.score.animate([{ transform: 'scale(1.3)', filter: 'brightness(2)' }, { transform: 'none', filter: 'none' }], { duration: 380, easing: 'ease-out' }); } }
  let heldBanner = null;   // a banner called while a nitro gate is up waits for the gate to clear, so it never sits over the gate boards
  function banner(text, cls = '', ms = 1900) { if (gate && cls !== 'final') { heldBanner = [text, cls, Math.min(ms, 1400), performance.now()]; return; } el.banner.className = 'hp h-banner ' + cls; el.banner.firstChild.textContent = text; void el.banner.offsetWidth; el.banner.classList.add('show'); setTimeout(() => el.banner.classList.remove('show'), ms); }
  function onHud(e) {
    if (!active) return;
    if (e.position !== lastPos) { el.p.textContent = e.position; el.o.textContent = ORD(e.position);
      if (lastPos && e.of > 1 && e.timeMs > 1500) { const up = e.position < lastPos; el.posPill.animate([{ transform: 'scale(1.3)', background: up ? '#5fe08a' : '#ff5a4d' }, { transform: 'none' }], { duration: 450 });
        // name the rival when there is one beside us: "Rider 2 gets past!"
        const near = (e.rivals || []).filter(r => r.name).map(r => ({ n: r.name, d: r.progress - e.progress })).filter(r => (up ? r.d <= 0 : r.d > 0)).sort((a, b) => Math.abs(a.d) - Math.abs(b.d))[0];
        if (e.position > 1 || !up) message(near ? (up ? `You pass ${near.n}! ${e.position}${ORD(e.position)}` : `${near.n} gets past! ${e.position}${ORD(e.position)}`) : `${up ? 'Up' : 'Down'} to ${e.position}${ORD(e.position)}`, 1400, up ? 'up' : 'dn');
        up ? audio.posUp() : audio.posDown(); }
      lastPos = e.position; }
    rivalCalls(e);
    el.of.textContent = '/ ' + e.of; el.posPill.style.visibility = e.of > 1 ? '' : 'hidden';
    el.l.textContent = `Lap ${Math.min(e.lap, e.laps)} / ${e.laps}`; el.t.textContent = fmtTime(e.timeMs);
    el.ni.style.width = Math.round(e.nitro * 100) + '%'; el.nb.classList.toggle('full', e.nitro >= 0.99); el.nit.classList.toggle('ready', e.nitro > 0.15);
    el.spd.textContent = Math.round(e.speedKmh);
    if (e.trickPoints != null && e.trickPoints !== score && !flying) setScore(e.trickPoints);
    airborne = !!e.airborne; el.trk.classList.toggle('air', airborne);
    if (e.holdMs > 0) { el.msg.className = 'hp h-msg dn'; el.msg.textContent = 'Fair play: go in ' + (e.holdMs / 1000).toFixed(1); held0 = true; } else if (held0) { held0 = false; message('Go!', 900, 'up'); }
    // flip cue, when the game sends one (`flip`: null, a number of turns, or { progress, turns, total, release }): the ring fills as the bike
    // rotates and goes green when letting go will land it
    if (e.flip != null) { const f = typeof e.flip === 'object' ? e.flip : { progress: e.flip }, turn = Math.abs(+(f.total ?? ((f.turns || 0) + (f.progress ?? f.turn ?? 0)))), part = turn % 1, ok = !!(f.release ?? f.ok ?? f.window ?? (turn > 0.25 && (part > 0.82 || part < 0.06)));
      const on = airborne && turn > 0.06; flipEl.classList.toggle('show', on); if (on) { flipEl.classList.toggle('ok', ok); flipK.style.strokeDashoffset = 100 - Math.min(100, (ok && part < 0.06 ? 1 : part) * 100); flipB.textContent = ok ? 'Let go!' : turn >= 1 ? 'x' + (Math.floor(turn) + 1) : 'Flip'; } }
    else if (flipEl.classList.contains('show')) flipEl.classList.remove('show');
    // progress strip
    const dots = [...(e.rivals || []).map(r => r.progress), e.progress];
    while (el.prog.children.length < dots.length) el.prog.appendChild(document.createElement('i'));
    while (el.prog.children.length > dots.length) el.prog.lastChild.remove();
    dots.forEach((p, i) => { const d = el.prog.children[i]; d.className = i === dots.length - 1 ? 'me' : ''; d.style.left = (Math.max(0, Math.min(1, p)) * 100) + '%'; });
    // revs: the game's own rpm when it sends one, otherwise four fake gears from road speed
    const s = Math.max(0, Math.min(1, e.speedKmh / 120)), gear = Math.min(3, Math.floor(s * 4)), within = s * 4 - gear;
    const gas = e.throttle != null ? e.throttle : (held.gas || keys.gas ? 1 : 0);
    const rpm = e.rpm != null ? e.rpm : (e.speedKmh < 3 ? 0.08 + (gas ? 0.3 : 0) : 0.3 + within * 0.55 + gear * 0.05);
    const lit = Math.round(rpm * TACH);
    if (lit !== tachLit) { tachLit = lit; el.tach.forEach((t, i) => t.classList.toggle('on', i < lit)); }
    audio.setEngine({ rpm0to1: rpm, load0to1: gas, airborne, speed0to1: s });
  }
  let flying = false, held0 = false;
  function flyPoints(pts) { // the points leave the trick name and land on the score
    const from = el.trick.querySelector('small') || el.trick, a = from.getBoundingClientRect(), b = el.scoreB.getBoundingClientRect();
    const f = document.createElement('div'); f.className = 'hp fly'; f.textContent = '+' + pts; root.appendChild(f);
    f.style.left = a.left + 'px'; f.style.top = a.top + 'px'; flying = true; const target = score + pts;
    f.animate([{ transform: 'none', opacity: 1 }, { transform: `translate(${(b.left - a.left) * 0.5}px,${(b.top - a.top) * 0.2 - 20}px) scale(1.25)`, opacity: 1, offset: 0.45 }, { transform: `translate(${b.left - a.left}px,${b.top - a.top}px) scale(.5)`, opacity: 0.9 }], { duration: 620, delay: 280, easing: 'cubic-bezier(.5,0,.8,.4)', fill: 'both' })
      .onfinish = () => { f.remove(); flying = false; setScore(target, true); audio.coin(6); };
  }
  function showCombo(n) {
    clearTimeout(comboTimer);
    if (n < 2) { el.combo.classList.remove('show'); return; }
    el.comboB.textContent = 'x' + n; el.combo.classList.add('show'); el.combo.style.setProperty('--k', Math.min(1, n / 6));
    el.combo.animate([{ transform: 'scale(1.45) rotate(-8deg)' }, { transform: 'none' }], { duration: 300, easing: 'cubic-bezier(.2,1.6,.4,1)' }); audio.combo(n);
  }
  function onTrick(e) {
    if (!active) return;
    clearTimeout(trickTimer); el.trick.className = 'hp h-trick';
    if (e.state === 'start') { audio.whoosh(); showCombo(e.combo || 1);
      el.trick.innerHTML = `<div class="t">${esc(e.name)}<small>+${e.points}</small></div>`;
    } else {
      const l = e.landed;
      if (l === 'crash') { el.trick.innerHTML = `<div class="c cr">Bailed</div>`; showCombo(0); }
      else { el.trick.innerHTML = `<div class="t ${l === 'perfect' ? 'pft' : ''}">${l === 'perfect' ? 'Perfect!' : esc(e.name || 'Landed')}<small>+${e.points}</small></div><div class="c ${l === 'perfect' ? 'pf' : ''}">${l === 'perfect' ? esc(e.name || '') + ' · nitro up' : 'Landed'}${e.combo > 1 ? ' · combo x' + e.combo : ''}</div>`;
        audio.thud(l === 'perfect' ? 0.4 : 0.8); buzz(l === 'perfect' ? [20, 30, 20] : 30); if (l === 'perfect') audio.perfect();
        if (e.points) flyPoints(e.points); comboTimer = setTimeout(() => el.combo.classList.remove('show'), 1600); }
    }
    void el.trick.offsetWidth; el.trick.classList.add('show');
    trickTimer = setTimeout(() => el.trick.classList.add('out'), e.state === 'start' ? 1600 : 1300);
  }
  function onLap(e) {
    if (!active || !e) return; audio.lap();
    const done = e.lapMs, total = e.laps || laps, next = e.lap != null ? (e.lapMs != null ? e.lap + 1 : e.lap) : lastLap + 1; lastLap = next;
    if (done) { const prev = bestLap, d = prev ? done - prev : null; if (!prev || done < prev) bestLap = done;
      el.split.innerHTML = `<span>Lap ${e.lap}</span><b>${fmtTime(done, 2)}</b>${d != null ? `<em class="${d <= 0 ? 'ok' : 'no'}">${d <= 0 ? '−' : '+'}${(Math.abs(d) / 1000).toFixed(2)}</em>` : ''}${d != null && d < 0 ? '<i>Best lap</i>' : ''}`;
      el.split.classList.add('show'); setTimeout(() => el.split.classList.remove('show'), 3200); }
    if (total && next === total && total > 1) banner('Final lap', 'final'); else if (total && next <= total) message('Lap ' + next, 1200);
  }
  // friendly crash tag, a different one each time
  const STACKS = ['Stacked it!', 'Ate dirt!', 'Big stack!', 'Bit the dust!', 'Yard sale!', 'Dusted!', 'Whoops!', 'Lawn dart!'];
  let lastStack = -1, crashTimer = 0; const crashEl = $('.h-crash');
  function crashTag() { let i; do { i = Math.floor(Math.random() * STACKS.length); } while (i === lastStack); lastStack = i;
    crashEl.firstElementChild.textContent = STACKS[i]; crashEl.classList.remove('show'); void crashEl.offsetWidth; crashEl.classList.add('show'); crashEl.style.setProperty('--r', (Math.random() * 8 - 4).toFixed(1) + 'deg');
    clearTimeout(crashTimer); crashTimer = setTimeout(() => crashEl.classList.remove('show'), 1500); }
  // first-race teaching: a freeze-frame card that waits for the one input it asks for (button or key)
  const coachEl = $('.h-coach'); let coachDone = null;
  const COACH_KEYS = { gas: KEYMAP.gas, back: KEYMAP.leanBack, fwd: KEYMAP.leanForward, brake: KEYMAP.brake, trick: [...KEYMAP.trickUp, ...KEYMAP.trickDown, ...KEYMAP.trickLeft, ...KEYMAP.trickRight], nitro: KEYMAP.nitro };
  function coach(o) {
    coachOff();
    return new Promise(res => {
      const btn = root.querySelector(`.tc[data-k="${o.key}"]`), t0 = performance.now();
      coachEl.querySelector('small').textContent = `Tip ${o.step} of ${o.of}`; coachEl.querySelector('b').textContent = o.title; coachEl.querySelector('span').textContent = o.text;
      coachEl.dataset.k = o.key; coachEl.hidden = false; root.classList.add('coaching'); btn && btn.classList.add('teach');
      const fin = () => { if (coachDone !== fin) return; coachDone = null; clearTimeout(tm); removeEventListener('keydown', onKey, true); btn && btn.removeEventListener('pointerdown', onBtn); btn && btn.classList.remove('teach'); root.classList.remove('coaching'); coachEl.hidden = true; res(); };
      const ok = () => performance.now() - t0 > 350;   // ignore a thumb that was already on the way down
      const onKey = e => { if ((COACH_KEYS[o.key] || []).includes(e.code) && ok()) fin(); };
      const onBtn = () => { if (ok()) { if (o.key === 'trick') airborne = true; fin(); } else setTimeout(fin, 350); };
      addEventListener('keydown', onKey, true); btn && btn.addEventListener('pointerdown', onBtn);
      const tm = setTimeout(fin, o.auto || 9000); coachDone = fin;
    });
  }
  function coachOff() { if (coachDone) coachDone(); }
  // ---- nitro gate: a quick question on a straight. Three answers are three gates; tap one (or step up and down) to line up for it.
  const gateEl = $('.h-gate'), gQ = gateEl.querySelector('.gs-q b'), gA = gateEl.querySelector('.gs-a'), gR = gateEl.querySelector('.gs-r'), gT = gateEl.querySelector('.gs-t u');
  let gate = null, gateTm = 0;
  const gateKeys = e => { if (!gate || gate.done || paused) return; const k = { Digit1: 0, Digit2: 1, Digit3: 2, Numpad1: 0, Numpad2: 1, Numpad3: 2 }[e.code];
    if (k != null && k < gate.n) { e.preventDefault(); e.stopPropagation(); gatePick(k); } };
  function gatePick(i) { if (!gate || gate.done) return; gate.sel = i; [...gA.children].forEach((b, k) => b.classList.toggle('sel', k === i)); buzz(10); audio.tick(); gate.onPick && gate.onPick(i); }
  gA.addEventListener('pointerdown', e => { const b = e.target.closest('.ga'); if (!b) return; e.preventDefault(); if (b.dataset.step) gatePick(Math.max(0, Math.min(gate.n - 1, (gate.sel ?? 1) + +b.dataset.step))); else gatePick(+b.dataset.i); });
  function gateShow(o) {   // { prompt, choices, timeoutMs, onPick(i), keys:true when the HUD should listen for 1 2 3 }
    clearTimeout(gateTm); gate = { n: o.choices.length, sel: null, done: false, onPick: o.onPick, t0: performance.now() };
    gQ.textContent = o.prompt; gR.textContent = ''; gateEl.className = 'h-gate show'; el.banner.classList.remove('show'); root.classList.add('gate-up');
    gA.innerHTML = `<button class="ga stp" data-step="-1" aria-label="Gate up"><svg viewBox="0 0 24 24"><path d="M6 15l6-6 6 6"/></svg></button>` + o.choices.map((c, i) => `<button class="ga" data-i="${i}"><kbd>${i + 1}</kbd>${esc(c)}</button>`).join('') + `<button class="ga stp" data-step="1" aria-label="Gate down"><svg viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg></button>`;
    gateEl.hidden = false; gT.style.transition = 'none'; gT.style.transform = 'scaleX(1)'; void gT.offsetWidth; gT.style.transition = `transform ${o.timeoutMs || 4000}ms linear`; gT.style.transform = 'scaleX(0)';
    if (o.keys) addEventListener('keydown', gateKeys, true);
    audio.blip?.();
  }
  function gateSelect(i) { if (gate && !gate.done && i != null && i >= 0) { gate.sel = i; [...gA.children].forEach(b => b.classList.toggle('sel', +b.dataset.i === i)); } }
  function gateResult(right, text, answerIndex) {   // right: NITRO!; otherwise the sum with its answer stays up for a moment
    if (!gate || gate.done) return; gate.done = true; removeEventListener('keydown', gateKeys, true);
    [...gA.children].forEach(b => { if (b.dataset.i != null) b.classList.add(+b.dataset.i === answerIndex ? 'good' : +b.dataset.i === gate.sel ? 'badc' : 'fade'); });
    gateEl.classList.add(right ? 'won' : 'lost'); gR.textContent = text;
    if (right) { audio.right?.(); audio.nitro?.(); buzz([20, 30, 60]); } else audio.wrong?.();
    gateTm = setTimeout(gateOff, right ? 1700 : 2600);
  }
  function gateOff() { clearTimeout(gateTm); removeEventListener('keydown', gateKeys, true); gate = null; gateEl.classList.remove('show'); gateEl.hidden = true; root.classList.remove('gate-up'); if (heldBanner) { const h = heldBanner; heldBanner = null; if (active && performance.now() - h[3] < 9000) banner(h[0], h[1], h[2]); } }
  // ---- rivals by name: who takes the lead, who gets past
  let lead = '', order = '';
  function rivalCalls(e) {
    if (!e.rivals || !e.rivals.length || e.timeMs < 2500 || e.of < 2) { lead = ''; order = ''; return; }
    const top = e.rivals.reduce((a, r) => (r.progress > a.progress ? r : a), { name: '', progress: e.progress }), ahead = e.rivals.filter(r => r.progress > e.progress).map(r => r.name).sort().join('|');
    const first = top.name || 'me';
    if (lead && first !== lead && first !== 'me' && e.progress < 0.97) { message(`${first} takes the lead!`, 1700, 'dn rv'); }
    else if (order !== '' && lead && first === 'me' && lead !== 'me') message(`You pass ${lead}. In the lead!`, 1700, 'up rv');
    lead = first; order = ahead || ' ';
  }
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  function message(text, ms = 1500, cls = '') { clearTimeout(msgTimer); el.msg.className = 'hp h-msg ' + cls; el.msg.textContent = text; el.msg.animate([{ opacity: 0, transform: 'scale(1.6) skewX(-8deg)' }, { opacity: 1, transform: 'none' }], { duration: 250 }); msgTimer = setTimeout(() => { el.msg.textContent = ''; }, ms); }

  return {
    attach(g) { game = g; g.on('hud', onHud); g.on('trick', onTrick);
      g.on('crash', () => { if (active) { audio.crash(); buzz([50, 40, 80]); showCombo(0); clearTimeout(msgTimer); el.msg.textContent = ''; crashTag(); } });
      g.on('lap', onLap); },
    show(m = 'race', n = 0) { mode = m; laps = n; if (n) el.l.textContent = `Lap 1 / ${n}`; active = true; paused = false; lastPos = 0; lastLap = 1; bestLap = 0; root.hidden = false; el.pause.hidden = true; el.trick.innerHTML = ''; el.msg.textContent = ''; el.t.textContent = '0:00.0';
      setScore(0); showCombo(0); gateOff(); lead = ''; order = ''; el.split.classList.remove('show'); root.classList.toggle('touch', isTouch() || root.classList.contains('touch'));
      el.keys.style.opacity = 1; setTimeout(() => { el.keys.style.opacity = 0; }, 9000); for (const k in held) held[k] = false; },
    gate: gateShow, gateSelect, gateResult, gateOff, get gateOpen() { return !!gate && !gate.done; },
    hide() { coachOff(); gateOff(); lead = ''; order = ''; active = false; root.hidden = true; el.pause.hidden = true; },
    freeze() { active = false; },
    message, banner, coach, coachOff, crashTag, get paused() { return paused; }, get isTouch() { return root.classList.contains('touch'); },
  };
}
