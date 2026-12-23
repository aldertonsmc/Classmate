// cube.js: pure speed cube logic (no three.js, runs in Node and in the browser).
//
// Coordinates: x to the right (R face), y up (U face), z towards the viewer (F face).
// Cubie positions use DOUBLED whole numbers so that even sizes stay whole:
//   size 2 -> -1, 1      size 3 -> -2, 0, 2      size 4 -> -3, -1, 1, 3
// A cubie is { home:[x,y,z], pos:[x,y,z], m:[9 whole numbers] } where m is the
// row-major 3x3 rotation matrix taking the cubie from its home attitude to its
// current one (pos = m * home always holds).
//
// Moves: face letter U D L R F B, optional "w" (wide: the outer TWO layers,
// only meaningful for size 4 and up), optional "'" (anticlockwise) or "2".
//   "R"  "U'"  "F2"  "Rw"  "Uw'"  "Fw2"
// Also understood (handy for tests, never produced by scramble()):
//   slices M E S (size 3: the middle layer, following L, D, F) and whole-cube turns x y z.

export const FACES = ['U', 'D', 'L', 'R', 'F', 'B'];

// face -> axis index and sign of its outward normal
const FACE_AXIS = { R: [0, 1], L: [0, -1], U: [1, 1], D: [1, -1], F: [2, 1], B: [2, -1] };

/** Seeded random number generator (mulberry32). Returns a function giving 0 <= n < 1. */
export function makeRng(seed) {
  let a = (Number(seed) >>> 0) || 0x9e3779b9;
  return function rng() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const moveCache = new Map();

/**
 * Describe a move for a cube of the given size.
 * Returns { move, face, axis (0 x, 1 y, 2 z), layers (doubled coordinates on that axis),
 *   quarters (signed number of right-handed quarter turns about the +axis: R is -1, L is +1),
 *   angle (radians, = quarters * PI / 2), wide, whole (true for x y z) }.
 */
export function parseMove(move, size) {
  const key = size + ':' + move;
  let info = moveCache.get(key);
  if (info) return info;
  const mt = /^([UDLRFBMESxyz])(w?)(['2]?)$/.exec(move);
  if (!mt) throw new Error('Bad move: ' + move);
  const [, letter, w, suffix] = mt;
  const max = size - 1;
  let axis, sign, layers, whole = false;
  if (FACE_AXIS[letter]) {
    [axis, sign] = FACE_AXIS[letter];
    layers = [sign * max];
    if (w && size > 2) layers.push(sign * (max - 2));
  } else if ('MES'.includes(letter)) {
    if (w) throw new Error('Bad move: ' + move);
    [axis, sign] = FACE_AXIS[{ M: 'L', E: 'D', S: 'F' }[letter]];
    layers = [];
    for (let c = -max + 2; c <= max - 2; c += 2) layers.push(c);
  } else {
    if (w) throw new Error('Bad move: ' + move);
    [axis, sign] = FACE_AXIS[{ x: 'R', y: 'U', z: 'F' }[letter]];
    layers = [];
    for (let c = -max; c <= max; c += 2) layers.push(c);
    whole = true;
  }
  // Clockwise seen from outside the face = a negative right-handed turn about its normal.
  let quarters = -sign;
  if (suffix === "'") quarters = -quarters;
  if (suffix === '2') quarters *= 2;
  info = Object.freeze({
    move, face: letter, axis, layers: Object.freeze(layers), quarters,
    angle: quarters * Math.PI / 2, wide: !!w, whole,
  });
  moveCache.set(key, info);
  return info;
}

/** The move that undoes `move`. */
export function invertMove(move) {
  if (move.endsWith('2')) return move;
  if (move.endsWith("'")) return move.slice(0, -1);
  return move + "'";
}

/** The solving sequence for a list of moves (reversed, each one inverted). */
export function invert(moves) {
  const out = [];
  for (let i = moves.length - 1; i >= 0; i--) out.push(invertMove(moves[i]));
  return out;
}

/** A solved cube. size 2, 3 or 4 (any size from 2 up works). */
export function createCube(size) {
  if (!Number.isInteger(size) || size < 2) throw new Error('Bad cube size: ' + size);
  const max = size - 1;
  const cubies = [];
  for (let x = -max; x <= max; x += 2)
    for (let y = -max; y <= max; y += 2)
      for (let z = -max; z <= max; z += 2) {
        // pieces buried inside the cube are kept for sizes up to 3 (the core), dropped after
        const outer = Math.abs(x) === max || Math.abs(y) === max || Math.abs(z) === max;
        if (!outer && size > 3) continue;
        cubies.push({ home: [x, y, z], pos: [x, y, z], m: [1, 0, 0, 0, 1, 0, 0, 0, 1] });
      }
  return { size, cubies };
}

export function cloneCube(state) {
  return {
    size: state.size,
    cubies: state.cubies.map((c) => ({ home: c.home, pos: c.pos.slice(), m: c.m.slice() })),
  };
}

// Right-handed quarter-turn matrices (row-major) about x, y, z.
const QUARTER = [
  [1, 0, 0, 0, 0, -1, 0, 1, 0],
  [0, 0, 1, 0, 1, 0, -1, 0, 0],
  [0, -1, 0, 1, 0, 0, 0, 0, 1],
];

function mulMat(a, b) {
  const o = new Array(9);
  for (let r = 0; r < 3; r++)
    for (let c = 0; c < 3; c++)
      o[r * 3 + c] = a[r * 3] * b[c] + a[r * 3 + 1] * b[3 + c] + a[r * 3 + 2] * b[6 + c];
  return o;
}

function mulVec(a, v) {
  return [
    a[0] * v[0] + a[1] * v[1] + a[2] * v[2],
    a[3] * v[0] + a[4] * v[1] + a[5] * v[2],
    a[6] * v[0] + a[7] * v[1] + a[8] * v[2],
  ];
}

const ROT = [0, 1, 2].map((axis) => {
  const q1 = QUARTER[axis];
  const q2 = mulMat(q1, q1);
  const q3 = mulMat(q2, q1);
  return [null, q1, q2, q3];
});

/** Apply one move (a string) or a list of moves to the state, in place. Returns the state. */
export function apply(state, move) {
  if (Array.isArray(move)) {
    for (const mv of move) apply(state, mv);
    return state;
  }
  const info = parseMove(move, state.size);
  const rot = ROT[info.axis][((info.quarters % 4) + 4) % 4];
  if (!rot) return state;
  for (const c of state.cubies) {
    if (!info.layers.includes(c.pos[info.axis])) continue;
    c.pos = mulVec(rot, c.pos);
    c.m = mulMat(rot, c.m);
  }
  return state;
}

/** Indexes of the cubies that a move would carry (useful for animation). */
export function cubiesInMove(state, move) {
  const info = parseMove(move, state.size);
  const out = [];
  state.cubies.forEach((c, i) => { if (info.layers.includes(c.pos[info.axis])) out.push(i); });
  return out;
}

// For each face: outward normal n, and the "right" and "down" directions of the face
// as you look at it in the usual unfolded picture (U seen from above with B at the top,
// D seen from below with F at the top, the four sides with U at the top).
const FACE_FRAME = {
  U: { n: [0, 1, 0], right: [1, 0, 0], down: [0, 0, 1] },
  D: { n: [0, -1, 0], right: [1, 0, 0], down: [0, 0, -1] },
  F: { n: [0, 0, 1], right: [1, 0, 0], down: [0, -1, 0] },
  B: { n: [0, 0, -1], right: [-1, 0, 0], down: [0, -1, 0] },
  R: { n: [1, 0, 0], right: [0, 0, -1], down: [0, -1, 0] },
  L: { n: [-1, 0, 0], right: [0, 0, 1], down: [0, -1, 0] },
};

function faceOfNormal(v) {
  if (v[0] === 1) return 'R';
  if (v[0] === -1) return 'L';
  if (v[1] === 1) return 'U';
  if (v[1] === -1) return 'D';
  if (v[2] === 1) return 'F';
  return 'B';
}

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/**
 * Sticker colours for drawing. Returns { U:[], D:[], L:[], R:[], F:[], B:[] }, each a
 * size*size array in reading order (left to right, top to bottom) of the face letter
 * the sticker started on. Map letters to colours with COLOURS.
 */
export function stickers(state) {
  const n = state.size, max = n - 1;
  const out = {};
  for (const f of FACES) out[f] = new Array(n * n).fill(null);
  for (const c of state.cubies) {
    for (const f of FACES) {
      const fr = FACE_FRAME[f];
      if (dot(c.home, fr.n) !== max) continue;       // this cubie has no sticker for home face f
      const now = mulVec(c.m, fr.n);                 // where that sticker points now
      const g = faceOfNormal(now);
      const gf = FACE_FRAME[g];
      const col = (dot(c.pos, gf.right) + max) / 2;
      const row = (dot(c.pos, gf.down) + max) / 2;
      out[g][row * n + col] = f;
    }
  }
  return out;
}

/** True when every face shows one colour. */
export function isSolved(state) {
  const s = stickers(state);
  for (const f of FACES) {
    const a = s[f];
    for (let i = 1; i < a.length; i++) if (a[i] !== a[0]) return false;
  }
  return true;
}

/** True when every cubie is exactly back home (stricter than isSolved; matters for the mirror cube). */
export function isHome(state) {
  for (const c of state.cubies) {
    const m = c.m;
    if (m[0] !== 1 || m[4] !== 1 || m[8] !== 1) return false;
  }
  return true;
}

/** A short text key for a state (same picture = same key). */
export function stateKey(state) {
  const s = stickers(state);
  let k = '';
  for (const f of FACES) k += s[f].join('');
  return k;
}

/** Classic colours for the face letters. */
export const COLOURS = {
  U: '#ffffff', // white
  D: '#ffd400', // yellow
  F: '#00a651', // green
  B: '#0a4be0', // blue
  R: '#d1001f', // red (deep, so it never reads as orange)
  L: '#ff7a00', // orange
};

/** The moves scramble() chooses from, for a size. */
export function scrambleFaces(size) {
  // Size 2: turning L is the same picture as turning R (the cube just sits differently),
  // so only U R F are used, as in real 2x2 scrambles. One corner never moves.
  if (size === 2) return ['U', 'R', 'F'];
  // Size 4 and up: the six faces plus wide turns of U R F (wide turns of both
  // opposite faces together would just roll the whole cube over).
  if (size >= 4) return ['U', 'D', 'L', 'R', 'F', 'B', 'Uw', 'Rw', 'Fw'];
  return ['U', 'D', 'L', 'R', 'F', 'B'];
}

/**
 * A scramble of `turns` quarter turns with no wasted moves:
 *  - never the same face twice running,
 *  - never A B A on one axis (e.g. R L R'), nor any repeat of a move within a run on one axis,
 *  - the cube never comes back to a picture it has already shown (so no hidden loops),
 *    and never passes through solved.
 * `rng` is a function giving 0 <= n < 1 (see makeRng). opts.half = true also allows "2" turns.
 */
export function scramble(size, turns, rng = Math.random, opts = {}) {
  const names = scrambleFaces(size);
  const suffixes = opts.half ? ['', "'", '2'] : ['', "'"];
  for (let attempt = 0; attempt < 200; attempt++) {
    const state = createCube(size);
    const seen = new Set([stateKey(state)]);
    const moves = [];
    let runAxis = -1;
    let runUsed = [];
    let stuck = false;
    while (moves.length < turns && !stuck) {
      let placed = false;
      for (let tries = 0; tries < 40 && !placed; tries++) {
        const name = names[Math.floor(rng() * names.length)];
        const axis = FACE_AXIS[name[0]][0];
        if (axis === runAxis && runUsed.includes(name)) continue;
        const move = name + suffixes[Math.floor(rng() * suffixes.length)];
        apply(state, move);
        const key = stateKey(state);
        if (seen.has(key)) { apply(state, invertMove(move)); continue; }
        seen.add(key);
        if (axis !== runAxis) { runAxis = axis; runUsed = []; }
        runUsed.push(name);
        moves.push(move);
        placed = true;
      }
      if (!placed) stuck = true;
    }
    if (!stuck && !isSolved(state)) return moves;
  }
  throw new Error('scramble failed');
}

/** Convenience: a fresh cube with the moves applied. */
export function cubeFromMoves(size, moves = []) {
  return apply(createCube(size), moves);
}

/** Cube size for a puzzle type name used by the game ("cube2" "cube3" "cube4" "mirror"). */
export function sizeOfType(type) {
  if (type === 'cube2') return 2;
  if (type === 'cube4') return 4;
  return 3; // cube3 and mirror
}
