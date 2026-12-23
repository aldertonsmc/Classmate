/* Wing Run: Beat the Defender. The rules only; js/defend3d.js shows the run and js/pitch3d.js the shot.
   Each right step of a column subtraction takes him past a defender. Finish the sum and he is through on goal,
   and the quicker the steps were, the better he strikes it. */
(function () {
  const WR = (window.WR = window.WR || {});
  const BEAT = 0.95; // seconds to go past a defender

  class Defend extends WR.KickPlay {
    constructor(game) {
      super(game, game.s.pack.sums);
      this.view = "defend";
      this.spot = { name: "Through on goal", x: 0, d: 13 };
      this.clean = 0; // sums finished without a single slip
      this.step = 0;
      this.steps = [];
      this.beat = null;
      this.meet = 0;
      this.lined();
    }
    label() { return "Sum " + Math.max(1, this.n + 1) + " of " + this.total; }

    // get the next sum ready, so it can be seen behind the countdown
    lined() {
      const quiz = this.game.s ? this.quiz : null;
      if (!quiz) return;
      this.q = quiz.next();
      const cols = this.game.s.pack.cols; // 40.3 − 18.57 is worked as 4030 − 1857 with a decimal point in the picture
      const [a, b] = this.q.text.match(/[\d,.]+/g).map((n) => Math.round(Number(n.replace(/,/g, "")) * 10 ** cols.dp));
      this.work = WR.columnSteps(a, b, cols);
      this.steps = this.work.steps;
      this.step = 0; this.earned = 0; this.slips = 0;
      this.game.hooks.sum(this.work, null, this.work.start);
    }

    begin() { if (this.phase === "intro") { if (!this.q) this.lined(); this.n = 0; this.face(true); this.game.hooks.hud(this.game.s); } }

    // the next sum
    ask() { this.n++; this.kick = null; this.lined(); this.face(); this.game.hooks.hud(this.game.s); if (this.n === this.total - 1 && this.game.hooks.added) this.game.hooks.added("Last sum"); }

    // the next defender steps out with the next step of the sum
    face(first) {
      const g = this.game, st = this.steps[this.step];
      this.phase = "ask"; this.beat = null; this.tried = [];
      this.t = this.step === 0 ? -1.2 : 0; // time to read a new sum before the clock starts
      if (!first) this.meet++; // a new defender for the picture
      this.missedStep = false;
      g.hooks.sum(this.work, st, st.before);
      g.hooks.question({ text: "", options: st.options, answer: st.answer }, g.s);
    }

    power() { return this.phase === "ask" ? (this.missedStep ? 0 : this.quiz.quickness(this.t)) : this.kick ? this.kick.power : this.last || 0; }

    answer(i) {
      const g = this.game, s = g.s, st = this.steps[this.step];
      if (this.phase !== "ask" || g.paused || !st || this.t < -1.1 || this.tried.includes(i)) return;
      const ok = st.options[i] === st.answer;
      g.hooks.feedback({ ok, q: st, chosen: i, hold: true });
      if (ok) {
        const power = (this.last = this.power()), N = this.steps.length;
        const pts = Math.round((1000 * (this.earned + power)) / N) - Math.round((1000 * this.earned) / N);
        this.earned += power;
        s.score += pts; s.correct++; s.streak++; s.bestStreak = Math.max(s.bestStreak, s.streak);
        g.hooks.sum(this.work, null, st.then, st.col);
        this.phase = "beat"; this.t = 0;
        this.beat = { t: 0, side: this.lastSide === 1 ? -1 : 1, power };
        this.lastSide = this.beat.side;
        if (pts) s.floats.push({ x: g.cx, y: window.innerHeight * 0.5, text: "+" + pts, t: 0, col: "#ffd23f" });
        WR.sfx.correct(); WR.sfx.dash();
        if (g.r3 && g.r3.react) g.r3.react("right");
      } else {
        s.wrong++; s.streak = 0; this.slips++; this.missedStep = true; this.tried.push(i);
        g.hooks.sum(this.work, st, st.before, null, st.explain);
        this.phase = "tackled"; this.t = 0; this.wait = 3.4;
        this.beat = { t: 0, side: 1, lost: true };
        s.shake = 0.35; WR.sfx.wrong();
        if (navigator.vibrate) navigator.vibrate(90);
        if (g.r3 && g.r3.react) g.r3.react("wrong");
      }
      g.hooks.hud(s);
    }

    worth(power) { return Math.round((1000 * power) / Math.max(1, this.steps.length)); }

    // how fast he runs, in game units a second
    speed() {
      if (this.phase === "beat") return 10.5;
      if (this.phase === "tackled") return Math.max(0, 4.6 * (1 - this.t / 0.9));
      return this.phase === "ask" || this.phase === "intro" ? 4.6 : 0;
    }
    // 0 at the start of the sum, 1 when he is through on goal
    progress() { return (this.step + (this.phase === "beat" ? Math.min(1, this.t / BEAT) : 0)) / Math.max(1, this.steps.length); }

    skip() {
      super.skip();
      if (this.phase === "tackled" && this.t > 1.1) this.wait = 0;
    }

    update(dt) {
      if (this.beat) this.beat.t += dt;
      super.update(dt);
      if (this.phase === "beat" && this.t >= BEAT) {
        this.step++;
        if (this.step < this.steps.length) this.face();
        else {
          this.beat = null;
          this.shoot(true, this.earned / this.steps.length);
          this.game.hooks.sum(this.work, null, this.steps[this.steps.length - 1].then, null, "", true);
        }
      } else if (this.phase === "tackled") {
        this.wait -= dt;
        if (this.wait <= 0) { // up he gets, and the same step again
          const tried = this.tried;
          this.face(); this.missedStep = true; this.tried = tried; this.t = 0;
          this.game.hooks.feedback({ ok: false, q: { options: [], answer: null }, chosen: -1, hold: true, tried });
        }
      }
    }

    scored() {
      const s = this.game.s;
      if (this.slips) this.quiz.wrong(this.q); else { this.clean++; this.quiz.right(this.q, this.n + 1); }
      s.level = this.quiz.level;
    }

    ending() {
      return { count: this.clean, title: this.total + " sums, " + this.total + " goals!", first: [this.clean, "perfect sums"] };
    }
  }
  Defend.span = (pack) => pack.sums - 1;
  WR.PLAYS = Object.assign(WR.PLAYS || {}, { defend: Defend });
})();
