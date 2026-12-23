/* Wing Run: the runner itself. Draws the pitch and runs one game. */
(function () {
  const WR = (window.WR = window.WR || {});
  const D0 = 25; // how far ahead a gate appears at level 1
  const D1 = 19; // and at level 10: the gates come closer together as the level rises
  const K = 0.085; // perspective strength
  const SPRINT_TARGET = 20;
  const R = (a, b) => a + Math.random() * (b - a);

  class Game {
    constructor(canvas, hooks) {
      this.cv = canvas;
      this.ctx = canvas.getContext("2d");
      this.hooks = hooks; // { hud(state), question(q, state), feedback(info), end(result), toast(text) }
      this.s = null;
      this.scroll = 0;
      this.runT = 0;
      this.dust = [];
      this.last = 0;
      this.paused = false;
      this.resize();
      window.addEventListener("resize", () => this.resize());
      requestAnimationFrame((t) => this.frame(t));
    }

    resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = window.innerWidth, h = window.innerHeight;
      this.cv.width = Math.round(w * dpr);
      this.cv.height = Math.round(h * dpr);
      this.cv.style.width = w + "px";
      this.cv.style.height = h + "px";
      this.dpr = dpr;
      this.W = w;
      this.H = h;
      this.laneW = Math.min(w * 0.3, h * 0.24);
      this.horizon = h * (h > w ? 0.42 : 0.36);
      this.ground = h * 0.8;
      this.cx = w / 2;
      this.backdrop = this.makeBackdrop();
      if (this.hooks.layout) this.hooks.layout(this);
      if (this.r3) this.r3.resize();
    }

    // ----- game flow -----
    start(packId, mode) {
      if (this.r3 && this.r3.act) this.r3.act(null);
      const pack = WR.packById(packId);
      const Play = WR.PLAYS && WR.PLAYS[mode]; // modes away from the running lanes look after themselves
      this.s = {
        pack, mode, quiz: new WR.Quiz(pack, Play ? Play.span(pack) : mode === "sprint" ? pack.race - 1 : 20),
        level: 1,
        lives: 3, score: 0, correct: 0, wrong: 0, streak: 0, bestStreak: 0, runUp: 0,
        time: 0, penalty: 0, lane: 1, px: 1,
        gate: null, old: [], phase: "between", wait: 0.5,
        dash: false, dashAt: 0,
        particles: [], floats: [], hop: 0, shake: 0, flash: 0, flashCol: "255,60,60", stumble: 0,
        over: false, finished: false,
      };
      if (Play) this.s.play = new Play(this);
      this.paused = false;
      this.hooks.hud(this.s);
    }

    stop() { this.s = null; }

    nextQuestion() {
      const s = this.s;
      const q = s.quiz.next();
      const d0 = D0 - ((D0 - D1) * (s.level - 1)) / 9;
      s.gate = { d: d0, d0, q, resolved: false, chosen: -1, ok: false };
      s.dash = false;
      s.phase = "run";
      this.hooks.question(q, s);
    }

    setLane(l) {
      const s = this.s;
      if (!s || s.play || s.over || this.paused) return;
      l = Math.max(0, Math.min(2, l));
      if (l !== s.lane) { s.lane = l; WR.sfx.move(); this.hooks.hud(s); }
    }
    move(dir) { if (this.s) this.setLane(this.s.lane + dir); }
    dash() {
      const s = this.s;
      if (!s || s.play || s.over || this.paused || s.phase !== "run" || s.dash || !s.gate || s.gate.resolved) return;
      s.dash = true;
      s.dashAt = s.gate.d;
      WR.sfx.dash();
    }

    resolve() {
      const s = this.s, g = s.gate, q = g.q;
      g.resolved = true;
      g.chosen = s.lane;
      g.ok = q.options[s.lane] === q.answer;
      const saved = WR.store.pack(s.pack.id);
      let goalShot = null;
      let gx = this.cx + (s.lane - 1) * this.laneW;
      let gy = this.ground - this.laneW * 1.1;
      if (this.r3) { const p = this.r3.laneScreen(s.lane, 1.6); gx = p.x; gy = p.y; }
      if (g.ok) {
        s.correct++; s.streak++; s.runUp++;
        s.bestStreak = Math.max(s.bestStreak, s.streak);
        const speedBonus = s.dash ? Math.round((10 * s.dashAt) / g.d0) : 0;
        const mult = s.streak >= 10 ? 3 : s.streak >= 5 ? 2 : 1;
        const pts = (10 * s.level + speedBonus) * mult;
        s.score += pts;
        this.burst(gx, gy, 26, ["#ffd23f", "#ffffff", "#5ad1ff", "#7CFC9A"]);
        s.floats.push({ x: gx, y: gy, text: "+" + pts, t: 0, col: "#ffd23f" });
        s.flash = 0.25; s.flashCol = "120,255,160";
        WR.sfx.correct();
        if (s.streak === 5) this.hooks.toast("On fire! ×2");
        else if (s.streak === 10) this.hooks.toast("Unstoppable! ×3");
        if (s.mode === "sprint" && s.correct === s.pack.race - 1 && this.hooks.added) this.hooks.added("Last gate");
        const up = s.quiz.right(q, s.correct);
        s.level = s.quiz.level;
        if (up) {
          s.floats.push({ x: this.cx, y: this.horizon + 30, text: "LEVEL " + s.level, t: 0, col: "#ffffff", big: true });
          WR.sfx.level();
        }
        if (s.mode === "endless" && s.correct % 10 === 0) {
          s.score += 50;
          let msg = "GOAL! +50";
          if (s.correct % 20 === 0 && s.lives < 3) { s.lives++; msg = "GOAL! Extra life"; }
          const party = () => {
            this.hooks.toast(msg);
            this.burst(this.cx, this.horizon, 60, ["#ffffff", "#ffd23f", "#132257"]);
          };
          if (this.r3 && this.r3.acts) goalShot = party; // he scores it for real
          else { party(); WR.sfx.goal(); }
        }
        s.wait = 0.25;
        this.hooks.feedback({ ok: true, q, chosen: s.lane });
      } else {
        s.wrong++; s.streak = 0; s.runUp = 0;
        s.quiz.wrong(q);
        if (s.mode === "endless") s.lives--; else s.penalty += 3;
        s.shake = 0.45; s.flash = 0.5; s.flashCol = "255,60,60"; s.stumble = 1.2;
        WR.sfx.wrong();
        if (navigator.vibrate) navigator.vibrate(120);
        if (s.mode === "sprint") s.floats.push({ x: gx, y: gy, text: "+3 sec", t: 0, col: "#ff6b6b" });
        s.wait = 1.4;
        this.hooks.feedback({ ok: false, q, chosen: s.lane });
      }
      s.phase = "between";
      s.dash = false;
      if (s.mode === "endless" && s.lives <= 0) s.over = true;
      if (s.mode === "sprint" && s.correct >= s.pack.race) { s.over = true; s.finished = true; }
      // the motion-captured moves: a shot at goal and a celebration to finish, a slide for a wrong answer
      const r3 = this.r3 && this.r3.acts ? this.r3 : null;
      if (this.r3 && this.r3.react) { this.r3.react(g.ok ? "right" : "wrong"); if (g.ok && s.streak % 5 === 0) this.r3.react("wave"); }
      if (r3) {
        if (s.finished) {
          const best = saved.sprint.best, total = s.time + s.penalty;
          r3.act("kick", best === null || total < best ? "cheer" : "win", () => this.hooks.toast("GOAL!")); // his own celebration follows at full time
          s.slow = 0; s.wait = 4.5;
        } else if (s.over) { r3.act("trip"); s.slow = 0; s.wait = 2.2; }
        else if (goalShot) { r3.act("kick", null, goalShot); s.shoot = true; s.slow = 0; s.wait = 2.75; }
        else if (!g.ok) r3.act("tackle");
        else if (s.streak % 3 === 0) r3.act("jump");
      }
      this.hooks.hud(s);
    }

    finish(extra) {
      const s = this.s;
      const total = s.correct + s.wrong;
      const result = {
        packId: s.pack.id, mode: s.mode, score: s.score, correct: s.correct, wrong: s.wrong,
        accuracy: total ? Math.round((100 * s.correct) / total) : 0,
        bestStreak: s.bestStreak, time: Math.round((s.time + s.penalty) * 10) / 10,
        level: s.level, finished: s.finished, missed: s.quiz.missedRun, ...extra,
      };
      this.s = null;
      this.hooks.end(result);
    }

    burst(x, y, n, cols) {
      const s = this.s;
      for (let i = 0; i < n; i++) {
        const a = R(0, Math.PI * 2), v = R(80, 420);
        s.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 160, t: 0, life: R(0.5, 1.1), col: cols[i % cols.length], sz: R(3, 8), rot: R(0, 6) });
      }
    }

    // ----- loop -----
    frame(t) {
      const dt = Math.min(0.05, (t - this.last) / 1000 || 0);
      this.last = t;
      // held while the player setup screen draws its own picture; resting while a menu covers the pitch,
      // once enough has been drawn for the first match to start smoothly
      const rest = (this.warm || 0) > 90 && WR.quiet && WR.quiet();
      if (!this.hold && !rest) {
        if (!this.paused) this.update(dt);
        this.draw();
        if (this.r3 && this.r3.acts && this.r3.crowd) this.warm = (this.warm || 0) + 1;
      }
      requestAnimationFrame((n) => this.frame(n));
    }

    // How far up the pitch he has got: 0 at kick-off, 1 with the goal in range.
    upPitch() {
      const s = this.s;
      return s.mode === "sprint" ? Math.min(1, s.correct / s.pack.race) : s.shoot ? 1 : (s.correct % 10) / 10;
    }

    speed() {
      const s = this.s;
      if (!s) return this.r3 && this.r3.one ? 0 : 4.4;
      if (s.play) return s.play.speed ? s.play.speed() : 0;
      const [t0, tMin, tStep] = s.pack.travel;
      const travel = Math.max(tMin, t0 - s.correct * tStep);
      let v = D0 / travel;
      if (s.dash) v *= 3.4;
      if (s.stumble > 0.4) v *= 0.45;
      if (s.slow !== undefined) v *= Math.max(0, 1 - s.slow / 0.7); // pulls up to shoot
      return v;
    }

    update(dt) {
      const s = this.s;
      const v = this.speed();
      this.scroll += v * dt;
      const before = this.runT;
      this.runT += dt * (5.2 + v * 0.5);
      // a puff of grass each time a boot lands
      for (const side of [-1, 1]) {
        const off = side > 0 ? Math.PI : 0;
        if (Math.cos(before + off) > 0 && Math.cos(this.runT + off) <= 0) {
          const px = this.cx + ((s ? s.px : 1) - 1) * this.laneW + side * this.laneW * 0.09;
          for (let i = 0; i < 3; i++) this.dust.push({ x: px + R(-5, 5), y: this.ground - 2, vx: R(-25, 25), vy: R(-60, -20), t: 0, life: R(0.2, 0.4), sz: R(1.5, 3) });
        }
      }
      for (const d of this.dust) { d.t += dt; d.x += d.vx * dt; d.y += d.vy * dt + v * dt * 9; d.vy += 420 * dt; }
      this.dust = this.dust.filter((d) => d.t < d.life);
      if (!s) return;
      if (!s.over) s.time += dt;
      if (s.slow !== undefined) s.slow += dt;
      s.px += (s.lane - s.px) * Math.min(1, dt * 11);
      s.shake = Math.max(0, s.shake - dt);
      s.flash = Math.max(0, s.flash - dt);
      s.stumble = Math.max(0, s.stumble - dt);
      s.hop = Math.max(0, s.hop - dt);
      if (s.play) { s.play.update(dt); if (this.s !== s) return; }
      else if (s.gate) {
        s.gate.d -= v * dt;
        if (!s.gate.resolved && s.gate.d <= 0.5) this.resolve();
        if (s.gate.d < -5) s.gate = null;
      }
      if (!s.play && s.phase === "between") {
        s.wait -= dt;
        if (s.wait <= 0) {
          if (s.over) { this.finish(); return; }
          s.slow = undefined; s.shoot = false;
          if (s.gate) { s.old.push(s.gate); s.gate = null; }
          this.nextQuestion();
        }
      }
      for (const g of s.old) g.d -= v * dt;
      s.old = s.old.filter((g) => g.d > -5);
      for (const p of s.particles) { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 700 * dt; }
      s.particles = s.particles.filter((p) => p.t < p.life);
      for (const f of s.floats) f.t += dt;
      s.floats = s.floats.filter((f) => f.t < 1.1);
      if (s.mode === "sprint") this.hooks.hud(s);
    }

    // ----- drawing -----
    proj(xw, d) {
      const sc = 1 / (1 + Math.max(d, -0.9 / K + 0.01) * K);
      return { x: this.cx + xw * this.laneW * sc, y: this.horizon + (this.ground - this.horizon) * sc, sc };
    }

    refreshBackdrop() { this.backdrop = this.makeBackdrop(); if (this.r3) this.r3.refreshLook(); }

    // The stand behind the goal: curved glass roof, a row of floodlights and one huge single tier of fans.
    makeBackdrop(fw, fh) {
      const c = document.createElement("canvas");
      const w = fw || Math.max(1, Math.round(this.W)), h = fh || Math.max(1, Math.round(this.horizon + 2));
      c.width = w; c.height = h;
      const x = c.getContext("2d");
      const portrait = fw ? false : this.H > this.W;
      const yApex = h * (portrait ? 0.53 : 0.15);
      const yEdge = yApex + h * 0.085;
      const glassT = h * (portrait ? 0.075 : 0.11);
      const yLights = yApex + h * (portrait ? 0.165 : 0.25);
      const yStrip = yLights + h * 0.045;
      const stripH = Math.max(5, h * 0.03);
      const yCrowd = yStrip + stripH + 2;
      const yBoards = h - 14;
      // dusk sky
      const sky = x.createLinearGradient(0, 0, 0, yEdge);
      sky.addColorStop(0, "#03060d");
      sky.addColorStop(1, "#0d1a33");
      x.fillStyle = sky; x.fillRect(0, 0, w, h);
      const topArc = () => { x.moveTo(-20, yEdge); x.quadraticCurveTo(w / 2, 2 * yApex - yEdge, w + 20, yEdge); };
      const lowY = yEdge + h * 0.035;
      const lowArcBack = () => { x.lineTo(w + 20, lowY); x.quadraticCurveTo(w / 2, 2 * (yApex + glassT) - lowY, -20, lowY); };
      // dark underside of the roof
      x.fillStyle = "#0a1424";
      x.beginPath(); topArc(); x.lineTo(w + 20, yStrip); x.lineTo(-20, yStrip); x.closePath(); x.fill();
      // glass roof band
      x.save();
      x.beginPath(); topArc(); lowArcBack(); x.closePath();
      const glass = x.createLinearGradient(0, yApex, 0, yEdge + glassT);
      glass.addColorStop(0, "#3f6183"); glass.addColorStop(1, "#16283f");
      x.fillStyle = glass; x.fill();
      x.clip();
      // lattice: ribs fanning out from below, and rings following the curve
      x.strokeStyle = "rgba(10,25,45,0.75)"; x.lineWidth = 1.3;
      const fx = w / 2, fy = yApex + h * 1.5;
      const ribs = Math.max(16, Math.round(w / 34));
      for (let i = -ribs; i <= ribs; i++) {
        const a = (i / ribs) * 1.25;
        x.beginPath(); x.moveTo(fx, fy); x.lineTo(fx + Math.sin(a) * h * 4, fy - Math.cos(a) * h * 4); x.stroke();
      }
      x.lineWidth = 1;
      for (const k of [0.33, 0.66]) {
        const off = glassT * k;
        x.beginPath(); x.moveTo(-20, yEdge + h * 0.035 * k); x.quadraticCurveTo(w / 2, 2 * (yApex + off) - (yEdge + h * 0.035 * k), w + 20, yEdge + h * 0.035 * k); x.stroke();
      }
      x.restore();
      x.strokeStyle = "#0a1424"; x.lineWidth = 3; x.beginPath(); topArc(); x.stroke();
      // raised centre section with the golden cockerel on top
      const cw = Math.max(46, w * 0.07), ch = Math.max(7, h * 0.03);
      x.fillStyle = "#16263d";
      x.beginPath(); x.ellipse(w / 2, yApex + 1, cw / 2, ch, 0, Math.PI, 0); x.closePath(); x.fill();
      x.strokeStyle = "rgba(156,192,216,0.7)"; x.lineWidth = 1;
      for (let i = -3; i <= 3; i++) { x.beginPath(); x.moveTo(w / 2 + (i * cw) / 8, yApex + 1); x.lineTo(w / 2 + (i * cw) / 9, yApex - ch * Math.sqrt(1 - (i * i) / 16) + 1); x.stroke(); }
      if (WR.look().kit.id === "tottenham") {
      const k = Math.max(1.3, h / 190);
      x.save(); x.translate(w / 2, yApex - ch + 1); x.scale(k, k);
      x.fillStyle = "#e6b422"; x.strokeStyle = "#e6b422"; x.lineWidth = 1.4; x.lineCap = "round";
      x.beginPath(); x.arc(0, -3, 3, 0, 7); x.fill(); // ball
      x.beginPath(); x.moveTo(-1, -6); x.lineTo(-1.5, -10); x.moveTo(1.5, -6); x.lineTo(1, -10); x.stroke(); // legs
      x.beginPath(); x.ellipse(0, -12.5, 5, 3.4, -0.25, 0, 7); x.fill(); // body
      x.beginPath(); x.moveTo(3, -14); x.quadraticCurveTo(5.5, -18, 5, -21); x.lineTo(7.6, -20); x.lineTo(5.6, -19); x.quadraticCurveTo(6, -15, 4.5, -11.5); x.closePath(); x.fill(); // neck and head
      x.beginPath(); x.moveTo(-3.5, -13); x.quadraticCurveTo(-9, -15, -8, -21); x.quadraticCurveTo(-5.5, -17, -2, -15.5); x.closePath(); x.fill(); // tail
      x.restore();
      }
      // roof trusses and floodlights
      const n = Math.max(7, Math.round(w / 48));
      x.strokeStyle = "rgba(200,220,240,0.22)"; x.lineWidth = 1;
      for (let i = 0; i <= n; i++) {
        const lx = (w * (i + 0.5)) / (n + 1);
        x.beginPath(); x.moveTo(lx, yLights); x.lineTo(lx + (lx < w / 2 ? 9 : -9), yApex + glassT + 4); x.stroke();
      }
      for (let i = 0; i <= n; i++) {
        const lx = (w * (i + 0.5)) / (n + 1) + (Math.random() - 0.5) * 6;
        const big = Math.random() < 0.45;
        const r = (big ? 20 : 11) * Math.max(0.8, h / 300);
        const glow = x.createRadialGradient(lx, yLights, 0, lx, yLights, r);
        glow.addColorStop(0, "rgba(255,255,255,1)"); glow.addColorStop(0.18, "rgba(235,245,255,0.9)"); glow.addColorStop(1, "rgba(200,225,255,0)");
        x.fillStyle = glow; x.beginPath(); x.arc(lx, yLights, r, 0, 7); x.fill();
      }
      // glass strip under the roof
      x.fillStyle = "#223c57"; x.fillRect(0, yStrip, w, stripH);
      x.fillStyle = "rgba(10,20,36,0.8)";
      for (let px = 0; px < w; px += 13) x.fillRect(px, yStrip, 1.5, stripH);
      x.fillRect(0, yStrip, w, 1.5);
      // the wall of fans, holding up cards that spell a name
      const cH = Math.max(1, Math.round(yBoards - yCrowd));
      x.fillStyle = "#18244f"; x.fillRect(0, yCrowd, w, cH);
      const mask = document.createElement("canvas");
      mask.width = w; mask.height = cH;
      const mx = mask.getContext("2d");
      const look = WR.look();
      const word = (look.name || "WING RUN").toUpperCase().slice(0, 14);
      let fs = cH * (portrait ? 0.72 : 0.6);
      mx.font = `900 ${fs}px "Arial Black", Impact, system-ui, sans-serif`;
      const spaced = word.split("").join("\u200A");
      const tw = mx.measureText(spaced).width;
      if (tw > w * 0.86) { fs *= (w * 0.86) / tw; mx.font = `900 ${fs}px "Arial Black", Impact, system-ui, sans-serif`; }
      mx.textAlign = "center"; mx.textBaseline = "middle"; mx.fillStyle = "#000";
      mx.fillText(spaced, w / 2, cH * (portrait ? 0.52 : 0.6));
      const md = mx.getImageData(0, 0, w, cH).data;
      // fans wear the team's shirt colour; the name is picked out in a contrasting colour
      const base = look.kit.shirt, pale = WR.isLight(base);
      const second = look.kit.pattern === "stripes" ? look.kit.shirt2 : base;
      const light = pale ? [base, base, "#f2f5ff", "#dfe6f7", second] : [base, base, base, base, second === "#ffffff" ? base : second];
      const ink = pale ? (look.kit.num === base ? "#132257" : look.kit.num) : "#ffffff";
      const dark = pale ? [ink, ink, "#1c2f6e"] : ["#ffffff", "#f2f5ff", "#e6ebf7"];
      const step = cH < 80 ? 3 : 4;
      for (let row = 0, y = 1; y < cH - 1; y += step, row++) {
        for (let px = row % 2 ? step / 2 : 0; px < w; px += step) {
          const inWord = md[(Math.min(cH - 1, Math.round(y)) * w + Math.min(w - 1, Math.round(px))) * 4 + 3] > 120;
          const r = Math.random();
          let col;
          if (inWord) col = r < 0.93 ? dark[Math.floor(Math.random() * 3)] : "#e9eefc";
          else col = r < 0.88 ? light[Math.floor(Math.random() * 5)] : r < 0.95 ? "#18244f" : "#d9a679";
          x.fillStyle = col;
          x.fillRect(px + Math.random() * 0.8, yCrowd + y + Math.random() * 0.8, step - 1.1, step - 1.1);
        }
      }
      // aisles running down the tier
      x.fillStyle = "rgba(15,25,60,0.55)";
      const aisles = Math.max(4, Math.round(w / 170));
      for (let i = 1; i < aisles; i++) x.fillRect((w * i) / aisles - 1, yCrowd, 2, cH);
      const shade = x.createLinearGradient(0, yCrowd, 0, yCrowd + cH);
      shade.addColorStop(0, "rgba(8,16,40,0.45)"); shade.addColorStop(0.35, "rgba(8,16,40,0)");
      x.fillStyle = shade; x.fillRect(0, yCrowd, w, cH);
      // advertising boards
      x.fillStyle = pale ? ink : base; x.fillRect(0, yBoards, w, 14);
      x.fillStyle = "#ffffff";
      x.font = "bold 9px system-ui, sans-serif"; x.textBaseline = "middle"; x.textAlign = "left";
      for (let px = 8; px < w; px += 120) x.fillText("WING RUN  ★  COME ON!", px, h - 7);
      return c;
    }

    draw() {
      const c = this.ctx, s = this.s, W = this.W, H = this.H;
      c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      c.save();
      if (this.r3) {
        // the 3D view draws the world; this layer only adds confetti, score pop-ups and flashes
        this.r3.render();
        c.clearRect(0, 0, W, H);
      } else if (s && s.play && s.play.overlay) c.clearRect(0, 0, W, H);
      else {
        if (s && s.shake > 0) c.translate(R(-1, 1) * s.shake * 22, R(-1, 1) * s.shake * 14);
        c.drawImage(this.backdrop, 0, 0);
        this.drawPitch(c);
        const gates = s ? s.old.concat(s.gate ? [s.gate] : []) : [];
        for (const g of gates) if (g.d > 0.2) this.drawGate(c, g);
        this.drawPlayer(c);
        for (const g of gates) if (g.d <= 0.2) this.drawGate(c, g);
      }
      if (s && s.play && s.play.overlay) s.play.overlay(c);
      if (s) {
        for (const p of s.particles) {
          c.globalAlpha = Math.max(0, 1 - p.t / p.life);
          c.fillStyle = p.col;
          c.save(); c.translate(p.x, p.y); c.rotate(p.rot + p.t * 6);
          c.fillRect(-p.sz / 2, -p.sz / 2, p.sz, p.sz * 0.6); c.restore();
        }
        c.globalAlpha = 1;
        c.textAlign = "center"; c.textBaseline = "middle";
        for (const f of s.floats) {
          c.globalAlpha = Math.max(0, 1 - f.t / 1.1);
          c.font = `900 ${f.big ? this.laneW * 0.34 : this.laneW * 0.26}px system-ui, sans-serif`;
          c.lineWidth = 5; c.strokeStyle = "rgba(7,18,56,0.85)";
          c.strokeText(f.text, f.x, f.y - f.t * 70);
          c.fillStyle = f.col; c.fillText(f.text, f.x, f.y - f.t * 70);
        }
        c.globalAlpha = 1;
      }
      c.restore();
      if (s && s.flash > 0) {
        c.fillStyle = `rgba(${s.flashCol},${Math.min(0.35, s.flash * 0.7)})`;
        c.fillRect(0, 0, W, H);
      }
      if (s && s.dash) { // speed lines
        c.strokeStyle = "rgba(255,255,255,0.35)"; c.lineWidth = 2;
        for (let i = 0; i < 14; i++) {
          const x = R(0, W), y = R(this.horizon, H), l = R(20, 70);
          const dx = (x - this.cx) / W;
          c.beginPath(); c.moveTo(x, y); c.lineTo(x + dx * l, y + l); c.stroke();
        }
      }
    }

    drawPitch(c) {
      const W = this.W, H = this.H;
      c.fillStyle = "#1f7a3a"; c.fillRect(0, this.horizon, W, H - this.horizon);
      // mown stripes that scroll towards the player
      const band = 5, far = 60;
      const off = this.scroll % (band * 2);
      for (let d = -8 - off; d < far; d += band) {
        const idx = Math.round((d + off) / band);
        const a = this.proj(0, Math.max(d, -8)), b = this.proj(0, Math.min(d + band, far));
        if (a.y <= b.y) continue;
        c.fillStyle = idx % 2 === 0 ? "#2f9e4f" : "#278a44";
        c.fillRect(0, b.y, W, a.y - b.y + 1);
      }
      // darker grass outside the touchlines
      const e = 1.62;
      const n1 = this.proj(-e, -8), f1 = this.proj(-e, far), n2 = this.proj(e, -8), f2 = this.proj(e, far);
      c.fillStyle = "rgba(6,40,20,0.55)";
      c.beginPath(); c.moveTo(0, f1.y); c.lineTo(f1.x, f1.y); c.lineTo(n1.x, n1.y); c.lineTo(0, n1.y); c.closePath(); c.fill();
      c.beginPath(); c.moveTo(W, f2.y); c.lineTo(f2.x, f2.y); c.lineTo(n2.x, n2.y); c.lineTo(W, n2.y); c.closePath(); c.fill();
      // touchlines and lane lines
      c.lineCap = "round";
      for (const [xw, wide, alpha] of [[-e, 5, 0.95], [e, 5, 0.95], [-0.5, 2, 0.28], [0.5, 2, 0.28]]) {
        const n = this.proj(xw, -8), f = this.proj(xw, far);
        c.strokeStyle = `rgba(255,255,255,${alpha})`; c.lineWidth = wide;
        c.beginPath(); c.moveTo(f.x, f.y); c.lineTo(n.x, n.y); c.stroke();
      }
      // floodlit turf: haze towards the far end, darker corners near the camera
      const hz = c.createLinearGradient(0, this.horizon, 0, this.horizon + (H - this.horizon) * 0.45);
      hz.addColorStop(0, "rgba(190,235,215,0.30)"); hz.addColorStop(1, "rgba(190,235,215,0)");
      c.fillStyle = hz; c.fillRect(0, this.horizon, W, (H - this.horizon) * 0.45);
      const vg = c.createRadialGradient(this.cx, this.ground - this.laneW * 0.4, this.laneW * 1.2, this.cx, this.ground, Math.max(W, H) * 0.8);
      vg.addColorStop(0, "rgba(0,0,0,0)"); vg.addColorStop(1, "rgba(0,12,6,0.42)");
      c.fillStyle = vg; c.fillRect(0, this.horizon, W, H - this.horizon);
      // goal at the far end
      const g = this.proj(0, far), gw = this.laneW * g.sc * 2.4, gh = gw * 0.42;
      c.strokeStyle = "#ffffff"; c.lineWidth = 2;
      c.strokeRect(g.x - gw / 2, g.y - gh, gw, gh);
      c.strokeStyle = "rgba(255,255,255,0.35)"; c.lineWidth = 1;
      for (let i = 1; i < 6; i++) { c.beginPath(); c.moveTo(g.x - gw / 2 + (gw * i) / 6, g.y - gh); c.lineTo(g.x - gw / 2 + (gw * i) / 6, g.y); c.stroke(); }
    }

    drawGate(c, g) {
      const s = this.s;
      const fade = g.d < 0 ? Math.max(0, 1 + g.d / 3) : Math.min(1, ((g.d0 || D0) + 2 - g.d) / 4);
      for (let i = 0; i < 3; i++) {
        const p = this.proj(i - 1, g.d);
        const u = this.laneW * p.sc;
        const w = u * 0.88, postH = u * 1.5, bh = u * 0.52;
        const isAns = g.q.options[i] === g.q.answer;
        if (g.resolved && g.ok && i === g.chosen) continue; // burst through it
        c.globalAlpha = fade * 0.28; c.fillStyle = "#000000";
        c.beginPath(); c.ellipse(p.x, p.y + u * 0.05, w * 0.56, u * 0.07, 0, 0, 7); c.fill();
        c.globalAlpha = fade;
        // posts
        c.strokeStyle = "#e8ecff"; c.lineWidth = Math.max(1.5, u * 0.05);
        c.beginPath();
        c.moveTo(p.x - w / 2, p.y); c.lineTo(p.x - w / 2, p.y - postH);
        c.moveTo(p.x + w / 2, p.y); c.lineTo(p.x + w / 2, p.y - postH);
        c.stroke();
        // banner
        let fill = "#132257", edge = "#ffffff";
        if (g.resolved && isAns) { fill = "#17a34a"; edge = "#baffd0"; }
        else if (g.resolved && i === g.chosen) { fill = "#d92d2d"; edge = "#ffc9c9"; }
        else if (s && !g.resolved && i === s.lane) { edge = "#ffd23f"; }
        const bx = p.x - w / 2, by = p.y - postH;
        c.fillStyle = fill; c.strokeStyle = edge; c.lineWidth = Math.max(1.5, u * 0.045);
        this.rr(c, bx, by, w, bh, bh * 0.22); c.fill(); c.stroke();
        // answer
        const text = String(g.q.options[i]);
        c.fillStyle = "#ffffff";
        WR.fillAnswer(c, text, p.x, by + bh * 0.53, bh * 0.66, w * 0.84, bh * 0.92);
      }
      c.globalAlpha = 1;
    }

    rr(c, x, y, w, h, r) {
      c.beginPath();
      c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
      c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
    }

    // ----- the player: a 3D skeleton seen from behind, drawn as shaded limbs -----
    shade(hex, amt) {
      const key = hex + amt;
      const cache = (this._shade = this._shade || {});
      if (cache[key]) return cache[key];
      const n = parseInt(hex.slice(1), 16);
      const t = amt < 0 ? 0 : 255, k = Math.abs(amt);
      const ch = (v) => Math.round(v + (t - v) * k);
      return (cache[key] = `rgb(${ch((n >> 16) & 255)},${ch((n >> 8) & 255)},${ch(n & 255)})`);
    }

    // A rounded, tapered limb between two projected joints, shaded like a cylinder.
    cap(c, a, b, ra, rb, col) {
      const ang = Math.atan2(b.y - a.y, b.x - a.x);
      const nx = -Math.sin(ang), ny = Math.cos(ang), r = Math.max(ra, rb);
      const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      const g = c.createLinearGradient(mx - nx * r, my - ny * r, mx + nx * r, my + ny * r);
      const lit = nx < 0 ? 1 : -1; // light comes from the upper left
      g.addColorStop(0, this.shade(col, lit > 0 ? -0.12 : -0.36));
      g.addColorStop(0.5 - lit * 0.18, this.shade(col, 0.1));
      g.addColorStop(1, this.shade(col, lit > 0 ? -0.36 : -0.12));
      c.fillStyle = g;
      c.beginPath();
      c.arc(a.x, a.y, ra, ang + Math.PI / 2, ang + Math.PI * 1.5);
      c.arc(b.x, b.y, rb, ang - Math.PI / 2, ang + Math.PI / 2);
      c.closePath(); c.fill();
    }

    ball3d(c, bx, by, R, roll) {
      const g = c.createRadialGradient(bx - R * 0.35, by - R * 0.4, R * 0.1, bx, by, R);
      g.addColorStop(0, "#ffffff"); g.addColorStop(0.6, "#e9e9ee"); g.addColorStop(1, "#9a9cab");
      c.fillStyle = g; c.beginPath(); c.arc(bx, by, R, 0, 7); c.fill();
      c.save(); c.beginPath(); c.arc(bx, by, R, 0, 7); c.clip();
      const cr = Math.cos(roll), sr = Math.sin(roll), f = 0.8507, h = 0.5257;
      const pts = [[0, h, f], [0, -h, f], [0, h, -f], [0, -h, -f], [h, f, 0], [-h, f, 0], [h, -f, 0], [-h, -f, 0], [f, 0, h], [-f, 0, h], [f, 0, -h], [-f, 0, -h]];
      c.fillStyle = "#1c1c22";
      for (const [X, Y, Z] of pts) {
        const y2 = Y * cr - Z * sr, z2 = Y * sr + Z * cr; // rolling forward
        if (z2 > 0.1) continue; // far side of the ball
        const face = -z2;
        c.beginPath(); c.ellipse(bx + X * R, by - y2 * R, R * 0.3 * (0.35 + 0.65 * face), R * 0.3 * (0.35 + 0.65 * face), 0, 0, 7); c.fill();
      }
      c.restore();
    }

    drawPlayer(c) {
      const s = this.s;
      const u = this.laneW * 0.42, S = u * 2.75;
      const x = this.cx + ((s ? s.px : 1) - 1) * this.laneW;
      const y = this.ground;
      const t = this.runT;
      for (const d of this.dust) {
        c.globalAlpha = Math.max(0, 1 - d.t / d.life) * 0.7;
        c.fillStyle = "#6fd085";
        c.fillRect(d.x, d.y, d.sz, d.sz * 0.6);
      }
      c.globalAlpha = 1;
      // soft shadow under the player
      const sg = c.createRadialGradient(x, y + S * 0.01, 0, x, y + S * 0.01, S * 0.3);
      sg.addColorStop(0, "rgba(0,0,0,0.42)"); sg.addColorStop(1, "rgba(0,0,0,0)");
      c.save(); c.translate(x, y + S * 0.01); c.scale(1, 0.3); c.translate(-x, -(y + S * 0.01));
      c.fillStyle = sg; c.beginPath(); c.arc(x, y + S * 0.01, S * 0.3, 0, 7); c.fill(); c.restore();
      // the ball rolls just ahead, nudged on with each stride
      const bz = 0.66 + 0.08 * Math.sin(2 * t + 0.6), bxw = 0.022 * Math.sin(t);
      const bp = this.p3(bxw, 0.075, bz), bR = 0.075 * S * bp.p;
      const gp = this.p3(bxw, 0, bz);
      c.fillStyle = "rgba(0,0,0,0.3)"; c.beginPath(); c.ellipse(x + gp.x, y + gp.y, bR * 1.05, bR * 0.3, 0, 0, 7); c.fill();
      this.ball3d(c, x + bp.x, y + bp.y, bR, t * 2.4);
      const blink = s && s.stumble > 0 && Math.floor(s.stumble * 12) % 2 === 0;
      if (s && s.dash) { c.globalAlpha = 0.16; this.drawBody(c, x, y + S * 0.07, u, t - 0.3, 0, s, WR.look()); }
      c.globalAlpha = blink ? 0.45 : 1;
      this.drawBody(c, x, y, u, t, 0, s, WR.look());
      c.globalAlpha = 1;
    }

    // Camera sits behind and a little above. X is right, Y is up, Z is forward (away from us).
    p3(X, Y, Z) {
      const ct = 0.966, st = 0.259, S = this.laneW * 0.42 * 2.75;
      const d = Z * ct - Y * st, p = 1 / (1 + d * 0.12);
      return { x: X * S * p, y: -(Y * ct + Z * st) * S * p, d, p };
    }

    drawBody(c, x, y, u, t, hop, s, look) {
      const kit = look.kit, S = u * 2.75;
      const SKIN = "#dfa87f", BOOT = "#15151a";
      const sleeveCol = kit.pattern === "sleeves" ? kit.shirt2 : kit.shirt;
      const dash = s && s.dash ? 1 : 0;
      const ct = 0.966, st = 0.259;
      const P = (v) => { const d = v[2] * ct - v[1] * st, p = 1 / (1 + d * 0.12); return { x: v[0] * S * p, y: -(v[1] * ct + v[2] * st) * S * p, d, p }; };
      const add = (a, b, k) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
      const mix = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
      // ---- pose ----
      const lean = 0.17 + dash * 0.13;
      const yawP = 0.11 * Math.sin(t), yawS = -0.17 * Math.sin(t);
      const legs = [-1, 1].map((side) => {
        const ph = t + (side > 0 ? Math.PI : 0);
        const h = 0.12 + (0.6 + dash * 0.1) * Math.sin(ph); // thigh swings forward and back
        const kf = 0.5 + 0.5 * Math.cos(ph + 0.25);
        const k = 0.28 + (1.5 + dash * 0.15) * kf * kf; // knee folds as the leg comes through
        const sA = h - k;
        const hip = [side * 0.085 * Math.cos(yawP), 0, -side * 0.085 * Math.sin(yawP)];
        const knee = add(hip, [side * 0.006, -Math.cos(h), Math.sin(h)], 0.245);
        const ankle = add(knee, [-side * 0.02, -Math.cos(sA), Math.sin(sA)], 0.245);
        const fa = sA + Math.PI / 2 - 0.1 - 0.55 * kf;
        const toe = add(ankle, [0, -Math.cos(fa), Math.sin(fa)], 0.1);
        return { side, hip, knee, ankle, toe, sin: Math.sin(ph) };
      });
      let low = 0;
      for (const L of legs) low = Math.min(low, L.ankle[1] - 0.034, L.toe[1] - 0.026);
      const pelvisY = Math.max(-low, 0.462) + 0.006 * Math.cos(2 * t);
      const C = [0.012 * Math.sin(t), pelvisY, 0];
      for (const L of legs) for (const k of ["hip", "knee", "ankle", "toe"]) L[k] = add(L[k], C, 1);
      const sp = [0, Math.cos(lean), Math.sin(lean)];
      const waist = add(C, sp, 0.075), chest = add(C, sp, 0.3), neck = add(C, sp, 0.335), head = add(add(C, sp, 0.44), [0, 0.012, 0.012], 1);
      const arms = [-1, 1].map((side) => {
        const L = legs.find((l) => l.side === side);
        const sa = -0.1 - (0.8 + dash * 0.15) * L.sin; // opposite to the same-side leg
        const el = 1.45 + 0.3 * sa;
        const sh = add(chest, [side * 0.15 * Math.cos(yawS), -0.012, -side * 0.15 * Math.sin(yawS)], 1);
        const elb = add(sh, [side * 0.14, -Math.cos(sa), Math.sin(sa)], 0.165);
        const f2 = sa + el;
        const hand = add(elb, [-side * 0.3, -Math.cos(f2), Math.sin(f2)], 0.15);
        return { side, sh, elb, hand };
      });
      // ---- build the draw list, far parts first ----
      const items = [];
      const seg = (a, b, ra, rb, col, bias) => {
        const A = P(a), B = P(b);
        items.push({ d: (A.d + B.d) / 2 + (bias || 0), fn: () => this.cap(c, A, B, ra * S * A.p, rb * S * B.p, col) });
      };
      const trimOn = (base) => (kit.trim === base ? (WR.isLight(base) ? "#b9c0d2" : "#ffffff") : kit.trim);
      for (const L of legs) {
        const hem = mix(L.hip, L.knee, 0.5);
        seg(hem, L.knee, 0.05, 0.041, SKIN);
        seg(L.hip, hem, 0.066, 0.06, kit.shorts);
        const sockTop = mix(L.knee, L.ankle, 0.2), band = mix(L.knee, L.ankle, 0.27);
        seg(L.knee, sockTop, 0.041, 0.04, SKIN);
        seg(sockTop, band, 0.042, 0.041, trimOn(kit.socks));
        seg(band, L.ankle, 0.042, 0.03, kit.socks);
        seg(L.ankle, L.toe, 0.035, 0.027, BOOT, -0.001);
        seg(add(L.ankle, [0, -0.012, -0.012], 1), add(L.ankle, [0, -0.014, -0.02], 1), 0.03, 0.028, BOOT);
        seg(mix(L.ankle, L.toe, 0.45), mix(L.ankle, L.toe, 0.6), 0.0325, 0.031, "#f4d03f", -0.002);
      }
      seg(legs[0].hip, legs[1].hip, 0.079, 0.079, kit.shorts, 0.001);
      for (const A of arms) {
        const cuff = mix(A.sh, A.elb, 0.52), cuff2 = mix(A.sh, A.elb, 0.6);
        seg(A.sh, cuff, 0.048, 0.042, sleeveCol);
        seg(cuff, cuff2, 0.042, 0.041, trimOn(sleeveCol));
        seg(cuff2, A.elb, 0.036, 0.033, SKIN);
        seg(A.elb, A.hand, 0.034, 0.027, SKIN);
        seg(A.hand, add(A.hand, [0, -0.012, 0.008], 1), 0.031, 0.029, SKIN, -0.001);
      }
      seg(neck, head, 0.036, 0.036, SKIN);
      // shirt
      const SL = P(arms[0].sh), SR = P(arms[1].sh), N = P(neck), Wc = P(waist), Ch = P(chest);
      const wy = Math.sin(yawP) * 0.02;
      const WL = P(add(waist, [-0.108, 0, wy], 1)), WR_ = P(add(waist, [0.108, 0, -wy], 1));
      items.push({ d: (Ch.d + Wc.d) / 2, fn: () => {
        const k = S * Ch.p;
        c.beginPath();
        c.moveTo(SL.x - 0.028 * k, SL.y + 0.02 * k);
        c.quadraticCurveTo(SL.x - 0.01 * k, SL.y - 0.05 * k, N.x - 0.04 * k, N.y - 0.004 * k);
        c.lineTo(N.x + 0.04 * k, N.y - 0.004 * k);
        c.quadraticCurveTo(SR.x + 0.01 * k, SR.y - 0.05 * k, SR.x + 0.028 * k, SR.y + 0.02 * k);
        c.quadraticCurveTo(SR.x - 0.012 * k, SR.y + 0.12 * k, WR_.x + 0.004 * k, WR_.y);
        c.quadraticCurveTo(Wc.x, Wc.y + 0.045 * k, WL.x - 0.004 * k, WL.y);
        c.quadraticCurveTo(SL.x + 0.012 * k, SL.y + 0.12 * k, SL.x - 0.028 * k, SL.y + 0.02 * k);
        c.closePath();
        c.fillStyle = kit.shirt; c.fill();
        c.save(); c.clip();
        const midX = (SL.x + SR.x) / 2, top = N.y - 0.06 * k, bot = Wc.y + 0.06 * k;
        if (kit.pattern === "stripes") {
          c.fillStyle = kit.shirt2;
          for (let i = -3; i <= 3; i += 2) c.fillRect(midX + (i * 0.052 - 0.026) * k, top, 0.052 * k, bot - top);
        }
        // rounded back: lit from the upper left, darker down the sides and under the arms
        const g = c.createLinearGradient(SL.x - 0.03 * k, 0, SR.x + 0.03 * k, 0);
        g.addColorStop(0, "rgba(10,15,45,0.16)"); g.addColorStop(0.3, "rgba(255,255,255,0.10)"); g.addColorStop(0.62, "rgba(10,15,45,0.02)"); g.addColorStop(1, "rgba(10,15,45,0.36)");
        c.fillStyle = g; c.fillRect(SL.x - 0.1 * k, top, SR.x - SL.x + 0.2 * k, bot - top);
        const g2 = c.createLinearGradient(0, top, 0, bot);
        g2.addColorStop(0, "rgba(255,255,255,0.08)"); g2.addColorStop(0.55, "rgba(10,15,45,0)"); g2.addColorStop(1, "rgba(10,15,45,0.22)");
        c.fillStyle = g2; c.fillRect(SL.x - 0.1 * k, top, SR.x - SL.x + 0.2 * k, bot - top);
        // spine and shoulder-blade creases that move with the twist
        c.strokeStyle = "rgba(10,15,45,0.10)"; c.lineWidth = 0.008 * k; c.lineCap = "round";
        c.beginPath(); c.moveTo(N.x, N.y + 0.05 * k); c.quadraticCurveTo(midX + Math.sin(t) * 0.01 * k, (N.y + Wc.y) / 2, Wc.x, Wc.y - 0.01 * k); c.stroke();
        c.restore();
        // collar
        c.strokeStyle = kit.trim === kit.shirt ? "rgba(10,20,50,0.4)" : kit.trim; c.lineWidth = 0.014 * k;
        c.beginPath(); c.arc(N.x, N.y - 0.012 * k, 0.04 * k, 0.2, Math.PI - 0.2); c.stroke();
        // name and number follow the shoulders
        c.save();
        c.translate(midX, (SL.y + SR.y) / 2);
        c.rotate(Math.atan2(SR.y - SL.y, SR.x - SL.x));
        const wide = Math.hypot(SR.x - SL.x, SR.y - SL.y) / (0.3 * k);
        c.scale(Math.min(1, wide), 1);
        c.fillStyle = kit.num; c.textAlign = "center"; c.textBaseline = "middle"; c.lineJoin = "round";
        c.strokeStyle = WR.isLight(kit.num) ? "#111111" : "#ffffff";
        const outline = kit.pattern === "stripes";
        const nm = ((look.name || "") + "").toUpperCase().slice(0, 10);
        if (nm) {
          const fs = 0.046 * k;
          c.font = `800 ${fs}px system-ui, sans-serif`;
          const tw = c.measureText(nm).width;
          if (tw > 0.2 * k) c.font = `800 ${(fs * 0.2 * k) / tw}px system-ui, sans-serif`;
          if (outline) { c.lineWidth = 0.012 * k; c.strokeText(nm, 0, 0.052 * k); }
          c.fillText(nm, 0, 0.052 * k);
        }
        c.font = `900 ${0.118 * k}px system-ui, sans-serif`;
        if (outline) { c.lineWidth = 0.018 * k; c.strokeText(String(look.number), 0, 0.135 * k); }
        c.fillText(String(look.number), 0, 0.135 * k);
        c.restore();
      } });
      // head, seen from behind
      const H = P(head);
      items.push({ d: H.d - 0.01, fn: () => {
        const r = 0.08 * S * H.p, hx = H.x - Math.sin(t) * 0.004 * S, hy = H.y;
        c.fillStyle = this.shade(SKIN, -0.12);
        c.beginPath(); c.ellipse(hx - r * 0.98, hy + r * 0.12, r * 0.16, r * 0.24, 0, 0, 7); c.ellipse(hx + r * 0.98, hy + r * 0.12, r * 0.16, r * 0.24, 0, 0, 7); c.fill();
        const g = c.createRadialGradient(hx - r * 0.3, hy - r * 0.3, r * 0.1, hx, hy, r);
        g.addColorStop(0, this.shade(SKIN, 0.1)); g.addColorStop(1, this.shade(SKIN, -0.22));
        c.fillStyle = g; c.beginPath(); c.ellipse(hx, hy, r * 0.96, r * 1.04, 0, 0, 7); c.fill();
        const hg = c.createRadialGradient(hx - r * 0.35, hy - r * 0.55, r * 0.05, hx, hy - r * 0.1, r * 1.15);
        hg.addColorStop(0, this.shade(look.hair, 0.28)); hg.addColorStop(0.5, look.hair); hg.addColorStop(1, this.shade(look.hair, -0.4));
        c.fillStyle = hg;
        c.beginPath();
        c.moveTo(hx - r * 1.0, hy + r * 0.2);
        c.bezierCurveTo(hx - r * 1.12, hy - r * 0.9, hx - r * 0.5, hy - r * 1.22, hx, hy - r * 1.18);
        c.bezierCurveTo(hx + r * 0.5, hy - r * 1.22, hx + r * 1.12, hy - r * 0.9, hx + r * 1.0, hy + r * 0.2);
        c.bezierCurveTo(hx + r * 0.85, hy + r * 0.5, hx + r * 0.3, hy + r * 0.5, hx, hy + r * 0.42);
        c.bezierCurveTo(hx - r * 0.3, hy + r * 0.5, hx - r * 0.85, hy + r * 0.5, hx - r * 1.0, hy + r * 0.2);
        c.closePath(); c.fill();
        // a few strands that lift with each stride
        const lift = Math.sin(2 * t - 1.2) * r * 0.05;
        c.globalAlpha *= 0.35; c.strokeStyle = this.shade(look.hair, -0.3); c.lineWidth = r * 0.05; c.lineCap = "round";
        for (const o of [-0.5, -0.15, 0.2, 0.55]) {
          c.beginPath(); c.moveTo(hx + o * r, hy - r * 0.95 - lift); c.quadraticCurveTo(hx + o * r * 1.15, hy - r * 0.3, hx + o * r * 0.9, hy + r * 0.3); c.stroke();
        }
        c.globalAlpha /= 0.35;
      } });
      items.sort((a, b) => b.d - a.d);
      c.save();
      const roll = (s ? (s.lane - s.px) * 0.22 : 0) + (s && s.stumble > 0.6 ? Math.sin(s.stumble * 20) * 0.12 : 0);
      c.translate(x, y); c.rotate(roll);
      for (const it of items) it.fn();
      c.restore();
    }
  }

  WR.Game = Game;
  WR.SPRINT_TARGET = SPRINT_TARGET;
})();
