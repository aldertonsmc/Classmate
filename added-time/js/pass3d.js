/* Wing Run: the picture for Through Ball. The pitch from above with a number line painted on the grass. The view has no
   perspective, so equal steps on the line stay equal on screen. A good pass cuts to js/pitch3d.js for the finish. */
import * as THREE from "../vendor/three.module.min.js";
import { Footballer } from "./players.js";
import { studyMove } from "./pitch3d.js";

const WR = window.WR;
const LONG = 12; // metres from one end of the number line to the other
const TILT = 0.76; // how far the camera leans back from straight overhead, so he sees people and not just heads
const SQUASH = Math.cos(TILT);
const HALF = 4.2, PAD = 0.9; // the painted patch of grass: half its width, and the spare beyond each end of the line
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ease = (k) => 1 - Math.pow(1 - clamp(k, 0, 1), 1.8);

export class PassView {
  constructor(r3, goal) {
    this.r3 = r3;
    this.inner = goal; // the goalmouth view, for the finish
    this.on = false;
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 60);
    // his teammate: the same kit with another number
    this.kit = { body: r3.canvasTex(1024), head: r3.canvasTex(512) };
    const mats = [r3.bodyMat.clone(), r3.headMat.clone()]; mats[0].map = this.kit.body; mats[1].map = this.kit.head;
    const C = r3.clips;
    this.mate = { f: new Footballer(r3.source, r3.rest, ...mats, { idle: C.Idle, run: C.Sprint, slide: C.Soccer_Tackle }), pace: 5.07 };
    this.mate.f.group.visible = false;
    r3.scene.add(this.mate.f.group);
    this.men = [goal.wall[0], goal.wall[1]].map((f) => ({ f, pace: 2.29 }));
    // the paint
    const cv = document.createElement("canvas"); cv.width = 1240; cv.height = Math.round((1240 * (LONG + PAD * 2)) / (HALF * 2));
    this.tex = new THREE.CanvasTexture(cv); this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.anisotropy = 8;
    this.paint = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, LONG + PAD * 2), new THREE.MeshBasicMaterial({ map: this.tex, transparent: true, depthWrite: false, fog: false }));
    this.paint.rotation.x = -Math.PI / 2; this.paint.position.set(0, 0.016, -LONG / 2); this.paint.visible = false;
    r3.scene.add(this.paint);
    this.move = studyMove(r3, "pass");
    this.from = Math.max(0, this.move.hitAt - 0.55); // start just before the swing, so he strikes it the moment he lets go
  }

  // Fit the line to the screen: up a tall one, across a wide one.
  fit() {
    const W = window.innerWidth, H = window.innerHeight, key = W + "x" + H;
    if (this.fitted === key) return;
    this.fitted = key;
    const tall = W < H, low = H < 480;
    const run = tall ? H - 215 - Math.max(120, H * 0.15) : W * 0.8; // screen length of the line
    const unit = tall ? run / (LONG * SQUASH) : run / LONG; // screen dots for a metre
    const ball = tall ? { x: W * 0.54, y: H - Math.max(120, H * 0.15) } : { x: W * 0.115, y: H * (low ? 0.66 : 0.62) };
    const at = (u, x = 0) => (tall ? { x: ball.x + x * unit, y: ball.y - u * LONG * SQUASH * unit } : { x: ball.x + u * LONG * unit, y: ball.y + x * SQUASH * unit });
    this.shape = { at, tall, squash: SQUASH, unit };
    const c = this.cam, far = 30;
    c.left = -W / 2 / unit; c.right = W / 2 / unit; c.top = H / 2 / unit; c.bottom = -H / 2 / unit;
    c.near = far - 9; c.far = far + 40; // anything higher than the players, such as the stands, is left out
    // the point on the grass in the middle of the screen
    const m = tall ? new THREE.Vector3((W / 2 - ball.x) / unit, 0, (H / 2 - ball.y) / (unit * SQUASH)) : new THREE.Vector3((H / 2 - ball.y) / (unit * SQUASH), 0, -(W / 2 - ball.x) / unit);
    this.home = m; this.back = tall ? new THREE.Vector3(0, Math.cos(TILT), Math.sin(TILT)) : new THREE.Vector3(Math.sin(TILT), Math.cos(TILT), 0);
    c.up.set(tall ? 0 : -1, 0, tall ? -1 : 0);
    c.updateProjectionMatrix();
    this.side = tall ? 1 : -1; // the players' side of the line; the numbers are on the other
    this.painted = null; this.set = -1;
  }

  // The number line, painted on the grass. Lettering is stretched to make up for the lean of the camera.
  draw(q) {
    this.painted = q;
    const { tall, unit } = this.shape, cv = this.tex.image, c = cv.getContext("2d"), s = cv.width / (HALF * 2);
    const X = (x) => (x + HALF) * s, Y = (u) => (LONG + PAD - u * LONG) * s;
    c.clearRect(0, 0, cv.width, cv.height);
    c.strokeStyle = c.fillStyle = "#ffffff"; c.lineCap = "butt";
    const bar = (x0, u0, x1, u1, w) => { c.lineWidth = w * s; c.beginPath(); c.moveTo(X(x0), Y(u0)); c.lineTo(X(x1), Y(u1)); c.stroke(); };
    bar(0, 0, 0, 1, 0.09);
    const out = -this.side, marks = WR.lineMarks(q), named = marks.filter((m) => m.label);
    const thick = tall ? 0.09 / SQUASH : 0.09;
    for (const m of marks) bar(-out * (m.big ? 0.34 : 0.2), m.u, out * (m.big ? 0.42 : 0.26), m.u, thick);
    // the largest lettering that suits the screen, small enough for neighbours not to touch
    const want = clamp((tall ? 20 : 21) / unit, 0.26, 0.5), font = (h) => { c.font = `900 ${h * s}px system-ui, sans-serif`; };
    font(want);
    const wide = Math.max(...named.map((m) => (/\//.test(m.label) ? want * 0.9 : c.measureText(m.label).width / s)));
    const gap = named.length > 1 ? (named[1].u - named[0].u) * LONG : LONG;
    let h = want, skip = 1;
    if (tall) h = Math.min(want, (want * 2.9) / wide); // room to the edge of a phone
    else if (wide > gap * 0.88) { h = Math.max(want * 0.72, (want * gap * 0.88) / wide); if ((wide * h) / want > gap * 0.95) skip = 2; }
    named.forEach((m, i) => {
      if (i % skip) return;
      const stack = /\//.test(m.label), w = (wide * h) / want;
      c.save();
      if (tall) { font(h); const mw = stack ? h * 0.9 : c.measureText(m.label).width / s; c.translate(X(out * (0.6 + mw / 2)), Y(m.u)); c.scale(1, 1 / SQUASH); }
      else { c.translate(X(out * (0.62 + (stack ? h * 1.2 : h * 0.6) / SQUASH)), Y(m.u)); c.rotate(-Math.PI / 2); c.scale(1, 1 / SQUASH); }
      WR.fillAnswer(c, m.label, 0, 0, h * s, Math.max(w, 0.4) * s * 1.1, h * 2.2 * s);
      c.restore();
    });
    this.tex.needsUpdate = true;
  }

  // Where everyone stands for the next pass. None of it gives the answer away.
  line(play) {
    this.set = play.lineup;
    const s = this.side, r = Math.random, start = 0.34 + r() * 0.3;
    const stand = (m, x, u, at) => { Object.assign(m, { x, z: -u * LONG, act: "", vx: 0, vz: 0 }); m.f.play("idle", 0, at); m.face = Math.atan2(-x, 0.01); m.f.group.rotation.y = m.face; m.f.group.scale.setScalar(1); m.f.group.position.y = 0; };
    stand(this.mate, s * (1.7 + r() * 0.4), start, r() * 4);
    const near = 0.12 + r() * 0.1;
    stand(this.men[0], s * (2.2 + r() * 0.7), clamp(start - 0.24 - near, 0.1, 1), r() * 4);
    stand(this.men[1], s * (1.9 + r() * 0.9), clamp(start + 0.2 + near, 0, 0.95), r() * 4);
    this.ball = { x: 0, z: 0 }; this.who = null;
    this.mown = r(); // the mown stripes fall somewhere new each time, so they are no help in finding the number
  }

  enter() {
    const { r3, inner } = this;
    if (inner.on) inner.leave();
    this.wear(false);
    this.on = true; this.running = true;
    r3.act(null);
    r3.laneBits.forEach((o) => { o.visible = false; });
    for (const G of r3.gates) { G.owner = null; G.group.visible = false; }
    inner.group.visible = true; inner.keeper.group.visible = false;
    inner.wall.forEach((w, i) => { w.group.visible = i < 2; });
    this.mate.f.group.visible = this.paint.visible = true;
    r3.floods({ x: 0, z: -LONG / 2, half: LONG / 2 + 3.5 });
    r3.endZ = 40; r3.end.visible = false; // no pitch markings under the number line
    r3.viewCam = this.cam;
    r3.runner.visible = true; r3.runner.position.set(0, 0, 0); r3.runner.rotation.set(0, 0, 0);
    this.set = -1; this.fitted = null;
  }
  // back to the ordinary camera, with everything put away
  clear() {
    const { r3, inner } = this;
    this.running = false;
    r3.viewCam = null; r3.end.visible = true;
    this.mate.f.group.visible = this.paint.visible = false;
    inner.keeper.group.visible = true;
    r3.ball.scale.setScalar(1);
  }
  leave() {
    const { r3, inner } = this;
    this.on = false; this.shape = null; this.fitted = null;
    this.clear(); this.wear(false);
    if (inner.on) { inner.leave(); return; }
    inner.group.visible = false;
    r3.laneBits.forEach((o) => { o.visible = true; });
    r3.floods(null); r3.endZ = 0; r3.fovNow = 0;
    r3.runner.rotation.set(0, 0, 0); r3.runner.position.set(0, 0, 0);
    r3.act(null);
  }
  // for the finish the model at the ball is his teammate
  wear(mate) {
    const { r3 } = this;
    r3.bodyMat.map = mate ? this.kit.body : r3.bodyTex; r3.headMat.map = mate ? this.kit.head : r3.headTex;
  }
  dress(play) {
    this.dressed = play;
    const { r3 } = this, me = WR.look();
    r3.paintKit({ name: "", number: Number(me.number) === 9 ? 10 : 9 }, me.kit, this.kit.body);
    r3.paintHair({ hair: WR.HAIR.map((h) => h[1]).find((h) => h !== me.hair), cut: "short" }, this.kit.head, "rgba(170,115,85,0.45)");
    this.inner.dress(play);
  }

  // run a player to a point so that he gets there at the given time
  send(m, x, z, left, dt) {
    const dx = x - m.x, dz = z - m.z, d = Math.hypot(dx, dz);
    if (left <= 0 || d < 0.02) { m.speed = 0; return; }
    const v = Math.min(9, d / Math.max(left, dt || 0.001)), k = Math.min(1, (v * dt) / d);
    m.x += dx * k; m.z += dz * k; m.speed = v;
    if (d > 0.25) m.face = Math.atan2(dx, dz);
  }
  show(m, dt, act) {
    const f = m.f, g = f.group;
    if (act !== m.act) { m.act = act; const a = f.play(act, 0.14, act === "slide" || act === "tackle" ? 0.25 : Math.random() * 0.4); if (a && (act === "slide" || act === "tackle")) { a.setLoop(THREE.LoopOnce); a.clampWhenFinished = true; a.timeScale = 1.3; } }
    if (act === "run") f.acts.run.timeScale = clamp((m.speed || 0) / m.pace, 0.7, 2);
    let turn = m.face - g.rotation.y; turn = Math.atan2(Math.sin(turn), Math.cos(turn));
    g.rotation.y += turn * Math.min(1, dt * 12);
    f.mixer.update(dt);
    g.position.set(m.x, 0, m.z);
    f.pin();
  }

  render(play, dt, live) {
    const { r3, inner } = this;
    if (this.dressed !== play) this.dress(play);
    if (play.kick || play.phase === "party") {
      if (this.running || !this.on) { this.clear(); inner.on = false; }
      this.on = true;
      this.wear(play.phase !== "party"); // the celebration is his own
      inner.render(play, dt, live);
      return 0;
    }
    if (!this.on || !this.running) this.enter();
    this.fit();
    if (this.painted !== play.q) this.draw(play.q);
    if (this.set !== play.lineup) this.line(play);
    r3.grass.offset.y = this.mown;
    const step = live ? dt : 0, p = play.pass, s = this.side, mate = this.mate;

    // the passer
    const M = this.move;
    let t = this.from;
    if (p) t = p.t < p.strike ? this.from + ((M.hitAt - this.from) * p.t) / p.strike : Math.min(M.len - 0.02, M.hitAt + (p.t - p.strike));
    if (r3.cur !== "pass") { r3.switchTo("pass"); }
    r3.acts.pass.setEffectiveTimeScale(0); r3.acts.pass.time = t;
    if (live) r3.mixer.update(dt);
    r3.runner.visible = true; r3.runner.position.set(0, 0, 0); r3.runner.rotation.set(0, 0, 0);
    r3.runner.updateMatrixWorld(true);
    const hip = M.hipsAt(t), was = r3.runner.worldToLocal(r3.pelvis.getWorldPosition(r3.v));
    // he waits a stride away from the ball, where it can be seen, and steps in as he strikes it
    const wait = 1 - ease(p ? p.t / p.strike : 0), tall = this.shape.tall;
    r3.figure.position.x += hip.x - was.x + wait * (tall ? 0.62 : -0.1); r3.figure.position.z += hip.z - was.z + wait * (tall ? 0.5 : 0.3);

    // the ball, and everybody after it
    const b = this.ball, end = p ? -p.u * LONG : 0, aim = -play.goal * LONG;
    if (p && p.struck && !p.landed) {
      const k = (p.t - p.strike) / (p.land - p.strike), z = end * ease(k);
      r3.ball.rotation.x += (z - b.z) / 0.11; b.x = 0; b.z = z;
    }
    let act = "idle", acts = ["idle", "idle"];
    if (!p) { mate.face = s > 0 ? -Math.PI * 0.62 : Math.PI * 0.38; if (s < 0) mate.face = Math.PI * 0.4; this.men.forEach((m) => { m.face = Math.atan2(-m.x, 6); }); }
    else {
      const left = p.land - p.t, after = p.t - p.land;
      if (!this.who) this.who = this.men.map((m, i) => ({ i, d: Math.hypot(m.x, m.z - end) })).sort((x, y) => x.d - y.d)[0].i; // the nearest defender goes for it
      const near = this.men[this.who], other = this.men[1 - this.who];
      if (p.kind === "perfect") {
        act = "run";
        if (left > 0) this.send(mate, s * 0.22, end + 0.35, left, step);
        else { // on to it in his stride and away
          mate.face = Math.PI; mate.speed = 7; mate.x += (0 - mate.x) * Math.min(1, step * 5); mate.z -= 7 * step;
          b.z = mate.z - 0.75 - 0.25 * Math.sin(after * 9); b.x = 0; r3.ball.rotation.x -= (7 * step) / 0.11;
        }
        this.send(near, s * 1.1, end + 1.2, Math.max(0.3, left + 0.5), step); acts[this.who] = "run";
      } else if (p.kind === "stretch") { // he made for the right place, so he has to slide to reach the ball
        const dir = Math.sign(end - aim) || 1, x = s * 0.45, z = end - dir * 0.75;
        if (left > 0.32) { this.send(mate, s * 0.75, clamp(aim, Math.min(aim, z - dir * 1.2), Math.max(aim, z - dir * 1.2)), left - 0.3, step); act = "run"; }
        else { act = "slide"; this.send(mate, x, z, Math.max(0.05, left), step); mate.face = Math.atan2(-x, end - z); if (after > 0) { b.x += (s * 0.1 - b.x) * Math.min(1, step * 4); } }
        this.send(near, s * 1.7, end + dir * 1.4, Math.max(0.4, left + 0.8), step); acts[this.who] = left > -0.7 ? "run" : "idle";
      } else { // no teammate there: the defender picks it up and is gone
        if (left > 0) this.send(near, s * 0.2, end - 0.3, left, step);
        else { near.speed = 4.5; near.face = s > 0 ? 0.5 : -0.5; near.x += Math.sin(near.face) * 4.5 * step; near.z += Math.cos(near.face) * 4.5 * step; b.x = near.x + Math.sin(near.face) * 0.6; b.z = near.z + Math.cos(near.face) * 0.6; r3.ball.rotation.x += (4.5 * step) / 0.11; }
        acts[this.who] = "run";
        this.send(mate, s * 0.5, aim, Math.max(0.05, left), step); act = left > 0 ? "run" : "idle";
      }
      other.face = Math.atan2(b.x - other.x, b.z - other.z);
    }
    this.show(mate, step, act);
    this.men.forEach((m, i) => this.show(m, step, acts[i]));
    r3.ball.visible = true; r3.ball.scale.setScalar(1.35); // a touch larger, to be seen from up here
    r3.ball.position.set(b.x, 0.15, b.z);

    const c = this.cam, q = r3.game.s ? r3.game.s.shake : 0;
    c.position.copy(this.home).addScaledVector(this.back, 30);
    c.lookAt(this.home);
    if (q > 0) { c.position.x += (Math.random() - 0.5) * q * 0.3; c.position.z += (Math.random() - 0.5) * q * 0.3; }
    if (r3.film) { r3.film = false; document.body.classList.remove("film"); }
    return 0;
  }
}
