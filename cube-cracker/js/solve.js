// The solve loop: inspection, questions, keypad, timer, ghost, chain, penalties, finish.
// Rule one: never make the child wait. A right answer fires the turn and shows the next
// question in the same frame; the stage queues turns by itself.
// Every rule and number lives in config.js. What the screens need from here is written down in
// /home/user/cc-work/API-gameplay-additions.md.
import {
  PENALTY_MS, SHOW_ANSWER_AFTER, INSPECTION_MS, INSPECTION_RETRY_MS, CHECK, SWALLOW_MS, WRONG_LOCK_MS,
  CHOICE_SHOW_MS, COMEBACK_TURNS, STUCK_MS, STUCK_WINDOWS, NEAR_MISS, TENSE_TURNS, LAST_TURN_MS,
  CELEBRATE_MS, CHAIN_MILESTONES, CHAIN_WORDS, CHAIN_MIN_MS, FIX,
} from "./config.js";
import { scramble, invert, makeRng, cubeFromMoves, apply, isSolved, sizeOfType } from "./cube.js";
import { buildQuestions, checkAnswer, nextQuestion, questionForKey, fixPuzzle } from "./questions.js";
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
#pips b.ghost{position:absolute;top:50%;left:0;width:0;height:0;pointer-events:none;z-index:2;transition:opacity .2s;will-change:left}
#pips b.ghost::before{content:"";position:absolute;left:-2px;top:-8px;width:4px;height:16px;border-radius:2px;background:#ffb020;box-shadow:0 0 8px rgba(255,176,32,.9),0 0 0 1.5px rgba(6,16,19,.9)}
#pips b.ghost::after{content:"";position:absolute;left:-5px;top:-15px;border:5px solid transparent;border-top:7px solid #ffb020;filter:drop-shadow(0 0 4px rgba(255,176,32,.8))}
#pips b.ghost.star::after{content:"★";border:0;left:-7px;top:-23px;font:700 14px/1 system-ui,sans-serif;color:#ffd60a;text-shadow:0 0 6px rgba(255,214,10,.8),0 1px 2px #000}
#pips b.ghost[hidden]{display:none}
#pips.tense i:not(.on):not(.bad){animation:cc-tense .5s ease-in-out infinite alternate}
@keyframes cc-tense{to{background:#ffb020;box-shadow:0 0 9px rgba(255,176,32,.75)}}
#paceChip{font-family:var(--display,inherit);font-variant-numeric:tabular-nums;letter-spacing:.02em}
#paceChip.ahead{color:#3dffd2;border-color:rgba(61,255,210,.55)}
#paceChip.behind{color:#ff9aa0;border-color:rgba(255,99,110,.5)}
#paceChip.star{color:#ffd9a0;border-color:rgba(255,176,32,.4)}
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
.qwrap.gap .q{opacity:0}
@media (prefers-reduced-motion:reduce){#pips.tense i,.chainword,#timer.stop,#choices .pad.right{animation:none}.chain.broke{animation-duration:.01s!important}}
`;
function addStyles() {
  if (document.getElementById("solve-css")) return;
  const s = document.createElement("style");
  s.id = "solve-css"; s.textContent = CSS;
  document.head.appendChild(s);
}

const NEUTRAL = () => ({ newBest: false, prevBest: null, ao5: null, newBestAo5: false, starsBefore: 0, starsAfter: 0, firstSolve: false, count: 0, crown: false, crownBefore: false, crownAfter: false, unlocked: [], rewards: [] });

export function createSolve({ getStage, onDone, onPhase }) {
  addStyles();
  const need = (id) => $(id) || document.createElement("div");      // a missing HUD part must never stop a solve
  const els = {
    timer: need("timer"), pips: need("pips"), hudTitle: need("hudTitle"), hudTurn: need("hudTurn"), pen: need("penChip"), pace: need("paceChip"),
    qbar: need("qbar"), chain: need("chain"), chainN: need("chainN"), count: need("count"), last: need("lastFact"),
    qwrap: need("qwrap"), q: need("q"), keypad: need("keypad"), choices: need("choices"), flash: need("flash"), space: need("cubeSpace"),
  };
  const qbarFill = els.qbar.firstElementChild || document.createElement("i");
  const S = { phase: "idle", token: 0, lastPuzzleId: null };
  let raf = 0, timerText = "", slot = null, ghostEl = null, warnedSave = false, skipNow = null;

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
    if (S.phase === "inspect" || S.phase === "idle" || S.t0 == null) return 0;
    const t = S.phase === "paused" ? S.pauseAt : now();
    return t - S.t0 + S.penalties * PENALTY_MS;
  }

  // ---------- the ghost: the best solve (or a star pace) moving along the pip bar
  function evenSplits(total, n) { return Array.from({ length: n }, (_, i) => floor10((total * (i + 1)) / n)); }
  function makeGhost(puzzle, st, opts) {
    const n = S.total;
    if (puzzle.mode === "check" || puzzle.fix || opts.noGhost || !n) return { kind: "none", target: null, stars: 0, splits: null };
    if (!puzzle.daily && st.best != null) {
      const ok = Array.isArray(st.bestSplits) && st.bestSplits.length === n && st.bestSplits[n - 1] <= st.best + 10;
      return { kind: "best", target: st.best, stars: 0, splits: ok ? st.bestSplits.slice() : evenSplits(st.best, n) };
    }
    const target = puzzle.stars && Number.isFinite(puzzle.stars[1]) ? puzzle.stars[1] : null;
    if (!target) return { kind: "none", target: null, stars: 0, splits: null };
    return { kind: "star", target, stars: 2, splits: evenSplits(target, n) };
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
  function showDelta() {
    if (!S.ghost.splits || !S.turned) return;
    const d = S.splits[S.turned - 1] - S.ghost.splits[S.turned - 1];
    const was = S.delta;
    S.delta = d;
    els.pace.hidden = false;
    els.pace.textContent = (d <= 0 ? "−" : "+") + formatDiff(d);
    els.pace.classList.remove("star", "tick");
    els.pace.classList.toggle("ahead", d <= 0);
    els.pace.classList.toggle("behind", d > 0);
    void els.pace.offsetWidth; els.pace.classList.add("tick");
    if (was != null && was > 0 && d <= 0 && S.turned < S.total) audio.ahead();
  }

  // Between answers the chip stays true: a lead holds until the clock eats into it, then drains,
  // and turns into a growing "+" once the ghost has gone past.
  function liveDelta(ms) {
    const sp = S.ghost.splits;
    if (!sp || S.turned >= sp.length) return;
    const live = ms - sp[S.turned];
    if (S.delta == null && live <= 0) return;
    const d = S.delta == null ? live : Math.max(S.delta, live);
    const text = (d <= 0 ? "−" : "+") + formatDiff(d);
    if (text === els.pace.textContent) return;
    els.pace.textContent = text;
    if (els.pace.classList.contains("star")) els.pace.classList.remove("star");
    const behind = d > 0;
    if (els.pace.classList.contains("behind") !== behind) { els.pace.classList.toggle("behind", behind); els.pace.classList.toggle("ahead", !behind); }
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
    ghostEl = document.createElement("b");
    ghostEl.className = "ghost"; ghostEl.hidden = true;
    els.pips.appendChild(ghostEl);
  }
  function markPip(i, cls) {
    const p = els.pips.children[i]; if (!p || p === ghostEl) return;
    p.className = cls + " pop";
  }
  function markNow() {
    const p = els.pips.children[S.idx];
    if (p && p !== ghostEl && !p.className) p.className = "now";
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
  function renderQuestion() {
    const q = S.q, box = els.q;
    box.textContent = ""; box.className = "q d"; slot = null;
    els.qwrap.classList.remove("bad", "wait", "gap");
    els.keypad.classList.remove("lock"); els.choices.classList.remove("lock");
    if (q.choices) {
      box.classList.add("words");
      box.appendChild(el("span", "qt", q.text));
      renderChoices(q);
    } else {
      const ans = String(q.answer);
      slot = el("span", "slot" + (ans.length >= 4 ? " w4" : ans.length === 3 ? " w3" : ""));
      const hasQ = q.text.includes("?");
      const total = q.text.length + (hasQ ? Math.max(1, ans.length - 1) : 3 + ans.length);
      const line = el("span", "qt");
      if (hasQ) {
        const [a, b] = q.text.split("?");
        tokens(a.trim() ? a : "", line); line.appendChild(slot); tokens(b || "", line);
        if (total > 13) box.classList.add("xlong"); else if (total > 9) box.classList.add("long");
        box.appendChild(line);
      } else {
        tokens(q.text, line);
        box.appendChild(line);
        const tail = el("span", "qt tail");
        tail.appendChild(el("em", "", "=")); tail.appendChild(slot);
        box.appendChild(tail);
        if (total > 13) box.classList.add("stack"); else if (total > 9) box.classList.add("long");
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
  }
  function showQuestion() {
    clearTimeout(S.gapT); clearTimeout(S.swapT); clearTimeout(S.lockT);
    S.inGap = false; S.swapPending = false;
    S.q = S.questions[S.idx];
    S.qTok++;
    S.typed = ""; S.misses = 0; S.hinted = false; S.wrongShown = false; S.lockUntil = 0;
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
        const q = nextQuestion(S.puzzle, S.qRng, S.daily ? null : learn, keys, { avoidAll: true });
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
    try { learn.record(q.key, Math.round(dt), S.misses + (S.hinted ? 1 : 0), q.text); } catch (e) { console.warn(e); }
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
    S.splits.push(floor10(t - S.t0 + S.penalties * PENALTY_MS));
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
  function showLast(q, dt, quick, got) {
    if (q.choices) { els.last.hidden = true; return; }
    els.last.hidden = false;
    const fact = q.text.replace("?", String(q.answer)) + (q.text.includes("?") ? "" : " = " + q.answer);
    els.last.textContent = got ? "✓ Got it! " + fact : fact + " in " + (dt / 1000).toFixed(1) + " s";
    const slow = !quick && dt > S.chainMs * 2;
    els.last.classList.toggle("quick", quick && !got); els.last.classList.toggle("fast", quick && !got);
    els.last.classList.toggle("slow", slow && !got);
    els.last.classList.toggle("got", !!got);
    els.last.style.animation = "none"; void els.last.offsetWidth; els.last.style.animation = "";
  }

  // A wrong answer: +2.00, the wrong digits stay red for a moment, and the keys wait so one slip
  // can never be counted twice.
  function wrong(swap) {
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
      try { learn.record(q.key, Math.round(now() - S.qStart), 1, q.text); } catch (e) { console.warn(e); }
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
    try { learn.record(q.key, CHECK.limitMs, 1, q.text); } catch (e) { console.warn(e); }
    S.misses = Math.max(1, S.misses);
    logAnswer(q, CHECK.limitMs, { timedOut: !!timedOut, wrong: 1, paused: why === "paused" });
    breakChain(false);
    audio.miss(); haptic(25);
    markPip(S.idx, "bad");
    els.last.hidden = false;
    els.last.classList.remove("quick", "fast", "slow", "got");
    els.last.textContent = q.text + " = " + q.answer + (timedOut ? " · out of time" : "");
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
      els.pen.textContent = "+" + ((S.penalties * PENALTY_MS) / 1000).toFixed(2) + (S.penalties > 1 ? " · " + S.penalties + " slips" : " penalty");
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
    else if (r === "wrong") wrong(false);
    else { renderSlot(); audio.key(); }
  }
  function choose(c, force) {
    if (S.phase !== "run" || !S.q || !S.q.choices) return;
    if (force) { if (S.swapPending) swapNow(); unlock(); }
    else if (now() < S.lockUntil || S.swapPending) return;
    if (checkAnswer(S.q, c) === "right") return right();
    const two = S.q.choices.length <= 2;
    for (const b of els.choices.children) if (b.dataset.c === c) b.classList.add("no");
    wrong(two);
  }

  // ---------- flow
  function start(puzzle, { seed, daily = null, noGhost = false } = {}) {
    abort();
    if (puzzle && puzzle.fix && !Array.isArray(puzzle.keys)) puzzle = fixPuzzle([]);
    seed = (Number(seed) >>> 0) || ((Math.random() * 4294967296) >>> 0) || 1;
    const rng = makeRng(seed);
    const size = sizeOfType(puzzle.type);
    const check = puzzle.mode === "check";
    const st = puzzleStats(puzzle.id);
    const isDaily = !!daily || !!puzzle.daily;
    const date = (isDaily && puzzle.date) || store.todayString();
    const firstEver = !puzzle.fix && !isDaily && !check && st.count === 0;
    const practice = isDaily && store.dailyStatus(date).usedToday;
    const questions = buildQuestions(puzzle.fix ? puzzle : puzzle.id, makeRng((seed + 1) >>> 0), isDaily ? null : learn,
      { intro: firstEver, noBig: puzzle.id === "warm" && st.stars < 2 });
    const turns = puzzle.fix ? questions.length : puzzle.turns;
    const scr = scramble(size, turns, rng);
    const chainMs = Math.max(CHAIN_MIN_MS, puzzle.chainMs || 0);
    Object.assign(S, {
      puzzle, daily, isDaily, practice, dailyReal: false, date, seed, scramble: scr, solution: invert(scr), logic: cubeFromMoves(size, scr),
      questions, qRng: makeRng((seed + 2) >>> 0), firstEver, retry: S.lastPuzzleId === puzzle.id,
      idx: 0, turned: 0, right: 0, total: questions.length, q: null, qTok: 0, typed: "", misses: 0, hinted: false, wrongShown: false,
      penalties: 0, chain: 0, maxChain: 0, chainBreaks: 0, chainMs, stuckMs: Math.max(STUCK_MS, chainMs * STUCK_WINDOWS),
      t0: null, qStart: 0, lastKeyAt: 0, pauseAt: 0, finalMs: null, startedAt: Date.now(), turnP: Promise.resolve(), resumeTo: null,
      lockUntil: 0, swallowUntil: 0, inGap: false, swapPending: false, splits: [], log: [], cameBack: new Set(), gotIt: [],
      delta: null, ghostShown: -1, penFlash: 0, endT: 0, tenseAt: 0, tenseStep: 0, statsBefore: { best: st.best, stars: st.stars, crown: !!st.crown, count: st.count },
    });
    S.lastPuzzleId = puzzle.id;
    S.ghost = makeGhost(puzzle, st, { noGhost });
    try { learn.resetSession(); } catch (e) { /* optional */ }
    stage("setReducedMotion", reduced());
    let skin = null, mat = null;
    try { skin = store.currentSkin(); mat = store.currentMat(); } catch (e) { /* optional */ }
    stage("setPuzzle", { type: puzzle.type, moves: scr, skin, mat });   // skin and mat: data for the stage, if it wants them
    stage("setChain", 0);
    // HUD reset
    timerText = "";
    els.timer.classList.remove("pen", "done", "best", "gold", "stop", "score");
    renderTimer(0, "idle");
    buildPips(S.total);
    els.hudTitle.textContent = practice ? "Daily · practice" : puzzle.title;
    els.hudTurn.textContent = (check ? "Question 1 of " : "Turn 1 of ") + S.total;
    els.pen.hidden = true; els.last.hidden = true;
    els.last.classList.remove("quick", "fast", "slow", "got");
    els.qbar.hidden = !check; qbarFill.style.transform = "scaleX(1)";
    els.pace.classList.remove("ahead", "behind", "star", "tick");
    if (S.ghost.kind === "best") { els.pace.hidden = false; els.pace.textContent = "Best " + formatTime(S.ghost.target); }
    else if (S.ghost.kind === "star") { els.pace.hidden = false; els.pace.classList.add("star"); els.pace.textContent = "★★ " + formatTime(S.ghost.target); }
    else els.pace.hidden = true;
    if (ghostEl) { ghostEl.hidden = S.ghost.kind === "none"; ghostEl.classList.toggle("star", S.ghost.kind === "star"); ghostEl.style.left = "0%"; }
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

  function pause() {
    if (S.phase === "run") {
      S.pauseAt = now(); S.resumeTo = "run";
      clearTimeout(S.gapT); clearTimeout(S.swapT); clearTimeout(S.lockT);
      setPhase("paused");
      try { learn.flush(); } catch (e) { /* optional */ }
      return true;
    }
    if (S.phase === "inspect") { S.token++; els.count.textContent = ""; S.resumeTo = "inspect"; setPhase("paused"); return true; }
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
  function judge() {
    const p = S.puzzle, check = isCheck(), ms = S.finalMs, total = S.total;
    const before = S.statsBefore;
    let rec = NEUTRAL(), dailyRec = null;
    try {
      if (p.fix) { /* a fix run is practice: the facts are recorded, the solve is not */ }
      else if (S.isDaily) {
        if (S.dailyReal) dailyRec = store.recordDaily({ date: S.date, ms, chain: S.maxChain, penalties: S.penalties, year: store.getProfile().year });
        else { const ds = store.dailyStatus(S.date); dailyRec = { alreadyDone: true, streak: ds.streak, prevStreak: ds.streak, bestStreak: ds.bestStreak, newBestStreak: false, ms: ds.ms, unfinished: ds.state === "unfinished", rewards: [] }; }
        if (S.dailyReal && S.dailyStart) { dailyRec = { ...dailyRec, prevStreak: S.dailyStart.prevStreak, newBestStreak: S.dailyStart.newBestStreak, rewards: S.dailyStart.rewards || [] }; }
        S.dailyReal = false;
      } else if (check) rec = store.recordCheck(p.id, { score: S.right, total, ms, date: S.date, fromSolve: true });
      else rec = store.recordSolve(p.id, { ms, chain: S.maxChain, penalties: S.penalties, date: S.date, splits: S.splits.slice() });
      learn.flush();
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
    // "Fix these": missed first, then the slowest
    const fixKeys = [];
    const canFix = (k) => !fixKeys.includes(k) && !!questionForKey(k);
    for (const m of missed) if (fixKeys.length < FIX.facts && canFix(m.key)) fixKeys.push(m.key);
    for (const e of S.log.slice().sort((a, b) => b.ms - a.ms)) if (fixKeys.length < FIX.facts && e.ms >= 1500 && canFix(e.key)) fixKeys.push(e.key);
    let slow = [];
    try { slow = learn.slowest(3, S.startedAt) || []; } catch (e) { /* optional */ }
    let fixed = null;
    if (p.fix) {
      fixed = p.keys.map((key) => {
        const rows = S.log.filter((e) => e.key === key);
        const worst = rows.reduce((m, e) => Math.max(m, e.ms), 0);
        return { key, label: rows[0] ? rows[0].label : key, ms: worst, fixed: rows.length > 0 && rows.every((e) => !e.wrong && !e.hinted && e.ms <= FIX.fixedMs) };
      });
    }

    // goals and the headline
    let nextGoal = null, nearMiss = null, headline;
    if (check) {
      const t = p.stars.find((x) => after.bestScore == null || after.bestScore < x);
      nextGoal = t == null ? { kind: "best", value: total, text: "Full marks! Can you do it again?" }
        : t === CHECK.crackScore ? { kind: "score", value: t, text: "Score " + t + " to crack it" }
        : { kind: "score", value: t, text: "Score " + t + " for star " + (p.stars.indexOf(t) + 1) };
      headline = { kind: "check", text: S.right + " out of " + total };
    } else if (p.fix) {
      const all = fixed.length > 0 && fixed.every((f) => f.fixed);
      headline = { kind: "fix", text: all ? "All fixed!" : "Getting there!" };
    } else {
      const goalStars = S.isDaily ? stars : after.stars, goalCrown = S.isDaily ? crown : after.crown;
      if (goalStars < 3) nextGoal = { kind: "star", value: p.stars[goalStars], text: "Beat " + fmt(p.stars[goalStars]) + " for star " + (goalStars + 1) };
      else if (!goalCrown && Number.isFinite(p.crown)) nextGoal = { kind: "crown", value: p.crown, text: "Beat " + fmt(p.crown) + " for the crown" };
      else if (!S.isDaily && after.best != null) nextGoal = { kind: "best", value: after.best, text: "Beat your best: " + fmt(after.best) };
      if (S.isDaily) headline = practice ? { kind: "practice", text: "Practice run" } : { kind: "daily", text: "Daily cracked!" };
      else {
        if (!rec.newBest && before.best != null && ms - before.best <= NEAR_MISS * before.best) {
          nearMiss = { ms: ms - before.best, of: "best", text: formatDiff(ms - before.best) + " off your best" };
        } else if (nextGoal && nextGoal.kind !== "best" && ms > nextGoal.value && ms - nextGoal.value <= NEAR_MISS * nextGoal.value && !rec.newBest) {
          nearMiss = { ms: ms - nextGoal.value, of: nextGoal.kind, text: formatDiff(ms - nextGoal.value) + " off " + (nextGoal.kind === "crown" ? "the crown" : "star " + (goalStars + 1)) };
        }
        if (rec.firstSolve) headline = { kind: "first", text: "Cracked it!" };
        else if (crown && !rec.crownBefore) headline = { kind: "crown", text: "Crown time!" };
        else if (rec.newBest) headline = { kind: "best", text: formatDiff(rec.prevBest - ms) + " faster!" };
        else if (nearMiss) headline = { kind: "near", text: "So close: " + nearMiss.text };
        else headline = { kind: "goal", text: nextGoal ? nextGoal.text : "Solved!" };
      }
    }

    // how big a party
    let celebrate = "short";
    if (check) celebrate = S.right >= total || (S.right >= CHECK.stars[1] && rec.newBest) ? "full" : S.right >= CHECK.crackScore ? "short" : "none";
    else if (p.fix || practice) celebrate = "short";
    else if (S.isDaily || rec.firstSolve || rec.newBest || rec.starsAfter > rec.starsBefore || (crown && !rec.crownBefore) || (rec.unlocked && rec.unlocked.length)) celebrate = "full";

    let shelfProgress = null;
    try { shelfProgress = store.nextLockedShelf(); } catch (e) { /* optional */ }
    const ghost = { kind: S.ghost.kind, target: S.ghost.target, stars: S.ghost.stars };
    return {
      puzzle: p, daily: S.daily, ms, penalties: S.penalties, maxChain: S.maxChain,
      check, score: S.right, total, solved: false, cubeSolved: false, slow, seed: S.seed, scramble: S.scramble,
      date: S.date, rec, dailyRec, practice, fix: !!p.fix, stars, crown,
      splits: S.splits.slice(), ghost, ghostDelta: ghost.target != null ? ms - ghost.target : null,
      nearMiss, headline, nextGoal, celebrate, fullCelebration: celebrate === "full",
      missed, fixKeys, fixed, unlocked: rec.unlocked || [], shelfProgress,
      rewards: [...(rec.rewards || []), ...((dailyRec && dailyRec.rewards) || [])],
      perfectChain: !check && S.maxChain >= total && total > 0, gotIt: S.gotIt.slice(), chainBreaks: S.chainBreaks,
    };
  }

  async function finish() {
    const token = ++S.token;
    const endT = !isCheck() && S.endT ? S.endT : now();
    S.finalMs = floor10(endT - S.t0 + S.penalties * PENALTY_MS);      // cut to hundredths once; used everywhere
    setPhase("ending");
    S.q = null;
    clearTimeout(S.gapT); clearTimeout(S.swapT); clearTimeout(S.lockT);
    const check = isCheck();
    const r = judge();
    const beatGhost = r.ghost.kind === "best" && r.ms < r.ghost.target;
    timerText = "";
    if (beatGhost) els.timer.classList.add("best");
    els.timer.classList.remove("stop"); void els.timer.offsetWidth; els.timer.classList.add("stop");
    renderTimer(S.finalMs, beatGhost ? "best" : "solved");
    if (ghostEl) ghostEl.hidden = true;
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
      audio.solved({ tier: Math.max(0, Math.min(2, r.stars - 1)), best: r.rec.newBest && !r.rec.firstSolve });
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
    onDone(r);
  }

  function abort() {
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
