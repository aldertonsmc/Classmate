// The solve loop: inspection, questions, keypad, timer, ghost, chain, penalties, finish.
// Rule one: never make the child wait. A right answer fires the turn and shows the next
// question in the same frame; the stage queues turns by itself.
// Every rule and number lives in config.js. What the screens need from here is written down in
// the gameplay API notes (API-gameplay-additions.md, kept with the build notes, not in the game folder).
import {
  PENALTY_MS, SHOW_ANSWER_AFTER, INSPECTION_MS, INSPECTION_RETRY_MS, CHECK, SWALLOW_MS, WRONG_LOCK_MS,
  CHOICE_SHOW_MS, COMEBACK_TURNS, STUCK_MS, STUCK_WINDOWS, NEAR_MISS, TENSE_TURNS, LAST_TURN_MS,
  CELEBRATE_MS, CHAIN_MILESTONES, CHAIN_WORDS, CHAIN_MIN_MS, FIX, BEST_FULL_MIN, GHOST_HIDE_BEHIND_MS, GO_REACTION_MS,
  SLOW_FACT_MS, FEEDBACK_MS, FEEDBACK_MIN_MS, HINT_WORDS_TIMES, VERSUS, DEFAULT_NAME,
} from "./config.js";
import { scramble, invert, makeRng, cubeFromMoves, apply, isSolved, sizeOfType } from "./cube.js";
import { buildQuestions, checkAnswer, nextQuestion, questionForKey, methodFor, fixPuzzle, getPuzzle } from "./questions.js";
import * as learn from "./learn.js";
import * as store from "./store.js";
import audio from "./audio.js";
import * as ui from "./ui.js";

const { $, el, haptic, FAST, wait, withTimeout, pressable, confetti } = ui;
const { formatTime, formatDiff, puzzleStats } = store;
const PAD_COLOURS = ["#ff3b47", "#3b82ff", "#19c46b", "#ffd60a"];
const OPS = /([×÷+−=()])/;
const floor10 = (ms) => Math.floor(Math.max(0, ms) / 10) * 10;
const reduced = () => { try { return !!ui.reducedMotion && ui.reducedMotion(); } catch (e) { return false; } };

// Styles for the parts this file adds to the HUD (ghost, pace, chain break, wrong digits…).
const CSS = `
#pips{position:relative}
#pips b.ghost,#pips b.me{position:absolute;top:50%;left:0;width:22px;height:22px;margin:-11px 0 0 -11px;pointer-events:none;background:center/contain no-repeat;transition:left .28s cubic-bezier(.3,1.3,.5,1),opacity .25s;will-change:left}
#pips b.me{z-index:2;background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath d='M12 1.6 21.4 6.8v10.4L12 22.4 2.6 17.2V6.8z' fill='%233dffd2' stroke='%23061013' stroke-width='1.6' stroke-linejoin='round'/%3E%3Cpath d='M2.6 6.8 12 12l9.4-5.2M12 12v10.4' fill='none' stroke='%23061013' stroke-width='1.6'/%3E%3C/svg%3E");filter:drop-shadow(0 0 5px rgba(61,255,210,.75));transform:translateY(5px)}
#pips b.ghost{z-index:3;background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath d='M12 2.2 20.8 7v10L12 21.8 3.2 17V7z' fill='%23061013' fill-opacity='.72' stroke='%23ffb020' stroke-width='2' stroke-linejoin='round'/%3E%3Cpath d='M3.2 7 12 12l8.8-5M12 12v9.8' fill='none' stroke='%23ffb020' stroke-width='1.6'/%3E%3C/svg%3E");filter:drop-shadow(0 0 5px rgba(255,176,32,.7));opacity:.92;transform:translateY(-7px);transition:opacity .25s}
#pips b.ghost.far{opacity:0}
#pips b.ghost[hidden],#pips b.me[hidden]{display:none}
#pips.lead-ahead{animation:cc-lead-a .6s ease-out}
#pips.lead-behind{animation:cc-lead-b .6s ease-out}
@keyframes cc-lead-a{0%{filter:drop-shadow(0 0 0 rgba(61,220,132,0))}25%{filter:drop-shadow(0 0 10px rgba(61,220,132,1)) brightness(1.5)}100%{filter:none}}
@keyframes cc-lead-b{0%{filter:drop-shadow(0 0 0 rgba(255,176,32,0))}25%{filter:drop-shadow(0 0 10px rgba(255,176,32,1)) brightness(1.3)}100%{filter:none}}
#pips.tense i:not(.on):not(.bad){animation:cc-tense .5s ease-in-out infinite alternate}
@keyframes cc-tense{to{background:#ffb020;box-shadow:0 0 9px rgba(255,176,32,.75)}}
#paceChip,#penChip{font-family:var(--display,inherit);font-weight:700;font-variant-numeric:tabular-nums;letter-spacing:.02em;border-width:1px;border-style:solid}
#paceChip{color:#cfe9e6;border-color:rgba(130,225,215,.28)}
#paceChip.ahead{color:#3ddc84;border-color:rgba(61,220,132,.6)}
#paceChip.behind{color:#ffb020;border-color:rgba(255,176,32,.55)}
#paceChip.calm{color:#cfe9e6;border-color:rgba(130,225,215,.28)}
#paceChip.tick{animation:cc-tick .26s cubic-bezier(.3,1.6,.5,1)}
@keyframes cc-tick{40%{transform:scale(1.16)}}
#timer.score span.of{width:auto;font-size:.42em;opacity:.7;margin-left:.12em}
#timer.best{color:#ffd60a;text-shadow:0 0 26px rgba(255,214,10,.6),0 0 2px rgba(255,214,10,.7)}
#timer.stop{animation:cc-stop .5s cubic-bezier(.3,1.6,.5,1)}
@keyframes cc-stop{0%{filter:brightness(2.4)}30%{transform:scale(1.12)}100%{filter:none}}
.q .slot.wrong{border-color:#ff3b47!important;color:#ff8b93!important;text-shadow:0 0 14px rgba(255,59,71,.7)!important;box-shadow:0 0 0 .08em rgba(255,59,71,.35),0 0 .6em rgba(255,59,71,.6)!important}
.q .slot.wrong::after{display:none!important}
#keypad.lock .key,#choices.lock .pad{opacity:.5;transition:opacity .08s}
#choices .pad.right{box-shadow:0 7px 0 #0c7a43,0 0 0 4px #3dffd2,0 0 30px rgba(61,255,210,.75),inset 0 2px 0 rgba(255,255,255,.3)!important;animation:cc-right .3s ease-in-out 2}
@keyframes cc-right{50%{transform:scale(1.05)}}
.chain.broke{transition:none!important;animation:cc-broke .55s ease-in forwards!important}
@keyframes cc-broke{0%{transform:rotate(6deg) scale(1);opacity:1;filter:none}25%{transform:rotate(-8deg) scale(1.08);opacity:1;filter:grayscale(.2)}100%{transform:translateY(46px) rotate(24deg) scale(.5);opacity:0;filter:grayscale(1)}}
.chain.broke .ring{opacity:0}
.chainword{position:absolute;left:0;right:0;top:8%;text-align:center;font-family:var(--display,inherit);font-weight:700;font-size:clamp(30px,9vw,48px);letter-spacing:.04em;text-transform:uppercase;color:#ffd60a;text-shadow:0 2px 0 #b86508,0 0 26px rgba(255,170,30,.9),0 8px 18px rgba(0,0,0,.7);pointer-events:none;z-index:3;animation:cc-word 1.1s cubic-bezier(.2,.9,.3,1) both}
@keyframes cc-word{0%{transform:scale(.3) rotate(-6deg);opacity:0}18%{transform:scale(1.15) rotate(-3deg);opacity:1}30%{transform:scale(1) rotate(-3deg)}75%{opacity:1}100%{transform:translateY(-22px) rotate(-3deg);opacity:0}}
#lastFact.quick{color:#3dffd2;border-color:rgba(61,255,210,.6)}
#lastFact.slow{color:#ffd9a0;border-color:rgba(255,176,32,.45)}
#lastFact.got{color:#9dffb9;border-color:rgba(25,196,107,.7)}
#lastFact{transition:opacity .35s}
#lastFact.gone{opacity:0}
.qwrap.gap .q{opacity:0}
.q.two{flex-direction:column;gap:.1em;margin-bottom:.12em;font-size:clamp(26px,min(8.4vw,calc(132cqw / var(--n,12))),60px);white-space:nowrap}
.q.two .qt{font-size:1em}.qwrap{container-type:inline-size}
.q.two .qt.tail{font-size:1.1em}
@media (max-height:700px){.q.two{font-size:21px;gap:.06em}}
@media (min-width:900px){.q.two{font-size:clamp(36px,3.5vw,62px)}}
.qwrap .typeit{position:absolute;left:0;right:0;bottom:-7px;text-align:center;font:600 13px/1 var(--text,inherit);letter-spacing:.12em;text-transform:uppercase;color:rgba(61,255,210,.85);pointer-events:none;animation:cc-typeit .3s ease-out both}
@keyframes cc-typeit{from{opacity:0;transform:translateY(-4px)}}
@media (prefers-reduced-motion:reduce){#pips.tense i,.chainword,#timer.stop,#choices .pad.right,#pips.lead-ahead,#pips.lead-behind{animation:none}#pips b.me{transition:none}.chain.broke{animation-duration:.01s!important}}
`;
function addStyles() {
  if (document.getElementById("solve-css")) return;
  const s = document.createElement("style");
  s.id = "solve-css"; s.textContent = CSS;
  document.head.appendChild(s);
}

const NEUTRAL = () => ({ newBest: false, prevBest: null, ao5: null, newBestAo5: false, starsBefore: 0, starsAfter: 0, firstSolve: false, count: 0, crown: false, crownBefore: false, crownAfter: false, unlocked: [], rewards: [] });

export function createSolve({ getStage, onDone, onPhase, onVersus }) {
  addStyles();
  const need = (id) => $(id) || document.createElement("div");      // a missing HUD part must never stop a solve
  const els = {
    timer: need("timer"), pips: need("pips"), hudTitle: need("hudTitle"), hudTurn: need("hudTurn"), pen: need("penChip"), pace: need("paceChip"),
    qbar: need("qbar"), chain: need("chain"), chainN: need("chainN"), count: need("count"), last: need("lastFact"),
    qwrap: need("qwrap"), q: need("q"), keypad: need("keypad"), choices: need("choices"), flash: need("flash"), space: need("cubeSpace"),
  };
  const qbarFill = els.qbar.firstElementChild || document.createElement("i");
  const S = { phase: "idle", token: 0, lastPuzzleId: null };
  let raf = 0, timerText = "", slot = null, ghostEl = null, meEl = null, warnedSave = false, skipNow = null;
  let versus = null;                                     // the pass-the-phone race in progress, or null
  const vsSession = { child: 0, adult: 0, rounds: 0, run: 0, runAt: -1 };   // the score for this sitting (not saved)

  const stage = (name, ...args) => {
    const st = getStage();
    try { return st && typeof st[name] === "function" ? st[name](...args) : undefined; } catch (e) { console.warn("stage." + name, e); return undefined; }
  };
  const now = () => performance.now();
  const setPhase = (p) => { S.phase = p; if (onPhase) onPhase(p); };
  const isCheck = () => !!S.puzzle && S.puzzle.mode === "check";

  // ---------- timer readout: one fixed-width box per character, so nothing shifts
  function renderTimer(ms, state) {
    if (isCheck()) return renderScore(state);
    const text = formatTime(Math.max(0, ms));
    if (text === timerText) return;
    const kids = els.timer.children;
    const padded = text.indexOf(".") < 2 && text.indexOf(":") < 0 ? "0" + text : text;   // keep two whole-second boxes
    if (kids.length !== padded.length || els.timer.classList.contains("score")) {
      els.timer.classList.remove("score");
      els.timer.textContent = "";
      let small = false;
      for (const ch of padded) {
        const s = document.createElement("span");
        if (ch === ".") small = true;
        s.className = (ch === "." || ch === ":" ? "sep " : "") + (small ? "sm" : "");
        els.timer.appendChild(s);
      }
    }
    for (let i = 0; i < padded.length; i++) {
      const s = kids[i], ch = padded[i];
      const ghost = padded !== text && i === 0;
      if (s.textContent !== ch) s.textContent = ch;
      if (s.classList.contains("ghost0") !== ghost) s.classList.toggle("ghost0", ghost);
    }
    timerText = text;
    els.timer.setAttribute("aria-label", text + " seconds");
    stage("setTimer", text, state || (S.phase === "run" ? (now() < S.penFlash ? "penalty" : "running") : "idle"));
  }
  // Tables Check: the big readout is the score, not the seconds.
  function renderScore(state) {
    const text = "S" + S.right;
    if (text === timerText && !state) return;
    els.timer.classList.add("score");
    els.timer.textContent = "";
    for (const ch of String(S.right)) els.timer.appendChild(el("span", "", ch));
    els.timer.appendChild(el("span", "of", "/" + S.total));
    timerText = text;
    els.timer.setAttribute("aria-label", S.right + " out of " + S.total);
    stage("setTimer", String(S.right), state || (S.phase === "run" ? "running" : "idle"));   // the mat timer has no "/"
  }

  function elapsed() {
    if (S.finalMs != null) return S.finalMs;
    if (S.phase === "inspect" || S.phase === "idle" || S.t0 == null) return S.handicapMs || 0;
    const t = S.phase === "paused" || S.phase === "teach" ? S.pauseAt : now();
    return t - S.t0 + S.penalties * PENALTY_MS + (S.handicapMs || 0);
  }

  // ---------- the ghost: the best solve (or a star pace) moving along the pip bar
  function evenSplits(total, n) { return Array.from({ length: n }, (_, i) => floor10((total * (i + 1)) / n)); }
  // Who is raced: a rival's solve (Versus), or the player's own best. Never on a first-ever solve,
  // the Daily (a new cube every day), the Tables Check or a fix run.
  function makeGhost(puzzle, st, opts) {
    const n = S.total, none = { kind: "none", target: null, stars: 0, splits: null, name: null };
    if (puzzle.mode === "check" || puzzle.fix || opts.noGhost || !n) return none;
    const g = opts.ghost;
    if (g && Number.isFinite(g.target) && g.target > 0) {
      const ok = Array.isArray(g.splits) && g.splits.length === n;
      return { kind: "rival", target: g.target, stars: 0, splits: ok ? g.splits.slice() : evenSplits(g.target, n), name: g.name || "Player" };
    }
    if (puzzle.daily || S.isDaily || st.best == null) return none;
    const ok = Array.isArray(st.bestSplits) && st.bestSplits.length === n && st.bestSplits[n - 1] <= st.best + 10;
    return { kind: "best", target: st.best, stars: 0, splits: ok ? st.bestSplits.slice() : evenSplits(st.best, n), name: null };
  }
  function ghostFrac(ms) {
    const sp = S.ghost.splits, n = sp.length;
    if (ms >= sp[n - 1]) return 1;
    let k = 0;
    while (k < n && sp[k] <= ms) k++;
    const a = k ? sp[k - 1] : 0, b = sp[k];
    return (k + (b > a ? (ms - a) / (b - a) : 0)) / n;
  }
  function placeGhost(ms) {
    if (!ghostEl || !S.ghost.splits) return;
    const f = ghostFrac(ms);
    if (Math.abs(f - S.ghostShown) < 0.0015) return;
    S.ghostShown = f;
    ghostEl.style.left = (f * 100).toFixed(2) + "%";
  }
  // The pace chip in words a child reads in a blink: "▲ 1.54 ahead" (green) or "▼ 0.80 behind" (amber).
  // Never red, never a bare minus. Far behind, it just says "Keep going!" and the ghost steps aside.
  function paceText(d) {
    if (d > GHOST_HIDE_BEHIND_MS) return "Keep going!";
    return d <= 0 ? "▲ " + formatDiff(d) + " ahead" : "▼ " + formatDiff(d) + " behind";
  }
  function paintPace(d) {
    const text = paceText(d);
    if (text === els.pace.textContent) return false;
    const far = d > GHOST_HIDE_BEHIND_MS, behind = d > 0 && !far, ahead = d <= 0;
    els.pace.hidden = false;
    els.pace.textContent = text;
    const c = els.pace.classList;
    if (c.contains("race")) c.remove("race");
    if (c.contains("ahead") !== ahead) c.toggle("ahead", ahead);
    if (c.contains("behind") !== behind) c.toggle("behind", behind);
    if (c.contains("calm") !== far) c.toggle("calm", far);
    if (ghostEl && ghostEl.classList.contains("far") !== far) ghostEl.classList.toggle("far", far);
    S.ghostFar = far;
    // the lead changes hands: the whole rail flashes, and going in front is heard
    const lead = far ? S.lead : ahead ? "ahead" : "behind";
    if (lead !== S.lead) {
      if (S.lead && S.turned < S.total) {
        els.pips.classList.remove("lead-ahead", "lead-behind"); void els.pips.offsetWidth; els.pips.classList.add("lead-" + lead);
        if (lead === "ahead") audio.ahead();
      }
      S.lead = lead;
    }
    return true;
  }
  function showDelta() {
    placeMe();
    if (!S.ghost.splits || !S.turned) return;
    S.delta = S.splits[S.turned - 1] - S.ghost.splits[S.turned - 1];
    paintPace(S.delta);
    els.pace.classList.remove("tick"); void els.pace.offsetWidth; els.pace.classList.add("tick");
  }
  function placeMe() {
    if (meEl) meEl.style.left = ((S.turned / Math.max(1, S.total)) * 100).toFixed(2) + "%";
  }

  // Between answers the chip stays true: a lead holds until the clock eats into it, then drains,
  // and turns into a growing "behind" once the ghost has gone past.
  function liveDelta(ms) {
    const sp = S.ghost.splits;
    if (!sp || S.turned >= sp.length) return;
    const live = ms - sp[S.turned];
    if (S.delta == null && live <= 0) return;
    paintPace(S.delta == null ? live : Math.max(S.delta, live));
  }

  function frame() {
    raf = requestAnimationFrame(frame);
    if (S.phase !== "run") return;
    const t = now(), ms = elapsed();
    renderTimer(ms);
    placeGhost(ms);
    liveDelta(ms);
    if (!S.q) return;                                   // the breather between Tables Check questions
    const waited = t - S.qStart;
    if (S.chain > 0) {
      const left = Math.max(0, 1 - waited / S.chainMs);
      els.chain.style.setProperty("--left", left.toFixed(3));
      if (left <= 0) breakChain(true);                  // too slow: the ring has run out
    }
    if (isCheck()) {
      const left = Math.max(0, 1 - waited / CHECK.limitMs);
      qbarFill.style.transform = "scaleX(" + left.toFixed(4) + ")";
      els.qbar.classList.toggle("low", left < 0.34);
      if (left <= 0) miss(true);
      return;
    }
    // stuck: nothing typed for a long while, so show the answer faintly (the child still types it)
    if (!S.q.choices && !S.hinted && !S.typed && S.misses < SHOW_ANSWER_AFTER && t - Math.max(S.qStart, S.lastKeyAt) > S.stuckMs) {
      S.hinted = true; renderSlot(); audio.hint();
    }
    // the last turns: a tick each second that climbs
    if (S.tenseAt && S.tenseStep < 12 && t - S.tenseAt >= 1000 * (S.tenseStep + 1)) audio.tense(S.tenseStep++);
  }
  function loop(on) {
    cancelAnimationFrame(raf); raf = 0;
    if (on) raf = requestAnimationFrame(frame);
  }

  // ---------- HUD bits
  function buildPips(n) {
    els.pips.textContent = "";
    els.pips.classList.remove("tense");
    for (let i = 0; i < n; i++) els.pips.appendChild(document.createElement("i"));
    els.pips.classList.remove("lead-ahead", "lead-behind");
    meEl = document.createElement("b");
    meEl.className = "me"; meEl.hidden = true;
    els.pips.appendChild(meEl);
    ghostEl = document.createElement("b");
    ghostEl.className = "ghost"; ghostEl.hidden = true;
    els.pips.appendChild(ghostEl);
  }
  function markPip(i, cls) {
    const p = els.pips.children[i]; if (!p || p.tagName !== "I") return;
    p.className = cls + " pop";
  }
  function markNow() {
    const p = els.pips.children[S.idx];
    if (p && p.tagName === "I" && !p.className) p.className = "now";
    els.hudTurn.textContent = (isCheck() ? "Question " : "Turn ") + Math.min(S.idx + 1, S.total) + " of " + S.total;
  }
  function showChain(bump) {
    const n = S.chain;
    if (n >= 2) els.chain.classList.remove("broke");
    els.chain.classList.toggle("on", n >= 2);
    els.chain.classList.toggle("hot", n >= 6);
    if (n >= 2) els.chainN.textContent = "×" + n;
    if (bump && n >= 2) { els.chain.classList.remove("bump"); void els.chain.offsetWidth; els.chain.classList.add("bump"); }
    stage("setChain", Math.min(10, Math.max(0, n - 1)));
  }
  // The chain ends: seen (the badge drops away) and, when it was only slowness, heard.
  function breakChain(sound) {
    const had = S.chain;
    S.chain = 0;
    if (had >= 2) {
      S.chainBreaks++;
      els.chain.classList.remove("bump"); els.chain.classList.add("broke");
      clearTimeout(S.brokeT); S.brokeT = setTimeout(() => els.chain.classList.remove("broke"), 600);
      if (sound) { audio.chainBreak(); haptic(18); }
    }
    showChain(false);
  }
  function chainWord(i) {
    els.space.querySelectorAll(".chainword").forEach((n) => n.remove());
    const w = el("div", "chainword", CHAIN_WORDS[Math.min(i, CHAIN_WORDS.length - 1)]);
    els.space.appendChild(w);
    setTimeout(() => w.remove(), 1200);
    audio.milestone(i); haptic([14, 30, 14]);
    stage("punch", i);
  }
  function pulse(kind) {
    els.flash.className = "flash"; void els.flash.offsetWidth; els.flash.className = "flash " + kind;
  }
  function showCount(text, go) {
    els.count.textContent = "";
    const s = el("span", go ? "go" : "", text);
    els.count.appendChild(s);
    setTimeout(() => { if (s.parentNode) s.remove(); }, 1000);
  }

  // ---------- the question
  function tokens(text, into) {
    for (const part of text.split(OPS)) {
      if (!part) continue;
      if (OPS.test(part) && part.length === 1) into.appendChild(el("em", "", part));
      else into.appendChild(document.createTextNode(part));
    }
  }
  // How long a question is on screen, in characters, with its answer box.
  function qLength(q) {
    const ans = String(q.answer), hasQ = q.text.includes("?");
    return q.text.length + (hasQ ? Math.max(1, ans.length - 1) : 3 + ans.length);
  }
  function renderQuestion() {
    const q = S.q, box = els.q;
    box.textContent = ""; box.className = "q d"; slot = null;
    els.qwrap.classList.remove("bad", "wait", "gap");
    els.qwrap.querySelectorAll(".typeit").forEach((n) => n.remove());
    els.keypad.classList.remove("lock"); els.choices.classList.remove("lock");
    if (q.choices) {
      box.classList.add("words");
      box.appendChild(el("span", "qt", q.text));
      renderChoices(q);
    } else {
      const ans = String(q.answer);
      slot = el("span", "slot" + (ans.length >= 4 ? " w4" : ans.length === 3 ? " w3" : ""));
      const hasQ = q.text.includes("?");
      const total = qLength(q);
      const line = el("span", "qt");
      if (hasQ) {
        const [a, b] = q.text.split("?");
        tokens(a.trim() ? a : "", line); line.appendChild(slot); tokens(b || "", line);
        if (total > 13) box.classList.add("xlong"); else if (total > 9) box.classList.add("long");
        box.appendChild(line);
      } else if (S.twoLine || q.find) {
        // a pack with long questions: every question is two lines, the words above and the box alone below
        // (no "="), so nothing is ever left hanging and nothing moves between questions
        tokens(q.text, line);
        box.appendChild(line);
        const tail = el("span", "qt tail");
        if (q.find) { tail.appendChild(document.createTextNode(q.find + " ")); tail.appendChild(el("em", "", "=")); }
        tail.appendChild(slot);
        box.appendChild(tail);
        box.classList.add("two");
        box.style.setProperty("--n", Math.max(8, q.text.length));
      } else {
        tokens(q.text, line);
        line.appendChild(el("em", "", "=")); line.appendChild(slot);
        box.appendChild(line);
        if (total > 9) box.classList.add("long");
      }
    }
    box.setAttribute("aria-label", q.speak || q.text);
    void box.offsetWidth; box.classList.add("in");
    els.keypad.hidden = !!q.choices; els.choices.hidden = !q.choices;
  }
  function renderChoices(q) {
    const box = els.choices; box.textContent = "";
    box.classList.toggle("tall", q.choices.length <= 2);
    const yesNo = q.choices.length === 2 && q.choices[0] === "Yes";
    q.choices.forEach((c, i) => {
      const b = el("button", "pad", c);
      b.dataset.c = c;
      b.style.setProperty("--pc", yesNo ? (i === 0 ? "#19c46b" : "#ff3b47") : PAD_COLOURS[i % 4]);
      box.appendChild(b);
    });
  }
  function renderSlot() {
    if (!slot) return;
    const hint = (S.misses >= SHOW_ANSWER_AFTER || S.hinted) && !isCheck();
    slot.classList.toggle("hint", hint);
    slot.classList.toggle("typed", S.typed.length > 0);
    slot.classList.toggle("wrong", !!S.wrongShown);
    slot.textContent = S.typed || (hint ? String(S.q.answer) : "");
    // the first few faint answers a player ever sees say what to do with them
    if (hint && !S.typeItDone) {
      S.typeItDone = true;
      let seen = HINT_WORDS_TIMES;
      try { seen = S.noSave ? 0 : store.getProfile().hints || 0; } catch (e) { /* optional */ }
      if (seen < HINT_WORDS_TIMES) {
        els.qwrap.appendChild(el("div", "typeit", "Type it in"));
        try { if (!S.noSave) store.bumpHints(); } catch (e) { /* optional */ }
      }
    }
  }
  function showQuestion() {
    clearTimeout(S.gapT); clearTimeout(S.swapT); clearTimeout(S.lockT);
    S.inGap = false; S.swapPending = false;
    S.q = S.questions[S.idx];
    S.qTok++;
    S.typed = ""; S.misses = 0; S.hinted = false; S.wrongShown = false; S.lockUntil = 0; S.typeItDone = false;
    renderQuestion(); renderSlot(); markNow();
    S.qStart = now(); S.lastKeyAt = S.qStart;
    if (isCheck()) { qbarFill.style.transform = "scaleX(1)"; els.qbar.classList.remove("low"); }
    else if (!S.tenseAt && S.total >= 8 && S.total - S.idx <= TENSE_TURNS) {
      S.tenseAt = S.qStart; S.tenseStep = 0;
      els.pips.classList.add("tense");
    }
  }

  // A different question from the same pack (after a pause, or a wrong Yes/No tap).
  function freshQuestion(cur) {
    const keys = S.questions.map((q) => q.key).filter((k) => k !== cur.key);
    keys.push(cur.key);                                   // the one on screen is the very last to come back
    try {
      if (S.puzzle.fix) {
        const others = S.puzzle.keys.filter((k) => k !== cur.key);
        const k = others.length ? others[Math.floor(S.qRng() * others.length)] : cur.key;
        return questionForKey(k, /[÷?]/.test(cur.text) ? "plain" : "other", S.qRng) || cur;
      }
      for (let tries = 0; tries < 12; tries++) {
        const q = nextQuestion(S.puzzle, S.qRng, S.daily || S.noLearn ? null : learn, keys, { avoidAll: true, plain: !!S.puzzle.first });
        if (q && (q.key !== cur.key || tries === 11) && !!q.choices === !!cur.choices) return q;
        if (q && q.key !== cur.key && S.puzzle.input === "choice") return q;
      }
    } catch (e) { console.warn(e); }
    return cur;
  }
  // A missed fact comes back a few turns later, in its plain form. Once per fact per solve.
  function comeBack(q) {
    if (S.daily || isCheck() || S.puzzle.fix || S.cameBack.has(q.key)) return;
    let at = S.idx + COMEBACK_TURNS;
    if (at >= S.total) at = S.total - 1;
    if (at <= S.idx) return;
    const near = [S.questions[at - 1], S.questions[at], S.questions[at + 1]];
    if (near.some((n, i) => n && n.key === q.key && !(i === 0 && at - 1 === S.idx))) return;   // it is coming anyway
    S.cameBack.add(q.key);
    const again = (!q.choices && questionForKey(q.key, "plain", S.qRng)) || { ...q };
    S.questions[at] = { ...again, comeback: true };
  }

  function logAnswer(q, ms, extra) {
    let label = q.text;
    try { label = learn.keyLabel(q.key) || q.text; } catch (e) { /* keep the text */ }
    S.log.push({ key: q.key, text: q.text, label, answer: q.answer, ms: Math.round(ms), wrong: S.misses, hinted: !!S.hinted, timedOut: false, comeback: !!q.comeback, ...extra });
  }

  // ---------- answers
  function right() {
    const q = S.q, t = now(), dt = Math.max(0, t - S.qStart);
    const clean = S.misses === 0 && !S.hinted;
    try { if (!S.noLearn) learn.record(q.key, Math.round(dt), S.misses, q.text, { hinted: S.hinted, first: !!S.puzzle.first }); } catch (e) { console.warn(e); }
    logAnswer(q, dt);
    const quick = dt <= S.chainMs && clean;
    if (quick) S.chain++; else if (S.chain) breakChain(false);
    if (S.chain > S.maxChain) S.maxChain = S.chain;
    const lvl = Math.min(10, Math.max(0, S.chain - 1));
    // the turn: fire and forget; the stage queues
    const move = S.solution[S.turned];
    const last = !isCheck() && S.turned === S.solution.length - 1;
    const ms = last ? LAST_TURN_MS : Math.max(130, 280 - lvl * 15);
    if (move) {
      apply(S.logic, move); S.turned++;
      const p = stage("turn", move, { ms, chain: lvl, last });
      S.turnP = Promise.resolve(p).catch(() => {});
    }
    S.splits.push(floor10(t - S.t0 + S.penalties * PENALTY_MS + S.handicapMs));
    S.endT = t;                                           // the clock stops at this very moment if it was the last turn
    if (last) audio.lastTurn(ms); else audio.turn(lvl, ms);
    haptic(last ? [14, 40, 30] : 12);
    showChain(quick);
    const mi = quick ? CHAIN_MILESTONES.indexOf(S.chain) : -1;
    if (mi >= 0 && !last) chainWord(mi);
    markPip(S.idx, "on"); pulse("ok");
    S.right++;
    showDelta();
    if (q.comeback && clean) S.gotIt.push(q.key);
    showLast(q, dt, quick, q.comeback && clean);
    S.swallowUntil = t + (isCheck() ? CHECK.swallowMs : SWALLOW_MS);
    advance();
  }
  // "7 × 8 = 56 in 1.2 s": said once, then it fades so it never sits on the mat.
  function showLast(q, dt, quick, got) {
    clearTimeout(S.lastT);
    if (q.choices) { els.last.hidden = true; return; }
    els.last.hidden = false;
    const fact = q.text.replace("?", String(q.answer)) + (q.text.includes("?") ? "" : " = " + q.answer);
    els.last.textContent = got ? "✓ Got it! " + fact : fact + (dt >= FEEDBACK_MIN_MS ? " in " + (dt / 1000).toFixed(1) + " s" : "");
    const slow = !quick && dt > S.chainMs * 2;
    els.last.classList.remove("gone");
    els.last.classList.toggle("quick", quick && !got); els.last.classList.toggle("fast", quick && !got);
    els.last.classList.toggle("slow", slow && !got);
    els.last.classList.toggle("got", !!got);
    els.last.style.animation = "none"; void els.last.offsetWidth; els.last.style.animation = "";
    S.lastT = setTimeout(() => els.last.classList.add("gone"), got ? FEEDBACK_MS * 2 : FEEDBACK_MS);
  }

  // A wrong answer: +2.00, the wrong digits stay red for a moment, and the keys wait so one slip
  // can never be counted twice.
  function wrong(swap, force) {
    if (isCheck()) return miss(false);
    const q = S.q, tok = S.qTok;
    const first = S.misses === 0;
    S.misses++; S.penalties++;
    breakChain(false);
    S.lockUntil = now() + (swap ? CHOICE_SHOW_MS : WRONG_LOCK_MS);
    S.wrongShown = !q.choices;
    S.penFlash = now() + 500;
    audio.wrong(); haptic([30, 50, 30]);
    stage("judder", S.solution[S.turned]);                // the turn that did not happen jams
    els.qwrap.classList.remove("bad"); void els.qwrap.offsetWidth; els.qwrap.classList.add("bad");
    clearTimeout(S.badT); S.badT = setTimeout(() => els.qwrap.classList.remove("bad"), 380);
    pulse("bad");
    flyPenalty();
    renderSlot();
    (q.choices ? els.choices : els.keypad).classList.add("lock");
    if (first) comeBack(q);
    if (swap) {
      // Yes/No: no free second tap. Show the right tile, then a new question (no turn).
      try { if (!S.noLearn) learn.record(q.key, Math.round(now() - S.qStart), 1, q.text); } catch (e) { console.warn(e); }
      logAnswer(q, now() - S.qStart, { swapped: true });
      for (const b of els.choices.children) if (b.dataset.c === String(q.answer)) b.classList.add("right");
      S.swapPending = true;
      clearTimeout(S.swapT);
      S.swapT = setTimeout(() => { if (tok === S.qTok && S.phase === "run") swapNow(); }, CHOICE_SHOW_MS);
    } else {
      clearTimeout(S.lockT);
      S.lockT = setTimeout(() => { if (tok === S.qTok) unlock(); }, WRONG_LOCK_MS);
      if (q.choices && S.misses >= SHOW_ANSWER_AFTER) {
        for (const b of els.choices.children) if (b.dataset.c === String(q.answer)) b.classList.add("hint");
      }
    }
    renderTimer(elapsed());
    if (first && !force) teach(q, swap);
  }
  // The clock stops and one line shows how to work it out. The last step is left to the player.
  let teachEl = null;
  function teach(q, swap) {
    const how = methodFor(q); if (!how) return;
    clearTimeout(S.swapT); S.pauseAt = now(); S.phase = "teach";
    teachEl = el("div", "teach");
    teachEl.setAttribute("role", "status");
    teachEl.append(el("b", "", "Clock stopped"), el("p", "", how));
    const go = el("button", "btn go", swap ? "Next one" : "Try it now"); go.type = "button";
    go.addEventListener("click", endTeach); teachEl.append(go);
    els.keypad.parentElement.append(teachEl);
    setTimeout(() => { if (go.isConnected && matchMedia("(hover: hover)").matches) go.focus({ preventScroll: true }); }, 1500); // late, so a quick second press of Enter does not skip the working
  }
  function endTeach() {
    if (teachEl) { teachEl.remove(); teachEl = null; }
    if (S.phase !== "teach") return;
    const d = now() - S.pauseAt;
    S.t0 += d; S.qStart += d; S.lastKeyAt = now(); if (S.tenseAt) S.tenseAt += d;
    S.phase = "run"; unlock();
    if (S.swapPending) swapNow();
  }
  function unlock() {
    clearTimeout(S.lockT);
    S.lockUntil = 0;
    if (S.wrongShown) { S.wrongShown = false; S.typed = ""; renderSlot(); }
    els.keypad.classList.remove("lock"); els.choices.classList.remove("lock");
  }
  function swapNow() {
    clearTimeout(S.swapT);
    S.swapPending = false;
    S.questions[S.idx] = freshQuestion(S.q);
    showQuestion();
  }

  // Check mode: a wrong answer or running out of time. No penalty, no turn, move on.
  function miss(timedOut, why) {
    const q = S.q;
    try { if (!S.noLearn) learn.record(q.key, CHECK.limitMs, 1, q.text); } catch (e) { console.warn(e); }
    S.misses = Math.max(1, S.misses);
    logAnswer(q, CHECK.limitMs, { timedOut: !!timedOut, wrong: 1, paused: why === "paused" });
    breakChain(false);
    audio.miss(); haptic(25);
    markPip(S.idx, "bad");
    els.last.hidden = false;
    els.last.classList.remove("quick", "fast", "slow", "got");
    els.last.textContent = q.text + " = " + q.answer + (timedOut ? " · out of time" : "");
    clearTimeout(S.lastT); els.last.classList.remove("gone");
    S.lastT = setTimeout(() => els.last.classList.add("gone"), CHECK.gapMs);
    advance();
  }

  function advance() {
    S.idx++;
    if (isCheck()) renderScore();
    if (S.idx >= S.total) return finish();
    if (isCheck()) return gap();
    showQuestion();
  }
  // Tables Check: a short breather with the next question hidden.
  function gap() {
    S.q = null; S.inGap = true; S.qTok++;
    els.q.textContent = ""; els.qwrap.classList.add("gap");
    qbarFill.style.transform = "scaleX(1)"; els.qbar.classList.remove("low");
    const token = S.token;
    clearTimeout(S.gapT);
    S.gapT = setTimeout(() => { if (token === S.token && S.phase === "run" && S.inGap) showQuestion(); }, FAST ? 40 : CHECK.gapMs);
  }

  function flyPenalty() {
    S.penShown = S.penalties;
    const tag = el("div", "plus2", "+" + (PENALTY_MS / 1000).toFixed(2));
    document.body.appendChild(tag);
    const a = els.qwrap.getBoundingClientRect(), b = els.timer.getBoundingClientRect();
    const w = tag.offsetWidth, h = tag.offsetHeight;
    const x0 = a.left + a.width / 2 - w / 2, y0 = a.top - h * 0.6, x1 = b.left + b.width / 2 - w / 2, y1 = b.top + b.height / 2 - h / 2;
    const done = () => {
      tag.remove();
      els.timer.classList.remove("pen"); void els.timer.offsetWidth; els.timer.classList.add("pen");
      setTimeout(() => els.timer.classList.remove("pen"), 450);
      els.pen.hidden = false;
      els.pen.textContent = S.penalties + (S.penalties > 1 ? " slips +" : " slip +") + ((S.penalties * PENALTY_MS) / 1000).toFixed(2);
    };
    if (!tag.animate) { done(); return; }
    tag.animate([
      { transform: `translate(${x0}px,${y0}px) scale(.6)`, opacity: 0 },
      { transform: `translate(${x0}px,${y0 - 14}px) scale(1.25)`, opacity: 1, offset: 0.2 },
      { transform: `translate(${x1}px,${y1}px) scale(.8)`, opacity: 0.9 },
    ], { duration: FAST ? 200 : 560, easing: "cubic-bezier(.5,0,.3,1)" }).onfinish = done;
  }

  // `force` is for the test hook: it skips the locks that guard against slips.
  function input(key, force) {
    if (S.phase !== "run" || !S.q || S.q.choices) return;
    const t = now();
    if (force) unlock();
    else if (t < S.lockUntil) return;                              // still showing the wrong digits
    if (key === "back") { if (S.typed) { S.typed = S.typed.slice(0, -1); S.lastKeyAt = t; renderSlot(); audio.key(); } return; }
    if (!/^[0-9]$/.test(key)) return;
    if (!force && t < S.swallowUntil) return;                      // a stray digit just after a right answer
    if (S.wrongShown) { S.wrongShown = false; S.typed = ""; }
    S.typed += key; S.lastKeyAt = t;
    const r = checkAnswer(S.q, S.typed);
    if (r === "right") { renderSlot(); right(); }
    else if (r === "wrong") wrong(false, force);
    else { renderSlot(); audio.key(); }
  }
  function choose(c, force) {
    if (S.phase !== "run" || !S.q || !S.q.choices) return;
    if (force) { if (S.swapPending) swapNow(); unlock(); }
    else if (now() < S.lockUntil || S.swapPending) return;
    if (checkAnswer(S.q, c) === "right") return right();
    const two = S.q.choices.length <= 2;
    for (const b of els.choices.children) if (b.dataset.c === c) b.classList.add("no");
    wrong(two, force);
  }

  // ---------- flow
  /**
   * Start a solve. opts: seed, daily, noGhost,
   *   ghost { target (ms), splits (ms[]), name }: a rival to race instead of the player's best,
   *   handicapMs: time already on the clock at GO,  noLearn: answers are not fed to the learning engine,
   *   noSave: nothing is saved (no best, no stars, no rewards),  questions: the exact questions to ask.
   */
  function start(puzzle, opts = {}) {
    versus = null;                                        // a plain start ends any pass-the-phone race
    begin(puzzle, opts);
  }
  function begin(puzzle, { seed, daily = null, noGhost = false, ghost = null, handicapMs = 0, noLearn = false, noSave = false, questions: given = null, role = null } = {}) {
    reset();
    if (puzzle && puzzle.fix && !Array.isArray(puzzle.keys)) puzzle = fixPuzzle([]);
    seed = (Number(seed) >>> 0) || ((Math.random() * 4294967296) >>> 0) || 1;
    const rng = makeRng(seed);
    const size = sizeOfType(puzzle.type);
    const check = puzzle.mode === "check";
    const st = puzzleStats(puzzle.id);
    const isDaily = !!daily || !!puzzle.daily;
    const date = (isDaily && puzzle.date) || store.todayString();
    const firstEver = !puzzle.fix && !isDaily && !check && st.count === 0 && !noSave;
    const practice = isDaily && store.dailyStatus(date).usedToday;
    handicapMs = Number.isFinite(handicapMs) && handicapMs > 0 ? floor10(handicapMs) : 0;
    const questions = Array.isArray(given) && given.length ? given.map((q) => ({ ...q }))
      : buildQuestions(puzzle.fix || puzzle.first ? puzzle : puzzle.id, makeRng((seed + 1) >>> 0), isDaily || noLearn ? null : learn,
        { intro: firstEver, noBig: puzzle.id === "warm" && st.stars < 2 });
    const turns = puzzle.fix ? questions.length : puzzle.turns;
    const scr = scramble(size, turns, rng);
    const chainMs = Math.max(CHAIN_MIN_MS, puzzle.chainMs || 0);
    Object.assign(S, {
      puzzle, daily, isDaily, practice, dailyReal: false, date, seed, scramble: scr, solution: invert(scr), logic: cubeFromMoves(size, scr),
      questions, questions0: questions.map((q) => ({ ...q })), qRng: makeRng((seed + 2) >>> 0), firstEver, retry: S.lastPuzzleId === puzzle.id && role !== "adult",
      handicapMs, noLearn: !!noLearn, noSave: !!noSave, role, versus: !!role,
      twoLine: puzzle.input !== "choice" && questions.some((q) => !q.choices && !q.text.includes("?") && qLength(q) > 13),
      idx: 0, turned: 0, right: 0, total: questions.length, q: null, qTok: 0, typed: "", misses: 0, hinted: false, wrongShown: false, typeItDone: false,
      penalties: 0, chain: 0, maxChain: 0, chainBreaks: 0, chainMs, stuckMs: Math.max(STUCK_MS, chainMs * STUCK_WINDOWS),
      t0: null, qStart: 0, lastKeyAt: 0, pauseAt: 0, finalMs: null, startedAt: Date.now(), turnP: Promise.resolve(), resumeTo: null,
      lockUntil: 0, swallowUntil: 0, inGap: false, swapPending: false, splits: [], log: [], cameBack: new Set(), gotIt: [],
      delta: null, lead: null, ghostFar: false, ghostShown: -1, penFlash: 0, endT: 0, tenseAt: 0, tenseStep: 0, statsBefore: { best: st.best, stars: st.stars, crown: !!st.crown, count: st.count },
    });
    S.lastPuzzleId = puzzle.id;
    S.ghost = makeGhost(puzzle, st, { noGhost: noGhost || firstEver, ghost });
    try { if (!noLearn) learn.resetSession(); } catch (e) { /* optional */ }
    stage("setReducedMotion", reduced());
    // the player's chosen cube and mat: by id (setSkin, setMat) and again, with the full data, on setPuzzle
    let skin = null, mat = null;
    try { skin = store.currentSkin(); mat = store.currentMat(); } catch (e) { /* optional */ }
    if (skin) stage("setSkin", skin.id);
    if (mat) stage("setMat", mat.id);
    stage("setHero", false);
    stage("setPuzzle", { type: puzzle.type, moves: scr, skin: skin ? skin.id : null, mat: mat ? mat.id : null, skinData: skin, matData: mat });
    stage("setChain", 0);
    // HUD reset
    timerText = "";
    els.timer.classList.remove("pen", "done", "best", "gold", "stop", "score");
    renderTimer(S.handicapMs, "idle");
    buildPips(S.total);
    els.hudTitle.textContent = practice ? "Daily · practice" : role === "adult" ? "Grown-up" + (S.handicapMs ? " · +" + S.handicapMs / 1000 + " s" : "") : puzzle.title;
    els.hudTurn.textContent = (check ? "Question 1 of " : "Turn 1 of ") + S.total;
    els.pen.hidden = true; els.last.hidden = true;
    els.last.classList.remove("quick", "fast", "slow", "got");
    els.qbar.hidden = !check; qbarFill.style.transform = "scaleX(1)";
    els.pace.classList.remove("ahead", "behind", "calm", "star", "tick", "race");
    els.pace.textContent = "";
    if (S.ghost.kind === "none") els.pace.hidden = true;
    else {
      els.pace.hidden = false; els.pace.classList.add("race");
      els.pace.textContent = (S.ghost.kind === "rival" ? "Race " + S.ghost.name + ": " : "Race your best: ") + formatTime(S.ghost.target);
    }
    if (ghostEl) { ghostEl.hidden = S.ghost.kind === "none"; ghostEl.classList.remove("far"); ghostEl.style.left = "0%"; }
    if (meEl) { meEl.hidden = S.ghost.kind === "none"; meEl.style.left = "0%"; }
    clearTimeout(S.lastT); els.last.classList.remove("gone");
    els.qwrap.querySelectorAll(".typeit").forEach((n) => n.remove());
    els.chain.classList.remove("on", "hot", "broke", "bump");
    els.space.querySelectorAll(".chainword").forEach((n) => n.remove());
    els.q.textContent = ""; els.q.className = "q d";
    els.qwrap.classList.remove("gap", "bad");
    els.qwrap.classList.add("wait");
    let ready = els.qwrap.querySelector(".ready");
    if (!ready) { ready = el("div", "ready", "Get ready"); els.qwrap.appendChild(ready); }
    ready.hidden = false;
    const choice = puzzle.input === "choice";
    els.keypad.hidden = choice; els.choices.hidden = !choice;
    if (choice) renderChoices({ choices: ["", ""] });
    els.keypad.classList.remove("lock"); els.choices.classList.remove("lock");
    els.keypad.classList.add("off"); els.choices.classList.add("off");
    loop(true);
    inspect();
  }
  /** "Fix these": a short solve made from fact keys (see result.fixKeys). */
  function startFix(keys, opts = {}) {
    start(fixPuzzle(keys), opts);
  }

  // ---------- Versus: pass the phone. The child solves first (a normal, saved solve), then the grown-up
  // gets the same scramble and the same questions, with the child's solve as the ghost and the handicap
  // already on the clock. Nothing of the grown-up's run is saved or learned from.
  const playerName = () => { try { const n = store.getProfile().name; return n && n !== DEFAULT_NAME ? n : "Player"; } catch (e) { return "Player"; } };
  const handicapLabel = (ms) => { const h = VERSUS.handicaps.find((x) => x.ms === ms); return h ? h.label : "+" + ms / 1000 + " s"; };
  function versusView() {
    if (!versus) return null;
    const v = versus, name = playerName();
    const copy = v.stage === "handover"
      ? { kicker: name === "Player" ? "Your time" : name + "'s time", time: formatTime(v.child.ms), title: "Pass the phone", text: "Give it to your grown-up. No peeking!", button: "I'm the grown-up: GO",
          note: v.handicapMs ? "The grown-up starts on " + formatTime(v.handicapMs) + "." : "A fair race: no head start." }
      : v.stage === "done" ? { title: v.result.text, text: v.result.marginText, again: "Rematch", change: "Change handicap", leave: "Shelf", tryFair: v.tryFair ? "Try Fair?" : null }
      : { title: v.stage === "adult" ? "Grown-up's go" : "You first", text: v.stage === "adult" ? "" : "Hand the phone over when you finish." };
    return {
      stage: v.stage, puzzle: v.puzzle, handicapMs: v.handicapMs, handicapLabel: handicapLabel(v.handicapMs), seed: v.seed, round: v.round,
      // (other names for the same things, as the screens read them)
      active: true, step: v.stage === "handover" ? "pass" : v.stage, childMs: v.child ? v.child.ms : null, grownMs: v.adult ? v.adult.ms : null,
      winner: v.result ? v.result.winner : null, margin: v.result ? v.result.margin : null,
      score: { child: vsSession.child, adult: vsSession.adult, grown: vsSession.adult }, childName: name, adultName: "Grown-up",
      child: v.child ? { ms: v.child.ms, penalties: v.child.penalties, maxChain: v.child.maxChain, time: formatTime(v.child.ms) } : null,
      adult: v.adult ? { ms: v.adult.ms, rawMs: v.adult.ms - v.handicapMs, penalties: v.adult.penalties, maxChain: v.adult.maxChain, time: formatTime(v.adult.ms) } : null,
      childResult: v.child, adultResult: v.adult, result: v.result ? { ...v.result } : null, tryFair: !!v.tryFair, copy,
    };
  }
  /** Start a pass-the-phone race on a keypad or choice puzzle (not the Tables Check, the Daily or a fix run). */
  function startVersus(puzzleOrId, { handicapMs = VERSUS.defaultMs, seed } = {}) {
    const puzzle = typeof puzzleOrId === "string" ? getPuzzle(puzzleOrId) : puzzleOrId;
    if (!puzzle || puzzle.mode === "check" || puzzle.daily || puzzle.fix || puzzle.first) return false;
    const prev = versus;
    handicapMs = Number.isFinite(handicapMs) && handicapMs > 0 ? floor10(handicapMs) : 0;
    versus = {
      stage: "child", puzzle, handicapMs, seed: (Number(seed) >>> 0) || ((Math.random() * 4294967296) >>> 0) || 1,
      round: vsSession.rounds + 1,
      child: null, adult: null, result: null, questions: null, tryFair: false,
    };
    begin(puzzle, { seed: versus.seed, noGhost: true, role: "child" });
    return true;
  }
  /** The grown-up has the phone: start their solve. */
  function versusGo() {
    if (!versus || versus.stage !== "handover" || !versus.child) return false;
    const v = versus;
    v.stage = "adult";
    begin(v.puzzle, { seed: v.seed, questions: v.questions, ghost: { target: v.child.ms, splits: v.child.splits, name: playerName() },
      handicapMs: v.handicapMs, noLearn: true, noSave: true, role: "adult" });
    return true;
  }
  /** Same puzzle again with a new scramble. opts.handicapMs changes the handicap. The score carries on. */
  function versusRematch(opts = {}) {
    if (!versus) return false;
    return startVersus(versus.puzzle, { handicapMs: Number.isFinite(opts.handicapMs) ? opts.handicapMs : versus.handicapMs, seed: opts.seed });
  }
  /** "Start again" from the pause sheet during a race: the leg being played starts again. */
  function versusRestart() {
    if (!versus) return false;
    if (versus.stage === "adult") { versus.stage = "handover"; return versusGo(); }
    if (versus.stage === "child") { const v = versus; begin(v.puzzle, { seed: (v.seed = ((Math.random() * 4294967296) >>> 0) || 1), noGhost: true, role: "child" }); return true; }
    return false;
  }
  function versusEnd() { versus = null; }
  function versusJudge(r) {
    const v = versus;
    if (v.stage === "child") {
      v.child = r; v.questions = S.questions0.map((q) => ({ ...q })); v.stage = "handover";
    } else if (v.stage === "adult") {
      v.adult = r;
      const child = v.child.ms, adult = r.ms, margin = Math.abs(child - adult);
      const winner = child < adult ? "child" : adult < child ? "adult" : "tie";
      const name = playerName();
      if (winner !== "tie") vsSession[winner]++;
      vsSession.rounds++;
      vsSession.run = winner === "child" && vsSession.runAt === v.handicapMs ? vsSession.run + 1 : winner === "child" ? 1 : 0;
      vsSession.runAt = v.handicapMs;
      v.tryFair = v.handicapMs > 0 && vsSession.run >= VERSUS.tryFairAfter;
      v.result = {
        child, adult, adultRaw: adult - v.handicapMs, handicapMs: v.handicapMs, winner, margin,
        text: winner === "tie" ? "A tie!" : winner === "child" ? (name === "Player" ? "You win!" : name + " wins!") : "Grown-up wins!",
        marginText: winner === "tie" ? "Exactly the same time. Rematch?" : "by " + formatDiff(margin),
      };
      v.stage = "done";
    }
  }

  async function inspect() {
    const token = ++S.token;
    setPhase("inspect");
    const step = FAST ? 110 : (S.retry ? INSPECTION_RETRY_MS : INSPECTION_MS) / 3;
    stage("inspect", step * 3);
    for (const n of [3, 2, 1]) {
      showCount(String(n)); audio.tick(); haptic(8);
      await wait(step);
      if (token !== S.token) return;
    }
    showCount("GO", true); audio.go(); haptic(30);
    const ready = els.qwrap.querySelector(".ready"); if (ready) ready.hidden = true;
    els.keypad.classList.remove("off"); els.choices.classList.remove("off");
    // The Daily is one go: from GO today's go is used, finished or not.
    if (S.isDaily && !S.practice) {
      try {
        const sd = store.startDaily({ date: S.date, year: store.getProfile().year });
        if (sd.ok) { S.dailyReal = true; S.dailyStart = sd; } else { S.practice = true; els.hudTitle.textContent = "Daily · practice"; }
      } catch (e) { console.warn(e); }
    }
    S.t0 = now();
    setPhase("run");
    showQuestion();
  }

  // Words for the pause sheet. Pausing swaps the question, so say so.
  function pauseCopy() {
    return { title: "Paused", text: S.resumeTo === "inspect" || S.phase === "inspect" ? "Timer not started yet. Ready when you are."
      : isCheck() ? "Timer stopped. That question is gone: the next one when you come back." : "Timer stopped. New question when you come back." };
  }
  function tellPause() { const t = document.getElementById("pauseText"); if (t) t.textContent = pauseCopy().text; }
  /** True while a real Daily go is being played: leaving now uses up today's go (ask first). */
  function quitNeedsConfirm() {
    return !!S.dailyReal && (S.phase === "run" || S.phase === "paused");
  }
  function quitCopy() {
    return { button: "Give up today's go", title: "Leave?", text: "Today's go will be used up.", stay: "Keep playing", leave: "Leave" };
  }
  function pause() {
    if (S.phase === "teach") endTeach();
    if (S.phase === "run") {
      S.pauseAt = now(); S.resumeTo = "run";
      clearTimeout(S.gapT); clearTimeout(S.swapT); clearTimeout(S.lockT);
      setPhase("paused");
      try { learn.flush(); } catch (e) { /* optional */ }
      tellPause();
      return true;
    }
    if (S.phase === "inspect") { S.token++; els.count.textContent = ""; S.resumeTo = "inspect"; setPhase("paused"); tellPause(); return true; }
    return false;
  }
  // Pausing never gives thinking time: the question that was on screen is gone when play carries on.
  // Tables Check: that question counts as missed. The chain starts again.
  function resume() {
    if (S.phase !== "paused") return;
    if (S.resumeTo === "inspect") { inspect(); return; }
    const d = now() - S.pauseAt;
    S.t0 += d;
    if (S.tenseAt) S.tenseAt += d;
    S.chain = 0; showChain(false);
    setPhase("run");
    if (S.inGap || !S.q) { showQuestion(); return; }
    unlock();
    if (S.swapPending) { swapNow(); return; }
    if (isCheck()) { miss(false, "paused"); return; }
    if (S.puzzle.fix && S.idx < S.total - 1) {
      const cur = S.questions.splice(S.idx, 1)[0];
      S.questions.splice(Math.min(S.idx + COMEBACK_TURNS, S.questions.length), 0, cur);
    } else S.questions[S.idx] = freshQuestion(S.q);
    showQuestion();
  }

  // ---------- the end: work out what happened, save it, then celebrate as much as it deserves
  const ORD = ["", "first", "second", "third"];
  const CHEERS = ["Nice solve!", "Solved it!", "Good solving!", "Keep it up!"];
  function judge() {
    const p = S.puzzle, check = isCheck(), ms = S.finalMs, total = S.total;
    const before = S.statsBefore;
    let rec = NEUTRAL(), dailyRec = null;
    try {
      if (p.fix || S.noSave) { /* practice: nothing about the solve is saved */ }
      else if (S.isDaily) {
        if (S.dailyReal) dailyRec = store.recordDaily({ date: S.date, ms, chain: S.maxChain, penalties: S.penalties, year: store.getProfile().year });
        else { const ds = store.dailyStatus(S.date); dailyRec = { alreadyDone: true, streak: ds.streak, prevStreak: ds.streak, bestStreak: ds.bestStreak, newBestStreak: false, ms: ds.ms, unfinished: ds.state === "unfinished", rewards: [] }; }
        S.dailyReal = false;
      } else if (check) rec = store.recordCheck(p.id, { score: S.right, total, ms, date: S.date, fromSolve: true });
      else rec = store.recordSolve(p.id, { ms, chain: S.maxChain, penalties: S.penalties, date: S.date, splits: S.splits.slice() });
      if (!S.noLearn) learn.flush();
    } catch (e) { console.warn(e); }
    if (!store.saveOk() && !warnedSave && ui.toast) { warnedSave = true; try { ui.toast("This device will not let the game save. Times will be lost when you close it.", 5000); } catch (e) { /* no toast */ } }

    const practice = S.isDaily && !!dailyRec && dailyRec.alreadyDone;
    const stars = p.fix ? 0 : store.starsFor(p, check ? S.right : ms);
    const crown = !check && !p.fix && store.crownFor(p, ms);
    const after = puzzleStats(p.id);
    const fmt = formatTime;

    // every fact that went wrong, in order, once each
    const seen = new Map();
    for (const e of S.log) {
      if (!(e.wrong > 0 || e.timedOut || e.hinted)) continue;
      const had = seen.get(e.key);
      if (had) { had.tries += e.wrong; had.timedOut = had.timedOut || e.timedOut; }
      else seen.set(e.key, { key: e.key, label: e.label, text: e.text, answer: e.answer, tries: e.wrong, timedOut: !!e.timedOut, hinted: !!e.hinted });
    }
    const missed = [...seen.values()];
    // Slow facts: only those with a slip, or slower than the pack's chain window. The first answer of a
    // solve carries the GO reaction, so that much is taken off it first. Nothing slow = an empty list.
    const slowMs = Number.isFinite(SLOW_FACT_MS) ? SLOW_FACT_MS : S.chainMs;
    const worst = new Map();
    S.log.forEach((e, i) => {
      const t = Math.max(0, e.ms - (i === 0 ? GO_REACTION_MS : 0));
      const bad = e.wrong > 0 || e.timedOut;            // a hint the game offered is never called a slip
      if (!bad && !e.hinted && t <= slowMs) return;
      const had = worst.get(e.key);
      if (!had || t > had.ms) worst.set(e.key, { key: e.key, label: e.label, ms: t, wrong: (had ? had.wrong : 0) + (bad ? Math.max(1, e.wrong) : 0), hinted: !!e.hinted || !!(had && had.hinted) });
      else { if (bad) had.wrong += Math.max(1, e.wrong); had.hinted = had.hinted || !!e.hinted; }
    });
    const slowAll = [...worst.values()].sort((a, b) => (b.wrong > 0) - (a.wrong > 0) || b.ms - a.ms)
      .map((f) => ({ ...f, note: (f.ms / 1000).toFixed(1) + " s" + (f.wrong ? " · slip" : f.hinted ? " · hint" : ""), text: f.label + " took " + (f.ms / 1000).toFixed(1) + " s" }));
    const slow = slowAll.slice(0, 3);
    // "Fix these": missed first, then the slow ones. Empty when nothing was missed or slow.
    const fixKeys = [];
    const canFix = (k) => !fixKeys.includes(k) && !!questionForKey(k);
    for (const m of missed) if (fixKeys.length < FIX.facts && canFix(m.key)) fixKeys.push(m.key);
    for (const f of slowAll) if (fixKeys.length < FIX.facts && canFix(f.key)) fixKeys.push(f.key);
    let fixed = null;
    if (p.fix) {
      fixed = p.keys.map((key) => {
        const rows = S.log.filter((e) => e.key === key);
        const w = rows.reduce((m, e) => Math.max(m, e.ms), 0);
        return { key, label: rows[0] ? rows[0].label : key, ms: w, fixed: rows.length > 0 && rows.every((e) => !e.wrong && !e.hinted && e.ms <= FIX.fixedMs) };
      });
    }

    // goals and the headline
    let nextGoal = null, nearMiss = null, headline;
    const crownWon = crown && !rec.crownBefore && !S.isDaily && !S.noSave;
    if (S.role === "adult") {
      headline = { kind: "versus", text: "Finished!" };
    } else if (check) {
      const t = p.stars.find((x) => after.bestScore == null || after.bestScore < x);
      nextGoal = t == null ? { kind: "best", value: total, text: "Full marks! Can you do it again?" }
        : t === CHECK.crackScore ? { kind: "score", value: t, text: "Score " + t + " to crack it" }
        : { kind: "score", value: t, text: t + " out of " + total + " gets your " + ORD[p.stars.indexOf(t) + 1] + " star" };
      headline = { kind: "check", text: S.right + " out of " + total };
    } else if (p.fix) {
      const all = fixed.length > 0 && fixed.every((f) => f.fixed);
      headline = { kind: "fix", text: all ? "All fixed!" : "Getting there!" };
    } else if (S.isDaily) {
      // the Daily is one go and gives no shelf stars: its goal is the streak, never a star time
      const n = dailyRec ? dailyRec.streak : 0;
      nextGoal = practice ? { kind: "streak", value: n, text: "Come back tomorrow for a new cube." }
        : n >= 2 ? { kind: "streak", value: n, text: "Day " + n + " in a row! Come back tomorrow for day " + (n + 1) + "." }
        : { kind: "streak", value: 1, text: "Come back tomorrow to start a streak." };
      headline = practice ? { kind: "practice", text: "Practice run" } : { kind: "daily", text: "Daily cracked!" };
    } else {
      const goalStars = after.stars, isBest = !!rec.newBest;         // a first solve is a best too
      if (p.first) nextGoal = { kind: "shelf", value: null, text: "Now pick a cube from your shelf." };
      else if (crownWon) nextGoal = { kind: "crownWon", value: after.best, text: "The crown is yours. Fastest ever: " + fmt(after.best) };
      else if (goalStars < 3) nextGoal = { kind: "star", value: p.stars[goalStars], text: "Under " + fmt(p.stars[goalStars]) + " gets your " + ORD[goalStars + 1] + " star" };
      else if (!after.crown && Number.isFinite(p.crown)) nextGoal = { kind: "crown", value: p.crown, text: "Under " + fmt(p.crown) + " wins the crown" };
      else if (isBest) { const t = Math.max(1000, Math.floor((ms - 10) / 1000) * 1000); nextGoal = { kind: "under", value: t, text: "Can you go under " + fmt(t) + "?" }; }
      else if (after.best != null) nextGoal = { kind: "best", value: after.best, text: "Beat your best: " + fmt(after.best) };
      if (!isBest && before.best != null && ms - before.best <= NEAR_MISS * before.best) {
        nearMiss = { ms: ms - before.best, of: "best", text: formatDiff(ms - before.best) + " off your best" };
      } else if (!isBest && nextGoal && (nextGoal.kind === "star" || nextGoal.kind === "crown") && ms > nextGoal.value && ms - nextGoal.value <= NEAR_MISS * nextGoal.value) {
        nearMiss = { ms: ms - nextGoal.value, of: nextGoal.kind, text: formatDiff(ms - nextGoal.value) + " off " + (nextGoal.kind === "crown" ? "the crown" : "star " + (goalStars + 1)) };
      }
      if (crownWon) headline = { kind: "crown", text: "You won the crown!" };
      else if (rec.firstSolve) headline = { kind: "first", text: "Cracked it!" };
      else if (isBest) headline = { kind: "best", text: formatDiff(rec.prevBest - ms) + " faster!" };
      else if (nearMiss) headline = { kind: "near", text: "So close: " + nearMiss.text };
      else headline = { kind: "solved", text: CHEERS[(S.seed >>> 3) % CHEERS.length] };
    }

    // how big a party: the full one is kept for the big moments
    const rewards = [...(rec.rewards || []), ...((dailyRec && dailyRec.rewards) || [])];
    const bestBy = rec.newBest && rec.prevBest ? (rec.prevBest - ms) / rec.prevBest : 0;
    let celebrate = "short";
    if (check) celebrate = S.right >= total || (S.right >= CHECK.stars[1] && rec.newBest) || rewards.length || (rec.unlocked && rec.unlocked.length) ? "full" : S.right >= CHECK.crackScore ? "short" : "none";
    else if (p.fix || practice || S.noSave) celebrate = "short";
    else if (S.isDaily || rec.firstSolve || rec.starsAfter > rec.starsBefore || crownWon || (rec.unlocked && rec.unlocked.length) || rewards.length || bestBy >= BEST_FULL_MIN) celebrate = "full";

    let shelfProgress = null;
    try { shelfProgress = store.nextLockedShelf(); } catch (e) { /* optional */ }
    const ghost = { kind: S.ghost.kind, target: S.ghost.target, stars: S.ghost.stars, name: S.ghost.name };
    let gotItText = null;
    if (S.gotIt.length) {
      const labels = [...new Set(S.gotIt)].map((k) => { try { return learn.keyLabel(k) || k; } catch (e) { return k; } });
      gotItText = "Fixed in the solve: " + labels.slice(0, 3).join(", ") + " ✓";
    }
    return {
      puzzle: p, daily: S.daily, ms, penalties: S.penalties, maxChain: S.maxChain, longestChain: S.maxChain >= 2 ? S.maxChain : null,
      check, score: S.right, total, solved: false, cubeSolved: false, slow, seed: S.seed, scramble: S.scramble,
      date: S.date, rec, dailyRec, practice, fix: !!p.fix, first: !!p.first, stars, crown, crownWon,
      splits: S.splits.slice(), ghost, ghostDelta: ghost.target != null ? ms - ghost.target : null,
      nearMiss, headline, nextGoal, celebrate, fullCelebration: celebrate === "full",
      missed, fixKeys, fixed, unlocked: rec.unlocked || [], shelfProgress, rewards,
      perfectChain: !check && S.maxChain >= total && total > 0, gotIt: S.gotIt.slice(), gotItText, chainBreaks: S.chainBreaks,
      handicapMs: S.handicapMs, noSave: S.noSave, versus: null,
    };
  }

  async function finish() {
    const token = ++S.token;
    const endT = !isCheck() && S.endT ? S.endT : now();
    S.finalMs = floor10(endT - S.t0 + S.penalties * PENALTY_MS + S.handicapMs);   // cut to hundredths once; used everywhere
    setPhase("ending");
    S.q = null;
    clearTimeout(S.gapT); clearTimeout(S.swapT); clearTimeout(S.lockT);
    const check = isCheck();
    const r = judge();
    const beatGhost = (r.ghost.kind === "best" || r.ghost.kind === "rival") && r.ms < r.ghost.target;
    if (versus) versusJudge(r);
    timerText = "";
    if (beatGhost) els.timer.classList.add("best");
    els.timer.classList.remove("stop"); void els.timer.offsetWidth; els.timer.classList.add("stop");
    renderTimer(S.finalMs, beatGhost ? "best" : "solved");
    if (ghostEl) ghostEl.hidden = true;
    if (meEl) meEl.hidden = true;
    clearTimeout(S.lastT); els.last.classList.add("gone");
    els.pips.classList.remove("tense");
    els.keypad.classList.add("off"); els.choices.classList.add("off");
    els.q.textContent = ""; els.qwrap.classList.add("wait");
    els.hudTurn.textContent = check ? S.right + " of " + S.total : "Solved!";
    r.solved = isSolved(S.logic);
    // a tap skips the flourish (not the very tap that finished the solve)
    const born = now();
    const skipped = new Promise((res) => { skipNow = () => { if (now() - born > 450) { stage("skipCelebration"); res(); } }; });
    await Promise.race([withTimeout(S.turnP, 1600), skipped]);
    if (token !== S.token) return;
    if (check && !r.solved && r.score >= CHECK.crackScore) {
      // a good score: the turns still owed play out in a flurry, so the cube ends solved
      let i = 0;
      while (S.turned < S.solution.length) {
        const move = S.solution[S.turned];
        apply(S.logic, move); S.turned++;
        S.turnP = Promise.resolve(stage("turn", move, { ms: CHECK.flurryMs, chain: 6 })).catch(() => {});
        audio.turn(Math.min(10, 2 + i++), CHECK.flurryMs);
        await wait(FAST ? 12 : CHECK.flurryMs);
        if (token !== S.token) return;
      }
      await Promise.race([withTimeout(S.turnP, 1200), skipped]);
      if (token !== S.token) return;
    }
    r.cubeSolved = isSolved(S.logic);
    const level = r.celebrate;
    if (check) {
      audio.checkDone(r.score >= S.total ? 3 : r.score >= CHECK.stars[1] ? 2 : r.score >= CHECK.crackScore ? 1 : 0);
      haptic(level === "none" ? 20 : [40, 60, 140]);
    } else {
      audio.solved({ tier: Math.max(0, Math.min(2, r.stars - 1)), best: (r.rec.newBest && !r.rec.firstSolve) || (r.ghost.kind === "rival" && beatGhost) });
      haptic([40, 60, 140]);
    }
    if (level !== "none" && r.cubeSolved) {
      els.timer.classList.add("done");
      pulse("gold"); confetti(level === "full" ? 80 : 24);
      const fx = stage("celebrate", { best: !!r.rec.newBest || level === "full", level });
      await Promise.race([withTimeout(fx, FAST ? 250 : CELEBRATE_MS[level]), skipped]);
    } else {
      await Promise.race([wait(FAST ? 100 : 700), skipped]);
    }
    skipNow = null;
    if (token !== S.token) return;
    loop(false);
    setPhase("done");
    // a pass-the-phone race reports to onVersus (stage "handover" after the child, "done" after the grown-up)
    if (versus) {
      r.versus = versusView();
      if (typeof onVersus === "function") { onVersus(r.versus, r); return; }
    }
    onDone(r);
  }

  /** Leave the solve (quit to the shelf). Also ends a pass-the-phone race. */
  function abort() {
    versus = null;
    reset();
  }
  function reset() {
    if (teachEl) { teachEl.remove(); teachEl = null; }
    S.token++;
    loop(false);
    skipNow = null;
    clearTimeout(S.gapT); clearTimeout(S.swapT); clearTimeout(S.lockT);
    if (S.dailyReal) { S.dailyReal = false; try { store.abandonDaily(); } catch (e) { /* optional */ } }
    try { learn.flush(); } catch (e) { /* optional */ }
    els.count.textContent = "";
    document.querySelectorAll(".plus2").forEach((n) => n.remove());
    els.pips.classList.remove("tense");
    setPhase("idle");
  }

  // ---------- controls
  pressable(els.keypad, ".key[data-k]", (b) => input(b.dataset.k));
  pressable(els.choices, ".pad", (b) => choose(b.dataset.c));
  addEventListener("pointerdown", () => { if (S.phase === "ending" && skipNow) skipNow(); });
  addEventListener("keydown", (e) => {
    if (e.repeat) return;                                 // a held key is one press, never many
    if (S.phase === "ending" && skipNow && (e.key === "Enter" || e.key === " ")) { skipNow(); return; }
    if (S.phase !== "run" || e.ctrlKey || e.metaKey || e.altKey) return;
    const q = S.q; if (!q) return;
    if (q.choices) {
      let c = null;
      if (/^[1-9]$/.test(e.key)) c = q.choices[Number(e.key) - 1];
      const k = e.key.toLowerCase();
      if (k === "y" && q.choices.includes("Yes")) c = "Yes";
      if (k === "n" && q.choices.includes("No")) c = "No";
      if (k === "arrowleft") c = q.choices[0];
      if (k === "arrowright") c = q.choices[1];
      if (c != null) {
        e.preventDefault();
        for (const b of els.choices.children) if (b.dataset.c === c) { b.classList.add("down"); setTimeout(() => b.classList.remove("down"), 110); }
        choose(c);
      }
      return;
    }
    const key = e.key === "Backspace" || e.key === "Delete" ? "back" : e.key;
    if (key === "back" || /^[0-9]$/.test(key)) {
      e.preventDefault();
      const b = els.keypad.querySelector('[data-k="' + key + '"]');
      if (b) { b.classList.add("down"); setTimeout(() => b.classList.remove("down"), 110); }
      input(key);
    }
  });
  // answers are saved in one go; make sure they are written if the page is hidden or closed
  addEventListener("pagehide", () => { try { learn.flush(); } catch (e) { /* optional */ } });
  document.addEventListener("visibilitychange", () => { if (document.hidden) { try { learn.flush(); } catch (e) { /* optional */ } } });

  return {
    S, start, startFix, pause, resume, abort, input, choose,
    pauseCopy, quitNeedsConfirm, quitCopy,
    startVersus, versusGo, versusRematch, versusRestart, versusEnd,
    get versus() { return versusView(); },
    versusCopy: { title: "Race a grown-up", text: "The grown-up starts with seconds already on the clock.", start: "You go first", handicaps: VERSUS.handicaps, defaultMs: VERSUS.defaultMs },
    skip() { if (skipNow) skipNow(); },
    get phase() { return S.phase; },
    currentQuestion() { return S.phase === "run" && S.q ? { ...S.q } : null; },
    // Test hook: answer the current question right, or wrong on purpose. Skips the slip guards.
    answerNow(correct = true) {
      if (S.phase !== "run") return false;
      if (S.inGap) showQuestion();
      if (S.swapPending) swapNow();
      if (!S.q) return false;
      const q = S.q;
      if (q.choices) { choose(correct ? String(q.answer) : q.choices.find((c) => c !== String(q.answer)), true); return true; }
      const a = String(q.answer);
      unlock(); S.typed = "";
      if (correct) { for (const ch of a) input(ch, true); return true; }
      // same number of digits, different last digit
      const bad = a.slice(0, -1) + String((Number(a.slice(-1)) + 1) % 10);
      for (const ch of bad) input(ch, true);
      return true;
    },
    elapsed,
  };
}
