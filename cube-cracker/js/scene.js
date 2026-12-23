// scene.js: the 3D stage (three.js r170). A speed cube on a mat under studio lights.
//
// ─── PUBLIC API ──────────────────────────────────────────────────────────────────────
//
//   import { createStage } from './js/scene.js';
//   const stage = await createStage(canvas, opts);
//
// opts (all optional):
//   maxPixelRatio  number, default 2 (never goes above 2)
//   autoStart      default true: the draw loop starts as soon as the stage is ready
//   backdrop       default true: draw the mat and dark studio. false = see-through canvas
//   hdri           URL of the .hdr reflection picture (default ../art/studio_small_08_512.hdr,
//                  found relative to this file, so it works under any sub-path)
//   adaptive       default true: quietly lowers the pixel ratio if frames are slow
//   layout         first layout, same values as setLayout() (default 'auto')
//   reducedMotion  true / false. Left out: follows the system "reduce motion" setting.
//
// The stage object:
//   setPuzzle({ type, moves, finish })   type "cube2" | "cube3" | "cube4" | "mirror". Builds the
//                                puzzle and applies `moves` (the scramble) at once, no animation.
//                                Drops any turns still queued (their promises resolve).
//                                finish (mirror cube only): "gold" (default) or "silver".
//   turn(move, { ms, chain })    animate one turn ("R", "U'", "F2", "Rw"...). Returns a Promise
//                                that resolves when the turn lands. Calls queue up; a backlog
//                                plays faster so the cube never lags behind. `chain` (0..10)
//                                makes the turn snappier and adds sparks; if left out the
//                                level from setChain() is used. `ms` overrides the duration.
//                                A turn of a face the camera cannot see (D, L, B) is shown as
//                                the rest of the cube turning the other way: the same thing to
//                                a cuber, and the child always sees the move. state() is not
//                                affected (it is always the plain cube.js state).
//   judder(move?)                wrong answer: a "jammed turn" (a layer twists a little, hits a
//                                stop and snaps back), a shake, red on the seams and the mat.
//                                The stickers keep their colours. `move` is optional (the turn
//                                that would have been made). Returns a Promise.
//   celebrate({ best })          the solved moment, "the colour wave": light runs across the
//                                cube, it rises and makes one slow trophy turn while six beams
//                                in the face colours sweep the mat, confetti cannons fire.
//                                best: true is the bigger version for a new best (two turns,
//                                a second wave, gold, a fountain of sparks). Returns a Promise
//                                that resolves when the cube has settled (2.5 s, 2.9 s for a
//                                best, 1.2 s with reduced motion).
//   skipCelebration()            cuts the celebration short: its Promise resolves at once and
//                                the cube settles in about 0.3 s. Safe to call at any time.
//   inspect(ms)                  the cube is turned once right round (as a cuber inspects it)
//                                while the camera drifts, in `ms` (default 3000). Three faces
//                                stay in view. Returns a Promise.
//   setChain(level)              0..10: energy. Amber light in the cube's seams, a gauge ring
//                                on the mat with one segment per level, embers. Never tints
//                                the stickers.
//   setTimer(text, state)        the stackmat timer prop on the mat. text e.g. "12.34" or
//                                "1:02.34"; state "idle" | "running" | "solved" | "best"
//                                (also "penalty": red). Call as often as you like: the prop's
//                                display is redrawn at most 10 times a second while running.
//   setReducedMotion(bool)       no camera drift, no spin, no shake, no confetti or sparks.
//                                Turns still play (they are the feedback) but without bounce.
//   setActive(bool)              false: stop ALL drawing (loop and on-demand frames) while no
//                                3D is on screen or the game is paused. true: draw again.
//   setSpin(degPerSec)           slow turntable spin of the whole cube (for the result screen,
//                                try 8). 0 stops it at the nearest square-on position.
//                                setPuzzle() resets it to 0.
//   setLayout(layout)            where the cube sits on the canvas. See LAYOUT below.
//   resize()                     call when the canvas's CSS size changes (the stage also
//                                listens to window resize itself).
//   start() / stop()             the draw loop. renderOnce() draws one frame now.
//   thumbnail({ type, moves, size, finish, el, shadow })
//                                PNG data URL, see-through background, `size` px square
//                                (default 160), drawn with the same materials and lights on the
//                                main renderer (no second WebGL context). Synchronous and cheap;
//                                the app should cache the result. Optional: el = camera height
//                                angle in radians (default 0.50; 0.36 sits better on a shelf),
//                                shadow: true bakes a soft contact shadow under the puzzle.
//   state()                      a copy of the cube.js state of the puzzle (queued turns included)
//   isSolved()                   true when the puzzle (queued turns included) is solved
//   busy()                       true while a turn, celebration or judder is playing
//   debugStep(ms, draw = true)   TEST HOOK: move the stage's own clock on by `ms` and draw one
//                                frame (draw false: no frame). With the loop stopped this gives
//                                exact stills.
//   debugInfo()                  TEST HOOK: { type, queue, chain, time, drawCalls, triangles,
//                                pixelRatio, contextLost, layout, hdri, running, active, mode,
//                                reducedMotion, frames, box, timer, pose (every cubie's attitude, as text) }
//   debugStickers()              TEST HOOK: [{ face, colour, x, y, facing, side }] for every sticker:
//                                where its centre is on the canvas (CSS px) and how squarely it
//                                faces the camera (above 0.2 = clearly visible).
//   debugBounds()                TEST HOOK: { left, top, right, bottom, width, height }: the puzzle's
//                                outline on the canvas in CSS px (from every cubie's corners).
//   onContextChange              set to a function(lost: boolean) to hear about WebGL context loss
//   dispose()                    frees everything.
//
// ─── LAYOUT ──────────────────────────────────────────────────────────────────────────
//
// The canvas is meant to fill the whole screen behind the app's HUD (the mat and the dark
// studio are drawn right across it). setLayout() says where on that canvas the cube sits:
//
//   stage.setLayout('auto')
//       Portrait canvas (taller than wide): cube centred in the top 45 %  -> { x:0.5, y:0.245, scale:0.80 }
//       Landscape canvas: cube centred in the left 55 %                    -> { x:0.275, y:0.5, scale:0.80 }
//       'auto' is the default and is worked out again on every resize.
//
//   stage.setLayout({ x, y, scale })
//       x, y   centre of the cube as a fraction of the canvas (0,0 = top left, 1,1 = bottom right)
//       scale  size of the cube's "safe box" as a fraction of the SHORTER side of the canvas.
//
//   stage.setLayout({ rect: { left, top, width, height } })
//       CSS pixels measured from the canvas's top-left corner: the cube is fitted inside
//       that rectangle (both its width and its height are used) and centred in it.
//       A rect is fixed in pixels, so call it again after a resize.
//
// The cube is fitted to the box by its REAL outline as it stands (a scrambled mirror cube is
// bigger than a solved one), for any turn of the whole cube about its upright axis. So the
// cube, its inspection turn and its idle sway always stay inside the box. The celebration
// pulls the camera back a little so the lifted, tilted cube stays inside too.
// The background puzzles, the timer prop and the confetti cannons are placed from the same
// box: the timer prop sits just right of the cube inside the box, never above it.
//
// The picture is shifted with a camera view offset, so the cube keeps its true perspective
// wherever it sits, and the mat carries on under the HUD.
//
// ─── NOTES ───────────────────────────────────────────────────────────────────────────
// Draw calls at rest: one per cubie (body and stickers are one mesh with vertex colours), the
// core, the mat (which also paints shadows, light pools, the chain gauge, ripples and beams in
// its own shader: no shadow map, no post-processing), ONE for all the soft-focus background
// puzzles and bokeh lights (an atlas of blurred thumbnails), two for the timer prop. Glow,
// sparks and confetti only while they are showing. Pixel ratio is capped at 2.
// When nothing is moving the loop draws at half rate (the slow camera sway), and after
// 45 s with no calls it stops drawing until the next call.

import * as THREE from 'three';
import { RoundedBoxGeometry } from '../vendor/RoundedBoxGeometry.js';
import { RGBELoader } from '../vendor/RGBELoader.js';
import { createCube, cloneCube, apply, parseMove, isSolved as cubeIsSolved, COLOURS, sizeOfType, scramble, makeRng } from './cube.js';
import { REWARDS } from './config.js';

const TAU = Math.PI * 2;
const EDGE = 3;                 // every puzzle is 3 units along an edge
const HOVER = 0.035;            // resting gap between cube and mat
const BASE_Y = -EDGE / 2;       // the puzzle's lowest point rests here
const FLOOR_Y = BASE_Y - HOVER;
const HOME_AZ = 0.60;           // camera angle round the cube (radians, 0 = straight on to the front)
const HOME_EL = 0.50;           // camera height angle
const FOV = 32;
const FIT_MARGIN = 1.03;
const MAX_CUBIES = 56;          // 4x4: the most cubies one puzzle has

const ENV_BASE = 1.0;
const BODY_COLOUR = '#050608';
const INNER_COLOUR = '#020203';
const MIRROR_FINISH = { gold: '#e8c27a', silver: '#d9dde2' };
const STICKER_COLOURS = [COLOURS.U, COLOURS.D, COLOURS.L, COLOURS.R, COLOURS.F, COLOURS.B];
const FACE_DEFS = [['L', 0, -1], ['R', 0, 1], ['D', 1, -1], ['U', 1, 1], ['B', 2, -1], ['F', 2, 1]];

// Layer thicknesses of the mirror cube, per axis (each adds up to 3, middle layer is 1).
const MIRROR_LAYERS = [
  [0.74, 1, 1.26],
  [0.50, 1, 1.50],
  [1.12, 1, 0.88],
];

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const sat = (v) => clamp(v, 0, 1);
const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);
const easeInOutSine = (t) => 0.5 - 0.5 * Math.cos(Math.PI * t);
const easeInOutCubic = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const easeOutBack = (t, s) => 1 + (s + 1) * Math.pow(t - 1, 3) + s * Math.pow(t - 1, 2);
const bump = (x) => (x <= 0 || x >= 1 ? 0 : Math.sin(Math.PI * x));
function easeOutBounce(t) {
  const n = 7.5625, d = 2.75;
  if (t < 1 / d) return n * t * t;
  if (t < 2 / d) return n * (t -= 1.5 / d) * t + 0.75;
  if (t < 2.5 / d) return n * (t -= 2.25 / d) * t + 0.9375;
  return n * (t -= 2.625 / d) * t + 0.984375;
}

// ─── puzzle shapes ───────────────────────────────────────────────────────────────────

function puzzleSpec(type) {
  const size = sizeOfType(type);
  const mirror = type === 'mirror';
  let bounds;
  if (mirror) {
    bounds = MIRROR_LAYERS.map((t) => [-0.5 - t[0], -0.5, 0.5, 0.5 + t[2]]);
  } else {
    const s = EDGE / size;
    const b = [];
    for (let i = 0; i <= size; i++) b.push((-size / 2 + i) * s);
    bounds = [b, b, b];
  }
  return { type, size, mirror, bounds, unit: mirror ? 1 : EDGE / size };
}

function roundedOutline(hu, hv, r, seg) {
  const pts = [];
  const corners = [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]];
  for (const [sx, sy, q] of corners) {
    for (let k = 0; k <= seg; k++) {
      const a = (q + k / seg) * Math.PI / 2;
      const cx = Math.cos(a), cy = Math.sin(a);
      pts.push([sx * (hu - r) + cx * r, sy * (hv - r) + cy * r, cx, cy]);
    }
  }
  return pts;
}

// Build one cubie: a dark rounded body plus a raised, bevelled sticker on each outside face,
// all in one geometry with vertex colours (so one draw call).
// aMat = (roughness, kind, seam light): kind 0 sticker, 1 body (outside and edges), 2 body face that points
// into the cube (dead black, no reflections: you only see it while a layer is turning).
function buildCubieGeometry(spec, home) {
  const { size, bounds, mirror } = spec;
  const max = size - 1;
  const idx = home.map((c) => (c + max) / 2);
  const lo = idx.map((i, a) => bounds[a][i]);
  const hi = idx.map((i, a) => bounds[a][i + 1]);
  const dim = [hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]];
  const mid = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2];
  const u = spec.unit;
  const minDim = Math.min(dim[0], dim[1], dim[2]);
  const gap = (size >= 4 ? 0.016 : 0.022) * u;
  const radius = Math.min(0.085 * u, minDim * 0.22);

  const body = new RoundedBoxGeometry(dim[0] - gap, dim[1] - gap, dim[2] - gap, 2, radius);
  body.translate(mid[0], mid[1], mid[2]);
  const P = Array.from(body.attributes.position.array);
  const N = Array.from(body.attributes.normal.array);
  const UV = Array.from(body.attributes.uv.array);
  body.dispose();
  const bodyCount = P.length / 3;
  const C = [], M = [], S = [];
  const faceIndex = (a, sg) => (a === 0 ? (sg > 0 ? 3 : 2) : a === 1 ? (sg > 0 ? 0 : 1) : (sg > 0 ? 4 : 5));   // palette order U D L R F B
  const bc = new THREE.Color(BODY_COLOUR), ic = new THREE.Color(INNER_COLOUR);
  for (let i = 0; i < bodyCount; i++) {
    let inner = false, outerness = 0, bestN = 0.2, face = 6;
    for (let a = 0; a < 3; a++) {
      const n = N[i * 3 + a];
      if (home[a] === Math.sign(n) * max) { outerness += n * n; if (Math.abs(n) > bestN) { bestN = Math.abs(n); face = faceIndex(a, Math.sign(n)); } }
      if (Math.abs(n) > 0.92 && home[a] !== Math.sign(n) * max) inner = true;
    }
    // how much seam light this point takes: all of it down in the gaps, almost none on the outside
    const seam = Math.pow(1 - Math.min(1, outerness), 6);
    S.push(mirror ? 8 : face, 0);
    if (inner && mirror) { C.push(0.13, 0.13, 0.13); M.push(1.7, 3, seam); }   // mirror cube: dark satin metal sides
    else if (inner) { C.push(ic.r, ic.g, ic.b); M.push(1.0, 2, seam); } else { C.push(bc.r, bc.g, bc.b); M.push(mirror ? 0.5 : 0.42, 1, seam); }
  }

  const col = new THREE.Color();
  const axes = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  for (const [letter, a, sg] of FACE_DEFS) {
    if (home[a] !== sg * max) continue;
    let ua = (a + 1) % 3, va = (a + 2) % 3;
    if (sg < 0) { const t = ua; ua = va; va = t; }
    const n = axes[a].map((v) => v * sg);
    const uu = axes[ua], vv = axes[va];
    const hu = (dim[ua] - gap) / 2, hv = (dim[va] - gap) / 2;
    const margin = (mirror ? 0.034 : size >= 4 ? 0.028 : 0.036) * u;
    const su = hu - margin, sv = hv - margin;
    const minS = Math.min(su, sv);
    const bevel = Math.min((mirror ? 0.07 : 0.10) * u, 0.118, minS * 0.42);
    const cr = Math.min(0.15 * u, 0.19, minS * 0.5);
    const height = Math.min((mirror ? 0.03 : 0.042) * u, 0.05);
    const seg = size >= 4 ? 4 : 5;
    // [inset, height, edge lean]: a rounded shoulder at the rim; the whole top is a very gentle dome
    const profile = [[0, -0.15, 3.0], [0.22, 0.45, 1.35], [0.5, 0.8, 0.6], [0.78, 0.96, 0.2], [1, 1, 0]];
    const dome = mirror ? 0.05 : 0.17 / Math.sqrt(u);
    const rings = profile.map(([inset, h, lean]) => ({
      o: roundedOutline(su - bevel * inset, sv - bevel * inset, Math.max(cr - bevel * inset, 0.004), seg),
      h: height * h, lean,
    }));
    const c0 = [mid[0], mid[1], mid[2]];
    c0[a] = sg > 0 ? hi[a] - gap / 2 : lo[a] + gap / 2;
    if (mirror) col.setRGB(1, 1, 1); else col.set(COLOURS[letter]);   // mirror: the material carries the metal colour
    const rough = mirror ? 1.0 : 0.27;
    const fIdx = faceIndex(a, sg);
    const uvScale = 0.5;
    const push = (ring, k) => {
      const p = ring.o[k];
      const x = c0[0] + uu[0] * p[0] + vv[0] * p[1] + n[0] * ring.h;
      const y = c0[1] + uu[1] * p[0] + vv[1] * p[1] + n[1] * ring.h;
      const z = c0[2] + uu[2] * p[0] + vv[2] * p[1] + n[2] * ring.h;
      // normal = straight out + lean towards the rim (shoulder) + a dome term that is linear
      // in position, so it stays perfectly smooth right across the sticker
      const lu = p[2] * ring.lean + (p[0] / su) * dome, lv = p[3] * ring.lean + (p[1] / sv) * dome;
      const il = 1 / Math.sqrt(lu * lu + lv * lv + 1);
      P.push(x, y, z);
      N.push(
        (uu[0] * lu + vv[0] * lv + n[0]) * il,
        (uu[1] * lu + vv[1] * lv + n[1]) * il,
        (uu[2] * lu + vv[2] * lv + n[2]) * il,
      );
      UV.push(p[0] * uvScale + 0.5, p[1] * uvScale + 0.5);
      C.push(col.r, col.g, col.b); M.push(rough, 0, 0); S.push(mirror ? 8 : fIdx, ring.edge === undefined ? 1 : ring.edge);
    };
    const count = rings[0].o.length;
    for (let ri = 0; ri < rings.length - 1; ri++) {
      const A = rings[ri], B = rings[ri + 1];
      for (let k = 0; k < count; k++) {
        const k2 = (k + 1) % count;
        push(A, k); push(A, k2); push(B, k2);
        push(A, k); push(B, k2); push(B, k);
      }
    }
    // flat top
    const top = rings[rings.length - 1];
    const centre = { o: [[0, 0, 0, 0]], h: top.h + (mirror ? 0 : 0.006 * u), lean: 0, edge: 0 };
    for (let k = 0; k < count; k++) {
      const k2 = (k + 1) % count;
      push(centre, 0); push(top, k); push(top, k2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  g.setAttribute('aMat', new THREE.Float32BufferAttribute(M, 3));
  g.setAttribute('aSkin', new THREE.Float32BufferAttribute(S, 2));
  g.computeBoundingSphere();
  g.userData.corners = [lo, hi];
  return g;
}

// Several simple geometries in one, each with a flat colour (for the timer prop: one draw call).
function mergeColoured(parts) {
  const P = [], N = [], C = [];
  const col = new THREE.Color();
  for (const [geo, colour] of parts) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    col.set(colour);
    const p = g.attributes.position.array, n = g.attributes.normal.array;
    for (let i = 0; i < p.length; i += 3) { P.push(p[i], p[i + 1], p[i + 2]); N.push(n[i], n[i + 1], n[i + 2]); C.push(col.r, col.g, col.b); }
    if (g !== geo) g.dispose();
    geo.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  out.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  return out;
}

// All the cubies of a puzzle in ONE geometry (one draw call). aCubie says which cubie a vertex
// belongs to; the shader turns it by that cubie's attitude.
function mergeCubies(geos) {
  const names = ['position', 'normal', 'uv', 'color', 'aMat', 'aSkin'];
  let total = 0;
  for (const g of geos) total += g.attributes.position.count;
  const out = new THREE.BufferGeometry();
  for (const n of names) {
    const size = geos[0].attributes[n].itemSize;
    const arr = new Float32Array(total * size);
    let o = 0;
    for (const g of geos) { arr.set(g.attributes[n].array, o); o += g.attributes[n].array.length; }
    out.setAttribute(n, new THREE.BufferAttribute(arr, size));
  }
  const cub = new Float32Array(total);
  let o = 0;
  geos.forEach((g, i) => { cub.fill(i, o, o + g.attributes.position.count); o += g.attributes.position.count; });
  out.setAttribute('aCubie', new THREE.BufferAttribute(cub, 1));
  out.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 4.2);
  return out;
}

// ─── skins and mats ──────────────────────────────────────────────────────────────────
// The data (ids, names, colours, body, finish) is in config.js REWARDS. This table adds what
// only the stage cares about: the pattern on the stickers, fine tuning, the mirror cube's tint.
// pattern: 0 plain, 1 carbon weave with coloured rims, 2 galaxy (nebula and stars), 3 neon tubes
const SKIN_LOOK = {
  classic:     { mirror: null },
  stickerless: { sRough: 1.5, bRough: 0.9, mirror: '#f0a58a', bodyIn: '#15171b' },
  carbon:      { pattern: 1, sRough: 0.75, bRough: 0.8, mirror: '#7a8794' },
  neon:        { pattern: 3, emis: 1.0, sRough: 1.2, mirror: '#5dffb4' },
  pastel:      { sRough: 1.7, bRough: 1.25, body: '#d8cdc2', inner: '#4a443e', mirror: '#e6c8f5' },
  galaxy:      { pattern: 2, emis: 0.10, sRough: 0.8, mirror: '#9a86ff' },
  gold:        { sMetal: 0.92, bMetal: 1.0, sRough: 0.95, bRough: 0.62, body: '#d9a53a', inner: '#1a1104', mirror: '#ffc94a', env: 1.5 },
};
const FINISH_LOOK = {
  gloss: {}, matte: { sRough: 1.9, bRough: 1.3 }, metal: { sMetal: 0.92, bMetal: 0.9, sRough: 0.95, bRough: 0.8, env: 1.4 }, glow: { emis: 0.8 },
};
const PATTERNS = { none: 0, carbon: 1, galaxy: 2, neon: 3 };
// six stickers that can always be told apart, for a skin whose own six are too alike (jewel metals)
const JEWELS = ['#fff3d0', '#ffc21a', '#ff7a1a', '#e0243a', '#12b86a', '#2f6df0'];
const FACE_LETTERS = ['U', 'D', 'L', 'R', 'F', 'B'];
const MAT_PRINT = { studio: 0, ember: 1, aurora: 2, royal: 3 };

function resolveSkin(v) {
  const list = (REWARDS && REWARDS.skins) || [];
  let spec = null;
  if (v && typeof v === 'object') spec = { ...(list.find((x) => x.id === v.id) || {}), ...v };
  else if (typeof v === 'string') spec = list.find((x) => x.id === v) || null;
  if (!spec) spec = list.find((x) => x.id === 'classic') || { id: 'classic', finish: 'gloss', body: BODY_COLOUR };
  const id = spec.id || 'custom';
  const lk = { ...(FINISH_LOOK[spec.finish] || {}), ...(SKIN_LOOK[id] || {}) };
  let cols = FACE_LETTERS.map((f) => (spec.colours && spec.colours[f]) || COLOURS[f]);
  if (id === 'classic') cols = FACE_LETTERS.map((f) => COLOURS[f]);
  // readability guard: six faces must be six clearly different colours
  const c3 = cols.map((c) => new THREE.Color(c));
  let minD = 9;
  for (let i = 0; i < 6; i++) for (let j = i + 1; j < 6; j++) {
    const a = c3[i].getHSL({}), b = c3[j].getHSL({});
    const dh = Math.min(Math.abs(a.h - b.h), 1 - Math.abs(a.h - b.h)) * Math.min(a.s, b.s) * 2, dl = Math.abs(a.l - b.l);
    minD = Math.min(minD, dh + dl * 0.6);
  }
  if (minD < 0.07) cols = JEWELS.slice();
  const stickerless = spec.body === null || spec.body === undefined && id === 'stickerless';
  const body = lk.body || (stickerless ? (lk.bodyIn || '#15171b') : spec.body || BODY_COLOUR);
  const pal = new Float32Array(24);
  const tc = new THREE.Color();
  [...cols, id === 'classic' ? BODY_COLOUR : body, lk.inner || INNER_COLOUR].forEach((c, i) => { tc.set(c); pal[i * 3] = tc.r; pal[i * 3 + 1] = tc.g; pal[i * 3 + 2] = tc.b; });
  const pattern = spec.pattern !== undefined ? (PATTERNS[spec.pattern] || 0) : (lk.pattern || 0);
  return {
    id, colours: cols, pal, stickerless,
    look: [lk.sRough || 1, lk.bRough || 1, stickerless ? 1 : 0, lk.emis || 0],
    look2: [lk.sMetal || 0, lk.bMetal || 0, pattern],
    env: lk.env || 1, mirror: lk.mirror || null,
  };
}

function resolveMat(v) {
  const list = (REWARDS && REWARDS.mats) || [];
  let spec = null;
  if (v && typeof v === 'object') spec = { ...(list.find((x) => x.id === v.id) || {}), ...v };
  else if (typeof v === 'string') spec = list.find((x) => x.id === v) || null;
  if (!spec) spec = list.find((x) => x.id === 'studio') || { id: 'studio', colour: '#0d2429', accent: '#3dffd2' };
  const id = spec.id || 'custom';
  const col = new THREE.Color(spec.colour || '#0d2429'), acc = new THREE.Color(spec.accent || '#3dffd2');
  // the shader works in display values: take the plain sRGB numbers
  const c = col.getHex(), a = acc.getHex();
  const cr = [(c >> 16 & 255) / 255, (c >> 8 & 255) / 255, (c & 255) / 255], ar = [(a >> 16 & 255) / 255, (a >> 8 & 255) / 255, (a & 255) / 255];
  if (id === 'studio') {
    return { id, colour: spec.colour, accent: spec.accent, cloth: [0.045, 0.085, 0.160], ink: [0.055, 0.095, 0.130], poolL: [0.0045, 0.123, 0.248], poolR: [0.1035, 0.064, 0.088], print: 0, accentRGB: ar };
  }
  // same overall brightness as the studio mat, whatever the colour
  const lum = 0.3 * cr[0] + 0.59 * cr[1] + 0.11 * cr[2] + 1e-4;
  const k = 0.105 / lum;
  const cloth = cr.map((x) => Math.min(0.5, x * k));
  return {
    id, colour: spec.colour, accent: spec.accent, cloth,
    ink: ar.map((x) => x * 0.26),
    poolL: ar.map((x, i) => x * 0.16 + cloth[i] * 0.5),
    poolR: cloth.map((x, i) => x * 1.5 + ar[i] * 0.05),
    print: MAT_PRINT[id] || 0, accentRGB: ar,
  };
}

// ─── little canvas textures ──────────────────────────────────────────────────────────

function canvasTexture(size, draw, opts = {}) {
  const c = document.createElement('canvas');
  c.width = opts.w || size; c.height = opts.h || size;
  draw(c.getContext('2d'), c.width, c.height);
  const t = new THREE.CanvasTexture(c);
  if (opts.repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
  if (opts.srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeFabricTexture() {
  // woven cloth: r = weave, g = soft blotches, b = plain noise (for dither)
  return canvasTexture(128, (ctx, w, h) => {
    const img = ctx.createImageData(w, h);
    const rnd = seeded(11);
    const blot = new Float32Array(16 * 16);
    for (let i = 0; i < blot.length; i++) blot[i] = rnd();
    const blotAt = (x, y) => {
      const fx = (x / w) * 16, fy = (y / h) * 16;
      const x0 = Math.floor(fx) & 15, y0 = Math.floor(fy) & 15, x1 = (x0 + 1) & 15, y1 = (y0 + 1) & 15;
      const tx = fx - Math.floor(fx), ty = fy - Math.floor(fy);
      const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
      return lerp(lerp(blot[y0 * 16 + x0], blot[y0 * 16 + x1], sx), lerp(blot[y1 * 16 + x0], blot[y1 * 16 + x1], sx), sy);
    };
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const over = ((x >> 1) + (y >> 1)) & 1;
      const thread = over ? Math.sin((x % 2 + 0.5) * Math.PI / 2) : Math.sin((y % 2 + 0.5) * Math.PI / 2);
      const weave = 0.5 + (over ? 0.16 : -0.16) + (thread - 0.7) * 0.25 + (rnd() - 0.5) * 0.3;
      const i = (y * w + x) * 4;
      img.data[i] = clamp(weave, 0, 1) * 255;
      img.data[i + 1] = blotAt(x, y) * 255;
      img.data[i + 2] = rnd() * 255;
      img.data[i + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
  }, { repeat: true });
}

function makeGlowTexture() {
  return canvasTexture(128, (ctx, w) => {
    const g = ctx.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.25, 'rgba(255,255,255,0.55)');
    g.addColorStop(0.55, 'rgba(255,255,255,0.16)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, w);
  }, { srgb: true });
}

function makeBloomTexture() {
  // round bloom: white core, warm gold middle, see-through edge (no rays)
  return canvasTexture(128, (ctx, w) => {
    const c = w / 2;
    const g = ctx.createRadialGradient(c, c, 0, c, c, c);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.16, 'rgba(255,246,222,0.82)');
    g.addColorStop(0.42, 'rgba(255,210,122,0.30)');
    g.addColorStop(0.72, 'rgba(255,190,90,0.07)');
    g.addColorStop(1, 'rgba(255,170,60,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, w);
  }, { srgb: true });
}

function makeSparkTexture() {
  return canvasTexture(32, (ctx, w) => {
    const g = ctx.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.3, 'rgba(255,255,255,0.7)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, w);
  }, { srgb: true });
}

function makeBrushedTexture() {
  // fine streaks along x for the mirror cube's satin metal
  return canvasTexture(256, (ctx, w, h) => {
    ctx.fillStyle = 'rgb(104,104,104)'; ctx.fillRect(0, 0, w, h);
    const rnd = seeded(5);
    for (let i = 0; i < 3200; i++) {
      const y = rnd() * h, x = rnd() * w, len = 30 + rnd() * 200, v = 60 + rnd() * 110;
      ctx.strokeStyle = `rgba(${v},${v},${v},${0.08 + rnd() * 0.16})`;
      ctx.lineWidth = 0.5 + rnd() * 0.7;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + len, y); ctx.stroke();
      if (x + len > w) { ctx.beginPath(); ctx.moveTo(x - w, y); ctx.lineTo(x + len - w, y); ctx.stroke(); }
    }
  }, { repeat: true });
}

// Seven-segment digits for the timer prop (drawn by hand: no font needed, reads as an LED display).
const SEG = { 0: 0b1111110, 1: 0b0110000, 2: 0b1101101, 3: 0b1111001, 4: 0b0110011, 5: 0b1011011, 6: 0b1011111, 7: 0b1110000, 8: 0b1111111, 9: 0b1111011, '-': 0b0000001 };
function drawSevenSeg(ctx, x, y, w, h, mask, t) {
  // segments a..g, bit 6 = a
  const hw = t / 2;
  const hseg = (cx, cy, len) => { ctx.beginPath(); ctx.moveTo(cx - len / 2, cy); ctx.lineTo(cx - len / 2 + hw, cy - hw); ctx.lineTo(cx + len / 2 - hw, cy - hw); ctx.lineTo(cx + len / 2, cy); ctx.lineTo(cx + len / 2 - hw, cy + hw); ctx.lineTo(cx - len / 2 + hw, cy + hw); ctx.closePath(); ctx.fill(); };
  const vseg = (cx, cy, len) => { ctx.beginPath(); ctx.moveTo(cx, cy - len / 2); ctx.lineTo(cx + hw, cy - len / 2 + hw); ctx.lineTo(cx + hw, cy + len / 2 - hw); ctx.lineTo(cx, cy + len / 2); ctx.lineTo(cx - hw, cy + len / 2 - hw); ctx.lineTo(cx - hw, cy - len / 2 + hw); ctx.closePath(); ctx.fill(); };
  const g = t * 0.18, L = w - t, V = (h - t) / 2;
  const sk = (yy) => (y + h / 2 - yy) * 0.08;   // slight slant, like a real display
  if (mask & 64) hseg(x + w / 2 + sk(y + hw), y + hw, L - g);
  if (mask & 32) vseg(x + w - hw + sk(y + hw + V / 2), y + hw + V / 2, V - g);
  if (mask & 16) vseg(x + w - hw + sk(y + hw + V * 1.5), y + hw + V * 1.5, V - g);
  if (mask & 8) hseg(x + w / 2 + sk(y + h - hw), y + h - hw, L - g);
  if (mask & 4) vseg(x + hw + sk(y + hw + V * 1.5), y + hw + V * 1.5, V - g);
  if (mask & 2) vseg(x + hw + sk(y + hw + V / 2), y + hw + V / 2, V - g);
  if (mask & 1) hseg(x + w / 2, y + h / 2, L - g);
}

// ─── the mat (one shader does cloth, print, light pools, shadows, gauge, ripples, beams) ───

const FLOOR_VERT = /* glsl */`
  varying vec3 vWorld;
  void main() {
    vec4 w = modelMatrix * vec4(position, 1.0);
    vWorld = w.xyz;
    gl_Position = projectionMatrix * viewMatrix * w;
  }`;

const FLOOR_FRAG = /* glsl */`
  precision highp float;
  varying vec3 vWorld;
  uniform sampler2D uFabric;
  uniform vec2 uRes;        // drawing buffer size
  uniform vec2 uCentre;     // cube centre on screen, 0..1, y up
  uniform float uTime;
  uniform float uChain;     // 0..1 eased
  uniform float uChainSeg;  // 0..10: lit segments of the gauge ring
  uniform float uFlash;     // red (wrong answer)
  uniform float uBurst;     // white-gold (solved)
  uniform float uLift;      // how far the cube is above its rest height
  uniform float uYaw;       // cube turn about y
  uniform vec4 uShA;        // shadow box of the still part: centre xz, half size xz (cube frame)
  uniform vec4 uShB;        // shadow box of the turning layer
  uniform float uShBRot;    // and its turn about y
  uniform float uMatRot;
  uniform vec3 uRipple;     // radius, strength, 0 teal .. 1 amber/gold
  uniform float uBeam;      // six colour beams (solved)
  uniform float uBeamYaw;
  uniform vec4 uProps[4];   // background things: x, z, radius, shadow strength
  uniform vec4 uTimerGlow;  // x, z, strength, -
  uniform vec3 uTimerCol;
  uniform vec4 uPoolA;      // far teal light: x, z, 1/r2, strength
  uniform vec4 uPoolB;      // far amber light
  uniform float uPulse;
  uniform vec3 uMatCol;     // cloth
  uniform vec3 uInk;        // print
  uniform vec3 uPoolL;      // side lights on the cloth
  uniform vec3 uPoolR;
  uniform float uPrint;     // 0 studio, 1 ember, 2 aurora, 3 royal

  #define RS(hi, lo, x) (1.0 - smoothstep(lo, hi, x))
  #define TAU 6.2831853
  float sdBox(vec2 p, vec2 b) { vec2 d = abs(p) - b; return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0); }
  mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }

  void main() {
    vec2 p = vWorld.xz;
    vec2 q = rot(uMatRot) * p;                 // mat is square-on to the home camera: q.y towards it
    float d = length(p);
    vec3 fab = texture2D(uFabric, q * 0.55).rgb;
    float blot = texture2D(uFabric, q * 0.035 + 0.3).g;

    // cloth
    vec3 matCol = uMatCol;
    vec3 col = matCol * (0.72 + 0.50 * fab.r) * (0.88 + 0.24 * blot);

    // print: a stopwatch ring round the cube with twelve ticks, a faint outer ring, corner marks
    float ang = atan(q.y, q.x);
    float ring = RS(0.050, 0.012, abs(d - 3.55));
    float prints = 0.0;
    if (uPrint < 0.5) {
      // studio: twelve ticks like a stopwatch, corner marks
      float seg12 = abs(fract(ang / TAU * 12.0 + 0.5) - 0.5) * (TAU / 12.0) * d;
      float ticks = RS(0.055, 0.02, seg12) * step(3.85, d) * step(d, 4.22);
      float big = step(abs(fract(ang / TAU * 4.0 + 0.5) - 0.5), 0.02);
      ticks = max(ticks, RS(0.09, 0.04, seg12) * step(3.85, d) * step(d, 4.42) * big);
      float outer = RS(0.035, 0.0, abs(d - 7.6));
      vec2 cq = abs(q) - vec2(9.2);
      float corner = RS(0.05, 0.01, min(abs(cq.x), abs(cq.y))) * step(max(cq.x, cq.y), 0.0) * step(-1.3, min(cq.x, cq.y));
      prints = ticks * 0.8 + outer * 0.45 + corner * 0.5;
    } else if (uPrint < 1.5) {
      // ember: a sunburst of flame teeth and a second ring
      float saw = abs(fract(ang / TAU * 24.0) - 0.5) * 2.0;
      float tip = 3.95 + 1.15 * (1.0 - saw) * (0.72 + 0.28 * step(0.5, fract(ang / TAU * 12.0 + 0.25)));
      float teeth = step(3.95, d) * RS(0.05, 0.0, d - tip) * (0.35 + 0.65 * RS(0.10, 0.02, abs(d - tip)));
      prints = teeth * 0.75 + RS(0.05, 0.01, abs(d - 5.6)) * 0.7 + RS(0.035, 0.0, abs(d - 7.6)) * 0.4;
    } else if (uPrint < 2.5) {
      // aurora: ribbons of light that wave round the cube
      float w1 = abs(d - (4.35 + 0.22 * sin(ang * 6.0)));
      float w2 = abs(d - (5.10 + 0.30 * sin(ang * 6.0 + 1.3)));
      float w3 = abs(d - (6.05 + 0.38 * sin(ang * 6.0 + 2.6)));
      float w4 = abs(d - (7.20 + 0.46 * sin(ang * 6.0 + 3.9)));
      prints = RS(0.06, 0.01, w1) * 0.95 + RS(0.05, 0.01, w2) * 0.7 + RS(0.045, 0.005, w3) * 0.5 + RS(0.04, 0.0, w4) * 0.35
             + exp(-w1 * w1 / 0.10) * 0.22 + exp(-w2 * w2 / 0.14) * 0.14;
    } else {
      // royal: an eight-pointed star, a double ring and sixteen studs
      float star = 4.05 + 1.25 * abs(cos(ang * 4.0));
      float ds = abs(d - star) * 0.62;
      float a16 = (fract(ang / TAU * 16.0 + 0.5) - 0.5) * (TAU / 16.0) * d;
      float stud = RS(0.16, 0.10, length(vec2(a16, d - 6.15)));
      prints = RS(0.05, 0.01, ds) * 0.9 + RS(0.04, 0.005, abs(d - 5.75)) * 0.6 + RS(0.04, 0.005, abs(d - 6.55)) * 0.6 + stud * 0.8 + RS(0.035, 0.0, abs(d - 7.6)) * 0.4;
    }
    col += uInk * (ring * 0.9 + prints);

    // studio light pools: key over the cube, teal left, warm right, two far soft boxes
    float key = exp(-d * d / 42.0);
    col *= 0.34 + 2.15 * key;
    vec2 pl = q - vec2(-5.5, -4.5);
    vec2 pr = q - vec2(6.0, 0.5);
    float cloth = 0.75 + 0.5 * fab.r;
    col += uPoolL * exp(-dot(pl, pl) / 24.0) * 1.9 * cloth;
    col += uPoolR * exp(-dot(pr, pr) / 26.0) * 2.0 * cloth;
    vec2 fa = p - uPoolA.xy, fb = p - uPoolB.xy;
    col += vec3(0.05, 0.42, 0.40) * exp(-dot(fa, fa) * uPoolA.z) * uPoolA.w * (1.0 + uPulse) * cloth;
    col += vec3(0.50, 0.19, 0.07) * exp(-dot(fb, fb) * uPoolB.z) * uPoolB.w * (1.0 + uPulse) * cloth;

    // the timer's display lights the mat in front of it
    vec2 tg = p - uTimerGlow.xy;
    col += uTimerCol * uTimerGlow.z * exp(-dot(tg, tg) / 2.4) * cloth;

    // chain: the ring is a gauge, one amber segment per level, plus a soft glow and a breath
    vec3 amber = mix(vec3(1.0, 0.40, 0.04), vec3(1.0, 0.56, 0.10), uChain);
    float sg = fract(ang / TAU + 0.25) * 10.0;
    float on = clamp(uChainSeg - floor(sg), 0.0, 1.0);
    float gapM = RS(0.475, 0.435, abs(fract(sg) - 0.5));
    float gl = abs(d - 3.55);
    float pulse = 0.88 + 0.12 * sin(uTime * 5.0);
    col += amber * on * (RS(0.085, 0.04, gl) * gapM * 0.95 + exp(-gl * gl / 0.22) * 0.26 * pulse * (0.6 + 0.4 * gapM));
    col += amber * uChain * 0.10 * pulse * exp(-pow((d - 3.0) / 1.5, 2.0)) * cloth;

    // a ripple of light runs out across the mat each time a turn lands
    float rp = (d - uRipple.x) / 0.34;
    col += mix(vec3(0.10, 0.85, 0.80), vec3(1.0, 0.62, 0.14), uRipple.z) * uRipple.y * exp(-rp * rp) * cloth;

    // soft shadow of the cube (still part and turning layer), contact plus a longer one away from the key
    vec2 sp = rot(-uYaw) * p;
    float lift = uLift;
    vec2 sb = rot(-uShBRot) * (sp - uShB.xy);
    float sdC = min(sdBox(sp - uShA.xy, uShA.zw * 0.97), sdBox(sb, uShB.zw * 0.97));
    float contact = RS(0.62 + lift * 1.6, -0.22, sdC) * 0.86 / (1.0 + lift * 1.3);
    vec2 off = rot(-uYaw) * (vec2(0.50, -0.62) * (0.9 + lift * 0.8));
    float sdL = min(sdBox(sp - off - uShA.xy, uShA.zw * 1.02), sdBox(rot(-uShBRot) * (sp - off - uShB.xy), uShB.zw * 1.02));
    float longSh = RS(1.9 + lift * 1.5, -0.5, sdL) * 0.52 / (1.0 + lift * 0.9);
    float shade = (1.0 - contact) * (1.0 - longSh);
    // and of the things standing further back
    for (int i = 0; i < 4; i++) {
      vec2 dp = p - uProps[i].xy;
      shade *= 1.0 - uProps[i].w * exp(-dot(dp, dp) / (uProps[i].z * uProps[i].z));
    }
    col *= shade;
    col += amber * uChain * 0.05 * RS(1.4, -0.2, sdC);

    // flashes
    col += vec3(1.0, 0.07, 0.05) * uFlash * 0.5 * exp(-d * d / 48.0) * (0.7 + 0.5 * fab.r);
    col += vec3(1.0, 0.86, 0.60) * uBurst * 0.32 * exp(-d * d / 90.0);

    // solved: six beams in the six face colours sweep the mat with the turning cube
    if (uBeam > 0.002) {
      float ba = atan(p.y, p.x) + uBeamYaw;
      float k = ba / TAU * 6.0;
      float lobe = pow(max(0.0, cos((fract(k) - 0.5) * TAU / 6.0 * 2.4)), 6.0);
      float id = mod(floor(k), 6.0);
      vec3 bc = id < 0.5 ? vec3(1.0, 1.0, 1.0) : id < 1.5 ? vec3(0.82, 0.0, 0.10) : id < 2.5 ? vec3(0.02, 0.24, 0.90)
              : id < 3.5 ? vec3(1.0, 0.83, 0.0) : id < 4.5 ? vec3(1.0, 0.42, 0.0) : vec3(0.0, 0.66, 0.30);
      float reach = smoothstep(1.2, 2.6, d) * exp(-d * d / 130.0);
      col += bc * lobe * reach * uBeam * 0.55 * (0.75 + 0.5 * fab.r);
    }

    // the room falls away into the dark: no far edge
    float far = length(vec2(q.x * 0.82, min(q.y, 0.0) * 1.0 + max(q.y, 0.0) * 0.6));
    col = mix(col, vec3(0.010, 0.014, 0.024), smoothstep(13.0, 44.0, far));

    // vignette round the cube's place on screen
    vec2 sc = gl_FragCoord.xy / uRes;
    vec2 dv = (sc - uCentre) * vec2(uRes.x / min(uRes.x, uRes.y), uRes.y / min(uRes.x, uRes.y));
    float vig = smoothstep(0.34, 1.15, length(dv));
    col *= 1.0 - 0.66 * vig;

    // dither away banding in the dark gradients
    float n = texture2D(uFabric, gl_FragCoord.xy / 128.0).b;
    col += (n - 0.5) / 160.0;
    gl_FragColor = vec4(max(col, 0.0), 1.0);
  }`;

// Background puzzles and bokeh lights: camera-facing quads from one atlas, one draw call.
const DRESS_VERT = /* glsl */`
  attribute vec2 aOff;
  attribute vec4 aTint;
  attribute vec2 aFx;      // x: 1 = additive light, y: twinkle phase
  varying vec2 vUv;
  varying vec4 vTint;
  varying float vAdd;
  uniform float uTime;
  uniform float uPulse;
  void main() {
    vUv = uv;
    float tw = aFx.x * (0.78 + 0.22 * sin(uTime * 0.9 + aFx.y) + uPulse * 0.8);
    vTint = vec4(aTint.rgb, aTint.a * mix(1.0, tw, aFx.x));
    vAdd = aFx.x;
    vec4 mv = viewMatrix * vec4(position, 1.0);
    mv.xy += aOff;
    gl_Position = projectionMatrix * mv;
  }`;
const DRESS_FRAG = /* glsl */`
  precision mediump float;
  uniform sampler2D uMap;
  uniform float uDesat;
  varying vec2 vUv;
  varying vec4 vTint;
  varying float vAdd;
  void main() {
    vec4 t = texture2D(uMap, vUv);
    float a = t.a * vTint.a;
    vec3 c = mix(t.rgb, vec3(dot(t.rgb, vec3(0.3, 0.59, 0.11))), uDesat * (1.0 - vAdd));
    gl_FragColor = vec4(c * vTint.rgb * a, a * (1.0 - vAdd));
  }`;

// ─── the stage ───────────────────────────────────────────────────────────────────────

export async function createStage(canvas, opts = {}) {
  if (!canvas) throw new Error('createStage needs a canvas');
  const maxPR = Math.min(2, opts.maxPixelRatio || 2);
  const useBackdrop = opts.backdrop !== false;

  const renderer = new THREE.WebGLRenderer({
    canvas, antialias: true, alpha: true, premultipliedAlpha: true,
    powerPreference: 'high-performance', stencil: false,
  });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.setClearColor(0x04060a, useBackdrop ? 1 : 0);
  let pixelRatio = Math.min(maxPR, (typeof window !== 'undefined' && window.devicePixelRatio) || 1);
  renderer.setPixelRatio(pixelRatio);

  const scene = new THREE.Scene();
  const thumbScene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(FOV, 1, 1, 200);
  const thumbCam = new THREE.PerspectiveCamera(FOV, 1, 1, 200);

  // ── reflections
  let envRT = null, hdrTexture = null, hdriUsed = 'none';
  const hdriUrl = opts.hdri || new URL('../art/studio_small_08_512.hdr', import.meta.url).href;

  function softCardTexture() {
    return canvasTexture(64, (ctx, w) => {
      const img = ctx.createImageData(w, w);
      for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) {
        const dx = Math.abs((x + 0.5) / w - 0.5) * 2, dy = Math.abs((y + 0.5) / w - 0.5) * 2;
        const fx = 1 - clamp((dx - 0.55) / 0.45, 0, 1), fy = 1 - clamp((dy - 0.55) / 0.45, 0, 1);
        const v = fx * fx * (3 - 2 * fx) * fy * fy * (3 - 2 * fy);
        const i = (y * w + x) * 4;
        img.data[i] = img.data[i + 1] = img.data[i + 2] = 255 * v; img.data[i + 3] = 255;
      }
      ctx.putImageData(img, 0, 0);
    });
  }

  // The reflection studio: the Poly Haven HDRI, dimmed, with its bright floor covered by a
  // dark one (the cube sits on a dark mat), plus WHITE soft boxes and reflector cards placed
  // for the home camera so the stickers get a sheen without a colour cast. Colour comes only
  // from two thin strips (teal, amber) that glint along the rounded edges.
  function envScene() {
    const s = new THREE.Scene();
    const trash = [];
    const add = (geo, mat) => { const m = new THREE.Mesh(geo, mat); trash.push(geo, mat); s.add(m); return m; };
    if (hdrTexture) {
      const dome = add(new THREE.SphereGeometry(50, 48, 24), new THREE.MeshBasicMaterial({ map: hdrTexture, color: new THREE.Color(0.30, 0.30, 0.31), side: THREE.BackSide }));
      dome.rotation.y = 0.9;
    } else {
      add(new THREE.SphereGeometry(50, 16, 8), new THREE.MeshBasicMaterial({ color: 0x0b0c0e, side: THREE.BackSide }));
    }
    add(new THREE.SphereGeometry(40, 32, 12, 0, TAU, Math.PI * 0.53, Math.PI * 0.47), new THREE.MeshBasicMaterial({ color: 0x050608, side: THREE.BackSide }));
    const tex = softCardTexture(); trash.push(tex);
    const card = (azDeg, elDeg, w, h, colour, power) => {
      const az = THREE.MathUtils.degToRad(azDeg) + HOME_AZ, el = THREE.MathUtils.degToRad(elDeg);
      const m = add(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({
        map: tex, color: new THREE.Color(colour).multiplyScalar(power), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      }));
      m.position.set(Math.sin(az) * Math.cos(el) * 10, Math.sin(el) * 10, Math.cos(az) * Math.cos(el) * 10);
      m.lookAt(0, 0, 0);
    };
    // angles are measured from the home camera: 0 = behind the camera, 180 = behind the cube
    card(180, 38, 13, 7, '#ffffff', 0.55);      // big top box, dim: a veil would wash the top face's colours out
    card(180, 46, 12, 1.1, '#ffffff', 5.5);    // a bright strip in it: a crisp streak across each top sticker
    card(150, 62, 7, 7, '#ffffff', 1.1);       // overhead fill
    card(-69, -26, 9, 6, '#ffffff', 1.0);      // low reflector card seen in the front face
    card(69, -26, 10, 7, '#ffffff', 1.1);      // low reflector card seen in the right face
    card(-105, 8, 1.6, 9, '#19e6d2', 8.0);     // teal strip, left
    card(112, 10, 1.6, 9, '#ff8a2a', 7.0);     // amber strip, right
    card(-35, 30, 5, 5, '#ffffff', 5.0);       // key box, front left
    return { s, trash };
  }

  function buildEnv() {
    const pmrem = new THREE.PMREMGenerator(renderer);
    if (envRT) envRT.dispose();
    const { s, trash } = envScene();
    envRT = pmrem.fromScene(s, 0, 0.1, 100);
    trash.forEach((t) => t.dispose());
    pmrem.dispose();
    scene.environment = envRT.texture;
    thumbScene.environment = envRT.texture;
  }

  try {
    hdrTexture = await new Promise((res, rej) => new RGBELoader().load(hdriUrl, res, undefined, rej));
    hdriUsed = hdriUrl;
  } catch (err) {
    hdrTexture = null;
    hdriUsed = 'fallback';
    console.warn('[stage] HDRI did not load, using the built-in studio', err && err.message);
  }
  buildEnv();
  for (const s of [scene, thumbScene]) s.environmentIntensity = ENV_BASE;

  // ── lights: three WHITE directional lights, one for each face the camera sees, so a white
  // sticker is white on every face. They never change with the chain or a wrong answer.
  function makeLights(target) {
    const key = new THREE.DirectionalLight(0xffffff, 2.25);      // top face (and some front)
    key.position.set(-3.2, 7.5, 5.5);
    const fillFront = new THREE.DirectionalLight(0xffffff, 1.35);
    fillFront.position.set(-1.5, 1.6, 8);
    const fillRight = new THREE.DirectionalLight(0xffffff, 2.3);
    fillRight.position.set(8, 2.4, 1.2);
    target.add(key, fillFront, fillRight);
    return { key, fillFront, fillRight };
  }
  makeLights(scene);
  makeLights(thumbScene);

  // ── materials: one for plastic cubes, one for the metal mirror cube. Both carry the stage's
  // own light effects, which are ADDED after lighting and never change a sticker's own colour:
  //   uSeam  light in the black body only (chain amber, wrong-answer red)
  //   uWave  a shell of light running through the cube that brightens each sticker in its own colour
  const fx = {
    uSeam: { value: new THREE.Color(0, 0, 0) },
    uWave: { value: new THREE.Vector4(0, 0, 0, -10) },
    uWaveAmp: { value: 0 },
    uFxTime: { value: 0 },
  };
  // the skin of plastic cubes (shared: a thumbnail swaps the values for its own frame)
  const skinU = {
    uPal: { value: new Float32Array(24) },
    uLook: { value: new THREE.Vector4(1, 1, 0, 0) },     // sticker roughness x, body roughness x, stickerless, glow
    uLook2: { value: new THREE.Vector4(0, 0, 0, 0) },    // sticker metal, body metal, pattern, -
  };
  const mirrorU = {
    uPal: { value: new Float32Array(24) },
    uLook: { value: new THREE.Vector4(1, 1, 0, 0) },
    uLook2: { value: new THREE.Vector4(1, 1, 0, 0) },
  };
  // Each puzzle is ONE mesh: uQ holds every cubie's attitude (a quaternion, its length squared
  // is the cubie's scale) and the vertex shader turns each vertex by its own cubie's.
  function patchMaterial(mat, look, uQ) {
    mat.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, fx, look, { uQ });
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>
          attribute vec3 aMat; attribute vec2 aSkin; attribute float aCubie;
          varying float vRough; varying float vOcc; varying vec3 vGlow; varying vec3 vSk; varying vec3 vSUv;
          uniform vec3 uSeam; uniform vec4 uWave; uniform float uWaveAmp;
          uniform vec4 uQ[${MAX_CUBIES}]; uniform vec3 uPal[8]; uniform vec4 uLook; uniform vec4 uLook2;
          vec4 cq; float cs; float kBody; float kInner;
          vec3 qrot(vec4 q, vec3 v) { return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }`)
        .replace('#include <color_vertex>', `#include <color_vertex>
          kBody = step(0.5, aMat.y);
          kInner = step(1.5, aMat.y) * (1.0 - step(2.5, aMat.y));
          if (aSkin.x < 7.5) {
            int pi = int(aSkin.x + 0.5);
            if (kBody > 0.5 && uLook.z < 0.5) pi = 6;
            if (kInner > 0.5) pi = 7;
            vColor.rgb = uPal[pi];
            if (kBody > 0.5 && uLook.z > 0.5 && pi < 6) vColor.rgb *= 0.62;   // stickerless: darker bevels, so the pieces read
          }`)
        .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
          cq = uQ[int(aCubie + 0.5)]; cs = dot(cq, cq); cq *= inversesqrt(cs);
          objectNormal = qrot(cq, objectNormal);`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          transformed = qrot(cq, transformed) * cs;
          vRough = aMat.x * mix(uLook.x, uLook.y, kBody);
          vOcc = 1.0 - 0.88 * kInner;
          vSk = vec3(1.0 - kBody, aSkin.y, mix(uLook2.x, uLook2.y, kBody));
          vSUv = vec3(uv, aCubie * 1.37 + aSkin.x * 0.61);
          vec3 wp = (modelMatrix * vec4(transformed, 1.0)).xyz;
          float wd = (distance(wp, uWave.xyz) - uWave.w) / 0.85;
          float band = exp(-wd * wd) * uWaveAmp;
          vGlow = uSeam * aMat.z * kBody + (vColor.rgb * 1.15 + 0.22) * band * (1.0 - kBody) + vec3(1.0, 0.78, 0.45) * band * kBody * 0.10;`);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>
          varying float vRough; varying float vOcc; varying vec3 vGlow; varying vec3 vSk; varying vec3 vSUv;
          uniform vec4 uLook; uniform vec4 uLook2; uniform float uFxTime;
          float skHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }`)
        .replace('#include <color_fragment>', `#include <color_fragment>
          vec3 skEmis = vec3(0.0);
          float skRough = 1.0;
          if (vSk.x > 0.5) {
            vec3 face = diffuseColor.rgb;
            float pat = uLook2.z;
            if (pat > 2.5) {
              // neon: a lit panel with a brighter tube round its rim
              float rim = smoothstep(0.66, 0.84, vSk.y);
              vec3 hot = face * face * (3.0 - 2.0 * face);            // more saturated
              skEmis = (hot * 0.62 + mix(hot, vec3(1.0), 0.55) * 0.95 * rim) * uLook.w;
              diffuseColor.rgb = hot * 0.15;
            } else if (pat > 1.5) {
              // galaxy: the face colour falls away to deep space in the middle, with stars
              vec2 p = vSUv.xy * 6.0 + vSUv.z;
              float n = 0.5 + 0.5 * sin(p.x * 1.9 + 2.0 * sin(p.y * 1.3 + vSUv.z)) * cos(p.y * 1.6 - p.x * 0.7);
              float deepK = (1.0 - smoothstep(0.35, 0.95, vSk.y)) * (0.45 + 0.4 * n);
              diffuseColor.rgb = mix(face, vec3(0.035, 0.012, 0.13) + face * 0.22, deepK);
              vec2 sp = vSUv.xy * 30.0 + vSUv.z * 3.1;
              vec2 sg = floor(sp);
              float h = skHash(sg);
              float star = step(0.86, h) * smoothstep(0.34, 0.05, length(fract(sp) - 0.5));
              skEmis = vec3(1.0, 0.95, 0.88) * star * (0.65 + 0.35 * sin(uFxTime * 2.5 + h * 60.0)) * 1.5 + face * uLook.w;
            } else if (pat > 0.5) {
              // carbon: a woven centre under clear coat, the face colour round the rim
              vec2 p = vSUv.xy * 34.0;
              vec2 g = floor(p), f = fract(p);
              float w = step(2.0, mod(g.x + g.y, 4.0));                // twill: diagonal bands
              float fib = mix(f.x, f.y, w);
              float sh = 0.25 + 0.75 * sin(fib * 3.14159);
              float rim = smoothstep(0.76, 0.84, vSk.y);
              vec3 weave = face * mix(0.10, 0.42, sh * (0.55 + 0.45 * w)) + vec3(0.012);
              diffuseColor.rgb = mix(weave, face, rim);
              skRough = mix(0.65, 1.0, rim);
            } else {
              skEmis = face * uLook.w;
            }
          }`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor *= vRough * skRough;')
        .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = vSk.z;')
        .replace('#include <opaque_fragment>', 'outgoingLight = outgoingLight * vOcc + vGlow + skEmis;\n#include <opaque_fragment>');
    };
    mat.customProgramCacheKey = () => 'cc-fx4';
    return mat;
  }
  const brushedTex = makeBrushedTexture();
  brushedTex.anisotropy = 4;
  brushedTex.repeat.set(2, 2);
  const cubeMats = [];
  function makeCubeMaterial(mirror, uQ) {
    const m = mirror
      ? patchMaterial(new THREE.MeshStandardMaterial({
        vertexColors: true, roughness: 0.42, metalness: 1, envMapIntensity: 1.6, color: new THREE.Color(MIRROR_FINISH.gold),
        roughnessMap: brushedTex, bumpMap: brushedTex, bumpScale: 0.2,
      }), mirrorU, uQ)
      : patchMaterial(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, envMapIntensity: 0.88 }), skinU, uQ);
    cubeMats.push(m);
    return m;
  }
  const coreMat = new THREE.MeshStandardMaterial({ color: 0x020203, roughness: 0.9, metalness: 0, envMapIntensity: 0.15 });
  const coreGeo = new RoundedBoxGeometry(1, 1, 1, 1, 0.08);
  const coreBall = new THREE.SphereGeometry(0.5, 14, 10);

  // ── geometry cache (shared by the main cube and thumbnails)
  const specs = {};
  const geoCache = {};
  function getSpec(type) {
    if (!['cube2', 'cube3', 'cube4', 'mirror'].includes(type)) throw new Error('Unknown puzzle type: ' + type);
    return specs[type] || (specs[type] = puzzleSpec(type));
  }
  function getGeometries(type) {
    if (geoCache[type]) return geoCache[type];
    const spec = getSpec(type);
    const solved = createCube(spec.size);
    const geos = solved.cubies.map((c) => buildCubieGeometry(spec, c.home));
    const merged = mergeCubies(geos);
    const corners = geos.map((g) => g.userData.corners);
    geos.forEach((g) => g.dispose());
    return (geoCache[type] = { merged, corners });
  }

  const tmpM = new THREE.Matrix4();
  function setQuatFromState(q, m) {
    tmpM.set(m[0], m[1], m[2], 0, m[3], m[4], m[5], 0, m[6], m[7], m[8], 0, 0, 0, 0, 1);
    q.setFromRotationMatrix(tmpM);
  }

  // A puzzle "rig": group (where the puzzle sits) > inner (which way up the whole puzzle is)
  // > ONE mesh for all the cubies, plus one plain Object3D per cubie ("meshes": never drawn,
  // they carry each cubie's attitude and scale, which sync() hands to the shader).
  function makeRig(type) {
    const spec = getSpec(type);
    const { merged, corners } = getGeometries(type);
    const group = new THREE.Group();
    const inner = new THREE.Group();
    group.add(inner);
    const qArr = new Float32Array(MAX_CUBIES * 4);
    for (let i = 0; i < MAX_CUBIES; i++) qArr[i * 4 + 3] = 1;
    const mat = makeCubeMaterial(spec.mirror, { value: qArr });
    const body = new THREE.Mesh(merged, mat);
    body.frustumCulled = false;
    inner.add(body);
    const meshes = corners.map((c) => { const o = new THREE.Object3D(); o.geometry = { userData: { corners: c } }; inner.add(o); return o; });
    const r = { type, spec, group, inner, meshes, body, mat, qArr };
    body.onBeforeRender = () => syncRig(r);
    // the core: fills the middle so you never see through a turning cube
    let core;
    if (spec.size === 2) { core = new THREE.Mesh(coreBall, coreMat); core.scale.setScalar(1.5); }
    else { core = new THREE.Mesh(coreGeo, coreMat); core.scale.setScalar(spec.size === 4 ? 1.47 : 0.97); }
    inner.add(core);
    r.core = core;
    return r;
  }
  function syncRig(r) {
    const a = r.qArr;
    for (let i = 0; i < r.meshes.length; i++) {
      const m = r.meshes[i], q = m.quaternion, k = Math.sqrt(m.scale.x);
      a[i * 4] = q.x * k; a[i * 4 + 1] = q.y * k; a[i * 4 + 2] = q.z * k; a[i * 4 + 3] = q.w * k;
    }
    r.mat.uniformsNeedUpdate = true;
  }
  function poseRig(rig, state) {
    state.cubies.forEach((c, i) => { setQuatFromState(rig.meshes[i].quaternion, c.m); rig.meshes[i].scale.setScalar(1); });
  }

  const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), v4 = new THREE.Vector3();
  // Bounds of a posed rig in its group's frame (the core is at the origin): box and, once the
  // box is centred in x and z and stood on its lowest point, the furthest reach from the upright axis.
  function rigBounds(r, onlyMeshes) {
    let x0 = 1e9, y0 = 1e9, z0 = 1e9, x1 = -1e9, y1 = -1e9, z1 = -1e9;
    const list = onlyMeshes || r.meshes;
    for (const m of list) {
      const [lo, hi] = m.geometry.userData.corners;
      for (let k = 0; k < 8; k++) {
        v1.set(k & 1 ? hi[0] : lo[0], k & 2 ? hi[1] : lo[1], k & 4 ? hi[2] : lo[2]).applyQuaternion(m.quaternion).applyQuaternion(r.inner.quaternion);
        x0 = Math.min(x0, v1.x); x1 = Math.max(x1, v1.x); y0 = Math.min(y0, v1.y); y1 = Math.max(y1, v1.y); z0 = Math.min(z0, v1.z); z1 = Math.max(z1, v1.z);
      }
    }
    const out = { x0, y0, z0, x1, y1, z1 };
    if (!onlyMeshes) {
      const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
      let r2 = 0;
      for (const m of list) {
        const [lo, hi] = m.geometry.userData.corners;
        for (let k = 0; k < 8; k++) {
          v1.set(k & 1 ? hi[0] : lo[0], k & 2 ? hi[1] : lo[1], k & 4 ? hi[2] : lo[2]).applyQuaternion(m.quaternion).applyQuaternion(r.inner.quaternion);
          r2 = Math.max(r2, (v1.x - cx) * (v1.x - cx) + (v1.z - cz) * (v1.z - cz));
        }
      }
      out.rxz = Math.sqrt(r2);
    }
    return out;
  }

  // ── scene graph: lifter (float, lift, shake) > spinner (spin, tilt, kick) > puzzle
  const lifter = new THREE.Group();
  const spinner = new THREE.Group();
  lifter.add(spinner);
  scene.add(lifter);
  const rigs = {};
  let rig = null;
  let logic = null;          // cube.js state as shown (turns that have landed)
  let logicAhead = null;     // cube.js state including queued turns

  // ── mat
  const fabricTex = makeFabricTexture();
  fabricTex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const floorUniforms = {
    uFabric: { value: fabricTex }, uRes: { value: new THREE.Vector2(1, 1) }, uCentre: { value: new THREE.Vector2(0.5, 0.5) },
    uTime: { value: 0 }, uChain: { value: 0 }, uChainSeg: { value: 0 }, uFlash: { value: 0 }, uBurst: { value: 0 }, uLift: { value: 0 },
    uYaw: { value: 0 }, uMatRot: { value: -HOME_AZ },
    uShA: { value: new THREE.Vector4(0, 0, 1.5, 1.5) }, uShB: { value: new THREE.Vector4(0, 0, 1.5, 1.5) }, uShBRot: { value: 0 },
    uRipple: { value: new THREE.Vector3(0, 0, 0) }, uBeam: { value: 0 }, uBeamYaw: { value: 0 },
    uProps: { value: [new THREE.Vector4(99, 99, 1, 0), new THREE.Vector4(99, 99, 1, 0), new THREE.Vector4(99, 99, 1, 0), new THREE.Vector4(99, 99, 1, 0)] },
    uTimerGlow: { value: new THREE.Vector4(99, 99, 0, 0) }, uTimerCol: { value: new THREE.Color(0.1, 0.9, 0.8) },
    uPoolA: { value: new THREE.Vector4(-12, -12, 1 / 60, 0.5) }, uPoolB: { value: new THREE.Vector4(12, -8, 1 / 60, 0.5) },
    uPulse: { value: 0 },
    uMatCol: { value: new THREE.Vector3(0.045, 0.085, 0.160) }, uInk: { value: new THREE.Vector3(0.055, 0.095, 0.130) },
    uPoolL: { value: new THREE.Vector3(0.0045, 0.123, 0.248) }, uPoolR: { value: new THREE.Vector3(0.1035, 0.064, 0.088) }, uPrint: { value: 0 },
  };
  let floor = null;
  if (useBackdrop) {
    floor = new THREE.Mesh(
      new THREE.PlaneGeometry(400, 400),
      new THREE.ShaderMaterial({ uniforms: floorUniforms, vertexShader: FLOOR_VERT, fragmentShader: FLOOR_FRAG, depthWrite: false, toneMapped: false }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = FLOOR_Y;
    floor.renderOrder = -10;
    floor.frustumCulled = false;
    scene.add(floor);
  }

  // ── glow behind the cube, bloom, sparks, confetti
  const glowTex = makeGlowTexture();
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTex, color: 0xffa21a, blending: THREE.AdditiveBlending, transparent: true, opacity: 0, depthWrite: false,
  }));
  halo.scale.setScalar(11);
  halo.renderOrder = 2; halo.visible = false;
  scene.add(halo);

  const bloomTex = makeBloomTexture();
  const bloom = new THREE.Sprite(new THREE.SpriteMaterial({
    map: bloomTex, color: 0xffffff, blending: THREE.AdditiveBlending, transparent: true, opacity: 0, depthWrite: false,
  }));
  bloom.renderOrder = 3; bloom.visible = false;
  scene.add(bloom);

  // turn streaks: two arcs of light that sweep round with the turning layer
  const streakGeo = new THREE.RingGeometry(0.972, 1.0, 40, 1, 0, Math.PI * 0.42);
  {
    const g2 = new THREE.RingGeometry(0.972, 1.0, 40, 1, Math.PI, Math.PI * 0.42);
    const pos = new Float32Array(streakGeo.attributes.position.array.length * 2);
    pos.set(streakGeo.attributes.position.array, 0); pos.set(g2.attributes.position.array, streakGeo.attributes.position.array.length);
    const n1 = streakGeo.attributes.position.count;
    const idx = Array.from(streakGeo.index.array).concat(Array.from(g2.index.array).map((i) => i + n1));
    const colr = new Float32Array(pos.length);
    for (let i = 0; i < pos.length / 3; i++) {
      const a = Math.atan2(pos[i * 3 + 1], pos[i * 3]);
      const local = ((a + TAU) % Math.PI) / (Math.PI * 0.42);
      const f = Math.pow(clamp(local, 0, 1), 2.0);
      colr[i * 3] = f; colr[i * 3 + 1] = f; colr[i * 3 + 2] = f;
    }
    streakGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    streakGeo.setAttribute('color', new THREE.Float32BufferAttribute(colr, 3));
    streakGeo.deleteAttribute('normal'); streakGeo.deleteAttribute('uv');
    streakGeo.setIndex(idx);
    g2.dispose();
  }
  const streak = new THREE.Mesh(streakGeo, new THREE.MeshBasicMaterial({
    color: 0xffc04a, vertexColors: true, blending: THREE.AdditiveBlending, transparent: true, opacity: 0,
    depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
  }));
  streak.visible = false; streak.renderOrder = 5;
  spinner.add(streak);

  const SPARKS = 220;
  const sparkPos = new Float32Array(SPARKS * 3);
  const sparkCol = new Float32Array(SPARKS * 3);
  const sparkGeo = new THREE.BufferGeometry();
  sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPos, 3));
  sparkGeo.setAttribute('color', new THREE.BufferAttribute(sparkCol, 3));
  const sparkTex = makeSparkTexture();
  const sparks = new THREE.Points(sparkGeo, new THREE.PointsMaterial({
    size: 0.27, map: sparkTex, vertexColors: true, blending: THREE.AdditiveBlending, transparent: true,
    depthWrite: false, sizeAttenuation: true, toneMapped: false,
  }));
  sparks.frustumCulled = false; sparks.visible = false; sparks.renderOrder = 6;
  scene.add(sparks);
  const sparkData = [];
  for (let i = 0; i < SPARKS; i++) sparkData.push({ life: 0, max: 1, v: new THREE.Vector3(), p: new THREE.Vector3(1e4, 0, 0), c: new THREE.Color(), g: 1 });
  let sparkNext = 0, sparksAlive = 0;
  function emitSpark(p, v, colour, life, gravity = 1) {
    const s = sparkData[sparkNext]; sparkNext = (sparkNext + 1) % SPARKS;
    s.p.copy(p); s.v.copy(v); s.c.copy(colour); s.life = s.max = life; s.g = gravity;
    sparks.visible = true;
  }

  const CONFETTI = 170;
  const confettiGeo = new THREE.PlaneGeometry(0.24, 0.14);
  const confetti = new THREE.InstancedMesh(confettiGeo, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, toneMapped: false }), CONFETTI);
  confetti.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  confetti.frustumCulled = false; confetti.visible = false; confetti.renderOrder = 7;
  scene.add(confetti);
  const confData = [];
  const confColours = STICKER_COLOURS.map((c) => new THREE.Color(c));
  const goldFoil = new THREE.Color('#ffd060');
  for (let i = 0; i < CONFETTI; i++) {
    confData.push({ p: new THREE.Vector3(), v: new THREE.Vector3(), e: new THREE.Euler(), w: new THREE.Vector3(), life: 0, s: 1, c: confColours[i % 6], gold: false, rest: false });
    confetti.setColorAt(i, confColours[i % 6]);
  }
  let confettiOn = false, confNext = 0;

  // ── state
  const rnd = seeded(20261223);
  let time = 0;
  let running = false, rafId = 0, lastNow = 0, disposed = false, contextLost = false;
  let active = true, dirty = true, frameNo = 0, framesDrawn = 0, lastTouch = 0, loopMode = 'full';
  let reduced = opts.reducedMotion;
  let mql = null;
  if (reduced === undefined && typeof window !== 'undefined' && window.matchMedia) {
    mql = window.matchMedia('(prefers-reduced-motion: reduce)');
    reduced = mql.matches;
  }
  reduced = !!reduced;
  let reducedForced = opts.reducedMotion !== undefined;
  let cssW = 1, cssH = 1;
  let layoutMode = opts.layout || 'auto';
  let layout = { x: 0.5, y: 0.5, scale: 0.8 };
  let boxW = 100, boxH = 100;
  let chainTarget = 0, chainVis = 0, chainFlicker = 0;
  let camAz = HOME_AZ, camEl = HOME_EL, camZoom = 1, camLift = 0, swayAmp = 1;
  let inspectAnim = null, celebAnim = null, judderAnim = null, celOut = null;
  const queue = [];
  let current = null;
  const kick = new THREE.Vector3(), kickVel = new THREE.Vector3();
  let pop = 0, popVel = 0;
  let turnGlow = 0, burstLevel = 0, flashLevel = 0, emberDebt = 0, ripple = null, pulse = 0;
  let spinRate = 0, spinYaw = 0, spinStop = false;
  const orient = new THREE.Quaternion();       // which way up the whole puzzle is (see turn())
  const lastDir = new THREE.Vector3(0.6, 0.6, 0.6);
  const fitT = { gx: 0, gy: 0, gz: 0, rxz: 2.1213, hy: 3, hx: 1.5, hz: 1.5 };
  const fitC = { ...fitT };
  const api = {};
  let skin = resolveSkin('classic'), mat = resolveMat('studio');
  let hero = false, heroAcc = 0, heroLast = '';
  let resultMode = false, resultK = 0, orientAnim = null, yawK = 0;
  let timerFade = 1, timerFadeTo = 1, timerFits = false;

  // ── skins and mats
  function useSkin(sk, time0) {
    skinU.uPal.value.set(sk.pal);
    skinU.uLook.value.fromArray(sk.look);
    skinU.uLook2.value.set(sk.look2[0], sk.look2[1], sk.look2[2], 0);
    for (const m of cubeMats) if (!m.roughnessMap) m.envMapIntensity = 0.88 * sk.env;
    if (time0) fx.uFxTime.value = 0;
  }
  function mirrorColour(sk, finish) {
    tmpCol.set(MIRROR_FINISH[finish] || MIRROR_FINISH.gold);
    if (sk.mirror) { tmpCol2.set(sk.mirror); tmpCol.lerp(tmpCol2, finish === 'silver' ? 0.55 : 0.85); }
    return tmpCol;
  }
  function setSkin(v) {
    skin = resolveSkin(v);
    useSkin(skin);
    if (rig && rig.spec.mirror) rig.mat.color.copy(mirrorColour(skin, rig.finish));
    skin.colours.forEach((c, i) => confColours[i].set(c));
    touch();
    if (!running) requestRender();
    return skin.id;
  }
  function useMat(m) {
    const U = floorUniforms;
    U.uMatCol.value.fromArray(m.cloth); U.uInk.value.fromArray(m.ink);
    U.uPoolL.value.fromArray(m.poolL); U.uPoolR.value.fromArray(m.poolR); U.uPrint.value = m.print;
  }
  function setMat(v) {
    mat = resolveMat(v);
    useMat(mat);
    touch();
    if (!running) requestRender();
    return mat.id;
  }
  function setHero(on) {
    on = !!on;
    if (on === hero) return;
    hero = on; heroAcc = 0;
    placeDressing();
    touch();
    if (!running) requestRender();
  }

  const qA = new THREE.Quaternion(), qB = new THREE.Quaternion(), qC = new THREE.Quaternion();
  const AX = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)];
  const dummy = new THREE.Object3D();
  const tmpCol = new THREE.Color(), tmpCol2 = new THREE.Color();
  const amber = new THREE.Color(0xffb020), white = new THREE.Color(0xffffff), gold = new THREE.Color(0xffd24a);
  const seamAmber = new THREE.Color(1.0, 0.36, 0.04), seamRed = new THREE.Color(1.0, 0.05, 0.03);

  function touch() { lastTouch = time; dirty = true; }

  // ── layout and camera
  function resolveLayout() {
    const minSide = Math.min(cssW, cssH);
    if (layoutMode === 'auto') {
      layout = cssW < cssH ? { x: 0.5, y: 0.245, scale: 0.80 } : { x: 0.275, y: 0.5, scale: 0.80 };
      boxW = boxH = layout.scale * minSide;
    } else if (layoutMode && layoutMode.rect) {
      const r = layoutMode.rect;
      const left = r.left ?? r.x ?? 0, top = r.top ?? r.y ?? 0;
      layout = {
        x: (left + r.width / 2) / cssW,
        y: (top + r.height / 2) / cssH,
        scale: Math.min(r.width, r.height) / minSide,
      };
      boxW = Math.max(8, r.width); boxH = Math.max(8, r.height);
    } else if (layoutMode && typeof layoutMode === 'object') {
      layout = { x: layoutMode.x ?? 0.5, y: layoutMode.y ?? 0.5, scale: layoutMode.scale ?? 0.8 };
      boxW = boxH = clamp(layout.scale, 0.05, 4) * minSide;
    }
    layout.scale = clamp(layout.scale, 0.05, 4);
  }

  const tanHalf = Math.tan(THREE.MathUtils.degToRad(FOV / 2));
  // Camera distance that fits the puzzle inside the box however it is turned about its upright axis.
  function fitAny(f) {
    const focal = cssH / (2 * tanHalf);
    const el = HOME_EL + 0.03;
    const w = 2 * f.rxz * 1.06, h = f.hy * Math.cos(el) + 2 * f.rxz * Math.sin(el);
    return focal * Math.max(w / boxW, h / boxH) * (FIT_MARGIN + 0.025) + f.rxz * Math.cos(el);
  }
  // Camera distance that fits the puzzle as it stands at rest: its box corners, seen from the
  // home camera (at both ends of the idle sway), must land inside the layout box.
  function fitDistance(f) {
    const focal = cssH / (2 * tanHalf);
    const el = HOME_EL + 0.012, ce = Math.cos(el), se = Math.sin(el);
    let d = 0;
    for (const az of [HOME_AZ - 0.035, HOME_AZ + 0.035]) {
      const sa = Math.sin(az), ca = Math.cos(az);
      for (let k = 0; k < 8; k++) {
        const x = (k & 1 ? 1 : -1) * f.hx, y = (k & 2 ? 0.5 : -0.5) * f.hy, z = (k & 4 ? 1 : -1) * f.hz;
        const px = x * ca - z * sa, py = -x * sa * se + y * ce - z * ca * se, pz = x * sa * ce + y * se + z * ca * ce;
        d = Math.max(d, pz + focal * Math.abs(px) * 1.14 / (boxW / 2), pz + focal * Math.abs(py) * 1.025 / (boxH / 2));   // a turning layer swings a little above the top
      }
    }
    // a layer turning about the upright axis sweeps the puzzle's full circle
    d = Math.max(d, focal * f.rxz * 1.05 / (boxW / 2) + f.rxz * 0.5);
    return d * FIT_MARGIN;
  }

  function updateCamera() {
    const dHome = fitDistance(fitC);
    const dist = (yawK > 0 ? lerp(dHome, Math.max(dHome, fitAny(fitC)), yawK) : dHome) * camZoom;
    const ty = BASE_Y + fitC.hy / 2 + camLift;
    camera.aspect = cssW / cssH;
    camera.position.set(Math.sin(camAz) * Math.cos(camEl) * dist, ty + Math.sin(camEl) * dist, Math.cos(camAz) * Math.cos(camEl) * dist);
    camera.lookAt(0, ty, 0);
    camera.near = Math.max(0.5, dist - 14); camera.far = dist + 220;
    camera.setViewOffset(cssW, cssH, (0.5 - layout.x) * cssW, (0.5 - layout.y) * cssH, cssW, cssH);
    camera.updateMatrixWorld();
    floorUniforms.uCentre.value.set(layout.x, 1 - layout.y);
  }

  // Where a point of the canvas (CSS px) meets a level plane, seen from the HOME camera.
  const homeCam = new THREE.PerspectiveCamera(FOV, 1, 1, 400);
  let homeDist = 20, pxPerUnit = 50;
  function setHomeCam() {
    homeDist = fitDistance(fitT);
    pxPerUnit = (cssH / (2 * tanHalf)) / homeDist;
    const ty = BASE_Y + fitT.hy / 2;
    homeCam.aspect = cssW / cssH;
    homeCam.position.set(Math.sin(HOME_AZ) * Math.cos(HOME_EL) * homeDist, ty + Math.sin(HOME_EL) * homeDist, Math.cos(HOME_AZ) * Math.cos(HOME_EL) * homeDist);
    homeCam.lookAt(0, ty, 0);
    homeCam.setViewOffset(cssW, cssH, (0.5 - layout.x) * cssW, (0.5 - layout.y) * cssH, cssW, cssH);
    homeCam.updateMatrixWorld();
  }
  function planePoint(sx, sy, y, out) {
    out.set((sx / cssW) * 2 - 1, 1 - (sy / cssH) * 2, 0.5).unproject(homeCam).sub(homeCam.position).normalize();
    let t = (y - homeCam.position.y) / Math.min(out.y, -0.02);
    t = Math.min(t, 140);                       // never off to the horizon
    out.multiplyScalar(t).add(homeCam.position);
    out.y = y;
    return out;
  }

  // ── set dressing: soft-focus puzzles, bokeh lights, the timer prop. All placed from the layout.
  const DRESS_QUADS = 12;
  const ATLAS_CELL = 128, ATLAS_COLS = 4;
  const PROP_TYPES = ['cube2', 'cube4', 'mirror', 'cube3'];
  let dress = null, atlasTex = null, atlasCanvas = null;
  const dressPos = new Float32Array(DRESS_QUADS * 4 * 3), dressOff = new Float32Array(DRESS_QUADS * 4 * 2);
  const dressUv = new Float32Array(DRESS_QUADS * 4 * 2), dressTint = new Float32Array(DRESS_QUADS * 4 * 4), dressFx = new Float32Array(DRESS_QUADS * 4 * 2);
  let dressGeo = null;
  const dressUniforms = { uMap: { value: null }, uTime: { value: 0 }, uPulse: { value: 0 }, uDesat: { value: 0 } };

  function buildAtlas() {
    // cells 0..3: the four puzzle types, scrambled, blurred; cell 4: a soft disc of light
    atlasCanvas = document.createElement('canvas');
    atlasCanvas.width = ATLAS_CELL * ATLAS_COLS; atlasCanvas.height = ATLAS_CELL * 2;
    const ctx = atlasCanvas.getContext('2d');
    const tmp = document.createElement('canvas'); tmp.width = tmp.height = 256;
    const tctx = tmp.getContext('2d');
    const small = document.createElement('canvas'); small.width = small.height = 44;
    const sctx = small.getContext('2d');
    PROP_TYPES.forEach((type, i) => {
      const size = sizeOfType(type);
      const moves = scramble(size, 14, makeRng(31 + i * 7));
      tctx.clearRect(0, 0, 256, 256);
      renderThumb(tctx, { type, moves, size: 256, finish: 'gold', skin: 'classic' });
      // blur without ctx.filter (not everywhere): down to 56 px, then back up in soft steps
      sctx.clearRect(0, 0, 44, 44);
      sctx.imageSmoothingEnabled = true; sctx.imageSmoothingQuality = 'high';
      sctx.drawImage(tmp, 0, 0, 44, 44);
      const pad = 10, x = i * ATLAS_CELL + pad, y = pad, s = ATLAS_CELL - pad * 2;
      ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
      ctx.globalAlpha = 1 / 5;
      for (const [ox, oy] of [[0, 0], [2.2, 0], [-2.2, 0], [0, 2.2], [0, -2.2]]) ctx.drawImage(small, x + ox, y + oy, s, s);
      ctx.globalAlpha = 1;
    });
    const cx = ATLAS_CELL / 2, cy = ATLAS_CELL * 1.5, r = ATLAS_CELL / 2 - 4;
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    g.addColorStop(0, 'rgba(255,255,255,0.85)'); g.addColorStop(0.62, 'rgba(255,255,255,0.72)');
    g.addColorStop(0.80, 'rgba(255,255,255,0.95)'); g.addColorStop(0.92, 'rgba(255,255,255,0.25)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g; ctx.fillRect(0, ATLAS_CELL, ATLAS_CELL, ATLAS_CELL);
    atlasTex = new THREE.CanvasTexture(atlasCanvas);
    atlasTex.generateMipmaps = false; atlasTex.minFilter = THREE.LinearFilter;
    dressUniforms.uMap.value = atlasTex;
  }

  let dressCount = 0;
  function dressQuad(pos, size, cell, tint, alpha, add, phase) {
    if (dressCount >= DRESS_QUADS) return;
    const i = dressCount++;
    const u0 = (cell % ATLAS_COLS) / ATLAS_COLS, v1c = 1 - Math.floor(cell / ATLAS_COLS) / 2, du = 1 / ATLAS_COLS, dv = 0.5;
    const corners = [[-0.5, -0.5, 0, 0], [0.5, -0.5, 1, 0], [0.5, 0.5, 1, 1], [-0.5, 0.5, 0, 1]];
    corners.forEach(([ox, oy, uu, vv], k) => {
      const n = i * 4 + k;
      dressPos[n * 3] = pos.x; dressPos[n * 3 + 1] = pos.y; dressPos[n * 3 + 2] = pos.z;
      dressOff[n * 2] = ox * size; dressOff[n * 2 + 1] = oy * size;
      dressUv[n * 2] = u0 + uu * du; dressUv[n * 2 + 1] = v1c - dv + vv * dv;
      dressTint[n * 4] = tint[0]; dressTint[n * 4 + 1] = tint[1]; dressTint[n * 4 + 2] = tint[2]; dressTint[n * 4 + 3] = alpha;
      dressFx[n * 2] = add; dressFx[n * 2 + 1] = phase;
    });
  }

  // timer prop
  const TIMER_W = 256, TIMER_H = 80;
  let timerGroup = null, timerBody = null, timerFace = null, timerTex = null, timerCtx = null, timerBodyMat = null;
  const timer = { text: '0.0', state: 'idle', drawnText: null, drawnState: null, lastDraw: -1e9, pending: false, flash: 0, draws: 0 };
  const TIMER_COLOURS = { idle: '#1f9c88', running: '#36f5d0', solved: '#a8fff0', best: '#ffd24a', penalty: '#ff5a4a' };
  const TIMER_GLOW = { idle: [0.05, 0.42, 0.37, 0.10], running: [0.10, 0.90, 0.78, 0.20], solved: [0.2, 0.95, 0.85, 0.26], best: [1.0, 0.74, 0.20, 0.30], penalty: [1.0, 0.2, 0.15, 0.26] };
  const DISPLAY_LOCAL = new THREE.Vector3(-1.2, 0.72, 0.2);

  function buildTimerProp() {
    const parts = [
      [new RoundedBoxGeometry(5.2, 0.30, 1.9, 2, 0.1).translate(0, 0.15, 0), '#0d1118'],
      [new RoundedBoxGeometry(2.7, 0.86, 0.95, 2, 0.12).rotateX(-0.30).translate(-1.2, 0.60, -0.28), '#141a24'],
      [new RoundedBoxGeometry(1.05, 0.05, 1.3, 1, 0.02).translate(0.95, 0.325, 0.1), '#27344a'],
      [new RoundedBoxGeometry(1.05, 0.05, 1.3, 1, 0.02).translate(2.05, 0.325, 0.1), '#27344a'],
      [new THREE.CylinderGeometry(0.09, 0.09, 0.05, 12).translate(-2.38, 0.325, 0.62), '#ffb020'],
    ];
    timerBodyMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.25, envMapIntensity: 0.7, transparent: true });
    timerBody = new THREE.Mesh(mergeColoured(parts), timerBodyMat);
    const c = document.createElement('canvas'); c.width = TIMER_W; c.height = TIMER_H;
    timerCtx = c.getContext('2d');
    timerTex = new THREE.CanvasTexture(c);
    timerTex.generateMipmaps = false; timerTex.minFilter = THREE.LinearFilter;
    const faceGeo = new THREE.PlaneGeometry(2.36, 0.74);
    faceGeo.rotateX(-0.30); faceGeo.translate(-1.2, 0.60 + 0.14, -0.28 + 0.475 * Math.cos(0.30) + 0.02);
    timerFace = new THREE.Mesh(faceGeo, new THREE.MeshBasicMaterial({ map: timerTex, toneMapped: false, transparent: true }));
    timerGroup = new THREE.Group();
    timerGroup.add(timerBody, timerFace);
    scene.add(timerGroup);
    drawTimer();
  }

  function drawTimer() {
    if (!timerCtx) return;
    const ctx = timerCtx, W = TIMER_W, H = TIMER_H;
    const st = TIMER_COLOURS[timer.state] ? timer.state : 'running';
    ctx.globalCompositeOperation = 'source-over';
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#020807'; ctx.fillRect(0, 0, W, H);
    const text = String(timer.text == null ? '' : timer.text).replace(/[^0-9:.\-]/g, '').slice(-8) || '0.0';
    const dw = 34, dh = 54, gapD = 8, pw = 14;
    let total = 0;
    for (const ch of text) total += (ch === '.' || ch === ':' ? pw : dw + gapD);
    total -= gapD;
    const sc = Math.min(1, (W - 28) / total);
    const y = (H - dh * sc) / 2;
    const lay = (fn) => { let x = (W - total * sc) / 2; for (const ch of text) { fn(ch, x); x += (ch === '.' || ch === ':' ? pw : dw + gapD) * sc; } };
    // unlit segments, as on a real display
    ctx.fillStyle = 'rgba(54,245,208,0.04)';
    lay((ch, x) => { if (SEG[ch] !== undefined) drawSevenSeg(ctx, x, y, dw * sc, dh * sc, 127, 7.5 * sc); });
    ctx.fillStyle = TIMER_COLOURS[st];
    ctx.shadowColor = TIMER_COLOURS[st]; ctx.shadowBlur = 11;
    lay((ch, x) => {
      if (SEG[ch] !== undefined) drawSevenSeg(ctx, x, y, dw * sc, dh * sc, SEG[ch], 7.5 * sc);
      else if (ch === '.') { ctx.beginPath(); ctx.arc(x + pw * sc * 0.3, y + dh * sc - 4 * sc, 4.2 * sc, 0, TAU); ctx.fill(); }
      else if (ch === ':') { for (const k of [0.3, 0.7]) { ctx.beginPath(); ctx.arc(x + pw * sc * 0.4, y + dh * sc * k, 3.8 * sc, 0, TAU); ctx.fill(); } }
    });
    ctx.shadowBlur = 0;
    timerTex.needsUpdate = true;
    timer.drawnText = timer.text; timer.drawnState = timer.state; timer.draws++;
    timer.lastDraw = (typeof performance !== 'undefined' ? performance.now() : Date.now());
    timer.pending = false;
    const g = TIMER_GLOW[st];
    floorUniforms.uTimerCol.value.setRGB(g[0], g[1], g[2]);
    timer.glow = g[3];
  }

  function setTimer(text, state) {
    const alias = { run: 'running', stopped: 'solved', stop: 'solved', done: 'solved', ready: 'idle' };
    const st = alias[state] || state || timer.state;
    // tenths only: the HUD shows the hundredths, and the two can never disagree
    const tx = text == null ? timer.text : String(text).replace(/(\.\d)\d+\s*$/, '$1');
    if (tx === timer.text && st === timer.state) return;
    const stateChanged = st !== timer.state;
    timer.text = tx; timer.state = st;
    if (!timerCtx) return;
    if (stateChanged && (st === 'solved' || st === 'best' || st === 'penalty')) timer.flash = 1;
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (stateChanged || st !== 'running' || now - timer.lastDraw >= 100) { drawTimer(); touch(); if (!running) requestRender(); }
    else timer.pending = true;       // the loop (or the next call) picks it up within 100 ms
  }

  const TEAL = [0.30, 1.0, 0.92], AMBER = [1.0, 0.62, 0.22], PINK = [1.0, 0.42, 0.72], ICE = [0.62, 0.80, 1.0];
  function placeDressing() {
    if (!useBackdrop) return;
    setHomeCam();
    const cx = layout.x * cssW, cy = layout.y * cssH, u = pxPerUnit;
    const portrait = cssW < cssH * 0.9;
    const cubeHalfW = fitT.rxz * u;
    const boxTop = cy - boxH / 2, focalPx = cssH / (2 * tanHalf);
    dressCount = 0;
    const propsU = floorUniforms.uProps.value;
    for (const p of propsU) p.set(99, 99, 1, 0);
    if (dress) dress.visible = !hero;
    dressUniforms.uDesat.value = portrait ? 0.35 : 0.1;
    // soft-focus puzzles of the other types, standing on the mat behind and beside the cube.
    // Never above the top of the layout box: that is where the app's HUD is.
    const others = PROP_TYPES.map((t, i) => [t, i]).filter(([t]) => !rig || t !== rig.type);
    if (portrait && others.length > 2) { const mi = others.findIndex(([t]) => t === 'mirror'); if (mi >= 0) others.splice(mi, 1); }
    // portrait: two only, half off the left and right edges of the screen, in the band beside the cube
    const spots = portrait
      ? [[-0.03 * cssW, boxTop + boxH * 0.30, 4.4, 0.36], [1.03 * cssW, boxTop + boxH * 0.20, 4.9, 0.36]]
      : [[cx - 1.95 * cubeHalfW, cy - 1.0 * cubeHalfW, 4.4, 0.62], [cx + 1.55 * cubeHalfW, cy - 1.42 * cubeHalfW, 4.8, 0.62], [cx - 0.25 * cubeHalfW, cy - 1.62 * cubeHalfW, 4.4, 0.48]];
    if (!hero) spots.forEach(([sx, sy, size, dim], i) => {
      if (i >= others.length) return;
      // two passes: find the spot, see how big the picture is there, keep its top under the box's top edge
      let syc = sy;
      for (let pass = 0; pass < 2; pass++) {
        planePoint(sx, syc, FLOOR_Y + size * 0.40, v2);
        const half = size * 0.5 * focalPx / v2.distanceTo(homeCam.position);
        if (syc - half * 0.82 < boxTop + 6) syc = boxTop + 6 + half * 0.82; else break;
      }
      // keep clear of the hero: at least 5.4 units from the cube's middle
      const dd = Math.hypot(v2.x, v2.z);
      if (dd < 5.4) { v2.x *= 5.4 / dd; v2.z *= 5.4 / dd; }
      propsU[i].set(v2.x, v2.z, size * 0.50, portrait ? 0.4 : 0.62);
      v2.y = FLOOR_Y + size * 0.40;
      dressQuad(v2, size, others[i][1], [0.60 * dim, 0.70 * dim, 0.86 * dim], 0.94, 0, 0);
    });
    // bokeh lights far back: along the top of the picture on a wide screen; on a phone only at
    // the edges of the cube's band (the top of the screen belongs to the HUD)
    const r2 = seeded(77);
    const bt = Math.max(boxTop, 0) / cssH, bh = boxH / cssH;
    const lights = portrait
      ? [[0.05, bt + bh * 0.06, TEAL, 0.55], [0.95, bt + bh * 0.03, AMBER, 0.6], [0.16, bt + bh * 0.02, ICE, 0.3], [0.98, bt + bh * 0.52, PINK, 0.3], [0.02, bt + bh * 0.62, TEAL, 0.3]]
      : [[0.06, 0.05, TEAL, 0.9], [0.19, 0.115, ICE, 0.55], [0.31, 0.03, TEAL, 0.6], [0.70, 0.045, AMBER, 0.75], [0.83, 0.13, PINK, 0.5], [0.95, 0.06, AMBER, 0.9], [0.52, 0.02, ICE, 0.4], [0.02, 0.21, TEAL, 0.5]];
    if (!hero) lights.forEach(([fx2, fy, colr, k], i) => {
      const sizePx = (portrait ? 26 : 46) * (0.7 + k * 0.9);
      planePoint(fx2 * cssW, fy * cssH + (portrait ? sizePx * 0.5 : 0), FLOOR_Y, v2);
      v2.y = FLOOR_Y + 0.6 + r2() * 1.2;
      const dist = v2.distanceTo(homeCam.position);
      const size = sizePx / ((cssH / (2 * tanHalf)) / dist);
      dressQuad(v2, size, 4, colr, (0.10 + k * 0.10) * (portrait ? 0.8 : 1), 1, r2() * TAU);
    });
    for (let i = dressCount; i < DRESS_QUADS; i++) { for (let k = 0; k < 4; k++) { dressOff[(i * 4 + k) * 2] = 0; dressOff[(i * 4 + k) * 2 + 1] = 0; dressTint[(i * 4 + k) * 4 + 3] = 0; } }
    if (dressGeo) for (const n of ['position', 'aOff', 'uv', 'aTint', 'aFx']) dressGeo.attributes[n].needsUpdate = true;
    // far soft boxes: light on the mat at the top corners of the picture
    planePoint(0.10 * cssW, 0.06 * cssH, FLOOR_Y, v2);
    floorUniforms.uPoolA.value.set(v2.x, v2.z, 1 / Math.max(40, v2.lengthSq() * 0.30), portrait ? 0.3 : 0.55);
    planePoint(0.93 * cssW, 0.10 * cssH, FLOOR_Y, v2);
    floorUniforms.uPoolB.value.set(v2.x, v2.z, 1 / Math.max(40, v2.lengthSq() * 0.30), portrait ? 0.3 : 0.55);

    // the timer prop: on a wide screen it stands whole on the mat to the right of the cube,
    // inside the layout box. On a phone, or when there is no clean room for it, it is put away
    // (the HUD's timer is the readout there).
    if (timerGroup) {
      const cubeRight = cx + (fitT.hx * Math.cos(HOME_AZ) + fitT.hz * Math.sin(HOME_AZ)) * u * 1.04;
      const boxRight = Math.min(cx + boxW / 2, cssW - 8), room = boxRight - cubeRight;
      timerFits = !portrait && !hero && room >= 1.8 * u;
      if (timerFits) {
        const s = clamp(room / (5.0 * u), 0.38, 0.95);
        const sx = cubeRight + Math.max(1.45 * s * u, Math.min(room * 0.30, 2.2 * s * u));
        const sy = cy + fitT.hy * 0.10 * u;
        planePoint(sx, sy, FLOOR_Y + DISPLAY_LOCAL.y * s, v2);
        // do not let it stand inside the cube
        const minD = fitT.rxz + 1.45 * s;
        const dd = Math.hypot(v2.x, v2.z);
        if (dd < minD) { v2.x *= minD / dd; v2.z *= minD / dd; }
        const yaw = HOME_AZ + 0.34;
        timerGroup.scale.setScalar(s);
        timerGroup.rotation.set(0, yaw, 0);
        v3.copy(DISPLAY_LOCAL).multiplyScalar(s).applyAxisAngle(AX[1], yaw);
        timerGroup.position.set(v2.x - v3.x, FLOOR_Y, v2.z - v3.z);
        // its shadow, and the glow of the display on the mat in front of it
        timer.shadow = [timerGroup.position.x, timerGroup.position.z, 1.9 * s];
        v3.set(-1.2, 0, 1.5).multiplyScalar(s).applyAxisAngle(AX[1], yaw);
        floorUniforms.uTimerGlow.value.set(timerGroup.position.x + v3.x, timerGroup.position.z + v3.z, 0, 0);
      } else {
        timer.shadow = null;
        floorUniforms.uTimerGlow.value.set(99, 99, 0, 0);
      }
    }
  }

  function resize() {
    if (disposed) return;
    const rect = canvas.getBoundingClientRect ? canvas.getBoundingClientRect() : { width: 0, height: 0 };
    const w = Math.round(rect.width || canvas.clientWidth || (typeof window !== 'undefined' ? window.innerWidth : 300));
    const h = Math.round(rect.height || canvas.clientHeight || (typeof window !== 'undefined' ? window.innerHeight : 300));
    cssW = Math.max(1, w); cssH = Math.max(1, h);
    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(cssW, cssH, false);
    renderer.getDrawingBufferSize(floorUniforms.uRes.value);
    resolveLayout();
    placeDressing();
    updateCamera();
    touch();
    if (!running) requestRender();
  }

  function setLayout(l) {
    layoutMode = l || 'auto';
    resolveLayout();
    placeDressing();
    updateCamera();
    touch();
    if (!running) requestRender();
  }

  // ── puzzle
  function refit(snap) {
    const b = rigBounds(rig);
    fitT.gx = -(b.x0 + b.x1) / 2; fitT.gz = -(b.z0 + b.z1) / 2; fitT.gy = BASE_Y - b.y0;
    fitT.rxz = b.rxz; fitT.hy = b.y1 - b.y0; fitT.hx = (b.x1 - b.x0) / 2; fitT.hz = (b.z1 - b.z0) / 2;
    if (snap) Object.assign(fitC, fitT);
  }
  function applyFit() {
    if (!rig) return;
    rig.group.position.set(fitC.gx, fitC.gy, fitC.gz);
    if (!current) { floorUniforms.uShA.value.set(0, 0, fitC.hx, fitC.hz); floorUniforms.uShB.value.set(0, 0, fitC.hx * 0.5, fitC.hz * 0.5); floorUniforms.uShBRot.value = 0; }
  }

  function finishQueue() {
    if (current) {
      const r = current.resolve; current = null; r();
    }
    while (queue.length) queue.shift().resolve();
    streak.visible = false;
  }

  function endCelebration(now) {
    if (!celebAnim) return;
    const a = celebAnim; celebAnim = null;
    if (!now && a.pose) celOut = { t: 0, ...a.pose, yaw: Math.atan2(Math.sin(a.pose.yaw), Math.cos(a.pose.yaw)) };
    else { celOut = null; }
    if (rig) rig.meshes.forEach((m) => m.scale.setScalar(1));
    fx.uWaveAmp.value = 0; fx.uWave.value.w = -10;
    bloom.visible = false; bloom.material.opacity = 0;
    floorUniforms.uBeam.value = 0;
    if (now) { camZoom = 1; camLift = 0; }
    for (const c of confData) if (c.life > 0.35) c.life = 0.35;
    // the result pose: white up, green front, three faces showing
    if (!a.cancelled) {
      resultMode = true; spinYaw = 0; spinStop = false;
      if (orientAnim) orientAnim.dur = Math.min(orientAnim.dur, orientAnim.t + (now ? 0 : 0.3));
      if (now && !reduced) settleOrient();
    }
    a.resolve();
  }

  function settleOrient() {
    orientAnim = null;
    if (!rig) return;
    orient.identity(); rig.inner.quaternion.identity();
    refit(false);
  }

  function setPuzzle({ type = 'cube3', moves = [], finish = 'gold', skin: sk, mat: mt } = {}) {
    finishQueue();
    if (celebAnim) celebAnim.cancelled = true;
    resultMode = false; resultK = 0; orientAnim = null; yawK = 0;
    timerFade = timerFadeTo = 1; heroAcc = 0;
    if (sk != null) { skin = resolveSkin(sk); useSkin(skin); skin.colours.forEach((c, i) => confColours[i].set(c)); }
    if (mt != null) { mat = resolveMat(mt); useMat(mat); }
    if (judderAnim) { const r = judderAnim.resolve; judderAnim = null; r(); }
    endCelebration(true);
    for (const c of confData) c.life = 0;
    if (rig) spinner.remove(rig.group);
    rig = rigs[type] || (rigs[type] = makeRig(type));
    spinner.add(rig.group);
    if (rig.spec.mirror) { rig.finish = MIRROR_FINISH[finish] ? finish : 'gold'; rig.mat.color.copy(mirrorColour(skin, rig.finish)); }
    logic = createCube(rig.spec.size);
    apply(logic, moves);
    logicAhead = cloneCube(logic);
    orient.identity(); rig.inner.quaternion.identity();
    poseRig(rig, logic);
    refit(true); applyFit();
    kick.set(0, 0, 0); kickVel.set(0, 0, 0); pop = 0; popVel = 0;
    burstLevel = 0; spinRate = 0; spinYaw = 0; spinStop = false; ripple = null;
    lastDir.set(0.6, 0.6, 0.6);
    placeDressing();
    updateCamera();
    touch();
    if (!running) requestRender();
  }

  // ── turns
  function turn(move, o = {}) {
    if (!rig) return Promise.reject(new Error('setPuzzle first'));
    const info = parseMove(move, rig.spec.size);   // throws on a bad move
    apply(logicAhead, move);
    if (resultMode) { resultMode = false; if (orientAnim) settleOrient(); }
    touch();
    return new Promise((resolve) => {
      queue.push({ move, info, ms: o.ms, chain: o.chain, resolve });
      if (!running) requestRender();
    });
  }

  // Is the face with this outward direction (cube.js frame) one the home camera sees?
  function faceShown(axis, sign) {
    v1.copy(AX[axis]).multiplyScalar(sign).applyQuaternion(orient);
    const q = Math.round(spinYaw / (Math.PI / 2));
    if (q) v1.applyAxisAngle(AX[1], q * Math.PI / 2);
    return v1.x > 0.5 || v1.y > 0.5 || v1.z > 0.5;
  }

  function cancelJam() {
    if (judderAnim && judderAnim.meshes) { for (const m of judderAnim.meshes) m.mesh.quaternion.copy(m.q0); judderAnim.meshes = null; }
  }

  function startNext() {
    cancelJam();
    const job = queue.shift();
    const backlog = queue.length;
    const chain = clamp(job.chain ?? chainTarget, 0, 10);
    const base = job.ms ?? lerp(300, 165, chain / 10);
    let dur = base / (1 + backlog * 0.8);
    if (backlog >= 6) dur = Math.min(dur, 45);
    job.dur = Math.max(30, dur) / 1000;
    job.t = 0;
    job.chain = chain;
    job.quick = backlog > 0 || reduced || job.dur < 0.12;
    job.over = job.quick ? 0 : lerp(1.15, 1.75, chain / 10);
    const info = job.info, a = info.axis;
    const side = info.layers[0] >= 0 ? 1 : -1;
    // A face the camera cannot see: turn everything else the other way instead (same result
    // for the puzzle, and the move is in plain view). The whole-cube attitude keeps the books.
    job.flip = !info.whole && info.layers.length < rig.spec.size && !faceShown(a, side);
    job.angle = job.flip ? -info.angle : info.angle;
    job.meshes = []; const still = [];
    logic.cubies.forEach((c, i) => {
      const inLayer = info.layers.includes(c.pos[a]);
      if (inLayer !== job.flip) job.meshes.push({ mesh: rig.meshes[i], q0: rig.meshes[i].quaternion.clone() }); else still.push(rig.meshes[i]);
    });
    job.axis = AX[a];
    job.side = job.flip ? -side : side;
    // which way the turning part faces, in the spinner's frame (for sparks, the wave, the shadow)
    job.dirW = new THREE.Vector3().copy(AX[a]).multiplyScalar(job.side).applyQuaternion(orient).round();
    job.axW = new THREE.Vector3().copy(AX[a]).applyQuaternion(orient).round();
    // shadow boxes (spinner frame): the still part, and the turning part at its start
    const off = rig.group.position;
    job.boxB = rigBounds(rig, job.meshes.map((m) => m.mesh));
    if (still.length) {
      const b = rigBounds(rig, still);
      job.boxA = [(b.x0 + b.x1) / 2 + off.x, (b.z0 + b.z1) / 2 + off.z, (b.x1 - b.x0) / 2, (b.z1 - b.z0) / 2];
    } else job.boxA = null;
    current = job;
    // the cube recoils a touch against the turn
    if (!reduced) kickVel.addScaledVector(job.axW, -Math.sign(job.angle) * 0.9);
    // streak arcs sit round the turning part
    if (chain >= 2 && useBackdrop && !reduced) {
      const b = job.boxB;
      streak.position.set((b.x0 + b.x1) / 2 + off.x, (b.y0 + b.y1) / 2 + off.y, (b.z0 + b.z1) / 2 + off.z);
      streak.quaternion.setFromUnitVectors(AX[2], job.axW);
      streak.scale.setScalar(Math.max(fitC.rxz, 2.1) * 1.12);
      streak.userData.base = streak.quaternion.clone();
      streak.visible = true;
    }
  }

  // shadow of the turning part while it turns
  function turnShadow(job, angle) {
    const off = rig.group.position, b = job.boxB;
    const A = floorUniforms.uShA.value, B = floorUniforms.uShB.value;
    if (job.boxA) A.set(job.boxA[0], job.boxA[1], job.boxA[2], job.boxA[3]); else A.set(0, 0, 0.01, 0.01);
    const ax = job.axW;
    if (Math.abs(ax.y) > 0.5) {
      // turning about the upright axis: the same footprint, turned (about the core)
      const th = angle * Math.sign(ax.y);
      const cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2;
      const c = Math.cos(th), s = Math.sin(th);
      B.set(cx * c + cz * s + off.x, -cx * s + cz * c + off.z, (b.x1 - b.x0) / 2, (b.z1 - b.z0) / 2);
      floorUniforms.uShBRot.value = th;
    } else {
      // turning about a level axis: the footprint keeps its width along the axis and stretches across it
      const alongX = Math.abs(ax.x) > 0.5;
      const h0 = alongX ? b.z0 : b.x0, h1 = alongX ? b.z1 : b.x1;
      const c = Math.cos(angle), s = Math.sin(angle) * (alongX ? Math.sign(ax.x) : -Math.sign(ax.z));
      let lo = 1e9, hi = -1e9;
      for (const hh of [h0, h1]) for (const yy of [b.y0, b.y1]) { const p = hh * c + yy * s; lo = Math.min(lo, p); hi = Math.max(hi, p); }
      if (alongX) B.set((b.x0 + b.x1) / 2 + off.x, (lo + hi) / 2 + off.z, (b.x1 - b.x0) / 2, (hi - lo) / 2);
      else B.set((lo + hi) / 2 + off.x, (b.z0 + b.z1) / 2 + off.z, (hi - lo) / 2, (b.z1 - b.z0) / 2);
      floorUniforms.uShBRot.value = 0;
    }
  }

  function landTurn(job) {
    apply(logic, job.move);
    if (job.flip) { qA.setFromAxisAngle(job.axis, -job.info.angle); orient.multiply(qA).normalize(); rig.inner.quaternion.copy(orient); }
    logic.cubies.forEach((c, i) => setQuatFromState(rig.meshes[i].quaternion, c.m));
    refit(false);
    const sgn = Math.sign(job.angle);
    if (!reduced) {
      kickVel.addScaledVector(job.axW, sgn * (job.quick ? 0.8 : 1.9 + job.chain * 0.12));
      popVel += job.quick ? 0.2 : 0.42 + job.chain * 0.04;
    }
    turnGlow = Math.max(turnGlow, 0.5 + job.chain * 0.05);
    ripple = { t: 0, dur: job.quick ? 0.22 : 0.36, k: job.chain / 10, strength: (job.quick ? 0.16 : 0.24) + job.chain * 0.02, r0: 1.6, r1: 5.2 };
    if (job.chain >= 8) pulse = Math.max(pulse, 0.5);
    streak.visible = false;
    lastDir.copy(job.dirW);
    if (job.chain >= 5 && useBackdrop && !reduced) emitTurnSparks(job);
    current = null;
    floorUniforms.uShBRot.value = 0;
    job.resolve();
  }

  function emitTurnSparks(job) {
    const n = Math.round(4 + (job.chain - 4) * 1.6);
    const sgn = Math.sign(job.angle);
    const a = job.axW;
    const ua = Math.abs(a.x) > 0.5 ? AX[1] : AX[0], va = v4.crossVectors(a, ua);
    for (let i = 0; i < n; i++) {
      const ang = rnd() * TAU;
      const r = EDGE * 0.72;
      v1.set(0, 0, 0).addScaledVector(ua, Math.cos(ang) * r).addScaledVector(va, Math.sin(ang) * r)
        .addScaledVector(job.dirW, (EDGE / 2) * (0.45 + rnd() * 0.5));
      // tangent in the direction of the turn, plus a little outward: a streak thrown off the edge
      v2.set(0, 0, 0).addScaledVector(ua, -Math.sin(ang) * sgn).addScaledVector(va, Math.cos(ang) * sgn);
      v3.copy(v1).normalize();
      v2.multiplyScalar(3.4 + rnd() * 2.6).addScaledVector(v3, 1.0 + rnd() * 1.4);
      v2.y += 0.8 + rnd() * 1.2;
      v1.applyQuaternion(spinner.quaternion).add(lifter.position); v1.y += fitC.hy / 2 - EDGE / 2;
      v2.applyQuaternion(spinner.quaternion);
      tmpCol.copy(amber).lerp(white, rnd() * 0.5).multiplyScalar(0.8 + job.chain * 0.05);
      emitSpark(v1, v2, tmpCol, 0.22 + rnd() * 0.2, 0.8);
    }
  }

  // ── flourishes
  function judder(move) {
    touch();
    return new Promise((resolve) => {
      if (judderAnim) { cancelJam(); judderAnim.resolve(); }
      const a = { t: 0, dur: reduced ? 0.3 : 0.4, resolve, seed: rnd() * 10, meshes: null };
      // the jammed turn: pick the layer that would have turned (or one in plain view)
      if (rig && !current && !queue.length && !celebAnim && !reduced) {
        let axis = -1, side = 1, sign = 1;
        try {
          if (typeof move === 'string') {
            const info = parseMove(move, rig.spec.size);
            if (!info.whole) { axis = info.axis; side = info.layers[0] >= 0 ? 1 : -1; sign = Math.sign(info.angle) || 1; if (!faceShown(axis, side)) { side = -side; sign = -sign; } }
          }
        } catch (_) { /* fall through to a random one */ }
        if (axis < 0) {
          const shown = [];
          for (const [, ax, sg] of FACE_DEFS) if (faceShown(ax, sg)) shown.push([ax, sg]);
          const pick = shown[Math.floor(rnd() * shown.length)] || [1, 1];
          axis = pick[0]; side = pick[1]; sign = rnd() < 0.5 ? -1 : 1;
        }
        const max = rig.spec.size - 1;
        a.meshes = [];
        logic.cubies.forEach((c, i) => { if (c.pos[axis] === side * max) a.meshes.push({ mesh: rig.meshes[i], q0: rig.meshes[i].quaternion.clone() }); });
        a.axis = AX[axis]; a.angle = sign * 0.21;
      }
      judderAnim = a;
      if (!running) requestRender();
    });
  }

  function celebrate(o = {}) {
    touch();
    return new Promise((resolve) => {
      if (celebAnim) endCelebration(true);
      celOut = null;
      const best = !!(o && o.best);
      const a = { t: 0, dur: reduced ? 1.2 : best ? 2.9 : 2.5, resolve, best, fired: 0, bloomAt: -1, pose: null, d: null, yawBase: 0 };
      // light starts where the last turn landed
      a.origin = new THREE.Vector3().copy(lastDir).multiplyScalar(1.7);
      a.origin.y += BASE_Y + fitT.hy / 2;            // spinner frame
      if (rig) {
        a.d = rig.meshes.map((m) => {
          const [lo, hi] = m.geometry.userData.corners;
          v1.set((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2).applyQuaternion(m.quaternion).applyQuaternion(orient).add(rig.group.position);
          return v1.distanceTo(a.origin);
        });
      }
      celebAnim = a;
      timerFadeTo = 0;
      // while it turns as a trophy the cube is also brought upright (white up, green front)
      if (rig && !reduced) orientAnim = { t: 0, dur: a.dur - 0.7, from: rig.inner.quaternion.clone() };
      if (!running) requestRender();
    });
  }

  function skipCelebration() {
    if (!celebAnim) return;
    touch();
    endCelebration(false);
    if (!running) requestRender();
  }

  // confetti cannons: two points low at the left and right of the layout box, firing up in a V
  function fireConfetti(count, goldShare, power = 1) {
    confettiOn = true; confetti.visible = true;
    setHomeCam();
    const cx = layout.x * cssW, cy = layout.y * cssH;
    const halfW = Math.min(boxW / 2, fitT.rxz * pxPerUnit * 1.9), halfH = Math.min(boxH / 2, (fitT.hy + fitT.rxz) * 0.5 * pxPerUnit * 1.15);
    const apex = clamp((halfH * 2.5) / pxPerUnit, 4.6, 10.5) * power;
    const vy = Math.sqrt(2 * 9.5 * apex) * 1.3;
    for (let k = 0; k < count; k++) {
      const c = confData[confNext]; confNext = (confNext + 1) % CONFETTI;
      const left = k % 2 === 0;
      planePoint(cx + (left ? -1 : 1) * halfW * 0.96, cy + halfH * 0.86, FLOOR_Y + 0.1, v1);
      c.p.copy(v1);
      // aim: up, leaning in over the cube, with a spread
      v2.set(-v1.x, 0, -v1.z).normalize();
      const lean = 0.05 + rnd() * 0.30, sp = 0.62 + rnd() * 0.5;
      c.v.set(v2.x * vy * lean + (rnd() - 0.5) * 3.4, vy * sp, v2.z * vy * lean + (rnd() - 0.5) * 3.4);
      c.e.set(rnd() * TAU, rnd() * TAU, rnd() * TAU);
      c.w.set((rnd() - 0.5) * 16, (rnd() - 0.5) * 16, (rnd() - 0.5) * 16);
      c.life = 2.0 + rnd() * 1.1; c.s = (1.0 + rnd() * 0.9) * clamp(26 / pxPerUnit, 1, 1.9); c.rest = false;
      c.gold = rnd() < goldShare; c.c = c.gold ? goldFoil : confColours[Math.floor(rnd() * 6)];
      c.delay = rnd() * 0.12;
    }
    // muzzle sparks
    for (let i = 0; i < 26; i++) {
      const left = i % 2 === 0;
      planePoint(cx + (left ? -1 : 1) * halfW * 0.96, cy + halfH * 0.86, FLOOR_Y + 0.1, v1);
      v2.set((rnd() - 0.5) * 3, 4 + rnd() * 7, (rnd() - 0.5) * 3);
      tmpCol.copy(gold).lerp(white, rnd() * 0.6);
      emitSpark(v1, v2, tmpCol, 0.3 + rnd() * 0.4, 0.6);
    }
  }

  function inspect(ms = 3000) {
    touch();
    return new Promise((resolve) => {
      if (inspectAnim) inspectAnim.resolve();
      inspectAnim = { t: 0, dur: Math.max(0.2, ms / 1000), resolve };
      if (!running) requestRender();
    });
  }

  function setChain(level) {
    const next = clamp(Number(level) || 0, 0, 10);
    if (next < chainTarget && chainTarget >= 3 && next === 0 && !reduced) chainFlicker = 0.15;   // the light snaps off with a flicker
    chainTarget = next;
    touch();
    if (!running) requestRender();
  }

  function setReducedMotion(on) {
    reduced = !!on; reducedForced = true;
    if (reduced) { for (const c of confData) c.life = 0; for (const s of sparkData) s.life = 0; swayAmp = 0; kick.set(0, 0, 0); kickVel.set(0, 0, 0); pop = 0; popVel = 0; }
    touch();
    if (!running) requestRender();
  }

  function setSpin(dps) {
    const r = THREE.MathUtils.degToRad(Number(dps) || 0);
    if (r === 0 && spinRate !== 0) spinStop = true;
    else if (r !== 0) spinStop = false;
    spinRate = r;
    touch();
    if (!running) requestRender();
  }

  // ── the clock
  function tick(dt) {
    time += dt;
    const still = reduced;

    // chain energy eases towards its target
    chainVis += (chainTarget - chainVis) * Math.min(1, dt * 7);
    if (Math.abs(chainTarget - chainVis) < 0.004) chainVis = chainTarget;
    const ch = chainVis / 10;
    chainFlicker = Math.max(0, chainFlicker - dt);

    // the timer prop's display: at most ten redraws a second
    if (timer.pending && timerCtx) {
      const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
      if (now - timer.lastDraw >= 100) drawTimer();
    }
    timer.flash = Math.max(0, timer.flash - dt * 2.2);
    if (timerGroup) {
      timerFade += clamp(timerFadeTo - timerFade, -dt / 0.3, dt / 0.3);
      const on = timerFits && timerFade > 0.01;
      timerGroup.visible = on;
      timerBodyMat.opacity = timerFace.material.opacity = timerFade;
      const pu = floorUniforms.uProps.value[3];
      if (on && timer.shadow) pu.set(timer.shadow[0], timer.shadow[1], timer.shadow[2], 0.6 * timerFade); else pu.set(99, 99, 1, 0);
    }
    fx.uFxTime.value = still ? 0 : time;

    // first-run hero: the cube makes a slow turn by itself every 1.6 s
    if (hero && rig && !still && !celebAnim) {
      heroAcc += dt;
      if (heroAcc >= 1.6 && !current && !queue.length) {
        heroAcc = 0;
        const faces = ['U', 'R', 'F'].filter((f) => f !== heroLast);
        heroLast = faces[Math.floor(rnd() * faces.length)];
        turn(heroLast + (rnd() < 0.5 ? "'" : ''), { ms: 620, chain: 0 }).catch(() => {});
      }
    }

    // bringing the whole cube upright (during the celebration)
    if (orientAnim && rig) {
      const o = orientAnim;
      o.t += dt;
      if (o.t >= o.dur) settleOrient();
      else { qA.identity(); rig.inner.quaternion.copy(o.from).slerp(qA, easeInOutCubic(sat(o.t / o.dur))); }
    }
    resultK = clamp(resultK + (resultMode ? dt : -dt) / 0.4, 0, 1);
    // the camera eases back while the cube is turned as a whole, so it stays inside its box
    {
      const want = still ? 0 : inspectAnim || celebAnim || celOut || (spinRate !== 0 && !resultMode) || spinStop ? 1 : resultMode ? 0.2 : 0;
      yawK += clamp(want - yawK, -dt / 0.5, dt / 0.35);
    }

    // fit: follow the puzzle's real outline (the mirror cube changes shape as it is solved)
    {
      const k = Math.min(1, dt * 7);
      for (const key of Object.keys(fitT)) { fitC[key] += (fitT[key] - fitC[key]) * k; if (Math.abs(fitT[key] - fitC[key]) < 1e-4) fitC[key] = fitT[key]; }
      applyFit();
    }

    // idle sway of the camera (reflections crawl, the background shifts), fading out when asleep
    const asleep = !still && time - lastTouch > 45;
    swayAmp += ((still || asleep ? 0 : 1) - swayAmp) * Math.min(1, dt * 2.5);
    if (swayAmp < 0.003) swayAmp = 0;
    let az = HOME_AZ + 0.035 * swayAmp * Math.sin(time * TAU / 7);
    let el = HOME_EL + 0.012 * swayAmp * Math.sin(time * TAU / 9.3 + 1);
    let zoom = 1, lift = 0;
    // result on a wide screen: the trophy sits a little smaller (it would crowd the panel)
    if (resultK > 0 && cssW > cssH && boxH > cssH * 0.5) zoom *= 1 + 0.2 * easeInOutSine(resultK);
    let yaw = 0, tiltCam = 0, tiltX = 0, tiltZ = 0, offX = 0;
    let liftY = still ? 0 : 0.010 * swayAmp * (1 + Math.sin(time * 1.15));
    let scale = 1 + pop * 0.035;

    // inspection: the cube is turned once right round while the camera drifts and looks down
    // on it a little more, so three faces are in view all the way
    if (inspectAnim) {
      const a = inspectAnim;
      a.t += dt;
      const t = clamp(a.t / a.dur, 0, 1);
      if (!still) {
        const e = easeInOutSine(t);
        // dwell on the corner-on views (three faces) and hurry through the square-on ones
        const y0 = TAU * e;
        const yw = y0 + 0.2 * (Math.sin(4 * (y0 - HOME_AZ)) + Math.sin(4 * HOME_AZ));
        yaw += yw;
        // and look down more whenever a face does come square-on to the camera
        const sq = 0.5 + 0.5 * Math.cos(4 * (yw - HOME_AZ));
        el += (0.10 + 0.13 * sq) * Math.sin(Math.PI * t);
        az += 0.22 * Math.sin(TAU * t) * Math.sin(Math.PI * t);
        tiltCam += 0.10 * Math.sin(Math.PI * t) * Math.sin(TAU * e + 0.6);
      }
      if (t >= 1) { inspectAnim = null; a.resolve(); }
    }

    // turns
    let budget = dt;
    let guard = 0;
    while (budget > 0 && guard++ < 64) {
      if (!current) { if (!queue.length || celebAnim) break; startNext(); }
      const job = current;
      const step = Math.min(budget, job.dur - job.t);
      job.t += step; budget -= step;
      const t = clamp(job.t / job.dur, 0, 1);
      let f;
      if (job.over > 0) {
        // wind up a few degrees the wrong way, then swing through and overshoot
        const wa = 0.14, wk = 0.045;
        f = t < wa ? -wk * Math.sin((t / wa) * Math.PI / 2) : -wk + (1 + wk) * easeOutBack(Math.pow((t - wa) / (1 - wa), 1.5), job.over);
      } else f = easeInOutCubic(t);
      qA.setFromAxisAngle(job.axis, job.angle * f);
      for (const m of job.meshes) m.mesh.quaternion.multiplyQuaternions(qA, m.q0);
      turnShadow(job, job.angle * f);
      if (streak.visible) {
        qB.setFromAxisAngle(AX[2], job.angle * f + 0.6);
        streak.quaternion.copy(streak.userData.base).multiply(qB);
        streak.material.opacity = Math.sin(Math.PI * clamp(t * 1.15, 0, 1)) * clamp((job.chain - 1) / 6, 0.15, 1) * 0.9;
      }
      if (job.t >= job.dur - 1e-6) landTurn(job);
    }

    // springs: recoil and a tiny pop on landing
    let rem = dt;
    while (rem > 0) {
      const h = Math.min(rem, 1 / 120); rem -= h;
      kickVel.addScaledVector(kick, -260 * h).multiplyScalar(Math.max(0, 1 - 15 * h));
      kick.addScaledVector(kickVel, h);
      popVel += (-420 * pop - 22 * popVel) * h;
      pop += popVel * h;
    }

    // turntable spin (result screen)
    if (resultMode) spinYaw = 0;
    else if (spinRate !== 0 && !still) spinYaw += spinRate * dt * swayAmp;
    else if (spinStop || (still && spinYaw !== 0)) {
      const target = Math.round(spinYaw / (Math.PI / 2)) * (Math.PI / 2);
      spinYaw += (target - spinYaw) * Math.min(1, dt * 6);
      if (Math.abs(target - spinYaw) < 0.002) { spinYaw = target; spinStop = false; }
    }
    yaw += spinYaw;
    // result: a gentle sway that never passes face-on
    if (resultK > 0 && !still) yaw += 0.175 * easeInOutSine(resultK) * Math.sin(time * TAU / 6);

    // ── the solved moment: the colour wave
    burstLevel = Math.max(0, burstLevel - dt * 1.6);
    let beam = 0, waveAmp = 0, waveR = -10, bloomOn = false;
    if (celebAnim) {
      const a = celebAnim;
      a.t += dt;
      const t = a.t;
      const T0 = 0.42;                              // the trophy turn starts here
      const endSpin = a.dur - 0.55;
      const pose = { lift: 0, yaw: 0, tilt: 0, scale: 1, zoom: 1 };
      // 1. the click: a tiny punch-in
      if (!still) pose.zoom -= 0.035 * bump(t / 0.16);
      // 2. the wave: a shell of light runs through the cube, each cubie pops as it passes
      const waves = a.best ? [[0.06, 1.0], [0.62, 1.25], [1.25, 1.0]] : [[0.06, 1.0], [1.05, 0.55]];
      for (const [w0, amp] of waves) {
        const wt = (t - w0) / 0.44;
        if (wt > 0 && wt < 1.25) {
          waveR = -0.6 + wt * 6.6; waveAmp = amp * (wt < 1 ? 1 : 1 - (wt - 1) / 0.25) * (still ? 0.7 : 1);
          if (a.d && !still) rig.meshes.forEach((m, i) => m.scale.setScalar(1 + 0.075 * amp * bump((waveR - a.d[i] + 0.5) / 2.2)));
        }
      }
      if (waveAmp === 0 && a.d) rig.meshes.forEach((m) => m.scale.setScalar(1));
      // 3. the trophy turn: rise, one slow full turn (two for a best) tilted towards the camera
      const up = easeOutCubic(sat((t - T0) / 0.5));
      const down = easeOutBounce(sat((t - endSpin) / 0.5));
      const spinT = sat((t - T0) / (endSpin + 0.12 - T0));
      if (!still) {
        pose.lift = 0.95 * up * (1 - down);
        pose.yaw = TAU * (a.best ? 2 : 1) * easeInOutCubic(spinT);
        pose.tilt = 0.20 * Math.sin(Math.PI * spinT);
        pose.scale = 1 + 0.05 * Math.sin(Math.PI * sat((t - T0) / 0.7));
        pose.zoom += 0.13 * Math.sin(Math.PI * sat((t - T0 + 0.1) / (a.dur - T0 - 0.05)));
      }
      beam = sat((t - (still ? 0.15 : T0)) / 0.3) * (1 - sat((t - (a.dur - 0.75)) / 0.6)) * (a.best ? 1.25 : 1);
      // bloom and ring of light as it lifts
      if (a.bloomAt < 0 && t >= (still ? 0.15 : T0)) {
        a.bloomAt = t; burstLevel = 1;
        ripple = { t: 0, dur: 0.6, k: 1, strength: 0.75, r0: 1.4, r1: 8.5 };
        pulse = 1;
      }
      if (a.bloomAt >= 0) {
        const bt = sat((t - a.bloomAt) / 0.75);
        if (bt < 1) {
          bloomOn = true;
          const sz = Math.min(boxW, boxH) / pxPerUnit;
          bloom.scale.setScalar(sz * lerp(0.5, a.best ? 1.7 : 1.45, easeOutCubic(bt)));
          bloom.material.opacity = (1 - bt) * (1 - bt) * 0.9;
        }
        if (a.best && t > 1.25 && t < 1.25 + 0.6) {
          const b2 = (t - 1.25) / 0.6;
          bloomOn = true;
          bloom.scale.setScalar((Math.min(boxW, boxH) / pxPerUnit) * lerp(0.5, 1.5, easeOutCubic(b2)));
          bloom.material.opacity = (1 - b2) * (1 - b2) * 0.7;
        }
      }
      // confetti cannons
      if (!still && useBackdrop) {
        if (a.fired === 0 && t >= T0 + 0.06) { a.fired = 1; fireConfetti(a.best ? 110 : 84, a.best ? 0.5 : 0.18); }
        if (a.best && a.fired === 1 && t >= 1.3) { a.fired = 2; fireConfetti(60, 0.85, 1.08); ripple = { t: 0, dur: 0.6, k: 1, strength: 0.6, r0: 1.4, r1: 8.5 }; pulse = 1; burstLevel = Math.max(burstLevel, 0.7); }
        // a best: a fountain of gold sparks off the top of the turning cube
        if (a.best && t > T0 + 0.1 && t < endSpin) {
          emberDebt += dt * 70;
          while (emberDebt >= 1) {
            emberDebt -= 1;
            const ang = rnd() * TAU;
            v1.set(Math.cos(ang) * 0.5, BASE_Y + fitC.hy + pose.lift, Math.sin(ang) * 0.5);
            v2.set(Math.cos(ang) * (1.2 + rnd() * 2.2), 3.5 + rnd() * 3.5, Math.sin(ang) * (1.2 + rnd() * 2.2));
            tmpCol.copy(gold).lerp(white, rnd() * 0.5);
            emitSpark(v1, v2, tmpCol, 0.5 + rnd() * 0.5, 0.9);
          }
        }
      }
      a.pose = pose;
      lift += pose.lift; yaw += pose.yaw; tiltCam += pose.tilt; scale *= pose.scale; zoom *= pose.zoom;
      a.yawBase = pose.yaw;
      if (t >= a.dur) endCelebration(true);
    } else if (celOut) {
      // cut short: settle from wherever it was
      const o = celOut;
      o.t += dt;
      const k = 1 - easeOutCubic(sat(o.t / 0.3));
      lift += o.lift * k; yaw += o.yaw * k; tiltCam += o.tilt * k; scale *= 1 + (o.scale - 1) * k; zoom *= 1 + (o.zoom - 1) * k;
      if (o.t >= 0.3) celOut = null;
    }
    bloom.visible = bloomOn;
    if (!bloomOn) bloom.material.opacity = 0;
    fx.uWaveAmp.value = waveAmp;

    // wrong answer: the jammed turn
    flashLevel = 0;
    if (judderAnim) {
      const a = judderAnim;
      a.t += dt;
      const t = clamp(a.t / a.dur, 0, 1);
      if (!still) {
        // three quick shakes side to side
        offX = Math.sin(t * TAU * 3) * 0.12 * Math.pow(1 - t, 1.3);
        tiltZ += Math.sin(t * TAU * 3 + 0.8) * 0.03 * Math.pow(1 - t, 1.3);
      }
      if (a.meshes) {
        // out fast, hit the stop, snap back with one small bounce
        const tt = a.t;
        let g;
        if (tt < 0.11) g = easeOutCubic(tt / 0.11);
        else if (tt < 0.15) g = 1 - 0.06 * Math.sin((tt - 0.11) / 0.04 * Math.PI);
        else { const b = sat((tt - 0.15) / 0.2); g = (1 - easeOutCubic(b)) * Math.cos(b * Math.PI * 1.5) ; }
        qA.setFromAxisAngle(a.axis, a.angle * g);
        for (const m of a.meshes) m.mesh.quaternion.multiplyQuaternions(qA, m.q0);
      }
      flashLevel = Math.pow(1 - t, 1.2);
      if (t >= 1) { cancelJam(); judderAnim = null; flashLevel = 0; a.resolve(); }
    }

    // put the cube where all that says
    lifter.position.set(offX, liftY + lift, 0);
    lifter.scale.setScalar(scale);
    qA.setFromAxisAngle(AX[1], yaw);
    spinner.quaternion.copy(qA);
    if (tiltX || tiltZ) { qB.setFromAxisAngle(AX[0], tiltX); qC.setFromAxisAngle(AX[2], tiltZ); spinner.quaternion.multiply(qB).multiply(qC); }
    if (tiltCam) {
      // lean towards the camera: about the level axis that runs across the picture
      v1.set(Math.cos(HOME_AZ), 0, -Math.sin(HOME_AZ));
      qB.setFromAxisAngle(v1, tiltCam);
      spinner.quaternion.premultiply(qB);
    }
    const kl = kick.length();
    if (kl > 1e-5) {
      v1.copy(kick).multiplyScalar(1 / kl);
      qA.setFromAxisAngle(v1, kl * 0.05);
      spinner.quaternion.multiply(qA);
    }
    camAz = az; camEl = el; camZoom = zoom; camLift = lift * 0.92;

    // energy: light in the seams, a glow behind, never on the stickers
    turnGlow = Math.max(0, turnGlow - dt * 3.2);
    pulse = Math.max(0, pulse - dt * 2.4);
    // seam light only from chain 5, and gentle: the body stays black, the mat carries the heat
    const quiet = hero ? 0 : 1 - resultK;
    let seamK = ch >= 0.5 ? (Math.pow((ch - 0.4) / 0.6, 1.2) * (0.85 + 0.15 * Math.sin(time * 5)) * 1.2 + turnGlow * ch * 0.5) * quiet : 0;
    if (chainFlicker > 0) seamK = (Math.sin(chainFlicker * 140) > 0 ? 0.3 : 0.03) * quiet;
    fx.uSeam.value.copy(seamAmber).multiplyScalar(seamK);
    if (flashLevel > 0) fx.uSeam.value.lerp(tmpCol.copy(seamRed).multiplyScalar(1.6), sat(flashLevel * 1.5));
    v1.copy(celebAnim ? celebAnim.origin : lastDir).applyQuaternion(spinner.quaternion).add(lifter.position);
    fx.uWave.value.set(v1.x, v1.y, v1.z, waveR);
    const haloOp = clamp((Math.pow(ch, 0.9) * 0.55 + turnGlow * 0.10 * (0.3 + ch)) * quiet + burstLevel * 0.45, 0, 1);
    halo.visible = haloOp > 0.004;
    if (halo.visible) {
      halo.material.opacity = haloOp;
      halo.material.color.setRGB(1.0, lerp(0.30, 0.46, ch) + burstLevel * 0.3, lerp(0.02, 0.09, ch) + burstLevel * 0.25);
      halo.scale.setScalar((7.6 + ch * 2.2 + turnGlow * 0.8 + burstLevel * 3) * (fitC.rxz / 2.12));
      v1.copy(camera.position).normalize();
      halo.position.set(lifter.position.x, lifter.position.y + fitC.hy / 2 - EDGE / 2, 0).addScaledVector(v1, -3.4);
    }
    if (bloomOn) {
      v1.copy(camera.position).normalize();
      bloom.position.set(0, BASE_Y + fitC.hy / 2 + lift, 0).addScaledVector(v1, -3.0);
    }

    // mat
    const U = floorUniforms;
    U.uTime.value = time;
    U.uChain.value = ch;
    U.uChainSeg.value = chainFlicker > 0 ? 0 : chainVis;
    U.uFlash.value = flashLevel;
    U.uBurst.value = burstLevel;
    U.uLift.value = lift + liftY;
    U.uYaw.value = yaw;
    U.uBeam.value = beam;
    U.uBeamYaw.value = yaw;
    U.uPulse.value = pulse * 0.5;
    U.uTimerGlow.value.z = (timer.glow || 0) * (1 + timer.flash * 1.5);
    dressUniforms.uTime.value = still ? 0 : time;
    dressUniforms.uPulse.value = pulse * 0.5;
    if (ripple) {
      ripple.t += dt;
      const t = sat(ripple.t / ripple.dur);
      U.uRipple.value.set(lerp(ripple.r0, ripple.r1, easeOutCubic(t)), ripple.strength * (1 - t) * (1 - t), ripple.k);
      if (t >= 1) { ripple = null; U.uRipple.value.set(0, 0, 0); }
    }

    // embers drift up from the gauge ring once the chain is properly going
    if (useBackdrop && ch >= 0.55 && dt > 0 && !still && !celebAnim) {
      emberDebt += dt * (ch - 0.4) * 30;
      while (emberDebt >= 1) {
        emberDebt -= 1;
        const ang = rnd() * TAU, r = 3.3 + rnd() * 0.5;
        v1.set(Math.cos(ang) * r, FLOOR_Y + 0.05 + rnd() * 0.2, Math.sin(ang) * r);
        v2.set((rnd() - 0.5) * 0.4, 0.8 + rnd() * 1.3, (rnd() - 0.5) * 0.4);
        tmpCol.setRGB(1.0, 0.42 + rnd() * 0.3, 0.05 + rnd() * 0.15).multiplyScalar(0.55 + ch * 0.5);
        emitSpark(v1, v2, tmpCol, 0.8 + rnd() * 0.6, -0.1);
      }
    }
    updateSparks(dt);
    updateConfetti(dt);
    updateCamera();
  }

  function updateSparks(dt) {
    if (!sparks.visible) return;
    sparksAlive = 0;
    for (let i = 0; i < SPARKS; i++) {
      const s = sparkData[i];
      if (s.life > 0) {
        s.life -= dt;
        s.v.y -= 7.5 * s.g * dt;
        s.v.multiplyScalar(Math.max(0, 1 - 1.6 * dt));
        s.p.addScaledVector(s.v, dt);
        const k = Math.max(0, s.life / s.max);
        const f = k * k;
        sparkPos[i * 3] = s.p.x; sparkPos[i * 3 + 1] = s.p.y; sparkPos[i * 3 + 2] = s.p.z;
        sparkCol[i * 3] = s.c.r * f; sparkCol[i * 3 + 1] = s.c.g * f; sparkCol[i * 3 + 2] = s.c.b * f;
        if (s.life > 0) sparksAlive++;
      } else {
        sparkCol[i * 3] = sparkCol[i * 3 + 1] = sparkCol[i * 3 + 2] = 0;
        sparkPos[i * 3] = 1e4;
      }
    }
    sparkGeo.attributes.position.needsUpdate = true;
    sparkGeo.attributes.color.needsUpdate = true;
    if (!sparksAlive) sparks.visible = false;
  }

  function updateConfetti(dt) {
    if (!confettiOn) return;
    let alive = 0;
    const floorY = FLOOR_Y + 0.03;
    for (let i = 0; i < CONFETTI; i++) {
      const c = confData[i];
      if (c.life <= 0) { dummy.position.set(0, -500, 0); dummy.scale.setScalar(0); dummy.updateMatrix(); confetti.setMatrixAt(i, dummy.matrix); continue; }
      alive++;
      if (c.delay > 0) { c.delay -= dt; dummy.position.set(0, -500, 0); dummy.scale.setScalar(0); dummy.updateMatrix(); confetti.setMatrixAt(i, dummy.matrix); continue; }
      c.life -= dt;
      if (!c.rest) {
        c.v.y -= 9.5 * dt;
        const drag = Math.max(0, 1 - 1.5 * dt);
        c.v.x *= drag; c.v.z *= drag; c.v.y *= Math.max(0, 1 - 0.9 * dt);
        if (c.v.y < -2.8) c.v.y = -2.8;                        // paper flutters down
        c.p.addScaledVector(c.v, dt);
        c.p.x += Math.sin(time * 5 + i) * 0.5 * dt;
        c.e.x += c.w.x * dt; c.e.y += c.w.y * dt; c.e.z += c.w.z * dt;
        if (c.p.y <= floorY) { c.p.y = floorY + (i % 7) * 0.002; c.rest = true; c.e.set(-Math.PI / 2, 0, c.e.z); c.life = Math.min(c.life, 0.8); }
      }
      const fade = clamp(c.life / 0.4, 0, 1);
      dummy.position.copy(c.p); dummy.rotation.copy(c.e); dummy.scale.setScalar(c.s * fade); dummy.updateMatrix();
      confetti.setMatrixAt(i, dummy.matrix);
      const facing = Math.abs(Math.cos(c.e.x) * Math.cos(c.e.y));
      // gold foil sparkles as it tumbles
      const shade = c.rest ? 0.75 : c.gold ? 0.55 + 0.9 * Math.pow(facing, 3) : 0.55 + 0.45 * facing;
      tmpCol.copy(c.c).multiplyScalar(shade);
      confetti.setColorAt(i, tmpCol);
    }
    confetti.instanceMatrix.needsUpdate = true;
    if (confetti.instanceColor) confetti.instanceColor.needsUpdate = true;
    if (!alive) { confettiOn = false; confetti.visible = false; }
  }

  // ── drawing
  let renderQueued = false;
  function draw() {
    if (disposed || contextLost) return;
    renderer.render(scene, camera);
    framesDrawn++;
    dirty = false;
  }
  function renderOnce() { tick(0); draw(); }
  function requestRender() {
    dirty = true;
    if (renderQueued || disposed || !active) return;
    renderQueued = true;
    Promise.resolve().then(() => { renderQueued = false; if (!running && !disposed && active) { tick(0); draw(); } });
  }

  // is anything actually moving? (decides how often the loop draws)
  function busyDrawing() {
    return !!(current || queue.length || celebAnim || celOut || judderAnim || inspectAnim || sparks.visible || confettiOn || ripple
      || orientAnim || (hero && !reduced) || (resultK > 0 && resultK < 1) || timerFade !== timerFadeTo || (yawK > 0 && yawK < 1)
      || chainVis !== chainTarget || chainVis > 0 || chainFlicker > 0 || turnGlow > 0 || burstLevel > 0 || pulse > 0 || timer.flash > 0
      || Math.abs(pop) > 1e-3 || kick.lengthSq() > 1e-6 || spinStop || fitC.rxz !== fitT.rxz || fitC.gy !== fitT.gy);
  }

  // adaptive pixel ratio: if the phone cannot keep up, draw fewer pixels rather than drop frames
  const adaptive = opts.adaptive !== false;
  let slowFrames = 0, frameCount = 0, frameSum = 0;
  function watchFrame(ms) {
    if (!adaptive) return;
    frameCount++; frameSum += ms;
    if (frameCount >= 45) {
      const avg = frameSum / frameCount; frameCount = 0; frameSum = 0;
      if (avg > 24) slowFrames++; else slowFrames = Math.max(0, slowFrames - 1);
      if (slowFrames >= 2 && pixelRatio > 1) {
        slowFrames = 0;
        pixelRatio = Math.max(1, pixelRatio - 0.25);
        resize();
      }
    }
  }

  let idleAcc = 0, wasRunning = false;
  function frame(now) {
    if (!running) return;
    rafId = requestAnimationFrame(frame);
    const raw = now - lastNow; lastNow = now;
    const dt = clamp(raw, 0, 100) / 1000;
    frameNo++;
    if (busyDrawing()) {
      loopMode = 'full';
      if (raw > 0 && raw < 250) watchFrame(raw);
      if (idleAcc) { tick(idleAcc); idleAcc = 0; }
      tick(dt); draw();
      return;
    }
    // nothing is moving but the slow sway: half rate. Reduced motion or asleep: only when asked.
    const swaying = swayAmp > 0 || (!reduced && time - lastTouch <= 45) || ((spinRate !== 0 || resultMode) && !reduced);
    idleAcc += dt;
    if (swaying) {
      loopMode = 'idle';
      if (frameNo % 2 === 0 || dirty) { tick(idleAcc); idleAcc = 0; draw(); }
    } else {
      loopMode = 'asleep';
      if (dirty) { tick(Math.min(idleAcc, 0.05)); idleAcc = 0; draw(); } else { time += dt; idleAcc = 0; }
    }
  }
  function start() {
    if (!active) { wasRunning = true; return; }      // remembered: the loop starts when setActive(true) comes
    if (running || disposed) return;
    running = true; lastNow = performance.now();
    touch();
    rafId = requestAnimationFrame(frame);
  }
  function stop() {
    wasRunning = false;
    running = false;
    if (rafId) cancelAnimationFrame(rafId);
    rafId = 0;
  }
  function setActive(on) {
    on = !!on;
    if (on === active) return;
    if (!on) { const w = running; stop(); wasRunning = w; active = false; }
    else { active = true; touch(); if (wasRunning) start(); else requestRender(); }
  }

  function debugStep(ms = 16, drawIt = true) {
    let rem = Math.max(0, ms) / 1000;
    while (rem > 1e-9) { const h = Math.min(rem, 1 / 60); tick(h); rem -= h; }
    if (ms <= 0) tick(0);
    if (drawIt) draw();
  }

  // ── thumbnails (drawn in a corner of the main canvas, then copied out)
  let thumbCanvas = null, thumbCtx = null;
  const thumbRigs = {};
  const tmpSize = new THREE.Vector2();
  const savedSeam = new THREE.Color();
  // Draw one puzzle into a 2D canvas context (top-left `size` square), see-through background.
  function renderThumb(ctx2d, { type = 'cube3', moves = [], size = 160, finish = 'gold', el = HOME_EL, shadow = false, skin: sk, mat: mt } = {}) {
    const spec = getSpec(type);
    const tr = thumbRigs[type] || (thumbRigs[type] = makeRig(type));
    const st = apply(createCube(spec.size), moves);
    poseRig(tr, st);
    // fit: bounding sphere of the puzzle as it stands (the mirror cube is jagged when scrambled)
    const b = rigBounds(tr);
    v2.set((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, (b.z0 + b.z1) / 2);
    let rad = 0;
    for (const m of tr.meshes) {
      const [lo, hi] = m.geometry.userData.corners;
      for (let k = 0; k < 8; k++) {
        v1.set(k & 1 ? hi[0] : lo[0], k & 2 ? hi[1] : lo[1], k & 4 ? hi[2] : lo[2]).applyQuaternion(m.quaternion);
        rad = Math.max(rad, v1.distanceTo(v2));
      }
    }
    tr.group.position.copy(v2).multiplyScalar(-1);
    thumbScene.add(tr.group);
    let dist = rad * (mt != null ? 1.25 : 0.93) / Math.sin(THREE.MathUtils.degToRad(FOV / 2));
    const az = HOME_AZ;
    el = clamp(Number(el) || HOME_EL, 0.05, 1.4);
    if (spec.mirror) {
      // the mirror cube is a jagged thing: fit its real outline (not a sphere round it) and look
      // down a little more, so its steps read at shelf size
      el = clamp(el + 0.10, 0.05, 1.4);
      const ce = Math.cos(el), se = Math.sin(el), sa = Math.sin(az), ca = Math.cos(az), f = 1 / tanHalf / 0.90;
      let d = 0;
      for (const m of tr.meshes) {
        const [lo, hi] = m.geometry.userData.corners;
        for (let k = 0; k < 8; k++) {
          v1.set(k & 1 ? hi[0] : lo[0], k & 2 ? hi[1] : lo[1], k & 4 ? hi[2] : lo[2]).applyQuaternion(m.quaternion).sub(v2);
          const px = v1.x * ca - v1.z * sa, py = -v1.x * sa * se + v1.y * ce - v1.z * ca * se, pz = v1.x * sa * ce + v1.y * se + v1.z * ca * ce;
          d = Math.max(d, pz + f * Math.abs(px), pz + f * Math.abs(py));
        }
      }
      dist = Math.min(dist, d);
    }
    thumbCam.position.set(Math.sin(az) * Math.cos(el) * dist, Math.sin(el) * dist, Math.cos(az) * Math.cos(el) * dist);
    thumbCam.lookAt(0, 0, 0);
    thumbCam.near = Math.max(0.5, dist - 8); thumbCam.far = dist + 8;
    thumbCam.updateProjectionMatrix();

    // the stage's live light effects stay out of thumbnails
    savedSeam.copy(fx.uSeam.value); const savedAmp = fx.uWaveAmp.value;
    fx.uSeam.value.setRGB(0, 0, 0); fx.uWaveAmp.value = 0;
    const tsk = sk != null ? resolveSkin(sk) : skin;
    useSkin(tsk);
    const savedTime = fx.uFxTime.value; fx.uFxTime.value = 0;
    if (spec.mirror) tr.mat.color.copy(mirrorColour(tsk, finish));

    renderer.getDrawingBufferSize(tmpSize);
    let restoreSize = false;
    if (tmpSize.x < size || tmpSize.y < size) {
      restoreSize = true;
      renderer.setPixelRatio(1);
      renderer.setSize(Math.max(size, cssW), Math.max(size, cssH), false);
      renderer.getDrawingBufferSize(tmpSize);
    }
    const pr = renderer.getPixelRatio();
    renderer.setViewport(0, 0, size / pr, size / pr);
    renderer.setScissor(0, 0, size / pr, size / pr);
    renderer.setScissorTest(true);
    renderer.setClearColor(0x000000, 0);
    renderer.clear();
    renderer.render(thumbScene, thumbCam);
    thumbScene.remove(tr.group);

    if (mt != null) {
      // standing on a round patch of a mat (for the Cube Bag's mat tiles)
      const m = resolveMat(mt);
      const px = size / (2 * tanHalf * dist);                      // pixels per unit at the puzzle
      const cyM = size * 0.5 + (b.y1 - b.y0) / 2 * Math.cos(el) * px, rx = Math.min(size * 0.49, rad * 1.6 * px), ry = rx * Math.sin(el);
      const css = (c, k) => `rgb(${c.map((x) => Math.round(clamp(x * k, 0, 1) * 255)).join(',')})`;
      ctx2d.save();
      ctx2d.translate(size / 2, Math.min(cyM, size - ry - 1)); ctx2d.scale(1, ry / rx);
      const g = ctx2d.createRadialGradient(0, 0, 0, 0, 0, rx);
      g.addColorStop(0, css(m.cloth, 2.6)); g.addColorStop(0.7, css(m.cloth, 1.7)); g.addColorStop(1, css(m.cloth, 1.0));
      ctx2d.fillStyle = g; ctx2d.beginPath(); ctx2d.arc(0, 0, rx, 0, TAU); ctx2d.fill();
      ctx2d.strokeStyle = css(m.accentRGB, 0.9); ctx2d.lineWidth = Math.max(1.5, size * 0.016);
      ctx2d.beginPath(); ctx2d.arc(0, 0, rx * 0.86, 0, TAU); ctx2d.stroke();
      ctx2d.globalAlpha = 0.45; ctx2d.lineWidth = Math.max(1, size * 0.008);
      ctx2d.beginPath(); ctx2d.arc(0, 0, rx * 0.96, 0, TAU); ctx2d.stroke();
      ctx2d.globalAlpha = 0.55; ctx2d.fillStyle = 'rgba(0,0,0,0.6)';
      ctx2d.beginPath(); ctx2d.arc(0, 0, rx * 0.52, 0, TAU); ctx2d.fill();
      ctx2d.restore();
    }
    if (shadow) {
      // a soft contact shadow under the puzzle, baked in
      const cy = size * (0.5 + 0.5 * ((b.y1 - b.y0) / 2 * Math.cos(el)) / (rad * 0.93)) + size * 0.035;
      const rx = size * 0.36, ry = size * 0.085;
      const g = ctx2d.createRadialGradient(size / 2, cy, 0, size / 2, cy, rx);
      g.addColorStop(0, 'rgba(0,0,0,0.60)'); g.addColorStop(0.55, 'rgba(0,0,0,0.30)'); g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx2d.save(); ctx2d.translate(0, cy); ctx2d.scale(1, ry / rx); ctx2d.translate(0, -cy);
      ctx2d.fillStyle = g; ctx2d.fillRect(0, cy - rx, size, rx * 2); ctx2d.restore();
    }
    ctx2d.drawImage(canvas, 0, tmpSize.y - size, size, size, 0, 0, size, size);

    fx.uSeam.value.copy(savedSeam); fx.uWaveAmp.value = savedAmp;
    useSkin(skin); fx.uFxTime.value = savedTime;
    renderer.setScissorTest(false);
    renderer.setClearColor(0x04060a, useBackdrop ? 1 : 0);
    if (restoreSize) { renderer.setPixelRatio(pixelRatio); renderer.setSize(cssW, cssH, false); }
    renderer.setViewport(0, 0, cssW, cssH);
  }

  function thumbnail(o = {}) {
    if (disposed || contextLost) return '';
    const size = clamp(Math.round(o.size || 160), 16, 1024);
    if (!thumbCanvas) { thumbCanvas = document.createElement('canvas'); thumbCtx = thumbCanvas.getContext('2d'); }
    if (thumbCanvas.width !== size) { thumbCanvas.width = size; thumbCanvas.height = size; }
    thumbCtx.clearRect(0, 0, size, size);
    renderThumb(thumbCtx, { ...o, size });
    const url = thumbCanvas.toDataURL('image/png');
    // put the real picture back (once, however many thumbnails were made in this task)
    if (!renderQueued && active) {
      renderQueued = true;
      Promise.resolve().then(() => { renderQueued = false; if (!disposed && active) { if (!running) tick(0); draw(); } });
    }
    return url;
  }

  // ── set dressing objects (after thumbnails exist: the atlas is made of them)
  if (useBackdrop) {
    resizeEarly();
    buildAtlas();
    dressGeo = new THREE.BufferGeometry();
    dressGeo.setAttribute('position', new THREE.BufferAttribute(dressPos, 3));
    dressGeo.setAttribute('aOff', new THREE.BufferAttribute(dressOff, 2));
    dressGeo.setAttribute('uv', new THREE.BufferAttribute(dressUv, 2));
    dressGeo.setAttribute('aTint', new THREE.BufferAttribute(dressTint, 4));
    dressGeo.setAttribute('aFx', new THREE.BufferAttribute(dressFx, 2));
    const idx = [];
    for (let i = 0; i < DRESS_QUADS; i++) idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
    dressGeo.setIndex(idx);
    dress = new THREE.Mesh(dressGeo, new THREE.ShaderMaterial({
      uniforms: dressUniforms, vertexShader: DRESS_VERT, fragmentShader: DRESS_FRAG, transparent: true, depthWrite: false, toneMapped: false,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
    }));
    dress.frustumCulled = false; dress.renderOrder = -5;
    scene.add(dress);
    buildTimerProp();
  }
  function resizeEarly() {
    const rect = canvas.getBoundingClientRect ? canvas.getBoundingClientRect() : { width: 0, height: 0 };
    cssW = Math.max(1, Math.round(rect.width || canvas.clientWidth || 300));
    cssH = Math.max(1, Math.round(rect.height || canvas.clientHeight || 300));
    renderer.setSize(cssW, cssH, false);
  }

  // ── context loss
  function onLost(e) {
    e.preventDefault();
    contextLost = true;
    if (api.onContextChange) try { api.onContextChange(true); } catch (_) { /* app's problem */ }
  }
  function onRestored() {
    contextLost = false;
    try {
      envRT = null;           // its GPU copy went with the old context
      buildEnv();
      if (atlasTex) atlasTex.needsUpdate = true;
      if (timerTex) timerTex.needsUpdate = true;
      resize();
      tick(0);
      draw();
    } catch (err) { console.warn('[stage] could not rebuild after context loss', err); }
    if (api.onContextChange) try { api.onContextChange(false); } catch (_) { /* app's problem */ }
  }
  canvas.addEventListener('webglcontextlost', onLost, false);
  canvas.addEventListener('webglcontextrestored', onRestored, false);
  const onWinResize = () => resize();
  if (typeof window !== 'undefined') window.addEventListener('resize', onWinResize);
  const onMotionPref = (e) => { if (!reducedForced) { reduced = !!e.matches; touch(); if (!running) requestRender(); } };
  if (mql) { if (mql.addEventListener) mql.addEventListener('change', onMotionPref); else if (mql.addListener) mql.addListener(onMotionPref); }

  function dispose() {
    if (disposed) return;
    stop();
    finishQueue();
    for (const a of [celebAnim, judderAnim, inspectAnim]) if (a) a.resolve();
    celebAnim = judderAnim = inspectAnim = null;
    disposed = true;
    canvas.removeEventListener('webglcontextlost', onLost, false);
    canvas.removeEventListener('webglcontextrestored', onRestored, false);
    if (typeof window !== 'undefined') window.removeEventListener('resize', onWinResize);
    if (mql) { if (mql.removeEventListener) mql.removeEventListener('change', onMotionPref); else if (mql.removeListener) mql.removeListener(onMotionPref); }
    for (const t of Object.keys(geoCache)) geoCache[t].merged.dispose();
    for (const m of [...cubeMats, coreMat, halo.material, bloom.material, streak.material, sparks.material, confetti.material]) m.dispose();
    for (const t of [brushedTex, fabricTex, glowTex, bloomTex, sparkTex, atlasTex, timerTex]) if (t) t.dispose();
    coreGeo.dispose(); coreBall.dispose(); streakGeo.dispose(); sparkGeo.dispose(); confettiGeo.dispose(); confetti.dispose();
    if (floor) { floor.geometry.dispose(); floor.material.dispose(); }
    if (dress) { dressGeo.dispose(); dress.material.dispose(); }
    if (timerBody) { timerBody.geometry.dispose(); timerBodyMat.dispose(); timerFace.geometry.dispose(); timerFace.material.dispose(); }
    if (envRT) envRT.dispose();
    if (hdrTexture) hdrTexture.dispose();
    renderer.dispose();
  }

  // TEST HOOK: where every sticker's centre is on the canvas
  function debugStickers() {
    if (!rig) return [];
    const out = [];
    const max = rig.spec.size - 1;
    scene.updateMatrixWorld(true);
    logic.cubies.forEach((c, i) => {
      const m = rig.meshes[i];
      const [lo, hi] = m.geometry.userData.corners;
      for (const [letter, a, sg] of FACE_DEFS) {
        if (c.home[a] !== sg * max) continue;
        v1.set((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2);
        v1.setComponent(a, sg > 0 ? hi[a] : lo[a]);
        v1.applyMatrix4(m.matrixWorld);
        v2.copy(AX[a]).multiplyScalar(sg).transformDirection(m.matrixWorld);
        v3.copy(camera.position).sub(v1).normalize();
        const facing = v2.dot(v3);
        v1.project(camera);
        const side = Math.abs(v2.y) > 0.7 ? (v2.y > 0 ? 'top' : 'bottom') : Math.abs(v2.x) > Math.abs(v2.z) ? (v2.x > 0 ? 'right' : 'left') : (v2.z > 0 ? 'front' : 'back');
        out.push({ face: letter, colour: skin.colours[FACE_LETTERS.indexOf(letter)], x: (v1.x + 1) / 2 * cssW, y: (1 - v1.y) / 2 * cssH, facing, side });
      }
    });
    return out;
  }

  // TEST HOOK: the puzzle's outline on the canvas (CSS px), from the corners of every cubie
  function debugBounds() {
    if (!rig) return null;
    scene.updateMatrixWorld(true);
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (const m of rig.meshes) {
      const [lo, hi] = m.geometry.userData.corners;
      for (let k = 0; k < 8; k++) {
        v1.set(k & 1 ? hi[0] : lo[0], k & 2 ? hi[1] : lo[1], k & 4 ? hi[2] : lo[2]).applyMatrix4(m.matrixWorld).project(camera);
        const x = (v1.x + 1) / 2 * cssW, y = (1 - v1.y) / 2 * cssH;
        x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
      }
    }
    return { left: x0, top: y0, right: x1, bottom: y1, width: x1 - x0, height: y1 - y0 };
  }

  Object.assign(api, {
    setPuzzle, turn, judder, celebrate, skipCelebration, inspect, setChain, setLayout, resize,
    setTimer, setReducedMotion, setActive, setSpin, setSkin, setMat, setHero,
    skins: () => ((REWARDS && REWARDS.skins) || []).map((x) => x.id), mats: () => ((REWARDS && REWARDS.mats) || []).map((x) => x.id),
    start, stop, renderOnce, thumbnail, dispose, debugStep, debugStickers, debugBounds,
    state: () => (logicAhead ? cloneCube(logicAhead) : null),
    isSolved: () => !!logicAhead && cubeIsSolved(logicAhead),
    busy: () => !!(current || queue.length || celebAnim || judderAnim),
    debugInfo: () => ({
      type: rig ? rig.type : null, queue: queue.length + (current ? 1 : 0), chain: chainTarget, time,
      drawCalls: renderer.info.render.calls, triangles: renderer.info.render.triangles,
      pixelRatio, contextLost, layout: { ...layout }, hdri: hdriUsed, running,
      canvas: [cssW, cssH], active, mode: running ? loopMode : 'stopped', reducedMotion: reduced, frames: framesDrawn,
      box: { left: layout.x * cssW - boxW / 2, top: layout.y * cssH - boxH / 2, width: boxW, height: boxH },
      timer: { text: timer.text, state: timer.state, drawn: timer.drawnText, draws: timer.draws },
      skin: skin.id, mat: mat.id, hero, result: resultMode, timerShown: !!(timerGroup && timerGroup.visible),
      pose: rig ? rig.meshes.map((m) => [m.quaternion.x, m.quaternion.y, m.quaternion.z, m.quaternion.w].map((v) => Math.round(v * 1000)).join(',')).join(';') + '|' + [orient.x, orient.y, orient.z, orient.w].map((v) => Math.round(v * 1000)).join(',') : '',
    }),
    onContextChange: null,
    renderer, // for the curious; the app should not need it
  });

  useSkin(skin); useMat(mat);
  resize();
  setPuzzle({ type: 'cube3', moves: [] });
  tick(0);
  draw();
  if (opts.autoStart !== false) start();
  return api;
}
