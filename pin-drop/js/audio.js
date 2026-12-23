// Pin Drop: small sounds made on the device. No sound files.
let ctx = null, on = true;
export function setSound(v) { on = !!v; }
function ac() { if (!ctx) { const A = window.AudioContext || window.webkitAudioContext; if (!A) return null; ctx = new A(); } if (ctx.state === 'suspended') ctx.resume().catch(() => {}); return ctx; }
function tone(f, t0, dur, type = 'sine', vol = 0.12, f2) { const c = ctx, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f, t0); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t0 + dur); g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol, t0 + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur); o.connect(g).connect(c.destination); o.start(t0); o.stop(t0 + dur + 0.02); }
const tunes = {
  tap: (t) => tone(660, t, 0.07, 'triangle', 0.08),
  tick: (t) => tone(1500, t, 0.03, 'square', 0.025),
  place: (t) => { tone(520, t, 0.09, 'triangle', 0.1, 780); },
  drop: (t) => { tone(300, t, 0.22, 'sine', 0.2, 70); tone(900, t + 0.02, 0.06, 'triangle', 0.05); },
  start: (t) => { [392, 523, 659].forEach((f, i) => tone(f, t + i * 0.08, 0.16, 'triangle', 0.1)); },
  ok: (t) => { tone(392, t, 0.18, 'triangle', 0.1); tone(330, t + 0.14, 0.24, 'triangle', 0.1); },
  good: (t) => { [523, 659, 784].forEach((f, i) => tone(f, t + i * 0.09, 0.2, 'triangle', 0.11)); },
  bullseye: (t) => { [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, t + i * 0.07, 0.26, 'triangle', 0.12)); },
  win: (t) => { [523, 659, 784, 1047].forEach((f, i) => tone(f, t + i * 0.12, 0.3, 'triangle', 0.12)); tone(1319, t + 0.5, 0.6, 'sine', 0.1); },
};
export function sfx(name) { if (!on) return; try { const c = ac(); if (!c || !tunes[name]) return; tunes[name](c.currentTime + 0.005); } catch (e) { /* sound is optional */ } }
