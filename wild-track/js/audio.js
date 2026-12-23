// Wild Track: sound. Loops and effects are decoded once and played through Web Audio.
import { data } from "./store.js";
const BASE = new URL("../assets/audio/", import.meta.url).href;
let ctx = null, master = null, amb = null, ambName = "";
const bufs = new Map();

function ensure() {
  if (ctx) return ctx;
  const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null;
  ctx = new AC(); master = ctx.createGain(); master.gain.value = data.sound ? 1 : 0; master.connect(ctx.destination);
  return ctx;
}
async function buffer(name) {
  if (bufs.has(name)) return bufs.get(name);
  const p = fetch(BASE + name + ".mp3").then((r) => r.arrayBuffer()).then((b) => new Promise((res, rej) => ctx.decodeAudioData(b, res, rej))).catch(() => null);
  bufs.set(name, p); return p;
}
export function unlock() { if (ensure() && ctx.state === "suspended") ctx.resume().catch(() => {}); }
export function setSound(on) { data.sound = on; if (master) master.gain.value = on ? 1 : 0; }
export async function sfx(name, vol = 0.8, rate = 1) {
  if (!ensure() || !data.sound) return;
  const b = await buffer(name); if (!b) return;
  const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = b; s.playbackRate.value = rate; g.gain.value = vol; s.connect(g).connect(master); s.start();
}
export async function ambience(name) {
  if (!ensure() || name === ambName) return;
  ambName = name;
  if (amb) { const old = amb; old.g.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.8); setTimeout(() => { try { old.s.stop(); } catch (e) { /* stopped */ } }, 900); amb = null; }
  if (!name) return;
  const b = await buffer(name); if (!b || ambName !== name) return;
  const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = b; s.loop = true; g.gain.value = 0; g.gain.linearRampToValueAtTime(0.55, ctx.currentTime + 1.2);
  s.connect(g).connect(master); s.start(); amb = { s, g };
}
export function preload(names) { if (ensure()) names.forEach(buffer); }
