// Cube Cracker: the puzzle shelf and the question makers.
// Plain ES module, no dependencies, runs in the browser and in Node.
// Randomness always comes from the caller: rng() returns a float in [0, 1).

import {
  PACE, TURNS, CHECK, MIX_OTHER, RARE_ONES, AVOID_RECENT, DAILY, CROWN_FACTOR, CHAIN_MIN_MS, FIX, FIRST,
} from "./config.js";

// ------------------------------------------------------------------------------------------------
// The shelf
// ------------------------------------------------------------------------------------------------

function starTargets(pace, turns) {
  return PACE[pace].map((perTurn) => perTurn * turns);
}

/** Crown time: a whole number of hundredths. */
function crownTime(pace, turns) {
  return Math.floor((PACE[pace][2] * turns * CROWN_FACTOR) / 10) * 10;
}
/** The chain window for a pace: its 2 star pace per turn, never under the minimum. */
function chainWindow(pace) {
  return Math.max(CHAIN_MIN_MS, PACE[pace] ? PACE[pace][1] : 0);
}

function def(id, shelf, title, short, type, pack, pace, extra = {}) {
  const turns = extra.turns || TURNS[type];
  const mode = extra.mode || "solve";
  return {
    id, shelf, title, short, type, turns, mode,
    input: extra.input || "keypad",
    stars: mode === "check" ? CHECK.stars.slice() : starTargets(pace, turns),
    crown: mode === "check" ? null : crownTime(pace, turns),
    chainMs: chainWindow(pace),
    pace,
    maxChars: extra.maxChars || 12,
    pack,
  };
}

export const PUZZLES = [
  // Year 3: 2 × 2 cubes
  def("warm", 3, "2 5 10 warm-up", "Start here. Twos, fives and tens.", "cube2", "tables:2,5,10", "warm"),
  def("t3", 3, "3 times table", "Threes. Count in 3s to crack it.", "cube2", "tables:3", "table"),
  def("t4", 3, "4 times table", "Fours. Double, then double again.", "cube2", "tables:4", "table"),
  def("t8", 3, "8 times table", "Eights. Double your fours.", "cube2", "tables:8", "table"),
  def("mix348", 3, "3 4 8 mix", "Threes, fours and eights, all mixed up.", "cube2", "tables:3,4,8", "table"),

  // Year 4: 3 × 3 cubes
  def("t6", 4, "6 times table", "Sixes. Double your threes.", "cube3", "tables:6", "table"),
  def("t7", 4, "7 times table", "Sevens. The tricky one. You can do it!", "cube3", "tables:7", "table"),
  def("t9", 4, "9 times table", "Nines. The digits add up to 9.", "cube3", "tables:9", "table"),
  def("t11", 4, "11 times table", "Elevens. Easy at first, then watch out.", "cube3", "tables:11", "bigTable"),
  def("t12", 4, "12 times table", "Twelves. Tens and twos together.", "cube3", "tables:12", "bigTable"),
  def("all", 4, "All the tables", "Every table up to 12 × 12.", "cube3", "all", "table"),
  def("check", 4, "Tables Check", "25 questions. 6 seconds each. Like the Year 4 check.", "cube3", "check", "table",
    { mode: "check", turns: CHECK.questions, maxChars: 7 }),

  // Year 5: mirror cubes
  def("square", 5, "Square numbers", "A number times itself. 7² means 7 × 7.", "mirror", "square", "square", { maxChars: 9 }),
  def("cube", 5, "Cube numbers", "Three of the same. 2³ means 2 × 2 × 2.", "mirror", "cube", "cube", { turns: 16, maxChars: 12 }),
  def("prime20", 5, "Primes to 20", "A prime has just two factors: 1 and itself.", "mirror", "prime20", "tap",
    { input: "choice", maxChars: 12 }),
  def("prime100", 5, "Primes to 100", "Prime or not? Hunt for a factor.", "mirror", "prime100", "tapThink",
    { input: "choice", maxChars: 15 }),
  def("factor", 5, "Factor pairs", "Find the missing half of the pair.", "mirror", "factor", "factor"),
  def("tens", 5, "10 100 1000", "Times and divide by 10, 100 and 1000.", "mirror", "tens", "tens", { maxChars: 14 }),

  // Year 6: 4 × 4 cubes
  // (BODMAS is the first thing a Year 6 player meets on the shelf: 16 turns, not the full 28.)
  def("order", 6, "BODMAS", "Brackets first. Then × and ÷. Then + and −.", "cube4", "order", "order", { turns: 16, maxChars: 13 }),
  def("hcflcm", 6, "HCF and LCM", "Highest common factor. Lowest common multiple.", "cube4", "hcflcm", "hcflcm",
    { turns: 24, maxChars: 13 }),
  def("percent", 6, "Percentages", "Find 10% first. Then build the rest.", "cube4", "percent", "percent", { turns: 20, maxChars: 13 }),
  def("fracof", 6, "Fractions of", "Divide by the bottom. Times by the top.", "cube4", "fracof", "percent", { turns: 20, maxChars: 13 }),
  def("algebra", 6, "Find n", "Undo it backwards: last step first.", "cube4", "algebra", "algebra", { turns: 16, maxChars: 13 }),
  def("mean", 6, "Find the mean", "Add them up. Divide by how many.", "cube4", "mean", "mean", { turns: 20, maxChars: 16 }),
];

const BY_ID = new Map(PUZZLES.map((p) => [p.id, p]));

function dailyDef(year) {
  const y = DAILY[year] ? year : 3;
  const d = DAILY[y];
  return {
    id: "daily-" + y,
    daily: true,
    shelf: y,
    title: "Daily Scramble",
    short: "One go a day. Same cube for everyone!",
    type: d.type,
    turns: d.turns,
    mode: "solve",
    input: "keypad",
    stars: starTargets(d.pace, d.turns),
    crown: crownTime(d.pace, d.turns),
    chainMs: chainWindow(d.pace),
    pace: d.pace,
    maxChars: y >= 5 ? 14 : 12,
    pack: "daily",
    parts: d.parts,
  };
}

for (const y of [3, 4, 5, 6]) BY_ID.set("daily-" + y, dailyDef(y));

/**
 * The First cube: a new player's very first solve, whatever their year. A friendly 12 turn 2 × 2,
 * a × b only, easy facts first. Year 3: twos, fives and tens. Year 4 and up: easy facts from every table.
 * It is not on the shelf. Give it to solve.start().
 */
export function firstPuzzle(year) {
  const y3 = !(Number(year) >= 4), up = FIRST[Number(year)] || {}, pace = up.pace || FIRST.pace;
  return {
    id: FIRST.id, first: true, shelf: 0, title: "First cube", short: "Your very first cube. Every right answer turns it!",
    type: up.type || FIRST.type, turns: FIRST.turns, mode: "solve", input: "keypad",
    stars: starTargets(pace, FIRST.turns), crown: null, chainMs: chainWindow(pace),   // no crown: it is played once
    pace, maxChars: 12, pack: up.pack || (y3 ? FIRST.packYear3 : FIRST.pack), year: y3 ? 3 : Math.min(6, Number(year)),
  };
}
BY_ID.set(FIRST.id, firstPuzzle(3));

export function getPuzzle(id) {
  if (id && typeof id === "object") return BY_ID.get(id.id) || null;
  return BY_ID.get(id) || null;
}

/** Daily Scramble for a year and a "YYYY-MM-DD" date. The seed depends on the date only. */
export function dailyPuzzle(year, dateString) {
  const y = DAILY[year] ? year : 3;
  const date = String(dateString);
  // FNV-1a hash of the date, then a mixing step, as an unsigned 32-bit number.
  let h = 2166136261;
  const s = "cube-daily:" + date;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  h ^= h >>> 15;
  h = Math.imul(h, 2246822507);
  h ^= h >>> 13;
  return { puzzle: { ...BY_ID.get("daily-" + y), date }, seed: h >>> 0 };
}

// ------------------------------------------------------------------------------------------------
// Small helpers
// ------------------------------------------------------------------------------------------------

const ri = (rng, lo, hi) => lo + Math.floor(rng() * (hi - lo + 1));
const pickOne = (rng, arr) => arr[Math.floor(rng() * arr.length)];
const tKey = (a, b) => (a <= b ? a + "x" + b : b + "x" + a);

function weightedIndex(rng, weights) {
  let total = 0;
  for (const w of weights) total += w;
  if (!(total > 0)) return -1;
  let r = rng() * total;
  for (let i = 0; i < weights.length; i++) {
    r -= weights[i];
    if (r < 0 && weights[i] > 0) return i;
  }
  for (let i = weights.length - 1; i >= 0; i--) if (weights[i] > 0) return i;
  return -1;
}

function shuffle(rng, arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function learnWeight(learn, key) {
  if (!learn || typeof learn.weight !== "function") return 1;
  const w = Number(learn.weight(key));
  if (!Number.isFinite(w)) return 1;
  return Math.min(20, Math.max(0.05, w));
}

function isPrime(n) {
  if (n < 2) return false;
  for (let d = 2; d * d <= n; d++) if (n % d === 0) return false;
  return true;
}

function gcd(a, b) {
  while (b) [a, b] = [b, a % b];
  return a;
}

/**
 * Pick one entry from a fixed pool of { key, base }.
 * Never the last key; avoids the last few; weights by the learning engine.
 */
function choosePool(rng, pool, learn, recent, avoidAll = false) {
  const avoidN = avoidAll ? recent.length : Math.max(1, Math.min(AVOID_RECENT, Math.floor(pool.length / 2)));
  const tryWith = (n) => {
    const avoid = new Set(n > 0 ? recent.slice(-n) : []);
    const weights = pool.map((f) => (avoid.has(f.key) ? 0 : f.base * learnWeight(learn, f.key)));
    return weightedIndex(rng, weights);
  };
  let i = tryWith(avoidN);
  if (i < 0 && avoidN > 1) i = tryWith(1);
  if (i < 0) i = Math.floor(rng() * pool.length);
  return pool[i];
}

/**
 * For packs that invent questions: make a few candidates that are not recent, then pick one by
 * learning weight. `make` returns a full question.
 */
function chooseMade(rng, make, learn, recent, poolSizeHint = 100, avoidAll = false) {
  const avoidN = avoidAll ? recent.length : Math.max(1, Math.min(AVOID_RECENT, Math.floor(poolSizeHint / 2)));
  const avoid = new Set(avoidN > 0 ? recent.slice(-avoidN) : []);
  const last = recent.length ? recent[recent.length - 1] : null;
  const want = learn && typeof learn.weight === "function" ? 3 : 1;
  const got = [];
  let fallback = null;
  for (let tries = 0; tries < 40 && got.length < want; tries++) {
    const q = make(rng);
    if (q.key === last) continue;
    if (avoid.has(q.key)) { fallback = fallback || q; continue; }
    if (got.some((g) => g.key === q.key)) continue;
    got.push(q);
  }
  if (!got.length) {
    if (fallback) return fallback;
    // Tiny chance: everything we made was the last key. Keep trying for a different one.
    for (let tries = 0; tries < 200; tries++) {
      const q = make(rng);
      if (q.key !== last) return q;
    }
    return make(rng);
  }
  if (got.length === 1) return got[0];
  const i = weightedIndex(rng, got.map((q) => learnWeight(learn, q.key)));
  return got[i < 0 ? 0 : i];
}

// ------------------------------------------------------------------------------------------------
// Times tables
// ------------------------------------------------------------------------------------------------

const poolCache = new Map();

function tablesPool(tables) {
  const id = tables.join(",");
  if (poolCache.has(id)) return poolCache.get(id);
  const seen = new Map();
  for (const t of tables) {
    for (let n = 1; n <= 12; n++) {
      const a = Math.min(t, n), b = Math.max(t, n);
      const key = tKey(a, b);
      if (!seen.has(key)) seen.set(key, { key, a, b, t, base: a === 1 ? RARE_ONES : 1, rare: a === 1 });
    }
  }
  const pool = [...seen.values()];
  poolCache.set(id, pool);
  return pool;
}

const ALL_TABLES = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

function tableQuestion(rng, fact, tables, form) {
  const { a, b, key } = fact;
  const p = a * b;
  const flip = rng() < 0.5;
  const x = flip ? a : b, y = flip ? b : a;
  // form: true or "plain" = a × b only; "other" = division or missing number; else the usual mix.
  let r = rng();
  if (form === "other" && a !== 1) r = r * MIX_OTHER;
  if (form === true || form === "plain" || a === 1 || r >= MIX_OTHER) {
    return { key, text: `${x} × ${y}`, answer: p, speak: `${x} times ${y}` };
  }
  if (r < MIX_OTHER / 2) {
    return { key, text: `${p} ÷ ${x}`, answer: y, speak: `${p} divided by ${x}` };
  }
  if (rng() < 0.5) {
    return { key, text: `? × ${x} = ${p}`, answer: y, speak: `what times ${x} equals ${p}` };
  }
  return { key, text: `${x} × ? = ${p}`, answer: y, speak: `${x} times what equals ${p}` };
}

function genTables(tables) {
  return (rng, learn, recent, flags = {}) => {
    const pool = tablesPool(tables);
    return tableQuestion(rng, choosePool(rng, pool, learn, recent, !!flags.avoidAll), tables, flags.plain ? "plain" : null);
  };
}

// Tables Check, one question at a time: multiplication only, no repeats, more 6 7 8 9 12.
function genCheck(rng, learn, recent) {
  const pool = tablesPool(ALL_TABLES)
    .filter((f) => f.a >= 2)
    .map((f) => ({ ...f, base: 1 + ((CHECK.emphasis[f.a] || 0) + (CHECK.emphasis[f.b] || 0)) / 3 }));
  return tableQuestion(rng, choosePool(rng, pool, learn, recent, true), ALL_TABLES, "plain");
}

/** A whole Tables Check: 25 questions inside the per-table limits. */
function buildCheck(rng) {
  const tables = ALL_TABLES;
  const count = {};
  let total = 0;
  for (const t of tables) { count[t] = CHECK.perTable[t][0]; total += count[t]; }
  while (total < CHECK.questions) {
    const open = tables.filter((t) => count[t] < CHECK.perTable[t][1]);
    if (!open.length) break;
    const i = weightedIndex(rng, open.map((t) => 1 + (CHECK.emphasis[t] || 0)));
    count[open[i]]++;
    total++;
  }
  const used = new Set();
  const items = [];
  for (const t of shuffle(rng, tables)) {
    const options = shuffle(rng, ALL_TABLES).filter((n) => !used.has(tKey(t, n)));
    for (let i = 0; i < count[t] && i < options.length; i++) {
      const n = options[i];
      used.add(tKey(t, n));
      items.push({ key: tKey(t, n), text: `${t} × ${n}`, answer: t * n, speak: `${t} times ${n}` });
    }
  }
  // Mix the order, but never the same table twice running if it can be helped.
  let best = shuffle(rng, items);
  for (let tries = 0; tries < 20; tries++) {
    let clash = false;
    for (let i = 1; i < best.length; i++) {
      if (best[i].text.split(" ")[0] === best[i - 1].text.split(" ")[0]) { clash = true; break; }
    }
    if (!clash) break;
    best = shuffle(rng, items);
  }
  return best;
}

// ------------------------------------------------------------------------------------------------
// Year 5
// ------------------------------------------------------------------------------------------------

const SQUARE_POOL = Array.from({ length: 12 }, (_, i) => {
  const n = i + 1;
  return { key: tKey(n, n), n, base: n === 1 ? RARE_ONES : 1, rare: n === 1 };
});

function squareQ(rng, fact, form) {
  const { n, key } = fact;
  let r = rng();
  if (form === "plain") r = 0; else if (form === "other") r = 0.9;
  if (n === 1 || r < 0.5) return { key, text: `${n}²`, answer: n * n, speak: `${n} squared` };
  if (r < 0.65) return { key, text: `${n} × ${n}`, answer: n * n, speak: `${n} times ${n}` };
  return { key, text: `?² = ${n * n}`, answer: n, speak: `what squared equals ${n * n}` };
}
function genSquare(rng, learn, recent, flags = {}) {
  return squareQ(rng, choosePool(rng, SQUARE_POOL, learn, recent, !!flags.avoidAll), flags.plain ? "plain" : null);
}

const CUBE_POOL = [1, 2, 3, 4, 5, 6, 10].map((n) => ({ key: "cube:" + n, n, base: n === 1 ? RARE_ONES : 1, rare: n === 1 }));

function cubeQ(rng, fact, form) {
  const { n, key } = fact;
  const c = n * n * n;
  let r = rng();
  if (form === "plain") r = 0; else if (form === "other") r = 0.9;
  if (n === 1 || r < 0.5) return { key, text: `${n}³`, answer: c, speak: `${n} cubed` };
  if (r < 0.7) return { key, text: `${n} × ${n} × ${n}`, answer: c, speak: `${n} times ${n} times ${n}` };
  return { key, text: `?³ = ${c}`, answer: n, speak: `what cubed equals ${c}` };
}
function genCube(rng, learn, recent, flags = {}) {
  return cubeQ(rng, choosePool(rng, CUBE_POOL, learn, recent, !!flags.avoidAll), flags.plain ? "plain" : null);
}

const YES_NO = ["Yes", "No"];

function primeYesNo(n) {
  return {
    key: "prime:" + n,
    text: `Is ${n} prime?`,
    answer: isPrime(n) ? "Yes" : "No",
    choices: YES_NO.slice(),
    speak: `Is ${n} a prime number?`,
  };
}

// 1 to 20: half the questions are primes, half are not.
const PRIME20_POOL = (() => {
  const nums = Array.from({ length: 20 }, (_, i) => i + 1);
  const yes = nums.filter(isPrime).length, no = nums.length - yes;
  return nums.map((n) => ({ key: "prime:" + n, n, base: isPrime(n) ? 1 / yes : 1 / no }));
})();

function genPrime20(rng, learn, recent, flags = {}) {
  return primeYesNo(choosePool(rng, PRIME20_POOL, learn, recent, !!flags.avoidAll).n);
}

// 21 to 100: half primes; the others are mostly the sneaky ones (odd, not ending in 5).
const PRIME100_POOL = (() => {
  const nums = Array.from({ length: 80 }, (_, i) => i + 21);
  const primes = nums.filter(isPrime);
  const sneaky = (n) => n % 2 !== 0 && n % 5 !== 0;
  const rest = nums.filter((n) => !isPrime(n));
  const restTotal = rest.reduce((s, n) => s + (sneaky(n) ? 1 : 0.12), 0);
  return nums.map((n) => ({
    key: "prime:" + n, n,
    base: isPrime(n) ? 1 / primes.length : (sneaky(n) ? 1 : 0.12) / restTotal,
  }));
})();

const PRIMES_11_97 = Array.from({ length: 87 }, (_, i) => i + 11).filter(isPrime)
  .map((n) => ({ key: "prime:" + n, n, base: 1 }));

function genPrime100(rng, learn, recent, flags = {}) {
  const all = !!flags.avoidAll;
  const r = rng();
  if (r < 0.15) return genPrime20(rng, learn, recent, flags);
  if (r < 0.7) return primeYesNo(choosePool(rng, PRIME100_POOL, learn, recent, all).n);
  // "Which is prime?" Four tiles, exactly one prime.
  const p = choosePool(rng, PRIMES_11_97, learn, recent, all).n;
  const near = [];
  for (let n = Math.max(9, p - 14); n <= Math.min(100, p + 14); n++) {
    if (!isPrime(n) && n % 2 !== 0) near.push(n);
  }
  // Prefer look-alikes that do not end in 5.
  const weights = near.map((n) => (n % 5 === 0 ? 0.3 : 1));
  const others = [];
  while (others.length < 3) {
    const i = weightedIndex(rng, weights);
    others.push(near[i]);
    weights[i] = 0;
  }
  const choices = [p, ...others].sort((a, b) => a - b).map(String);
  return { key: "prime:" + p, text: "Which is prime?", answer: String(p), choices, speak: "Which one is a prime number?" };
}

const FACTOR_POOL = tablesPool(ALL_TABLES).filter((f) => f.a >= 2);

function genFactor(rng, learn, recent, flags = {}) {
  return factorQ(rng, choosePool(rng, FACTOR_POOL, learn, recent, !!flags.avoidAll));
}
function factorQ(rng, fact) {
  const { a, b, key } = fact;
  const p = a * b;
  const flip = rng() < 0.5;
  const x = flip ? a : b, y = flip ? b : a;
  const r = rng();
  if (r < 0.4) return { key, text: `${p} = ${x} × ?`, answer: y, speak: `${p} equals ${x} times what` };
  if (r < 0.8) return { key, text: `${p} = ? × ${x}`, answer: y, speak: `${p} equals what times ${x}` };
  return { key, text: `? × ${x} = ${p}`, answer: y, speak: `what times ${x} equals ${p}` };
}

function makeTens(rng) {
  const p = pickOne(rng, [10, 10, 100, 100, 1000]);
  // n × p must stay at or under 9999.
  let n;
  if (p === 1000) n = ri(rng, 2, 9);
  else if (p === 100) n = rng() < 0.4 ? ri(rng, 2, 9) : ri(rng, 11, 99);
  else {
    const r = rng();
    n = r < 0.25 ? ri(rng, 2, 9) : r < 0.75 ? ri(rng, 11, 99) : ri(rng, 101, 999);
  }
  const big = n * p;
  const divide = rng() < 0.5;
  const missing = p <= 100 && rng() < 0.25;
  if (!divide) {
    const key = `tens:${n}x${p}`;
    if (!missing) return { key, text: `${n} × ${p}`, answer: big, speak: `${n} times ${p}` };
    if (rng() < 0.5) return { key, text: `? × ${p} = ${big}`, answer: n, speak: `what times ${p} equals ${big}` };
    return { key, text: `${n} × ? = ${big}`, answer: p, speak: `${n} times what equals ${big}` };
  }
  const key = `tens:${big}d${p}`;
  if (!missing) return { key, text: `${big} ÷ ${p}`, answer: n, speak: `${big} divided by ${p}` };
  if (rng() < 0.5) return { key, text: `? ÷ ${p} = ${n}`, answer: big, speak: `what divided by ${p} equals ${n}` };
  return { key, text: `${big} ÷ ? = ${n}`, answer: p, speak: `${big} divided by what equals ${n}` };
}

// ------------------------------------------------------------------------------------------------
// Year 6
// ------------------------------------------------------------------------------------------------

function sayMaths(text) {
  return text
    .replace(/\(/g, "open bracket ").replace(/\)/g, " close bracket")
    .replace(/²/g, " squared").replace(/³/g, " cubed")
    .replace(/×/g, "times").replace(/÷/g, "divided by")
    .replace(/−/g, "minus").replace(/\+/g, "plus")
    .replace(/\s+/g, " ").trim();
}

const ORDER_MAKERS = [
  // [weight, maker -> [text, answer]]
  [3, (r) => { const a = ri(r, 2, 20), b = ri(r, 2, 9), c = ri(r, 2, 9); return [`${a} + ${b} × ${c}`, a + b * c]; }],
  [2, (r) => { const a = ri(r, 2, 9), b = ri(r, 2, 9), c = ri(r, 2, 20); return [`${a} × ${b} + ${c}`, a * b + c]; }],
  [3, (r) => { const b = ri(r, 2, 6), c = ri(r, 2, 6), a = b * c + ri(r, 0, 15); return [`${a} − ${b} × ${c}`, a - b * c]; }],
  [1.5, (r) => { const a = ri(r, 2, 9), b = ri(r, 2, 9), c = ri(r, 1, Math.min(20, a * b)); return [`${a} × ${b} − ${c}`, a * b - c]; }],
  [3, (r) => { const a = ri(r, 1, 9), b = ri(r, 1, 9), c = ri(r, 2, 9); return [`(${a} + ${b}) × ${c}`, (a + b) * c]; }],
  [2, (r) => { const a = ri(r, 2, 9), b = ri(r, 1, 9), c = ri(r, 1, 9); return [`${a} × (${b} + ${c})`, a * (b + c)]; }],
  [2, (r) => { const a = ri(r, 2, 9), b = ri(r, 3, 12), c = ri(r, 1, b - 1); return [`${a} × (${b} − ${c})`, a * (b - c)]; }],
  [2, (r) => { const a = ri(r, 2, 20), c = ri(r, 2, 9), q = ri(r, 2, 9); return [`${a} + ${c * q} ÷ ${c}`, a + q]; }],
  [1.5, (r) => { const b = ri(r, 2, 9), q = ri(r, 2, 9), c = ri(r, 2, 20); return [`${b * q} ÷ ${b} + ${c}`, q + c]; }],
  [2, (r) => { const c = ri(r, 2, 9), q = ri(r, 2, 9), a = q + ri(r, 0, 15); return [`${a} − ${c * q} ÷ ${c}`, a - q]; }],
  [2, (r) => { const c = ri(r, 2, 9), q = ri(r, 2, 9), a = ri(r, 1, c * q - 1); return [`(${a} + ${c * q - a}) ÷ ${c}`, q]; }],
  [1.5, (r) => { const a = ri(r, 2, 9), b = ri(r, 2, 9), c = ri(r, 2, 9), d = ri(r, 2, 9); return [`${a} × ${b} + ${c} × ${d}`, a * b + c * d]; }],
  [1, (r) => { const a = ri(r, 1, 20), b = ri(r, 2, 6); return [`${a} + ${b}²`, a + b * b]; }],
  [0.7, (r) => { const a = ri(r, 1, 5), b = ri(r, 1, 5); return [`(${a} + ${b})²`, (a + b) * (a + b)]; }],
];
const ORDER_WEIGHTS = ORDER_MAKERS.map((m) => m[0]);

function makeOrder(rng) {
  for (;;) {
    const [text, answer] = ORDER_MAKERS[weightedIndex(rng, ORDER_WEIGHTS)][1](rng);
    if (text.length > 13) continue;
    return { key: "ooo:" + text.replace(/ /g, ""), text, answer, speak: sayMaths(text) };
  }
}

function makeHcfLcm(rng) {
  if (rng() < 0.5) {
    // Highest common factor: g × m and g × n where m and n share no factor.
    for (;;) {
      const g = rng() < 0.08 ? 1 : ri(rng, 2, 12);
      const m = ri(rng, 1, 6), n = ri(rng, 2, 7);
      if (m === n || gcd(m, n) !== 1) continue;
      if (m === 1 && rng() < 0.6) continue;            // "HCF 6 and 18" is fine, but not too often
      const x = g * m, y = g * n;
      if (x > 99 || y > 99 || x < 4 || y < 4) continue;
      const [a, b] = rng() < 0.5 ? [x, y] : [y, x];
      return {
        key: `hcf:${a},${b}`, text: `HCF ${a} and ${b}`, answer: g,
        speak: `highest common factor of ${a} and ${b}`,
      };
    }
  }
  for (;;) {
    const a = ri(rng, 2, 12), b = ri(rng, 2, 12);
    if (a === b) continue;
    if ((a % b === 0 || b % a === 0) && rng() < 0.7) continue;
    return {
      key: `lcm:${a},${b}`, text: `LCM ${a} and ${b}`, answer: (a * b) / gcd(a, b),
      speak: `lowest common multiple of ${a} and ${b}`,
    };
  }
}

// Percentages of an amount: always a whole number, never bigger than three digits.
function percentQ(p, n) { return { key: `pct:${p},${n}`, text: `${p}% of ${n}`, answer: (p * n) / 100, speak: `${p} percent of ${n}` }; }
function makePercent(rng) {
  for (;;) {
    const p = pickOne(rng, [10, 10, 20, 25, 25, 30, 40, 50, 5, 60, 70, 75, 80, 90, 15, 1]);
    const n = p === 1 ? ri(rng, 2, 9) * 100 : pickOne(rng, [20, 30, 40, 50, 60, 80, 90, 100, 120, 140, 150, 160, 180, 200, 240, 300, 400, 500, 600, 800]);
    if ((p * n) % 100 === 0) return percentQ(p, n);
  }
}
function fracOfQ(a, b, n) { return { key: `frac:${a},${b},${n}`, text: `${a}/${b} of ${n}`, answer: (n / b) * a, speak: `${a} over ${b} of ${n}` }; }
function makeFracOf(rng) {
  for (;;) {
    const b = ri(rng, 3, 10), a = ri(rng, 1, b - 1);
    if (gcd(a, b) !== 1 || (a === 1 && rng() < 0.6)) continue;
    return fracOfQ(a, b, b * ri(rng, 2, 12));
  }
}
// Find n. The box is the value of n: 3n + 2 = 17 gives 5.
function algebraQ(a, sign, b, c) {
  const left = (a === 1 ? "n" : a + "n") + (b ? ` ${sign} ${b}` : ""), n = (sign === "−" ? c + b : c - b) / a;
  return { key: `alg:${a}${sign}${b}=${c}`, text: `${left} = ${c}`, answer: n, find: "n", speak: `${left.replace("−", "minus").replace("+", "plus")} equals ${c}. What is n?` };
}
function makeAlgebra(rng) {
  const kind = rng(), n = ri(rng, 2, 12);
  if (kind < 0.2) { const b = ri(rng, 3, 20); return algebraQ(1, "+", b, n + b); }
  if (kind < 0.35) { const b = ri(rng, 1, n + 5); return algebraQ(1, "−", b, n + 6 - b); }
  const a = ri(rng, 2, 9);
  if (kind < 0.5) return algebraQ(a, "+", 0, a * n);
  if (kind < 0.8) { const b = ri(rng, 1, 15); return algebraQ(a, "+", b, a * n + b); }
  const b = ri(rng, 1, Math.min(15, a * n - 1)); return algebraQ(a, "−", b, a * n - b);
}

function makeMean(rng) {
  for (;;) {
    const count = rng() < 0.6 ? 3 : 4;
    const hi = count === 3 ? 20 : 9;
    const mean = ri(rng, 2, count === 3 ? 15 : 8);
    const nums = [];
    let sum = 0;
    for (let i = 0; i < count - 1; i++) { const n = ri(rng, 1, hi); nums.push(n); sum += n; }
    const last = mean * count - sum;
    if (last < 1 || last > hi) continue;
    nums.push(last);
    if (nums.every((n) => n === nums[0])) continue;
    const list = shuffle(rng, nums);
    const text = "Mean: " + list.join(", ");
    if (text.length > 16) continue;
    return { key: "mean:" + list.join(","), text, answer: mean, speak: "the mean of " + list.join(", ") };
  }
}

// ------------------------------------------------------------------------------------------------
// Packs and the public question functions
// ------------------------------------------------------------------------------------------------

const PACKS = {
  all: genTables(ALL_TABLES),
  check: genCheck,
  square: genSquare,
  cube: genCube,
  prime20: genPrime20,
  prime100: genPrime100,
  factor: genFactor,
  tens: (rng, learn, recent, flags = {}) => chooseMade(rng, makeTens, learn, recent, 100, !!flags.avoidAll),
  order: (rng, learn, recent, flags = {}) => chooseMade(rng, makeOrder, learn, recent, 100, !!flags.avoidAll),
  hcflcm: (rng, learn, recent, flags = {}) => chooseMade(rng, makeHcfLcm, learn, recent, 100, !!flags.avoidAll),
  percent: (rng, learn, recent, flags = {}) => chooseMade(rng, makePercent, learn, recent, 100, !!flags.avoidAll),
  fracof: (rng, learn, recent, flags = {}) => chooseMade(rng, makeFracOf, learn, recent, 100, !!flags.avoidAll),
  algebra: (rng, learn, recent, flags = {}) => chooseMade(rng, makeAlgebra, learn, recent, 100, !!flags.avoidAll),
  mean: (rng, learn, recent, flags = {}) => chooseMade(rng, makeMean, learn, recent, 100, !!flags.avoidAll),
};

// Packs with a fixed list of facts can be dealt like cards: every fact once before any comes twice.
// ease(fact): small = gentle. Used to order a puzzle's first ever solve.
const EASE_ORDER = [1, 2, 10, 5, 3, 4, 11, 6, 9, 8, 7, 12];
const easeOf = (n) => { const i = EASE_ORDER.indexOf(n); return i < 0 ? 12 : i; };
function pooled(name) {
  if (name === "all" || name.startsWith("tables:")) {
    const tables = name === "all" ? ALL_TABLES : name.slice(7).split(",").map(Number);
    return {
      pool: tablesPool(tables),
      make: (rng, f, form) => tableQuestion(rng, f, tables, form),
      // one table: how gentle is the other number. A mix: both numbers count.
      ease: (f) => (tables.length === 1 ? easeOf(f.a === tables[0] ? f.b : f.a) : (easeOf(f.a) + easeOf(f.b)) * 0.6),
      big: (f) => f.b > 10,
    };
  }
  if (name === "square") return { pool: SQUARE_POOL, make: squareQ, ease: (f) => f.n };
  if (name === "cube") return { pool: CUBE_POOL, make: cubeQ, ease: (f) => (f.n === 10 ? 2.5 : f.n) };
  if (name === "prime20") return { pool: PRIME20_POOL, make: (rng, f) => primeYesNo(f.n), ease: (f) => f.n * 0.6, flat: true };
  if (name === "factor") return { pool: FACTOR_POOL, make: (rng, f) => factorQ(rng, f), ease: (f) => (easeOf(f.a) + easeOf(f.b)) * 0.6 };
  return null;
}

/**
 * Deal `n` facts from a pool. Every fact comes once before any comes twice; spare turns go to the
 * facts the learning engine weighs most; the same fact is kept at least four turns apart.
 */
function dealFacts(rng, def, learn, n, { intro = false, noBig = false, easy = false } = {}) {
  let pool = def.pool;
  if (noBig && def.big) pool = pool.filter((f) => !def.big(f));
  // easy: only the gentlest facts of the pack (the First cube), still at least 1.5 times as many as turns
  if (easy) pool = pool.filter((f) => !f.rare).map((f) => [def.ease(f), f]).sort((x, y) => x[0] - y[0]).slice(0, Math.max(n, Math.ceil(n * 1.5))).map((x) => x[1]);
  const normal = pool.filter((f) => !f.rare), rare = pool.filter((f) => f.rare);
  const weight = (f) => (def.flat ? 1 : f.base) * learnWeight(learn, f.key) * (intro ? 1 / (1 + def.ease(f) / 4) : 1);
  const sample = (items, k) => {
    const left = items.slice(), ws = left.map(weight), out = [];
    while (out.length < k && left.length) {
      const i = weightedIndex(rng, ws);
      if (i < 0) break;
      out.push(left[i]);
      left.splice(i, 1); ws.splice(i, 1);
    }
    return out;
  };
  const first = sample(normal, Math.min(n, normal.length));
  let spare = n - first.length;
  // Now and then one "× 1" fact takes a spare turn.
  if (spare > 0 && rare.length && !intro && rng() < 0.25) { first.push(pickOne(rng, rare)); spare--; }
  const rounds = [first];
  while (spare > 0) {
    const extra = sample(first, Math.min(spare, first.length));
    if (!extra.length) break;
    rounds.push(extra);
    spare -= extra.length;
  }
  const gapOf = (seq) => {
    const last = new Map();
    let gap = Infinity;
    seq.forEach((f, i) => { if (last.has(f.key)) gap = Math.min(gap, i - last.get(f.key)); last.set(f.key, i); });
    return gap;
  };
  const gentle = (list) => list.map((f) => [def.ease(f) + rng() * 2.5, f]).sort((x, y) => x[0] - y[0]).map((x) => x[1]);
  let best = null, bestGap = -1;
  for (let tries = 0; tries < 300; tries++) {
    const seq = [];
    rounds.forEach((r, i) => { seq.push(...(i === 0 && intro ? gentle(r) : shuffle(rng, r))); });
    const g = gapOf(seq);
    if (g > bestGap) { best = seq; bestGap = g; }
    if (g >= 4) break;
  }
  return best || [];
}

function packFn(name) {
  if (PACKS[name]) return PACKS[name];
  if (name.startsWith("tables:")) {
    const fn = genTables(name.slice(7).split(",").map(Number));
    PACKS[name] = fn;
    return fn;
  }
  throw new Error("Unknown question pack: " + name);
}

/**
 * The next question for a puzzle.
 * @param {string|object} puzzleId  puzzle id (or the puzzle object)
 * @param {() => number} rng        float in [0, 1)
 * @param {{weight: (key: string) => number}|null} learn  learning engine, or null
 * @param {string[]} recentKeys     keys already asked in this solve, oldest first
 */
export function nextQuestion(puzzleId, rng, learn, recentKeys, flags = {}) {
  const puzzle = getPuzzle(puzzleId);
  if (!puzzle) throw new Error("Unknown puzzle: " + (puzzleId && puzzleId.id ? puzzleId.id : puzzleId));
  const recent = Array.isArray(recentKeys) ? recentKeys : [];
  if (puzzle.pack === "daily") {
    // Same questions for everyone: the learning engine is not used.
    const i = weightedIndex(rng, puzzle.parts.map((p) => p[1]));
    return packFn(puzzle.parts[i][0])(rng, null, recent, flags);
  }
  return packFn(puzzle.pack)(rng, learn || null, recent, flags);
}

/**
 * All the questions for one solve, made up front.
 * opts: a number (how many), or { count, intro, noBig, plainFirst, easy }.
 *   easy: only the gentlest facts of the pack (the First cube).
 *   intro: the puzzle's first ever solve. Plain a × b only, gentle facts first.
 *   noBig: tables packs leave out × 11 and × 12 (the warm-up, until it has two stars).
 *   plainFirst: how many opening turns are always plain a × b (default 3).
 */
export function buildQuestions(puzzleId, rng, learn, opts) {
  const puzzle = puzzleId && (puzzleId.fix || puzzleId.first) ? puzzleId : getPuzzle(puzzleId);
  if (!puzzle) throw new Error("Unknown puzzle: " + puzzleId);
  if (puzzle.fix) return buildFix(puzzle.keys, rng);
  let o = typeof opts === "number" ? { count: opts } : opts || {};
  if (puzzle.first) o = { ...o, intro: true, easy: puzzle.year < 5, noBig: puzzle.year === 3 };
  const n = o.count || puzzle.turns;
  if (puzzle.mode === "check" && n === CHECK.questions) return buildCheck(rng);
  const plainFirst = o.plainFirst == null ? 3 : o.plainFirst;
  const def = puzzle.pack !== "daily" && puzzle.mode !== "check" ? pooled(puzzle.pack) : null;
  if (def) {
    const facts = dealFacts(rng, def, learn, n, o);
    const seen = new Set();
    return facts.map((f, i) => {
      // A fact that comes round twice is asked the other way the second time.
      const form = o.intro || i < plainFirst ? "plain" : seen.has(f.key) ? "other" : null;
      seen.add(f.key);
      return def.make(rng, f, form);
    });
  }
  const out = [];
  const keys = [];
  for (let i = 0; i < n; i++) {
    const q = nextQuestion(puzzle.id, rng, learn, keys, { avoidAll: true, plain: !!o.intro || i < plainFirst });
    out.push(q);
    keys.push(q.key);
  }
  return out;
}

/** A question for a fact key. form: "plain" (a × b) or "other" (division or missing number). */
export function questionForKey(key, form = "plain", rng = Math.random) {
  const k = String(key);
  let m;
  if ((m = /^(\d+)x(\d+)$/.exec(k))) {
    const a = Number(m[1]), b = Number(m[2]);
    return tableQuestion(rng, { a: Math.min(a, b), b: Math.max(a, b), key: tKey(a, b) }, ALL_TABLES, form === "other" ? "other" : "plain");
  }
  if ((m = /^cube:(\d+)$/.exec(k))) return cubeQ(rng, { n: Number(m[1]), key: k }, form === "other" ? "other" : "plain");
  if ((m = /^prime:(\d+)$/.exec(k))) return primeYesNo(Number(m[1]));
  if ((m = /^tens:(\d+)x(\d+)$/.exec(k))) {
    const n = Number(m[1]), p = Number(m[2]);
    return { key: k, text: `${n} × ${p}`, answer: n * p, speak: `${n} times ${p}` };
  }
  if ((m = /^tens:(\d+)d(\d+)$/.exec(k))) {
    const big = Number(m[1]), p = Number(m[2]);
    return { key: k, text: `${big} ÷ ${p}`, answer: big / p, speak: `${big} divided by ${p}` };
  }
  if ((m = /^ooo:(.+)$/.exec(k))) {
    const text = m[1].replace(/([+−×÷])/g, " $1 ");
    return { key: k, text, answer: evaluate(text), speak: sayMaths(text) };
  }
  if ((m = /^(hcf|lcm):(\d+),(\d+)$/.exec(k))) {
    const a = Number(m[2]), b = Number(m[3]), g = gcd(a, b);
    return m[1] === "hcf"
      ? { key: k, text: `HCF ${a} and ${b}`, answer: g, speak: `highest common factor of ${a} and ${b}` }
      : { key: k, text: `LCM ${a} and ${b}`, answer: (a * b) / g, speak: `lowest common multiple of ${a} and ${b}` };
  }
  if ((m = /^pct:(\d+),(\d+)$/.exec(k))) return percentQ(Number(m[1]), Number(m[2]));
  if ((m = /^frac:(\d+),(\d+),(\d+)$/.exec(k))) return fracOfQ(Number(m[1]), Number(m[2]), Number(m[3]));
  if ((m = /^alg:(\d+)([+−])(\d+)=(\d+)$/.exec(k))) return algebraQ(Number(m[1]), m[2], Number(m[3]), Number(m[4]));
  if ((m = /^mean:([\d,]+)$/.exec(k))) {
    const nums = m[1].split(",").map(Number);
    return { key: k, text: "Mean: " + nums.join(", "), answer: nums.reduce((s, x) => s + x, 0) / nums.length, speak: "the mean of " + nums.join(", ") };
  }
  return null;
}

const factorPair = (n) => { for (let i = 2; i * i <= n; i++) if (n % i === 0) return [i, n / i]; return null; };
const factorsOf = (n) => Array.from({ length: n }, (_, i) => i + 1).filter((i) => n % i === 0);

/**
 * One line on how to work a question out, with the last step left for the player.
 * Times tables facts return null: those are for remembering, not for working out.
 */
export function methodFor(q) {
  const k = String(q && q.key), text = String((q && q.text) || "");
  let m;
  if ((m = /^pct:(\d+),(\d+)$/.exec(k))) {
    const p = Number(m[1]), n = Number(m[2]), ten = n / 10;
    if (p === 1) return `1% is one hundredth: ${n} ÷ 100.`;
    if (p === 10) return `10% is one tenth: ${n} ÷ 10.`;
    if (p === 50) return `50% is a half: ${n} ÷ 2.`;
    if (p === 25) return `25% is a quarter: ${n} ÷ 4.`;
    if (p === 75) return `A quarter is ${n} ÷ 4 = ${n / 4}. 75% is three of those: ${n / 4} × 3.`;
    if (p === 5) return `10% is ${n} ÷ 10 = ${ten}. 5% is half of that.`;
    if (p === 15) return `10% is ${ten} and 5% is ${ten / 2}. Add them.`;
    if (p === 90) return `10% is ${n} ÷ 10 = ${ten}. Take that away from ${n}.`;
    return `10% is ${n} ÷ 10 = ${ten}. Then ${ten} × ${p / 10}.`;
  }
  if ((m = /^frac:(\d+),(\d+),(\d+)$/.exec(k))) {
    const a = Number(m[1]), b = Number(m[2]), n = Number(m[3]);
    return a === 1 ? `Share ${n} into ${b} equal parts: ${n} ÷ ${b}.` : `One part is ${n} ÷ ${b} = ${n / b}. You need ${a} parts: ${n / b} × ${a}.`;
  }
  if ((m = /^alg:(\d+)([+−])(\d+)=(\d+)$/.exec(k))) {
    const a = Number(m[1]), plus = m[2] === "+", b = Number(m[3]), c = Number(m[4]);
    if (!b) return `${a}n means ${a} × n, so n is ${c} ÷ ${a}.`;
    const undo = plus ? `${c} − ${b}` : `${c} + ${b}`, was = plus ? `+ ${b}` : `− ${b}`;
    return a === 1 ? `Undo the ${was}: ${undo}.` : `Undo the ${was}: ${undo} = ${plus ? c - b : c + b}. Then ${plus ? c - b : c + b} ÷ ${a}.`;
  }
  if ((m = /^mean:([\d,]+)$/.exec(k))) {
    const nums = m[1].split(",").map(Number), sum = nums.reduce((s, x) => s + x, 0);
    return `${nums.join(" + ")} = ${sum}. There are ${nums.length} numbers, so ${sum} ÷ ${nums.length}.`;
  }
  if ((m = /^(hcf|lcm):(\d+),(\d+)$/.exec(k))) {
    const a = Math.min(Number(m[2]), Number(m[3])), b = Math.max(Number(m[2]), Number(m[3]));
    return m[1] === "hcf" ? `Factors of ${a}: ${factorsOf(a).join(", ")}. Which is the biggest that goes into ${b} too?`
      : `Count up in ${b}s: ${b}, ${b * 2}, ${b * 3}… Stop at the first one that ${a} goes into.`;
  }
  if (k.startsWith("ooo:")) {
    const spaced = k.slice(4).replace(/([+−×÷])/g, " $1 ");
    if ((m = /\(([^)]+)\)/.exec(spaced))) { const v = evaluate(m[1]); return `Brackets first: ${m[1]} = ${v}. Then ${spaced.replace(m[0], v)}.`; }
    if ((m = /(\d+)²/.exec(spaced))) { const v = Number(m[1]) ** 2; return `Squares first: ${m[1]}² = ${v}. Then ${spaced.replace(m[0], v)}.`; }
    const parts = spaced.match(/\d+ [×÷] \d+/g) || [];
    if (!parts.length) return null;
    return `${/÷/.test(parts[0]) ? "Divide" : "Times"} first: ${parts.map((p) => `${p} = ${evaluate(p)}`).join(" and ")}. Then ${parts.reduce((s, p) => s.replace(p, evaluate(p)), spaced)}.`;
  }
  if ((m = /^tens:(\d+)([xd])(\d+)$/.exec(k))) {
    const n = Number(m[1]), p = Number(m[3]), z = String(p).length - 1, places = `${z} place${z > 1 ? "s" : ""}`;
    if (text.startsWith("?")) return m[2] === "x" ? `Work backwards: ${n * p} ÷ ${p}. Every digit moves ${places} to the right.` : `Work backwards: ${n / p} × ${p}. Every digit moves ${places} to the left.`;
    if (/[×÷] \?/.test(text)) return "How many places have the digits moved? One place is 10, two is 100, three is 1000.";
    return m[2] === "x" ? `× ${p} moves every digit ${places} to the left. Zeros fill the gaps.` : `÷ ${p} moves every digit ${places} to the right.`;
  }
  if ((m = /^cube:(\d+)$/.exec(k))) {
    const n = Number(m[1]);
    return text.startsWith("?") ? "Which number times itself, then times itself again, makes this?" : `${n} × ${n} = ${n * n}. Then ${n * n} × ${n}.`;
  }
  if ((m = /^(\d+)x\1$/.exec(k)) && /²/.test(text)) return text.startsWith("?") ? `Which number times itself makes ${Number(m[1]) ** 2}?` : `${m[1]}² means ${m[1]} × ${m[1]}.`;
  if ((m = /^prime:(\d+)$/.exec(k))) {
    if (q.choices && q.choices.length > 2) return q.choices.filter((c) => c !== String(q.answer)).map((c) => { const f = factorPair(Number(c)); return `${c} = ${f[0]} × ${f[1]}`; }).join(", ") + ". So those are not prime.";
    const n = Number(m[1]), f = factorPair(n);
    return n === 1 ? "A prime number has exactly two factors. 1 has only one, so it is not prime." : f ? `${n} = ${f[0]} × ${f[1]}, so it is not prime.` : `Only 1 and ${n} divide into it, so ${n} is prime.`;
  }
  return null;
}

/** The pretend puzzle for a "Fix these" mini solve. Give it to solve.start(). */
export function fixPuzzle(keys) {
  const list = [...new Set((Array.isArray(keys) ? keys : []).map(String))].filter((k) => questionForKey(k)).slice(0, FIX.facts);
  const turns = list.length <= 1 ? 4 : FIX.turns;
  return {
    id: "fix", fix: true, keys: list, shelf: 0, title: "Fix these", short: "Your tricky facts, twice each.",
    type: FIX.type, turns, mode: "solve", input: list.length && list.every((k) => k.startsWith("prime:")) ? "choice" : "keypad",
    stars: starTargets("table", turns), crown: null, chainMs: chainWindow("table"), pace: "table", maxChars: 16, pack: "fix",
  };
}

/** Questions for a fix solve: each fact plain first, then the other way round. */
function buildFix(keys, rng) {
  const list = (keys || []).slice(0, FIX.facts);
  if (!list.length) return [];
  const turns = list.length <= 1 ? 4 : FIX.turns;
  const out = [];
  let round = 0;
  while (out.length < turns) {
    let order = shuffle(rng, list);
    if (out.length && order.length > 1 && order[0] === out[out.length - 1].key) order = order.slice(1).concat(order[0]);
    for (const k of order) {
      if (out.length >= turns) break;
      out.push(questionForKey(k, round % 2 ? "other" : "plain", rng));
    }
    round++;
  }
  return out;
}

/** "right", "wrong" or "partial" for what has been typed (keypad) or tapped (choice). */
export function checkAnswer(question, typed) {
  const t = String(typed == null ? "" : typed);
  const a = String(question.answer);
  if (question.choices) return t === a ? "right" : "wrong";
  if (t === a) return "right";
  if (t.length >= a.length) return "wrong";
  // Long answers: two digits that cannot be right are judged at once (99 for 132).
  if (a.length >= 3 && t.length >= 2 && !a.startsWith(t)) return "wrong";
  return "partial";
}

// ------------------------------------------------------------------------------------------------
// Self test: every answer is worked out again a different way.
// ------------------------------------------------------------------------------------------------

// A tiny calculator that reads the question text itself: + − × ÷, brackets, ² and ³.
function evaluate(text) {
  const src = text.replace(/\s+/g, "");
  let i = 0;
  const peek = () => src[i];
  function atom() {
    let v;
    if (peek() === "(") {
      i++;
      v = sum();
      if (peek() !== ")") throw new Error("missing )");
      i++;
    } else {
      const m = /^\d+/.exec(src.slice(i));
      if (!m) throw new Error("number expected at " + i + " in " + text);
      i += m[0].length;
      v = Number(m[0]);
    }
    while (peek() === "²" || peek() === "³") { v = peek() === "²" ? v * v : v * v * v; i++; }
    return v;
  }
  function product() {
    let v = atom();
    while (peek() === "×" || peek() === "÷") {
      const op = src[i++];
      const w = atom();
      if (op === "×") v *= w;
      else {
        if (w === 0 || v % w !== 0) throw new Error("division is not exact in " + text);
        v /= w;
      }
    }
    return v;
  }
  function sum() {
    let v = product();
    while (peek() === "+" || peek() === "−") {
      const op = src[i++];
      const w = product();
      v = op === "+" ? v + w : v - w;
    }
    return v;
  }
  const v = sum();
  if (i !== src.length) throw new Error("could not read all of " + text);
  return v;
}

function slowIsPrime(n) {
  if (n < 2) return false;
  let factors = 0;
  for (let d = 1; d <= n; d++) if (n % d === 0) factors++;
  return factors === 2;
}

function checkQuestion(q, puzzle) {
  const errs = [];
  if (!q || typeof q.text !== "string" || !q.text) return ["no text"];
  if (typeof q.key !== "string" || !q.key) errs.push("no key");
  if (typeof q.speak !== "string" || !q.speak) errs.push("no speak text");
  if (q.text.length > puzzle.maxChars) errs.push(`text too long (${q.text.length} > ${puzzle.maxChars})`);
  if (/[*/x-]/.test(q.text.replace(/prime|Mean|and|^\d+\/\d+ of/g, ""))) errs.push("plain keyboard symbol in text");

  if (puzzle.input === "choice") {
    if (!Array.isArray(q.choices) || q.choices.length < 2 || q.choices.length > 4) errs.push("needs 2 to 4 choices");
    else {
      if (new Set(q.choices).size !== q.choices.length) errs.push("duplicate choices");
      if (q.choices.filter((c) => c === q.answer).length !== 1) errs.push("answer must be in choices exactly once");
      if (q.choices.some((c) => typeof c !== "string")) errs.push("choices must be strings");
    }
    if (typeof q.answer !== "string") errs.push("choice answer must be a string");
  } else {
    if (q.choices) errs.push("keypad question has choices");
    if (!Number.isInteger(q.answer) || q.answer < 0 || q.answer > 9999) errs.push("answer is not a whole number 0..9999");
  }

  let m;
  try {
    if ((m = /^Is (\d+) prime\?$/.exec(q.text))) {
      const n = Number(m[1]);
      if (q.answer !== (slowIsPrime(n) ? "Yes" : "No")) errs.push("wrong prime answer");
      if (q.key !== "prime:" + n) errs.push("key does not match");
    } else if (q.text === "Which is prime?") {
      const primes = q.choices.filter((c) => slowIsPrime(Number(c)));
      if (primes.length !== 1 || primes[0] !== q.answer) errs.push("not exactly one prime tile");
      const nums = q.choices.map(Number);
      if (nums.some((n, i) => i > 0 && n <= nums[i - 1])) errs.push("tiles not in order");
    } else if ((m = /^(HCF|LCM) (\d+) and (\d+)$/.exec(q.text))) {
      const a = Number(m[2]), b = Number(m[3]);
      let want = 0;
      if (m[1] === "HCF") { for (let d = 1; d <= Math.min(a, b); d++) if (a % d === 0 && b % d === 0) want = d; }
      else { for (let k = Math.max(a, b); ; k++) if (k % a === 0 && k % b === 0) { want = k; break; } }
      if (q.answer !== want) errs.push(`wrong answer, should be ${want}`);
    } else if ((m = /^(\d+)% of (\d+)$/.exec(q.text))) {
      if (q.answer * 100 !== Number(m[1]) * Number(m[2])) errs.push("wrong percentage");
    } else if ((m = /^(\d+)\/(\d+) of (\d+)$/.exec(q.text))) {
      if (q.answer * Number(m[2]) !== Number(m[1]) * Number(m[3])) errs.push("wrong fraction of");
    } else if (q.find === "n") {
      const [left, right] = q.text.split("=");
      if (evaluate(left.replace(/(\d+)n/, `$1 × ${q.answer}`).replace("n", String(q.answer))) !== Number(right)) errs.push("n does not fit");
    } else if ((m = /^Mean: ([\d, ]+)$/.exec(q.text))) {
      const nums = m[1].split(", ").map(Number);
      const total = nums.reduce((s, n) => s + n, 0);
      if (nums.length < 3 || total % nums.length !== 0 || total / nums.length !== q.answer) errs.push("wrong mean");
    } else if (q.text.includes("=")) {
      if ((q.text.match(/\?/g) || []).length !== 1) errs.push("needs exactly one ?");
      const [left, right] = q.text.replace("?", `(${q.answer})`).split("=");
      if (evaluate(left) !== evaluate(right)) errs.push("the sides are not equal with this answer");
    } else {
      if (q.text.includes("?")) errs.push("stray ?");
      const want = evaluate(q.text);
      if (want !== q.answer) errs.push(`wrong answer, should be ${want}`);
    }
  } catch (e) {
    errs.push(e.message);
  }

  // Tables keys must name the two factors.
  if ((m = /^(\d+)x(\d+)$/.exec(q.key))) {
    const a = Number(m[1]), b = Number(m[2]);
    const nums = (q.text.match(/\d+/g) || []).map(Number).concat([Number(q.answer)]);
    if (a > b) errs.push("key not smallest first");
    if (!nums.includes(a * b) && !/²/.test(q.text)) errs.push("key product not in question");
    if (!nums.includes(a) || !nums.includes(b)) errs.push("key factors not in question");
  }
  return errs;
}

/** A small rng of its own so the self test needs nothing else. */
function testRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Makes thousands of questions for every puzzle and checks each one.
 * @returns {{ ok: boolean, total: number, failures: string[], packs: object }}
 */
export function selfTest(perPuzzle = 3000) {
  const failures = [];
  const packs = {};
  let total = 0;
  const fail = (id, msg) => { if (failures.length < 60) failures.push(`${id}: ${msg}`); else if (failures.length === 60) failures.push("…more"); };

  const titles = new Set();
  for (const p of PUZZLES) {
    if (p.title.length > 14) fail(p.id, `title longer than 14 characters: "${p.title}"`);
    if (titles.has(p.title)) fail(p.id, "title used twice");
    titles.add(p.title);
    if (p.mode === "solve" && !(p.stars[0] > p.stars[1] && p.stars[1] > p.stars[2])) fail(p.id, "star targets not in order");
    if (p.mode === "check" && !(p.stars[0] < p.stars[1] && p.stars[1] < p.stars[2])) fail(p.id, "check star targets not in order");
  }

  const everything = [...PUZZLES, ...[3, 4, 5, 6].map((y) => getPuzzle("daily-" + y))];
  let seed = 12345;
  for (const puzzle of everything) {
    const rng = testRng(seed++);
    const fakeLearn = { weight: (key) => 0.6 + ((key.length * 7 + key.charCodeAt(key.length - 1)) % 8) };
    const stats = { n: 0, maxChars: 0, distinctKeys: 0, otherShare: 0, onesShare: 0 };
    const keys = new Set();
    let other = 0, ones = 0, solveNo = 0;
    while (stats.n < perPuzzle) {
      // Play whole solves, sometimes with the learning engine and sometimes without.
      const learn = solveNo++ % 2 ? fakeLearn : null;
      const recent = [];
      for (let t = 0; t < puzzle.turns && stats.n < perPuzzle; t++) {
        let q;
        try {
          q = nextQuestion(puzzle.id, rng, learn, recent);
        } catch (e) {
          fail(puzzle.id, "threw " + e.message);
          stats.n = perPuzzle;
          break;
        }
        stats.n++;
        total++;
        for (const e of checkQuestion(q, puzzle)) fail(puzzle.id, `${e} [${q.text} -> ${q.answer}]`);
        if (recent.length && recent[recent.length - 1] === q.key) fail(puzzle.id, `same fact twice running [${q.text}]`);
        if (puzzle.mode === "check" && recent.includes(q.key)) fail(puzzle.id, `fact repeated in a check [${q.text}]`);
        if (puzzle.mode === "check" && !/^\d+ × \d+$/.test(q.text)) fail(puzzle.id, `check must be a × b [${q.text}]`);
        if (/[÷?]/.test(q.text) && !q.choices) other++;
        if (/^[01]x/.test(q.key) || /(^|[^\d])[01] ×|× [01]($|[^\d])/.test(q.text)) ones++;
        stats.maxChars = Math.max(stats.maxChars, q.text.length);
        keys.add(q.key);
        recent.push(q.key);
      }
    }
    stats.distinctKeys = keys.size;
    stats.otherShare = Math.round((other / stats.n) * 1000) / 1000;
    stats.onesShare = Math.round((ones / stats.n) * 1000) / 1000;
    if (stats.onesShare > 0.03) fail(puzzle.id, `too many × 0 or × 1 questions (${stats.onesShare})`);
    if (/^tables:|^all$/.test(puzzle.pack) && (stats.otherShare < 0.26 || stats.otherShare > 0.42)) {
      fail(puzzle.id, `division and missing-number share is ${stats.otherShare}, want about a third`);
    }
    packs[puzzle.id] = stats;
  }

  // Whole Tables Checks.
  const rng = testRng(777);
  const checkPuzzle = getPuzzle("check");
  for (let round = 0; round < 300; round++) {
    const list = buildQuestions("check", rng, null);
    total += list.length;
    if (list.length !== CHECK.questions) { fail("check", `built ${list.length} questions`); continue; }
    const count = {};
    const seen = new Set();
    for (const q of list) {
      for (const e of checkQuestion(q, checkPuzzle)) fail("check", `${e} [${q.text}]`);
      const m = /^(\d+) × (\d+)$/.exec(q.text);
      if (!m) { fail("check", `not a × b [${q.text}]`); continue; }
      const a = Number(m[1]), b = Number(m[2]);
      if (a < 2 || a > 12 || b < 2 || b > 12) fail("check", `out of range [${q.text}]`);
      if (seen.has(q.key)) fail("check", `repeat or reversed twin [${q.text}]`);
      seen.add(q.key);
      count[a] = (count[a] || 0) + 1;
    }
    for (const t of ALL_TABLES) {
      const c = count[t] || 0, [lo, hi] = CHECK.perTable[t];
      if (c < lo || c > hi) fail("check", `${t} times table has ${c} questions, want ${lo} to ${hi}`);
    }
  }

  // The daily is the same for everyone, whatever their learning history.
  for (const y of [3, 4, 5, 6]) {
    const a = buildQuestions("daily-" + y, testRng(99), null).map((q) => q.text).join("|");
    const b = buildQuestions("daily-" + y, testRng(99), { weight: () => 8 }).map((q) => q.text).join("|");
    if (a !== b) fail("daily-" + y, "questions change with the learning engine");
  }
  const d1 = dailyPuzzle(4, "2026-12-23"), d2 = dailyPuzzle(4, "2026-12-23"), d3 = dailyPuzzle(4, "2026-12-24");
  if (d1.seed !== d2.seed || d1.seed === d3.seed) fail("daily", "seed must depend on the date");

  return { ok: failures.length === 0, total, failures, packs };
}
