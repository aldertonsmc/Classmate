// Cube Cracker: the save file. One JSON object under SAVE_KEY in localStorage.
// In Node, or when localStorage is blocked, it lives in memory instead.

import {
  SAVE_KEY, SAVE_VERSION, DEFAULT_NAME, MAX_SOLVES_KEPT, UNLOCK_STARS, UNLOCK_CRACKED, SHELVES, CHECK, REWARDS,
} from "./config.js";
import { PUZZLES, getPuzzle } from "./questions.js";

// ------------------------------------------------------------------------------------------------
// Storage (guarded)
// ------------------------------------------------------------------------------------------------

const memory = new Map();

function storage() {
  try {
    if (typeof localStorage !== "undefined" && localStorage) return localStorage;
  } catch (e) { /* blocked */ }
  return null;
}

function readRaw(key) {
  const ls = storage();
  if (ls) {
    try { return ls.getItem(key); } catch (e) { /* fall through */ }
  }
  return memory.has(key) ? memory.get(key) : null;
}

function writeRaw(key, value) {
  memory.set(key, value);
  const ls = storage();
  if (!ls) return true;
  try { ls.setItem(key, value); return true; } catch (e) { return false; }
}

function removeRaw(key) {
  memory.delete(key);
  const ls = storage();
  if (ls) { try { ls.removeItem(key); } catch (e) { /* ignore */ } }
}

// ------------------------------------------------------------------------------------------------
// Shape and cleaning
// ------------------------------------------------------------------------------------------------

function fresh() {
  return {
    v: SAVE_VERSION,
    profile: { name: DEFAULT_NAME, year: null, muted: false, skin: "classic", mat: "studio" },
    puzzles: {},
    facts: {},
    // date: the last day the Daily was STARTED. ms: its time, or null if that go was not finished.
    daily: { date: null, ms: null, streak: 0, bestStreak: 0, year: null, chain: 0, pen: 0 },
  };
}

function emptyStats() {
  return { solves: [], count: 0, best: null, bestAo5: null, stars: 0, checks: [], bestScore: null, bestSplits: null, crown: false, bestChain: 0 };
}

const isObj = (x) => x !== null && typeof x === "object" && !Array.isArray(x);
const posInt = (x) => (Number.isFinite(x) && x > 0 ? Math.round(x) : null);
const count = (x) => (Number.isFinite(x) && x > 0 ? Math.min(1e6, Math.floor(x)) : 0);
const MAX_MS = 3600000;   // an hour: anything longer is not a real solve
/** A time as whole hundredths (cut, like the timer shows), or null. */
const hund = (x) => {
  if (!Number.isFinite(x) || x <= 0 || x >= MAX_MS) return null;
  const v = Math.floor(Math.round(x) / 10) * 10;
  return v > 0 ? v : null;
};
const isDate = (s) => {
  const m = typeof s === "string" && /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  return !!m && +m[2] >= 1 && +m[2] <= 12 && +m[3] >= 1 && +m[3] <= 31;
};
function cleanSplits(a) {
  if (!Array.isArray(a) || !a.length || a.length > 80) return null;
  const out = [];
  for (const x of a) {
    if (!Number.isFinite(x) || x < 0 || x >= MAX_MS) return null;
    out.push(Math.max(out.length ? out[out.length - 1] : 0, Math.floor(x / 10) * 10));
  }
  return out;
}

function cleanName(name) {
  if (typeof name !== "string") return DEFAULT_NAME;
  const n = name.replace(/[\u0000-\u001f<>]/g, "").trim().slice(0, 12).trim();
  return n || DEFAULT_NAME;
}

function cleanYear(y) {
  const n = Number(y);
  return y !== null && Number.isInteger(n) && n >= 3 && n <= 6 ? n : null;
}

/** Turn anything that came out of storage into a safe, complete save. */
function sanitise(raw) {
  const d = fresh();
  if (!isObj(raw)) return d;
  if (isObj(raw.profile)) {
    d.profile.name = cleanName(raw.profile.name);
    d.profile.year = cleanYear(raw.profile.year);
    d.profile.muted = raw.profile.muted === true;
    if (REWARDS.skins.some((x) => x.id === raw.profile.skin)) d.profile.skin = raw.profile.skin;
    if (REWARDS.mats.some((x) => x.id === raw.profile.mat)) d.profile.mat = raw.profile.mat;
  }
  if (isObj(raw.puzzles)) {
    for (const id of Object.keys(raw.puzzles)) {
      const p = raw.puzzles[id];
      if (!isObj(p)) continue;
      const s = emptyStats();
      if (Array.isArray(p.solves)) {
        s.solves = p.solves
          .filter((x) => isObj(x) && hund(x.ms))
          .map((x) => ({ ms: hund(x.ms), date: isDate(x.date) ? x.date.slice(0, 10) : null, chain: count(x.chain), pen: count(x.pen) }))
          .slice(-MAX_SOLVES_KEPT);
      }
      if (Array.isArray(p.checks)) {
        s.checks = p.checks
          .filter((x) => isObj(x) && Number.isFinite(x.score))
          .map((x) => ({ score: Math.min(count(x.score), count(x.total) || 25), total: count(x.total) || 25, ms: hund(x.ms), date: isDate(x.date) ? x.date.slice(0, 10) : null }))
          .slice(-MAX_SOLVES_KEPT);
      }
      s.count = Math.max(count(p.count), s.solves.length, s.checks.length);
      s.best = hund(p.best);
      s.bestAo5 = hund(p.bestAo5);
      s.bestScore = Number.isFinite(p.bestScore) && p.bestScore >= 0 ? Math.min(1000, Math.floor(p.bestScore)) : null;
      s.bestSplits = s.best ? cleanSplits(p.bestSplits) : null;
      s.bestChain = Math.max(count(p.bestChain), ...s.solves.map((x) => x.chain), 0);
      // Stars are always worked out again from the bests, so tuning the targets later just works.
      const puzzle = getPuzzle(id);
      s.stars = puzzle ? starsFor(puzzle, puzzle.mode === "check" ? s.bestScore : s.best) : 0;
      s.crown = !!puzzle && crownFor(puzzle, s.best);
      d.puzzles[id] = s;
    }
  }
  if (isObj(raw.facts)) {
    for (const key of Object.keys(raw.facts)) {
      const f = raw.facts[key];
      if (!isObj(f) || !count(f.n)) continue;
      d.facts[key] = {
        n: count(f.n),
        wrong: count(f.wrong),
        avgMs: posInt(f.avgMs) || 0,
        lastSeen: Number.isFinite(f.lastSeen) ? f.lastSeen : 0,
        miss: Number.isFinite(f.miss) && f.miss > 0 ? Math.min(5, f.miss) : 0,
      };
    }
  }
  if (isObj(raw.daily)) {
    d.daily.date = isDate(raw.daily.date) ? raw.daily.date.slice(0, 10) : null;
    d.daily.ms = d.daily.date ? hund(raw.daily.ms) : null;
    d.daily.streak = d.daily.date ? Math.min(3660, Math.max(1, count(raw.daily.streak))) : 0;
    d.daily.bestStreak = Math.min(3660, Math.max(count(raw.daily.bestStreak), d.daily.streak));
    d.daily.year = cleanYear(raw.daily.year);
    d.daily.chain = count(raw.daily.chain);
    d.daily.pen = count(raw.daily.pen);
  }
  return d;
}

// A save written by a NEWER version of the game (a stale copy of the game can meet one after an update):
// we play from the parts we understand and write everything else back untouched.
let newer = null;
function withNewer(out) {
  if (!newer) return out;
  const merged = { ...newer, ...out, v: Math.max(Number(newer.v) || 0, out.v) };
  for (const k of ["profile", "daily"]) if (isObj(newer[k])) merged[k] = { ...newer[k], ...out[k] };
  if (isObj(newer.puzzles)) {
    merged.puzzles = { ...newer.puzzles };
    for (const id of Object.keys(out.puzzles)) merged.puzzles[id] = isObj(newer.puzzles[id]) ? { ...newer.puzzles[id], ...out.puzzles[id] } : out.puzzles[id];
  }
  return merged;
}

// ------------------------------------------------------------------------------------------------
// Load, save, reset
// ------------------------------------------------------------------------------------------------

let data = null;
let lastSaveOk = true;
let openGo = null;        // the date of a Daily that was started in this page and is still being played
let memo = null;          // the last result saved by the solve loop, so a second call cannot save it twice

/** Read the save from storage (again). Never throws; a broken save gives a clean start. */
export function load() {
  const text = readRaw(SAVE_KEY);
  newer = null; openGo = null; memo = null;
  if (text == null || text === "") {
    data = fresh();
    return data;
  }
  try {
    const raw = JSON.parse(text);
    if (!isObj(raw)) throw new Error("not an object");
    data = sanitise(raw);
    if (Number.isFinite(raw.v) && raw.v > SAVE_VERSION) newer = raw;
  } catch (e) {
    writeRaw(SAVE_KEY + ".bad", String(text).slice(0, 200000));   // keep it, just in case
    data = fresh();
  }
  return data;
}

export function save() {
  if (!data) return false;
  try {
    lastSaveOk = writeRaw(SAVE_KEY, JSON.stringify(withNewer(data)));
  } catch (e) {
    lastSaveOk = false;
  }
  return lastSaveOk;
}

/** False after a write to the device failed (storage full or blocked). The game plays on from memory. */
export function saveOk() {
  return lastSaveOk;
}

/** Wipe everything and start again. */
export function reset() {
  removeRaw(SAVE_KEY);
  removeRaw(SAVE_KEY + ".bad");
  newer = null; openGo = null; memo = null;
  data = fresh();
  save();
  return data;
}

export function getData() {
  return data || load();
}

// ------------------------------------------------------------------------------------------------
// Profile
// ------------------------------------------------------------------------------------------------

export function getProfile() {
  return getData().profile;
}

/** setProfile({ name, year, muted }): any of the three. Saves. */
export function setProfile(patch) {
  const p = getData().profile;
  if (isObj(patch)) {
    if ("name" in patch) p.name = cleanName(patch.name);
    if ("year" in patch) p.year = cleanYear(patch.year);
    if ("muted" in patch) p.muted = !!patch.muted;
  }
  save();
  return p;
}

// ------------------------------------------------------------------------------------------------
// Times
// ------------------------------------------------------------------------------------------------

/** "YYYY-MM-DD" for a Date (default now), in local time. */
export function todayString(date) {
  const d = date instanceof Date ? date : new Date();
  const two = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
}

function dayNumber(dateString) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateString || "");
  if (!m) return NaN;
  return Math.round(Date.UTC(+m[1], +m[2] - 1, +m[3]) / 86400000);
}

/** A time cut to whole hundredths, as the timer shows it. Do this once, then compare. */
export function floorTime(ms) {
  return Number.isFinite(ms) ? Math.floor(Math.max(0, ms) / 10) * 10 : ms;
}

/** The gap between two times, for "0.42 faster": always positive, hundredths, e.g. "0.42" or "1:02.50". */
export function formatDiff(ms) {
  return formatTime(Math.round(Math.abs(ms) / 10) * 10);
}

/** 12340 -> "12.34", 62340 -> "1:02.34". Hundredths are cut, not rounded, like a real timer. */
export function formatTime(ms) {
  if (!Number.isFinite(ms) || ms < 0) return "--.--";
  const hund = Math.floor(ms / 10);
  const h = String(hund % 100).padStart(2, "0");
  const secs = Math.floor(hund / 100);
  if (secs < 60) return `${secs}.${h}`;
  return `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, "0")}.${h}`;
}

/**
 * Average of 5, the speedcubing way: take the last five solves, drop the fastest and the slowest,
 * and take the mean of the other three. Null if there are fewer than five.
 * @param {Array<{ms:number}|number>} solves oldest first
 */
export function ao5(solves) {
  if (!Array.isArray(solves)) return null;
  const all = solves.map((s) => (typeof s === "number" ? s : s && s.ms)).filter((n) => Number.isFinite(n));
  if (all.length < 5) return null;
  const times = all.slice(-5);
  let lo = 0, hi = 0;
  for (let i = 1; i < 5; i++) {
    if (times[i] < times[lo]) lo = i;
    if (times[i] >= times[hi]) hi = i;      // on a tie the later one is dropped as the slowest
  }
  if (lo === hi) hi = lo === 4 ? 3 : 4;      // all five the same
  const used = times.filter((_, i) => i !== lo && i !== hi);
  const value = Math.round((used[0] + used[1] + used[2]) / 30) * 10;   // to the nearest hundredth, as in real speedcubing
  return { value, used, dropped: [lo, hi], times };
}

// ------------------------------------------------------------------------------------------------
// Stars
// ------------------------------------------------------------------------------------------------

/**
 * Stars for a time in ms (solve mode) or a score (check mode).
 * Solve mode: 1 star for cracking it at any time, 2 and 3 for beating stars[1] and stars[2].
 */
export function starsFor(puzzle, value) {
  const p = typeof puzzle === "string" ? getPuzzle(puzzle) : puzzle;
  if (!p || !Array.isArray(p.stars) || !Number.isFinite(value) || value === null) return 0;
  if (p.mode === "check") {
    let stars = 0;
    for (const target of p.stars) if (value >= target) stars++;
    return stars;
  }
  if (!(value > 0)) return 0;
  return 1 + (value <= p.stars[1] ? 1 : 0) + (value <= p.stars[2] ? 1 : 0);
}

/** Is this time a crown time (well under the 3 star time)? */
export function crownFor(puzzle, ms) {
  const p = typeof puzzle === "string" ? getPuzzle(puzzle) : puzzle;
  return !!p && p.mode !== "check" && Number.isFinite(p.crown) && Number.isFinite(ms) && ms > 0 && ms <= p.crown;
}

/** What each star takes, for the pre-solve sheet. */
export function starGoals(puzzle) {
  const p = typeof puzzle === "string" ? getPuzzle(puzzle) : puzzle;
  if (!p) return [];
  if (p.mode === "check") return p.stars.map((score, i) => ({ stars: i + 1, score, text: score + " out of " + CHECK.questions }));
  const goals = [
    { stars: 1, text: "Crack it" },
    { stars: 2, ms: p.stars[1], text: formatTime(p.stars[1]) },
    { stars: 3, ms: p.stars[2], text: formatTime(p.stars[2]) },
  ];
  if (Number.isFinite(p.crown)) goals.push({ crown: true, ms: p.crown, text: formatTime(p.crown) });
  return goals;
}

export function puzzleStats(id) {
  const key = id && typeof id === "object" ? id.id : id;
  return getData().puzzles[key] || emptyStats();
}

/** Has this puzzle been cracked? A Tables Check needs 15 or more; any finished solve counts. */
export function isCracked(id) {
  const key = id && typeof id === "object" ? id.id : id;
  const s = getData().puzzles[key];
  if (!s) return false;
  const p = getPuzzle(key);
  if (p && p.mode === "check") return s.bestScore != null && s.bestScore >= CHECK.crackScore;
  return s.best != null;
}

function statsForWrite(id) {
  const d = getData();
  if (!d.puzzles[id]) d.puzzles[id] = emptyStats();
  return d.puzzles[id];
}

export function shelfStars(shelf) {
  let have = 0, max = 0, cracked = 0, puzzles = 0;
  for (const p of PUZZLES) {
    if (p.shelf !== shelf) continue;
    max += 3; puzzles++;
    have += puzzleStats(p.id).stars;
    if (isCracked(p.id)) cracked++;
  }
  return { have, max, cracked, puzzles };
}

export function totalStars() {
  let n = 0;
  for (const p of PUZZLES) n += puzzleStats(p.id).stars;
  return n;
}

// ------------------------------------------------------------------------------------------------
// Results
// ------------------------------------------------------------------------------------------------

const NEUTRAL = () => ({ newBest: false, prevBest: null, ao5: null, newBestAo5: false, starsBefore: 0, starsAfter: 0, firstSolve: false, count: 0, crown: false, crownBefore: false, crownAfter: false, unlocked: [], rewards: [] });

function openShelves() {
  return SHELVES.filter((s) => starsStillNeeded(s.shelf) === 0 && crackedStillNeeded(s.shelf) === 0).map((s) => s.shelf);
}
function earnedIds() {
  const r = rewards();
  return new Set([...r.skins.filter((x) => x.earned).map((x) => "skin:" + x.id), ...r.mats.filter((x) => x.earned).map((x) => "mat:" + x.id)]);
}
/** Run `change`, then say which shelves opened and which rewards were earned because of it. */
function watching(change) {
  const openBefore = new Set(openShelves()), had = earnedIds();
  const out = change();
  out.unlocked = SHELVES.filter((s) => !openBefore.has(s.shelf) && openShelves().includes(s.shelf))
    .map((s) => ({ shelf: s.shelf, title: s.title, blurb: s.blurb, type: s.type }));
  const r = rewards();
  out.rewards = [
    ...r.skins.filter((x) => x.earned && !had.has("skin:" + x.id)).map((x) => ({ kind: "skin", id: x.id, name: x.name })),
    ...r.mats.filter((x) => x.earned && !had.has("mat:" + x.id)).map((x) => ({ kind: "mat", id: x.id, name: x.name })),
  ];
  return out;
}
// The solve loop saves a result and puts the answer on it. If older code then saves the same result
// again, hand back the same answer instead of counting it twice.
function sameAsMemo(kind, id, value) {
  return memo && memo.kind === kind && (kind === "daily" || memo.id === id) && memo.value === value && Date.now() - memo.at < 5000 ? memo.out : null;
}

/**
 * Save one finished solve. `ms` is the final time with penalties already added.
 * `splits`: the clock (ms) as each turn landed; kept for the best solve, for the ghost.
 * @returns {{ newBest, prevBest, ao5, newBestAo5, starsBefore, starsAfter, firstSolve, count,
 *             crown, crownBefore, crownAfter, unlocked, rewards }}
 */
export function recordSolve(puzzleId, { ms, chain = 0, penalties = 0, date, splits } = {}) {
  const time = hund(ms);
  if (!time) throw new Error("recordSolve needs a time in ms");
  const puzzle = getPuzzle(puzzleId);
  if (puzzleId === "fix" || (puzzle && puzzle.daily)) return NEUTRAL();
  if (!splits) { const same = sameAsMemo("solve", puzzleId, time); if (same) return same; }
  const out = watching(() => {
    const s = statsForWrite(puzzleId);
    const prevBest = s.best;
    const prevBestAo5 = s.bestAo5;
    const starsBefore = s.stars;
    const crownBefore = !!s.crown;
    const firstSolve = s.count === 0;

    s.solves.push({ ms: time, date: isDate(date) ? date.slice(0, 10) : todayString(), chain: count(chain), pen: count(penalties) });
    if (s.solves.length > MAX_SOLVES_KEPT) s.solves.splice(0, s.solves.length - MAX_SOLVES_KEPT);
    s.count++;
    s.bestChain = Math.max(s.bestChain || 0, count(chain));

    const newBest = prevBest === null || time < prevBest;
    if (newBest) { s.best = time; s.bestSplits = cleanSplits(splits); }
    const avg = ao5(s.solves);
    const newBestAo5 = !!avg && (prevBestAo5 === null || avg.value < prevBestAo5);
    if (newBestAo5) s.bestAo5 = avg.value;
    s.stars = puzzle ? Math.max(starsFor(puzzle, s.best), 0) : 0;
    s.crown = !!puzzle && crownFor(puzzle, s.best);
    return { newBest, prevBest, ao5: avg, newBestAo5, starsBefore, starsAfter: s.stars, firstSolve, count: s.count,
      crown: !!puzzle && crownFor(puzzle, time), crownBefore, crownAfter: s.crown };
  });
  save();
  if (splits) memo = { kind: "solve", id: puzzleId, value: time, at: Date.now(), out };
  return out;
}

/**
 * Save one Tables Check result (score out of 25).
 * @returns {{ newBest, prevBest, starsBefore, starsAfter, firstSolve, score, total, cracked, unlocked, rewards }}
 */
export function recordCheck(puzzleId, { score, total = 25, ms = null, date, fromSolve = false } = {}) {
  if (!Number.isFinite(score)) throw new Error("recordCheck needs a score");
  const sc = Math.max(0, Math.min(total, Math.floor(score)));
  if (!fromSolve) { const same = sameAsMemo("check", puzzleId, sc); if (same) return same; }
  const out = watching(() => {
    const s = statsForWrite(puzzleId);
    const puzzle = getPuzzle(puzzleId);
    const prevBest = s.bestScore;
    const starsBefore = s.stars;
    const firstSolve = s.count === 0;

    s.checks.push({ score: sc, total, ms: hund(ms), date: isDate(date) ? date.slice(0, 10) : todayString() });
    if (s.checks.length > MAX_SOLVES_KEPT) s.checks.splice(0, s.checks.length - MAX_SOLVES_KEPT);
    s.count++;
    const newBest = prevBest === null || sc > prevBest;
    if (newBest) s.bestScore = sc;
    s.stars = puzzle ? starsFor(puzzle, s.bestScore) : 0;
    return { newBest, prevBest, starsBefore, starsAfter: s.stars, firstSolve, score: sc, total, cracked: sc >= CHECK.crackScore };
  });
  save();
  if (fromSolve) memo = { kind: "check", id: puzzleId, value: sc, at: Date.now(), out };
  return out;
}

/**
 * The Daily is one go a day. Call this at GO. The day now counts for the streak, finished or not.
 * A streak carries on only if the last Daily played was yesterday.
 * @returns {{ ok, practice, streak, prevStreak, bestStreak, newBestStreak, rewards }}
 *   ok false + practice true: today's go has been used; play on, but nothing will be saved.
 */
export function startDaily({ date, year = null } = {}) {
  const d = getData().daily;
  const day = isDate(date) ? date.slice(0, 10) : todayString();
  const prevStreak = dailyStatus(day).streak;
  if (d.date === day) return { ok: false, practice: true, streak: d.streak, prevStreak, bestStreak: d.bestStreak, newBestStreak: false, rewards: [] };
  const out = watching(() => {
    const gap = d.date ? dayNumber(day) - dayNumber(d.date) : NaN;
    const streak = gap === 1 ? d.streak + 1 : 1;
    const newBestStreak = streak > d.bestStreak;
    d.date = day;
    d.ms = null;
    d.streak = streak;
    d.bestStreak = Math.max(d.bestStreak, streak);
    d.year = cleanYear(year);
    d.chain = 0; d.pen = 0;
    return { ok: true, practice: false, streak, prevStreak, bestStreak: d.bestStreak, newBestStreak };
  });
  delete out.unlocked;
  openGo = day;
  save();
  return out;
}

/** The Daily being played was left (quit, restart). Today's go stays used, with no time. */
export function abandonDaily() {
  openGo = null;
}

/**
 * Save the time of today's Daily Scramble. Only the first go of a day counts, and only if it was
 * played in one go from startDaily(). (Called without startDaily it starts and finishes at once.)
 * @returns {{ alreadyDone, streak, prevStreak, bestStreak, newBestStreak, ms, unfinished }}
 */
export function recordDaily({ date, ms, chain = 0, penalties = 0, year = null } = {}) {
  const d = getData().daily;
  const day = isDate(date) ? date.slice(0, 10) : todayString();
  const time = hund(ms);
  if (!time) throw new Error("recordDaily needs a time in ms");
  const same = sameAsMemo("daily", day, time);
  if (same) return same;
  let started = null;
  if (d.date !== day) started = startDaily({ date: day, year });
  if (openGo !== day || d.ms != null) {
    return { alreadyDone: true, streak: d.streak, prevStreak: d.streak, bestStreak: d.bestStreak, newBestStreak: false, ms: d.ms, unfinished: d.ms == null, rewards: [] };
  }
  openGo = null;
  d.ms = time;
  d.chain = count(chain);
  d.pen = count(penalties);
  if (cleanYear(year)) d.year = cleanYear(year);
  save();
  const out = {
    alreadyDone: false, streak: d.streak, prevStreak: started ? started.prevStreak : d.streak, bestStreak: d.bestStreak,
    newBestStreak: started ? started.newBestStreak : false, ms: time, unfinished: false, rewards: started ? started.rewards : [],
  };
  // (only a go that the solve loop started is remembered, so plain calls for other days still count)
  if (!started) memo = { kind: "daily", id: day, value: time, at: Date.now(), out };
  return out;
}

/**
 * Where the daily stands today. The streak counts days played and shows 0 once a day has been missed.
 * state: "new" (not played today), "done" (finished, ms is the time), "unfinished" (started, then left).
 */
export function dailyStatus(today) {
  const d = getData().daily;
  const day = isDate(today) ? today.slice(0, 10) : todayString();
  const startedToday = d.date === day;
  const doneToday = startedToday && d.ms != null;
  const playing = startedToday && openGo === day && !doneToday;
  const gap = d.date ? dayNumber(day) - dayNumber(d.date) : NaN;
  const alive = gap === 0 || gap === 1;
  return {
    doneToday,
    startedToday,
    usedToday: startedToday,
    playing,
    state: doneToday ? "done" : startedToday ? "unfinished" : "new",
    ms: doneToday ? d.ms : null,
    streak: alive ? d.streak : 0,
    bestStreak: d.bestStreak,
    date: d.date,
  };
}

// ------------------------------------------------------------------------------------------------
// Rewards: skins earned with stars, mats earned with Daily streaks
// ------------------------------------------------------------------------------------------------

/** Everything for a "Cube bag" screen. `next` is the nearest thing still to earn. */
export function rewards() {
  const d = getData(), stars = totalStars(), best = d.daily.bestStreak;
  const skins = REWARDS.skins.map((x) => ({ ...x, earned: stars >= x.stars, chosen: d.profile.skin === x.id, starsLeft: Math.max(0, x.stars - stars) }));
  const mats = REWARDS.mats.map((x) => ({ ...x, earned: best >= x.streak, chosen: d.profile.mat === x.id, daysLeft: Math.max(0, x.streak - best) }));
  const ns = skins.find((x) => !x.earned), nm = mats.find((x) => !x.earned);
  let next = null;
  if (ns) next = { kind: "skin", id: ns.id, name: ns.name, left: ns.starsLeft, text: `${ns.starsLeft} more ★ for the ${ns.name} cube` };
  else if (nm) next = { kind: "mat", id: nm.id, name: nm.name, left: nm.daysLeft, text: `${nm.streak} day streak for the ${nm.name} mat` };
  return { skins, mats, next, nextMat: nm ? { kind: "mat", id: nm.id, name: nm.name, left: nm.daysLeft, text: `${nm.streak} day streak for the ${nm.name} mat` } : null };
}

export function setSkin(id) {
  const x = rewards().skins.find((k) => k.id === id);
  if (!x || !x.earned) return false;
  getData().profile.skin = id;
  save();
  return true;
}

export function setMat(id) {
  const x = rewards().mats.find((k) => k.id === id);
  if (!x || !x.earned) return false;
  getData().profile.mat = id;
  save();
  return true;
}

export function currentSkin() {
  const r = rewards().skins;
  return r.find((x) => x.chosen && x.earned) || r[0];
}

export function currentMat() {
  const r = rewards().mats;
  return r.find((x) => x.chosen && x.earned) || r[0];
}

// ------------------------------------------------------------------------------------------------
// Opening shelves
// ------------------------------------------------------------------------------------------------

function playerYear() {
  return getData().profile.year || 3;
}

function starsStillNeeded(shelf) {
  if (shelf <= playerYear()) return 0;
  const need = UNLOCK_STARS[shelf] || 0;
  return Math.max(0, need - shelfStars(shelf - 1).have);
}
function crackedStillNeeded(shelf) {
  if (shelf <= playerYear()) return 0;
  const need = UNLOCK_CRACKED[shelf] || 0;
  return Math.max(0, need - shelfStars(shelf - 1).cracked);
}

/**
 * How far a shelf is from opening. It needs stars AND puzzles cracked on the shelf before it.
 * text is for a child, e.g. "2 more ★ to open 3 × 3 cubes" ("" when open).
 */
export function unlockProgress(shelf) {
  const info = SHELVES.find((s) => s.shelf === shelf);
  const before = SHELVES.find((s) => s.shelf === shelf - 1);
  const mine = shelf <= playerYear();
  const have = shelfStars(shelf - 1);
  const starsLeft = starsStillNeeded(shelf), crackedLeft = crackedStillNeeded(shelf);
  const what = info ? info.blurb : "the next shelf";
  let text = "";
  if (crackedLeft > 0 && starsLeft <= crackedLeft) text = `Crack ${crackedLeft} more ${before ? before.title : ""} ${crackedLeft === 1 ? "cube" : "cubes"} to open ${what}`.replace("  ", " ");
  else if (starsLeft > 0) text = `${starsLeft} more ★ to open ${what}`;
  return {
    shelf, title: info ? info.title : "", blurb: info ? info.blurb : "", type: info ? info.type : null,
    open: starsLeft === 0 && crackedLeft === 0,
    starsNeeded: mine ? 0 : UNLOCK_STARS[shelf] || 0, starsHave: have.have, starsLeft,
    crackedNeeded: mine ? 0 : UNLOCK_CRACKED[shelf] || 0, crackedHave: have.cracked, crackedLeft,
    text,
  };
}

/** The next shelf that is still locked, or null. */
export function nextLockedShelf() {
  for (const s of SHELVES) {
    const u = unlockProgress(s.shelf);
    if (!u.open) return u;
  }
  return null;
}

/**
 * Is this puzzle open to play? The player's own year and below are open. A later shelf opens
 * when the player has enough stars on the shelf before it. (A second argument is ignored.)
 */
export function isOpen(puzzle) {
  const p = typeof puzzle === "string" ? getPuzzle(puzzle) : puzzle;
  if (!p) return false;
  if (p.daily) return true;
  if (p.fix) return true;
  return starsStillNeeded(p.shelf) === 0 && crackedStillNeeded(p.shelf) === 0;
}

/** Short text for a locked puzzle, e.g. "3 more ★ on Year 3". Empty when it is open. */
export function openHint(puzzle) {
  const p = typeof puzzle === "string" ? getPuzzle(puzzle) : puzzle;
  if (!p || p.daily) return "";
  const left = starsStillNeeded(p.shelf), crack = crackedStillNeeded(p.shelf);
  if (left === 0 && crack === 0) return "";
  const before = SHELVES.find((s) => s.shelf === p.shelf - 1);
  const where = before ? before.title : "the shelf before";
  if (crack > 0 && left <= crack) return `Crack ${crack} more on ${where}`;
  return `${left} more ★ on ${where}`;
}
