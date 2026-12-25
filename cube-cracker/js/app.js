// Cube Cracker: screens and flow. First run, shelf, pre-solve sheet, solve, result, grown-ups.
import { GAME_NAME, DEFAULT_NAME, SHELVES, PENALTY_MS, CHECK } from "./config.js";
import { scramble, invert, makeRng, sizeOfType } from "./cube.js";
import * as Q from "./questions.js";
import * as store from "./store.js";
import * as learn from "./learn.js";
import audio from "./audio.js";
import { createSolve } from "./solve.js";
import { drawShareCard, shareCanvas } from "./share.js";
import { $, el, icon, starRow, haptic, uiPrefs, rollUp, toast, confetti, clearConfetti, flatThumb, makeTextures, PRETTY, openModal, closeModal, modalOpen, topModal, FAST, SEED, wait, reducedMotion } from "./ui.js";

const { PUZZLES, getPuzzle, dailyPuzzle } = Q;
const { formatTime } = store;
const call = (obj, name, ...args) => { try { return obj && typeof obj[name] === "function" ? obj[name](...args) : undefined; } catch (e) { console.warn(name, e); return undefined; } };
const diffText = (ms) => (store.formatDiff ? store.formatDiff(Math.abs(ms)) : (Math.floor(Math.abs(ms) / 10) / 100).toFixed(2));
let stage = null;            // the 3D stage (null if WebGL is not there: the game still plays with a drawn cube)
let screen = "loading";
let current = null;          // { puzzle, daily } being played or shown in the sheet
let lastResult = null;
let shownStars = 0;
let pendingUnlock = [];      // shelves opened by the last solve, to be celebrated on the shelf
let lastPlayedId = null;     // scroll the shelf back to this puzzle
let starGain = null;         // { id, from, to } for the star that lands on the shelf
let pendingPrizes = [];      // cubes and mats won but not yet opened (one reveal per result, the rest on the shelf)
const isFirstCube = (p) => !!p && (p.first === true || p.id === "first");
makeTextures();

// ------------------------------------------------------------------------------------------------
// Name: lives in config.js. The page copies it into the wordmarks and the tab title.
// ------------------------------------------------------------------------------------------------
(function applyName() {
  document.title = GAME_NAME;
  const words = GAME_NAME.split(" ");
  document.querySelectorAll("[data-name-a]").forEach((n) => { n.textContent = words[0]; });
  document.querySelectorAll("[data-name-b]").forEach((n) => { n.textContent = words.slice(1).join(" "); });
})();

// ------------------------------------------------------------------------------------------------
// Screens
// ------------------------------------------------------------------------------------------------
const onStageScreen = (name) => name === "solve" || name === "result" || ((name === "first" || name === "bag") && !!stage);
const SPACE = { solve: "cubeSpace", result: "resSpace", first: "firstHero", bag: "bagSpace" };
let ignorePop = false;
function goto(name) {
  if (name === screen) return;
  const prev = screen; screen = name;
  document.querySelectorAll(".screen").forEach((s) => s.classList.toggle("show", s.dataset.screen === name));
  const onStage = onStageScreen(name);
  document.body.classList.toggle("stage", onStage);
  document.body.dataset.screen = name;
  if (prev === "first") stopHero();
  if (prev === "bag") leaveBag();
  if (stage) {
    if (onStage) stageRun(true);
    else if (onStageScreen(prev)) setTimeout(() => { if (!onStageScreen(screen)) stageRun(false); }, 380);
  }
  if (name === "shelf") { renderShelf(); prizeSoon(); }
  if (name === "grown") renderGrown();
  if (name === "bag") renderBag();
  if (onStage) { placeCube(); setTimeout(placeCube, 420); }
  flatSync();
  histSync();
}
// Back: one history entry while a solve, result, grown-ups page or any dialog is up, so Back closes that
// instead of leaving the game. From the bare shelf one Back leaves.
function histSync() {
  const deep = (screen !== "shelf" && screen !== "first" && screen !== "loading") || !!topModal();
  try {
    if (deep && history.state !== "in") history.pushState("in", "");
    else if (!deep && history.state === "in" && !ignorePop) { ignorePop = true; history.back(); setTimeout(() => { ignorePop = false; }, 400); }   // back() lands later: never ask twice
  } catch (e) { /* file: or sandbox */ }
}
try {
  const mo = new MutationObserver(() => histSync());
  for (const id of ["pre", "pause", "confirm", "nameDlg", "prize", "vs"]) if ($(id)) mo.observe($(id), { attributes: true, attributeFilter: ["class"] });
} catch (e) { /* no observer: Back simply leaves from the shelf */ }
// The draw loop only runs while a cube is on screen and nothing is paused.
function stageRun(on) {
  if (!stage) return;
  try { if (on) stage.start(); else stage.stop(); } catch (e) { console.warn(e); }
  call(stage, "setActive", on);
}

// Where the cube sits: the free space of the solve, result or first-run screen. Sent again whenever that space
// changes size (chips, tiles, rotation, the 3-2-1), so the cube is always inside it.
const wideNow = () => matchMedia("(orientation:landscape) and (min-width:700px)").matches;
function placeCube() {
  const id = SPACE[screen]; if (!id || !onStageScreen(screen)) return;
  const box = $(id).getBoundingClientRect();
  if (box.width < 40 || box.height < 30) return;
  const wide = wideNow();
  let rect = { left: box.left + box.width * 0.03, top: box.top + 2, width: box.width * 0.94, height: box.height - 4 };
  if (screen === "result" && wide) rect = { left: box.left + box.width * 0.06, top: box.top + 56, width: box.width * 0.88, height: box.height - 96 };
  if (screen === "result" && !wide) rect = { left: box.left + 16, top: box.top + 8, width: box.width - 32, height: box.height - 8 };
  if (screen === "solve" && !wide) rect = { left: box.left - 6, top: box.top - 10, width: box.width + 12, height: box.height + 26 };   // the cube is the hero: it may reach under the chips above and the fact chip below
  if (screen === "bag") rect = wide ? { left: box.left + box.width * 0.1, top: box.top + box.height * 0.14, width: box.width * 0.8, height: box.height * 0.7 } : { left: box.left + box.width * 0.14, top: box.top + 4, width: box.width * 0.72, height: box.height - 34 };
  if (screen === "first") rect = wide ? { left: box.left + box.width * 0.08, top: box.top + box.height * 0.12, width: box.width * 0.84, height: box.height * 0.76 } : { left: box.left + box.width * 0.1, top: box.top + 12, width: box.width * 0.8, height: box.height - 18 };
  // the vignette follows the cube, and the mat fades out under the panel
  const root = document.documentElement.style;
  root.setProperty("--cx", (rect.left + rect.width / 2).toFixed(0) + "px");
  root.setProperty("--cy", (rect.top + rect.height / 2).toFixed(0) + "px");
  root.setProperty("--cr", Math.max(70, Math.min(rect.width, rect.height) / 2).toFixed(0) + "px");
  const below = screen === "solve" ? $("panel") : screen === "result" ? $("resPanel") : screen === "bag" ? $("bagPanel") : document.querySelector(".first-in");
  root.setProperty("--ph", wide ? "0px" : Math.max(0, innerHeight - below.getBoundingClientRect().top).toFixed(0) + "px");
  if (stage) { try { stage.setLayout({ rect }); } catch (e) { console.warn(e); } }
}
let placeRaf = 0;
const placeSoon = () => { cancelAnimationFrame(placeRaf); placeRaf = requestAnimationFrame(placeCube); };
if (window.ResizeObserver) { const ro = new ResizeObserver(placeSoon); for (const id of Object.values(SPACE)) ro.observe($(id)); ro.observe($("panel")); }
let resizeT = 0, shelfCols = 0;
function onResize() {
  clearTimeout(resizeT);
  resizeT = setTimeout(() => {
    if (stage) { try { stage.resize(); } catch (e) { /* ignore */ } }
    placeCube();
    if (screen === "shelf" && colsNow() !== shelfCols) renderShelf();
    if (screen === "bag") placeCube();
  }, 60);
}
addEventListener("resize", onResize);
addEventListener("orientationchange", onResize);

// ------------------------------------------------------------------------------------------------
// Thumbnails: made by the stage with the real materials, cached, drawn a few at a time.
// ------------------------------------------------------------------------------------------------
const thumbCache = new Map();
const thumbQueue = [];
let thumbBusy = false;
function hash(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
const shelfScramble = new Map();
function scrambleFor(p) {
  // a scrambled mirror cube is a lump at shelf size: two turns keep it readable
  if (!shelfScramble.has(p.id)) shelfScramble.set(p.id, scramble(sizeOfType(p.type), p.type === "mirror" ? 2 : Math.min(p.turns, 20), makeRng(hash("shelf:" + p.id))));
  return shelfScramble.get(p.id);
}
const curSkin = () => call(store, "currentSkin") || null;
const curMat = () => call(store, "currentMat") || null;
const SHELF_VIEW = { el: 0.4, shadow: true };       // on the shelf: seen from a little lower, with its own contact shadow
const thumbKey = (type, moves, size, view, skin, mat) => type + "|" + size + "|" + ((skin || curSkin() || {}).id || "") + "|" + (mat ? mat.id : "") + "|" + (view ? "v" : "") + "|" + moves.join(" ");
// skin: a reward object for this picture only (the Cube Bag); left out = the skin the player is wearing. mat: stands the cube on a patch of that mat.
function makeThumb(type, moves, size, view, skin, mat) {
  const key = thumbKey(type, moves, size, view, skin, mat);
  if (thumbCache.has(key)) return thumbCache.get(key);
  const sk = skin || curSkin();
  let url = null;
  if (stage) { try { url = stage.thumbnail(Object.assign({ type, moves, size }, view || {}, sk ? { skin: sk } : {}, mat ? { mat } : {})); } catch (e) { console.warn("thumbnail", e); } }
  if (!url) url = flatThumb(type, moves, size, sk);
  thumbCache.set(key, url);
  return url;
}
function thumbInto(img, type, moves, size = 224, view = null, skin = null, mat = null) {
  const key = thumbKey(type, moves, size, view, skin, mat);
  img.dataset.thumb = key;
  if (thumbCache.has(key)) { img.src = thumbCache.get(key); return; }
  thumbQueue.push({ img, type, moves, size, key, view, skin, mat });
  pumpThumbs();
}
// for the few pictures that must be there on the first paint (next up, the Daily)
function thumbNow(img, type, moves, size = 224, view = null) { img.dataset.thumb = thumbKey(type, moves, size, view); img.src = makeThumb(type, moves, size, view); }
function pumpThumbs() {
  if (thumbBusy) return;
  thumbBusy = true;
  const step = () => {
    const job = thumbQueue.shift();
    if (!job) { thumbBusy = false; return; }
    if (job.img.dataset.thumb === job.key) job.img.src = makeThumb(job.type, job.moves, job.size, job.view, job.skin, job.mat);
    setTimeout(step, 0);
  };
  setTimeout(step, 30);
}
// The look the player has chosen, on the cube in play and on every picture made from now on.
function applyLook() {
  const skin = curSkin(), mat = curMat();
  if (skin) call(stage, "setSkin", skin);
  if (mat) call(stage, "setMat", mat);
}

// With no WebGL the cube is drawn in 2D and redrawn on every turn, so each right answer still turns it.
let flatKey = "", flatT = 0;
function flatSync() {
  clearInterval(flatT); flatT = 0;
  const on = !stage && (screen === "solve" || screen === "result");
  $("flatCube").hidden = !(on && screen === "solve"); $("flatCubeRes").hidden = !(on && screen === "result");
  if (!on) return;
  const draw = () => {
    const S = solve.S; if (!S || !S.puzzle) return;
    const done = screen === "result" && lastResult && (lastResult.r.cubeSolved != null ? lastResult.r.cubeSolved : lastResult.r.solved);
    const turned = done ? (S.solution || []).length : (S.turned || 0);
    const key = S.puzzle.id + "|" + (S.seed || 0) + "|" + turned + "|" + screen;
    if (key === flatKey) return;
    const first = !flatKey.startsWith(S.puzzle.id + "|" + (S.seed || 0) + "|");
    flatKey = key;
    const moves = done ? [] : (S.scramble || []).concat((S.solution || []).slice(0, turned));
    const img = $(screen === "solve" ? "flatCube" : "flatCubeRes");
    img.src = flatThumb(S.puzzle.type, moves, 560);
    img.classList.toggle("spin", screen === "result");
    if (!first && screen === "solve") { img.classList.remove("turn"); void img.offsetWidth; img.classList.add("turn"); }
  };
  flatKey = ""; draw();
  flatT = setInterval(draw, 60);
}

// ------------------------------------------------------------------------------------------------
// First run: one question. Picking a year goes straight into the first solve.
// ------------------------------------------------------------------------------------------------
function bindYears(box, get, set, { pickOnArrow = true } = {}) {
  const kids = [...box.children];
  const paint = () => {
    const cur = get();
    kids.forEach((b, i) => { const on = Number(b.dataset.year) === cur; b.setAttribute("aria-checked", String(on)); b.tabIndex = on || (cur == null && i === 0) ? 0 : -1; });
  };
  box.addEventListener("click", (e) => { const b = e.target.closest(".year"); if (!b) return; haptic(10); set(Number(b.dataset.year)); paint(); });
  box.addEventListener("keydown", (e) => {
    const step = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const at = Math.max(0, kids.indexOf(document.activeElement)), b = kids[(at + step + kids.length) % kids.length];
    if (pickOnArrow) { set(Number(b.dataset.year)); paint(); } else { kids.forEach((k) => { k.tabIndex = k === b ? 0 : -1; }); }
    b.focus();
  });
  return paint;
}
let firstBusy = false;
const paintFirstYears = bindYears($("firstYears"), () => null, (y) => chooseYear(y), { pickOnArrow: false });
let cmName = "";       // the Classmate player's name, kept with the year when the first cube is chosen
function chooseYear(y) {
  if (firstBusy) return;
  firstBusy = true;
  store.setProfile(cmName && (store.getProfile().name || DEFAULT_NAME) === DEFAULT_NAME ? { year: y, name: cmName } : { year: y });
  const b = $("firstYears").querySelector('[data-year="' + y + '"]'); if (b) b.setAttribute("aria-checked", "true");
  setTimeout(() => { firstBusy = false; startSolve(firstCube(), null); }, FAST ? 0 : 260);       // a beat to see the choice light up
}
// Every new player starts on the "First cube": 12 easy turns that end in the first prize.
function firstCube() {
  let p = null;
  try { p = Q.firstPuzzle(store.getProfile().year) || null; } catch (e) { p = null; }
  if (!p) { const n = nextUp(); if (isFirstCube(n)) p = n; }
  return p || nextUp();
}
// The player made on the Classmate home screen, for a first run only: { name, year }, or null. Read only, and treated
// as untrusted text: letters, numbers, spaces, ' and - only, 12 characters at most. "Player" is the default, not a name.
function classmatePlayer() {
  try {
    const p = JSON.parse(localStorage.getItem("classmate.v1")).player;
    if (!p || typeof p !== "object") return null;
    const name = typeof p.name === "string" ? p.name.replace(/[^\p{L}\p{N} '\-]/gu, "").replace(/\s+/g, " ").trim().slice(0, 12).trim() : "";
    const year = [3, 4, 5, 6].includes(p.year) ? p.year : 0;
    const out = { name: name && name !== "Player" ? name : "", year };
    return out.name || out.year ? out : null;
  } catch (e) { return null; }
}
function showFirst() {
  firstBusy = false; paintFirstYears();
  // Coming from Classmate: greet by name and light up the year already chosen there, so one tap starts the first cube.
  const cm = classmatePlayer();
  cmName = cm ? cm.name : "";
  $("yearLbl").textContent = cm && cm.name ? "Hi " + cm.name + "! " + (cm.year ? "Tap your year to start" : "Which year are you in?") : cm && cm.year ? "Tap your year to start" : "Which year are you in?";
  for (const b of $("firstYears").children) { const on = !!cm && Number(b.dataset.year) === cm.year; b.classList.toggle("cm-pick", on); if (on) { b.setAttribute("aria-checked", "true"); for (const k of $("firstYears").children) k.tabIndex = k === b ? 0 : -1; } }
  const types = { 3: "cube2", 4: "cube3", 5: "mirror", 6: "cube4" };
  for (const b of $("firstYears").children) { const t = types[b.dataset.year]; thumbInto(b.querySelector("img"), t, t === "mirror" ? [] : PRETTY.slice(0, t === "cube2" ? 3 : 5), 160); }
  goto("first");
  startHero();
}
// The hero: the real cube on the real mat, making one slow turn at a time ("every right answer turns the cube").
let heroRun = 0, heroT = 0;
function startHero() {
  const run = ++heroRun;
  if (!stage) { $("firstHeroImg").src = flatThumb("cube3", PRETTY, 640); return; }
  let n = 0;
  const own = typeof stage.setHero === "function";          // the stage turns the cube by itself in hero mode
  const fresh = () => {
    const scr = scramble(3, 12, makeRng(2026 + n++));
    call(stage, "setPuzzle", { type: "cube3", moves: scr }); call(stage, "setChain", 0); call(stage, "setTimer", "0.00", "idle");
    call(stage, "setHero", true);
    return invert(scr);
  };
  let sol = fresh(), i = 0;
  placeCube();
  if (reducedMotion()) { call(stage, "renderOnce"); return; }
  if (own) return;
  const step = () => {
    if (run !== heroRun || screen !== "first") return;
    if (i < sol.length) { call(stage, "turn", sol[i++], { ms: 520, chain: 0 }); heroT = setTimeout(step, FAST ? 400 : 1600); }
    else heroT = setTimeout(() => { if (run !== heroRun || screen !== "first") return; sol = fresh(); i = 0; heroT = setTimeout(step, 900); }, 2400);
  };
  heroT = setTimeout(step, 1100);
}
function stopHero() { heroRun++; clearTimeout(heroT); call(stage, "setHero", false); }

// ------------------------------------------------------------------------------------------------
// Shelf: a trophy cabinet. One plank per row, cubes on the plank, a plaque under each.
// ------------------------------------------------------------------------------------------------
const played = (p) => { const s = store.puzzleStats(p.id); return p.mode === "check" ? s.bestScore != null : s.best != null; };
const cracked = (p) => (store.isCracked ? !!store.isCracked(p.id) : played(p));
const bestText = (p) => { const s = store.puzzleStats(p.id); return p.mode === "check" ? (s.bestScore != null ? s.bestScore + "/" + (p.turns || CHECK.questions) : null) : (s.best != null ? formatTime(s.best) : null); };
const possessive = (n) => n + (/s$/i.test(n) ? "’" : "’s");
function hintNodes(text) {            // "3 more ★ on Year 3" with a real star icon
  const f = document.createDocumentFragment();
  String(text).split("★").forEach((part, i) => { if (i) f.appendChild(icon("star", "inl")); f.appendChild(document.createTextNode(part)); });
  return f;
}
function typeLabel(type) { return { cube2: "2 × 2 cube", cube3: "3 × 3 cube", cube4: "4 × 4 cube", mirror: "Mirror cube" }[type] || "Cube"; }

// What a child should aim at next on this puzzle: [{ stars, ms|score, text }] from the rules, or the old targets.
function goalsFor(p) {
  const g = call(store, "starGoals", p);
  if (Array.isArray(g) && g.length) return g;
  return p.stars.map((t, i) => ({ stars: i + 1, ms: t, text: p.mode === "check" ? String(t) : formatTime(t) }));
}
function nextGoalFor(p) {
  const s = store.puzzleStats(p.id), check = p.mode === "check";
  if (!played(p)) return null;
  const g = goalsFor(p).find((x) => (x.crown ? s.stars >= 3 && !s.crown : x.stars === s.stars + 1));
  if (!g) return null;
  const value = g.ms != null ? g.ms : g.score != null ? g.score : null;
  if (value == null) return { text: "Crack it for star 1", value: null, goal: g };
  return { text: (check ? "Score " + (g.score != null ? g.score : g.text) : "Beat " + formatTime(value)) + (g.crown ? " for the crown" : " for star " + g.stars), value, goal: g };
}
function nextUp(not) {
  const fromRules = call(store, "nextUp", not ? { not } : undefined);
  if (fromRules && fromRules.id) return fromRules;
  const year = store.getProfile().year || 3;
  const open = PUZZLES.filter((p) => store.isOpen(p) && p.id !== not);
  const mine = open.filter((p) => p.shelf === year);
  const stars = (p) => store.puzzleStats(p.id).stars;
  // a star that is nearly there comes first: it is the strongest reason to play again
  const near = open.filter((p) => p.mode !== "check" && played(p)).map((p) => { const g = nextGoalFor(p), b = store.puzzleStats(p.id).best; return g && g.value && !g.goal.crown && b - g.value <= g.value * 0.1 ? { p, gap: b - g.value } : null; }).filter(Boolean).sort((a, b) => a.gap - b.gap)[0];
  if (near) return near.p;
  return mine.find((p) => !played(p)) || open.find((p) => p.shelf > year && !played(p)) || open.find((p) => !played(p))
    || mine.slice().sort((a, b) => stars(a) - stars(b)).find((p) => stars(p) < 3)
    || open.slice().sort((a, b) => stars(a) - stars(b)).find((p) => stars(p) < 3)
    || mine[0] || open[0] || PUZZLES[0];
}
// The one line under "Next up". A shelf that is nearly open is the best reason of all to play.
function nextLine(p) {
  const lock = call(store, "nextLockedShelf");
  if (lock && !isFirstCube(p)) {
    const shelfName = String(lock.blurb || "next").replace(/ cubes$/i, "") + " shelf";
    if (lock.crackedLeft > 0 && lock.crackedLeft <= 2 && lock.starsLeft <= lock.crackedLeft && !cracked(p)) return lock.crackedLeft + " more " + (lock.crackedLeft === 1 ? "cube opens" : "cubes open") + " the " + shelfName + "!";
    if (lock.starsLeft > 0 && lock.starsLeft <= 2 && lock.crackedLeft <= lock.starsLeft) return { stars: lock.starsLeft + " more ★ " + (lock.starsLeft === 1 ? "opens" : "open") + " the " + shelfName + "!" };
  }
  const info = call(store, "nextUpInfo");
  if (info && info.text && info.puzzle && info.puzzle.id === p.id) return info.text;
  return goalText(p);
}
function goalText(p) {
  const s = store.puzzleStats(p.id);
  if (!played(p)) return p.short;
  const g = nextGoalFor(p);
  if (g) { const gap = p.mode !== "check" && g.value ? s.best - g.value : null; return gap != null && gap > 0 && gap <= g.value * 0.1 ? "Only " + diffText(gap) + " from " + (g.goal.crown ? "the crown" : "star " + g.goal.stars) + "!" : g.text + "."; }
  return p.mode === "check" ? "Full marks! Can you do it again?" : "Best " + formatTime(s.best) + ". Can you beat it?";
}

function today() { return store.todayString(); }
function dailyNow() {
  const year = store.getProfile().year || 3;
  return dailyPuzzle(year, today());
}
function dailyState() {
  const ds = store.dailyStatus(today());
  return Object.assign({}, ds, { state: ds.state || (ds.doneToday ? "done" : "new") });
}
// The last seven days as dots. The save keeps the current run of days, so that is what can be shown.
function paintWeek(box) {
  box.textContent = "";
  const d = (store.getData().daily) || {}, ds = dailyState(), t = today();
  const dayOf = (back, from) => { const x = new Date((from || t) + "T12:00:00"); x.setDate(x.getDate() - back); return store.todayString(x); };
  const run = new Set();
  if (d.date && d.streak && ds.streak) for (let i = 0; i < Math.min(7, d.streak); i++) run.add(dayOf(i, d.date));
  if (ds.state !== "new") run.add(t);
  for (let i = 6; i >= 0; i--) {
    const day = dayOf(i), x = new Date(day + "T12:00:00");
    box.appendChild(el("i", (run.has(day) ? "hit" : "") + (i === 0 ? " today" : ""), i === 0 ? "Today" : x.toLocaleDateString("en-GB", { weekday: "short" }).slice(0, 2)));
  }
  box.classList.toggle("done", ds.state !== "new");
}

const colsNow = () => { const w = $("shelfScroll").clientWidth; return w < 560 ? 3 : w < 860 ? 4 : 5; };
function rowsOf(list, cols) {         // balanced rows, so the last row is never one lonely cube
  const n = Math.ceil(list.length / cols), out = [];
  let at = 0;
  for (let r = 0; r < n; r++) { const take = Math.ceil((list.length - at) / (n - r)); out.push(list.slice(at, at + take)); at += take; }
  return out;
}
let shelfDay = "";
function renderShelf() {
  const prof = store.getProfile(), name = prof.name || DEFAULT_NAME, year = prof.year || 3;
  shelfDay = today();
  $("whoAv").textContent = name.slice(0, 1).toUpperCase();
  $("whoText").textContent = name + (innerWidth < 380 ? " · Y" : " · Year ") + year;
  const title = $("shelfTitle"); title.textContent = possessive(name) + " shelf"; title.classList.toggle("long", name.length > 7);
  const total = store.totalStars();
  if (total !== shownStars && screen === "shelf") { rollUp($("totalStars"), total, { from: shownStars, ms: 700 }); const c = $("starsChip"); c.classList.remove("bump"); void c.offsetWidth; c.classList.add("bump"); }
  else $("totalStars").textContent = total;
  shownStars = total;
  const done = PUZZLES.filter(cracked).length;
  $("shelfSub").textContent = done === 0 ? "" : done + " of " + PUZZLES.length + " cracked";

  // Daily Scramble card
  const d = dailyNow(), ds = dailyState(), isDone = ds.state === "done", used = ds.state === "unfinished";
  const card = $("dailyCard");
  card.classList.toggle("done", isDone || used);
  thumbNow($("dailyThumb"), d.puzzle.type, isDone ? [] : scramble(sizeOfType(d.puzzle.type), d.puzzle.type === "mirror" ? 2 : d.puzzle.turns, makeRng(d.seed)), 192);
  $("dailyTitle").textContent = isDone ? "Done · " + formatTime(ds.ms) : used ? "Go used today" : "Today’s cube";
  $("dailyMeta").textContent = isDone || used ? "A new cube comes tomorrow." : ds.streakIfDone > 1 ? "Finish today for day " + ds.streakIfDone + " in a row." : ds.streak > 0 ? "Keep your " + ds.streak + " day streak going." : "One go a day. Same for everyone.";
  const cta = $("dailyCta"); cta.textContent = "";
  if (isDone || used) cta.appendChild(icon("check")); else cta.textContent = "Play";
  card.setAttribute("aria-label", "Daily Scramble. " + $("dailyTitle").textContent + ". " + $("dailyMeta").textContent);
  const st = $("dailyStreak");
  st.classList.toggle("zero", !ds.streak);
  st.classList.toggle("alive", ds.streak > 0 && ds.state === "new");
  st.querySelector("b").textContent = ds.streak || 0;
  paintWeek($("dailyWeek"));

  // Shelves
  const next = nextUp(), cols = colsNow();
  shelfCols = cols;
  const box = $("shelves"); box.textContent = ""; box.style.setProperty("--cols", cols);
  // the player's own year comes first, then the years above it to aim for, then the younger ones
  const mine = store.getProfile().year, rank = (y) => (y === mine ? 0 : y > mine ? y - mine : 10 + mine - y);
  for (const sh of SHELVES.slice().sort((a, b) => rank(a.shelf) - rank(b.shelf))) {
    const list = PUZZLES.filter((p) => p.shelf === sh.shelf);
    if (!list.length) continue;
    const opening = pendingUnlock.includes(sh.shelf);
    const open = store.isOpen(list[0]) && !opening;
    const sec = el("section", "shelfsec" + (open ? "" : " locked"));
    sec.dataset.shelf = sh.shelf;
    const head = el("header");
    const k = el("span", "kick"); k.appendChild(el("b", "", sh.title)); k.appendChild(document.createTextNode(" · " + sh.blurb));
    head.appendChild(k);
    const cnt = el("span", "cnt");
    const lockHint = opening ? "Opening…" : store.openHint(list[0]);
    if (open) { const ss = store.shelfStars(sh.shelf); cnt.appendChild(icon("star")); cnt.appendChild(document.createTextNode(ss.have + "/" + ss.max)); }
    else { cnt.appendChild(icon("lock")); cnt.appendChild(document.createTextNode("Locked")); }
    head.appendChild(cnt);
    sec.appendChild(head);
    rowsOf(list, cols).forEach((rowList, ri) => {
      const row = el("div", "prow" + (open ? "" : " locked"));
      if (!open) {
        const glass = el("div", "glass");
        if (ri === 0 && lockHint) { const h = el("span", "hint"); h.appendChild(icon("lock")); h.appendChild(hintNodes(lockHint)); glass.appendChild(h); }
        row.appendChild(glass);
      }
      for (const p of rowList) {
        const s = store.puzzleStats(p.id), isC = cracked(p), three = s.stars >= 3;
        const b = el("button", "puz" + (open ? "" : " locked") + (open && isC ? " cracked" : "") + (open && three ? " gold" : "") + (open && p.id === next.id ? " next" : ""));
        b.dataset.id = p.id; b.dataset.type = p.type;
        b.setAttribute("aria-label", p.title + (open ? (isC ? ", best " + bestText(p) + ", " + s.stars + " of 3 stars" + (s.crown ? ", crown time" : "") : played(p) ? ", best " + bestText(p) + ", not cracked yet" : ", not solved yet") : ", locked. " + String(lockHint).replace("★", "stars")));
        const th = el("span", "th"); const img = el("img"); img.alt = ""; img.draggable = false;
        thumbInto(img, p.type, isC && open ? [] : scrambleFor(p), 224, SHELF_VIEW);
        th.appendChild(img); b.appendChild(th);
        const tag = el("span", "tag");
        tag.appendChild(el("b", "", p.title));
        const line = el("span", "ln");
        if (!open) { line.appendChild(icon("lock")); line.appendChild(document.createTextNode("LOCKED")); }
        else line.textContent = played(p) ? bestText(p) : "NEW";
        tag.appendChild(line);
        const stars = starRow(s.stars, 3, "st");
        if (open && s.crown) stars.insertBefore(icon("crown", "cr"), stars.firstChild);
        if (starGain && starGain.id === p.id) [...stars.querySelectorAll("svg:not(.cr)")].forEach((n, i) => { if (i >= starGain.from && i < starGain.to) n.classList.add("fresh"); });
        tag.appendChild(stars);
        b.appendChild(tag);
        row.appendChild(b);
      }
      sec.appendChild(row);
    });
    box.appendChild(sec);
  }
  starGain = null;

  // Next up
  $("nextKick").textContent = isFirstCube(next) ? "Start here" : played(next) ? "Next up" : "Next up · new";
  $("nextTitle").textContent = next.title;
  const nl = nextLine(next), hintEl = $("nextHint"); hintEl.textContent = "";
  if (nl && nl.stars) hintEl.appendChild(hintNodes(nl.stars)); else hintEl.textContent = nl;
  thumbNow($("nextThumb"), next.type, cracked(next) ? [] : scrambleFor(next), 160);
  $("btnNext").dataset.id = next.id;
  paintBagLine();
  if (pendingUnlock.length) setTimeout(playUnlock, 350);
}
// A shelf opening is an event: the shelf scrolls into view, the glass lifts, each lock pops, each cube lights up.
let unlockRun = 0;
async function playUnlock() {
  const run = ++unlockRun, shelves = pendingUnlock.slice();
  if (screen !== "shelf" || !shelves.length) return;
  for (const n of shelves) {
    const sec = $("shelves").querySelector('.shelfsec[data-shelf="' + n + '"]'); if (!sec) continue;
    const info = SHELVES.find((s) => s.shelf === n);
    try { sec.scrollIntoView({ behavior: reducedMotion() || FAST ? "auto" : "smooth", block: "center" }); } catch (e) { sec.scrollIntoView(); }
    await wait(FAST ? 60 : 650);
    if (run !== unlockRun || screen !== "shelf") break;
    showBanner("New shelf", (info ? info.blurb : "New cubes") + " unlocked!");
    call(audio, "unlock"); haptic([20, 40, 20, 40, 80]);
    sec.classList.add("unlocking");
    let i = 0;
    for (const b of sec.querySelectorAll(".puz")) {
      await wait(FAST ? 15 : 190);
      if (run !== unlockRun || screen !== "shelf") break;
      b.classList.add("popped"); audio.star(Math.min(2, i++ % 3)); haptic(12);
    }
    await wait(FAST ? 60 : 900);
  }
  if (run !== unlockRun) return;
  pendingUnlock = [];
  if (screen === "shelf") { const top = $("shelfScroll").scrollTop; renderShelf(); $("shelfScroll").scrollTop = top; }
}
function showBanner(small, big) {
  const b = $("banner"); b.textContent = "";
  b.appendChild(el("small", "", small)); b.appendChild(el("b", "", big));
  b.classList.remove("show"); void b.offsetWidth; b.classList.add("show");
  if (!reducedMotion()) confetti(60, { x: 0.5, y: 0.4 });
}
function scrollShelfTo(id) {
  const b = id && $("shelves").querySelector('.puz[data-id="' + id + '"]'); if (!b) return;
  const sc = $("shelfScroll"), r = b.getBoundingClientRect(), s = sc.getBoundingClientRect();
  if (r.top < s.top + 40 || r.bottom > s.bottom - 10) sc.scrollTop += r.top - s.top - s.height * 0.3;
}

$("shelves").addEventListener("click", (e) => {
  const b = e.target.closest(".puz"); if (!b) return;
  const p = getPuzzle(b.dataset.id);
  if (!store.isOpen(p) || b.classList.contains("locked")) {
    b.classList.remove("nope"); void b.offsetWidth; b.classList.add("nope");
    audio.miss(); haptic(20);
    const hint = store.openHint(p);
    if (hint) toast("Locked. " + String(hint).replace("★", "stars") + " to open it.");
    return;
  }
  openPre(p, null);
});
$("btnNext").addEventListener("click", () => { const p = $("btnNext").dataset.id === "first" ? firstCube() : getPuzzle($("btnNext").dataset.id) || nextUp(); if (played(p) || isFirstCube(p)) startSolve(p, null); else openPre(p, null); });
$("dailyCard").addEventListener("click", () => { const d = dailyNow(); openPre(d.puzzle, d); });
for (const id of ["btnGear", "btnGrown2"]) $(id).addEventListener("click", () => goto("grown"));

// Nickname: never asked for up front. The chip on the shelf (and a quiet button on the first result) opens this.
function openName() { $("inName").value = store.getProfile().name === DEFAULT_NAME ? "" : store.getProfile().name || ""; openModal("nameDlg", matchMedia("(hover: hover)").matches ? "inName" : "nameSave"); }
function closeName() { $("inName").blur(); closeModal("nameDlg"); }
$("btnWho").addEventListener("click", openName);
$("btnNameIt").addEventListener("click", openName);
$("nameSkip").addEventListener("click", closeName);
$("nameDlg").addEventListener("click", (e) => { if (e.target === $("nameDlg")) closeName(); });
$("nameForm").addEventListener("submit", (e) => {
  e.preventDefault();
  store.setProfile({ name: $("inName").value.trim() || DEFAULT_NAME });
  closeName(); $("btnNameIt").hidden = true; uiPrefs.set("nameAsked", true);
  if (screen === "shelf") renderShelf(); else toast("Saved. It is " + possessive(store.getProfile().name || DEFAULT_NAME) + " shelf now.");
});

// ------------------------------------------------------------------------------------------------
// Pre-solve sheet
// ------------------------------------------------------------------------------------------------
function openPre(p, daily) {
  current = { puzzle: p, daily };
  const s = store.puzzleStats(p.id), check = p.mode === "check";
  const ds = daily ? dailyState() : null;
  const isC = daily ? ds.state === "done" : cracked(p), was = daily ? ds.state !== "new" : played(p);
  thumbInto($("preThumb"), p.type, isC ? [] : (daily ? scramble(sizeOfType(p.type), p.turns, makeRng(daily.seed)) : scrambleFor(p)));
  $("preKick").textContent = daily ? new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" }) : "Year " + p.shelf + " · " + typeLabel(p.type);
  $("preKick2").textContent = daily ? typeLabel(p.type) : "";
  $("preTitle").textContent = p.title;
  $("preDesc").textContent = daily && ds.state === "unfinished" ? "Today’s go is used. This one is just for practice." : p.short + (check ? "" : " " + p.turns + " right answers solve it.");
  $("preWeek").hidden = !daily; if (daily) paintWeek($("preWeek"));
  $("preTiles").hidden = !was;
  if (daily) {
    $("preBestLbl").textContent = "Today"; $("preBest").textContent = ds.state === "done" ? formatTime(ds.ms) : "--.--";
    $("preAoLbl").textContent = "Day streak"; $("preAo5").textContent = String(ds.streak || 0);
    $("btnStart").textContent = ds.state === "done" ? "Play again for fun" : ds.state === "unfinished" ? "Practice run" : "Start solve";
  } else if (check) {
    $("preBestLbl").textContent = "Best score"; $("preBest").textContent = s.bestScore != null ? s.bestScore + "/" + p.turns : "--";
    $("preAoLbl").textContent = "Goes"; $("preAo5").textContent = String(s.count || 0);
    $("btnStart").textContent = "Start check";
  } else {
    const a = store.ao5(s.solves || []);
    $("preBestLbl").textContent = "Best time"; $("preBest").textContent = s.best != null ? formatTime(s.best) : "--.--";
    $("preAoLbl").textContent = "Average of 5"; $("preAo5").textContent = a ? formatTime(a.value) : (s.solves || []).length ? (5 - Math.min(4, s.solves.length)) + " to go" : "--.--";
    $("btnStart").textContent = "Start solve";
  }
  $("preTiles").querySelector(".tile").classList.toggle("gold", !daily && isC);
  // star targets: what is won, and the one to aim at next
  const have = daily ? 0 : s.stars, goals = goalsFor(p);
  const tg = $("preTargets"); tg.textContent = ""; tg.hidden = !!daily && ds.state !== "new";
  const shown = have >= 3 && goals.some((g) => g.crown) ? goals.filter((g) => g.crown) : goals.filter((g) => !g.crown).slice(0, 3);
  tg.classList.toggle("one", shown.length === 1);
  shown.forEach((g) => {
    const got = g.crown ? !!s.crown : have >= g.stars, aim = !got && (g.crown || g.stars === have + 1);
    const box = el("div", "target" + (got ? " got" : aim ? " aim" : ""));
    if (g.crown) { const c = el("span", "ss"); c.appendChild(icon("crown", "on")); box.appendChild(c); } else box.appendChild(starRow(g.stars, 3, "ss"));
    const val = g.ms != null ? formatTime(g.ms) : g.score != null ? g.score + "/" + p.turns : null;
    box.appendChild(el("span", "", val || "Crack it"));
    box.appendChild(el("small", "", val == null ? "any time" : check ? (g.score >= p.turns ? "all right" : "or more") : g.crown ? "for the crown" : "or faster"));
    tg.appendChild(box);
  });
  $("btnVersus").hidden = !canVersus(p, daily);
  $("toast").classList.remove("show");
  openModal("pre", "btnStart");
  audio.whoosh();
}
function closePre() { closeModal("pre"); }
$("preClose").addEventListener("click", closePre);
$("pre").addEventListener("click", (e) => { if (e.target === $("pre")) closePre(); });
$("btnStart").addEventListener("click", () => { closePre(); startSolve(current.puzzle, current.daily); });

// ------------------------------------------------------------------------------------------------
// Solve
// ------------------------------------------------------------------------------------------------
const solve = createSolve({
  getStage: () => stage,
  onDone: finishSolve,
  onVersus: (v, r) => onVersus(v, r),
  onPhase: (p) => { document.body.dataset.phase = p; },
});
function startSolve(puzzle, daily, begin) {
  cancelResult();                         // nothing from the last result may leak into this solve
  current = { puzzle, daily };
  lastPlayedId = puzzle.daily || puzzle.fix ? lastPlayedId : puzzle.id;
  const seed = SEED != null && !daily ? SEED : daily ? daily.seed : ((Math.random() * 4294967296) >>> 0) || 1;
  hidePause(); closeModal("pre");
  goto("solve");
  stageRun(true);
  placeCube();
  $("hudWho").hidden = true; delete document.body.dataset.vs;
  if (begin) begin(seed); else solve.start(puzzle, { seed, daily });
  placeCube(); placeSoon(); flatSync();
}
const quitAsk = () => { try { return typeof solve.quitNeedsConfirm === "function" ? !!solve.quitNeedsConfirm() : !!(solve.S && solve.S.daily && !solve.S.practice); } catch (e) { return false; } };
const quitCopy = () => Object.assign({ button: "Give up today’s go", title: "Leave?", text: "Today’s go will be used up.", stay: "Keep playing", leave: "Leave" }, call(solve, "quitCopy") || {});
function showPause() {
  if (!solve.pause()) return;
  paintPauseSound();
  const S = solve.S || {}, pc = call(solve, "pauseCopy"), ask = quitAsk(), racing = !!vsNow();
  if (pc && pc.title) $("pauseTitle").textContent = pc.title;
  if (pc && pc.text) $("pauseText").textContent = pc.text;
  $("btnRestart").hidden = !!(S.daily && !S.practice) || ask || (racing && typeof solve.versusRestart !== "function");      // the Daily is one go
  $("btnQuit").textContent = ask ? quitCopy().button : racing ? "Stop the race" : "Shelf";
  $("pause").querySelector(".row2").style.gridTemplateColumns = $("btnRestart").hidden ? "1fr" : "";
  openModal("pause", "btnResume");
  stageRun(false);
}
function quitSolve() {
  const leave = () => { hidePause(); if (vsNow()) endVersus(); else solve.abort(); goto("shelf"); scrollShelfTo(lastPlayedId); };
  if (!quitAsk()) return leave();
  const c = quitCopy();
  askConfirm({ title: c.title, text: c.text, no: c.stay, yes: c.leave }, leave);
}
function hidePause() { if (closeModal("pause") && onStageScreen(screen) && !document.hidden) stageRun(true); }
function paintPauseSound() { const m = !!store.getProfile().muted; $("pauseSound").setAttribute("aria-pressed", String(!m)); $("pauseSoundTxt").textContent = m ? "Sound is off" : "Sound is on"; }
$("pauseSound").addEventListener("click", () => { const m = !store.getProfile().muted; store.setProfile({ muted: m }); audio.setMuted(m); paintPauseSound(); if (!m) audio.star(1); });
$("btnPause").addEventListener("click", showPause);
$("btnResume").addEventListener("click", () => { hidePause(); solve.resume(); });
$("btnRestart").addEventListener("click", () => { hidePause(); if (vsNow()) { solve.versusRestart(); placeCube(); placeSoon(); } else startSolve(current.puzzle, current.daily); });
$("btnQuit").addEventListener("click", quitSolve);
document.addEventListener("visibilitychange", () => {
  if (document.hidden) { if (screen === "solve") showPause(); stageRun(false); }
  else {
    if (stage && onStageScreen(screen) && !modalOpen("pause")) stageRun(true);
    if (screen === "shelf" && today() !== shelfDay) renderShelf();   // a new day: a new Daily
  }
});
setInterval(() => { if (screen === "shelf" && !document.hidden && today() !== shelfDay && !topModal()) renderShelf(); }, 30000);
addEventListener("blur", () => { if (screen === "solve" && solve.phase === "run" && !FAST) showPause(); });

// ------------------------------------------------------------------------------------------------
// Result
// ------------------------------------------------------------------------------------------------
function finishSolve(r) {
  const p = r.puzzle, date = r.date || p.date || today();
  let rec = r.rec || null, dailyRec = r.dailyRec || null;
  if (!rec) {                                                       // an older solve loop that does not save by itself
    const openBefore = SHELVES.map((s) => { const f = PUZZLES.find((x) => x.shelf === s.shelf); return !!f && store.isOpen(f); });
    if (r.daily) { dailyRec = store.recordDaily({ date, ms: r.ms, chain: r.maxChain, penalties: r.penalties, year: store.getProfile().year }); rec = { newBest: false, prevBest: null, ao5: null, newBestAo5: false, firstSolve: false }; }
    else if (r.check) rec = store.recordCheck(p.id, { score: r.score, total: r.total, ms: r.ms, date });
    else rec = store.recordSolve(p.id, { ms: r.ms, chain: r.maxChain, penalties: r.penalties, date });
    if (!r.unlocked) r.unlocked = SHELVES.filter((s, i) => { const f = PUZZLES.find((x) => x.shelf === s.shelf); return !openBefore[i] && f && store.isOpen(f); });
    r.legacy = true;
  }
  const unlocked = (r.unlocked || rec.unlocked || []).filter((u) => u && u.shelf);
  if (unlocked.length) pendingUnlock = unlocked.map((u) => u.shelf);
  if (!r.daily && !r.fix && rec.starsAfter > rec.starsBefore) starGain = { id: p.id, from: rec.starsBefore || 0, to: rec.starsAfter };
  lastResult = { r, rec, dailyRec, unlocked };
  const won = (r.rewards || rec.rewards || []).filter((x) => x && x.id);
  if (r.versus) { pendingPrizes.push(...won); onVersus(r.versus, null); return; }          // a race has its own screens; prizes wait for the shelf
  showResult(r, rec, dailyRec, unlocked);
}

let resultRun = 0, revealing = false, skipReveal = false, skippers = [];
function cancelResult() {
  call(stage, "setSpin", 0);
  resultRun++; revealing = false; skippers.forEach((f) => f()); skippers = [];
  clearConfetti(); $("banner").classList.remove("show"); $("btnAgain").classList.remove("pulse");
  if (prizeEnd) { prizeRun++; prizeEnd(false); }                   // a prize left open is kept for later
  if (document.activeElement && $("result").contains(document.activeElement)) document.activeElement.blur();
}
// a pause in the reveal that a tap can cut short
const beat = (ms) => new Promise((res) => {
  if (skipReveal || FAST) return setTimeout(res, FAST ? Math.min(20, ms) : 0);
  const t = setTimeout(res, ms); skippers.push(() => { clearTimeout(t); res(); });
});
$("result").addEventListener("pointerdown", (e) => {
  if (!revealing || (e.target.closest && e.target.closest("button"))) return;
  skipReveal = true; skippers.forEach((f) => f()); skippers = [];
});

async function showResult(r, rec, dailyRec, unlocked) {
  cancelResult();
  const run = resultRun, p = r.puzzle, check = !!r.check, fix = !!r.fix, practice = !!r.practice || !!(dailyRec && dailyRec.alreadyDone);
  const intro = !!r.first || isFirstCube(p);
  const s = store.puzzleStats(p.id) || {};
  const value = check ? r.score : r.ms;
  const runStars = fix ? 0 : r.stars != null ? r.stars : store.starsFor(p, value);
  const full = r.celebrate ? r.celebrate === "full" : !!(rec.newBest || rec.firstSolve || rec.starsAfter > rec.starsBefore);
  const isBest = !!rec.newBest && !r.daily && !fix;
  const firstGo = !!rec.firstSolve || intro;
  const crown = !!r.crown && !fix && !r.daily;
  $("resTitle").textContent = p.title + (check || fix ? "" : r.solved ? " · solved" : "");
  $("resPb").hidden = true; $("resUnlock").hidden = true; $("resCrown").hidden = true; $("resCrown").classList.remove("drop");
  const timeEl = $("resTime"); timeEl.className = "res-time d led hide";
  timeEl.textContent = "";
  if (check) { timeEl.appendChild(document.createTextNode(String(r.score))); timeEl.appendChild(el("small", "", "/" + r.total)); } else timeEl.textContent = formatTime(r.ms);
  const starEls = [...$("resStars").querySelectorAll(":scope > svg")]; starEls.forEach((n) => n.setAttribute("class", ""));
  starEls.forEach((n, i) => { n.style.display = intro && i > 0 ? "none" : ""; });   // the First cube wins one star, and it counts
  $("resStars").style.visibility = fix || (r.daily && practice) ? "hidden" : "";

  // one sub-line
  const sub = $("resSub"); sub.textContent = "";
  if (check) sub.textContent = "in " + formatTime(r.ms);
  else if (practice && r.daily) { const dms = dailyRec && dailyRec.ms != null ? dailyRec.ms : dailyState().ms; sub.textContent = dms != null ? "Today’s time: " + formatTime(dms) : ""; }
  else if (r.penalties) sub.appendChild(el("b", "", r.penalties + (r.penalties === 1 ? " slip, +" : " slips, +") + ((r.penalties * PENALTY_MS) / 1000).toFixed(2)));
  else sub.textContent = "No slips!";

  // one headline: what just happened, in the solve loop's own words
  let head = r.headline && r.headline.text ? { kind: r.headline.kind, text: r.headline.text } : null;
  const goalGiven = r.nextGoal && r.nextGoal.text ? r.nextGoal.text : "";
  if (!head || (head.kind === "goal" && head.text === goalGiven)) {
    if (check) head = { kind: "check", text: r.score + " out of " + r.total };
    else if (isBest && rec.firstSolve) head = { kind: "first", text: "Cracked it!" };
    else if (isBest && rec.prevBest != null) head = { kind: "best", text: diffText(rec.prevBest - r.ms) + " faster!" };
    else if (r.daily && !practice) head = { kind: "first", text: "Daily cracked!" };
    else head = { kind: "solved", text: fix ? "" : "Solved!" };
  }
  const headEl = $("resHead"); headEl.className = "res-head" + (["best", "first", "crown", "daily"].includes(head.kind) ? " gold" : head.kind === "near" ? " near" : "");
  headEl.textContent = head.text;
  headEl.style.visibility = "hidden";

  // one goal line: the next shelf when it is close, else the next thing to beat, else the next cube to win
  const goal = $("resGoal"); goal.textContent = "";
  let prog = $("resProg"); if (prog) prog.remove();
  const end = (t) => t + (/[.!?]$/.test(t) ? "" : ".");
  const sp = unlocked.length || fix || r.daily || intro ? null : r.shelfProgress || localShelfProgress(p);
  const spNear = sp && sp.text && (sp.starsLeft == null || sp.starsLeft <= 3) && (sp.crackedLeft == null || sp.crackedLeft <= 3);
  const withThumb = (text, type, moves, skin, dark) => { const im = el("img", dark ? "dark" : ""); im.alt = ""; thumbInto(im, type, moves, 96, null, skin); goal.appendChild(im); const t = el("span"); t.appendChild(hintNodes(end(text))); goal.appendChild(t); };
  if (practice && r.daily) goal.textContent = "A practice run. " + (goalGiven && r.nextGoal.kind === "streak" ? end(goalGiven) : "Your first go of the day is the one that counts.");
  else if (fix) goal.textContent = "Quick practice on the facts that slowed you down.";
  else if (intro) goal.textContent = goalGiven ? end(goalGiven) : "Now pick a cube from your shelf.";
  else if (r.daily) {
    const n = (dailyRec && dailyRec.streak) || dailyState().streak || 1;
    goal.textContent = goalGiven && r.nextGoal.kind === "streak" ? end(goalGiven) : n <= 1 ? "Come back tomorrow to start a streak." : "Day " + n + " in a row! Come back tomorrow for day " + (n + 1) + ".";
  }
  else if (spNear) withThumb(sp.text, sp.type || (SHELVES.find((x) => x.shelf === sp.shelf) || {}).type || "cube3", PRETTY.slice(0, 3));
  else if (goalGiven) goal.textContent = end(goalGiven);
  else { const nx = (call(store, "rewards") || {}).next; if (nx && nx.text && nx.kind === "skin") { const sk = (call(store, "rewards").skins || []).find((x) => x.id === nx.id); withThumb(nx.text, "cube3", [], sk, true); } }

  // tiles: fewer on a first solve, none after the First cube
  const set = (id, t) => { $(id).textContent = t; };
  const chainN = r.longestChain !== undefined ? r.longestChain : (r.maxChain >= 2 ? r.maxChain : null);
  $("tileBest").classList.toggle("gold", isBest);
  $("tileAo5").classList.toggle("gold", !!rec.newBestAo5);
  $("tileAo5").hidden = firstGo && !check && !r.daily;
  $("tileChain").hidden = chainN == null;
  if (check) {
    $("tileBest").firstElementChild.textContent = "Best score"; set("resBest", (s.bestScore != null ? s.bestScore : r.score) + "/" + r.total);
    set("resBestNote", rec.newBest ? (rec.prevBest != null ? "up by " + (r.score - rec.prevBest) : "first go!") : "");
    $("tileAo5").firstElementChild.textContent = "Time"; set("resAo5", formatTime(r.ms)); set("resAo5Note", (r.ms / r.total / 1000).toFixed(1) + " s each");
  } else if (r.daily) {
    const dst = dailyState(), dms = dailyRec && dailyRec.ms != null ? dailyRec.ms : dst.ms;
    $("tileBest").firstElementChild.textContent = "Today"; set("resBest", dms != null ? formatTime(dms) : "--.--"); set("resBestNote", practice ? "your first go" : "locked in");
    $("tileAo5").firstElementChild.textContent = "Best streak"; set("resAo5", String((dailyRec && dailyRec.bestStreak) || dst.bestStreak || 0)); set("resAo5Note", dailyRec && dailyRec.newBestStreak ? "new record!" : "days");
  } else if (!fix && !intro) {
    $("tileBest").firstElementChild.textContent = "Best time"; set("resBest", s.best != null ? formatTime(s.best) : formatTime(r.ms));
    set("resBestNote", isBest ? (rec.prevBest != null ? diffText(rec.prevBest - r.ms) + " faster" : "first solve!") : s.best != null ? "+" + diffText(r.ms - s.best) + " off" : "");
    $("tileAo5").firstElementChild.textContent = "Average of 5";
    set("resAo5", rec.ao5 ? formatTime(rec.ao5.value) : "--.--");
    set("resAo5Note", rec.ao5 ? (rec.newBestAo5 ? "best average!" : s.bestAo5 != null ? "best " + formatTime(s.bestAo5) : "") : (5 - Math.min(4, (s.solves || []).length)) + " more to go");
  }
  if (chainN != null) { set("resChain", "×" + chainN); set("resChainNote", r.perfectChain || chainN >= r.total ? "perfect chain!" : s.bestChain && s.bestChain > chainN ? "best ×" + s.bestChain : "fast answers in a row"); }
  const tiles = [...$("resTiles").children].filter((t) => !t.hidden).length;
  $("resTiles").hidden = fix || intro || !tiles;
  $("resTiles").className = "tiles " + (tiles >= 3 ? "three" : tiles === 2 ? "two" : "one");

  // last five: only once there is something to compare
  const aoRow = $("resAo5Row"); aoRow.hidden = check || fix || intro || !!r.daily || (s.solves || []).length < 2;
  if (!aoRow.hidden) {
    const times = s.solves.slice(-5).map((x) => x.ms), a = rec.ao5;
    const box = $("resAo5Times"); box.textContent = "";
    for (let i = 0; i < 5; i++) {
      if (i < times.length) {
        const dropped = a && a.dropped.includes(i);
        const spn = el("span", (dropped ? "drop" : "") + (i === times.length - 1 ? " now" : ""), formatTime(times[i]));
        if (dropped) spn.setAttribute("aria-label", formatTime(times[i]) + ", dropped");
        box.appendChild(spn);
      } else box.appendChild(el("span", "empty", "–"));
    }
    aoRow.querySelector("h5 span").textContent = a ? "your middle 3 count" : (5 - times.length) + " more for your first average";
  }

  // facts to fix: only when there is something to fix (the Tables Check lists every miss with its answer)
  const chips = $("resSlowChips"); chips.textContent = "";
  const canFix = typeof Q.fixPuzzle === "function" && !fix && !intro;
  const fixKeys = Array.isArray(r.fixKeys) ? r.fixKeys.slice(0, 3) : [];
  let facts = [];
  if (fix && Array.isArray(r.fixed)) facts = r.fixed.map((f) => ({ key: f.key, label: f.label, note: f.fixed ? "fixed!" : (f.ms / 1000).toFixed(1) + " s", cls: f.fixed ? "ok" : "" }));
  else if (check && Array.isArray(r.missed)) facts = r.missed.map((f) => ({ key: f.key, label: f.label + (f.answer != null ? " = " + f.answer : ""), note: f.timedOut ? "out of time" : "missed", cls: "miss" }));
  else if (fixKeys.length) {
    facts = (r.slow || []).map((f) => ({ key: f.key, label: f.label, note: f.note || ((f.ms / 1000).toFixed(1) + " s" + (f.wrong ? " · slip" : f.hinted ? " · hint" : "")), cls: f.wrong ? "miss" : "" }));
    for (const m of r.missed || []) if (!facts.some((f) => f.key === m.key) && facts.length < 4) facts.push({ key: m.key, label: m.label, note: m.tries ? "slip" : "hint", cls: m.tries ? "miss" : "" });
    facts.sort((a, b) => (fixKeys.includes(b.key) ? 1 : 0) - (fixKeys.includes(a.key) ? 1 : 0));
  }
  const MAXF = check ? 8 : 4;
  facts.slice(0, MAXF).forEach((f) => {
    const c = el(canFix && f.key ? "button" : "span", "fact " + f.cls, f.label);
    c.appendChild(el("i", "", f.note));
    if (canFix && f.key) { c.dataset.key = f.key; c.setAttribute("aria-label", "Practise " + f.label); }
    chips.appendChild(c);
  });
  // the ones got wrong that need working out, with the working
  if (typeof Q.methodFor === "function" && !check) for (const f of facts.filter((x) => x.cls === "miss").slice(0, 2)) { const q = f.key && Q.questionForKey(f.key), how = q && Q.methodFor(q); if (how) { const line = el("p", "howto"); line.append(el("b", "", q.text + ": "), how + (q.choices ? "" : " Answer: " + q.answer + ".")); chips.appendChild(line); } }
  if (facts.length > MAXF) chips.appendChild(el("span", "fact more", "+" + (facts.length - MAXF) + " more"));
  const keysForFix = fixKeys.length ? fixKeys : check ? facts.map((f) => f.key).filter(Boolean).slice(0, 3) : [];
  $("btnFix").hidden = !canFix || !keysForFix.length;
  $("btnFix").dataset.keys = keysForFix.join("|");
  $("resSlowTitle").textContent = fix ? "How it went" : check ? "Ones to practise" : "Your slowest facts";
  $("resSlowHint").textContent = canFix && facts.length ? "tap one to practise" : "";
  const got = r.gotItText || (Array.isArray(r.gotIt) && r.gotIt.length ? "Fixed in the solve: " + r.gotIt.map((k) => ((r.missed || []).find((m) => m.key === k) || {}).label || (/[×÷]/.test(k) ? k : "")).filter(Boolean).join(", ") + " ✓" : "");
  $("resGotIt").hidden = !got || /: ✓$/.test(got); $("resGotIt").textContent = got || "";
  $("resSlow").hidden = !facts.length;

  // daily row, the name link (asked once, ever), buttons
  $("resDaily").hidden = !r.daily;
  if (r.daily) { $("resStreak").textContent = String((dailyRec && dailyRec.streak) || dailyState().streak || 0); paintWeek($("resWeek")); }
  const askName = (store.getProfile().name || DEFAULT_NAME) === DEFAULT_NAME && !r.daily && !fix && !intro && !check && !facts.length && !uiPrefs.get("nameAsked");   // only where there is room for it
  $("btnNameIt").hidden = !askName; if (askName) uiPrefs.set("nameAsked", true);
  const canShare = (!!r.daily && (dailyRec || dailyState().ms != null)) || (isBest && !check && !firstGo);
  $("btnShare").hidden = !canShare;
  $("btnNextPuzzle").hidden = !!r.daily || intro;
  $("resBtns").classList.toggle("three", !$("btnShare").hidden && !$("btnNextPuzzle").hidden);
  $("btnAgain").textContent = intro ? "To my shelf" : r.daily ? "Practice run" : "Again";
  $("btnShelf").hidden = intro;
  $("resBtns").classList.toggle("solo", intro);
  $("resScroll").scrollTop = 0;
  const more = $("resMore"); more.classList.add("wait");

  goto("result");
  flatSync();
  // The reveal. Full for a first crack, a best or a new star; quick otherwise. A tap anywhere skips to the end.
  revealing = true; skipReveal = false;
  const alive = () => run === resultRun;
  await beat(full ? 420 : 180); if (!alive()) return;
  timeEl.classList.remove("hide"); timeEl.classList.add("stamp");
  const panel = $("resPanel"); panel.classList.remove("thud"); void panel.offsetWidth; panel.classList.add("thud");
  haptic(30); if (!skipReveal) call(audio, "key");
  await beat(full ? 460 : 220); if (!alive()) return;
  for (let i = 0; i < runStars; i++) {
    starEls[i].setAttribute("class", "on" + (crown ? " crown" : "")); if (!skipReveal) { audio.star(i); haptic(15); }
    await beat(full ? 300 : 150); if (!alive()) return;
  }
  if (crown) {                                                     // the crown drops onto the three stars
    $("resCrown").hidden = false; void $("resCrown").offsetWidth; $("resCrown").classList.add("drop");
    timeEl.classList.add("gold"); if (!skipReveal) call(audio, "crown"); haptic([20, 40, 60]);
    await beat(full ? 380 : 160); if (!alive()) return;
  }
  headEl.style.visibility = ""; if (headEl.textContent) headEl.classList.add("show");
  const pill = crown && (r.crownWon != null ? r.crownWon : !rec.crownBefore) ? "Crown won" : isBest ? (rec.firstSolve ? (check ? "First score" : "First solve") : "New best") : intro ? "First solve" : "";
  if (pill) { $("resPb").hidden = false; $("resPb").textContent = pill; timeEl.classList.add("gold"); }
  if (isBest || crown || intro) { if (r.legacy) audio.best(); haptic([20, 40, 20, 40, 60]); if (full && !skipReveal) confetti(46, { x: 0.5, y: 0.5 }); }
  else if (head.kind === "near" && !skipReveal) call(audio, "nearMiss");
  if (unlocked.length) {                                           // said once here, on the card; the sweeping banner is for the shelf
    await beat(380); if (!alive()) return;
    const u = unlocked[0], info = SHELVES.find((x) => x.shelf === u.shelf) || u;
    $("resUnlockTitle").textContent = (info.blurb || "New cubes") + " unlocked!";
    thumbInto($("resUnlockThumb"), info.type || "cube3", PRETTY.slice(0, 4), 160);
    $("resUnlock").hidden = false; $("resScroll").scrollTop = 0;
    if (!reducedMotion()) confetti(60, { x: 0.5, y: 0.45 });
    call(audio, "unlock"); haptic([30, 50, 30, 50, 90]);
    await beat(900); if (!alive()) return;
  }
  // a new cube or mat: the prize is opened before the buttons wake
  const won = (r.rewards || rec.rewards || []).filter((x) => x && x.id);
  if (won.length) {
    pendingPrizes.push(...won.slice(1));
    skipReveal = false;
    await beat(full ? 520 : 260); if (!alive()) return;
    revealing = false; skippers = [];
    await showPrize(won[0], p.type); if (!alive()) return;
  }
  await beat(full ? 260 : 80); if (!alive()) return;
  more.classList.remove("wait");
  revealing = false; skippers = [];
  $("btnAgain").classList.add("pulse");
  if (matchMedia("(hover: hover)").matches && !topModal()) $("btnAgain").focus({ preventScroll: true });
  if (alive() && screen === "result") call(stage, "setSpin", 8);                      // the solved cube turns slowly, like a trophy
}
// "2 more ★ to open the 3 × 3 cubes", worked out here when the solve loop does not say
function localShelfProgress(p) {
  const nxt = SHELVES.find((s) => s.shelf === p.shelf + 1); if (!nxt) return null;
  const first = PUZZLES.find((x) => x.shelf === nxt.shelf); if (!first || store.isOpen(first)) return null;
  const up = call(store, "unlockProgress", nxt.shelf);
  if (up && up.text) return { shelf: nxt.shelf, type: nxt.type, text: up.text };
  const hint = store.openHint(first); if (!hint) return null;
  const m = /^(\d+) more ★/.exec(hint);
  return { shelf: nxt.shelf, type: nxt.type, text: m ? m[1] + " more ★ to open the " + nxt.blurb : hint + " to open the " + nxt.blurb };
}

function startFix(keys) {
  if (typeof Q.fixPuzzle !== "function" || !keys.length) return;
  startSolve(Q.fixPuzzle(keys.slice(0, 3)), null);
}
$("btnFix").addEventListener("click", () => startFix(($("btnFix").dataset.keys || "").split("|").filter(Boolean)));
$("resSlowChips").addEventListener("click", (e) => {
  const c = e.target.closest("button.fact"); if (!c) return;
  const rest = ($("btnFix").dataset.keys || "").split("|").filter((k) => k && k !== c.dataset.key);
  startFix([c.dataset.key, ...rest]);
});
function playAgain() {
  if (!lastResult) return;
  const { r } = lastResult;
  if (r.first || isFirstCube(r.puzzle)) { toShelf(); return; }       // the First cube is played once: on to the shelf
  if (r.daily) { const d = dailyNow(); startSolve(d.puzzle, d); } else startSolve(r.puzzle, null);
}
function toShelf() { cancelResult(); goto("shelf"); if (!pendingUnlock.length) scrollShelfTo(lastPlayedId); }
$("btnAgain").addEventListener("click", playAgain);
$("btnShelf").addEventListener("click", toShelf);
$("btnNextPuzzle").addEventListener("click", () => {
  const here = lastResult.r.puzzle.fix ? lastPlayedId : lastResult.r.puzzle.id;
  const open = PUZZLES.filter((p) => store.isOpen(p)), i = open.findIndex((p) => p.id === here);
  const nx = nextUp(here), cand = nx.id !== here ? nx : open[(i + 1) % open.length];
  if (pendingUnlock.length) { toShelf(); return; }                  // the new shelf opening is the next thing to see
  cancelResult();
  goto("shelf"); scrollShelfTo(cand.id);
  setTimeout(() => { if (screen === "shelf") openPre(cand, null); }, 260);
});
$("btnShare").addEventListener("click", async () => {
  const { r, dailyRec } = lastResult, prof = store.getProfile();
  const btn = $("btnShare"); btn.disabled = true;
  try {
    const dms = r.daily ? (dailyRec && dailyRec.ms != null ? dailyRec.ms : dailyState().ms) : r.ms;
    const first = !(r.practice || (dailyRec && dailyRec.alreadyDone));
    const canvas = await drawShareCard({
      name: prof.name, year: prof.year, timeText: formatTime(dms), stars: r.daily ? store.starsFor(r.puzzle, dms) : (r.stars != null ? r.stars : store.starsFor(r.puzzle, r.ms)),
      streak: r.daily ? ((dailyRec && dailyRec.streak) || dailyState().streak || 0) : 0,
      heading: r.daily ? "Daily Scramble  ·  " + new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long" }) : "New best  ·  " + r.puzzle.title,
      caption: r.daily ? "to crack today’s cube" : "to crack the " + typeLabel(r.puzzle.type).toLowerCase(),
      thumb: makeThumb(r.puzzle.type, [], 512, { el: 0.5, shadow: false }),
      slips: first || !r.daily ? r.penalties : null, chain: first || !r.daily ? r.maxChain : 0, crown: !!r.crown,
    });
    window.__ccShare = canvas;
    const how = await shareCanvas(canvas, { fileName: r.daily ? "daily-scramble.png" : "new-best.png", text: r.daily ? "I cracked today’s " + GAME_NAME + " Daily Scramble in " + formatTime(dms) + "!" : "My new best on " + r.puzzle.title + " in " + GAME_NAME + ": " + formatTime(dms) + "!" });
    if (how === "saved") toast("Picture made. Look in your downloads.");
  } catch (e) { console.warn(e); toast("Could not make the picture this time"); }
  btn.disabled = false;
});

// ------------------------------------------------------------------------------------------------
// Cube Bag: every cube and mat, worn with one tap. And the prize reveal when one is won.
// ------------------------------------------------------------------------------------------------
const BAG_VIEW = { el: 0.5, shadow: true };
const bagData = () => call(store, "rewards") || { skins: [], mats: [], next: null };
const owned = (x) => !!(x.owned != null ? x.owned : x.earned);
const bagFresh = () => { const d = bagData(); return d.fresh != null ? d.fresh > 0 : !!uiPrefs.get("bagNew"); };
function paintBagLine() {
  const d = bagData(), nx = d.next, line = $("bagLine");
  $("bagDot").hidden = !bagFresh();
  line.hidden = !nx || !nx.text;
  if (line.hidden) return;
  const list = nx.kind === "mat" ? d.mats : d.skins, item = list.find((x) => x.id === nx.id) || {};
  const txt = $("bagLineTxt"); txt.textContent = ""; txt.appendChild(hintNodes(nx.text));
  const pr = nx.progress != null ? nx.progress : item.progress != null ? item.progress : nx.kind === "skin" && item.stars ? 1 - nx.left / item.stars : 0;
  $("bagLineBar").style.width = Math.round(Math.max(0.04, Math.min(1, pr)) * 100) + "%";
  if (nx.kind === "skin") thumbInto($("bagLineThumb"), "cube3", [], 96, null, item); else thumbInto($("bagLineThumb"), "cube3", [], 96, null, null, item);
}
function bagTile(x, kind, isNext) {
  const has = owned(x), on = has && (kind === "skin" ? (curSkin() || {}).id === x.id : (curMat() || {}).id === x.id);
  const b = el("button", "bt " + kind + (has ? " own" : " locked") + (on ? " on" : "") + (isNext ? " nextone" : "") + (x.isNew ? " new" : ""));
  b.dataset.kind = kind; b.dataset.id = x.id; b.setAttribute("aria-pressed", String(on));
  const th = el("span", "bt-th"), img = el("img"); img.alt = ""; img.draggable = false;
  if (kind === "skin") thumbInto(img, "cube3", [], 192, BAG_VIEW, x);
  else { th.style.setProperty("--mc", x.colour || "#0d2429"); th.style.setProperty("--ma", x.accent || "#3dffd2"); thumbInto(img, "cube3", [], 192, BAG_VIEW, null, x); }
  th.appendChild(img);
  if (!has) th.appendChild(icon("lock", "lk"));
  b.appendChild(th);
  b.appendChild(el("b", "", x.name));
  const cost = x.costText || (kind === "skin" ? x.stars + (x.stars === 1 ? " star" : " stars") : x.streak + " day streak");
  const st = el("span", "bt-st", has ? (on ? (kind === "skin" ? "Wearing" : "In use") : "Tap to use") : cost);
  b.appendChild(st);
  if (!has && isNext) {
    const left = kind === "skin" ? (x.starsLeft != null ? x.starsLeft : 0) : (x.daysLeft != null ? x.daysLeft : 0);
    const need = kind === "skin" ? x.stars : x.streak;
    const pr = x.progress != null ? x.progress : need ? 1 - left / need : 0;
    const bar = el("span", "bt-bar"); const fill = el("i"); fill.style.width = Math.round(Math.max(0.05, Math.min(1, pr)) * 100) + "%"; bar.appendChild(fill); b.appendChild(bar);
    const more = el("small", "bt-left"); more.appendChild(hintNodes(x.leftText || (kind === "skin" ? left + " more ★" : left + (left === 1 ? " more day" : " more days")))); b.appendChild(more);
  }
  b.setAttribute("aria-label", x.name + (kind === "skin" ? " cube" : " mat") + ". " + (has ? (on ? "In use" : "Tap to use") : "Locked. " + cost));
  return b;
}
function renderBag() {
  const d = bagData();
  $("bagStars").textContent = d.stars != null ? d.stars : store.totalStars();
  for (const [kind, list, boxId, nId] of [["skin", d.skins || [], "bagSkins", "bagSkinsN"], ["mat", d.mats || [], "bagMats", "bagMatsN"]]) {
    const box = $(boxId); box.textContent = "";
    const nextId = (list.find((x) => !owned(x)) || {}).id;
    list.forEach((x) => box.appendChild(bagTile(x, kind, x.id === nextId)));
    $(nId).textContent = list.filter(owned).length + " of " + list.length;
  }
  const nx = $("bagNext"); nx.textContent = "";
  const lines = [d.next, d.nextMat].filter((x, i, a) => x && x.text && a.findIndex((y) => y && y.id === x.id) === i);
  lines.forEach((x, i) => { if (i) nx.appendChild(el("br")); nx.appendChild(hintNodes(x.text + ".")); });
  if (!lines.length) nx.textContent = "You have won everything in the bag!";
  paintBagHero(false);
  $("bagScroll").scrollTop = 0;
  call(store, "seenRewards"); uiPrefs.set("bagNew", false);
}
function paintBagHero(turn) {
  const skin = curSkin(), mat = curMat();
  $("bagWear").textContent = (skin ? skin.name + " cube" : "") + (mat ? " · " + mat.name + " mat" : "");
  $("bagFlat").hidden = !!stage;
  if (!stage) { $("bagFlat").src = flatThumb("cube3", PRETTY, 560, skin); return; }
  if (turn) { applyLook(); call(stage, "turn", "U", { ms: 320, chain: 0 }); return; }
  call(stage, "setPuzzle", { type: "cube3", moves: PRETTY, skin, mat }); applyLook();
  call(stage, "setChain", 0); call(stage, "setTimer", "", "idle");
  placeCube();
  call(stage, "setSpin", reducedMotion() ? 0 : 14);
}
function leaveBag() { call(stage, "setSpin", 0); }
// choosing: the shelf pictures, the hero and the cube in play all change with it
function wearReward(kind, id) {
  const ok = kind === "skin" ? call(store, "setSkin", id) : call(store, "setMat", id);
  if (ok === false) return false;
  applyLook();
  return true;
}
function bagTap(e) {
  const b = e.target.closest(".bt"); if (!b) return;
  const kind = b.dataset.kind, id = b.dataset.id, d = bagData(), x = (kind === "skin" ? d.skins : d.mats).find((k) => k.id === id); if (!x) return;
  if (!owned(x)) {
    b.classList.remove("nope"); void b.offsetWidth; b.classList.add("nope"); audio.miss(); haptic(20);
    const left = kind === "skin" ? x.starsLeft : x.daysLeft;
    toast(kind === "skin" ? left + (left === 1 ? " more star wins" : " more stars win") + " the " + x.name + " cube." : "Play the Daily " + x.streak + " days in a row for the " + x.name + " mat.");
    return;
  }
  if (b.classList.contains("on")) return;
  if (!wearReward(kind, id)) return;
  call(audio, "turn", 0, 300); haptic(18);
  for (const t of b.parentElement.children) { const on = t === b; t.classList.toggle("on", on); t.setAttribute("aria-pressed", String(on)); const st = t.querySelector(".bt-st"); if (t.classList.contains("own")) st.textContent = on ? (kind === "skin" ? "Wearing" : "In use") : "Tap to use"; }
  b.classList.remove("pick"); void b.offsetWidth; b.classList.add("pick");
  paintBagHero(true);
}
$("bagSkins").addEventListener("click", bagTap);
$("bagMats").addEventListener("click", bagTap);
$("btnBag").addEventListener("click", () => goto("bag"));
$("bagLine").addEventListener("click", () => goto("bag"));
$("bagBack").addEventListener("click", () => goto("shelf"));

// The prize: a dark, wrapped cube drops in, shakes, and bursts open into the new one.
let prizeRun = 0, prizeEnd = null, prizeItem = null;
function showPrize(rw, type) {
  return new Promise((res) => {
    const run = ++prizeRun, d = bagData(), isMat = rw.kind === "mat";
    const item = Object.assign({}, rw, (isMat ? d.mats : d.skins || []).find((x) => x.id === rw.id) || {});
    prizeItem = { kind: isMat ? "mat" : "skin", id: rw.id };
    uiPrefs.set("bagNew", true);
    const t = type === "mirror" ? "cube3" : type || "cube3", dlg = $("prize");
    $("prizeKick").textContent = isMat ? "New mat" : "New cube";
    $("prizeName").textContent = item.name || "";
    const cost = item.costText && item.costText !== "Free" ? item.costText : isMat ? (item.streak ? item.streak + " day streak" : "") : item.stars ? item.stars + (item.stars === 1 ? " star" : " stars") : "";
    $("prizeHow").textContent = cost && !(lastResult && lastResult.r && lastResult.r.first) ? "You won it with " + (isMat ? "a " : "") + cost + "!" : "It is yours to keep.";
    $("prizeImg").src = isMat ? makeThumb(t, [], 384, BAG_VIEW, null, item) : makeThumb(t, [], 384, BAG_VIEW, item);
    const pm = $("prizeMat"); pm.hidden = !isMat; pm.style.setProperty("--mc", item.colour || "#0d2429"); pm.style.setProperty("--ma", item.accent || "#3dffd2");
    dlg.classList.toggle("mat", isMat);
    dlg.dataset.step = "drop";
    prizeEnd = (use) => { prizeEnd = null; closeModal("prize"); res(!!use); };
    openModal("prize", "prizeUse");
    const burst = () => {
      if (run !== prizeRun || dlg.dataset.step === "burst") return;
      dlg.dataset.step = "burst";
      call(audio, "unlock"); haptic([30, 40, 30, 40, 100]);
      if (!reducedMotion()) confetti(40, { x: 0.5, y: 0.4 });
    };
    $("prizeBox").onclick = burst;
    (async () => {
      await wait(FAST ? 40 : reducedMotion() ? 200 : 750); if (run !== prizeRun || !prizeEnd) return;
      if (dlg.dataset.step === "drop") { dlg.dataset.step = "shake"; call(audio, "tense", 2); haptic([15, 60, 15, 60, 15]); }
      await wait(FAST ? 40 : reducedMotion() ? 200 : 1050); if (run !== prizeRun || !prizeEnd) return;
      burst();
    })();
  });
}
function closePrize(use) {
  if ($("prize").dataset.step !== "burst") { $("prizeBox").onclick && $("prizeBox").onclick(); return; }
  if (use && prizeItem) {
    wearReward(prizeItem.kind, prizeItem.id);
    if (screen === "shelf") renderShelf();
    if (screen === "result" || screen === "solve") call(stage, "renderOnce");
  }
  if (prizeEnd) prizeEnd(use);
  paintBagLine();
}
$("prizeUse").addEventListener("click", () => closePrize(true));
$("prizeLater").addEventListener("click", () => closePrize(false));
// prizes that could not be opened where they were won (a race, a second prize in one solve) wait for the shelf
let prizeT = 0;
function prizeSoon() {
  clearTimeout(prizeT);
  if (!pendingPrizes.length) return;
  prizeT = setTimeout(async () => {
    if (screen !== "shelf" || topModal() || pendingUnlock.length) { if (screen === "shelf") prizeSoon(); return; }
    const rw = pendingPrizes.shift();
    await showPrize(rw, (SHELVES.find((x) => x.shelf === (store.getProfile().year || 3)) || {}).type || "cube3");
    prizeSoon();
  }, FAST ? 120 : 900);
}

// ------------------------------------------------------------------------------------------------
// Versus: race a grown-up on one phone. The child solves, passes the phone, the grown-up chases the ghost.
// ------------------------------------------------------------------------------------------------
const HEADS = [0, 5000, 10000, 20000];
let vsPuzzle = null, vsHead = 5000, vsLast = null;
const vsTally = { child: 0, grown: 0, run: 0 };        // this sitting only
const vsNow = () => { try { const v = solve.versus; return v && v.active !== false ? v : null; } catch (e) { return null; } };
const canVersus = (p, daily) => typeof solve.startVersus === "function" && !daily && !!p && p.mode !== "check" && !p.fix && !isFirstCube(p) && cracked(p);
function vsStep(step) {
  const dlg = $("vs"); dlg.dataset.step = step;
  for (const pane of dlg.querySelectorAll(".vs-pane")) pane.hidden = pane.dataset.pane !== step;
}
function paintHeads() {
  for (const b of $("vsHeads").children) { const on = Number(b.dataset.ms) === vsHead; b.setAttribute("aria-checked", String(on)); b.tabIndex = on ? 0 : -1; }
  $("vsNote").textContent = vsHead ? "The grown-up starts with " + vsHead / 1000 + " seconds on the clock." : "No head start. May the fastest fingers win!";
}
function openVersus(p) {
  if (!p) return;
  vsPuzzle = p; closeModal("pre");
  $("vsKick").textContent = "Race a grown-up · " + p.title;
  $("vsTitle").textContent = "You go first!";
  $("vs").classList.remove("kidwin");
  paintHeads(); vsStep("setup");
  openModal("vs", "vsStart");
}
function vsBegin() {
  closeModal("vs");
  const p = vsPuzzle;
  if (vsNow() && typeof solve.versusRematch === "function") { cancelResult(); call(stage, "setSpin", 0); solve.versusRematch({ handicapMs: vsHead }); }
  else startSolve(p, null, () => { if (solve.startVersus(p, { handicapMs: vsHead }) === false) solve.start(p, { seed: ((Math.random() * 4294967296) >>> 0) || 1 }); });
  vsHud("child");
  placeCube(); placeSoon();
}
function vsHud(role) {
  const v = vsNow(); if (!v) { delete document.body.dataset.vs; $("hudWho").hidden = true; return; }
  document.body.dataset.vs = role;
  const name = kidName(v), w = $("hudWho"); w.hidden = false;
  w.textContent = role === "child" ? (name === "You" ? "Your go" : name + "’s go") : "Grown-up" + (v.handicapMs ? " · +" + v.handicapMs / 1000 + " s" : "");
  w.classList.toggle("grown", role !== "child");
}
const kidName = (v) => { const n = (v && v.childName) || store.getProfile().name || DEFAULT_NAME; return n === DEFAULT_NAME ? "You" : n; };
// The solve loop calls this at the end of each leg: after the child ("handover") and after the grown-up ("done").
function onVersus(v, r) {
  if (!v) return;
  if (r && v.stage !== "done") {                                    // the child's leg is a real solve: stars, shelves and prizes all count
    const rec = r.rec || {};
    const unlocked = (r.unlocked || rec.unlocked || []).filter((u) => u && u.shelf);
    if (unlocked.length) pendingUnlock = unlocked.map((u) => u.shelf);
    if (rec.starsAfter > rec.starsBefore) starGain = { id: r.puzzle.id, from: rec.starsBefore || 0, to: rec.starsAfter };
    pendingPrizes.push(...(r.rewards || rec.rewards || []).filter((x) => x && x.id));
    lastResult = { r, rec, dailyRec: null, unlocked };
  }
  const c = v.copy || {}, name = kidName(v);
  if (v.stage === "handover" || v.step === "pass") {
    $("vsKick").textContent = name === "You" ? (c.kicker || "Your time") : name + "’s time";
    $("vsTitle").textContent = (c.title || "Pass the phone") + "!";
    $("vsChildTime").textContent = c.time || (v.child && v.child.time) || formatTime(v.childMs);
    $("vsPassText").textContent = (c.text || "Give it to your grown-up. No peeking!") + (c.note ? " " + c.note : "");
    $("vsGo").textContent = c.button || "I’m the grown-up: GO";
    $("vs").classList.remove("kidwin");
    vsStep("pass"); openModal("vs", "vsGo");
    call(audio, "star", 2); call(stage, "setSpin", 8);
  } else if (v.stage === "done") showVsWin(v);
}
function showVsWin(v) {
  const res = v.result || {}, c = v.copy || {}, name = kidName(v);
  const childMs = res.child != null ? res.child : v.childMs, grownMs = res.adult != null ? res.adult : v.grownMs;
  const winner = res.winner || v.winner || (childMs === grownMs ? "tie" : childMs < grownMs ? "child" : "adult"), kid = winner === "child", tie = winner === "tie";
  const margin = res.marginText || "by " + diffText(Math.abs(childMs - grownMs));
  $("vsKick").textContent = "Race a grown-up · " + (v.puzzle && v.puzzle.title ? v.puzzle.title : vsPuzzle ? vsPuzzle.title : "");
  const title = res.text || c.title || (tie ? "A tie!" : kid ? (name === "You" ? "You win!" : name + " wins!") : "Grown-up wins!");
  $("vsTitle").textContent = tie ? title : title.replace(/!$/, "") + " " + margin + "!";
  $("vsNameA").textContent = name; $("vsNameB").textContent = v.adultName || "Grown-up";
  $("vsTimeA").textContent = formatTime(childMs); $("vsTimeB").textContent = formatTime(grownMs);
  $("vsSideA").classList.toggle("won", kid); $("vsSideB").classList.toggle("won", winner === "adult");
  const head = v.handicapMs != null ? v.handicapMs : vsHead; vsHead = head;
  const slips = (x) => (x && x.penalties ? x.penalties + (x.penalties === 1 ? " slip" : " slips") : "no slips");
  $("vsNoteA").textContent = slips(v.child); $("vsNoteB").textContent = head ? "with +" + head / 1000 + " s" : slips(v.adult);
  const sc = v.score || { child: 0, adult: 0 };
  $("vsScore").textContent = (v.tryFair && head > 0 ? "Three in a row! Try a smaller head start? · " : "") + name + " " + sc.child + " · " + (sc.adult != null ? sc.adult : sc.grown) + " Grown-up";
  $("vsRematch").textContent = c.again || "Rematch";
  vsStep("win"); openModal("vs", "vsRematch");
  $("vs").classList.toggle("kidwin", kid);
  if (kid) { call(audio, "crown"); if (!reducedMotion()) confetti(70, { x: 0.5, y: 0.35 }); haptic([20, 40, 20, 40, 80]); } else call(audio, "star", 1);
  call(stage, "setSpin", 8);
}
function endVersus() { call(solve, "versusEnd"); delete document.body.dataset.vs; $("hudWho").hidden = true; }
function vsToShelf() { closeModal("vs"); endVersus(); try { solve.abort(); } catch (e) { /* nothing running */ } cancelResult(); goto("shelf"); scrollShelfTo(lastPlayedId); }
$("btnVersus").addEventListener("click", () => openVersus(current && current.puzzle));
$("vsHeads").addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return; vsHead = Number(b.dataset.ms); haptic(10); paintHeads(); });
$("vsCancel").addEventListener("click", () => { if (vsNow()) vsToShelf(); else closeModal("vs"); });
$("vsStart").addEventListener("click", vsBegin);
$("vsGo").addEventListener("click", () => { closeModal("vs"); call(stage, "setSpin", 0); solve.versusGo(); vsHud("adult"); placeCube(); placeSoon(); });
$("vsPassQuit").addEventListener("click", vsToShelf);
$("vsRematch").addEventListener("click", vsBegin);
$("vsChange").addEventListener("click", () => { $("vsTitle").textContent = "Pick a head start"; paintHeads(); vsStep("setup"); });
$("vsShelf").addEventListener("click", vsToShelf);

// ------------------------------------------------------------------------------------------------
// Grown-ups
// ------------------------------------------------------------------------------------------------
const paintSetYears = bindYears($("setYears"), () => store.getProfile().year || 3, (y) => { store.setProfile({ year: y }); });
let creditsLoaded = false;
function renderGrown() {
  const prof = store.getProfile();
  $("grownSummary").textContent = learn.summary();
  // 12 x 12 heat grid with headers
  const heat = $("heat"); heat.textContent = "";
  const grid = learn.grid();
  heat.appendChild(el("span", "hx", "×"));
  for (let b = 1; b <= 12; b++) heat.appendChild(el("span", "", String(b)));
  for (let a = 1; a <= 12; a++) {
    heat.appendChild(el("span", "", String(a)));
    for (let b = 1; b <= 12; b++) {
      const c = grid[a - 1][b - 1];
      const btn = el("button", c.level || "unseen");
      btn.dataset.a = a; btn.dataset.b = b; btn.tabIndex = a === 1 && b === 1 ? 0 : -1;
      btn.setAttribute("aria-label", a + " times " + b + ": " + (c.level || "unseen"));
      heat.appendChild(btn);
    }
  }
  $("heatTip").textContent = "Tap a square to see the fact.";
  // the other topics, each with how many were missed
  const topics = learn.topics(), box = $("topicBox"); box.hidden = !topics.length; $("topicList").textContent = "";
  for (const t of topics) {
    const row = el("div", "r"), left = el("span"); left.appendChild(el("b", "", t.name)); left.appendChild(el("br")); left.appendChild(el("small", "", t.n + (t.n === 1 ? " question" : " questions")));
    row.appendChild(left); row.appendChild(el("span", "d", t.wrong ? t.wrong + " missed" : "all right")); $("topicList").appendChild(row);
  }
  // recent solves
  const data = store.getData(), rows = [];
  for (const p of PUZZLES) {
    const s = (data.puzzles && data.puzzles[p.id]) || null; if (!s) continue;
    (s.solves || []).forEach((x, i) => rows.push({ p, date: x.date || "", i, text: formatTime(x.ms), note: (x.pen ? x.pen + (x.pen === 1 ? " slip" : " slips") : "clean") + " · chain ×" + (x.chain || 0) }));
    (s.checks || []).forEach((x, i) => rows.push({ p, date: x.date || "", i, text: x.score + "/" + (x.total || 25), note: x.ms ? "in " + formatTime(x.ms) : "" }));
  }
  rows.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.i - a.i));
  const rec = $("recent"); rec.textContent = "";
  if (!rows.length) rec.appendChild(el("p", "", "Nothing yet. Solves show up here with their times."));
  for (const r of rows.slice(0, 8)) {
    const row = el("div", "r");
    const left = el("span"); left.appendChild(el("b", "", r.p.title)); left.appendChild(el("br")); left.appendChild(el("small", "", niceDate(r.date) + (r.note ? " · " + r.note : "")));
    row.appendChild(left); row.appendChild(el("span", "d", r.text));
    rec.appendChild(row);
  }
  if (data.daily && data.daily.date) {
    const row = el("div", "r");
    const left = el("span"); left.appendChild(el("b", "", "Daily Scramble")); left.appendChild(el("br")); left.appendChild(el("small", "", niceDate(data.daily.date) + " · best streak " + (data.daily.bestStreak || 0)));
    row.appendChild(left); row.appendChild(el("span", "d", data.daily.ms != null ? formatTime(data.daily.ms) : "–"));
    rec.appendChild(row);
  }
  // settings
  $("setSound").checked = !prof.muted;
  $("setHaptic").checked = uiPrefs.haptics;
  $("setName").value = prof.name === DEFAULT_NAME ? "" : prof.name || "";
  paintSetYears();
  if (!creditsLoaded && $("creditsBox").open) {
    creditsLoaded = true;
    fetch("CREDITS.txt").then((r) => (r.ok ? r.text() : Promise.reject())).then((t) => {
      const box = $("creditsBody"); box.textContent = "";
      t.split(/\n\s*\n|\n/).map((x) => x.trim()).filter(Boolean).forEach((para) => box.appendChild(el("p", "", para)));
    }).catch(() => { $("creditsBody").textContent = "Credits are in the CREDITS.txt file that comes with the game."; creditsLoaded = false; });
  }
}
function niceDate(d) {
  if (!d) return "";
  if (d === today()) return "Today";
  const t = new Date(d + "T12:00:00");
  return isNaN(t) ? d : t.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}
$("heat").addEventListener("keydown", (e) => {
  const b = e.target.closest("button"); if (!b) return;
  const d = { ArrowRight: [0, 1], ArrowLeft: [0, -1], ArrowDown: [1, 0], ArrowUp: [-1, 0] }[e.key]; if (!d) return;
  e.preventDefault();
  const a = Math.min(12, Math.max(1, Number(b.dataset.a) + d[0])), bb = Math.min(12, Math.max(1, Number(b.dataset.b) + d[1]));
  const n = $("heat").querySelector('button[data-a="' + a + '"][data-b="' + bb + '"]'); if (!n) return;
  b.tabIndex = -1; n.tabIndex = 0; n.focus(); n.click();
});
$("heat").addEventListener("click", (e) => {
  const b = e.target.closest("button"); if (!b) return;
  $("heat").querySelectorAll(".sel").forEach((n) => n.classList.remove("sel"));
  b.classList.add("sel");
  const a = Number(b.dataset.a), bb = Number(b.dataset.b), c = learn.grid()[a - 1][bb - 1];
  const tip = $("heatTip"); tip.textContent = "";
  tip.appendChild(el("b", "", a + " × " + bb + " = " + a * bb));
  tip.appendChild(document.createTextNode(!c.n ? "  Not asked yet." : "  About " + (c.avgMs / 1000).toFixed(1) + " s. Asked " + c.n + (c.n === 1 ? " time" : " times") + (c.wrong ? ", " + c.wrong + (c.wrong === 1 ? " slip." : " slips.") : ", no slips.")));
});
$("creditsBox").addEventListener("toggle", () => { if ($("creditsBox").open && screen === "grown") renderGrown(); });
$("grownBack").addEventListener("click", () => goto("shelf"));
$("setSound").addEventListener("change", (e) => { store.setProfile({ muted: !e.target.checked }); audio.setMuted(!e.target.checked); if (e.target.checked) audio.star(1); });
$("setHaptic").addEventListener("change", (e) => { uiPrefs.haptics = e.target.checked; haptic(30); });
$("setName").addEventListener("change", (e) => { store.setProfile({ name: e.target.value.trim() || DEFAULT_NAME }); });
// One "are you sure?" for everything that cannot be undone.
let confirmDo = null;
function askConfirm({ title, text, yes, no }, onYes) {
  $("confirmTitle").textContent = title; $("confirmText").textContent = text;
  $("confirmYes").textContent = yes; $("confirmNo").textContent = no;
  confirmDo = onYes;
  openModal("confirm", "confirmNo");
}
$("btnReset").addEventListener("click", () => askConfirm({ title: "Reset everything?", text: "All times, stars, cubes and the tables map on this device will be wiped. This cannot be undone.", yes: "Reset", no: "Keep it" }, () => {
  store.reset(); uiPrefs.clear(); try { learn.resetSession(); } catch (e) { /* optional */ }
  audio.setMuted(false); shownStars = 0; pendingUnlock = []; pendingPrizes = []; lastPlayedId = null; thumbCache.clear();
  applyLook();
  toast("Progress reset");
  showFirst();
}));
$("confirmNo").addEventListener("click", () => closeModal("confirm"));
$("confirm").addEventListener("click", (e) => { if (e.target === $("confirm")) closeModal("confirm"); });
$("confirmYes").addEventListener("click", () => { closeModal("confirm"); const f = confirmDo; confirmDo = null; if (f) f(); });

// ------------------------------------------------------------------------------------------------
// Everywhere: sound on first touch, taps, no long-press menus, keys, back button
// ------------------------------------------------------------------------------------------------
addEventListener("pointerdown", (e) => {
  audio.resume();
  const b = e.target.closest && e.target.closest("button, .switch");
  if (b && !b.disabled && !b.classList.contains("key") && !b.classList.contains("pad")) audio.tap();
}, { capture: true, passive: true });
addEventListener("keydown", () => audio.resume(), { capture: true, once: true });
document.addEventListener("touchstart", () => {}, { passive: true });        // lets :active work on iOS
document.addEventListener("contextmenu", (e) => { if (!e.target.closest("input[type=text], .credits-body")) e.preventDefault(); });
document.addEventListener("selectstart", (e) => { if (!(e.target.closest && e.target.closest("input, .credits-body")) && !(e.target.parentElement && e.target.parentElement.closest("input, .credits-body"))) e.preventDefault(); });
document.addEventListener("dragstart", (e) => e.preventDefault());
document.addEventListener("gesturestart", (e) => { if (screen === "solve" || screen === "result") e.preventDefault(); });
document.addEventListener("dblclick", (e) => e.preventDefault());
// Closes whatever is on top. Returns true if something was closed.
function closeTop() {
  const top = topModal();
  if (top === "confirm") closeModal("confirm");
  else if (top === "nameDlg") closeName();
  else if (top === "prize") closePrize(false);
  else if (top === "pause") { hidePause(); solve.resume(); }
  else if (top === "vs") { if ($("vs").dataset.step === "setup") closeModal("vs"); else if ($("vs").dataset.step === "win") vsToShelf(); }
  else if (top === "pre") closePre();
  else return false;
  return true;
}
addEventListener("keydown", (e) => {
  const typing = e.target && e.target.closest && e.target.closest("input");
  if (e.key === "Escape") {
    if (closeTop()) return;
    if (screen === "solve") showPause();
    else if (screen === "grown" || screen === "bag") goto("shelf");
    else if (screen === "result") toShelf();
  } else if ((e.key === "p" || e.key === "P") && screen === "solve" && !topModal() && !typing) showPause();
  else if ((e.key === "Enter" || e.key === " ") && screen === "result" && !topModal() && !typing && !(e.target.closest && e.target.closest("button")) && !e.repeat) { e.preventDefault(); playAgain(); }
});
addEventListener("popstate", () => {
  if (ignorePop) { ignorePop = false; histSync(); return; }
  const stay = () => { try { if (history.state !== "in") history.pushState("in", ""); } catch (e) { /* ignore */ } };
  if (topModal() && topModal() !== "pause") { closeTop(); if (screen !== "shelf" && screen !== "first") stay(); return; }
  if (screen === "solve") { if (!modalOpen("pause")) showPause(); stay(); return; }
  if (screen === "result") { toShelf(); return; }
  if (screen === "grown" || screen === "bag") goto("shelf");
});

// ------------------------------------------------------------------------------------------------
// Boot
// ------------------------------------------------------------------------------------------------
function hasWebGL() {
  try { const c = document.createElement("canvas"); return !!(c.getContext("webgl2") || c.getContext("webgl")); } catch (e) { return false; }
}
async function boot() {
  store.load();
  const prof = store.getProfile();
  audio.setMuted(!!prof.muted);
  shownStars = store.totalStars();
  try { if (document.fonts && document.fonts.ready) await Promise.race([document.fonts.ready, wait(1200)]); } catch (e) { /* carry on */ }
  if (hasWebGL()) {
    try {
      const { createStage } = await import("./scene.js");
      stage = await createStage($("gl"), { autoStart: false, maxPixelRatio: 2, reducedMotion: reducedMotion() });
      stage.stop();
      call(stage, "setReducedMotion", reducedMotion());
      call(stage, "setActive", false);
      applyLook();
    } catch (e) {
      console.warn("3D stage not available, playing with the drawn cube", e);
      stage = null;
    }
  } else console.warn("No WebGL here: playing with the drawn cube");
  document.body.classList.toggle("nogl", !stage);
  document.body.classList.toggle("nomat", !stage || typeof stage.setMat !== "function");
  document.body.classList.remove("boot");
  try { matchMedia("(prefers-reduced-motion: reduce)").addEventListener("change", () => call(stage, "setReducedMotion", reducedMotion())); } catch (e) { /* old browsers */ }
  hooks();
  if (!prof.year) showFirst(); else goto("shelf");
  if (stage) applyLook();
  // say so once if this device will not keep the save
  let saving = true;
  try { saving = store.save() !== false && call(store, "saveOk") !== false; } catch (e) { saving = false; }
  if (!saving) setTimeout(() => toast("This device is not saving. Times and stars will be lost when you close the game.", 5200), 900);
  // Back to Classmate: when the player came from the Classmate home screen, go back to it rather than forward,
  // so the back gesture on the home screen closes the app and does not re-open this game.
  let cmGoing = false;
  addEventListener("pageshow", () => { cmGoing = false; });
  document.addEventListener("click", (e) => {
    const a = e.target && e.target.closest ? e.target.closest(".cmhome") : null;
    if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey) return;
    let via = false;
    try { via = sessionStorage.getItem("classmate.via") === "1" && document.referrer.replace(/(index\.html)?([?#].*)?$/, "") === new URL("../", location.href).href; } catch (x) {}
    if (!via || history.length < 2) return; // a plain link
    e.preventDefault();
    if (cmGoing) return; // a second tap while the first is still on its way
    cmGoing = true;
    // Go back; only if nothing at all has happened after a good while, go forward instead. The wait is long and is
    // called off as soon as this page starts to leave, so a slow phone never does both.
    let left = false;
    const gone = () => { left = true; };
    addEventListener("pagehide", gone, { once: true });
    addEventListener("beforeunload", gone, { once: true });
    document.addEventListener("visibilitychange", gone, { once: true });
    history.back();
    setTimeout(() => { cmGoing = false; if (!left) location.replace(a.href); }, 1500);
  });
  if ("serviceWorker" in navigator && location.protocol === "https:" && !/claude/.test(location.hostname)) navigator.serviceWorker.register("sw.js", { updateViaCache: "none" }).catch(() => {});
}

// Test hooks for headless play-throughs.
function hooks() {
  window.__cc = {
    get state() { return { screen, phase: solve.phase, idx: solve.S.idx, total: solve.S.total, penalties: solve.S.penalties, chain: solve.S.chain, right: solve.S.right, ms: solve.elapsed(), puzzle: solve.S.puzzle ? solve.S.puzzle.id : null, seed: solve.S.seed, revealing }; },
    answerNow: (correct = true) => solve.answerNow(correct),
    currentQuestion: () => solve.currentQuestion(),
    goto: (name) => { if (name === "first") showFirst(); else goto(name); },
    open: (id) => { const p = getPuzzle(id); if (p) openPre(p, null); },
    play: (id) => { if (id === "daily") { const d = dailyNow(); startSolve(d.puzzle, d); } else startSolve(getPuzzle(id), null); },
    chooseYear, placeCube, renderShelf,
    bag: () => goto("bag"), prize: (rw, type) => showPrize(rw, type || "cube3"), versus: (id) => openVersus(getPuzzle(id)),
    get vs() { return vsNow(); },
    pause: showPause,
    store, learn, audio, solve,
    get stage() { return stage; },
    get lastResult() { return lastResult; },
  };
}

boot().catch((e) => { console.error(e); $("loadmsg").textContent = "Something went wrong. Please reload the page."; });
