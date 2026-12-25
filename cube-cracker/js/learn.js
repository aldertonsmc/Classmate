// Cube Cracker: the learning engine. Remembers how quick and how sure the player is on every fact,
// so slow or wrong facts come round more often. The stats live in the save (store.js).

import { LEARN } from "./config.js";
import { getData, save } from "./store.js";
import { questionForKey } from "./questions.js";

// Answers given since the page opened, for the result screen. Not saved.
let session = [];

const facts = () => getData().facts;

// Saving the whole file on every answer can hitch a slow phone, so answers are saved in one go:
// a moment after the last one, and at once when the solve loop calls flush().
let saveT = null;
function saveSoon() {
  if (typeof setTimeout !== "function") { save(); return; }
  if (saveT) return;
  saveT = setTimeout(() => { saveT = null; save(); }, 1500);
  if (saveT && typeof saveT.unref === "function") saveT.unref();
}
/** Write any answers not yet saved. Returns false if the device refused the write. */
export function flush() {
  if (saveT) { clearTimeout(saveT); saveT = null; }
  return save();
}

/** The saved stats for a fact, or null if it has never been answered. */
export function stat(key) {
  return facts()[key] || null;
}

/**
 * Record one answered question. Call once, when the right answer finally goes in.
 * @param {string} key        the question's key
 * @param {number} ms         time spent on the question
 * @param {number} wrongCount wrong tries before the right one
 * @param {string} [text]     the question as shown, e.g. "56 ÷ 7"
 * @param {{hinted?: boolean, first?: boolean}} [how]  hinted: the game showed the answer, so the fact comes round again
 *                            soon, but it is not a mistake. A hint on the First cube is only learning the keys: not kept.
 */
export function record(key, ms, wrongCount = 0, text, { hinted = false, first = false } = {}) {
  if (hinted && first && !(wrongCount > 0)) return null;
  const all = facts();
  const now = Date.now();
  const took = Math.max(0, Math.min(LEARN.capMs, Math.round(Number(ms) || 0)));
  const wrong = Math.max(0, Math.floor(Number(wrongCount) || 0));
  let f = all[key];
  if (!f) {
    f = all[key] = { n: 0, wrong: 0, avgMs: took, lastSeen: now, miss: 0 };
  } else {
    f.avgMs = Math.round(f.avgMs + (took - f.avgMs) * LEARN.smooth);
  }
  f.n++;
  f.wrong += wrong > 0 ? 1 : 0;
  f.miss = Math.round((f.miss * LEARN.missDecay + (wrong > 0 ? 1 : hinted ? 0.5 : 0)) * 1000) / 1000;
  f.lastSeen = now;

  session.push({ key, ms: took, wrong, label: typeof text === "string" && text ? text : keyLabel(key), at: now });
  if (session.length > LEARN.sessionLog) session.splice(0, session.length - LEARN.sessionLog);
  saveSoon();
  return f;
}

/** "unseen", "learning", "steady" or "fast". */
export function level(key) {
  return levelOf(stat(key));
}

function levelOf(f) {
  if (!f || !f.n) return "unseen";
  if (f.avgMs <= LEARN.fastMs && f.miss < 0.3) return "fast";
  if (f.avgMs <= LEARN.steadyMs && f.miss < 0.7) return "steady";
  return "learning";
}

/**
 * How much to favour a fact when picking the next question. Bigger = more often.
 * Fast facts 1, steady about 1.8, unseen 3, learning 4 to 8.
 */
export function weight(key) {
  const f = stat(key);
  const lv = levelOf(f);
  if (lv === "unseen") return LEARN.weightUnseen;
  let w;
  if (lv === "fast") w = LEARN.weightFast;
  else if (lv === "steady") w = LEARN.weightSteady;
  else {
    const slow = Math.max(0, Math.min(1, (f.avgMs - LEARN.steadyMs) / (LEARN.capMs - LEARN.steadyMs)));
    w = LEARN.weightLearning + 2 * slow + 2 * Math.min(1, f.miss);
  }
  const days = (Date.now() - f.lastSeen) / 86400000;
  if (days > LEARN.restDays) w *= 1.3;
  return Math.max(0.6, Math.min(LEARN.weightMax, w));
}

/** A readable form of any question key: "7x8" -> "7 × 8". */
export function keyLabel(key) {
  const k = String(key);
  let m;
  if ((m = /^(\d+)x(\d+)$/.exec(k))) return `${m[1]} × ${m[2]}`;
  if ((m = /^cube:(\d+)$/.exec(k))) return `${m[1]}³`;
  if ((m = /^prime:(\d+)$/.exec(k))) return `Is ${m[1]} prime?`;
  if ((m = /^tens:(\d+)x(\d+)$/.exec(k))) return `${m[1]} × ${m[2]}`;
  if ((m = /^tens:(\d+)d(\d+)$/.exec(k))) return `${m[1]} ÷ ${m[2]}`;
  if ((m = /^ooo:(.+)$/.exec(k))) return m[1].replace(/([+−×÷])/g, " $1 ");
  if ((m = /^hcf:(\d+),(\d+)$/.exec(k))) return `HCF ${m[1]} and ${m[2]}`;
  if ((m = /^lcm:(\d+),(\d+)$/.exec(k))) return `LCM ${m[1]} and ${m[2]}`;
  if ((m = /^(pct|frac|alg):(.+)$/.exec(k))) { const q = questionForKey(k); return q ? q.text : k; }
  if ((m = /^mean:([\d,]+)$/.exec(k))) return "Mean: " + m[1].split(",").join(", ");
  return k;
}

const secs = (ms) => (Math.round(ms / 100) / 10).toFixed(1);

/**
 * The slowest facts, slowest first.
 * With `sinceSolveStart` (a Date.now() value): only answers from then on, one entry per fact.
 * Without it: all-time, by average speed.
 * @returns {Array<{ key, label, ms, wrong, text }>}
 */
export function slowest(n = 3, sinceSolveStart) {
  let rows;
  if (Number.isFinite(sinceSolveStart)) {
    const worst = new Map();
    for (const e of session) {
      if (e.at < sinceSolveStart) continue;
      const had = worst.get(e.key);
      if (!had || e.ms > had.ms) worst.set(e.key, e);
    }
    rows = [...worst.values()].map((e) => ({ key: e.key, label: e.label, ms: e.ms, wrong: e.wrong }));
  } else {
    const all = facts();
    rows = Object.keys(all).map((key) => ({ key, label: keyLabel(key), ms: all[key].avgMs, wrong: all[key].wrong }));
  }
  rows.sort((a, b) => b.ms - a.ms || b.wrong - a.wrong);
  return rows.slice(0, Math.max(0, n)).map((r) => ({ ...r, text: `${r.label} took ${secs(r.ms)} s` }));
}

/** Forget the in-memory answer log (the saved stats stay). */
export function resetSession() {
  session = [];
}

/**
 * The 12 × 12 table for the grown-ups screen: grid()[a - 1][b - 1].
 * Each cell: { a, b, key, level, n, wrong, avgMs }.
 */
export function grid() {
  const rows = [];
  for (let a = 1; a <= 12; a++) {
    const row = [];
    for (let b = 1; b <= 12; b++) {
      const key = a <= b ? `${a}x${b}` : `${b}x${a}`;
      const f = stat(key);
      row.push({ a, b, key, level: levelOf(f), n: f ? f.n : 0, wrong: f ? f.wrong : 0, avgMs: f ? f.avgMs : null, missed: !!(f && f.miss > 0) });
    }
    rows.push(row);
  }
  return rows;
}

// Everything that is not a times table, by topic, for the grown-ups screen. home/saves.js has the same list.
const TOPICS = { cube: "Cube numbers", prime: "Prime numbers", tens: "× and ÷ by 10, 100, 1,000", ooo: "Order of operations", hcf: "Highest common factor", lcm: "Lowest common multiple", pct: "Percentages", frac: "Fractions of amounts", alg: "Finding n", mean: "Finding the mean" };
/** [{ name, n, wrong }], the topic with the biggest share of misses first. */
export function topics() {
  const all = facts(), out = {};
  for (const key of Object.keys(all)) {
    const name = TOPICS[key.split(":")[0]], f = all[key]; if (!name || !key.includes(":") || !f.n) continue;
    const t = (out[name] = out[name] || { name, n: 0, wrong: 0 }); t.n += f.n; t.wrong += Math.min(f.n, f.wrong || 0);
  }
  return Object.values(out).sort((a, b) => b.wrong / b.n - a.wrong / a.n || b.n - a.n);
}

/** One plain line for grown-ups: "Quickest: 5 times table. Needs work: 7 × 8, 6 × 9." */
export function summary() {
  const g = grid();
  let quickest = null;
  const needs = [];
  let seen = 0;
  for (let t = 2; t <= 12; t++) {
    let n = 0, sum = 0;
    for (let b = 2; b <= 12; b++) {
      const c = g[t - 1][b - 1];
      if (c.level === "unseen") continue;
      n++;
      sum += c.avgMs;
      if (b >= t) {
        seen++;
        if (c.level === "learning" || c.missed) needs.push(c); // a miss not put right yet counts, as it does on the home screen
      }
    }
    // A table counts once at least half of it has been met.
    if (n >= 6 && (!quickest || sum / n < quickest.avg)) quickest = { t, avg: sum / n };
  }
  if (!seen) return "No facts yet. Solve a cube to fill the grid.";
  needs.sort((x, y) => weight(y.key) - weight(x.key) || y.avgMs - x.avgMs);
  const parts = [];
  if (quickest) parts.push(`Quickest: ${quickest.t} times table.`);
  if (needs.length) parts.push("Needs work: " + needs.slice(0, 3).map((c) => keyLabel(c.key)).join(", ") + ".");
  else parts.push(quickest ? "Nothing needs work right now." : "Keep going to see more here.");
  return parts.join(" ");
}
