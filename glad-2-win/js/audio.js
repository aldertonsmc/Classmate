// Glad 2 Win: all sound is synthesised with WebAudio. Nothing is loaded. Starts on the first tap.
import { store } from './store.js';
let ctx = null, master = null, sfx = null, mus = null, eng = null, noiseBuf = null, shaper = null;
let muted = false, vol = { music: 0.5, sfx: 0.85 };
try { muted = !!store.settings.mute; vol.music = store.settings.music ?? 0.5; vol.sfx = store.settings.sfx ?? 0.85; } catch (e) {}
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));

function ensure() {
  if (ctx) return ctx;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  try {
    ctx = new AC();
    master = ctx.createGain(); master.gain.value = muted ? 0 : 0.9;
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 5; comp.attack.value = 0.004; comp.release.value = 0.18;
    master.connect(comp); comp.connect(ctx.destination);
    sfx = ctx.createGain(); sfx.gain.value = vol.sfx; sfx.connect(master);
    mus = ctx.createGain(); mus.gain.value = vol.music * 0.6; mus.connect(master);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const curve = new Float32Array(513); for (let i = 0; i < 513; i++) { const x = i / 256 - 1; curve[i] = Math.tanh(x * 2.6); }
    shaper = curve;
  } catch (e) { ctx = null; }
  return ctx;
}
function tone(freq, dur, { type = 'sine', vol: v = 0.2, to = null, delay = 0, attack = 0.005, bus = null, at = null } = {}) {
  if (!ensure() || muted) return;
  const t = (at ?? ctx.currentTime) + delay, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(bus || sfx); o.start(t); o.stop(t + dur + 0.05);
}
function noise(dur, { vol: v = 0.3, from = 2000, to = 300, q = 1, type = 'bandpass', delay = 0, bus = null, at = null } = {}) {
  if (!ensure() || muted) return;
  const t = (at ?? ctx.currentTime) + delay, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = noiseBuf; s.loop = true; f.type = type; f.Q.value = q;
  f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(Math.max(30, to), t + dur);
  g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f); f.connect(g); g.connect(bus || sfx); s.start(t, Math.random()); s.stop(t + dur + 0.05);
}

// ---------- music: two short original beds, scheduled a little ahead of the clock ----------
const hz = n => 440 * 2 ** ((n - 69) / 12);
const SONGS = {
  // laid-back, wide open: plucked fifths over a soft pad
  menu: { bpm: 92, chords: [[50, 57, 62, 65, 69], [50, 57, 62, 65, 69], [46, 53, 58, 62, 65], [46, 53, 58, 62, 65], [41, 53, 57, 60, 65], [41, 53, 57, 60, 65], [48, 55, 60, 64, 67], [48, 55, 59, 62, 67]],
    step(c, s, bar, t, d) {
      if (s === 0) { tone(hz(c[0] - 12), d * 5, { type: 'triangle', vol: 0.16, bus: mus, at: t, attack: 0.02 }); tone(hz(c[0]), d * 7.5, { type: 'sine', vol: 0.05, bus: mus, at: t, attack: 0.4 }); tone(hz(c[2]) * 1.004, d * 7.5, { type: 'sine', vol: 0.04, bus: mus, at: t, attack: 0.5 }); }
      if (s === 5) tone(hz(c[0] - 12), d * 2, { type: 'triangle', vol: 0.1, bus: mus, at: t });
      const pat = bar % 4 === 3 ? [1, 2, 3, 4, 3, 4, 3, 2] : [1, 3, 2, 4, 3, 2, 3, null];
      const n = pat[s]; if (n != null) tone(hz(c[n] + 12), d * 1.6, { type: 'triangle', vol: s % 2 ? 0.035 : 0.055, bus: mus, at: t, attack: 0.004 });
      if (s === 0 || s === 4) tone(70, 0.18, { vol: 0.16, to: 40, bus: mus, at: t });
      if (s % 2) noise(0.05, { vol: 0.02, from: 7000, to: 5000, q: 0.7, bus: mus, at: t });
    } },
  // driving: eighth-note bass, four on the floor, a riff every second phrase
  race: { bpm: 136, chords: [[40, 52, 55, 59, 64], [40, 52, 55, 59, 64], [36, 52, 55, 60, 64], [38, 50, 54, 57, 62], [40, 52, 55, 59, 64], [43, 50, 55, 59, 62], [36, 52, 55, 60, 64], [38, 50, 54, 57, 62]],
    riff: [[64, null, 67, 64, null, 62, 64, null], [null, 59, 62, null, 64, null, 62, 59], [67, null, 64, 67, null, 69, 67, null], [66, null, 62, null, 57, 62, 66, null]],
    step(c, s, bar, t, d, loop) {
      const up = s === 3 || s === 6;
      bass(hz(c[0] + (up ? 12 : 0)), t, d * 0.9, s % 2 ? 0.1 : 0.14);
      if (s % 2 === 0) tone(120, 0.16, { vol: 0.3, to: 42, bus: mus, at: t });
      if (s === 2 || s === 6) { noise(0.12, { vol: 0.09, from: 2200, to: 900, q: 0.6, bus: mus, at: t }); tone(190, 0.07, { type: 'triangle', vol: 0.06, to: 120, bus: mus, at: t }); }
      if (s % 2) noise(0.035, { vol: 0.03, from: 8500, to: 6000, q: 0.8, bus: mus, at: t });
      if (s === 0) [c[2], c[3]].forEach(n => tone(hz(n), d * 3, { type: 'sawtooth', vol: 0.016, bus: mus, at: t, attack: 0.02 }));
      if (loop % 2 === 1 || bar >= 4) { const n = this.riff[bar % 4][s]; if (n != null) tone(hz(n + 12), d * 1.3, { type: 'square', vol: 0.022, bus: mus, at: t, attack: 0.005 }); }
    } },
};
function bass(f, t, dur, v) {
  const o = ctx.createOscillator(), lp = ctx.createBiquadFilter(), g = ctx.createGain();
  o.type = 'sawtooth'; o.frequency.value = f; lp.type = 'lowpass'; lp.Q.value = 4; lp.frequency.setValueAtTime(900, t); lp.frequency.exponentialRampToValueAtTime(180, t + dur);
  g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(lp); lp.connect(g); g.connect(mus); o.start(t); o.stop(t + dur + 0.02);
}
let song = null, songName = null, nextT = 0, stepI = 0, musTimer = 0;
function pump() {
  if (!ctx || !song || muted || vol.music <= 0.01 || ctx.state !== 'running') { if (ctx) nextT = Math.max(nextT, ctx.currentTime + 0.08); return; }
  const d = 30 / song.bpm;
  if (nextT < ctx.currentTime - 0.3) nextT = ctx.currentTime + 0.08;
  while (nextT < ctx.currentTime + 0.25) {
    const bars = song.chords.length, bar = Math.floor(stepI / 8) % bars, s = stepI % 8;
    try { song.step(song.chords[bar], s, bar, nextT, d, Math.floor(stepI / (8 * bars))); } catch (e) {}
    nextT += d; stepI++;
  }
}

// ---------- engine ----------
function makeEngine(kind) {
  const out = ctx.createGain(); out.gain.value = 0; out.connect(sfx);
  const nodes = [];
  const src = () => { const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true; s.start(0, Math.random()); nodes.push(s); return s; };
  // wind (all vehicles): opens up in the air
  const wind = ctx.createBiquadFilter(), windG = ctx.createGain(); wind.type = 'bandpass'; wind.frequency.value = 700; wind.Q.value = 0.5; windG.gain.value = 0;
  src().connect(wind); wind.connect(windG); windG.connect(sfx);
  // dirt hiss under the tyres
  const dirt = ctx.createBiquadFilter(), dirtG = ctx.createGain(); dirt.type = 'bandpass'; dirt.frequency.value = 900; dirt.Q.value = 0.6; dirtG.gain.value = 0;
  src().connect(dirt); dirt.connect(dirtG); dirtG.connect(sfx);
  const e = { kind, out, nodes, wind, windG, dirt, dirtG, motor: kind === 'mx', rpm: 0.1, thr: 0, lastThr: 0, pop: 0, click: 0 };
  if (e.motor) {
    // two-stroke: detuned saws plus an octave and a sub, driven hard, then through two moving "pipe" formants and a low-pass body
    const pre = ctx.createGain(); pre.gain.value = 0.5;
    const mk = (type, g) => { const o = ctx.createOscillator(), og = ctx.createGain(); o.type = type; og.gain.value = g; o.connect(og); og.connect(pre); o.start(); nodes.push(o); return o; };
    e.o = [mk('sawtooth', 0.5), mk('sawtooth', 0.42), mk('sawtooth', 0.22), mk('square', 0.3)];
    e.mult = [1, 1.012, 2.005, 0.5];
    const ws = ctx.createWaveShaper(); ws.curve = shaper; ws.oversample = '2x'; pre.connect(ws); e.pre = pre;
    const body = ctx.createBiquadFilter(); body.type = 'lowpass'; body.frequency.value = 600; body.Q.value = 1.2;
    const f1 = ctx.createBiquadFilter(); f1.type = 'bandpass'; f1.Q.value = 5; f1.frequency.value = 800;
    const f2 = ctx.createBiquadFilter(); f2.type = 'bandpass'; f2.Q.value = 7; f2.frequency.value = 2100;
    const g1 = ctx.createGain(), g2 = ctx.createGain(), gb = ctx.createGain(); g1.gain.value = 1.3; g2.gain.value = 0.7; gb.gain.value = 0.55;
    ws.connect(body); body.connect(gb); ws.connect(f1); f1.connect(g1); ws.connect(f2); f2.connect(g2);
    // the idle "ring-ding": an uneven tremolo that fades as revs rise
    const trem = ctx.createGain(); trem.gain.value = 1; const lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.type = 'square'; lfo.frequency.value = 9; lg.gain.value = 0; lfo.connect(lg); lg.connect(trem.gain); lfo.start(); nodes.push(lfo);
    [gb, g1, g2].forEach(n => n.connect(trem)); trem.connect(out);
    Object.assign(e, { body, f1, f2, lfo, lg });
  } else {
    // push bikes: tyre hum (a low tone plus narrow noise) and a freewheel that clicks when coasting
    const hum = ctx.createOscillator(), hg = ctx.createGain(); hum.type = 'triangle'; hum.frequency.value = 70; hg.gain.value = 0.25; hum.connect(hg); hg.connect(out); hum.start(); nodes.push(hum);
    const hf = ctx.createBiquadFilter(); hf.type = 'bandpass'; hf.Q.value = 6; hf.frequency.value = 300; src().connect(hf); hf.connect(out);
    Object.assign(e, { hum, hf });
  }
  return e;
}
function enginePop() { // overrun crackle
  if (!eng || !eng.motor || muted) return;
  noise(0.05 + Math.random() * 0.04, { vol: 0.12 + Math.random() * 0.12, from: 900 + Math.random() * 900, to: 300, q: 2.5 });
}

export const audio = {
  get muted() { return muted; },
  get volumes() { return vol; },
  unlock() { if (ensure() && ctx.state === 'suspended') ctx.resume().catch(() => {}); if (ctx && !musTimer) musTimer = setInterval(pump, 60); },
  setMuted(m) {
    muted = !!m; try { store.setSetting('mute', muted); } catch (e) {}
    if (master) master.gain.setTargetAtTime(muted ? 0 : 0.9, ctx.currentTime, 0.03);
  },
  toggleMute() { this.setMuted(!muted); return muted; },
  setVolume(kind, v) {
    vol[kind] = clamp(+v); try { store.setSetting(kind, vol[kind]); } catch (e) {}
    if (!ctx) return;
    if (kind === 'music') mus.gain.setTargetAtTime(vol.music * 0.6, ctx.currentTime, 0.05); else sfx.gain.setTargetAtTime(vol.sfx, ctx.currentTime, 0.05);
  },
  // 'menu' | 'race' | null. Changing bed fades the old one out with the bus.
  music(name) {
    if (name === songName) return; songName = name;
    if (!ensure()) { song = SONGS[name] || null; return; }
    const t = ctx.currentTime; mus.gain.cancelScheduledValues(t); mus.gain.setTargetAtTime(0, t, 0.08);
    setTimeout(() => { if (songName !== name) return; song = SONGS[name] || null; stepI = 0; nextT = ctx.currentTime + 0.1; mus.gain.setTargetAtTime(vol.music * 0.6, ctx.currentTime, 0.1); }, 320);
  },
  duck(on) { if (ctx) mus.gain.setTargetAtTime(vol.music * (on ? 0.22 : 0.6), ctx.currentTime, 0.2); },

  startEngine(kind = 'mx') {
    if (!ensure() || eng) return;
    eng = makeEngine(kind);
    this.setEngine({ rpm0to1: 0.08, load0to1: 0 });
  },
  // rpm0to1 and load0to1 (throttle) from the game's hud event; speed0to1 for tyre and wind noise
  setEngine({ rpm0to1 = 0, load0to1 = 0, airborne = false, speed0to1 = null } = {}) {
    if (!eng || !ctx) return;
    const t = ctx.currentTime, r = clamp(rpm0to1), l = clamp(load0to1), sp = speed0to1 == null ? r : clamp(speed0to1), e = eng;
    e.windG.gain.setTargetAtTime(airborne ? 0.05 + sp * 0.16 : sp * sp * 0.05, t, airborne ? 0.12 : 0.25);
    e.wind.frequency.setTargetAtTime(450 + sp * 900 + (airborne ? 300 : 0), t, 0.2);
    e.dirtG.gain.setTargetAtTime(airborne ? 0 : sp * (e.motor ? 0.05 : 0.08), t, 0.08);
    e.dirt.frequency.setTargetAtTime(500 + sp * 1700, t, 0.1);
    if (e.motor) {
      const f = 46 + r * r * 60 + r * 118;                       // about 2 800 to 13 400 rpm, one bang per turn
      e.o.forEach((o, i) => o.frequency.setTargetAtTime(f * e.mult[i], t, 0.045));
      e.body.frequency.setTargetAtTime(260 + r * 900 + l * 1500, t, 0.06);
      e.f1.frequency.setTargetAtTime(620 + r * 700 + l * 250, t, 0.06);
      e.f2.frequency.setTargetAtTime(1700 + r * 1500, t, 0.06);
      e.pre.gain.setTargetAtTime(0.28 + l * 0.5, t, 0.05);       // more drive on the gas: brighter, raspier
      e.lg.gain.setTargetAtTime(Math.max(0, 0.32 - r * 0.8) * (1 - l * 0.6), t, 0.08);
      e.lfo.frequency.setTargetAtTime(8 + r * 22, t, 0.1);
      e.out.gain.setTargetAtTime(0.05 + l * 0.085 + r * 0.035, t, 0.06);
      // shut the throttle at high revs and the pipe crackles
      const overrun = l < 0.15 && r > 0.35;
      if (overrun && t > e.pop) { enginePop(); e.pop = t + 0.05 + Math.random() * (0.32 - r * 0.2); }
      if (e.lastThr > 0.6 && l < 0.15 && r > 0.4) { enginePop(); setTimeout(enginePop, 70); }
    } else {
      const scoot = e.kind === 'scooter';
      e.hum.frequency.setTargetAtTime((scoot ? 110 : 62) + sp * (scoot ? 260 : 150), t, 0.1);
      e.hf.frequency.setTargetAtTime((scoot ? 700 : 320) + sp * (scoot ? 2600 : 1500), t, 0.1);
      e.out.gain.setTargetAtTime(airborne ? 0.012 : sp * (scoot ? 0.11 : 0.085), t, 0.08);
      // freewheel: clicks when coasting or in the air, faster with speed; the scooter's is a finer bearing tick
      if ((l < 0.2 || airborne) && sp > 0.04 && t > e.click && !muted) {
        tone(scoot ? 4200 : 2600 + Math.random() * 300, 0.012, { type: 'square', vol: scoot ? 0.018 : 0.045 });
        e.click = t + 1 / ((scoot ? 26 : 9) + sp * (scoot ? 50 : 34));
      }
    }
    e.lastThr = l;
  },
  stopEngine() {
    if (!eng) return; const e = eng; eng = null;
    try { const t = ctx.currentTime; [e.out, e.windG, e.dirtG].forEach(g => g.gain.setTargetAtTime(0, t, 0.08)); } catch (x) {}
    setTimeout(() => e.nodes.forEach(n => { try { n.stop(); } catch (x) {} }), 500);
  },
  blip() { if (eng && eng.motor) { this.setEngine({ rpm0to1: 0.55, load0to1: 1 }); setTimeout(() => this.setEngine({ rpm0to1: 0.12, load0to1: 0 }), 220); } },

  // ----- one shots
  click() { tone(660, 0.05, { type: 'square', vol: 0.06, to: 440 }); },
  select() { tone(520, 0.07, { type: 'triangle', vol: 0.14 }); tone(780, 0.1, { type: 'triangle', vol: 0.12, delay: 0.05 }); },
  back() { tone(420, 0.09, { type: 'triangle', vol: 0.12, to: 260 }); },
  deny() { tone(160, 0.16, { type: 'sawtooth', vol: 0.1, to: 110 }); },
  buy() { this.upgrade(); },
  // ratchet, then a bolt-on chime that climbs
  upgrade() { for (let i = 0; i < 6; i++) noise(0.03, { vol: 0.16, from: 3000 + i * 300, to: 1500, q: 3, delay: i * 0.045 }); [660, 880, 1320, 1760].forEach((f, i) => tone(f, 0.16, { type: 'triangle', vol: 0.13, delay: 0.3 + i * 0.06 })); noise(0.5, { vol: 0.06, from: 6000, to: 9000, q: 0.6, delay: 0.5 }); },
  ratchet(i = 0) { noise(0.035, { vol: 0.2, from: 2600 + i * 250, to: 1400, q: 3 }); noise(0.035, { vol: 0.16, from: 2900 + i * 250, to: 1400, q: 3, delay: 0.06 }); tone(300 + i * 60, 0.09, { type: 'triangle', vol: 0.1, delay: 0.1 }); },
  pour(level = 0.5) { noise(0.09, { vol: 0.07, from: 500 + level * 1600, to: 700 + level * 1800, q: 4 }); },
  air(level = 0.5) { noise(0.08, { vol: 0.06, from: 2500 + level * 3000, to: 5000, q: 1.2 }); },
  chink(i = 0) { tone(1900 + i * 120, 0.09, { type: 'triangle', vol: 0.1 }); tone(2850 + i * 90, 0.12, { type: 'sine', vol: 0.06, delay: 0.01 }); },
  right() { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.14, { type: 'triangle', vol: 0.16, delay: i * 0.06 })); },
  wrong() { tone(330, 0.18, { type: 'triangle', vol: 0.12, to: 262 }); tone(247, 0.3, { type: 'triangle', vol: 0.1, delay: 0.14 }); },   // gentle: a soft step down, not a buzzer
  tick() { tone(1400, 0.025, { type: 'square', vol: 0.03 }); },
  boostFill(k = 1) { tone(220, 0.5 * k + 0.15, { type: 'sawtooth', vol: 0.07, to: 220 + 900 * k }); noise(0.5 * k + 0.1, { vol: 0.08, from: 600, to: 600 + 4000 * k, q: 3 }); },
  beep(final = false) { tone(final ? 1320 : 660, final ? 0.6 : 0.16, { type: 'square', vol: 0.11 }); if (final) noise(0.5, { vol: 0.2, from: 4000, to: 600 }); },
  gate() { noise(0.18, { vol: 0.35, from: 1800, to: 200, type: 'lowpass' }); tone(90, 0.2, { vol: 0.35, to: 45 }); },
  whoosh() { noise(0.35, { vol: 0.22, from: 500, to: 3800, q: 2 }); },
  thud(strength = 0.6) { tone(110, 0.2, { vol: 0.3 + strength * 0.3, to: 38 }); noise(0.2, { vol: 0.15 + strength * 0.2, from: 900, to: 120, type: 'lowpass' }); },
  perfect() { tone(988, 0.1, { type: 'triangle', vol: 0.14 }); tone(1480, 0.22, { type: 'triangle', vol: 0.14, delay: 0.07 }); },
  combo(n = 2) { tone(440 * 2 ** (Math.min(n, 9) / 12), 0.1, { type: 'square', vol: 0.05 }); },
  crash() { noise(0.5, { vol: 0.4, from: 2500, to: 150, type: 'lowpass' }); tone(90, 0.35, { type: 'sawtooth', vol: 0.2, to: 40 }); },
  nitro() { noise(0.9, { vol: 0.25, from: 800, to: 5000, q: 3 }); tone(140, 0.8, { type: 'sawtooth', vol: 0.1, to: 420 }); },
  lap() { tone(784, 0.1, { type: 'square', vol: 0.08 }); tone(1175, 0.2, { type: 'square', vol: 0.08, delay: 0.1 }); },
  posUp() { tone(660, 0.08, { type: 'triangle', vol: 0.12 }); tone(990, 0.14, { type: 'triangle', vol: 0.12, delay: 0.07 }); },
  posDown() { tone(520, 0.12, { type: 'triangle', vol: 0.08, to: 390 }); },
  coin(i = 0) { tone(1200 + i * 40, 0.05, { type: 'square', vol: 0.04 }); },
  // a crowd going up: layered band-passed noise that swells and falls, with a few whistles on top
  cheer(k = 1) { for (let i = 0; i < 5; i++) noise(1.6 + i * 0.25, { vol: 0.1 * k, from: 700 + i * 260, to: 1500 + i * 380, q: 0.7, delay: i * 0.09 }); noise(2.4, { vol: 0.07 * k, from: 2600, to: 1800, q: 0.5, delay: 0.2 });
    [0.35, 0.8, 1.25].forEach((d, i) => tone(1500 + i * 260, 0.22, { type: 'sine', vol: 0.035 * k, to: 2300 + i * 200, delay: d })); },
  medal(rank = 3) { // 3 gold, 2 silver, 1 bronze, 0 none
    const seq = rank >= 3 ? [392, 523, 659, 784, 1047, 1319] : rank === 2 ? [392, 523, 659, 784] : rank === 1 ? [392, 494, 587] : [330, 294];
    seq.forEach((f, i) => { tone(f, i === seq.length - 1 ? 0.9 : 0.16, { type: 'sawtooth', vol: 0.08, delay: i * 0.11 }); tone(f / 2, 0.2, { type: 'triangle', vol: 0.12, delay: i * 0.11 }); if (i === seq.length - 1 && rank) { tone(f * 1.26, 0.9, { type: 'sawtooth', vol: 0.05, delay: i * 0.11 }); tone(f * 1.5, 0.9, { type: 'sawtooth', vol: 0.05, delay: i * 0.11 }); } });
    if (rank >= 2) noise(0.9, { vol: 0.08, from: 6000, to: 3000, q: 0.5, delay: seq.length * 0.11 - 0.1 });
    if (rank) { tone(80, 0.3, { vol: 0.3, to: 40, delay: seq.length * 0.11 - 0.11 }); }
  },
};
document.addEventListener('visibilitychange', () => { if (!ctx) return; if (document.hidden) ctx.suspend().catch(() => {}); else ctx.resume().catch(() => {}); });
export const buzz = p => { try { navigator.vibrate && navigator.vibrate(p); } catch (e) {} };
