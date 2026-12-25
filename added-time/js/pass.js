/* Wing Run: Through Ball. The rules only; js/pass3d.js shows the pitch from above and js/pitch3d.js the finish.
   He pulls back like a catapult and lets go, and the ball stops at a point on a number line. There is no clock:
   the closer the ball is to the right number, the better the chance and the more points. */
(function () {
  const WR = (window.WR = window.WR || {});
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const STRIKE = 0.34; // seconds from letting go to his boot meeting the ball
  // How far off a pass may be, as a share of the line: perfect puts his teammate through, reach is as far as he can stretch.
  // With fewer marks to go by, he is allowed a little more.
  const PERFECT = { all: 0.02, some: 0.02, ticks: 0.025, half: 0.035, ends: 0.04 }, REACH = { all: 0.06, some: 0.06, ticks: 0.07, half: 0.09, ends: 0.1 };

  class Pass extends WR.KickPlay {
    constructor(game) {
      super(game, game.s.pack.passes);
      this.view = "pass";
      this.goals = 0; this.exact = 0;
      this.u = 0; // where the ball would stop, 0 to 1 along the line
      this.hold = null;
      this.pass = null;
      this.next();
    }
    label() { return "Pass " + Math.max(1, this.n + 1) + " of " + this.total; }

    next() {
      this.q = this.quiz.next();
      this.goal = (this.q.target - this.q.lo) / (this.q.hi - this.q.lo);
      this.lineup = (this.lineup || 0) + 1; // new places for the players
      this.spot = { name: "Through on goal", x: (Math.random() - 0.5) * 7, d: 12.5 };
    }

    ask() {
      const g = this.game;
      this.n++;
      if (this.n > 0) this.next();
      this.kick = null; this.pass = null; this.hold = null; this.u = 0;
      this.phase = "aim"; this.t = 0;
      g.hooks.call(null);
      g.hooks.question(this.q, g.s);
      g.hooks.hud(g.s);
      if (this.n === this.total - 1 && g.hooks.added) g.hooks.added("Last pass");
    }
    answer() {}

    // ----- pulling back -----
    // the pass goes up a tall screen and across a wide one, so he pulls the opposite way
    get tall() { return window.innerWidth < window.innerHeight; }
    // how far to pull for the whole length of the line: less when he starts close to the edge and has less room
    full(x, y) {
      const long = Math.max(window.innerWidth, window.innerHeight), room = this.tall ? window.innerHeight - y : x;
      return clamp(Math.min(long * 0.36, room - 26), 110, 460);
    }
    down(x, y) {
      if (this.phase !== "aim" || this.game.paused) { this.skip(); return; }
      this.hold = { x, y, full: this.full(x, y), best: 0, past: [] }; this.u = 0;
    }
    drag(x, y) {
      const h = this.hold;
      if (!h || this.phase !== "aim" || this.game.paused) return;
      const pull = this.tall ? y - h.y : h.x - x;
      h.best = Math.min(h.best, pull);
      this.u = clamp((pull - 8) / h.full, 0, 1.03);
      h.past.push({ at: performance.now(), u: this.u });
      if (h.past.length > 30) h.past.shift();
    }
    up() {
      const h = this.hold;
      if (!h || this.phase !== "aim") return;
      this.hold = null;
      // lifting a finger nudges it: take where it rested a moment before
      const now = performance.now(), rest = h.past.filter((p) => now - p.at > 70).pop();
      if (rest && Math.abs(rest.u - this.u) < 0.03) this.u = rest.u;
      if (this.u < 0.05) { this.u = 0; if (h.best < -40) this.game.hooks.toast("Pull back, then let go"); return; }
      this.release();
    }
    cancel() { this.hold = null; if (this.phase === "aim") this.u = 0; }
    // on a laptop the arrow keys work too
    key(k, again) {
      if (this.phase !== "aim") return false;
      const way = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 }[k];
      if (way) { this.u = clamp(Math.round((this.u + way * (again ? 0.02 : 0.01)) * 100) / 100, 0, 1.03); return true; }
      if ((k === " " || k === "Enter") && this.u >= 0.05) { this.release(); return true; }
      return false;
    }

    release() {
      const m = this.q.marks, u = Math.round(this.u * 100) / 100, off = u - this.goal; // the ball stops on a hundredth of the line
      const miss = Math.abs(off) < 0.0067 ? 0 : Math.abs(off), k = clamp(1 - miss / REACH[m], 0, 1);
      const kind = miss <= PERFECT[m] ? "perfect" : miss <= REACH[m] ? "stretch" : "cut";
      const gap = !miss ? "Spot on!" : this.q.frac ? (off > 0 ? "A bit too far" : "A bit short") : WR.lineGap(this.q, miss) + (off > 0 ? " too far" : " short");
      this.u = u;
      this.pass = { t: 0, u: miss ? u : this.goal, off, miss, kind, gap, points: kind === "cut" ? 0 : Math.round((100 + 900 * k) / 10) * 10, strike: STRIKE, land: STRIKE + 0.75 + 0.55 * u, struck: false, landed: false };
      this.phase = "pass"; this.t = 0;
    }

    update(dt) {
      super.update(dt);
      const p = this.pass, g = this.game, s = g.s;
      if (!p || this.kick || this.phase === "party") return;
      p.t += dt; // carries on while the result is on show
      if (this.phase !== "pass") return;
      if (!p.struck && p.t >= p.strike) { p.struck = true; WR.sfx.kick(); }
      if (!p.landed && p.t >= p.land) { p.landed = true; this.land(p); }
      if (this.phase === "pass" && p.kind === "perfect" && p.t >= p.land + 0.75) { // through on goal
        if (!p.miss) this.exact++;
        g.hooks.call(null);
        this.shoot(true, p.miss ? 0.55 + 0.3 * (p.points / 1000) : 0.95);
        this.kick.shot.points = p.points; this.kick.shot.info = p.gap;
        return;
      }
      g.hooks.hud(s);
    }

    land(p) {
      const g = this.game, s = g.s;
      if (p.kind === "perfect") { WR.sfx.correct(); g.hooks.feedback({ ok: true, q: this.q, chosen: -1 }); g.hooks.call({ ok: true, top: true, low: true, word: p.miss ? "GREAT PASS!" : "PERFECT PASS!", info: p.gap }); return; }
      this.phase = "after"; this.since = 0;
      if (p.kind === "stretch") {
        this.good();
        s.score += p.points; this.marks.push("goal"); this.wait = 2.2;
        WR.sfx.touch(); WR.sfx.correct();
      } else {
        s.wrong++; s.streak = 0; this.quiz.wrong(this.q);
        this.marks.push("miss"); this.wait = 4.6; s.shake = 0.15;
        WR.sfx.touch(); WR.sfx.wrong();
        if (navigator.vibrate) navigator.vibrate(90);
        if (g.r3 && g.r3.react) g.r3.react("wrong");
      }
      g.hooks.feedback({ ok: p.kind !== "cut", q: this.q, chosen: -1 });
      g.hooks.call({ ok: p.kind !== "cut", low: true, word: p.kind === "stretch" ? "JUST REACHES IT!" : "CUT OUT!", points: p.points, info: p.gap });
      g.hooks.hud(s);
    }
    good() {
      const s = this.game.s;
      s.correct++; s.streak++; s.bestStreak = Math.max(s.bestStreak, s.streak);
      this.quiz.right(this.q, s.correct); s.level = this.quiz.level;
    }
    scored() { this.goals++; this.good(); }
    arrive() { super.arrive(); this.marks[this.marks.length - 1] = "top"; this.game.hooks.hud(this.game.s); }

    ending() { return { count: this.goals, title: this.goals + (this.goals === 1 ? " goal" : " goals") + " from " + this.total + " passes!", first: [this.exact, "spot on"] }; }

    // ----- drawn over the picture: the aim, then where the pass should have gone -----
    // at(u) gives the screen position of a point on the line; flat is a plain layout for devices without 3D
    flat() {
      const W = window.innerWidth, H = window.innerHeight, tall = this.tall;
      const at = (u) => (tall ? { x: W * 0.55, y: H - 130 - u * (H - 340) } : { x: W * 0.1 + u * W * 0.8, y: H * 0.62 });
      return { at, tall, squash: 1, unit: 50 };
    }
    overlay(c) {
      const r3 = this.game.r3, view = r3 && r3.views && r3.views.pass, L = view && view.shape ? view.shape : this.flat(), p = this.pass;
      if (this.kick || this.phase === "party") return;
      if (!view || !view.shape) this.drawFlat(c, L);
      const ring = (u, col, r, w) => { const a = L.at(u); c.beginPath(); c.ellipse(a.x, a.y, r, r * L.squash, 0, 0, 7); c.lineWidth = w + 3; c.strokeStyle = "rgba(4,12,30,0.55)"; c.stroke(); c.lineWidth = w; c.strokeStyle = col; c.stroke(); };
      const tag = (u, text, col, ink, side, clear) => { // a label beside the line
        const a = L.at(u), m = /^(.*?)(\d+)\/(\d+)$/.exec(text), fs = 22;
        c.font = `900 ${fs}px system-ui, sans-serif`;
        const w = (m ? 34 + c.measureText(m[1]).width : c.measureText(text).width) + 20, h = m ? 48 : 34;
        const by = Math.max(0, ...WR.lineMarks(this.q).filter((k) => k.label && side < 0 && Math.abs(k.u - u) < (L.tall ? 0.09 : 0.13)).map((k) => (L.tall ? 14 + k.label.length * 11 : /\//.test(k.label) ? 52 : 32))); // stands clear of the numbers printed beside the line
        const push = (v, from, room) => { const gap = v - from, way = Math.sign(gap) || 1; return way * Math.max(0, room - Math.abs(gap)); }; // keeps clear of the label at the answer
        const x = clamp(L.tall ? a.x + side * (30 + by + w / 2) : a.x + (clear ? push(a.x, L.at(clear.u).x, w + 12) : 0), w / 2 + 6, window.innerWidth - w / 2 - 6), y = (L.tall ? a.y : a.y - side * (26 + by + h / 2)) + (clear && L.tall ? push(a.y, L.at(clear.u).y, 54) : 0);
        c.fillStyle = col; this.game.rr(c, x - w / 2, y - h / 2, w, h, 10); c.fill();
        c.fillStyle = ink; WR.fillAnswer(c, text, x, y + 1, fs, w - 12, h);
      };
      if (this.phase === "aim") {
        const b = L.at(0), t = L.at(this.u);
        if (this.u > 0) {
          const back = 16 + this.u * 58, bx = L.tall ? 0 : -1, by = L.tall ? 1 : 0;
          c.lineCap = "round"; c.strokeStyle = "rgba(255,210,63,0.95)"; c.lineWidth = 5; // the stretched band
          for (const s of [-1, 1]) { c.beginPath(); c.moveTo(b.x + (L.tall ? s * 13 : 0), b.y + (L.tall ? 0 : s * 13)); c.lineTo(b.x + bx * back, b.y + by * back); c.stroke(); }
          c.fillStyle = "#ffd23f"; c.beginPath(); c.arc(b.x + bx * back, b.y + by * back, 9, 0, 7); c.fill();
          c.setLineDash([3, 12]); c.lineDashOffset = -((performance.now() / 40) % 15); c.lineWidth = 4; c.strokeStyle = "rgba(255,255,255,0.95)";
          c.beginPath(); c.moveTo(b.x, b.y); c.lineTo(t.x, t.y); c.stroke(); c.setLineDash([]);
          ring(this.u, "#ffd23f", 17, 4);
          c.fillStyle = "#ffd23f"; c.beginPath(); c.arc(t.x, t.y, 4, 0, 7); c.fill();
        } else if (this.t > 0.6) { // show him how: a finger pulling back
          const k = (this.t % 1.8) / 1.8, d = Math.min(1, k * 1.5) * 62, a = k > 0.85 ? (1 - k) / 0.15 : 1;
          const W = window.innerWidth, H = window.innerHeight, x0 = L.tall ? W * 0.13 : W * 0.6, y0 = L.tall ? H * 0.5 : H - 62; // anywhere will do, so he learns to leave himself room
          const x = x0 - (L.tall ? 0 : d * 1.6), y = y0 + (L.tall ? d * 1.6 : 0);
          c.globalAlpha = a; c.strokeStyle = "rgba(255,210,63,0.9)"; c.lineWidth = 4; c.lineCap = "round";
          c.beginPath(); c.moveTo(x0, y0); c.lineTo(x, y); c.stroke();
          c.fillStyle = "#fff"; c.beginPath(); c.arc(x, y, 11, 0, 7); c.fill(); c.globalAlpha = 1;
          if (this.n < 2) {
            const text = "Pull back anywhere, then let go"; c.font = "900 18px system-ui, sans-serif"; c.textAlign = "center"; c.textBaseline = "middle";
            const w = c.measureText(text).width + 26, hx = window.innerWidth / 2, hy = window.innerHeight - 24;
            c.fillStyle = "rgba(6,12,34,0.8)"; this.game.rr(c, hx - w / 2, hy - 16, w, 32, 16); c.fill(); c.fillStyle = "#fff"; c.fillText(text, hx, hy + 1);
          }
        }
      } else if (p) {
        ring(p.u, "#ffd23f", 15, 3);
        if (p.landed) {
          const pulse = 17 + 3 * Math.sin(p.t * 7);
          ring(this.goal, "#4ade80", pulse, 5);
          const right = this.q.frac ? this.q.text.replace("Find ", "") : WR.show(this.q.target, this.q.dp);
          if (p.miss > 0.0067) {
            for (let i = 1; i < this.q.div; i++) { const a = L.at(i / this.q.div); c.beginPath(); c.arc(a.x, a.y, 5, 0, 7); c.fillStyle = "#ffffff"; c.fill(); c.lineWidth = 2; c.strokeStyle = "rgba(4,12,30,0.6)"; c.stroke(); } // every mark, so he can count along
            for (const n of this.q.near || []) { const u = (n - this.q.lo) / (this.q.hi - this.q.lo); ring(u, "#ffffff", 9, 3); if (!WR.lineMarks(this.q).some((k) => k.label && Math.abs(k.u - u) < 1e-6)) tag(u, WR.show(n, this.q.dp), "#ffffff", "#132257", -1, { u: this.goal }); } // the mark to start from
          }
          tag(this.goal, right, "#22c55e", "#ffffff", L.tall ? -1 : -1);
          if (p.miss && !this.q.frac) tag(p.u, WR.lineValue(this.q, p.u), "#ffd23f", "#132257", 1);
        }
      }
    }
    drawFlat(c, L) {
      const a = L.at(0), b = L.at(1), g = this.game;
      c.fillStyle = "#2f8a3f"; c.fillRect(0, 0, window.innerWidth, window.innerHeight);
      c.strokeStyle = "#fff"; c.lineWidth = 4; c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke();
      c.fillStyle = "#fff";
      for (const m of WR.lineMarks(this.q)) {
        const p = L.at(m.u), h = m.big ? 14 : 9; c.beginPath(); if (L.tall) { c.moveTo(p.x - h, p.y); c.lineTo(p.x + h, p.y); } else { c.moveTo(p.x, p.y - h); c.lineTo(p.x, p.y + h); } c.stroke();
        if (m.label) WR.fillAnswer(c, m.label, L.tall ? p.x - 62 : p.x, L.tall ? p.y : p.y + 34, 18, L.tall ? 84 : 70, 40);
      }
      const k = this.pass && this.pass.struck ? Math.min(1, (this.pass.t - this.pass.strike) / (this.pass.land - this.pass.strike)) : 0, at = L.at(this.pass ? this.pass.u * k : 0);
      c.beginPath(); c.arc(at.x, at.y, 9, 0, 7); c.fill();
    }
  }
  Pass.span = (pack) => pack.passes - 1;
  WR.PLAYS = Object.assign(WR.PLAYS || {}, { pass: Pass });
})();
