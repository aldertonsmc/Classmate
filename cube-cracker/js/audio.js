// All sound is made in the browser with WebAudio. There are no sound files.
// The turn sound is the star: a crisp plastic click at the tap and a clack as the layer lands.
// A chain plays a little rising tune on top. Everything is voiced for a small phone speaker:
// the body of each sound sits between about 400 Hz and 5 kHz.
// Checked by numbers in /home/user/cc-work/tools/audio-check.cjs (audio.render draws any sound offline).

let ctx = null, master = null, comp = null, noiseBuf = null;
let muted = false, offline = false;
const VOLUME = 0.9;

function graph(c) {
  const cp = c.createDynamicsCompressor();
  cp.threshold.value = -14; cp.knee.value = 18; cp.ratio.value = 5;
  cp.attack.value = 0.002; cp.release.value = 0.12;
  const m = c.createGain();
  m.gain.value = VOLUME;
  m.connect(cp); cp.connect(c.destination);
  // One second of white noise, reused by every burst.
  const nb = c.createBuffer(1, c.sampleRate, c.sampleRate);
  const d = nb.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return { master: m, comp: cp, noiseBuf: nb };
}

function ensure() {
  if (ctx) return ctx;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  try {
    ctx = new AC({ latencyHint: "interactive" });
  } catch (e) { return null; }
  ({ master, comp, noiseBuf } = graph(ctx));
  master.gain.value = muted ? 0 : VOLUME;
  return ctx;
}

function ready() {
  if (offline) return ctx;
  const c = ensure();
  if (!c || muted) return null;
  if (c.state === "suspended") c.resume().catch(() => {});
  return c;
}

const rnd = (a, b) => a + Math.random() * (b - a);
const semi = (n) => Math.pow(2, n / 12);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// A short burst of filtered noise.
function burst(t, { type = "bandpass", freq = 2400, q = 1.2, dur = 0.03, gain = 0.5, attack = 0.001, to = 0 }) {
  const src = ctx.createBufferSource(); src.buffer = noiseBuf;
  const f = ctx.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = q;
  if (to) f.frequency.exponentialRampToValueAtTime(to, t + attack + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(gain, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + dur);
  src.connect(f); f.connect(g); g.connect(master);
  src.start(t, Math.random() * 0.5); src.stop(t + attack + dur + 0.02);
}

// A pitched voice with a simple envelope and optional glide.
function tone(t, { type = "sine", freq = 440, to = null, glide = 0.05, dur = 0.12, gain = 0.2, attack = 0.003, detune = 0, lp = 0 }) {
  const o = ctx.createOscillator(); o.type = type; o.detune.value = detune;
  o.frequency.setValueAtTime(freq, t);
  if (to) o.frequency.exponentialRampToValueAtTime(to, t + glide);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(gain, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + dur);
  if (lp) {
    const f = ctx.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = lp;
    o.connect(f); f.connect(g);
  } else o.connect(g);
  g.connect(master);
  o.start(t); o.stop(t + attack + dur + 0.03);
}

// Bell-like ding: a fundamental with two inharmonic partials.
function bell(t, freq, gain = 0.22, dur = 0.7) {
  tone(t, { type: "sine", freq, dur, gain });
  tone(t, { type: "sine", freq: freq * 2.76, dur: dur * 0.45, gain: gain * 0.32 });
  tone(t, { type: "sine", freq: freq * 5.4, dur: dur * 0.18, gain: gain * 0.14 });
  tone(t, { type: "triangle", freq: freq * 2, dur: dur * 0.5, gain: gain * 0.18 });
}

// A held chord: triangle for body, sine for warmth.
function chord(t, freqs, { dur = 0.9, gain = 0.1 } = {}) {
  freqs.forEach((f, i) => {
    tone(t, { type: "triangle", freq: f, dur, gain, detune: i % 2 ? 5 : -5, attack: 0.01 });
    tone(t, { type: "sine", freq: f, dur: dur * 1.3, gain: gain * 0.7, attack: 0.01 });
  });
}

// Note names used below (Hz).
const C5 = 523.25, D5 = 587.33, E5 = 659.25, F5 = 698.46, G5 = 783.99, A5 = 880, B5 = 987.77;
const C6 = 1046.5, D6 = 1174.66, E6 = 1318.5, G6 = 1568, A6 = 1760, C7 = 2093;
// The chain tune: up a pentatonic scale, one step for each chain level from 2.
const PENTA = [0, 2, 4, 7, 9, 12, 14, 16, 19];

export const audio = {
  // Call from the first pointer down so the browser lets sound start.
  resume() {
    const c = ensure();
    if (c && c.state === "suspended") c.resume().catch(() => {});
  },

  setMuted(b) {
    muted = !!b;
    if (master && ctx && !offline) master.gain.setTargetAtTime(muted ? 0 : VOLUME, ctx.currentTime, 0.015);
  },
  isMuted() { return muted; },

  // One cube turn. The click plays now (the tap); the clack lands with the cube, at 85% of the
  // turn's time `ms`. chain 0..10: the body lifts a little (never more than 6 semitones, so it
  // stays full) and from chain 2 a clear note steps up a pentatonic scale.
  turn(chain = 0, ms = 0) {
    const c = ready(); if (!c) return;
    const lvl = clamp(chain, 0, 10);
    const p = semi(Math.min(6, lvl * 0.75) + rnd(-0.45, 0.45));
    const t = c.currentTime + 0.004;
    const gap = ms > 0 ? clamp((ms * 0.85) / 1000, 0.045, 0.3) : rnd(0.042, 0.058);
    const v = rnd(0.85, 1.05);
    // "click": the layer breaks free
    burst(t, { freq: 2900 * p, q: 1.6, dur: 0.018, gain: 0.34 * v });
    tone(t, { type: "triangle", freq: 2000 * p, to: 900 * p, glide: 0.016, dur: 0.02, gain: 0.13 * v });
    // a whisper of plastic sliding between the two
    burst(t + 0.006, { type: "bandpass", freq: 4200, q: 0.6, dur: Math.min(gap, 0.12), gain: 0.03, attack: 0.008 });
    // "clack": it lands, a little lower and fuller
    const t2 = t + gap;
    burst(t2, { freq: 2100 * p, q: 1.1, dur: 0.03, gain: 0.5 * v });
    burst(t2, { type: "lowpass", freq: 800, q: 0.7, dur: 0.045, gain: 0.3 * v });
    tone(t2, { type: "triangle", freq: 1400 * p, to: 520 * p, glide: 0.03, dur: 0.036, gain: 0.22 * v });
    tone(t2, { type: "triangle", freq: 420 * Math.sqrt(p), to: 240, glide: 0.05, dur: 0.06, gain: 0.2 * v });
    // the chain tune
    if (lvl >= 2) {
      const f = C6 * semi(PENTA[Math.min(PENTA.length - 1, lvl - 2)]);
      const g = 0.06 + lvl * 0.004;
      tone(t2, { type: "sine", freq: f, dur: 0.16, gain: g });
      tone(t2, { type: "triangle", freq: f / 2, dur: 0.12, gain: g * 0.6 });
    }
  },

  // The final turn: slower, and it lands with a deep thock.
  lastTurn(ms = 320) {
    const c = ready(); if (!c) return;
    const t = c.currentTime + 0.004;
    const gap = clamp((ms * 0.85) / 1000, 0.06, 0.4);
    burst(t, { freq: 2600, q: 1.6, dur: 0.02, gain: 0.3 });
    tone(t, { type: "triangle", freq: 1800, to: 800, glide: 0.02, dur: 0.024, gain: 0.12 });
    burst(t + 0.008, { type: "bandpass", freq: 3200, q: 0.6, dur: gap, gain: 0.035, attack: 0.02 });
    const t2 = t + gap;
    burst(t2, { freq: 1300, q: 0.9, dur: 0.05, gain: 0.55 });
    burst(t2, { type: "bandpass", freq: 520, q: 0.8, dur: 0.09, gain: 0.5 });
    tone(t2, { type: "triangle", freq: 700, to: 330, glide: 0.08, dur: 0.16, gain: 0.34 });
    tone(t2, { type: "sine", freq: 220, to: 110, glide: 0.12, dur: 0.2, gain: 0.1 });
    tone(t2, { type: "triangle", freq: 392, dur: 0.24, gain: 0.2 });
  },

  // The clock stops: one clean beep, like a stackmat.
  timerStop() {
    const c = ready(); if (!c) return;
    const t = c.currentTime + 0.002;
    tone(t, { type: "square", freq: 1318.5, dur: 0.08, gain: 0.09, lp: 3600 });
    tone(t, { type: "sine", freq: 1318.5, dur: 0.16, gain: 0.3 });
  },

  // Soft tap for buttons.
  tap() {
    const c = ready(); if (!c) return;
    const t = c.currentTime + 0.002;
    burst(t, { freq: 1900, q: 0.9, dur: 0.014, gain: 0.2 });
    tone(t, { type: "sine", freq: 620, to: 480, glide: 0.03, dur: 0.05, gain: 0.2 });
  },

  // Even softer, for keypad digits that do not finish an answer.
  key() {
    const c = ready(); if (!c) return;
    const t = c.currentTime + 0.002;
    burst(t, { freq: 2600 * rnd(0.94, 1.06), q: 1.2, dur: 0.014, gain: 0.2 });
    tone(t, { type: "sine", freq: 880 * rnd(0.98, 1.02), dur: 0.03, gain: 0.12 });
  },

  // Countdown 3, 2, 1.
  tick() {
    const c = ready(); if (!c) return;
    const t = c.currentTime + 0.002;
    tone(t, { type: "square", freq: 880, dur: 0.09, gain: 0.1, lp: 2600 });
    tone(t, { type: "sine", freq: 880, dur: 0.16, gain: 0.3 });
  },

  go() {
    const c = ready(); if (!c) return;
    const t = c.currentTime + 0.002;
    tone(t, { type: "square", freq: 1760, dur: 0.22, gain: 0.08, lp: 4200 });
    tone(t, { type: "sine", freq: 1760, dur: 0.34, gain: 0.26 });
    tone(t, { type: "sine", freq: 1318.5, dur: 0.3, gain: 0.14 });
    burst(t, { type: "bandpass", freq: 4500, q: 0.5, dur: 0.12, gain: 0.05 });
  },

  // Wrong answer: a rounded double "uh-oh" with its body between 400 and 500 Hz, so a phone speaker plays it.
  // Soft attack, no buzz.
  wrong() {
    const c = ready(); if (!c) return;
    const t = c.currentTime + 0.002;
    for (const [dt, f] of [[0, 523.25], [0.12, 415.3]]) {
      tone(t + dt, { type: "triangle", freq: f, to: f * 0.94, glide: 0.12, dur: 0.16, gain: 0.3, lp: 2400, attack: 0.008 });
      tone(t + dt, { type: "square", freq: f, to: f * 0.94, glide: 0.12, dur: 0.12, gain: 0.07, lp: 1600, attack: 0.01 });
      tone(t + dt, { type: "sine", freq: f / 2, dur: 0.14, gain: 0.05, attack: 0.008 });
    }
    burst(t, { type: "bandpass", freq: 900, q: 0.8, dur: 0.05, gain: 0.22 });
  },

  // A missed question in check mode: softer still, one falling note.
  miss() {
    const c = ready(); if (!c) return;
    const t = c.currentTime + 0.002;
    tone(t, { type: "sine", freq: 494, to: 415, glide: 0.14, dur: 0.2, gain: 0.22, attack: 0.01 });
    tone(t, { type: "triangle", freq: 494, to: 415, glide: 0.14, dur: 0.14, gain: 0.1, attack: 0.01, lp: 1800 });
  },

  // The faint answer appears: a small "here you go".
  hint() {
    const c = ready(); if (!c) return;
    const t = c.currentTime + 0.002;
    tone(t, { type: "sine", freq: E5, dur: 0.1, gain: 0.09, attack: 0.01 });
    tone(t + 0.09, { type: "sine", freq: G5, dur: 0.16, gain: 0.09, attack: 0.01 });
  },

  // The chain breaks: a soft fizz that falls away.
  chainBreak() {
    const c = ready(); if (!c) return;
    const t = c.currentTime + 0.002;
    burst(t, { type: "bandpass", freq: 3200, to: 700, q: 1.4, dur: 0.3, gain: 0.3, attack: 0.01 });
    tone(t, { type: "triangle", freq: 880, to: 392, glide: 0.22, dur: 0.3, gain: 0.2, attack: 0.008 });
    tone(t, { type: "sine", freq: 440, to: 220, glide: 0.22, dur: 0.26, gain: 0.08, attack: 0.008 });
  },

  // Chain milestones (0: ×5, 1: ×10, 2: ×15, 3: ×20): three quick bells, higher each time.
  milestone(n = 0) {
    const c = ready(); if (!c) return;
    const t = c.currentTime + 0.002;
    const root = [C6, D6, E6, G6][clamp(n, 0, 3)];
    [1, 1.25, 1.5].forEach((m, i) => bell(t + i * 0.055, root * m, 0.13, 0.4));
    if (n >= 1) bell(t + 0.165, root * 2, 0.12, 0.5);
    burst(t, { type: "bandpass", freq: 5000, q: 0.5, dur: 0.1, gain: 0.04 });
  },

  // The last turns: a soft tick each second that climbs. step 0, 1, 2…
  tense(step = 0) {
    const c = ready(); if (!c) return;
    const t = c.currentTime + 0.002;
    const f = 659.25 * semi(Math.min(12, step * 2));
    tone(t, { type: "sine", freq: f, dur: 0.09, gain: 0.2 });
    tone(t, { type: "triangle", freq: f * 2, dur: 0.04, gain: 0.06 });
  },

  // You have gone ahead of the ghost: a tiny upward chirp.
  ahead() {
    const c = ready(); if (!c) return;
    const t = c.currentTime + 0.002;
    tone(t, { type: "sine", freq: 880, dur: 0.06, gain: 0.1 });
    tone(t + 0.055, { type: "sine", freq: 1318.5, dur: 0.12, gain: 0.11 });
    tone(t + 0.055, { type: "triangle", freq: 659.25, dur: 0.08, gain: 0.04 });
  },

  // Solved. tier 0: cracked it (three notes). tier 1: the full run and chord. tier 2: run, chord
  // and bells on top. best: a different fanfare altogether (ta-ta-ta-TAA, a step higher, with a sweep).
  // Old calls still work: solved() is tier 1.
  solved(opts) {
    const c = ready(); if (!c) return;
    const o = typeof opts === "number" ? { tier: opts } : opts || {};
    const tier = o.tier == null ? 1 : clamp(o.tier, 0, 2);
    const t = c.currentTime + 0.01;
    if (o.best) {
      // new best: three quick notes on D, then up a fourth to a wide G chord, sweep and bells
      [0, 0.1, 0.2].forEach((dt) => {
        tone(t + dt, { type: "triangle", freq: D5 * 2, dur: 0.07, gain: 0.17 });
        tone(t + dt, { type: "sine", freq: D5, dur: 0.07, gain: 0.1 });
      });
      const end = t + 0.32;
      tone(end - 0.1, { type: "sawtooth", freq: 392, to: 1568, glide: 0.1, dur: 0.12, gain: 0.05, lp: 3200 });
      chord(end, [G5, B5, D6, G6], { dur: 1.1, gain: 0.1 });
      tone(end, { type: "triangle", freq: 392, dur: 0.8, gain: 0.14, attack: 0.01 });
      [G6, B5 * 2, D6 * 2, G6 * 2].forEach((f, i) => bell(end + 0.12 + i * 0.07, f, 0.09, 0.5));
      burst(end, { type: "bandpass", freq: 5200, q: 0.4, dur: 0.5, gain: 0.05, attack: 0.02 });
      return;
    }
    const run = tier === 0 ? [C5, E5, G5] : [C5, E5, G5, C6, E6];
    const step = tier === 0 ? 0.1 : 0.075;
    run.forEach((f, i) => {
      const at = t + i * step;
      tone(at, { type: "triangle", freq: f, dur: 0.16, gain: 0.17 });
      tone(at, { type: "sine", freq: f * 2, dur: 0.1, gain: 0.05 });
    });
    const end = t + run.length * step + 0.02;
    if (tier === 0) {
      chord(end, [C5, G5, C6], { dur: 0.6, gain: 0.09 });
      return;
    }
    chord(end, [C5, G5, C6, E6, G6], { dur: 0.9, gain: 0.09 });
    tone(end, { type: "triangle", freq: 261.6, dur: 0.7, gain: 0.14, attack: 0.01 });
    burst(end, { type: "bandpass", freq: 5200, q: 0.4, dur: 0.5, gain: 0.05, attack: 0.02 });
    if (tier >= 2) [C7, E6 * 2, G6 * 2].forEach((f, i) => bell(end + 0.1 + i * 0.08, f, 0.08, 0.5));
  },

  // End of a Tables Check. tier 0: under 15, kind and warm. 1: 15 or more. 2: 20 or more. 3: all 25.
  checkDone(tier = 0) {
    const c = ready(); if (!c) return;
    if (tier >= 3) return audio.solved({ best: true });
    if (tier === 2) return audio.solved({ tier: 1 });
    if (tier === 1) return audio.solved({ tier: 0 });
    const t = c.currentTime + 0.01;
    tone(t, { type: "triangle", freq: G5 / 2 * 1.5, dur: 0.22, gain: 0.13, attack: 0.012 });
    tone(t + 0.16, { type: "triangle", freq: C5 * 1.25, dur: 0.4, gain: 0.13, attack: 0.012 });
    tone(t + 0.16, { type: "sine", freq: C5, dur: 0.5, gain: 0.1, attack: 0.012 });
  },

  // Star number i (0, 1, 2): each one a step higher.
  star(i = 0) {
    const c = ready(); if (!c) return;
    const t = c.currentTime + 0.002;
    bell(t, [C6, E6, G6, C7][clamp(i, 0, 3)], 0.2, 0.7);
    burst(t, { type: "bandpass", freq: 5500, q: 0.4, dur: 0.05, gain: 0.04 });
  },

  // The crown lands: two bright fifths and a shimmer.
  crown() {
    const c = ready(); if (!c) return;
    const t = c.currentTime + 0.002;
    bell(t, C6, 0.16, 0.6); bell(t, G6, 0.1, 0.6);
    bell(t + 0.16, E6, 0.16, 0.9); bell(t + 0.16, C7, 0.1, 0.9);
    [G6, C7, E6 * 2, G6 * 2].forEach((f, i) => bell(t + 0.34 + i * 0.05, f, 0.06, 0.4));
    chord(t + 0.16, [C5, G5], { dur: 0.8, gain: 0.07 });
  },

  // New best: a quick upward sweep and a sparkle on top.
  best() {
    const c = ready(); if (!c) return;
    const t = c.currentTime + 0.002;
    tone(t, { type: "sawtooth", freq: 392, to: 1568, glide: 0.22, dur: 0.26, gain: 0.07, lp: 3200 });
    tone(t, { type: "sine", freq: 392, to: 1568, glide: 0.22, dur: 0.28, gain: 0.14 });
    [G6, C7, E6 * 2, G6 * 2].forEach((f, i) => bell(t + 0.22 + i * 0.055, f, 0.11, 0.5));
    [G5, B5, D6].forEach((f) => tone(t + 0.24, { type: "triangle", freq: f, dur: 0.8, gain: 0.07, attack: 0.01 }));
  },

  // So close to the best: two notes that lean forward and do not quite land. "Go again!"
  nearMiss() {
    const c = ready(); if (!c) return;
    const t = c.currentTime + 0.002;
    tone(t, { type: "triangle", freq: E5, dur: 0.14, gain: 0.14, attack: 0.008 });
    tone(t, { type: "sine", freq: E5 * 2, dur: 0.1, gain: 0.04 });
    tone(t + 0.13, { type: "triangle", freq: A5, to: B5, glide: 0.3, dur: 0.42, gain: 0.14, attack: 0.008 });
    tone(t + 0.13, { type: "sine", freq: F5, dur: 0.42, gain: 0.07, attack: 0.008 });
  },

  // A shelf opens: the lock clunks, then a rising run into a big bright chord.
  unlock() {
    const c = ready(); if (!c) return;
    const t = c.currentTime + 0.002;
    burst(t, { freq: 1300, q: 1.2, dur: 0.035, gain: 0.45 });
    burst(t, { type: "lowpass", freq: 700, q: 0.8, dur: 0.07, gain: 0.3 });
    tone(t, { type: "triangle", freq: 520, to: 300, glide: 0.06, dur: 0.09, gain: 0.22 });
    burst(t + 0.09, { freq: 2600, q: 1.6, dur: 0.02, gain: 0.3 });
    const run = [G5, C6, D6, E6, G6, C7];
    run.forEach((f, i) => {
      const at = t + 0.2 + i * 0.06;
      tone(at, { type: "triangle", freq: f, dur: 0.12, gain: 0.14 });
      tone(at, { type: "sine", freq: f / 2, dur: 0.1, gain: 0.06 });
    });
    const end = t + 0.2 + run.length * 0.06 + 0.03;
    chord(end, [C5, E5, G5, C6, G6], { dur: 1.2, gain: 0.085 });
    tone(end, { type: "triangle", freq: 261.6, dur: 0.9, gain: 0.13, attack: 0.01 });
    [C7, G6 * 2, C7 * 2].forEach((f, i) => bell(end + 0.1 + i * 0.09, f, 0.07, 0.6));
  },

  // Sheet or screen whoosh, very quiet.
  whoosh() {
    const c = ready(); if (!c) return;
    const t = c.currentTime + 0.002;
    burst(t, { type: "bandpass", freq: 500, to: 2400, q: 0.8, dur: 0.2, gain: 0.05, attack: 0.06 });
  },

  // Draw one sound into a buffer without playing it, for the numbers check.
  // Returns a Float32Array (mono) of `seconds` at `sampleRate`.
  async render(name, args = [], seconds = 2.5, sampleRate = 44100) {
    const OC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    if (!OC || typeof audio[name] !== "function") return null;
    const oc = new OC(1, Math.ceil(seconds * sampleRate), sampleRate);
    const keep = { ctx, master, comp, noiseBuf, offline };
    try {
      ctx = oc; offline = true;
      ({ master, comp, noiseBuf } = graph(oc));
      audio[name](...args);
    } finally {
      ({ ctx, master, comp, noiseBuf, offline } = keep);
    }
    const buf = await oc.startRendering();
    return buf.getChannelData(0);
  },
};

export default audio;
