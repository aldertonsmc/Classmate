// Stand-in for CORE's game.js with the same interface and fake events. Used with ?stub or when game.js is not there yet.
export const TRACKS = [
  { id: 'gibber-flats', name: 'Gibber Flats', region: 'Red Centre', lengthM: 620, laps: 2, difficulty: 1, parTimeMs: { gold: 52000, silver: 60000, bronze: 72000 } },
  { id: 'spinifex-run', name: 'Spinifex Run', region: 'Red Centre', lengthM: 780, laps: 2, difficulty: 2, parTimeMs: { gold: 64000, silver: 74000, bronze: 88000 } },
  { id: 'mesa-drop', name: 'Mesa Drop', region: 'Breakaway Country', lengthM: 900, laps: 3, difficulty: 3, parTimeMs: { gold: 98000, silver: 112000, bronze: 130000 } },
  { id: 'dry-creek', name: 'Dry Creek Whoops', region: 'Breakaway Country', lengthM: 840, laps: 3, difficulty: 4, parTimeMs: { gold: 96000, silver: 110000, bronze: 128000 } },
  { id: 'coolabah', name: 'Coolabah Jumps', region: 'Channel Country', lengthM: 960, laps: 3, difficulty: 4, parTimeMs: { gold: 104000, silver: 118000, bronze: 136000 } },
  { id: 'big-red', name: 'Big Red Dune', region: 'Channel Country', lengthM: 1100, laps: 3, difficulty: 5, parTimeMs: { gold: 120000, silver: 136000, bronze: 155000 } },
];
export const VEHICLES = [
  { id: 'mx', name: 'Trail Bike', blurb: 'Big power and long suspension. Eats whoops for breakfast.', base: { power: 0.7, grip: 0.55, suspension: 0.7, nitro: 0.45 } },
  { id: 'bmx', name: 'BMX', blurb: 'Light and flickable. Spins fast, lands tricks easily.', base: { power: 0.45, grip: 0.6, suspension: 0.4, nitro: 0.6 } },
  { id: 'scooter', name: 'Scooter', blurb: 'Tiny wheels, huge tricks. Tailwhips score double.', base: { power: 0.35, grip: 0.45, suspension: 0.3, nitro: 0.75 } },
];
export const TRICKS = [
  { id: 'superman', name: 'Superman', input: 'up', points: 400, vehicles: ['mx', 'bmx'] },
  { id: 'nohander', name: 'No Hander', input: 'down', points: 250, vehicles: ['mx', 'bmx', 'scooter'] },
  { id: 'whip', name: 'Whip', input: 'left', points: 300, vehicles: ['mx', 'bmx', 'scooter'] },
  { id: 'tailwhip', name: 'Tailwhip', input: 'right', points: 350, vehicles: ['bmx', 'scooter'] },
  { id: 'heelclicker', name: 'Heel Clicker', input: 'right', points: 350, vehicles: ['mx'] },
];
export const IS_STUB = true;
export const FEATURES = { lineup: false, rivalList: true, gates: true, character: false };   // the stub cannot draw riders, so the select screen shows its portraits   // what this game understands (the shell feature-detects)

export async function createGame(canvas, { onProgress } = {}) {
  const fast = /[?&]fast/.test(location.search);
  const g2 = canvas.getContext('2d');
  const load = n => { const i = new Image(); i.src = new URL('../art/' + n + '.webp', import.meta.url).href; return i; };
  const img = load('a-play'), key = load('a-key'), vimg = { mx: load('mx'), bmx: load('bmx'), scooter: load('scooter') };
  let sc = null;   // showcase state
  const cover = (im, w, h, s0 = 1, ay = 0.5) => { const s = Math.max(w / im.naturalWidth, h / im.naturalHeight) * s0; g2.drawImage(im, (w - im.naturalWidth * s) / 2, (h - im.naturalHeight * s) * ay, im.naturalWidth * s, im.naturalHeight * s); };
  const hue = hex => { const n = parseInt(String(hex || '#19b5a5').slice(1), 16), r = (n >> 16) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255, mx = Math.max(r, g, b), d = mx - Math.min(r, g, b); if (d < 0.08) return 'grayscale(1)'; let h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; return `hue-rotate(${Math.round((h * 60 + 360) % 360 - 185)}deg)`; };
  for (let i = 1; i <= 5; i++) { await new Promise(r => setTimeout(r, 60)); onProgress && onProgress(i / 5); }
  const subs = {}; const emit = (n, e) => (subs[n] || []).forEach(f => f(e));
  let race = null, st = null, raf = 0, input = { gas: 0, brake: 0, lean: 0, trick: null, nitro: false }, lastHud = 0, lastT = 0, disposed = false;
  function reset() {
    st = { running: false, paused: false, t: 0, prog: 0, speed: 0, nitro: 0.3, air: 0, airT: 2.5, lap: 1, lapT: 0, bestLap: 0, thr: 0, pts: 0, combo: 0, best: 0, perfect: 0, done: false, trickLock: false,
      gates: 0, nextGate: fast ? 1.2 : 5, gate: null,
      rivals: (Array.isArray(race.rivals) ? race.rivals.map(r => r.name) : ['Dusty', 'Bluey', 'Rocket']).map((name, i) => ({ name, progress: 0, pace: (0.85 + i * 0.07 + (race.difficulty || 0) * 0.15) })) };
  }
  function draw() {
    const w = canvas.width = canvas.clientWidth, h = canvas.height = canvas.clientHeight;
    if (sc) { // stand-in hero shot: key art, or the studio render of the chosen vehicle when one is asked for
      if (key.complete && key.naturalWidth) cover(key, w, h, 1.02, 0.14);
      const v = sc.plain || sc.lineup ? null : vimg[sc.vehicle];
      if (v && v.complete && v.naturalWidth) { g2.fillStyle = '#0b0d10aa'; g2.fillRect(0, 0, w, h); const vh = h * 0.72, vw = vh * v.naturalWidth / v.naturalHeight; g2.filter = hue(sc.colours && sc.colours.main); g2.drawImage(v, (w - vw) / 2 + (sc.shift || 0) * w * 0.5, (h - vh) / 2 + h * 0.03, vw, vh); g2.filter = 'none'; }
      return;
    }
    if (img.complete && img.naturalWidth) {
      const s = Math.max(w / img.naturalWidth, h / img.naturalHeight) * 1.06, ox = Math.sin(st ? st.prog * 40 : 0) * w * 0.02;
      g2.drawImage(img, (w - img.naturalWidth * s) / 2 + ox, (h - img.naturalHeight * s) / 2, img.naturalWidth * s, img.naturalHeight * s);
    } else { g2.fillStyle = '#5a2414'; g2.fillRect(0, 0, w, h); }
  }
  function frame(now) {
    if (disposed) return; raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - lastT) / 1000 || 0); lastT = now; draw();
    if (!st || !st.running || st.paused || st.done) return;
    st.t += dt; st.thr = input.gas > 0 || st.auto ? 1 : 0;
    const top = 60 + race.player.stats.power * 60 + (input.nitro && st.nitro > 0 ? 40 : 0);
    const want = input.gas > 0 || st.auto ? top : input.brake ? 0 : top * 0.4;
    st.speed += (want - st.speed) * dt * 1.6;
    if (input.nitro && st.nitro > 0) st.nitro = Math.max(0, st.nitro - dt * 0.4);
    const total = fast ? 4 : 24;
    st.prog += dt * (st.speed / 110) / total * (1 + (st.t < 2 ? race.startBoost * 0.5 : 0));
    st.rivals.forEach(r => { r.progress = Math.min(1, r.progress + dt * r.pace * 0.72 / total); });
    // nitro gates: a straight is announced, the shell offers three answers, the rider lines up for one
    if (!st.gate && st.gates < 3 && st.t > st.nextGate && st.air <= 0) { st.gates++; st.nextGate = st.t + (fast ? 3 : 9); emit('straight', { lengthM: 140, etaMs: 2500 }); }
    if (st.gate && now > st.gate.until) { const g = st.gate; st.gate = null; const right = g.pick === g.correctIndex; if (right) st.nitro = Math.min(1, st.nitro + 0.5); emit('gateResult', { index: g.pick ?? -1, correct: right, correctIndex: g.correctIndex, timeout: g.pick == null }); }
    st.airT -= dt;
    if (st.air > 0) {
      st.air -= dt;
      if (input.trick && !st.trickLock) {
        const tr = TRICKS.find(t => t.input === input.trick && t.vehicles.includes(race.player.vehicle)) || TRICKS[1];
        st.trickLock = true; st.combo++; st.cur = tr; emit('trick', { name: tr.name, points: tr.points, combo: st.combo, landed: null, state: 'start' });
      }
      if (st.air <= 0) {
        if (st.cur) { const pf = Math.random() < 0.6; const pts = st.cur.points * st.combo; st.pts += pts; st.best = Math.max(st.best, st.combo); if (pf) st.perfect++; st.nitro = Math.min(1, st.nitro + 0.25);
          emit('trick', { name: st.cur.name, points: pts, combo: st.combo, landed: pf ? 'perfect' : 'ok', state: 'landed' }); }
        else st.combo = 0;
        st.cur = null; st.trickLock = false; st.airT = 2 + Math.random() * 2;
      }
    } else if (st.airT <= 0 && st.speed > 30 && !st.gate) { st.air = 1.3; emit('takeoff', { preload: false }); }
    const lap = Math.min(race.laps, 1 + Math.floor(st.prog * race.laps));
    if (lap !== st.lap) { const lapMs = (st.t - st.lapT) * 1000 * (fast ? 14 : 2.4); st.lapT = st.t; st.bestLap = Math.min(st.bestLap || 1e9, lapMs); emit('lap', { lap: st.lap, laps: race.laps, lapMs, bestLapMs: st.bestLap }); st.lap = lap; }
    if (now - lastHud > 100) { lastHud = now; hud(); }
    if (st.prog >= 1) finish();
  }
  function hud() {
    const position = 1 + st.rivals.filter(r => r.progress > st.prog).length;
    emit('hud', { position, of: st.rivals.length + 1, lap: st.lap, laps: race.laps, timeMs: st.t * 1000, nitro: st.nitro, speedKmh: st.speed, airborne: st.air > 0, progress: Math.min(1, st.prog), rpm: st.speed < 3 ? 0.1 + st.thr * 0.3 : 0.3 + ((st.speed / 30) % 1) * 0.6, throttle: st.thr, trickPoints: st.pts, rivals: st.rivals.map(r => ({ name: r.name, progress: r.progress })) });
  }
  function finish() {
    st.done = true; hud();
    const scale = fast ? 14 : 2.4; const timeMs = Math.round(st.t * 1000 * scale);
    const results = st.rivals.map(r => ({ name: r.name, timeMs: Math.round(timeMs * st.prog / Math.max(0.2, r.progress)), isPlayer: false })).concat([{ name: race.player.name, timeMs, isPlayer: true }]).sort((a, b) => a.timeMs - b.timeMs);
    emit('finish', { position: results.findIndex(r => r.isPlayer) + 1, timeMs, bestLapMs: Math.round(timeMs / race.laps * 0.96), trickPoints: st.pts, bestCombo: st.best, perfectLandings: st.perfect, crashes: 0, results });
  }
  raf = requestAnimationFrame(frame);
  return {
    showcase(o = {}) { sc = Object.assign({ vehicle: 'mx', colours: {}, number: '8' }, o); st = null; },
    setShowcase(o = {}) { if (sc) Object.assign(sc, o); },
    setStartBoost(b) { if (race) race.startBoost = Math.max(0, Math.min(1, +b || 0)); },
    renderOnce() { draw(); },
    // nitro gates (round 6): offerGate after a 'straight' event; pickGate chooses a lane; the result comes at the gate
    offerGate(o = {}) { if (!st || st.done) return false; st.gate = { choices: o.choices || [], correctIndex: o.correctIndex, pick: null, until: performance.now() + Math.min(o.timeoutMs || 4000, fast ? 1500 : 9e9) }; emit('gateOffer', { choices: st.gate.choices, timeoutMs: o.timeoutMs || 4000 }); return true; },
    pickGate(i) { if (st && st.gate) { st.gate.pick = i; st.gate.until = Math.min(st.gate.until, performance.now() + 700); } },
    startRace(opts) { sc = null; race = Object.assign({ laps: 2, rivals: 3, difficulty: 0.3, startBoost: 0 }, opts); if (race.mode !== 'race') race.rivals = 0; reset(); if (race.mode !== 'race') st.rivals = []; st.auto = /[?&]auto/.test(location.search); setTimeout(() => emit('countdownReady', {}), 300); },
    go() { if (st) st.running = true; },
    setInput(i) { Object.assign(input, i); },
    pause() { if (st) st.paused = true; }, resume() { if (st) st.paused = false; },
    restart() { if (race) { reset(); st.auto = /[?&]auto/.test(location.search); } },
    dispose() { disposed = true; cancelAnimationFrame(raf); },
    on(n, f) { (subs[n] || (subs[n] = [])).push(f); },
  };
}
