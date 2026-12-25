/* Wing Run: menus, in-game display and controls. */
(function () {
  const WR = window.WR;
  const $ = (id) => document.getElementById(id);
  const show = (el, on) => el.classList.toggle("hidden", !on);
  const store = WR.store;
  store.load();

  const S = WR.Season, { fmtTime, fmtNum, el } = S, G = WR.Goals;

  const chips = Array.from(document.querySelectorAll(".chip"));
  let current = null; // { packId, mode }
  let feedbackOn = false;
  let toastTimer = 0, addedTimer = 0;
  let countTimers = [];

  const hooks = {
    layout(g) {
      document.documentElement.style.setProperty("--laneW", g.laneW + "px");
    },
    hud(s) {
      $("score").textContent = fmtNum(s.score);
      if (s.play) {
        $("progress").textContent = s.play.label ? s.play.label() : "";
        const box = $("marks");
        box.textContent = "";
        for (let i = 0; i < s.play.total; i++) box.appendChild(el("i", s.play.marks[i] || (i === s.play.n ? "now" : "")));
      } else if (s.mode === "endless") {
        $("lives").textContent = "⚽".repeat(Math.max(0, s.lives)) + "·".repeat(Math.max(0, 3 - s.lives));
      } else {
        $("progress").textContent = `${s.correct}/${s.pack.race}  ⏱ ${fmtTime(s.time + s.penalty)}`;
      }
      const mult = s.streak >= 10 ? 3 : s.streak >= 5 ? 2 : 1;
      show($("streak"), mult > 1 && !s.play);
      document.body.classList.toggle("onfire", mult > 1 && !s.play && !s.over);
      $("streak").textContent = "×" + mult + " streak";
      if (!feedbackOn && !s.play) chips.forEach((c, i) => c.classList.toggle("sel", i === s.lane));
    },
    question(q, s) {
      feedbackOn = false;
      $("qcard").className = "";
      WR.rich($("qtext"), q.text);
      chips.forEach((c, i) => {
        WR.rich(c, q.options[i]);
        c.style.fontSize = String(q.options[i]).length > 8 ? "clamp(15px, 4.5vw, 22px)" : "";
        c.className = "chip" + (i === s.lane && !s.play ? " sel" : "");
      });
      show($("call"), false);
    },
    // how good the shot would be if he answered now
    power(k, points) {
      $("meterFill").style.transform = `scaleX(${k})`;
      $("meter").dataset.tier = k >= 0.9 ? "top" : k >= 0.45 ? "good" : "low";
      $("meterText").textContent = points;
    },
    // what happened to the shot, in big letters
    call(shot) {
      const c = $("call");
      if (!shot) { show(c, false); return; }
      c.className = "hidden " + (shot.ok ? (shot.top ? "top" : "goal") : "miss") + (shot.low ? " low" : "");
      $("callWord").textContent = shot.word;
      c.style.setProperty("--fit", (140 / shot.word.length).toFixed(1) + "vw"); // long words still fit across a phone
      $("callPts").textContent = shot.ok && shot.points ? "+" + fmtNum(shot.points) : "";
      $("callInfo").textContent = shot.info !== undefined ? shot.info : shot.touch ? "The keeper got a hand to it!" : shot.ok ? shot.mph + " mph" : "";
      void c.offsetWidth; show(c, true);
    },
    // the column subtraction, worked as far as he has got
    sum(work, step, at, done, note, finished) {
      const grid = $("sumGrid"), cell = (t, c) => { const e = el("span", c, t); grid.appendChild(e); return e; };
      grid.textContent = "";
      const on = (c) => (step && step.col === c ? " on" : ""), n = work.heads.length, ones = n - 1 - work.dp;
      // the decimal point has a narrow column of its own, after the ones
      const point = (c, cls) => { if (work.dp && c === ones) cell(cls === "h" ? "" : ".", cls + " pt"); };
      grid.style.setProperty("--cols", work.dp ? `repeat(${ones + 1}, var(--cw)) 14px repeat(${work.dp}, var(--cw))` : `repeat(${n}, var(--cw))`);
      grid.dataset.wide = n > 4 ? "5" : n > 3 ? "4" : "";
      cell("", "h"); work.heads.forEach((h, c) => { cell(h, "h" + on(c)); point(c, "h"); });
      cell("", "");
      at.top.forEach((v, c) => {
        const e = cell("", "t" + on(c));
        if (at.was[c] !== null) { e.append(el("s", "", String(at.was[c])), el("em", "", String(v))); } else e.textContent = v;
        point(c, "t");
      });
      cell("−", "op");
      work.bot.forEach((v, c) => { cell(String(v), "b" + on(c)); point(c, "b"); });
      cell("", "");
      at.ans.forEach((v, c) => { cell(v === null ? "" : String(v), "a" + on(c) + (done === c && v !== null ? " new" : "")); point(c, "a"); });
      const ask = $("sumAsk");
      ask.className = note ? "note" : "";
      if (note) ask.textContent = note;
      else if (step) { ask.textContent = ""; ask.append(step.name + ": ", el("b", "", step.ask)); }
      else if (finished) ask.textContent = "Sum done!";
    },
    feedback(info) {
      if (info.tried) { info.tried.forEach((i) => chips[i].classList.add("bad")); return; }
      feedbackOn = true;
      chips.forEach((c, i) => {
        c.classList.remove("sel");
        if (info.q.options[i] === info.q.answer) c.classList.add("ok");
        else if (i === info.chosen) c.classList.add("bad");
      });
      if (info.ok) $("qcard").className = "good";
      else if (!info.hold) { $("qcard").className = "explain"; explainTo($("qtext"), info.q); }
    },
    // the last question of a match: the fourth official's moment
    added(text) {
      const a = $("added");
      $("addedText").textContent = text;
      show(a, false); void a.offsetWidth; show(a, true);
      clearTimeout(addedTimer);
      addedTimer = setTimeout(() => show(a, false), 2300);
      WR.sfx.added();
    },
    toast(text) {
      const t = $("toast");
      t.textContent = text;
      show(t, false); void t.offsetWidth; show(t, true);
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => show(t, false), 1400);
    },
    end(result) { showResult(result); },
  };

  // the right answer, and under it how to get there
  function explainTo(box, q) {
    WR.rich(box, q.explain);
    const how = WR.method(q);
    if (how) { const s = document.createElement("small"); s.className = "how"; WR.rich(s, how); box.append(s); }
  }
  const game = new WR.Game($("cv"), hooks);
  WR.game = game;

  // ----- in and out of a match -----
  function leave() {
    countTimers.forEach(clearTimeout);
    game.stop();
    game.paused = false;
    document.body.classList.remove("shooting", "defending", "passing", "playing");
    show($("hud"), false); show($("pause"), false); show($("count"), false);
  }
  function goHome() { leave(); S.go("home"); }

  function begin(packId, mode) {
    WR.sfx.unlock();
    current = { packId, mode };
    const play = !!(WR.PLAYS && WR.PLAYS[mode]);
    document.body.classList.toggle("shooting", play);
    document.body.classList.toggle("defending", mode === "defend");
    document.body.classList.toggle("passing", mode === "pass");
    show($("sum"), mode === "defend"); show($("meter"), play && mode !== "pass"); show($("marks"), play); show($("call"), false);
    S.only(null);
    document.body.classList.add("playing");
    show($("hud"), true);
    show($("lives"), mode === "endless");
    show($("progress"), mode !== "endless");
    show($("streak"), false);
    $("score").textContent = "0";
    $("lives").textContent = "⚽⚽⚽";
    $("progress").textContent = `0/${WR.packById(packId).race}  ⏱ 0:00.0`;
    $("qcard").className = "";
    $("qtext").textContent = WR.packById(packId).name;
    chips.forEach((c) => { c.textContent = ""; c.className = "chip"; });
    if (play) { game.start(packId, mode); hooks.power(1, 1000); } // line it up behind the countdown
    const num = $("countNum");
    show($("count"), true);
    countTimers.forEach(clearTimeout);
    countTimers = [];
    ["3", "2", "1", "GO!"].forEach((txt, i) => {
      countTimers.push(setTimeout(() => {
        num.textContent = txt;
        num.style.animation = "none"; void num.offsetWidth; num.style.animation = "";
        if (i < 3) WR.sfx.tick(); else WR.sfx.go();
      }, i * 500));
    });
    countTimers.push(setTimeout(() => { show($("count"), false); if (play) game.s && game.s.play.begin(); else game.start(packId, mode); }, 4 * 500 - 100));
  }

  // ----- full time -----
  function showResult(r) {
    const pack = WR.packById(r.packId), was = S.before(pack, r.mode);
    const rec = store.record(r), opened = G.settle();
    show($("hud"), false);
    document.body.classList.remove("playing");
    const got = S.result(r, rec, was, opened);
    WR.stage(WR.partyFor(got, rec.isRecord));
    if (rec.isRecord || got > was.stars) WR.sfx.record(); else WR.sfx.over();
    if (WR.MODES[r.mode].record === "score") WR.sfx.fulltime();
  }
  // He celebrates on the pitch behind the full time, promotion and celebration screens. No name sends him back.
  WR.stage = (name, again) => !!(game.r3 && game.r3.stage && game.r3.stage(name, again));
  WR.play = begin;
  // With a menu covering the pitch there is nothing to draw, so the game rests and the battery is spared.
  WR.quiet = () => !game.s && S.menuUp() && !document.querySelector(".scr.staged:not(.hidden)") && $("nameDlg").classList.contains("hidden");

  // ----- controls -----
  function pause(on) {
    if (!game.s) return;
    game.paused = on;
    show($("pause"), on);
    $("hud").classList.toggle("paused", on); // the question waits out of sight, so stopping the clock is no help
  }
  $("btnPause").addEventListener("click", () => pause(true));
  $("btnResume").addEventListener("click", () => pause(false));
  $("btnQuit").addEventListener("click", goHome);
  $("btnAgain").addEventListener("click", () => current && begin(current.packId, current.mode));
  $("btnHome").addEventListener("click", () => S.go("home"));
  $("btnLeft").addEventListener("pointerdown", (e) => { e.preventDefault(); game.move(-1); });
  $("btnRight").addEventListener("pointerdown", (e) => { e.preventDefault(); game.move(1); });
  $("btnDash").addEventListener("pointerdown", (e) => { e.preventDefault(); game.dash(); });
  // Tapping an answer moves to its lane. If it is the right answer he sprints straight to it.
  chips.forEach((c) => c.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    const lane = Number(c.dataset.lane), s = game.s;
    if (s && s.play) { s.play.answer(lane); return; }
    game.setLane(lane);
    if (s && s.gate && !s.gate.resolved && s.lane === lane && s.gate.q.options[lane] === s.gate.q.answer) game.dash();
  }));

  window.addEventListener("keydown", (e) => {
    if (e.target && e.target.tagName === "INPUT") return;
    const k = e.key, play = game.s && game.s.play;
    if (play && !game.paused) {
      if (play.key && play.key(k, e.repeat)) { e.preventDefault(); return; }
      if (k === "1" || k === "2" || k === "3") { play.answer(Number(k) - 1); return; }
      if (k === " " || k === "Enter") { play.skip(); e.preventDefault(); return; }
    }
    if (k === "ArrowLeft" || k === "a" || k === "A") game.move(-1);
    else if (k === "ArrowRight" || k === "d" || k === "D") game.move(1);
    else if (k === "ArrowUp" || k === " " || k === "w" || k === "W") { game.dash(); e.preventDefault(); }
    else if (k === "1" || k === "2" || k === "3") game.setLane(Number(k) - 1);
    else if (k === "Escape" || k === "p" || k === "P") pause(!game.paused);
  });

  // On the pitch: hold a thumb down and he follows it from lane to lane. A quick tap or swipe still works.
  let touch = null, pulling = null;
  const puller = (e) => { const p = game.s && game.s.play; return pulling === e.pointerId && p && p.down ? p : null; };
  const cv = $("cv");
  const follow = (x) => {
    const s = game.s;
    if (!s) return;
    // lanes are thirds of the screen; the edges are sticky so he does not flicker between two lanes
    const f = x / window.innerWidth, cur = s.lane, edge = 0.035;
    let lane = f < 1 / 3 ? 0 : f < 2 / 3 ? 1 : 2;
    if (lane !== cur && Math.abs(f - (Math.min(lane, cur) + 1) / 3) < edge && Math.abs(lane - cur) === 1) lane = cur;
    game.setLane(lane);
  };
  cv.addEventListener("pointerdown", (e) => {
    const run = game.s;
    if (run && run.play && run.play.down) { // pull back to pass
      if (pulling !== null) return;
      pulling = e.pointerId; try { cv.setPointerCapture(e.pointerId); } catch (err) {}
      run.play.down(e.clientX, e.clientY); return;
    }
    if (run && run.play) { run.play.skip(); return; }
    if (run && run.finished && game.r3 && game.r3.turn) { run.wait = Math.min(run.wait, 0.05); return; } // tap to skip the celebration
    touch = { x: e.clientX, y: e.clientY, done: false, drag: false, id: e.pointerId };
    try { cv.setPointerCapture(e.pointerId); } catch (err) {}
    const mine = touch;
    mine.timer = setTimeout(() => { if (touch === mine && !mine.done) { mine.drag = true; follow(mine.x); } }, 170);
  });
  cv.addEventListener("pointermove", (e) => {
    const pull = puller(e);
    if (pull) { pull.drag(e.clientX, e.clientY); return; }
    if (!touch || e.pointerId !== touch.id) return;
    const dx = e.clientX - touch.x, dy = e.clientY - touch.y;
    if (!touch.done && dy < -44 && Math.abs(dy) > Math.abs(dx) * 1.5) { game.dash(); touch.done = true; touch.drag = false; return; }
    if (touch.done) return;
    if (!touch.drag && Math.abs(dx) > 14 && Math.abs(dx) > Math.abs(dy)) touch.drag = true;
    if (touch.drag) follow(e.clientX);
  });
  cv.addEventListener("pointerup", (e) => {
    const pull = puller(e);
    if (pulling === e.pointerId) pulling = null;
    if (pull) { pull.up(); return; }
    if (touch) clearTimeout(touch.timer);
    if (touch && !touch.done && !touch.drag) {
      const third = e.clientX / window.innerWidth;
      if (third < 0.36) game.move(-1); else if (third > 0.64) game.move(1); else game.dash();
    }
    touch = null;
  });
  cv.addEventListener("pointercancel", (e) => {
    const pull = puller(e);
    if (pulling === e.pointerId) pulling = null;
    if (pull) pull.cancel();
    if (touch) clearTimeout(touch.timer); touch = null; });
  document.addEventListener("visibilitychange", () => { if (document.hidden && game.s) pause(true); });

  // ----- player setup: name, number, team and hair colour. Saved on this device. -----
  let draft = null, previewOn = false;
  const teamSel = $("teamInput");
  const pickTeam = el("option", "", "Pick a team"); // shown when the saved club is no longer in the league
  pickTeam.value = ""; pickTeam.disabled = pickTeam.hidden = true; teamSel.appendChild(pickTeam);
  WR.TEAMS.forEach((t) => { const o = el("option", "", t.name); o.value = t.id; teamSel.appendChild(o); });
  WR.HAIR.forEach(([label, col]) => {
    const b = el("button", "swatch");
    b.type = "button"; b.style.background = col; b.dataset.col = col; b.setAttribute("aria-label", label + " hair");
    b.addEventListener("click", () => { draft.hair = col; markHair(); });
    $("hairRow").appendChild(b);
  });
  const markHair = () => {
    document.querySelectorAll(".swatch").forEach((b) => b.classList.toggle("sel", b.dataset.col === draft.hair));
  };
  function previewLoop(ts) {
    if (!previewOn) return;
    requestAnimationFrame(previewLoop);
    const cv2 = $("preview"), c = cv2.getContext("2d"), kit = WR.teamById(draft.team);
    if (game.r3) { // nothing is drawn until the player has loaded
      game.hold = game.r3.preview(c, cv2.width, cv2.height, { name: draft.name, number: draft.number, hair: draft.hair, kit });
      return;
    }
    c.clearRect(0, 0, cv2.width, cv2.height);
    c.save(); c.scale(cv2.width / 320, cv2.height / 360);
    c.fillStyle = "rgba(0,0,0,0.25)"; c.beginPath(); c.ellipse(160, 338, 62, 13, 0, 0, 7); c.fill();
    game.drawBody(c, 160, 334, 108, ts / 115, 0, null, { name: draft.name, number: draft.number || "", hair: draft.hair, kit });
    c.restore();
  }
  // Girl or boy. The two are different models, so choosing the other one loads the game again with the setup
  // screen kept as it was.
  const markKind = () => document.querySelectorAll("#kindRow button").forEach((b) => { const on = b.dataset.kind === draft.kind; b.classList.toggle("sel", on); b.setAttribute("aria-pressed", on); });
  document.querySelectorAll("#kindRow button").forEach((b) => b.addEventListener("click", () => {
    if (draft.kind === b.dataset.kind) return;
    draft.kind = b.dataset.kind; markKind();
    store.data.draft = draft; store.save(); location.reload();
  }));
  const markYear = () => document.querySelectorAll("#yearRow button").forEach((b) => { const on = +b.dataset.year === draft.year; b.classList.toggle("sel", on); b.setAttribute("aria-pressed", on); });
  document.querySelectorAll("#yearRow button").forEach((b) => b.addEventListener("click", () => { draft.year = +b.dataset.year; markYear(); }));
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
  function askName() {
    draft = Object.assign({}, store.data.player, store.data.draft || {});
    // First player on this device: start from the nickname made on the Classmate home screen (still theirs to change).
    if (!store.data.player.ready && !draft.name) { const cm = classmatePlayer(); if (cm && cm.name) draft.name = cm.name.slice(0, 10); }
    markKind();
    // The school year is asked for here only when the Classmate home screen has not already been told it.
    if (!draft.year) draft.year = store.data.year;
    const cmYear = classmatePlayer();
    show($("yearRow"), !store.data.player.ready && !(cmYear && cmYear.year)); markYear();
    $("nameInput").value = draft.name || "";
    $("numInput").value = draft.number;
    teamSel.value = WR.TEAMS.some((t) => t.id === draft.team) ? draft.team : "";
    markHair();
    show($("btnNameBack"), !!store.data.player.ready);
    show($("nameDlg"), true);
    previewOn = true;
    requestAnimationFrame(previewLoop);
  }
  $("nameInput").addEventListener("input", () => { draft.name = $("nameInput").value.trim().slice(0, 10); });
  $("numInput").addEventListener("input", () => {
    const v = $("numInput").value.replace(/\D/g, "").slice(0, 2);
    $("numInput").value = v;
    draft.number = v === "" ? "" : Number(v);
  });
  teamSel.addEventListener("change", () => { draft.team = teamSel.value; });
  const closeName = () => {
    const tried = store.data.draft; delete store.data.draft; store.save();
    if (tried && WR.game.r3 && WR.game.r3.kind !== WR.kindNow()) { location.reload(); return; } // back to the saved footballer
    previewOn = false;
    game.hold = false;
    if (game.r3) { game.r3.endPreview(); game.r3.refreshLook(); }
    show($("nameDlg"), false);
  };
  $("btnNameBack").addEventListener("click", closeName);
  $("nameForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const p = store.data.player;
    p.name = draft.name || "Player 1";
    p.number = draft.number === "" || !draft.number ? 10 : draft.number;
    p.team = draft.team; p.hair = draft.hair; p.kind = draft.kind === "girl" ? "girl" : "boy"; if (!$("yearRow").classList.contains("hidden")) p.year = draft.year; p.ready = true;
    store.data.name = p.name;
    store.save();
    closeName();
    game.refreshBackdrop();
    WR.Art.refresh();
    S.go("home");
  });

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

  // ----- offline -----
  if ("serviceWorker" in navigator && /^https?:$/.test(location.protocol)) {
    navigator.serviceWorker.register("sw.js", { updateViaCache: "none" }).catch(() => {});
  }

  S.init({ setup: askName });
  if (store.data.draft) askName(); // a girl or boy was just chosen on the setup screen: carry on there
  WR.Art.refresh();
  S.title();
})();
