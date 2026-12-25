// The outback: textured red-earth terrain and track ribbon, sky dome, haze, parallax mesas, merged scenery
// (gum trees, spinifex, scrub, termite mounds, rocks, fence, windmill, tank), golden-hour light with one
// follow-the-rider shadow map, and the fx hooks (particles + post live in fx.js).
// Round 2 owner: WORLD. The surface game.js uses is unchanged: LANE_Z, createWorld(renderer, quality) ->
// { scene, setTrack, update(dt, camera, focus, nitro), emit(type, x, y, z, vx, vy, n, power), makeBlob, placeBlob, hi, dispose }.
// Additions: world.ready (Promise, textures decoded), world.render(camera), world.post, world.tier, world.sunDir.
import * as THREE from '../vendor/three.module.min.js';
import { mergeVertices } from '../vendor/jsm/utils/BufferGeometryUtils.js';
import { GLTFLoader } from '../vendor/jsm/loaders/GLTFLoader.js';
import { createFx, createPost } from './fx.js';

export const LANE_Z = [0, -1.5, -3.0, -4.5];
const TRACK_BACK = -6.2, TRACK_FRONT = 1.9, RUT_PAD = 0.9;
const SUN_DIR = new THREE.Vector3(-0.80, 0.37, 0.47).normalize();      // low, from the left and a little in front of the action
const HAZE = '#e8b490';
function rng(seed) { let s = seed >>> 0 || 1; return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const C = h => new THREE.Color(h);
const clamp01 = v => v < 0 ? 0 : v > 1 ? 1 : v;
const artUrl = n => new URL('../art/' + n, import.meta.url).href;

// ------------------------------------------------------------------ painted textures
function softTexture() {
  const cv = document.createElement('canvas'); cv.width = cv.height = 64; const g = cv.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.4, 'rgba(255,255,255,0.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(cv);
}
function cloudTexture() {
  const W = 2048, H = 512, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d'), r = rng(41);
  const blob = (x, y, rx, ry, col, a) => { for (const ox of [-W, 0, W]) { g.save(); g.translate(x + ox, y); g.scale(rx / ry, 1); const gr = g.createRadialGradient(0, 0, 0, 0, 0, ry); gr.addColorStop(0, `rgba(${col},${a})`); gr.addColorStop(0.5, `rgba(${col},${a * 0.45})`); gr.addColorStop(1, `rgba(${col},0)`); g.fillStyle = gr; g.fillRect(-ry, -ry, ry * 2, ry * 2); g.restore(); } };
  for (let c = 0; c < 11; c++) {
    const cx = r() * W, cy = 235 + r() * 200, len = 170 + r() * 330, thick = 12 + r() * 26 * (1 - (cy - 235) / 420);
    for (let i = 0; i < 46; i++) { const t = r() * 2 - 1, x = cx + t * len, y = cy + (r() - 0.5) * thick * (1 - t * t * 0.7) + t * 14; blob(x, y + thick * 0.45, 46 + r() * 70, 7 + r() * thick * 0.55, '150,120,140', 0.07); }
    for (let i = 0; i < 60; i++) { const t = r() * 2 - 1, x = cx + t * len, y = cy + (r() - 0.5) * thick * (1 - t * t * 0.7) + t * 14; blob(x, y, 40 + r() * 80, 6 + r() * thick * 0.5, '255,222,196', 0.09); }
    for (let i = 0; i < 26; i++) { const t = r() * 2 - 1, x = cx + t * len * 0.8 - 12, y = cy - thick * 0.3 + (r() - 0.5) * thick * 0.5 + t * 14; blob(x, y, 30 + r() * 50, 4 + r() * thick * 0.3, '255,240,214', 0.1); }
  }
  for (let i = 0; i < 26; i++) blob(r() * W, 440 + r() * 50, 150 + r() * 260, 3 + r() * 5, '255,214,180', 0.12);   // thin stratus on the horizon
  const t = new THREE.CanvasTexture(cv); t.wrapS = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t;
}
// Mesa / ridge silhouettes for the far parallax cards. `haze` 0..1 pulls everything towards the sky colour.
function mesaTexture(seed, o) {
  const W = 2048, H = 256, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d'), r = rng(seed);
  const hz = C(HAZE), mix = (hex, k, a = 1) => { const hx = C(hex).lerp(hz, k).getHex(); return `rgba(${hx >> 16 & 255},${hx >> 8 & 255},${hx & 255},${a})`; };
  const hzS = `${parseInt(HAZE.slice(1, 3), 16)},${parseInt(HAZE.slice(3, 5), 16)},${parseInt(HAZE.slice(5, 7), 16)}`;
  for (let i = 0; i < o.n; i++) {
    const cx = (i + 0.15 + r() * 0.7) * W / o.n, w = o.w * (0.45 + r() * 0.9), h = o.h * (0.5 + r() * 0.5), top = H - 26 - h, cliff = h * (0.3 + r() * 0.2), talus = w * (0.5 + r() * 0.4) + h * 0.9;
    const pts = [];                                                 // left talus, left cliff, top, right cliff, right talus
    for (let k = 0; k <= 8; k++) { const u = k / 8; pts.push([cx - w - talus * (1 - u) * (1 - u), H - (h - cliff) * (u * (2 - u)) * (0.98 + r() * 0.04)]); }
    pts.push([cx - w + 3 + r() * 5, top + cliff * 0.55], [cx - w + 9 + r() * 6, top + 3 + r() * 4]);
    let x = cx - w + 16, y = top; while (x < cx + w - 16) { pts.push([x, y + r() * 2]); x += 14 + r() * 50; if (r() < 0.22) { y = top + (r() < 0.5 ? 0 : 5 + r() * 9); pts.push([x - 5, y]); } }
    pts.push([cx + w - 10 - r() * 6, y + 2 + r() * 4], [cx + w - 3 - r() * 4, top + cliff * 0.6]);
    for (let k = 0; k <= 8; k++) { const u = k / 8; pts.push([cx + w + talus * u * u, H - (h - cliff) * ((1 - u) * (1 + u)) * (0.98 + r() * 0.04)]); }
    for (const ox of [0, -W, W]) {
      g.save(); g.translate(ox, 0);
      g.beginPath(); pts.forEach((p, k) => k ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.closePath();
      const gr = g.createLinearGradient(0, top, 0, H); gr.addColorStop(0, mix(o.cliff, o.haze)); gr.addColorStop(cliff / (H - top), mix(o.cliff2, o.haze)); gr.addColorStop(Math.min(0.99, cliff / (H - top) + 0.04), mix(o.talus, o.haze)); gr.addColorStop(1, mix(o.talus, Math.min(1, o.haze + 0.45)));
      g.fillStyle = gr; g.fill(); g.clip();
      for (let yy = top + 5; yy < top + cliff; yy += 3 + r() * 7) { g.fillStyle = r() < 0.5 ? mix('#6e2c1c', o.haze, 0.20) : mix('#ffd9b0', o.haze, 0.22); g.fillRect(cx - w - 4, yy, w * 2 + 8, 1 + r() * 2); }   // strata
      for (let k = 0; k < w / 5; k++) { const sx = cx - w + r() * w * 2; g.fillStyle = mix('#5a2018', o.haze, 0.10 + r() * 0.1); g.fillRect(sx, top + 2 + r() * 8, 1.5 + r() * 5, cliff * (0.6 + r() * 0.5)); }      // fluting
      g.strokeStyle = mix('#7a3320', o.haze, 0.16); g.lineWidth = 1.5;
      for (let k = 0; k < w / 9; k++) { const sx = cx + (r() * 2 - 1) * w, ex = sx + (sx - cx) * (0.5 + r() * 0.6); g.beginPath(); g.moveTo(sx, top + cliff); g.quadraticCurveTo(sx + (ex - sx) * 0.3, top + cliff + (H - top - cliff) * 0.6, ex, H); g.stroke(); }  // talus gullies
      const lg = g.createLinearGradient(cx - w - talus * 0.5, 0, cx + w + talus * 0.5, 0); lg.addColorStop(0, 'rgba(255,196,140,0.30)'); lg.addColorStop(0.42, 'rgba(255,196,140,0.0)'); lg.addColorStop(0.6, 'rgba(84,50,92,0.0)'); lg.addColorStop(1, `rgba(84,50,92,${0.42 * (1 - o.haze)})`);
      g.fillStyle = lg; g.fillRect(cx - w - talus, top, (w + talus) * 2, H - top);
      g.fillStyle = mix('#ffe2bc', o.haze * 0.6, 0.6); g.fillRect(cx - w, top, w * 2, 2.5);                         // sunlit rim
      const fg = g.createLinearGradient(0, H - 70, 0, H); fg.addColorStop(0, `rgba(${hzS},0)`); fg.addColorStop(1, `rgba(${hzS},1)`); g.fillStyle = fg; g.fillRect(cx - w - talus - 4, H - 70, (w + talus) * 2 + 8, 70);
      g.restore();
    }
  }
  const t = new THREE.CanvasTexture(cv); t.wrapS = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
function ridgeTexture(seed) {                                        // low scrubby rise right behind the terrain's far edge
  const W = 2048, H = 128, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d'), r = rng(seed);
  const f = x => 62 + Math.sin(x / W * 6.283 * 3 + 1) * 11 + Math.sin(x / W * 6.283 * 7 + 4) * 6 + Math.sin(x / W * 6.283 * 17) * 2.5;
  g.beginPath(); g.moveTo(0, H); for (let x = 0; x <= W; x += 8) g.lineTo(x, f(x)); g.lineTo(W, H); g.closePath();
  const gr = g.createLinearGradient(0, 40, 0, H); gr.addColorStop(0, '#d48a62'); gr.addColorStop(0.5, '#de9c76'); gr.addColorStop(1, '#e6ac88'); g.fillStyle = gr; g.fill();
  for (let i = 0; i < 520; i++) { const x = r() * W, y = f(x) + r() * r() * 50 - 1, s = 1.5 + r() * 3.5 * (1 + (y - f(x)) / 50); g.fillStyle = r() < 0.5 ? 'rgba(150,150,104,0.55)' : 'rgba(170,160,112,0.5)'; g.beginPath(); g.ellipse(x, y, s * 1.6, s * 0.8, 0, 0, 6.3); g.fill(); if (r() < 0.12) { g.fillStyle = 'rgba(150,146,108,0.6)'; g.beginPath(); g.ellipse(x, y - s * 2.6, s * 1.8, s * 1.3, 0, 0, 6.3); g.fill(); g.fillStyle = 'rgba(226,206,186,0.7)'; g.fillRect(x - 0.5, y - s * 2, 1.2, s * 2); } }
  const t = new THREE.CanvasTexture(cv); t.wrapS = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t;
}
// Scenery atlas: leaf cluster, spinifex tuft, scrub bush, gum bark, plus a white texel block for plain vertex-coloured props.
const AT = 1024, cell = (x0, y0, x1, y1, pad = 3) => [(x0 + pad) / AT, 1 - (y1 - pad) / AT, (x1 - pad) / AT, 1 - (y0 + pad) / AT];
const UV_LEAF = cell(0, 0, 512, 512), UV_SPIN = cell(512, 0, 1024, 512), UV_BUSH = cell(0, 512, 512, 768), UV_BARK = cell(512, 512, 1024, 768, 6), UV_WHITE = [20 / AT, 1 - 800 / AT, 40 / AT, 1 - 780 / AT];
function paintAtlas() {
  const cv = document.createElement('canvas'); cv.width = cv.height = AT; const g = cv.getContext('2d', { willReadFrequently: true }), r = rng(77);
  const leaf = (x, y, ang, len, wid, col) => { g.save(); g.translate(x, y); g.rotate(ang); g.fillStyle = col; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(len * 0.5, -wid, len, wid * 0.25); g.quadraticCurveTo(len * 0.45, wid * 0.55, 0, 0); g.fill(); g.restore(); };
  // leaf cluster (eucalypt: long drooping sickles, grey-olive)
  const LC = ['#8e9c5a', '#a3ae66', '#778a48', '#b4bb78', '#6b7e42', '#98a560', '#c2c488'];
  g.strokeStyle = '#8a7a5e'; g.lineWidth = 3; for (let i = 0; i < 9; i++) { const a = r() * 6.283, l = 90 + r() * 110; g.beginPath(); g.moveTo(256, 256); g.quadraticCurveTo(256 + Math.cos(a) * l * 0.5, 256 + Math.sin(a) * l * 0.5 - 20, 256 + Math.cos(a) * l, 256 + Math.sin(a) * l); g.stroke(); }
  for (let i = 0; i < 230; i++) { const a = r() * 6.283, d = Math.pow(r(), 0.62) * 196, x = 256 + Math.cos(a) * d, y = 250 + Math.sin(a) * d * 0.92, keep = 1 - Math.pow(d / 205, 3); if (r() > keep) continue; leaf(x, y, Math.PI / 2 + (r() - 0.5) * 1.9, 36 + r() * 34, 6 + r() * 6, LC[r() * LC.length | 0]); }
  // spinifex tuft: a dome of fine straw blades, darker at the crown base
  const SC = ['#e2c986', '#cdb46a', '#efdca0', '#bda258', '#d9c078', '#f3e4b0', '#b09a56'];
  g.lineCap = 'round';
  for (let i = 0; i < 190; i++) { const a = (r() * 2 - 1) * 1.3, l = (230 + r() * 250) * (1 - Math.abs(a) * 0.22), bx = 768 + (r() - 0.5) * 150, by = 506 - r() * 12, ex = bx + Math.sin(a) * l, ey = by - Math.cos(a) * l, droop = (r() * 0.5 + 0.1) * l * Math.sign(a) * Math.abs(a);
    g.strokeStyle = SC[r() * SC.length | 0]; g.lineWidth = 2.2 + r() * 3.2; g.beginPath(); g.moveTo(bx, by); g.quadraticCurveTo(bx + Math.sin(a) * l * 0.45, by - Math.cos(a) * l * 0.62, Math.max(520, Math.min(1016, ex + droop)), Math.max(8, ey + Math.abs(droop) * 0.5)); g.stroke(); }
  g.save(); g.globalCompositeOperation = 'source-atop'; const sg = g.createLinearGradient(0, 512, 0, 230); sg.addColorStop(0, 'rgba(96,78,40,0.75)'); sg.addColorStop(0.35, 'rgba(120,100,52,0.3)'); sg.addColorStop(1, 'rgba(120,100,52,0)'); g.fillStyle = sg; g.fillRect(512, 0, 512, 512); g.restore();
  // scrub bush (mulga / saltbush mound)
  const BC = ['#7d8a55', '#93a06a', '#69774a', '#a4ad7a', '#8a9466', '#5f6e44'];
  for (let i = 0; i < 520; i++) { const u = r() * 2 - 1, x = 256 + u * 228, top = 760 - (1 - u * u) * (150 + 70 * Math.sin(u * 5 + 1)), y = top + r() * (756 - top), e = Math.min(1, (y - top) / 30); if (r() > 0.45 + e * 0.55) continue; leaf(x, y, r() * 6.283, 16 + r() * 22, 4 + r() * 5, BC[r() * BC.length | 0]); }
  g.strokeStyle = '#6d5c48'; g.lineWidth = 3; for (let i = 0; i < 7; i++) { g.beginPath(); g.moveTo(256 + (r() - 0.5) * 30, 766); g.lineTo(256 + (r() - 0.5) * 260, 690 - r() * 40); g.stroke(); }
  // gum bark: smooth cream with salmon and grey mottle, a few peel lines
  g.fillStyle = '#efe5d4'; g.fillRect(512, 512, 512, 256);
  for (let i = 0; i < 70; i++) { const x = 512 + r() * 512, y = 512 + r() * 256, w = 8 + r() * 26, h = 30 + r() * 90; g.fillStyle = ['rgba(226,190,166,0.45)', 'rgba(198,194,184,0.5)', 'rgba(250,244,232,0.6)', 'rgba(176,160,146,0.35)'][r() * 4 | 0]; g.beginPath(); g.ellipse(x, y, w, h, (r() - 0.5) * 0.3, 0, 6.3); g.fill(); }
  g.strokeStyle = 'rgba(120,100,90,0.35)'; g.lineWidth = 1.5; for (let i = 0; i < 26; i++) { const x = 512 + r() * 512, y = 512 + r() * 200; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 8, y + 20 + r() * 60); g.stroke(); }
  g.fillStyle = '#ffffff'; g.fillRect(0, 768, 64, 64);
  // un-premultiplied copy with colour bled into the transparent texels (no dark fringes on the alpha-tested cards), flipped for GL
  const src = g.getImageData(0, 0, AT, AT).data, out = new Uint8Array(AT * AT * 4);
  const fill = (x, y) => y < 512 ? (x < 512 ? [142, 156, 92] : [206, 188, 124]) : y < 768 ? (x < 512 ? [125, 138, 88] : [239, 229, 212]) : [255, 255, 255];
  for (let y = 0; y < AT; y++) for (let x = 0; x < AT; x++) { const s = (y * AT + x) * 4, d = ((AT - 1 - y) * AT + x) * 4, a = src[s + 3]; if (a < 24) { const f = fill(x, y); out[d] = f[0]; out[d + 1] = f[1]; out[d + 2] = f[2]; } else { out[d] = src[s]; out[d + 1] = src[s + 1]; out[d + 2] = src[s + 2]; } out[d + 3] = a; }
  const t = new THREE.DataTexture(out, AT, AT, THREE.RGBAFormat); t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 4; t.needsUpdate = true;
  // tiny soft copy of the tuft for the out-of-focus foreground cards
  const sm = document.createElement('canvas'); sm.width = sm.height = 28; const sg2 = sm.getContext('2d'); sg2.imageSmoothingQuality = 'high'; sg2.drawImage(cv, 512, 0, 512, 512, 3, 3, 22, 22);
  const big = document.createElement('canvas'); big.width = big.height = 128; const bg2 = big.getContext('2d'); bg2.imageSmoothingEnabled = true; bg2.imageSmoothingQuality = 'high'; bg2.drawImage(sm, 0, 0, 28, 28, 0, 0, 128, 128);
  const blurTex = new THREE.CanvasTexture(big); blurTex.magFilter = THREE.LinearFilter; blurTex.colorSpace = THREE.SRGBColorSpace; blurTex.generateMipmaps = false; blurTex.minFilter = THREE.LinearFilter;
  return { atlas: t, blurTex };
}
// Rut map across the track ribbon: 0.5 = neutral, darker = packed racing line, lighter = loose crumbly shoulder.
function rutTexture() {
  const W = 1024, H = 256, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d'), r = rng(23);
  const Z0 = TRACK_BACK - RUT_PAD, ZW = TRACK_FRONT - TRACK_BACK + RUT_PAD * 2, yOf = z => H * (1 - (z - Z0) / ZW), ppm = H / ZW;
  g.fillStyle = 'rgb(128,128,128)'; g.fillRect(0, 0, W, H);
  g.fillStyle = 'rgb(116,116,116)'; g.fillRect(0, yOf(TRACK_FRONT), W, yOf(TRACK_BACK) - yOf(TRACK_FRONT));
  const dab = (x, y, rad, v, a) => { for (const ox of [-W, 0, W]) { const gr = g.createRadialGradient(x + ox, y, 0, x + ox, y, rad); gr.addColorStop(0, `rgba(${v},${v},${v},${a})`); gr.addColorStop(1, `rgba(${v},${v},${v},0)`); g.fillStyle = gr; g.fillRect(x + ox - rad, y - rad, rad * 2, rad * 2); } };
  for (let i = 0; i < 700; i++) dab(r() * W, yOf(TRACK_BACK + r() * (TRACK_FRONT - TRACK_BACK)), 5 + r() * 16, r() < 0.5 ? 92 : 150, 0.13);                    // general scuffing
  for (const lz of LANE_Z) for (let pass = 0; pass < 2; pass++) {                                                                                          // packed lines, one per lane
    const ph = r() * 6.283, amp = 0.16 + r() * 0.1, wob = x => Math.sin(x / W * 6.283 * 2 + ph) * amp + Math.sin(x / W * 6.283 * 5 + ph * 2) * amp * 0.4;
    if (!pass) for (let x = 0; x < W; x += 4) { const y = yOf(lz + wob(x)); const gr = g.createLinearGradient(0, y - ppm * 0.48, 0, y + ppm * 0.48); gr.addColorStop(0, 'rgba(70,70,70,0)'); gr.addColorStop(0.5, 'rgba(70,70,70,0.5)'); gr.addColorStop(1, 'rgba(70,70,70,0)'); g.fillStyle = gr; g.fillRect(x, y - ppm * 0.48, 4, ppm * 0.96); }
    else for (let k = 0; k < 4; k++) { const off = (r() - 0.5) * 0.5, ph2 = r() * 6.283, cyc = 3 + (r() * 4 | 0), dark = r() < 0.7; g.lineWidth = 1.5 + r() * 2.5; g.strokeStyle = dark ? `rgba(40,40,40,${0.35 + r() * 0.3})` : `rgba(176,176,176,${0.25 + r() * 0.2})`; g.beginPath(); for (let x = 0; x <= W; x += 6) { const y = yOf(lz + wob(x) + off + Math.sin(x / W * 6.283 * cyc + ph2) * 0.09); x ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke();
      if (dark && k < 2) { g.fillStyle = 'rgba(172,172,172,0.30)'; for (let x = 0; x < W; x += 7) { const y = yOf(lz + wob(x) + off + Math.sin(x / W * 6.283 * cyc + ph2) * 0.09); g.fillRect(x, y - 3.2, 3, 1.6); g.fillRect(x + 3, y + 1.8, 3, 1.6); } } }   // knobbly tread ticks either side
  }
  for (const [za, zb] of [[TRACK_BACK - RUT_PAD * 0.8, TRACK_BACK + 0.35], [TRACK_FRONT - 0.35, TRACK_FRONT + RUT_PAD * 0.8]]) for (let i = 0; i < 900; i++) dab(r() * W, yOf(za + r() * (zb - za)), 2 + r() * 7, r() < 0.8 ? 178 + r() * 40 | 0 : 96, 0.32);   // crumbly light shoulders
  for (let i = 0; i < 420; i++) { const x = r() * W, y = yOf(TRACK_BACK + r() * (TRACK_FRONT - TRACK_BACK)), v = r() < 0.6 ? 182 : 70; g.fillStyle = `rgba(${v},${v},${v},0.5)`; g.fillRect(x, y, 1 + r() * 2.5, 1 + r() * 2); }   // clods
  g.fillStyle = 'rgb(128,128,128)'; g.fillRect(0, 0, W, 3); g.fillRect(0, H - 3, W, 3);
  const t = new THREE.CanvasTexture(cv); t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.ClampToEdgeWrapping; t.colorSpace = THREE.NoColorSpace; t.anisotropy = 8; return t;
}

// ------------------------------------------------------------------ geometry kit (everything carries position, normal, uv, color + index)
const V = new THREE.Vector3(), V2 = new THREE.Vector3(), NM = new THREE.Matrix3();
function finish(geo, colourFn, uvRect) {                            // plain prop: white texel uv unless a rect is given, vertex colour from a function of (pos, normal)
  if (!geo.index) { const n = geo.attributes.position.count, ix = new Uint32Array(n); for (let i = 0; i < n; i++) ix[i] = i; geo.setIndex(new THREE.BufferAttribute(ix, 1)); }
  const P = geo.attributes.position, Nn = geo.attributes.normal, n = P.count, col = new Float32Array(n * 3), uv = new Float32Array(n * 2), old = geo.attributes.uv, c = new THREE.Color();
  for (let i = 0; i < n; i++) {
    V.fromBufferAttribute(P, i); V2.fromBufferAttribute(Nn, i); colourFn(c, V, V2); col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
    if (uvRect && old) { uv[i * 2] = uvRect[0] + (uvRect[2] - uvRect[0]) * old.getX(i); uv[i * 2 + 1] = uvRect[1] + (uvRect[3] - uvRect[1]) * old.getY(i); } else { uv[i * 2] = (UV_WHITE[0] + UV_WHITE[2]) / 2; uv[i * 2 + 1] = (UV_WHITE[1] + UV_WHITE[3]) / 2; }
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return geo;
}
function builder() {
  const p = [], n = [], u = [], c = [], ix = [];
  return {
    // a card seen from both sides (two windings, shared soft normals so neither side goes black)
    card(cx, cy, cz, rx, ry, rz, ux, uy, uz, uv, normalAt, colB, colT) {
      const b = p.length / 3, corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
      for (const [a, d] of corners) { const x = cx + rx * a + ux * d, y = cy + ry * a + uy * d, z = cz + rz * a + uz * d; p.push(x, y, z); const nn = normalAt(x, y, z); n.push(nn[0], nn[1], nn[2]); u.push(a < 0 ? uv[0] : uv[2], d < 0 ? uv[1] : uv[3]); const cc = d < 0 ? colB : colT; c.push(cc[0], cc[1], cc[2]); }
      ix.push(b, b + 1, b + 2, b, b + 2, b + 3, b, b + 2, b + 1, b, b + 3, b + 2);
    },
    // tapered tube along a polyline of smooth points
    tube(pts, r0, r1, radial, uv, col0, col1) {
      const curve = new THREE.CatmullRomCurve3(pts.map(q => new THREE.Vector3(q[0], q[1], q[2]))), segs = Math.max(3, pts.length * 3), b = p.length / 3, T = new THREE.Vector3(), N = new THREE.Vector3(), B = new THREE.Vector3(), P = new THREE.Vector3();
      for (let i = 0; i <= segs; i++) { const t = i / segs; curve.getPoint(t, P); curve.getTangent(t, T); N.set(T.y, -T.x, 0); if (N.lengthSq() < 1e-4) N.set(1, 0, 0); N.normalize(); B.crossVectors(T, N).normalize(); const rad = r0 + (r1 - r0) * t;
        for (let k = 0; k <= radial; k++) { const a = k / radial * 6.283, ca = Math.cos(a), sa = Math.sin(a), nx = N.x * ca + B.x * sa, ny = N.y * ca + B.y * sa, nz = N.z * ca + B.z * sa; p.push(P.x + nx * rad, P.y + ny * rad, P.z + nz * rad); n.push(nx, ny, nz); u.push(uv[0] + (uv[2] - uv[0]) * (k / radial), uv[1] + (uv[3] - uv[1]) * ((t * 1.7) % 1)); c.push(col0[0] + (col1[0] - col0[0]) * t, col0[1] + (col1[1] - col0[1]) * t, col0[2] + (col1[2] - col0[2]) * t); } }
      for (let i = 0; i < segs; i++) for (let k = 0; k < radial; k++) { const a = b + i * (radial + 1) + k, d = a + radial + 1; ix.push(a, a + 1, d, a + 1, d + 1, d); }
    },
    geo() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setIndex(ix); return g; },
  };
}
function gumTree(r) {
  const b = builder(), white = [1.0, 0.98, 0.94], dusty = [0.86, 0.56, 0.42];
  const H = 4.0 + r() * 2.4, lean = (r() - 0.5) * 2.0, fork = [lean * 0.55, H * 0.56, (r() - 0.5) * 0.4];
  b.tube([[0, -0.4, 0], [lean * 0.12, H * 0.2, (r() - 0.5) * 0.2], [lean * 0.38, H * 0.4, 0], fork], 0.23, 0.14, 8, UV_BARK, dusty, white);
  const cluster = (cx, cy, cz, R) => {
    const tintG = 0.8 + r() * 0.35;
    for (let i = 0; i < 6; i++) {
      const yaw = r() * 6.283, tilt = (r() - 0.5) * 0.7, s = R * (0.62 + r() * 0.3), ox = (r() - 0.5) * R * 0.9, oy = (r() - 0.5) * R * 0.6, oz = (r() - 0.5) * R * 0.9;
      const lo = 0.84 * tintG, hi = 1.16 * tintG;
      b.card(cx + ox, cy + oy, cz + oz, Math.cos(yaw) * s, Math.sin(tilt) * s * 0.3, Math.sin(yaw) * s, -Math.sin(tilt) * Math.cos(yaw) * s * 0.3, s * 0.92, -Math.sin(tilt) * Math.sin(yaw) * s * 0.3, UV_LEAF,
        (x, y, z) => { const dx = (x - cx) * 0.6 - R * 0.5, dy = y - cy + R * 1.1, dz = (z - cz) * 0.6 + R * 0.35, l = Math.hypot(dx, dy, dz) || 1; return [dx / l, dy / l, dz / l]; }, [lo, lo * 1.02, lo * 0.94], [hi, hi, hi * 0.96]);
    }
  };
  const limbs = 2 + (r() < 0.65 ? 1 : 0);
  for (let i = 0; i < limbs; i++) {
    const a = (i / (limbs - 1 || 1) - 0.5) * 1.9 + (r() - 0.5) * 0.5 + lean * 0.12, len = 1.9 + r() * 1.5, zz = (r() - 0.5) * 1.6;
    const mid = [fork[0] + Math.sin(a) * len * 0.55, fork[1] + Math.cos(a) * len * 0.4 + 0.2, fork[2] + zz * 0.5], end = [fork[0] + Math.sin(a) * len * 0.95, fork[1] + len * (0.75 + 0.2 * Math.cos(a)), fork[2] + zz];
    b.tube([fork, mid, end], 0.12, 0.035, 6, UV_BARK, white, white);
    cluster(end[0], end[1] + 0.25, end[2], 1.15 + r() * 0.5);
    if (r() < 0.8) { const e2 = [mid[0] + Math.sin(a) * (0.8 + r() * 0.8), mid[1] + 0.9 + r() * 0.8, mid[2] - zz * 0.8]; b.tube([mid, [(mid[0] + e2[0]) / 2, (mid[1] + e2[1]) / 2 + 0.15, (mid[2] + e2[2]) / 2], e2], 0.06, 0.02, 5, UV_BARK, white, white); cluster(e2[0], e2[1] + 0.2, e2[2], 0.9 + r() * 0.45); }
    if (r() < 0.6) cluster(end[0] - Math.sin(a) * 0.9, end[1] - 0.35, end[2] + (r() - 0.5), 0.85 + r() * 0.4);
  }
  return b.geo();
}
function crossCards(n, w, h, uv, yBase, lo, hi, bulge = 0.5) {
  const b = builder();
  for (let i = 0; i < n; i++) { const a = i / n * Math.PI + 0.3, cx = Math.cos(a) * w / 2, cz = Math.sin(a) * w / 2; b.card(0, yBase + h / 2, 0, cx, 0, cz, 0, h / 2, 0, uv, (x, y, z) => { const l = Math.hypot(x * bulge, 1, z * bulge); return [x * bulge / l, 1 / l, z * bulge / l]; }, lo, hi); }
  return b.geo();
}
function rockGeo(r) {
  let g = new THREE.IcosahedronGeometry(0.5, 2); g.deleteAttribute('uv'); g.deleteAttribute('normal'); g = mergeVertices(g, 1e-3);
  const P = g.attributes.position, a = r() * 9, b2 = r() * 9;
  for (let i = 0; i < P.count; i++) { V.fromBufferAttribute(P, i); const k = 1 + Math.sin(V.x * 5 + a) * 0.13 + Math.sin(V.y * 7 + b2) * 0.1 + Math.sin(V.z * 6 + a * 2) * 0.12 + Math.sin((V.x + V.z) * 13) * 0.04; V.multiplyScalar(k); V.y = Math.max(-0.2, V.y * 0.68); P.setXYZ(i, V.x, V.y, V.z); }
  g.computeVertexNormals();
  return finish(g, (c, p, n) => { const t = clamp01(n.y * 0.5 + 0.5), s = 0.5 + 0.5 * Math.sin(p.x * 17 + p.z * 13); c.setRGB(0.34 + t * 0.34 + s * 0.05, 0.13 + t * 0.14 + s * 0.02, 0.07 + t * 0.07); });
}
function moundGeo(r) {
  const rings = 9, rad = 12, g = new THREE.BufferGeometry(), p = [], ix = [], ph = r() * 6;
  for (let i = 0; i <= rings; i++) { const v = i / rings, rr = 0.46 * Math.pow(1 - v, 0.6) * (1 + 0.12 * Math.sin(v * 11 + ph)) + 0.02; for (let k = 0; k <= rad; k++) { const a = k / rad * 6.283, lump = 1 + 0.26 * Math.sin(a * 4 + v * 3 + ph) + 0.16 * Math.sin(a * 7 - v * 9 + ph * 2); p.push(Math.cos(a) * rr * lump + Math.sin(v * 4 + ph) * 0.06, v * (1 + 0.06 * Math.sin(a * 2 + ph)) - 0.08, Math.sin(a) * rr * lump); } }
  for (let i = 0; i < rings; i++) for (let k = 0; k < rad; k++) { const a = i * (rad + 1) + k, d = a + rad + 1; ix.push(a, d, a + 1, a + 1, d, d + 1); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals();
  const N = g.attributes.normal; for (let i = 0; i <= rings; i++) { const a = i * (rad + 1), z = a + rad; V.fromBufferAttribute(N, a).add(V2.fromBufferAttribute(N, z)).normalize(); N.setXYZ(a, V.x, V.y, V.z); N.setXYZ(z, V.x, V.y, V.z); }
  return finish(g, (c, pp) => { const s = 0.5 + 0.5 * Math.sin(pp.y * 9 + Math.atan2(pp.z, pp.x) * 3 + ph); c.setRGB(0.40 + s * 0.14, 0.17 + s * 0.06, 0.09 + s * 0.03); });
}
function boxGeo(w, h, d, y0, colourFn) { const g = new THREE.BoxGeometry(w, h, d); g.translate(0, y0 + h / 2, 0); return finish(g, colourFn); }
function flagGeos() {
  const pole = new THREE.CylinderGeometry(0.022, 0.026, 2.6, 6); pole.translate(0, 1.3, 0); finish(pole, c => c.setRGB(0.82, 0.8, 0.76));
  const b = builder(), segs = 5, L = 1.0, Hh = 0.52, top = 2.56;
  for (let i = 0; i < segs; i++) { const u0 = i / segs, u1 = (i + 1) / segs, x0 = u0 * L, x1 = u1 * L, z0 = Math.sin(u0 * 4.2) * 0.07 * u0, z1 = Math.sin(u1 * 4.2) * 0.07 * u1, h0 = Hh * (1 - u0) / 2, h1 = Hh * (1 - u1) / 2, cy = top - Hh / 2 - u0 * 0.06, cy1 = top - Hh / 2 - u1 * 0.06;
    const base = i * 4, sh0 = 0.86 + 0.2 * Math.cos(u0 * 4.2), sh1 = 0.86 + 0.2 * Math.cos(u1 * 4.2);
    b.card((x0 + x1) / 2, (cy + cy1) / 2, (z0 + z1) / 2, (x1 - x0) / 2, (cy1 - cy) / 2, (z1 - z0) / 2, 0, (h0 + h1) / 2, 0, UV_WHITE, () => [-0.35, 0.35, 0.87], [sh0, sh0, sh0], [sh1, sh1, sh1]); void base; }
  const pen = b.geo(), P = pen.attributes.position;                 // squeeze each strip into the pennant taper
  for (let i = 0; i < segs; i++) { const u0 = i / segs, u1 = (i + 1) / segs, cy = top - Hh / 2; const set = (k, u, s) => P.setY(i * 4 + k, cy - u * 0.06 + s * Hh * (1 - u) / 2); set(0, u0, -1); set(1, u1, -1); set(2, u1, 1); set(3, u0, 1); }
  return { pole, pen };
}
function tyreGeo() { const g = new THREE.TorusGeometry(0.27, 0.12, 7, 14); g.rotateX(Math.PI / 2); return finish(g, (c, p, n) => { const d = Math.pow(clamp01(n.y), 2) * 0.55; c.setRGB(0.035 + d * 0.3, 0.033 + d * 0.13, 0.036 + d * 0.07); }); }
function windmillGeos() {
  const b = builder(), steel = [0.62, 0.63, 0.66], dark = [0.4, 0.4, 0.43], Ht = 7.4;
  for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) b.tube([[sx * 0.95, -0.3, sz * 0.95], [sx * 0.55, Ht * 0.5, sz * 0.55], [sx * 0.14, Ht, sz * 0.14]], 0.04, 0.03, 4, UV_WHITE, dark, steel);
  for (const h of [0.22, 0.45, 0.68, 0.88]) { const w = 0.95 - (0.95 - 0.14) * h + 0.02, y = Ht * h; for (const [ax, az, bx, bz] of [[-1, 1, 1, 1], [1, 1, 1, -1], [1, -1, -1, -1], [-1, -1, -1, 1]]) b.tube([[ax * w, y, az * w], [(ax + bx) / 2 * w, y, (az + bz) / 2 * w], [bx * w, y, bz * w]], 0.02, 0.02, 3, UV_WHITE, steel, steel); }
  for (let k = 0; k < 3; k++) { const h0 = [0.22, 0.45, 0.68][k], h1 = [0.45, 0.68, 0.88][k], w0 = 0.95 - 0.81 * h0, w1 = 0.95 - 0.81 * h1; b.tube([[-w0, Ht * h0, w0], [0, Ht * (h0 + h1) / 2, (w0 + w1) / 2], [w1, Ht * h1, w1]], 0.014, 0.014, 3, UV_WHITE, steel, steel); b.tube([[w0, Ht * h0, w0], [0, Ht * (h0 + h1) / 2, (w0 + w1) / 2], [-w1, Ht * h1, w1]], 0.014, 0.014, 3, UV_WHITE, steel, steel); }
  b.tube([[0, Ht, 0], [0, Ht + 0.3, 0], [0, Ht + 0.55, 0]], 0.09, 0.07, 6, UV_WHITE, dark, dark);
  b.tube([[0, Ht + 0.5, 0.25], [0, Ht + 0.5, -0.9], [0, Ht + 0.5, -2.0]], 0.022, 0.018, 4, UV_WHITE, steel, steel);                      // tail boom
  b.card(0, Ht + 0.5, -2.2, 0, 0, 0.45, 0, 0.42, 0, UV_WHITE, () => [0.9, 0.3, 0.3], [0.7, 0.2, 0.14], [0.78, 0.25, 0.16]);              // faded red vane
  const tower = b.geo();
  const w = builder(), blades = 18, R0 = 0.4, R1 = 1.5;
  for (let i = 0; i < blades; i++) { const a = i / blades * 6.283, ca = Math.cos(a), sa = Math.sin(a), mid = (R0 + R1) / 2, half = (R1 - R0) / 2, wd = 0.19, sh = 0.72 + 0.2 * Math.sin(i * 2.4); w.card(ca * mid, sa * mid, 0, -sa * wd, ca * wd, 0.05, ca * half, sa * half, 0, UV_WHITE, () => [0.1, 0.3, 0.95], [sh, sh, sh * 1.03], [sh * 1.1, sh * 1.1, sh * 1.13]); }
  const ring = (R, t) => { for (let i = 0; i < 24; i++) { const a0 = i / 24 * 6.283, a1 = (i + 1) / 24 * 6.283, am = (a0 + a1) / 2, ch = R * Math.tan(Math.PI / 24); w.card(Math.cos(am) * R, Math.sin(am) * R, 0.02, -Math.sin(am) * ch, Math.cos(am) * ch, 0, Math.cos(am) * t, Math.sin(am) * t, 0, UV_WHITE, () => [0.1, 0.3, 0.95], dark, dark); } };
  ring(R1, 0.025); ring(R0, 0.025); ring(0.08, 0.08);
  return { tower, wheel: w.geo() };
}
function tankGeo() {
  const parts = builder();
  for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) parts.tube([[sx * 1.1, -0.3, sz * 1.1], [sx * 1.1, 0.6, sz * 1.1], [sx * 1.1, 1.5, sz * 1.1]], 0.07, 0.07, 4, UV_WHITE, [0.3, 0.24, 0.2], [0.36, 0.3, 0.26]);
  const g = parts.geo(), cyl = new THREE.CylinderGeometry(1.5, 1.5, 2.0, 22, 14, false); cyl.translate(0, 2.5, 0);
  finish(cyl, (c, p) => { const ring = Math.round((p.y - 1.5) / 2.0 * 14), k = ring % 2 ? 0.70 : 0.52, rust = clamp01(1 - (p.y - 1.5) / 0.9) * 0.3 * (0.5 + 0.5 * Math.sin(Math.atan2(p.z, p.x) * 7)); c.setRGB(k * (1 + rust * 0.5), k * (1 - rust * 0.35), k * (1.02 - rust * 0.6)); });
  const roof = new THREE.ConeGeometry(1.62, 0.5, 22, 1); roof.translate(0, 3.75, 0); finish(roof, c => c.setRGB(0.6, 0.6, 0.62));
  return [g, cyl, roof];
}

// growable merged mesh data: every static prop in a chunk becomes one draw call
function batch() { return { p: [], n: [], u: [], c: [], w: [], ix: [], count: 0 }; }
const BM = new THREE.Matrix4(), BQ = new THREE.Quaternion(), BE = new THREE.Euler(), BS = new THREE.Vector3(), BP = new THREE.Vector3();
function addTo(b, geo, x, y, z, ry = 0, sx = 1, sy = sx, tint = null, rx = 0, rz = 0, sw = null) {
  BE.set(rx, ry, rz); BQ.setFromEuler(BE); BS.set(sx, sy, sx); BP.set(x, y, z); BM.compose(BP, BQ, BS); NM.getNormalMatrix(BM);
  const P = geo.attributes.position, N = geo.attributes.normal, U = geo.attributes.uv, K = geo.attributes.color, I = geo.index.array, base = b.count, n = P.count;
  const tr = tint ? tint[0] : 1, tg = tint ? tint[1] : 1, tb = tint ? tint[2] : 1;
  for (let i = 0; i < n; i++) { V.fromBufferAttribute(P, i).applyMatrix4(BM); b.p.push(V.x, V.y, V.z); V.fromBufferAttribute(N, i).applyMatrix3(NM).normalize(); b.n.push(V.x, V.y, V.z); b.u.push(U.getX(i), U.getY(i)); b.c.push(K.getX(i) * tr, K.getY(i) * tg, K.getZ(i) * tb); }
  for (let i = 0; i < I.length; i++) b.ix.push(I[i] + base);
  for (let i = 0; i < n; i++) b.w.push(sw ? Math.max(0, sw[0] * P.getX(i) + sw[1] * (P.getY(i) - sw[2])) : 0);
  b.count += n;
}
function batchGeo(b) {
  if (!b.count) return null; const g = new THREE.BufferGeometry();
  g.setAttribute('aSway', new THREE.Float32BufferAttribute(b.w, 1));
  g.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(b.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(b.u, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(b.c, 3));
  g.setIndex(b.count > 65535 ? new THREE.Uint32BufferAttribute(b.ix, 1) : new THREE.Uint16BufferAttribute(b.ix, 1)); g.computeBoundingSphere(); g.computeBoundingBox(); return g;
}

// ASSETS' scenery GLBs become the same kind of geometry as the kit above (white texel uv, vertex colours), in the space of `root`
function kitGeo(root, skip = [], keepUv = false) {
  root.updateWorldMatrix(true, true); const inv = new THREE.Matrix4().copy(root.matrixWorld).invert(), b = batch(), M = new THREE.Matrix4(), nm = new THREE.Matrix3(), wu = (UV_WHITE[0] + UV_WHITE[2]) / 2, wv = (UV_WHITE[1] + UV_WHITE[3]) / 2;
  const walk = o => {
    if (o !== root && skip.includes(o.name)) return;
    if (o.isMesh) { const G = o.geometry, P = G.attributes.position, N = G.attributes.normal, K = G.attributes.color, U = G.attributes.uv, base = b.count; M.multiplyMatrices(inv, o.matrixWorld); nm.getNormalMatrix(M);
      for (let i = 0; i < P.count; i++) { V.fromBufferAttribute(P, i).applyMatrix4(M); b.p.push(V.x, V.y, V.z); if (N) V.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); else V.set(0, 1, 0); b.n.push(V.x, V.y, V.z); if (keepUv && U) b.u.push(U.getX(i), U.getY(i)); else b.u.push(wu, wv); if (K) b.c.push(K.getX(i), K.getY(i), K.getZ(i)); else b.c.push(1, 1, 1); b.w.push(0); }
      if (G.index) { const I = G.index.array; for (let i = 0; i < I.length; i++) b.ix.push(I[i] + base); } else for (let i = 0; i < P.count; i++) b.ix.push(base + i);
      b.count += P.count; }
    o.children.forEach(walk);
  };
  walk(root); return batchGeo(b);
}
function rangeTexture(seed, o) {                                    // blue ranges / forested hills for the High Country cards
  const W = 2048, H = 256, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d'), r = rng(seed);
  const ks = [2, 4, 6, 10, 18, 34, 58], as = [0.42, 0.3, 0.2, 0.12, 0.07, 0.035, 0.02], ph = ks.map(() => r() * 6.283);
  const f = x => { const u = x / W * 6.283; let v = 0; for (let i = 0; i < ks.length; i++) v += as[i] * (o.soft ? 0.5 + 0.5 * Math.sin(u * ks[i] + ph[i]) : 1 - Math.abs(Math.sin(u * ks[i] / 2 + ph[i]))); return H - o.base - v * o.amp; };
  g.beginPath(); g.moveTo(0, H); for (let x = 0; x <= W; x += 3) g.lineTo(x, f(x)); g.lineTo(W, H); g.closePath();
  const gr = g.createLinearGradient(0, H - o.base - o.amp, 0, H); gr.addColorStop(0, o.top); gr.addColorStop(0.55, o.mid || o.bot); gr.addColorStop(1, o.bot); g.fillStyle = gr; g.fill(); g.save(); g.clip();
  if (o.snow) { const sy = H - o.base - o.amp * 0.62; for (let x = 0; x < W; x += 3) { const y = f(x); if (y < sy) { g.fillStyle = 'rgba(250,252,255,0.9)'; g.fillRect(x, y, 3, (sy - y) * (0.5 + 0.3 * Math.sin(x * 0.21) + 0.15 * Math.sin(x * 0.07))); } } }
  if (o.trees) for (let i = 0; i < 1500; i++) { const x = r() * W, y = f(x) + r() * r() * 60, s = 2 + r() * 3; g.fillStyle = r() < 0.5 ? o.trees[0] : o.trees[1]; g.beginPath(); g.ellipse(x, y, s * 1.3, s, 0, 0, 6.3); g.fill(); }
  for (let x = 0; x < W; x += 6) { const y = f(x), sl = f(x + 6) - y; if (sl > 0.6) { g.fillStyle = 'rgba(30,40,90,0.10)'; g.fillRect(x, y, 6, 60); } else if (sl < -0.6) { g.fillStyle = 'rgba(255,240,220,0.10)'; g.fillRect(x, y, 6, 40); } }
  g.restore();
  const t = new THREE.CanvasTexture(cv); t.wrapS = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
function mistTexture() {
  const W = 1024, H = 128, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d'), r = rng(61);
  for (let i = 0; i < 90; i++) { const x = r() * W, y = 60 + r() * 50, rx = 80 + r() * 160, ry = 10 + r() * 22; for (const ox of [-W, 0, W]) { g.save(); g.translate(x + ox, y); g.scale(rx / ry, 1); const gr = g.createRadialGradient(0, 0, 0, 0, 0, ry); gr.addColorStop(0, 'rgba(255,255,255,0.16)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(-ry, -ry, ry * 2, ry * 2); g.restore(); } }
  const t = new THREE.CanvasTexture(cv); t.wrapS = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t;
}
function rooTexture() {                                             // a kangaroo mid-hop, facing +x, as a plain silhouette
  const cv = document.createElement('canvas'); cv.width = cv.height = 128; const g = cv.getContext('2d'); g.fillStyle = g.strokeStyle = '#ffffff'; g.lineCap = 'round'; g.lineJoin = 'round';
  const el = (x, y, rx, ry, a) => { g.beginPath(); g.ellipse(x, y, rx, ry, a, 0, 6.3); g.fill(); };
  el(58, 64, 30, 15, -0.5); el(84, 42, 9, 17, 0.55); el(97, 25, 11, 6, 0.3); el(90, 13, 2.6, 9, -0.25); el(95, 13, 2.6, 9, 0.1); el(50, 80, 15, 9, 0.8);
  g.beginPath(); g.moveTo(40, 66); g.quadraticCurveTo(18, 84, 2, 78); g.quadraticCurveTo(20, 96, 44, 82); g.closePath(); g.fill();
  g.lineWidth = 6; g.beginPath(); g.moveTo(54, 86); g.lineTo(42, 104); g.lineTo(68, 112); g.stroke(); g.lineWidth = 4; g.beginPath(); g.moveTo(84, 52); g.lineTo(96, 64); g.stroke();
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function birdTexture() {
  const cv = document.createElement('canvas'); cv.width = 64; cv.height = 32; const g = cv.getContext('2d'); g.strokeStyle = '#fff'; g.lineWidth = 4; g.lineCap = 'round';
  g.beginPath(); g.moveTo(4, 20); g.quadraticCurveTo(18, 2, 32, 18); g.quadraticCurveTo(46, 2, 60, 20); g.stroke();
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
}

// ------------------------------------------------------------------ the world
export function createWorld(renderer, quality) {
  const auto = quality === 'auto' || !quality; if (auto) quality = (navigator.hardwareConcurrency || 4) >= 6 && !/Android|iPhone|iPad/i.test(navigator.userAgent) ? 'high' : 'medium';
  const tier = quality === 'high' ? 2 : quality === 'medium' ? 1 : 0, hi = tier === 2;
  const scene = new THREE.Scene(); scene.background = C(HAZE);
  const hazeCol = C(HAZE);
  scene.fog = new THREE.FogExp2(hazeCol, 0.0052);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, hi ? 1.75 : tier === 1 ? 1.5 : 1.25));

  // --- light: warm low key, cool sky fill, red bounce from the ground
  const hemi = new THREE.HemisphereLight('#a9c1ea', '#c4683f', 1.05); scene.add(hemi);
  const sun = new THREE.DirectionalLight('#ffd3a2', 3.1); scene.add(sun, sun.target);
  const SHADOW_HALF = 21, SHADOW_RES = hi ? 2048 : 1024;
  if (tier >= 1) {
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; sun.castShadow = true; sun.shadow.mapSize.set(SHADOW_RES, SHADOW_RES);
    const sc = sun.shadow.camera; sc.left = -SHADOW_HALF; sc.right = SHADOW_HALF; sc.top = SHADOW_HALF * 0.6; sc.bottom = -SHADOW_HALF * 0.6; sc.near = 1; sc.far = 140; sc.updateProjectionMatrix();
    sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.05; sun.shadow.radius = 2.2;
  }
  const lRight = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), SUN_DIR).normalize(), lUp = new THREE.Vector3().crossVectors(SUN_DIR, lRight).normalize(), sCentre = new THREE.Vector3(); let texel = SHADOW_HALF * 2 / SHADOW_RES;

  // --- sky dome (gradient, sun-side glow, painted clouds); the same shader feeds the PMREM for the bike metals
  const clouds = cloudTexture();
  const skyUniforms = env => ({ clouds: { value: clouds }, sunDir: { value: SUN_DIR }, shift: { value: 0 }, env: { value: env }, cHaze: { value: hazeCol }, c1: { value: C('#efb7a0') }, c2: { value: C('#a3adc4') }, c3: { value: C('#4f78b4') }, c4: { value: C('#1f4687') }, cGround: { value: C('#b9552a') }, warm: { value: 1 }, stars: { value: 0 } });
  const skyMat = env => new THREE.ShaderMaterial({ uniforms: skyUniforms(env), side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false,
    vertexShader: 'varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform sampler2D clouds; uniform vec3 sunDir, cHaze, c1, c2, c3, c4, cGround; uniform float shift, env, warm, stars; varying vec3 vDir;
      void main(){ vec3 d = normalize(vDir); float h = d.y;
        vec3 c = mix(cHaze, c1, smoothstep(0.0, 0.05, h)); c = mix(c, c2, smoothstep(0.03, 0.12, h)); c = mix(c, c3, smoothstep(0.09, 0.24, h)); c = mix(c, c4, smoothstep(0.22, 0.6, h));
        float az = dot(normalize(d.xz + vec2(1e-5)), normalize(sunDir.xz)) * 0.5 + 0.5, g = az * az * az;
        c += vec3(1.0, 0.52, 0.22) * g * 0.42 * warm * exp(-max(h, 0.0) * 4.5);
        c *= mix(0.9, 1.08, az);
        float sd = max(dot(d, sunDir), 0.0); c += vec3(1.0, 0.72, 0.42) * (pow(sd, 24.0) * 0.9 + pow(sd, 900.0) * 40.0);
        if (stars > 0.0 && h > 0.05) { vec2 sp = vec2(atan(d.x, -d.z) * 70.0, h * 120.0), ip = floor(sp), fp = fract(sp) - 0.5; float hh = fract(sin(dot(ip, vec2(127.1, 311.7))) * 43758.5453), h2 = fract(hh * 57.3);
          c += vec3(1.0, 0.93, 0.82) * step(0.93, hh) * smoothstep(0.16 + h2 * 0.14, 0.0, length(fp + (vec2(h2, fract(h2 * 13.0)) - 0.5) * 0.5)) * stars * smoothstep(0.07, 0.3, h) * (0.5 + h2 * 2.5) * (1.0 - env); }
        vec2 cu = vec2(atan(d.x, -d.z) / 2.0944 + 0.5 + shift, h / 0.42);
        vec4 cl = texture2D(clouds, cu); float ca = cl.a * smoothstep(0.015, 0.07, h) * step(cu.y, 0.995) * (1.0 - env);
        c = mix(c, cl.rgb * (1.0 + g * 0.5), ca * 0.9);
        if (h < 0.0) c = mix(cHaze, cGround, smoothstep(0.0, -0.22, h) * env);
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
  const skyGeo = new THREE.SphereGeometry(1000, 32, 20), sky = new THREE.Mesh(skyGeo, skyMat(0)); sky.frustumCulled = false; sky.renderOrder = -100; scene.add(sky);
  { const es = new THREE.Scene(), em = skyMat(1), eMesh = new THREE.Mesh(skyGeo, em); es.add(eMesh); const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(es, 0.025, 0.1, 3000).texture; scene.environmentIntensity = 0.75; pm.dispose(); em.dispose(); }

  // --- far parallax cards (camera-locked in x, texture scrolls): far mesas, mid mesas, scrubby ridge
  const layers = [];
  const addLayer = (tex, z, y, w, h, k, tileH = h) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, transparent: true, fog: false, depthWrite: false })); const tile = tileH * tex.image.width / tex.image.height; tex.repeat.x = w / tile; m.position.set(0, y, z); m.renderOrder = -10 + layers.length; m.frustumCulled = false; scene.add(m); layers.push({ m, tex, k, tile }); };
  addLayer(mesaTexture(3, { n: 5, w: 150, h: 120, cliff: '#c98562', cliff2: '#b9704e', talus: '#cf8a62', haze: 0.62 }), -640, 62, 2400, 120, 0.07);
  addLayer(mesaTexture(8, { n: 4, w: 210, h: 170, cliff: '#c4683f', cliff2: '#a9502f', talus: '#c9703f', haze: 0.34 }), -455, 53, 1800, 100, 0.18);
  addLayer(ridgeTexture(5), -318, 17.5, 1500, 22, 0.5);
  for (const l of layers) l.reg = 'red-centre';

  // --- shared textures and materials
  const loader = new THREE.TextureLoader(), pending = [];
  const load = (name, srgb) => { let done; pending.push(new Promise(r => done = r)); const t = loader.load(artUrl(name), done, undefined, () => { console.warn('world: texture missing', name); done(); }); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy()); return t; };
  const texTerrain = load('ground_laterite_diff.jpg', true), texTrack = load('ground_dirt_diff.jpg', true), texNor = tier >= 1 ? load('ground_laterite_nor.jpg', false) : null;
  let ready = Promise.all(pending); const texCache = { 'ground_laterite_diff.jpg': texTerrain, 'ground_dirt_diff.jpg': texTrack }, tex = n => texCache[n] || (texCache[n] = load(n, true));
  const rutTex = rutTexture(), soft = softTexture(), { atlas, blurTex } = paintAtlas();
  const gU = { avgCol: { value: new THREE.Vector3(0.586, 0.19, 0.066) }, tone: { value: new THREE.Vector4(1, 1, 1, 0) }, map2: { value: texTrack }, hazeC: { value: hazeCol }, rutMap: { value: rutTex }, lineT: { value: new THREE.Vector4(1, 1, 1, 0) }, poolK: { value: new THREE.Vector4(30, 0, -999, 0) }, poolC: { value: new THREE.Vector3(1.0, 0.76, 0.46) }, rutK: { value: new THREE.Vector3(1 / 24, TRACK_BACK - RUT_PAD, 1 / (TRACK_FRONT - TRACK_BACK + RUT_PAD * 2)) } };
  const groundMat = new THREE.MeshLambertMaterial({ vertexColors: true, map: texTerrain, normalMap: texNor });
  if (texNor) groundMat.normalScale.set(0.55, 0.55);
  groundMat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, gU);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aMix; varying float vMix; varying float vBk; varying vec2 vRut; varying vec2 vLp; uniform vec3 rutK;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMix = aMix; vLp = position.xz; vBk = smoothstep(6.6, 34.0, -position.z) - smoothstep(2.25, 3.4, position.z); vRut = vec2(position.x * rutK.x, (position.z - rutK.y) * rutK.z);');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D map2, rutMap; uniform vec4 tone, lineT, poolK; uniform vec3 avgCol, hazeC, poolC; varying float vMix; varying float vBk; varying vec2 vRut; varying vec2 vLp;')
      .replace('#include <map_fragment>', `vec4 tA = texture2D(map, vMapUv); vec4 tB = texture2D(map2, vMapUv * 1.31 + 0.37);
        vec4 tFar = texture2D(map, vMapUv * 0.19);                                   // second octave hides the tiling further out
        tA.rgb = mix(tA.rgb, tA.rgb * (tFar.rgb / avgCol), 0.45);
        diffuseColor *= mix(tA, tB, min(vMix, 1.0)); float rib_ = smoothstep(1.2, 1.8, vMix);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.45, 0.45, 0.1))) * tone.rgb, tone.a);   // region re-tone (0 in the Red Centre)
        diffuseColor.rgb = mix(diffuseColor.rgb, dot(diffuseColor.rgb, vec3(0.4, 0.45, 0.15)) * lineT.rgb, lineT.a * rib_);   // packed, paler racing line
        float rut = texture2D(rutMap, vRut).r * 2.0; rut = mix(1.0, rut, step(0.0, vRut.y) * step(vRut.y, 1.0));
        diffuseColor.rgb *= vec3(rut, mix(rut, rut * rut, 0.35), mix(rut, rut * rut, 0.5));
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(dot(diffuseColor.rgb, vec3(0.3, 0.55, 0.15))), hazeC, 0.4), max(vBk, 0.0) * 0.5);
        float fr_ = max(-vBk, 0.0); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.3, 0.55, 0.15))) * vec3(0.8, 0.78, 0.92), fr_ * 0.72) * (1.0 - fr_ * 0.38);
        float pdx_ = mod(vLp.x, poolK.x) - poolK.x * 0.5, pax_ = vLp.x - poolK.z, pz_ = vLp.y + 3.4;
        float pool_ = exp(-pdx_ * pdx_ / 52.0 - pz_ * pz_ / 30.0) + 0.9 * exp(-pax_ * pax_ / 40.0 - pz_ * pz_ / 60.0);
        totalEmissiveRadiance += diffuseColor.rgb * vColor.rgb * poolC * pool_ * poolK.y;   // the bank in front of the lanes: duller and darker than the track   // everything behind the lanes sits back: less saturated, hazier`);
  };
  groundMat.customProgramCacheKey = () => 'ground-r5';
  const propMat = new THREE.MeshLambertMaterial({ vertexColors: true, map: atlas, alphaTest: 0.36, alphaToCoverage: tier >= 1 });
  const uTime = { value: 0 }, uSafe = { value: [0, 1, 2, 3].map(() => new THREE.Vector4(-1e5, -1e5, -1e5, -1e5)) };
  const SAFE_GLSL = 'uniform vec4 uSafe[4]; float safeMask(){ vec2 p = gl_FragCoord.xy; float m = 1.0; for (int i = 0; i < 4; i++) { vec4 r = uSafe[i]; float d = max(max(r.x - p.x, p.x - r.z), max(r.y - p.y, p.y - r.w)); m = min(m, smoothstep(0.0, 22.0, d)); } return m; }';
  propMat.onBeforeCompile = sh => { sh.uniforms.uTime = uTime; sh.uniforms.uSafe = uSafe; sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vFr;\n' + SAFE_GLSL).replace('#include <alphatest_fragment>', 'if (vFr > 0.5) diffuseColor.a *= safeMask();\n#include <alphatest_fragment>'); sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aSway; uniform float uTime; varying float vFr;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvFr = step(' + (TRACK_FRONT + 0.2).toFixed(2) + ', position.z);\nfloat sw_ = aSway * (sin(uTime * 2.1 + position.x * 0.7 + position.z * 0.9) * 0.6 + sin(uTime * 5.3 + position.x * 3.1 + position.y * 2.0) * 0.4); transformed.z += sw_; transformed.x += sw_ * 0.45;'); };
  propMat.customProgramCacheKey = () => 'prop-r5';
  const archCut = { value: new THREE.Vector2(1e5, 0) }, gateCut = { value: new THREE.Vector2(TRACK_FRONT - 0.45, 99) }, cutMat = cu => { const m = new THREE.MeshLambertMaterial({ vertexColors: true, map: atlas, alphaTest: 0.36 }); m.onBeforeCompile = sh => cutCompile(sh, cu); return m; };
  const cutCompile = (sh, cu) => { sh.uniforms.archCut = cu; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAp = position;'); sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vAp; uniform vec2 archCut;').replace('#include <alphatest_fragment>', 'if (vAp.z > archCut.x && vAp.y < archCut.y) discard;\n#include <alphatest_fragment>'); };
  const archMat = cutMat(archCut), gateMat = cutMat(gateCut);
  const propDepth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: atlas, alphaTest: 0.32 });
  const fgMat = new THREE.ShaderMaterial({ uniforms: { map: { value: blurTex }, uSafe }, vertexColors: true, transparent: true, depthWrite: false,
    vertexShader: 'varying vec2 vUv; varying vec3 vC; varying float vF; void main(){ vUv = uv; vC = color; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; vec2 nd = gl_Position.xy / gl_Position.w; vF = smoothstep(1.5, 4.5, -mv.z) * (1.0 - smoothstep(-0.8, -0.5, nd.y)) * (1.0 - smoothstep(0.42, 0.62, abs(nd.x))); }',
    fragmentShader: SAFE_GLSL + ' uniform sampler2D map; varying vec2 vUv; varying vec3 vC; varying float vF; void main(){ vec4 t = texture2D(map, vUv); gl_FragColor = vec4(t.rgb * vC, min(1.0, t.a * 1.5) * vF * 0.8 * safeMask());\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' });

  // --- prop kit (built once)
  const R0 = rng(99), trees = [gumTree(R0), gumTree(R0), gumTree(R0), gumTree(R0), gumTree(R0)];
  const spinGeo = crossCards(3, 1.05, 0.66, UV_SPIN, -0.04, [0.62, 0.6, 0.55], [1.12, 1.1, 1.0]), bushGeo = crossCards(3, 1.7, 0.86, UV_BUSH, -0.05, [0.6, 0.6, 0.58], [1.1, 1.1, 1.05], 0.8);
  const fgGeo = (() => { const b = builder(); b.card(0, 0.5, 0, 0.5, 0, 0, 0, 0.5, 0, [0, 0, 1, 1], () => [0, 1, 0], [0.3, 0.22, 0.15], [0.95, 0.74, 0.46]); return b.geo(); })();
  const rocks = [rockGeo(R0), rockGeo(R0), rockGeo(R0)], mounds = [moundGeo(R0), moundGeo(R0)], flag = flagGeos(), tyre = tyreGeo(), mill = windmillGeos(), tank = tankGeo();
  const stake = boxGeo(0.05, 0.52, 0.05, -0.06, (c, p) => p.y > 0.3 ? c.setRGB(1.0, 0.36, 0.1) : c.setRGB(0.88, 0.86, 0.8));
  const post = boxGeo(0.1, 1.35, 0.1, -0.2, (c, p) => { const k = 0.34 + 0.1 * Math.sin(p.y * 9); c.setRGB(k * 1.1, k * 0.95, k * 0.85); });
  const FLAGC = [[0.03, 0.42, 0.42], [0.9, 0.88, 0.82], [1.0, 0.2, 0.04]];
  const SW_TREE = [0, 0.014, 2.2], SW_GRASS = [0, 0.15, 0.05], SW_FLAG = [0.2, 0, 0];
  const flat = (r_, g_, b_) => c => c.setRGB(r_, g_, b_);
  const boardA = boxGeo(0.34, 0.34, 0.06, -0.06, flat(1.0, 0.32, 0.06)), boardB = boxGeo(0.34, 0.34, 0.06, -0.06, flat(0.95, 0.94, 0.9));
  const flowerGeo = crossCards(2, 0.06, 0.06, UV_WHITE, 0.12, [1, 1, 1], [1, 1, 1]);
  const pandanus = (() => { const b = builder(); b.tube([[0, -0.2, 0], [0.18, 1.1, 0.05], [0.05, 2.3, 0]], 0.13, 0.085, 6, UV_BARK, [0.62, 0.5, 0.38], [0.74, 0.66, 0.5]); const bb = batch(); addTo(bb, b.geo(), 0, 0, 0); for (let i = 0; i < 3; i++) addTo(bb, spinGeo, 0.05, 2.05 - i * 0.12, 0, i * 1.1, 2.5 - i * 0.2, 2.1, [0.42, 0.74, 0.3]); return batchGeo(bb); })();
  // spectators: soft rounded figures in four poses. Each pose is two meshes: `skin` (legs, head, forearms: tinted by skin tone) and `shirt` (torso, sleeves: tinted by shirt colour)
  const crowd = (() => {
    const cap = (bb, r_, x0, y0, x1, y1, z, col) => { const len = Math.hypot(x1 - x0, y1 - y0), c = new THREE.CapsuleGeometry(r_, len, 3, 8); c.rotateZ(Math.atan2(-(x1 - x0), y1 - y0)); c.translate((x0 + x1) / 2, (y0 + y1) / 2, z); addTo(bb, finish(c, col), 0, 0, 0); };
    const skinC = (c, p_) => c.setRGB(0.86, 0.6, 0.45), legC = [flat(0.1, 0.12, 0.2), flat(0.2, 0.22, 0.3), flat(0.42, 0.36, 0.26), flat(0.07, 0.07, 0.09)], white = flat(1, 1, 1);
    const ARM = { up: [[0.2, 1.4], [0.33, 1.62], [0.29, 1.93]], down: [[0.2, 1.4], [0.27, 1.14], [0.25, 0.9]], pump: [[0.2, 1.4], [0.4, 1.36], [0.44, 1.68]], wave: [[0.2, 1.4], [0.4, 1.56], [0.52, 1.86]] };
    const POSES = [['up', 'up'], ['down', 'wave'], ['pump', 'pump'], ['down', 'down'], ['up', 'down']];
    return POSES.map((pose, pi) => { const sk = batch(), sh = batch();
      for (const sx of [-1, 1]) { cap(sk, 0.072, sx * 0.085, 0.07, sx * 0.09, 0.84, 0, legC[pi % legC.length]); const a = ARM[pose[sx < 0 ? 0 : 1]]; cap(sh, 0.058, sx * a[0][0], a[0][1], sx * a[1][0], a[1][1], 0.01, white); cap(sk, 0.043, sx * a[1][0], a[1][1], sx * a[2][0], a[2][1], 0.03, skinC); const hd = new THREE.SphereGeometry(0.056, 8, 6); hd.translate(sx * a[2][0], a[2][1] + 0.04, 0.03); addTo(sk, finish(hd, skinC), 0, 0, 0); }
      const head = new THREE.SphereGeometry(0.118, 14, 10); head.scale(0.94, 1.08, 1); head.translate(0, 1.64, 0.01); addTo(sk, finish(head, (c, p_) => (p_.y > 1.7 || p_.z < -0.04) ? c.setRGB(0.16, 0.11, 0.08) : c.setRGB(0.86, 0.6, 0.45)), 0, 0, 0);
      const torso = new THREE.LatheGeometry([[0.0, 0.78], [0.13, 0.8], [0.155, 0.95], [0.14, 1.12], [0.175, 1.3], [0.185, 1.4], [0.13, 1.47], [0.05, 1.52], [0.0, 1.53]].map(q => new THREE.Vector2(q[0], q[1])), 14); torso.scale(1.12, 1, 0.72); addTo(sh, finish(torso, (c, p_) => { const k = 0.82 + 0.18 * clamp01((p_.y - 0.8) / 0.6); c.setRGB(k, k, k); }), 0, 0, 0);
      return { skin: batchGeo(sk), shirt: batchGeo(sh) }; });
  })();
  const hatGeo = (() => { const bb = batch(), brim = new THREE.CylinderGeometry(0.21, 0.21, 0.018, 16), crown = new THREE.CylinderGeometry(0.095, 0.118, 0.1, 14); brim.translate(0, 1.735, 0.01); crown.translate(0, 1.79, 0.01); addTo(bb, finish(brim, flat(0.82, 0.82, 0.82)), 0, 0, 0); addTo(bb, finish(crown, flat(1, 1, 1)), 0, 0, 0); return batchGeo(bb); })();
  // a ute with a real silhouette: bevelled side-profile extrusion (bonnet, raked screen, cab, tray), glass, bumper, hubbed wheels
  const uteGeo = (() => { const bb = batch(), ex = (pts, depth, bevel, col) => { const sh = new THREE.Shape(pts.map(q => new THREE.Vector2(q[0], q[1]))), g = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3, curveSegments: 4 }); g.translate(0, 0, -depth / 2); return finish(g, col); };
    addTo(bb, ex([[-2.36, 0.5], [2.3, 0.5], [2.4, 0.78], [2.34, 1.0], [1.22, 1.09], [0.74, 1.6], [-0.36, 1.64], [-0.5, 1.1], [-0.5, 1.02], [-2.38, 1.02]], 1.62, 0.09, (c, p_) => { const k = p_.y < 0.56 ? 0.3 : 0.86 + 0.14 * clamp01((p_.y - 0.5) / 1.1); c.setRGB(k, k, k); }), 0, 0, 0);
    addTo(bb, ex([[1.1, 1.14], [0.74, 1.54], [-0.3, 1.58], [-0.4, 1.14]], 1.83, 0, flat(0.05, 0.07, 0.1)), 0, 0, 0);                                   // side glass
    addTo(bb, ex([[1.24, 1.12], [1.3, 1.12], [0.83, 1.6], [0.77, 1.6]], 1.5, 0, flat(0.06, 0.09, 0.13)), 0, 0, 0);                                    // windscreen
    addTo(bb, boxGeo(0.16, 0.2, 1.9, 0.44, flat(0.12, 0.12, 0.13)), 2.42, 0, 0); addTo(bb, boxGeo(0.12, 0.18, 1.86, 0.46, flat(0.12, 0.12, 0.13)), -2.44, 0, 0);
    for (const z of [-0.62, 0.62]) addTo(bb, boxGeo(0.06, 0.14, 0.3, 0.8, flat(2.2, 2.0, 1.5)), 2.45, 0, z);
    const wh = new THREE.CylinderGeometry(0.39, 0.39, 0.27, 18); wh.rotateX(Math.PI / 2); finish(wh, (c, p_) => { const rr = Math.hypot(p_.x, p_.y); rr < 0.2 ? c.setRGB(0.5, 0.5, 0.52) : c.setRGB(0.035, 0.035, 0.04); });
    const hub = new THREE.CylinderGeometry(0.22, 0.22, 0.29, 14); hub.rotateX(Math.PI / 2); finish(hub, flat(0.55, 0.56, 0.58));
    for (const [wx, wz] of [[1.5, 0.82], [1.5, -0.82], [-1.42, 0.82], [-1.42, -0.82]]) { addTo(bb, wh, wx, 0.39, wz); addTo(bb, hub, wx, 0.39, wz); } return batchGeo(bb); })();
  const barrier = boxGeo(1.92, 0.86, 0.05, 0.06, (c, p_) => p_.y > 0.84 ? c.setRGB(0.25, 0.25, 0.27) : c.setRGB(1, 1, 1)), barFoot = boxGeo(0.06, 0.1, 0.5, 0, flat(0.2, 0.2, 0.22));
  const pennant = (() => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-0.15, 0, 0, 0.15, 0, 0, 0, -0.36, 0], 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0.5, 0.86, 0, 0.5, 0.86, 0, 0.5, 0.86], 3)); g.setIndex([0, 1, 2, 0, 2, 1]); return finish(g, flat(1, 1, 1)); })();
  const LAMP_H = 4.4, LAMP_Z = -7.55;
  const lightPole = (() => { const bb = batch(); addTo(bb, boxGeo(0.16, LAMP_H, 0.16, -0.2, flat(0.2, 0.21, 0.24)), 0, 0, 0); addTo(bb, boxGeo(1.9, 0.62, 0.3, LAMP_H - 0.3, flat(0.1, 0.1, 0.12)), 0, 0, 0.1); addTo(bb, boxGeo(0.07, 1.5, 0.07, LAMP_H - 1.9, flat(0.2, 0.21, 0.24)), 0.5, 0, 0, 0, 1, 1, null, 0, 0.5); return batchGeo(bb); })();
  // the lamp head: a row of four round lamps, each a soft additive disc (no hard-edged white panel)
  const lampFace = (() => { const bb = batch(), q = finish(new THREE.PlaneGeometry(0.74, 0.74), flat(1, 1, 1), [0, 0, 1, 1]), core = finish(new THREE.PlaneGeometry(0.3, 0.3), flat(1, 1, 1), [0, 0, 1, 1]); for (const dx of [-0.66, -0.22, 0.22, 0.66]) { addTo(bb, q, dx, LAMP_H + 0.01, 0.27); addTo(bb, core, dx, LAMP_H + 0.01, 0.28); } return batchGeo(bb); })(), glowCard = finish(new THREE.PlaneGeometry(6, 6).translate(0, LAMP_H, 0.35), flat(1, 1, 1), [0, 0, 1, 1]);
  const lampMat = new THREE.MeshBasicMaterial({ map: soft, color: new THREE.Color(2.6, 2.25, 1.6), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }), glowMat = new THREE.MeshBasicMaterial({ map: soft, color: new THREE.Color(0.95, 0.8, 0.55), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  // the cone of lit dust under each lamp: a soft additive trapezoid from the lamp head down across the lanes
  const beamGeo = (() => { const g = new THREE.PlaneGeometry(1, 1, 1, 6), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const t = p.getY(i) + 0.5, w = 15 + (1.3 - 15) * t; p.setXYZ(i, p.getX(i) * w, 0.05 + (LAMP_H - 0.05) * t, 0.3 + 6.6 * (1 - t)); } return finish(g, flat(1, 1, 1), [0, 0, 1, 1]); })();
  const beamTex = (() => { const cv = document.createElement('canvas'); cv.width = 64; cv.height = 128; const g = cv.getContext('2d'), im = g.createImageData(64, 128), d = im.data; for (let y = 0; y < 128; y++) for (let x = 0; x < 64; x++) { const u = (x - 31.5) / 32, t = 1 - y / 127, a = Math.exp(-u * u * 5) * (0.16 + 0.84 * t * t) * Math.min(1, (1 - t) * 0 + t * 9) * (1 - Math.pow(Math.abs(u), 6)), k = (y * 64 + x) * 4; d[k] = d[k + 1] = d[k + 2] = 255; d[k + 3] = a * 255; } g.putImageData(im, 0, 0); const t = new THREE.CanvasTexture(cv); return t; })();
  const beamMat = new THREE.MeshBasicMaterial({ map: beamTex, color: new THREE.Color(0.5, 0.39, 0.24), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide });
  const tentGeo = (() => { const bb = batch(); for (const [px, pz] of [[1.4, 1.4], [1.4, -1.4], [-1.4, 1.4], [-1.4, -1.4]]) addTo(bb, boxGeo(0.06, 2.3, 0.06, 0, flat(0.8, 0.8, 0.8)), px, 0, pz); const roof = new THREE.ConeGeometry(2.25, 0.8, 4, 1); roof.rotateY(Math.PI / 4); roof.translate(0, 2.7, 0); addTo(bb, finish(roof, (c, p_) => p_.y > 2.9 ? c.setRGB(0.95, 0.94, 0.9) : c.setRGB(1.0, 0.36, 0.1)), 0, 0, 0); return batchGeo(bb); })();
  // --- ASSETS' scenery GLBs (models/env_*.glb), fetched once; the lap is rebuilt when they arrive
  const K = {}; let disposed = false; const QS = new URLSearchParams(location.search), USE_GUM_GLB = QS.has('gumglb') || (tier >= 2 && !QS.has('nogum')), HUDSAFE = QS.has('hudsafe');   // ASSETS' gums load and batch, but their leaf cards shade black on the back faces under Lambert: off until the normals are fixed
  const kitReady = (async () => {
    const gl = new GLTFLoader(), packed = document.documentElement.dataset.pack === 'json', base = new URL('../models/', import.meta.url).href;
    const get = async n => { try { let buf; if (packed) { const r = await fetch(base + n + '.glb.json'); if (!r.ok) return null; const j = await r.json(), bin = atob(j.b64), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); buf = u.buffer; } else { const r = await fetch(base + n + '.glb'); if (!r.ok) return null; buf = await r.arrayBuffer(); } return (await gl.parseAsync(buf, base)).scene; } catch (e) { console.warn('world: scenery missing', n); return null; } };
    const [gate, arch, wm, fl, ty, te, ra, rb, ...gums0] = await Promise.all(['env_gate', 'env_arch', 'env_windmill', 'env_flag', 'env_tyres', 'env_termite', 'env_rock_a', 'env_rock_b', ...(USE_GUM_GLB ? ['env_spinifex', 'env_gum_a', 'env_gum_b', 'env_gum_c'] : [])].map(get));
    try {
      if (gate) { const names = ['bar_0', 'bar_1', 'bar_2', 'bar_3']; gate.updateWorldMatrix(true, true); K.gate = { body: kitGeo(gate, names), bars: [], pos: [] }; for (const n of names) { const bn = gate.getObjectByName(n); if (bn) { K.gate.bars.push(kitGeo(bn)); K.gate.pos.push(bn.getWorldPosition(new THREE.Vector3())); } } }
      if (arch) { const bn = arch.getObjectByName('banner'); K.arch = { body: kitGeo(arch, ['banner']), banner: bn ? kitGeo(bn, [], true) : null }; const bb = K.arch.body.boundingBox; K.arch.zc = (bb.min.z + bb.max.z) / 2; }
      if (wm) { const fan = wm.getObjectByName('fan'); wm.updateWorldMatrix(true, true); if (fan) K.windmill = { body: kitGeo(wm, ['fan']), fan: kitGeo(fan), pos: fan.getWorldPosition(new THREE.Vector3()) }; }
      if (fl) { const cl = fl.getObjectByName('cloth'); if (cl) K.flag = { pole: kitGeo(fl, ['cloth']), cloth: kitGeo(cl) }; }
      const spx = gums0[0], gums = gums0.slice(1); K.gums = []; for (const gm of [...gums, spx]) { if (!gm) continue; let map = null; gm.traverse(o => { if (o.isMesh && o.material && o.material.map && !map) map = o.material.map; }); if (!map) continue; const geo = kitGeo(gm, [], true); geo.computeBoundingBox();
        const mat = new THREE.MeshLambertMaterial({ map, vertexColors: true, alphaTest: 0.45, alphaToCoverage: post3.ok, side: THREE.DoubleSide }); mat.onBeforeCompile = propMat.onBeforeCompile; mat.customProgramCacheKey = () => 'gum-r5';
        const ent = { geo, mat, depth: new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map, alphaTest: 0.45 }), h: geo.boundingBox.max.y }; if (gm === spx) K.spinK = ent; else K.gums.push(ent); }
      if (ty) K.tyres = kitGeo(ty); if (te) K.termite = kitGeo(te); if (ra && rb) K.rocks = [kitGeo(ra), kitGeo(rb)];
    } catch (e) { console.warn('world: scenery kit', e); }
    if (track && !disposed) setTrack(track, true);
  })();
  ready = Promise.all([ready, kitReady]);
  // --- the sea (Opal Coast), wildlife and birds
  const sea = new THREE.Mesh((() => { const g = new THREE.PlaneGeometry(3200, 900, 1, 1); g.rotateX(-Math.PI / 2); g.translate(0, 0, -530); return g; })(), new THREE.ShaderMaterial({ fog: false,
    uniforms: { uTime, cA: { value: C('#62dccb') }, cB: { value: C('#1f9cc6') }, cC: { value: C('#1c5ea8') }, cHaze: { value: hazeCol } },
    vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `uniform float uTime; uniform vec3 cA, cB, cC, cHaze; varying vec3 vW;
      void main(){ float d = -vW.z - 92.0; vec3 c = mix(cA, cB, smoothstep(0.0, 60.0, d)); c = mix(c, cC, smoothstep(40.0, 300.0, d));
        float wob = sin(vW.x * 0.045) * 3.0 + sin(vW.x * 0.11 + 1.3) * 1.4, foam = 0.0;
        for (int i = 0; i < 4; i++) { float fi = float(i), p = fract(uTime * 0.06 + fi * 0.25), zz = d - wob - (1.0 - p) * 46.0 - 4.0; foam += smoothstep(1.2 + p * 1.6, 0.0, abs(zz)) * sin(p * 3.14159) * (0.55 + 0.45 * sin(vW.x * 0.6 + fi * 2.0 + sin(vW.x * 0.23 + fi) * 2.0)); }
        foam += smoothstep(9.0, 0.0, d - wob) * 0.5;
        c = mix(c, vec3(1.0), clamp(foam, 0.0, 1.0) * 0.9);
        c += pow(max(0.0, sin(vW.x * 1.3 + uTime * 1.1) * sin(vW.z * 0.8 - uTime * 0.7)), 10.0) * smoothstep(20.0, 160.0, d) * 0.35;
        c = mix(c, cHaze, smoothstep(180.0, 800.0, d) * 0.92);
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` })); sea.frustumCulled = false; sea.visible = false; scene.add(sea);
  const rooMat = new THREE.MeshBasicMaterial({ map: rooTexture(), alphaTest: 0.5, color: '#5a3324' }), rooGeo = new THREE.PlaneGeometry(2.3, 2.3); rooGeo.translate(0, 1.0, 0);
  const roos = []; for (let i = 0; i < 3; i++) { const m = new THREE.Mesh(rooGeo, rooMat); m.visible = false; scene.add(m); roos.push({ m, p: i * 0.37, x: 0, z: 0, s: 1 }); }
  let rooT = 5, gY = null;
  const birdMat = new THREE.MeshBasicMaterial({ map: birdTexture(), transparent: true, depthWrite: false, color: '#3a2a2a', fog: false }), birdGeo = new THREE.PlaneGeometry(1.5, 0.75);
  const birds = []; for (let i = 0; i < (tier ? 9 : 6); i++) { const m = new THREE.Mesh(birdGeo, birdMat); m.renderOrder = -1; scene.add(m); birds.push({ m, x: R0() * 240, y: 15 + R0() * 16, z: -70 - R0() * 90, v: 4 + R0() * 3, ph: R0() * 6 }); }


  const post3 = createPost(renderer, { tier });
  const parts = createFx(scene, renderer, { tier, hdr: post3.ok });

  // --- region looks. The Red Centre is the authored look; the others re-tone ground, sky, light and far cards from it.
  const B0 = { tree: 1, treeS: 1, treeTint: [1, 1, 1], spin: 1, spinH: 1, spinTint: [1, 1, 1], bush: 1, bushTint: [1, 1, 1], rockTint: null, rockS: 1, mound: true, mill: true, zLim: 1e9 };
  const LOOKS = {
    'red-centre': { haze: HAZE, sky: ['#efb7a0', '#a3adc4', '#4f78b4', '#1f4687'], warm: 1, fog: 0.0052, sun: ['#ffd3a2', 3.1], hemi: ['#a9c1ea', '#c4683f', 1.05], maps: ['ground_laterite_diff.jpg', 'ground_dirt_diff.jpg', [0.586, 0.19, 0.066]], veg: '#ffffff', dust: [1.02, 0.56, 0.3], clod: [0.6, 0.2, 0.07], bird: '#3a2a2a', roo: '#5a3324', line: [3.4, 2.1, 1.25, 0.82], b: B0 },
    'coast': { haze: '#d4e6ea', sky: ['#cfe6ee', '#93cdea', '#4f9ad6', '#2466b4'], warm: 0.5, fog: 0.0034, sun: ['#ffe4bc', 3.2], hemi: ['#bcdcff', '#d8c49c', 1.1], maps: ['ground_sand_diff.jpg', 'ground_wetsand_diff.jpg', [0.6, 0.42, 0.16]], veg: '#ffffff', dust: [0.9, 0.79, 0.58], clod: [0.5, 0.4, 0.25], bird: '#ffffff', roo: null,
      b: { ...B0, tree: 0.3, treeS: 0.85, treeTint: [0.55, 0.74, 0.6], spin: 1.3, spinH: 1.3, spinTint: [0.74, 1.0, 0.6], bush: 0.45, bushTint: [0.8, 1.0, 0.8], rockTint: [1.5, 3.2, 5.2], rockS: 0.8, mound: false, mill: false, zLim: 86, sea: true, pandanus: true } },
    'high-country': { haze: '#c6d2e8', sky: ['#d8e4f2', '#9cc0ee', '#4d86d8', '#1f4fa8'], warm: 0.3, fog: 0.0044, sun: ['#fff0da', 3.0], hemi: ['#a8c4f4', '#7a8a58', 1.05], maps: ['ground_meadow_diff.jpg', 'ground_alpine_dirt_diff.jpg', [0.3, 0.23, 0.05]], veg: '#ffffff', dust: [0.7, 0.57, 0.42], clod: [0.36, 0.26, 0.16], bird: '#2a2a33', roo: '#4a3a34',
      b: { ...B0, tree: 1.25, treeS: 0.8, treeTint: [0.9, 1.04, 1.0], spin: 1.8, spinH: 0.8, spinTint: [0.7, 1.0, 0.42], bush: 1.2, bushTint: [0.72, 0.95, 0.68], rockTint: [1.25, 2.9, 5.0], rockS: 2.1, mound: false, flowers: true } },
  };
  const regionLayers = {
    'high-country': () => { const n0 = layers.length;
      addLayer(rangeTexture(11, { top: '#8ea4d6', bot: '#c6d2e8', amp: 95, base: 60, snow: true }), -640, 62, 2400, 120, 0.07);
      addLayer(rangeTexture(12, { top: '#56709e', bot: '#b4c4de', amp: 80, base: 50 }), -455, 50, 1800, 100, 0.18);
      addLayer(rangeTexture(13, { top: '#4c6e5a', mid: '#7f9c7a', bot: '#b8c9a8', amp: 34, base: 60, soft: true, trees: ['rgba(58,84,70,0.6)', 'rgba(96,124,96,0.5)'] }), -318, 21, 1500, 30, 0.5);
      addLayer(mistTexture(), -128, 7, 900, 22, 0.8); layers[layers.length - 1].drift = 0.004; layers[layers.length - 1].m.material.opacity = 0.75;
      for (let i = n0; i < layers.length; i++) layers[i].reg = 'high-country'; },
    'coast': () => { const n0 = layers.length; addLayer(rangeTexture(21, { top: '#9cbcd0', bot: '#cfe2e8', amp: 30, base: 6, soft: true }), -900, 6, 2800, 60, 0.05); layers[n0].reg = 'coast'; },
  };
  let lookId = null, lookKey = null, duskOn = false; const flood = new THREE.DirectionalLight('#e4ecff', 0); flood.position.set(0.3, 1, 0.75); scene.add(flood);
  const seaDay = ['#62dccb', '#1f9cc6', '#1c5ea8'], forceTime = new URLSearchParams(location.search).get('time');
  function applyLook(id, dusk) {
    const k = LOOKS[id] ? id : 'red-centre'; if (k + dusk === lookKey) return; lookKey = k + dusk; lookId = k; duskOn = dusk; const o = LOOKS[k], u = sky.material.uniforms;
    hazeCol.set(o.haze); scene.fog.color.set(o.haze); scene.background.set(o.haze); scene.fog.density = o.fog; u.c1.value.set(o.sky[0]); u.c2.value.set(o.sky[1]); u.c3.value.set(o.sky[2]); u.c4.value.set(o.sky[3]); u.warm.value = o.warm;
    sun.color.set(o.sun[0]); sun.intensity = o.sun[1]; hemi.color.set(o.hemi[0]); hemi.groundColor.set(o.hemi[1]); hemi.intensity = o.hemi[2];
    groundMat.map = tex(o.maps[0]); gU.map2.value = tex(o.maps[1]); gU.avgCol.value.fromArray(o.maps[2]);
    if (regionLayers[k]) { regionLayers[k](); regionLayers[k] = null; } for (const l of layers) { l.m.visible = l.reg === k; l.m.material.color.set(dusk ? '#7f6cae' : '#ffffff'); }
    propMat.color.set(o.veg); parts.setColours(o.dust, o.clod); birdMat.color.set(o.bird); if (o.roo) rooMat.color.set(o.roo); for (const q of roos) q.m.visible = false; sea.visible = !!o.b.sea;
    const su = sea.material.uniforms; su.cA.value.set(seaDay[0]); su.cB.value.set(seaDay[1]); su.cC.value.set(seaDay[2]); flood.intensity = 0; scene.environmentIntensity = 0.75; gU.lineT.value.fromArray(o.line || [1, 1, 1, 0]); gU.poolK.value.y = 0; u.stars.value = 0; parts.setLight(null);
    if (dusk) {                                               // the region's last event: sun nearly gone, violet haze, the course under floodlights
      hazeCol.lerp(C('#5a4c98'), 0.7); scene.fog.color.copy(hazeCol); scene.background.copy(hazeCol); scene.fog.density = o.fog * 1.25;
      u.c1.value.set('#f08e62'); u.c2.value.set('#8d5596'); u.c3.value.set('#2b2f7c'); u.c4.value.set('#090f33'); u.warm.value = 1.5; u.stars.value = 1; gU.poolK.value.y = 1.25;
      sun.color.set('#ff9a5c'); sun.intensity = o.sun[1] * 0.26; hemi.color.set('#5364c8'); hemi.groundColor.lerp(C('#2a2440'), 0.6); hemi.intensity = o.hemi[2] * 0.4; flood.color.set('#ffd9a8'); flood.intensity = 0.8; parts.setLight(x => 0.55 + 1.5 * poolAt(x)); scene.environmentIntensity = 0.5;
      su.cA.value.set('#3f7f9a'); su.cB.value.set('#24507e'); su.cC.value.set('#1a2f5e'); parts.setColours(o.dust.map(v => v * 0.8), o.clod.map(v => v * 0.75)); birdMat.color.set('#1a1622');
    }
  }











  let lapGroups = [], track = null, disposables = [], spinners = [], poolP = 30, archX = -999, playerX = null, winT = 0, winN = 0, introT = 9, introDur = 0;
  const poolAt = x => { if (!track) return 0; const L = track.length, lx = ((x % L) + L) % L, d = ((lx % poolP) + poolP) % poolP - poolP / 2, a = lx - archX; return Math.exp(-d * d / 52) + 0.9 * Math.exp(-a * a / 40); };
  let bars = [], gateA = 0, gateTo = 0, focus0 = null, seaY = 0, clock = 0;
  function buildLap(tr) {
    const g = new THREE.Group(), L = tr.length, r = rng(tr.def.seed || 1);
    const RG = LOOKS[lookId].b; if (RG.sea) { let mn = 1e9; for (let x = 0; x < L; x += 4) mn = Math.min(mn, tr.baseAt(x)); seaY = mn - 3; }
    const zs = [-300, -215, -150, -108, -78, -56, -41, -30, -22, -16, -11.5, -8.8, -7.5, -6.75, TRACK_BACK, -5.2, -3.7, -2.2, -0.9, 0, 0.9, 1.6, TRACK_FRONT, 2.18, 2.6, 3.15, 3.8, 4.5, 5.6, 7.2, 9.5, 13, 22];
    const jBack = zs.indexOf(TRACK_BACK), jFront = zs.indexOf(TRACK_FRONT);
    const step = L / Math.round(L / (hi ? 0.5 : 0.7)), nx = Math.round(L / step), nz = zs.length;
    const kx = n => Math.PI * 2 * Math.max(1, Math.round(L / n)) / L;
    const noise = (x, z) => Math.sin(x * kx(47) + z * 0.11) * 0.5 + Math.sin(x * kx(19) - z * 0.23 + 1.7) * 0.28 + Math.sin(x * kx(8.5) + z * 0.5 + 0.6) * 0.12;
    const fine = (x, z) => Math.sin(x * kx(2.3) + z * 2.1) * 0.5 + Math.sin(x * kx(1.1) - z * 3.3 + 2) * 0.5;
    const rise = d => 0.052 * d * d / (d + 40);
    const groundY0 = (x, z) => {
      const h = tr.heightAt(x), b = tr.baseAt(x);
      if (z >= TRACK_BACK && z <= TRACK_FRONT) return h;
      if (z > TRACK_FRONT) { const u = Math.min(1, (z - TRACK_FRONT) / 2.6), s = u * u * (3 - 2 * u); return h + (b - 0.45 - h) * s + noise(x, z) * 0.25 * s - Math.max(0, z - 5) * 0.06 - 0.05 * Math.min(1, (z - TRACK_FRONT) * 4) + fine(x, z) * 0.03 * u; }
      const d = TRACK_BACK - z, u = Math.min(1, d / 4.4), s = u * u * (3 - 2 * u), far = Math.min(1, d / 60);
      return h + (b * (1 - far * 0.7) - h) * s + noise(x, z) * (0.3 + far * 2.4) * s + rise(d) + (d < 1.4 ? 0.05 * Math.sin(d / 1.4 * Math.PI) * (1 + fine(x, z)) : 0);
    };
    const groundY = RG.sea ? (x, z) => { const y = groundY0(x, z); if (z > -40) return y; const d = TRACK_BACK - z, u = clamp01((d - 50) / 70), s = u * u * (3 - 2 * u), y1 = y - rise(d) * 0.7; return y1 + (seaY - 2.5 - y1) * s; } : groundY0; gY = groundY;
    const lands = []; for (const m of tr.marks) { if (m.type === 'gap') lands.push([m.x1, m.x1 + 10]); if (m.type === 'top') lands.push([m.x1, m.x1 + 9]); }
    // ---- ground grid
    const NV = (nx + 1) * nz, pos = new Float32Array(NV * 3), col = new Float32Array(NV * 3), uv = new Float32Array(NV * 2), mixA = new Float32Array(NV), nrm = new Float32Array(NV * 3);
    const lips = tr.marks.filter(m => m.type === 'lip').map(m => m.x);
    for (let i = 0; i <= nx; i++) {
      const x = i * step, xs = i === nx ? 0 : x, h = tr.heightAt(xs), b = tr.baseAt(xs), slope = tr.slopeAt(xs), up = clamp01(slope / 0.55), faceH = clamp01((h - b + 0.45) / 2.2);
      let lip = 0; for (const lx of lips) { const d = Math.abs(xs - lx + 0.25); if (d < 0.9) lip = Math.max(lip, 1 - d / 0.9); }
      let land = 0, landA = 0; for (const [a, b2] of lands) if (xs >= a && xs <= b2) { const v = clamp01(Math.min(xs - a, b2 - xs) / 1.2); if (v > land) { land = v; landA = a; } }
      let face = 0; for (const lx of lips) { const d = lx - xs; if (d > -0.3 && d < 6) face = Math.max(face, up * clamp01(1.3 - d / 5)); }
      let vAcc = 0;
      for (let j = 0; j < nz; j++) {
        const z = zs[j], k = (i * nz + j) * 3, y = groundY(xs, z);
        pos[k] = x; pos[k + 1] = y; pos[k + 2] = z;
        if (j) vAcc += Math.hypot(z - zs[j - 1], y - pos[k - 2]); uv[(i * nz + j) * 2] = x / 5.5; uv[(i * nz + j) * 2 + 1] = vAcc / 5.5;
        const nn = noise(xs * 3.1, z * 7) * 0.55 + 0.5, f = fine(xs, z) * 0.5 + 0.5;
        let cr, cg, cb, mx;
        if (j >= jBack && j <= jFront) {                                // the ribbon
          const edgeF = j === jFront, edgeB = j === jBack, t = 0.82 * (0.94 + 0.12 * nn) * (1 + 0.5 * face), l2 = lip * lip;   // packed, darker racing surface; sunlit jump faces
          cr = t * 1.0 * (1 + l2 * 1.5); cg = t * 0.9 * (1 + l2 * 1.7); cb = t * 0.86 * (1 + l2 * 1.9); mx = 2;
          if (land && !edgeF) { const st = ((xs - landA) % 2.4) < 0.8 ? 1 : 0; cr *= 1 + land * (0.12 + st * 0.62); cg *= 1 + land * (0.14 + st * 0.7); cb *= 1 + land * (0.16 + st * 0.8); }
          if (edgeB) { cr = 1.25 + land * 0.5; cg = 1.2 + land * 0.5; cb = 1.1 + land * 0.55; }
          if (edgeF) { cr = 2.0; cg = 1.9; cb = 1.66; }                 // pale rim on the camera-side edge
        } else if (j > jFront && z < 5) {                               // the cut face towards the camera
          const t = (z - TRACK_FRONT) / 2.6, gully = 0.5 + 0.5 * Math.sin(xs * kx(1.7) + Math.sin(xs * kx(5.3)) * 2), k2 = z < 2.3 ? 1.9 + lip * 0.3 : (0.5 + 0.16 * t - 0.1 * gully * faceH) * (1 - 0.22 * faceH * clamp01(t * 1.6 - 0.8));
          cr = k2; cg = k2 * (z < 2.3 ? 0.95 : 0.9); cb = k2 * (z < 2.3 ? 0.84 : 0.9); mx = 1 - t * 0.55;
        } else if (j < jBack && z > -8) { const t = (TRACK_BACK - z) / 1.8, k2 = z > -7 ? 1.26 : 1.0; cr = k2; cg = k2 * 0.98; cb = k2 * 0.95; mx = clamp01(1 - t); }
        else { const t = clamp01(nn * 1.15 - 0.05), pale = 0.3 * f; cr = 0.9 + 0.3 * t + pale * 0.2; cg = 0.88 + 0.34 * t + pale * 0.26; cb = 0.86 + 0.3 * t + pale * 0.34; mx = z > 0 ? 0.35 : 0; if (z > 0) { cr *= 0.72; cg *= 0.72; cb *= 0.76; } }
        col[k] = cr; col[k + 1] = cg; col[k + 2] = cb; mixA[i * nz + j] = mx;
      }
    }
    for (let i = 0; i <= nx; i++) for (let j = 0; j < nz; j++) {       // smooth normals from the grid (wraps across the lap seam)
      const ia = i === 0 ? nx - 1 : i - 1, ib = i === nx ? 1 : i + 1, ja = Math.max(0, j - 1), jb = Math.min(nz - 1, j + 1);
      const dy1 = pos[(ib * nz + j) * 3 + 1] - pos[(ia * nz + j) * 3 + 1], dy2 = pos[(i * nz + jb) * 3 + 1] - pos[(i * nz + ja) * 3 + 1], dzv = zs[jb] - zs[ja], k = (i * nz + j) * 3;
      const nxv = -dzv * dy1, nyv = dzv * 2 * step, nzv = -dy2 * 2 * step, l = Math.hypot(nxv, nyv, nzv) || 1; nrm[k] = nxv / l; nrm[k + 1] = nyv / l; nrm[k + 2] = nzv / l;
    }
    gU.rutK.value.x = Math.max(1, Math.round(L / 26)) / L;
    const nCh = Math.max(1, Math.round(L / 48)), per = Math.ceil(nx / nCh), CH = per * step;
    for (let c = 0; c < nCh; c++) {
      const i0 = c * per, i1 = Math.min(nx, i0 + per), cols = i1 - i0 + 1; if (cols < 2) continue;
      const geo = new THREE.BufferGeometry(), sl = (arr, n) => arr.slice(i0 * nz * n, (i1 + 1) * nz * n), idx = [];
      for (let i = 0; i < cols - 1; i++) for (let j = 0; j < nz - 1; j++) { const a = i * nz + j, b = a + nz; idx.push(a, a + 1, b, a + 1, b + 1, b); }
      geo.setAttribute('position', new THREE.BufferAttribute(sl(pos, 3), 3)); geo.setAttribute('normal', new THREE.BufferAttribute(sl(nrm, 3), 3)); geo.setAttribute('color', new THREE.BufferAttribute(sl(col, 3), 3)); geo.setAttribute('uv', new THREE.BufferAttribute(sl(uv, 2), 2)); geo.setAttribute('aMix', new THREE.BufferAttribute(sl(mixA, 1), 1));
      geo.setIndex(cols * nz > 65535 ? new THREE.Uint32BufferAttribute(idx, 1) : new THREE.Uint16BufferAttribute(idx, 1)); geo.computeBoundingSphere();
      const m = new THREE.Mesh(geo, groundMat); m.receiveShadow = tier >= 1; g.add(m); disposables.push(geo);
    }
    // ---- scenery, merged per chunk: near (casts shadows), far (does not), foreground blur cards
    const near = [], far = [], fgb = []; for (let c = 0; c < nCh; c++) { near.push(batch()); far.push(batch()); fgb.push(batch()); }
    const ch = x => Math.min(nCh - 1, Math.max(0, Math.floor(x / CH))), spinB = batch(), put = (geo, x, y, z, ry, sx, sy, tint, rx, rz, sw, kb) => kb ? addTo(kb, K.spinK.geo, x, y, z, ry, sx * 0.62 / K.spinK.h, sy * 0.62 / K.spinK.h, tint, 0, 0, sw) : addTo((z > -42 ? near : far)[ch(x)], geo, x, y, z, ry, sx, sy, tint, rx, rz, sw);
    const capF = (x, z, h) => Math.min(1, Math.max(0.12, (tr.heightAt(x) - 0.04 - groundY(x, z)) / h));
    const dens = tier >= 2 ? 1 : tier === 1 ? 0.8 : 0.55, beamB = batch(), gumB = [batch(), batch(), batch()], lampB = batch(), glowB = batch();
    // gum trees: a few heroes close behind the track, thinning into the distance
    for (let i = 0, n = Math.round(L / 6.5 * (0.6 + 0.4 * dens) * RG.tree); i < n; i++) { const x = r() * L, z = -15 - Math.pow(r(), 1.9) * 166, s = (1.0 + r() * 0.75) * (z < -60 ? 1.3 : 1) * RG.treeS, tt = RG.treeTint; if (z < -RG.zLim) continue; const ry = r() * 6.283, sy = s * (0.9 + r() * 0.25), tn = [tt[0] * (0.9 + r() * 0.2), tt[1] * (0.9 + r() * 0.2), tt[2] * (0.9 + r() * 0.15)]; if (z > -34 && K.gums && K.gums.length) { const gi = i % K.gums.length, k = 6.6 / K.gums[gi].h; addTo(gumB[gi], K.gums[gi].geo, x, groundY(x, z) - 0.1, z, ry, s * k, sy * k, RG.treeTint === B0.treeTint ? null : [0.8 + tn[0] * 0.25, 0.85 + tn[1] * 0.2, 0.85 + tn[2] * 0.2], 0, 0, [0, 0.012 / k, 2.4]); } else put(trees[i % trees.length], x, groundY(x, z), z, ry, s, sy, tn, 0, 0, SW_TREE); }
    // spinifex: clumped by a noise mask, a band along the track sides, the odd one on the front slope
    for (let i = 0, n = Math.round(L * 5.2 * dens * RG.spin); i < n; i++) {
      const x = r() * L, front = r() < 0.1, z = front ? 2.9 + r() * 2.4 : -7.3 - Math.pow(r(), 1.55) * 85; if (!front && noise(x * 2.3 + 40, z * 3) + r() * 0.5 < -0.12) continue;
      const s = (0.75 + r() * 1.0) * (z < -40 ? 1.5 : 1) * (front ? 0.6 : 1), w = r(), st = RG.spinTint, tint = [st[0] * (0.92 + w * 0.2), st[1] * (0.92 + w * 0.14), st[2] * (0.82 + w * 0.1 - r() * 0.1)];
      const sy0 = s * (0.8 + r() * 0.5) * RG.spinH; put(spinGeo, x, groundY(x, z), z, r() * 6.283, s, front ? sy0 * capF(x, z, 0.64 * sy0) : sy0, tint, 0, 0, SW_GRASS, !front && z > -15 && K.spinK ? spinB : null);
    }
    for (let i = 0, n = Math.round(L * 1.5 * dens * RG.bush); i < n; i++) { const x = r() * L, z = -13 - Math.pow(r(), 1.25) * 215, s = 0.9 + r() * 1.5 + (z < -90 ? 0.8 : 0), k = 0.8 + r() * 0.35, bt = RG.bushTint; if (z < -RG.zLim) continue; put(bushGeo, x, groundY(x, z), z, r() * 6.283, s, s * (0.8 + r() * 0.5), [k * bt[0], k * bt[1], k * 0.95 * bt[2]]); }   // mid-distance scrub
    for (let i = 0, n = Math.round(L / 5); i < n; i++) { const x = r() * L, fr = r() < 0.22, z = fr ? 3.1 + r() * 2.3 : -7.5 - Math.pow(r(), 1.5) * 50, s = (0.25 + r() * r() * 1.3) * (fr ? 0.5 : RG.rockS), kit = K.rocks && !RG.rockTint && s > 0.55; put(kit ? K.rocks[i % 2] : rocks[i % 3], x, groundY(x, z) + 0.02, z, r() * 6.283, kit ? s * 0.5 : s, (kit ? s * 0.5 : s) * (0.7 + r() * 0.5) * (fr ? capF(x, z, s * 0.9) : 1), RG.rockTint); if (r() < 0.5) { const x2 = x + 0.4 + r() * 0.5, z2 = z + (r() - 0.5) * 0.8; put(rocks[(i + 1) % 3], x2, groundY(x2, z2), z2, r() * 6.283, s * 0.45, s * 0.4, RG.rockTint); } }
    if (RG.mound) for (let i = 0, n = Math.round(L / 30); i < n; i++) { const x = r() * L, z = -9 - r() * 34, s = 0.8 + r() * 0.8, hh = s * (1.1 + r() * 1.0); if (K.termite && i % 2) put(K.termite, x, groundY(x, z) - 0.05, z, r() * 6.283, s * 0.55, hh * 0.5); else put(mounds[i % 2], x, groundY(x, z), z, r() * 6.283, s, hh); }       // termite mounds
    if (RG.pandanus) for (let i = 0, n = Math.round(L / 9); i < n; i++) { const x = r() * L, z = -8.5 - Math.pow(r(), 1.6) * 60, s = 0.8 + r() * 0.7; put(pandanus, x, groundY(x, z), z, r() * 6.283, s, s * (0.8 + r() * 0.5), null, (r() - 0.5) * 0.25, (r() - 0.5) * 0.3); }
    if (RG.flowers) { const FC = [[1.7, 1.35, 0.15], [1.7, 1.35, 0.15], [1.5, 1.5, 1.4], [1.0, 0.5, 1.5], [1.7, 0.6, 0.8]]; for (let i = 0, n = Math.round(L * 0.9 * dens); i < n; i++) { const x0 = r() * L, fr = r() < 0.2, z0 = fr ? 2.8 + r() * 3 : -7.2 - Math.pow(r(), 1.7) * 26, col = FC[r() * 5 | 0]; for (let k = 0, m = 4 + r() * 7 | 0; k < m; k++) { const x = (x0 + (r() - 0.5) * 2.4 + L) % L, z = z0 + (r() - 0.5) * 1.6; if (z > TRACK_BACK - 0.5 && z < TRACK_FRONT + 0.5) continue; const s = 0.7 + r() * 0.8; put(flowerGeo, x, groundY(x, z), z, r() * 3, s, s * (0.8 + r() * 0.9), col, 0, 0, [0, 0.3, 0]); } } }
    for (let i = 0, n = Math.round(L / 4.2 * dens); i < n; i++) { const x = r() * L, z = 6.0 + r() * 1.6, s = 0.9 + r() * 0.6, k = 0.75 + r() * 0.4; addTo(fgb[ch(x)], fgGeo, x, groundY(x, z) - 0.3, z, (r() - 0.5) * 0.5, s, s * (0.75 + r() * 0.4), [k, k, k]); }
    // fence runs, a windmill and its tank
    for (let run = 0; run < Math.max(1, Math.round(L / 170)); run++) {
      const x0 = (0.12 + run * 0.47 + r() * 0.1) * L % L, len = 36 + r() * 30, fz = -9.4 - r() * 1.5; let px = null, py = 0; const wire = builder();
      for (let x = x0; x < Math.min(L - 2, x0 + len); x += 3.2) { const y = groundY(x, fz); put(post, x, y, fz, r() * 0.4, 1, 0.9 + r() * 0.2, null, (r() - 0.5) * 0.1, (r() - 0.5) * 0.12);
        if (px !== null) for (const hgt of [0.5, 0.8, 1.06]) wire.card((px + x) / 2, (py + y) / 2 + hgt, fz + 0.06, (x - px) / 2, (y - py) / 2, 0, 0, 0.011, 0, UV_WHITE, () => [0, 0.5, 0.86], [0.2, 0.19, 0.19], [0.3, 0.29, 0.28]);
        px = x; py = y; }
      const wg = wire.geo(); if (wg.attributes.position.count) addTo(near[ch(x0 + len / 2)], wg, 0, 0, 0);
    }
    if (RG.mill) { const x = L * 0.36, z = -19, y = groundY(x, z), ry = 0.45, wheel = new THREE.Mesh(K.windmill ? K.windmill.fan : mill.wheel, propMat); if (K.windmill) { const fp = K.windmill.pos; put(K.windmill.body, x, y - 0.15, z, ry, 1); wheel.position.set(x + Math.sin(ry) * fp.z + Math.cos(ry) * fp.x, y - 0.15 + fp.y, z + Math.cos(ry) * fp.z - Math.sin(ry) * fp.x); } else { put(mill.tower, x, y, z, ry, 1); wheel.position.set(x + Math.sin(ry) * 0.34, y + 7.9, z + Math.cos(ry) * 0.34); } wheel.rotation.order = 'YXZ'; wheel.rotation.y = ry; wheel.castShadow = hi; wheel.userData.spin = 1.1; g.add(wheel);
      const tx = x + 6.5, tz = z - 2.5, ty = groundY(tx, tz); for (const tg of tank) put(tg, tx, ty, tz, 0, 1); }
    // ---- course furniture: flags along the back edge and on every lip, stakes, tyre stacks
    let fi = 0; const flagAt = (x, z, ci, s = 1) => { const y = tr.heightAt(x) - 0.12 + (z < TRACK_BACK ? groundY(x, z) - tr.heightAt(x) : 0); put(flag.pole, x, y, z, 0, 1, s); put(flag.pen, x, y, z, (r() - 0.5) * 0.3, 1, s, FLAGC[ci], 0, 0, SW_FLAG); };
    for (let x = 6; x < L - 4; x += 13) flagAt(x, TRACK_BACK - 0.3, fi++ % 2);
    for (let x = 3; x < L - 2; x += 6.5) put(stake, x, groundY(x, TRACK_BACK - 0.42), TRACK_BACK - 0.42, r(), 1);
    const boardC = boxGeo(0.34, 0.34, 0.06, -0.06, flat(0.02, 0.5, 0.5));
    const kerb = (geo, x) => { const z = TRACK_FRONT + 0.2; put(geo, x, groundY(x, z) + 0.03, z, 0, 1, 1, null, 1.36, Math.atan(tr.slopeAt(x))); };   // painted kerb blocks lying on the camera-side edge: mark the lip/landing without standing in front of a wheel
    const tyreAt = (x, z, stack = 1) => { for (let k = 0; k < stack; k++) put(tyre, x + (r() - 0.5) * 0.05, groundY(x, z) + 0.11 + k * 0.235, z + (r() - 0.5) * 0.05, r() * 6.283, 1); };
    for (const m of tr.marks) {
      if (m.type === 'lip') flagAt(m.x - 0.4, TRACK_BACK - 0.15, 2, 1.12);
      if (m.type === 'lip') for (let k = 0; k < 6; k++) { const x = m.x - 0.25 - k * 0.36, rz = Math.atan(tr.slopeAt(x)); put(k % 2 ? boardB : boardA, x, tr.heightAt(x), TRACK_BACK - 0.05, 0, 1, 1, null, 0, rz); kerb(k % 2 ? boardB : boardA, x); }
      if (m.type === 'gap' || m.type === 'top') { const x0 = m.x1 + 0.6, x1 = m.x1 + (m.type === 'gap' ? 9.4 : 8.4); flagAt(x0, TRACK_BACK - 0.15, 0, 1.0); flagAt(x0 + 0.5, TRACK_BACK - 0.15, 0, 0.82); flagAt(x1, TRACK_BACK - 0.15, 0, 0.82);
        for (let x = x0, k = 0; x < x1; x += 0.72, k++) { const rz = Math.atan(tr.slopeAt(x)); put(k % 2 ? boardB : boardC, x, tr.heightAt(x), TRACK_BACK - 0.05, 0, 1, 0.8, null, 0, rz); kerb(k % 2 ? boardB : boardC, x); } }
      if (m.type === 'gap') for (let x = m.x0 + 2.5; x < m.x1 - 2; x += 1.7) tyreAt(x, TRACK_BACK - 0.6 - r() * 0.3, r() < 0.4 ? 2 : 1);
      if (m.type === 'feature' && (m.kind === 'tabletop' || m.kind === 'whoops' || m.kind === 'kicker')) for (const x of [m.x0 - 1.2, m.x1 + 1.2]) { tyreAt(x, TRACK_BACK - 0.62, 2); tyreAt(x + 0.62, TRACK_BACK - 0.68, 3); tyreAt(x + 1.22, TRACK_BACK - 0.6, 1); tyreAt(x + 0.3, TRACK_BACK - 1.25, 2); }
    }
    { // the paddock by the start/finish line: spectators, utes, a marquee, tall flags, tyre walls
      const sx0 = tr.startX, SH = [[1.0, 0.3, 0.08], [0.1, 0.45, 0.8], [0.95, 0.9, 0.85], [0.9, 0.75, 0.1], [0.15, 0.6, 0.4], [0.8, 0.12, 0.2], [0.2, 0.2, 0.26]];
      const SKIN = [[1, 1, 1], [1.08, 1.05, 1.0], [0.8, 0.72, 0.66], [0.6, 0.5, 0.44], [0.94, 0.9, 0.84]], HAT = [[0.62, 0.46, 0.3], [0.85, 0.75, 0.55], [1.0, 0.3, 0.08], [0.12, 0.14, 0.2], [0.9, 0.9, 0.86]], bz = TRACK_BACK - 1.55;
      for (let i = 0, n = tier >= 1 ? 40 : 24; i < n; i++) { const row = i % 2, x = sx0 - 10 + (i + r() * 0.8) * (31 / n), z = bz - 0.5 - row * 0.75 - r() * 0.3, y = groundY(x, z) - 0.02 + row * 0.12, s = 0.84 + r() * 0.26, ry = (r() - 0.5) * 0.7, P = crowd[r() * crowd.length | 0], sw = [0, 0.05 + r() * 0.06, 0.9];
        put(P.skin, x, y, z, ry, s, s, SKIN[r() * SKIN.length | 0], 0, 0, sw); put(P.shirt, x, y, z, ry, s, s, SH[r() * SH.length | 0], 0, 0, sw); if (r() < 0.6) put(hatGeo, x, y, z, ry, s, s, HAT[r() * HAT.length | 0], 0, 0, sw); }
      const BC = [[1.0, 0.36, 0.1], [0.95, 0.94, 0.9], [0.1, 0.11, 0.14]]; for (let k = 0; k < 16; k++) { const x = sx0 - 10 + k * 1.96, y = groundY(x, bz) - 0.04, rz = Math.atan2(groundY(x + 0.9, bz) - groundY(x - 0.9, bz), 1.8); put(barrier, x, y, bz, 0, 1, 1, BC[k % 3], 0, rz); put(barFoot, x - 0.9, y, bz, 0, 1); }
      { const wire = builder(), PC = [[1.0, 0.3, 0.06], [0.95, 0.94, 0.9], [0.03, 0.42, 0.42]]; let pi = 0;                                         // bunting strung between tall poles over the crowd
        for (let k = 0; k < 4; k++) { const xa = sx0 - 10 + k * 7.8, xb = xa + 7.8, za = bz - 0.15, ya = groundY(xa, za) + 3.3, yb = groundY(xb, za) + 3.3; put(post, xa, ya - 3.4, za, 0, 0.9, 2.7); if (k === 3) put(post, xb, yb - 3.4, za, 0, 0.9, 2.7);
          let px = xa, py = ya; for (let q = 1; q <= 18; q++) { const t = q / 18, x = xa + (xb - xa) * t, y = ya + (yb - ya) * t - Math.sin(t * Math.PI) * 0.55; wire.card((px + x) / 2, (py + y) / 2, za + 0.05, (x - px) / 2, (y - py) / 2, 0, 0, 0.012, 0, UV_WHITE, () => [0, 0.5, 0.86], [0.2, 0.2, 0.2], [0.3, 0.3, 0.3]); if (q < 18) put(pennant, x, y, za + 0.06, 0, 1, 1, PC[pi++ % 3], 0, 0, [0, -0.3, 0]); px = x; py = y; } }
        addTo(near[ch(sx0)], wire.geo(), 0, 0, 0); }
      const UC = [[0.92, 0.92, 0.9], [0.75, 0.12, 0.1], [0.12, 0.3, 0.6], [0.9, 0.62, 0.1]]; [-10, -3.5, 15.5, 23].forEach((dx, i) => { const x = sx0 + dx + r() * 1.5, z = -13.2 - r() * 2.5; put(uteGeo, x, groundY(x, z) - 0.04, z, (r() - 0.5) * 0.7 + (i % 2 ? Math.PI : 0), 1, 1, UC[i % 4]); });
      { const x = sx0 + 6.5, z = -12.6; put(tentGeo, x, groundY(x, z) - 0.05, z, 0.2, 1); }
      if (K.flag) for (const dx of [-3.4, 8.6, 12]) { const x = sx0 + dx, z = TRACK_BACK - 0.75, y = groundY(x, z) - 0.1; put(K.flag.pole, x, y, z, 0, 1); put(K.flag.cloth, x, y, z, 0, 1, 1, null, 0, 0, [0.28, 0, 0]); }
      if (K.tyres) for (const dx of [-2.6, 9.6, 16]) { const x = sx0 + dx, z = TRACK_BACK - 2.3; put(K.tyres, x - 1.3, groundY(x - 1.3, z) - 0.03, z, r() * 0.5, 0.8); put(K.tyres, x + 0.4, groundY(x, TRACK_BACK - 1.1), TRACK_BACK - 1.1, 2 + r(), 0.8); }
    }
    poolP = L / Math.max(1, Math.round(L / 30)); gU.poolK.value.x = poolP; archX = tr.startX + 5.2; gU.poolK.value.z = archX;
    if (duskOn) { for (let x = poolP / 2; x < L; x += poolP) { const z = LAMP_Z, y = Math.max(groundY(x, z), tr.heightAt(x) - 0.3); put(lightPole, x, y, z, 0, 1); addTo(lampB, lampFace, x, y, z); addTo(glowB, glowCard, x, y, z); addTo(beamB, beamGeo, x, tr.heightAt(x) - 0.1, z, 0, 1, (y + LAMP_H - tr.heightAt(x)) / LAMP_H); }
      for (const z of [TRACK_BACK - 0.3, -2.2, TRACK_FRONT + 0.3]) { const y = tr.heightAt(archX) + 5.0 - LAMP_H; addTo(lampB, lampFace, archX, y, z, 0, 0.7); addTo(glowB, glowCard, archX, y + LAMP_H * 0.3, z, 0, 0.7); } }
    { const bg = batchGeo(beamB); if (bg) { const bm = new THREE.Mesh(bg, beamMat); bm.renderOrder = 5; g.add(bm); disposables.push(bg); } }
    { const lg = batchGeo(lampB), gg = batchGeo(glowB); if (lg) { const lm = new THREE.Mesh(lg, lampMat); lm.renderOrder = 5; g.add(lm); const gm = new THREE.Mesh(gg, glowMat); gm.renderOrder = 5; g.add(gm); disposables.push(lg, gg); } }
    { const sg = batchGeo(spinB); if (sg) { const m = new THREE.Mesh(sg, K.spinK.mat); m.receiveShadow = tier >= 1; m.userData.spk = 1; g.add(m); disposables.push(sg); } }
    gumB.forEach((gb, i) => { const gg = batchGeo(gb); if (gg) { const m = new THREE.Mesh(gg, K.gums[i].mat); m.castShadow = tier >= 1; m.receiveShadow = tier >= 1; m.customDepthMaterial = K.gums[i].depth; m.userData.gum = i; g.add(m); disposables.push(gg); } });
    for (let c = 0; c < nCh; c++) {
      const a = batchGeo(near[c]), b = batchGeo(far[c]), f = batchGeo(fgb[c]);
      if (a) { const m = new THREE.Mesh(a, propMat); m.castShadow = tier >= 1; m.receiveShadow = tier >= 1; m.customDepthMaterial = propDepth; g.add(m); disposables.push(a); }
      if (b) { const m = new THREE.Mesh(b, propMat); g.add(m); disposables.push(b); }
      if (f) { const m = new THREE.Mesh(f, fgMat); m.renderOrder = 8; g.add(m); disposables.push(f); }
    }
    // ---- start gantry and chequered strip
    if (!K.arch) {
    const sx = tr.startX + 1.6, cv = document.createElement('canvas'); cv.width = 1024; cv.height = 128; const c2 = cv.getContext('2d');
    c2.fillStyle = '#14161b'; c2.fillRect(0, 0, 1024, 128); for (let i = 0; i < 64; i++) for (let j = 0; j < 2; j++) if ((i + j) % 2) { c2.fillStyle = '#f4f1ea'; c2.fillRect(i * 16, j * 14, 16, 14); }
    c2.fillStyle = '#ff7a3d'; c2.fillRect(0, 118, 1024, 10); c2.font = 'italic 800 78px "Barlow Condensed", "Arial Narrow", sans-serif'; c2.textBaseline = 'middle';
    const words = [['GLAD ', '#f4f1ea'], ['2', '#ff7a3d'], [' WIN', '#f4f1ea']], tw = words.reduce((a, w) => a + c2.measureText(w[0]).width, 0); let wx = 512 - tw / 2; for (const [w, colr] of words) { c2.fillStyle = colr; c2.fillText(w, wx, 76); wx += c2.measureText(w).width; }
    const bt = new THREE.CanvasTexture(cv); bt.colorSpace = THREE.SRGBColorSpace; bt.anisotropy = 4; disposables.push(bt);
    const banMat = new THREE.MeshLambertMaterial({ map: bt, side: THREE.DoubleSide }), ban = new THREE.Mesh(new THREE.PlaneGeometry(9.4, 1.18), banMat); ban.position.set(sx, 4.75, TRACK_BACK - 0.6); ban.castShadow = tier >= 1; g.add(ban); disposables.push(ban.geometry, banMat);
    const postG = new THREE.CylinderGeometry(0.1, 0.12, 5.8, 10), pm = new THREE.MeshStandardMaterial({ color: '#23252b', roughness: 0.45, metalness: 0.7 }); disposables.push(postG, pm);
    for (const dx of [-4.7, 4.7]) { const p = new THREE.Mesh(postG, pm); p.position.set(sx + dx, 2.5, TRACK_BACK - 0.6); p.castShadow = tier >= 1; g.add(p); }
    }
    const cq = document.createElement('canvas'); cq.width = 32; cq.height = 128; const c3 = cq.getContext('2d'); for (let i = 0; i < 2; i++) for (let j = 0; j < 8; j++) { c3.fillStyle = (i + j) % 2 ? '#f4f1ea' : '#1b1b1f'; c3.fillRect(i * 16, j * 16, 16, 16); }
    const ct = new THREE.CanvasTexture(cq); ct.colorSpace = THREE.SRGBColorSpace; ct.magFilter = THREE.NearestFilter; const stripMat = new THREE.MeshLambertMaterial({ map: ct, transparent: true, opacity: 0.72, polygonOffset: true, polygonOffsetFactor: -2, depthWrite: false });
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(1, TRACK_FRONT - TRACK_BACK), stripMat); strip.rotation.x = -Math.PI / 2; strip.position.set(tr.startX + 1.1, tr.heightAt(tr.startX + 1.1) + 0.02, (TRACK_FRONT + TRACK_BACK) / 2); strip.receiveShadow = tier >= 1; g.add(strip); disposables.push(ct, stripMat, strip.geometry);
    const prop = (geo, x, y, z) => { const m = new THREE.Mesh(geo, propMat); m.position.set(x, y, z); m.castShadow = tier >= 1; m.receiveShadow = tier >= 1; g.add(m); return m; };
    if (K.gate) { const gx = tr.startX + 2.2, gy = tr.heightAt(gx) - 0.02; { const gm = prop(K.gate.body, gx, gy, 0); gm.material = gateMat; gm.castShadow = false; } K.gate.bars.forEach((bg, i) => { const p = K.gate.pos[i], bm = prop(bg, gx + p.x, gy + p.y, p.z); bm.userData.bar = i + 1; }); }
    if (K.arch) { const ax = tr.startX + 5.2, ay = tr.heightAt(ax) - 0.25, az = (TRACK_BACK + TRACK_FRONT) / 2 - K.arch.zc; { const am = prop(K.arch.body, ax, ay, az), bb = K.arch.body.boundingBox; am.material = archMat; am.castShadow = false; archCut.value.set(1.0 - az, bb.max.y - 1.5); }   // gantry: the camera-side leg is cut away so it can never stand in front of a rider
      if (K.arch.banner) { const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 196; const c2 = cv.getContext('2d'); c2.fillStyle = '#14161b'; c2.fillRect(0, 0, 1024, 196);
        for (let i = 0; i < 64; i++) for (let j = 0; j < 2; j++) if ((i + j) % 2) { c2.fillStyle = '#f4f1ea'; c2.fillRect(i * 16, j * 16, 16, 16); c2.fillRect(i * 16, 164 + j * 16, 16, 16); }
        c2.fillStyle = '#ff7a3d'; c2.fillRect(0, 32, 1024, 5); c2.fillRect(0, 159, 1024, 5); c2.font = 'italic 800 112px "Barlow Condensed", "Arial Narrow", sans-serif'; c2.textBaseline = 'middle';
        const words = [['GLAD ', '#f4f1ea'], ['2', '#ff7a3d'], [' WIN', '#f4f1ea']], tw = words.reduce((a, w) => a + c2.measureText(w[0]).width, 0); let wx = 512 - tw / 2; for (const [w, colr] of words) { c2.fillStyle = colr; c2.fillText(w, wx, 100); wx += c2.measureText(w).width; }
        const bt = new THREE.CanvasTexture(cv); bt.colorSpace = THREE.SRGBColorSpace; bt.anisotropy = 8; bt.flipY = false; const bt2 = bt.clone(); bt2.wrapS = THREE.RepeatWrapping; bt2.repeat.x = -1; bt2.offset.x = 1; bt2.needsUpdate = true; for (const [t_, side] of [[bt, THREE.FrontSide], [bt2, THREE.BackSide]]) { const bm = new THREE.MeshLambertMaterial({ map: t_, side, emissive: '#ffffff', emissiveMap: t_, emissiveIntensity: duskOn ? 1.5 : 0.25 }), b3 = new THREE.Mesh(K.arch.banner, bm); b3.position.set(ax, ay, az); g.add(b3); disposables.push(t_, bm); } } }
    return g;
  }
  function setTrack(tr, keep) {
    for (const g of lapGroups) scene.remove(g); for (const d of disposables) d.dispose(); disposables = [];
    track = tr; applyLook((tr.def && tr.def.regionId) || tr.region, forceTime ? forceTime === 'dusk' : !!(tr.def && tr.def.time === 'dusk')); const a = buildLap(tr), b = a.clone(); lapGroups = [a, b]; scene.add(a, b);
    spinners = []; bars = []; for (const g of lapGroups) g.traverse(o => { if (o.userData.spin) spinners.push(o); if (o.userData.bar) bars.push(o); if (o.isMesh && o.material === propMat && o.castShadow) o.customDepthMaterial = propDepth; if (o.isMesh && o.userData.gum !== undefined && K.gums[o.userData.gum]) o.customDepthMaterial = K.gums[o.userData.gum].depth; if (o.isMesh && o.userData.spk && K.spinK) o.material = K.spinK.mat; });
    if (!keep) { gateA = gateTo = 0; focus0 = null; } for (const b of bars) b.rotation.z = gateA; sea.position.y = seaY;
    parts.clear(); playerX = null; winT = 0;
  }
  // --- contact blobs: the only shadow on the low tier, a faint grounding smudge under the real shadows otherwise
  const blobMat = new THREE.MeshBasicMaterial({ map: soft, color: '#2a0d06', transparent: true, depthWrite: false, opacity: 0.55, polygonOffset: true, polygonOffsetFactor: -3 });
  const blobGeo = new THREE.PlaneGeometry(2.6, 1.3); blobGeo.rotateX(-Math.PI / 2);
  function makeBlob() { const m = new THREE.Mesh(blobGeo, blobMat.clone()); m.renderOrder = 1; scene.add(m); return m; }
  function placeBlob(m, x, y, z) { if (!track) return; if (z === 0) { playerX = x; parts.setPlayer(x); } const gh = track.heightAt(x), hgt = Math.max(0, y - gh - 0.6); m.position.set(x + hgt * (sun.castShadow ? 0.1 : 0.9), gh + 0.03, z - (sun.castShadow ? 0 : hgt * 0.3)); m.rotation.z = Math.atan(track.slopeAt(x)); const k = 1 / (1 + hgt * 0.25); m.material.opacity = (sun.castShadow ? 0.3 * Math.max(0, 1 - hgt * 0.8) : 0.6 * (0.55 + 0.45 * k)); m.scale.setScalar((sun.castShadow ? 0.8 : 1 + hgt * 0.12) * (m.userData.k || 1)); }

  let nitroK = 0, timeScale = 1, flash = 0;
  // one-shot event effects from the race loop: fx(kind, x, y, z, strength 0..1)
  function fxEvent(kind, x, y, z, k = 1, tint = null) { parts.event(kind, x, y, z, k, tint); if (kind === 'win' || (kind === 'finish' && k >= 1)) { winT = 3.6; winN = 0; flash = 1; } if (kind === 'perfect' || kind === 'bigtrick' || kind === 'finish' || kind === 'nitro' || kind === 'boost') flash = Math.max(flash, 0.35 + 0.65 * k); }
  function setShadowBox(half) { if (tier < 1) return; const sc = sun.shadow.camera; sc.left = -half; sc.right = half; sc.top = half * 0.6; sc.bottom = -half * 0.6; sc.updateProjectionMatrix(); texel = half * 2 / SHADOW_RES; }
  let showcase = false;
  const IP = new THREE.Vector3(), IF = new THREE.Vector3(), GP = new THREE.Vector3(), GQ = new THREE.Quaternion(); let safeN = 0, safeEl = null;
  function updateSafe() {                                     // screen rectangles nothing in front of the lanes may draw into: the touch clusters and the speedometer (read from the HUD when it exists)
    const cv = renderer.domElement, cr = cv.getBoundingClientRect(); if (!cr.width) return; const sx = cv.width / cr.width, sy = cv.height / cr.height, rects = [], hud = document.getElementById('hud'), real = hud && hud.querySelector('.h-spd');
    if (real) { for (const sel of ['.t-lb,.t-lf', '.t-gas,.t-trk,.t-nit,.t-brk', '.h-spd', '.h-keys']) { let a = null; for (const el of hud.querySelectorAll(sel)) { const b = el.getBoundingClientRect(); if (b.width < 2 || b.height < 2) continue; a = a ? [Math.min(a[0], b.left), Math.min(a[1], b.top), Math.max(a[2], b.right), Math.max(a[3], b.bottom)] : [b.left, b.top, b.right, b.bottom]; } if (a) rects.push(a.map((v, i) => v - (i % 2 ? cr.top : cr.left))); } }
    else { const w = cr.width, h = cr.height, rem = 16; rects.push([0, h - 7.4 * rem, 13.9 * rem, h], [w - 13 * rem, h - 14.8 * rem, w, h], [w * 0.4 - 4.6 * rem, h - 5.6 * rem, w * 0.4 + 4.6 * rem, h]); }
    for (let i = 0; i < 4; i++) { const a = rects[i], v = uSafe.value[i]; if (a) v.set((a[0] - 6) * sx, (cr.height - a[3] - 6) * sy, (a[2] + 6) * sx, (cr.height - a[1] + 6) * sy); else v.set(-1e5, -1e5, -1e5, -1e5); }
    if (HUDSAFE) { if (!safeEl) { safeEl = document.createElement('div'); safeEl.style.cssText = 'position:fixed;left:0;top:0;pointer-events:none;z-index:99999'; document.body.appendChild(safeEl); }
      safeEl.innerHTML = rects.map(a => `<div style="position:fixed;left:${cr.left + a[0] - 6}px;top:${cr.top + a[1] - 6}px;width:${a[2] - a[0] + 12}px;height:${a[3] - a[1] + 12}px;outline:2px dashed #3dffb0;background:#3dffb018;font:600 10px sans-serif;color:#3dffb0">HUD SAFE</div>`).join(''); }
  }
  // The flyover is the heaviest view (the whole course in frame), so the low tier flies lower and shorter and renders it at reduced resolution.
  let introRes = false; const introPR = on => { if (on === introRes) return; introRes = on; renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, on ? 0.8 : level === 2 ? 1.75 : level === 1 ? 1.25 : 1)); };
  function intro(o = {}) { introDur = (o.duration || 4.4) * (level === 0 ? 0.75 : 1); introT = 0; if (level === 0) introPR(true); return introDur; }
  function skipIntro() { introT = 9; introDur = 0; introPR(false); }
  function update(dt, cam, focus, nitro) {
    if (safeN++ % 20 === 0) updateSafe();
    if (introT < introDur && track && !showcase) {            // drone flyover: start well down the course, sweep back to the gate and hand over to the race camera
      introT += dt || 1 / 60; const u = Math.min(1, introT / introDur), e = u * u * (3 - 2 * u), L = track.length, ahead = (level === 0 ? Math.min(L * 0.2, 48) : Math.min(L * 0.42, 120)) * (1 - e), lx = focus.x + ahead, hx = track.heightAt(((lx % L) + L) % L), k = Math.min(1, Math.max(0, (u - 0.68) / 0.32)), ks = k * k * (3 - 2 * k);
      GP.copy(cam.position); GQ.copy(cam.quaternion); IP.set(lx - 6 - 8 * (1 - e), hx + 3.2 + (level === 0 ? 2.2 : 5.5) * (1 - e), 15 + (level === 0 ? 2 : 7) * Math.sin(Math.PI * u)); IF.set(lx + 9 * (1 - e), hx + 1.6, -2.4 - 9 * (1 - e));
      cam.position.copy(IP); cam.lookAt(IF); cam.position.lerp(GP, ks); cam.quaternion.slerp(GQ, ks); IF.lerp(focus, ks); focus = IF;
      if (introT >= introDur) introPR(false);
    }
    if (duskOn) flood.intensity = 0.6 + 0.45 * Math.min(1, poolAt(playerX === null ? focus.x : playerX));
    if (winT > 0) { winT -= dt; while (winN < (3.6 - winT) / 0.28) { winN++; parts.event('firework', focus.x + (Math.random() - 0.5) * 24, focus.y + 3.2 + Math.random() * 4.5, -9 - Math.random() * 14, Math.random()); if (winN % 2) parts.event('confetti', focus.x + (Math.random() - 0.5) * 18, focus.y - 1.4, -6 + Math.random() * 3, 0.7); } }
    if (track) { const L = track.length, k = Math.floor(cam.position.x / L), f = cam.position.x / L - k; lapGroups[0].position.x = k * L; lapGroups[1].position.x = (f > 0.5 ? k + 1 : k - 1) * L; }
    for (const l of layers) { l.m.position.x = cam.position.x; l.tex.offset.x = cam.position.x * l.k / l.tile; }
    sky.position.copy(cam.position); sky.material.uniforms.shift.value = cam.position.x * 0.00002;
    // shadow box follows the action, snapped to whole texels so static shadows do not crawl
    if (showcase) sCentre.set(focus.x, focus.y, 0); else sCentre.set(focus.x + 5, focus.y * 0.5, -9); const a = Math.round(sCentre.dot(lRight) / texel) * texel, b = Math.round(sCentre.dot(lUp) / texel) * texel, c = sCentre.dot(SUN_DIR);
    sCentre.set(0, 0, 0).addScaledVector(lRight, a).addScaledVector(lUp, b).addScaledVector(SUN_DIR, c);
    sun.target.position.copy(sCentre); sun.position.copy(sCentre).addScaledVector(SUN_DIR, 70);
    for (const s of spinners) s.rotation.z -= s.userData.spin * dt;
    clock += dt * timeScale; uTime.value = clock;
    for (const l of layers) if (l.drift) l.tex.offset.x += clock * l.drift;
    sea.position.x = cam.position.x;
    if (focus0 === null) focus0 = focus.x; else if (!showcase && focus.x - focus0 > 0.35) gateTo = -1.4;      // the gate also falls by itself once the bikes move
    if (gateA !== gateTo) { gateA += (gateTo - gateA) * Math.min(1, dt * 16); if (Math.abs(gateA - gateTo) < 0.004) gateA = gateTo; for (const b of bars) b.rotation.z = Math.min(0, gateA - (gateTo < 0 ? 0 : 0)); }
    // wildlife: now and then a few roos hop through the mid-distance
    if (track && gY && LOOKS[lookId].roo) { rooT -= dt * timeScale; if (rooT <= 0) { rooT = 14 + Math.random() * 12; const z0 = -30 - Math.random() * 22; roos.forEach((q, i) => { q.x = cam.position.x + 46 + i * (3 + Math.random() * 3); q.z = z0 - i * 2.5; q.s = 0.8 + Math.random() * 0.4; q.m.visible = !showcase; q.m.scale.setScalar(q.s); }); }
      for (const q of roos) if (q.m.visible) { q.p += dt * timeScale * 1.9; q.x += 6.5 * dt * timeScale; const Lx = track.length, hop = Math.abs(Math.sin(q.p * Math.PI)); q.m.position.set(q.x, gY(((q.x % Lx) + Lx) % Lx, q.z) + hop * 1.0 - 0.1, q.z); q.m.rotation.z = Math.cos(q.p * Math.PI) * Math.sign(Math.sin(q.p * Math.PI)) * 0.2; if (Math.abs(q.x - cam.position.x) > 95) q.m.visible = false; } }
    for (const q of birds) { const rel = ((q.x + clock * q.v - cam.position.x * 0.55) % 240 + 240) % 240 - 120; q.m.position.set(cam.position.x + rel, focus.y * 0.4 + q.y + Math.sin(clock * 0.5 + q.ph) * 1.5, q.z); q.m.scale.set(1, 0.25 + 0.75 * Math.abs(Math.sin(clock * 5 + q.ph)), 1); }
    if (probe) { const now = performance.now(), d = now - probe.last; probe.last = now; if (d < 200 && ++probe.n > 25) probe.s.push(d); if (probe.s.length >= 45) { probe.s.sort((a, b) => a - b); const med = probe.s[22]; probe.ms = med; if (med > 23 && level > 0) { setLevel(level - 1); probe.n = 0; probe.s = []; } else probe = null; } }
    parts.update(dt * timeScale, cam, focus, nitro, track);
    flash = Math.max(0, flash - dt * 2.4); if (post3.ok) post3.uniforms.flash.value = flash;
    nitroK += ((nitro ? 1 : 0) - nitroK) * Math.min(1, dt * 6); if (post3.ok) post3.uniforms.nitro.value = nitroK;
    lastDt = dt;
  }
  // --- post: game.js calls renderer.render(world.scene, camera); route that one call through the post chain
  let lastDt = 0.016, busy = false; const rawRender = renderer.render.bind(renderer), ownRender = renderer.render;
  let level = tier, postOn = post3.ok, probe = auto ? { n: 0, last: 0, s: [], ms: 0 } : null;
  function setLevel(l) { level = l; introRes = false; renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, l === 2 ? 1.75 : l === 1 ? 1.25 : 1)); if (l === 0) { sun.castShadow = false; postOn = false; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05; } }
  if (post3.ok) {
    post3.uniforms.exposure.value = 0.84;
    renderer.render = function (s, c) { if (postOn && s === scene && !busy && renderer.getRenderTarget() === null) { busy = true; try { post3.render(s, c, rawRender, lastDt); } finally { busy = false; } } else rawRender(s, c); };
  } else { renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05; }
  function dispose() { disposed = true;
    if (post3.ok) renderer.render = ownRender; post3.dispose(); parts.dispose();
    scene.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => { for (const k of ['map', 'normalMap']) if (m[k]) m[k].dispose(); m.dispose(); }); });
    for (const t of [clouds, rutTex, soft, atlas, blurTex, texTrack, beamTex]) t.dispose(); if (safeEl) safeEl.remove(); if (scene.environment) scene.environment.dispose();
  }
  return { scene, setTrack, dropGate() { gateTo = -1.4; }, raiseGate() { gateTo = 0; }, get quality() { return ['low', 'medium', 'high'][level]; }, get probing() { return !!probe; }, get level() { return level; }, stepDown() { if (level <= 0) return false; probe = null; setLevel(level - 1); return true; }, stats() { const i = renderer.info.render; return { calls: i.calls, triangles: i.triangles }; }, update, intro, skipIntro, introActive: () => introT < introDur, emit: parts.emit, fx: fxEvent, setTimeScale(t) { timeScale = Math.max(0.05, Math.min(1, t || 1)); }, setShowcase(on) { showcase = !!on; setShadowBox(on ? 7 : SHADOW_HALF); }, resize() {}, makeBlob, placeBlob, hi, tier, ready, post: post3, particles: parts, sunDir: SUN_DIR, render(camera) { renderer.render(scene, camera); }, dispose };
}
