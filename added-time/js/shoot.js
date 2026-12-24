/* Wing Run: shooting and free kicks. The rules only: which spot, how good the shot is and what it scores.
   js/pitch3d.js shows it. The quicker the right answer, the better the strike. */
(function () {
  const WR = (window.WR = window.WR || {});
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const mix = (a, b, k) => a + (b - a) * k;
  const KICKS = 10;
  const STRIKE = 0.42; // seconds from the tap to his boot meeting the ball
  const TOP = 0.9; // quicker than this and it is a top corner finish
  const TOUCH = 0.15; // slower than this and the keeper gets a hand to it

  // What a right answer earns: 1,000 for an instant one, sliding down to 100.
  WR.pointsFor = (power) => Math.round((100 + 900 * power) / 10) * 10;

  const F = WR.Flight, rnd = (a, b) => a + (b - a) * Math.random(), deg = Math.PI / 180;
  const REACH = F.R + F.WOOD; // how far the middle of the ball is from the middle of a post when they touch

  /* One try at a shot. ok: the answer was right, so it has to end in the net. power: 0 to 1, how quickly he answered.
     The kind of finish follows the power: the quickest answers find the top corner or go in off the woodwork, slower
     ones are placed or squeeze in, and the slowest are helped over the line by the keeper. A wrong answer is saved,
     hits the woodwork or misses. plain: nothing fancy, used if the fancier tries would not come off. */
  function build(ok, power, spot, avoid, plain) {
    const side = Math.random() < 0.5 ? -1 : 1, d = spot.d, gz = -d, far = Math.pow(d / 11, 0.6), wall = !!spot.wall;
    const from = [spot.x, F.R, 0], gkx = spot.x * 0.07; // the keeper stands a little towards the taker's side
    const pen = !wall && Math.abs(spot.x) < 1;
    const s = { ok, power: ok ? power : 0.45, side, off: null, points: ok ? WR.pointsFor(power) : 0, top: ok && power >= TOP };
    const short = (x, y, by, late) => ({ x: x - Math.sign(x - gkx) * (by + 0.15), y: Math.max(0.3, y - 0.3), late }); // dives the right way, cannot reach
    let T = (wall ? mix(1.12, 0.8, s.power) * (d / 20) : mix(0.66, 0.37, s.power) * far);
    let to, spin = [0, 0], wobble = null, glove = null, block = null, roll = false, type, need = null;
    if (ok) {
      const tier = power >= TOP ? 4 : power >= 0.7 ? 3 : power >= 0.45 ? 2 : power >= TOUCH ? 1 : 0;
      const types = plain ? ["clean"] : tier === 4 ? ["bins", "bins", "bar", "post", "curl"] : tier === 3 ? ["rocket", "low", "curl"]
        : tier === 2 ? (pen ? ["placed", "wrongway", "middle"] : wall ? ["placed"] : ["placed", "placed", "wrongway"]) : tier === 1 ? (wall ? ["under"] : ["under", "under", "megs"]) : ["creep"];
      const WORD = { bins: "TOP BINS!", bar: "IN OFF THE BAR!", post: "IN OFF THE POST!", curl: tier === 4 ? "WHAT A CURLER!" : "BENDS IT IN!", rocket: wall ? "WHAT A FREE KICK!" : pick(["ROCKET!", "THUNDERBOLT!"]), low: "BOTTOM CORNER!",
        placed: pick(["GOAL!", "GREAT FINISH!"]), wrongway: "WRONG WAY, KEEPER!", middle: "DOWN THE MIDDLE!", under: pick(["TUCKED IN!", "SQUEEZES IN!"]), megs: "THROUGH HIS LEGS!", creep: "JUST CREEPS IN!",
        clean: tier === 4 ? "TOP BINS!" : tier === 3 ? "WHAT A STRIKE!" : tier === 2 ? "GOAL!" : "TUCKED IN!" };
      const fresh = types.filter((k) => WORD[k] !== avoid);
      type = pick(fresh.length ? fresh : types);
      s.kind = "goal"; s.word = WORD[type];
      if (type === "clean") { to = [side * mix(1.15, 3.2, power), mix(0.28, 2.1, Math.pow(power, 1.6)), gz]; s.gk = short(to[0], to[1], 0.5, 0.06); }
      else if (type === "bins") { to = [side * rnd(3.0, 3.28), rnd(1.95, 2.14), gz]; spin = [side * rnd(0.02, 0.09), rnd(0, 0.05)]; s.gk = short(to[0], to[1], rnd(0.3, 0.5), 0.03); }
      else if (type === "bar") { // the underside of the bar, and down over the line
        const a = rnd(16, 46) * deg; to = [side * rnd(1.2, 3.0), F.BAR - REACH * Math.cos(a), gz + REACH * Math.sin(a)];
        s.off = need = "bar"; s.gk = short(to[0], 2.0, 0.5, 0.04);
      } else if (type === "post") { // the inside of the post, and across into the net
        const a = rnd(15, 42) * deg; to = [side * (F.POST - REACH * Math.cos(a)), rnd(0.7, 1.9), gz + REACH * Math.sin(a)];
        s.off = need = "post"; s.gk = short(to[0], to[1], 0.45, 0.04);
      } else if (type === "curl") { // starts outside the post and bends back in
        to = [side * rnd(2.9, 3.25), tier === 4 ? rnd(1.6, 2.1) : rnd(0.5, 1.4), gz]; spin = [-side * rnd(0.2, 0.3), rnd(0, 0.05)]; T *= wall ? 1 : 1.18;
        s.gk = short(to[0], to[1], 0.38, 0.05);
      } else if (type === "rocket") { // hardly spinning, so it moves in the air
        to = [side * rnd(2.2, 3.0), rnd(1.0, 1.8), gz]; wobble = [rnd(3, 5), rnd(9, 13), rnd(0, 6.28)]; s.gk = short(to[0], to[1], 0.7, 0.1);
      } else if (type === "low") { to = [side * rnd(2.9, 3.28), rnd(0.2, 0.45), gz]; s.gk = short(to[0], to[1] + 0.3, 0.6, 0.09); }
      else if (type === "placed") { to = [side * rnd(2.0, 2.9), rnd(0.4, 1.3), gz]; s.gk = { x: to[0] + side * 0.25, y: to[1] + 0.45, late: 0.16 }; } // under him
      else if (type === "wrongway") { to = [side * rnd(1.6, 2.8), rnd(0.3, 1.2), gz]; s.gk = { x: gkx - side * 2.3, y: 0.9, late: 0 }; }
      else if (type === "middle") { to = [gkx + rnd(-0.3, 0.3), rnd(1.0, 1.7), gz]; s.gk = { x: gkx + (Math.random() < 0.5 ? -2.3 : 2.3), y: 0.8, late: -0.04 }; }
      else if (type === "under") { to = [side * rnd(1.3, 2.0), rnd(0.2, 0.5), gz]; s.gk = { x: to[0] + side * 0.3, y: to[1] + 0.55, late: 0.2 }; }
      else if (type === "megs") { to = [gkx + rnd(-0.06, 0.06), F.R, gz]; roll = true; T *= 1.1; s.gk = { stand: true }; }
      else { // so slow that he gets a hand to it, but it drops over the line
        to = [gkx + side * rnd(1.7, 2.3), rnd(0.7, 1.15), gz + 0.32]; T = 0.7 * far * (wall ? 1.25 : 1);
        glove = { z: to[2], v: [-side * 0.7, 2.7, -2.1] }; s.touch = true; s.gk = { x: to[0], y: to[1], late: 0 };
      }
    } else {
      const types = plain ? ["wide"] : ["save", "save", "save", "tip", "post", "bar", "wide", "over"].concat(wall ? ["wall", "wall"] : []);
      type = pick(types);
      if (type === "save") {
        to = [gkx + side * rnd(1.5, 2.6), rnd(0.5, 1.6), gz + 0.4]; glove = { z: to[2], v: [side * rnd(2.2, 3.8), rnd(1.6, 3), 4.2] };
        s.kind = "save"; s.word = pick(["SAVED!", "SAVED!", "PALMED AWAY!"]); s.gk = { x: to[0], y: to[1], late: 0 };
      } else if (type === "tip") {
        to = [gkx + side * rnd(1.4, 2.6), rnd(2.0, 2.25), gz + 0.45]; glove = { z: to[2], v: [side * rnd(0.2, 0.8), rnd(7, 8), -2.2] }; need = "over";
        s.kind = "save"; s.word = "TIPPED OVER!"; s.gk = { x: to[0], y: to[1], late: 0 };
      } else if (type === "post") { // the front of the post, and away
        const a = rnd(-5, 40) * deg; to = [side * (F.POST + REACH * Math.sin(a)), rnd(0.4, 1.9), gz + REACH * Math.cos(a)];
        s.kind = "wide"; s.word = "OFF THE POST!"; need = "post"; s.gk = short(to[0], to[1], 0.5, 0.05);
      } else if (type === "bar") { // the top of the bar
        const a = rnd(28, 66) * deg; to = [side * rnd(0.5, 2.8), F.BAR + REACH * Math.sin(a), gz + REACH * Math.cos(a)];
        s.kind = "over"; s.word = "OFF THE BAR!"; need = "bar"; s.gk = { x: gkx + side * 1.6, y: 1.8, late: 0.05 };
      } else if (type === "wide") {
        to = [side * rnd(4.15, 5.1), rnd(0.4, 1.8), gz]; s.kind = "wide"; s.word = Math.abs(to[0]) < 4.4 ? "JUST WIDE!" : "WIDE!"; s.gk = { x: side * 2.7, y: Math.min(1.7, to[1]), late: 0.05 };
      } else if (type === "over") {
        to = [side * rnd(0.8, 2.6), rnd(2.95, 3.9), gz]; s.kind = "over"; s.word = to[1] < 3.15 ? "JUST OVER!" : "OVER THE BAR!"; s.gk = { x: gkx + side * 1.6, y: 1.75, late: 0.05 };
      } else { // into the wall
        const k = 9.15 / Math.hypot(spot.x, d); to = [spot.x * (1 - k) + rnd(-0.4, 0.4), rnd(0.9, 1.5), gz * k]; T *= 0.5;
        block = { z: to[2], v: [rnd(-2, 2), rnd(1.5, 3), rnd(3, 6)] }; s.kind = "wall"; s.word = "INTO THE WALL!"; s.gk = { stand: true };
      }
    }
    let v;
    if (roll) { // along the grass: it loses a little pace on the way
      const dx = to[0] - from[0], dz = to[2] - from[2], D = Math.hypot(dx, dz), v0 = D / T + 1.2 * T; v = [(dx / D) * v0, 0, (dz / D) * v0];
    } else {
      v = F.aim(from, to, T, spin, wobble);
      if (wall && type !== "wall") { // a free kick has to get up and over the wall, then dip
        const k = 9.15 / Math.hypot(spot.x, d), wz = gz * k, wx = spot.x * (1 - k);
        for (let i = 0; i < 14; i++) {
          const p = F.reach(from, v, T * ((wz - from[2]) / (to[2] - from[2])) * 1.0, spin, wobble);
          if (Math.abs(p[0] - wx) > 1.35 || p[1] > 2.42) break; // round it or over it
          if (spin[1] < 0.34) spin = [spin[0], spin[1] + 0.045]; else T += 0.07;
          v = F.aim(from, to, T, spin, wobble);
        }
      }
    }
    const plan = F.fly({ from, v, spin, wobble, gz, glove, block });
    if (plan.goal !== ok) return null;
    if (need === "over") { if (plan.past === null || plan.events.some((e) => e.what === "bar")) return null; need = null; } // tipped clean over the bar
    const hit = need && plan.events.find((e) => e.what === need);
    if (need && (!hit || (ok && hit.t > plan.crossed))) return null;
    if (wall && type !== "wall" && plan.events.some((e) => e.what === "wall")) return null;
    s.plan = plan; s.type = type; s.time = T; s.x = to[0]; s.y = to[1]; s.spin = spin;
    const gl = plan.events.find((e) => e.what === "glove"); if (gl) s.time = gl.t; // his dive is timed to the touch
    s.mph = Math.round(Math.hypot(v[0], v[1], v[2]) * 2.237);
    // the moment the rules take over: over the line, in his gloves, off the woodwork, or gone
    s.arrive = ok ? plan.crossed : gl ? gl.t : hit ? hit.t + 0.28 : block ? T + 0.05 : plan.past !== null ? plan.past : T;
    return s;
  }
  // Works out a shot. power is 0 to 1 (how quickly he answered); a wrong answer never scores.
  // The goal is 7.32 m by 2.44 m; x is measured from its middle, y from the grass.
  WR.shotFor = function (ok, power, spot, avoid) {
    for (let go = 0; go < 6; go++) { const s = build(ok, power, spot, avoid, go >= 4); if (s) { s.tries = go; return s; } }
    return build(ok, ok ? 0.5 : 0, spot, avoid, true); // never reached in testing
  };

  /* Anything that ends in a shot at goal. A mode built on this adds:
     ask() for the next question, answer(i) for a tap, scored(shot) when the ball arrives, ending() for the results page. */
  class KickPlay {
    constructor(game, total) {
      this.game = game;
      this.total = total;
      this.view = "goal"; // js/pitch3d.js looks after the picture
      this.n = -1;
      this.marks = []; // one for each go: "top", "goal" or "miss"
      this.phase = "intro";
      this.kick = null;
      this.t = 0;
    }
    get quiz() { return this.game.s.quiz; }

    // called when the countdown ends
    begin() { if (this.phase === "intro") this.ask(); }

    // How much a right answer is worth at this moment, 0 to 1.
    power() { return this.phase === "ask" ? this.quiz.quickness(this.t) : this.kick ? this.kick.power : 1; }

    worth(power) { return WR.pointsFor(power); } // the number shown on the power bar

    shoot(ok, power) {
      const shot = WR.shotFor(ok, power, this.spot, this.lastWord);
      this.lastWord = shot.word;
      this.kick = { t: 0, power, shot, strike: STRIKE, arrive: STRIKE + shot.arrive, struck: false, done: false };
      this.phase = "kick";
    }

    arrive() {
      const g = this.game, s = g.s, k = this.kick, shot = k.shot;
      k.done = true;
      this.scored(shot);
      this.run = shot.ok ? (this.run || 0) + 1 : 0;
      const feat = { 3: "Hat-trick!", 5: "Five in a row!", 8: "Eight in a row!", 10: "The perfect ten!" }[this.run];
      if (feat && shot.info === undefined) shot.info = feat + " " + shot.mph + " mph";
      if (shot.ok) {
        s.score += shot.points;
        this.marks.push(shot.top ? "top" : "goal");
        s.flash = shot.top ? 0.26 : 0.16; s.flashCol = shot.top ? "120,255,160" : "255,220,120";
        s.shake = 0.15 + 0.35 * shot.power;
        this.wait = 1.3 + (shot.top ? 0.35 : 0);
      } else {
        this.marks.push("miss");
        s.shake = 0.2; this.wait = 4;
        if (navigator.vibrate) navigator.vibrate(90);
      }
      if (g.r3 && g.r3.react) g.r3.react(shot.ok ? "goal" : "wrong");
      g.hooks.call(shot);
      g.hooks.hud(s);
    }

    skip() { // a tap once he has seen what happened
      if (this.phase === "after" && this.since > 0.7) this.wait = 0;
      if (this.phase === "party" && this.t > 0.6) this.wait = 0;
    }

    update(dt) {
      const g = this.game, s = g.s, k = this.kick;
      this.t += dt;
      if (this.phase === "ask") g.hooks.power(this.power(), this.worth(this.power()));
      if (k) {
        // the very best strikes slow down for a moment as they reach the corner
        const u = (k.t - k.strike) / k.shot.time;
        k.rate = k.shot.top && u > 0.55 && k.t < k.arrive + 0.12 ? 0.38 : 1;
        k.t += dt * k.rate;
        if (!k.struck && k.t >= k.strike) { k.struck = true; WR.sfx.kick(); }
        if (!k.done && k.t >= k.arrive) { this.arrive(); this.phase = "after"; this.since = 0; }
      }
      if (this.phase === "after") {
        this.since += dt; this.wait -= dt;
        if (this.wait <= 0) {
          if (this.n + 1 < this.total) this.ask();
          else {
            this.phase = "party"; this.t = 0; this.kick = null;
            s.over = true; s.finished = true;
            g.hooks.call(null);
            this.record = s.score > WR.store.pack(s.pack.id)[WR.MODES[s.mode].key].best;
            this.wait = this.marks.filter((m) => m !== "miss").length * 2 >= this.total ? 1.7 : 0.2; // his celebration follows at full time
          }
        }
      } else if (this.phase === "party") {
        this.wait -= dt;
        if (this.wait <= 0) g.finish(this.ending());
      }
    }
  }

  // Where each kick is taken from: penalties, the edges of the box, and free kicks over a wall.
  const spots = () => {
    const m = Math.random() < 0.5 ? -1 : 1;
    const pen = { name: "Penalty", x: 0, d: 11 };
    const box = (k) => ({ name: "Edge of the box", x: k * m * 6.5, d: 14 });
    const fk = (x, d) => ({ name: "Free kick", x: x * m, d, wall: 3 });
    return [pen, box(-1), box(1), fk(0.5, 20), pen, fk(-5, 20), box(1), fk(5, 21), box(-1), Object.assign({}, pen, { name: "Last kick" })];
  };

  class Shootout extends KickPlay {
    constructor(game) {
      super(game, KICKS);
      this.spots = spots();
      this.spot = this.spots[0];
      this.goals = 0; this.tops = 0;
    }
    // only the very quickest answers are worth close to 1,000
    power() { return this.phase === "ask" ? this.quiz.quickness(this.t, 2) : super.power(); }
    label() { return this.n < 0 ? "10 kicks" : this.spot.name; }

    ask() {
      const g = this.game;
      this.n++;
      this.spot = this.spots[this.n];
      this.kick = null;
      this.phase = "ask";
      this.t = 0;
      this.q = this.quiz.next();
      g.hooks.question(this.q, g.s);
      g.hooks.hud(g.s);
      if (this.n === this.total - 1 && g.hooks.added) g.hooks.added("Last kick");
    }

    answer(i) {
      const g = this.game;
      if (this.phase !== "ask" || g.paused || !this.q || this.t < 0.12) return;
      const ok = this.q.options[i] === this.q.answer;
      this.shoot(ok, this.power());
      g.hooks.feedback({ ok, q: this.q, chosen: i, hold: !ok });
      if (ok) WR.sfx.correct(); else WR.sfx.wrong();
    }

    scored(shot) {
      const g = this.game, s = g.s;
      if (shot.ok) {
        s.correct++; s.streak++; s.bestStreak = Math.max(s.bestStreak, s.streak);
        this.goals++; if (shot.top) this.tops++;
        this.quiz.right(this.q, s.correct); s.level = this.quiz.level;
      } else {
        s.wrong++; s.streak = 0;
        this.quiz.wrong(this.q);
        g.hooks.feedback({ ok: false, q: this.q, chosen: -1 });
      }
    }

    ending() {
      return { count: this.goals, title: this.goals + (this.goals === 1 ? " goal" : " goals") + " from " + KICKS + "!", first: [this.tops, "top bins"] };
    }
  }
  Shootout.span = () => KICKS - 1; // right answers that take the questions from easiest to hardest
  WR.KickPlay = KickPlay;
  WR.PLAYS = Object.assign(WR.PLAYS || {}, { shoot: Shootout });
})();
