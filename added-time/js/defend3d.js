/* Wing Run: the picture for Beat the Defender. He carries the ball upfield, a defender backs off in front of him and
   closes in as the clock runs, and a right answer sends him past. The shot at the end is shown by js/pitch3d.js. */
import * as THREE from "../vendor/three.module.min.js";

const WR = window.WR;
const ZS = 0.85; // metres per game distance unit, as in render3d.js
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export class DefendView {
  constructor(r3, goal) {
    this.r3 = r3;
    this.inner = goal; // the goalmouth view, for the shot
    this.on = false;
    this.men = [goal.wall[0], goal.wall[1]].map((f) => ({ f, z: -30, x: 0, slide: 0, live: false }));
    this.cam = { p: new THREE.Vector3(), l: new THREE.Vector3() };
    this.loose = new THREE.Vector3();
  }

  enter() {
    const { r3, inner } = this;
    if (inner.on) inner.leave();
    this.on = true; this.running = true;
    r3.act(null);
    r3.laneBits.forEach((o) => { o.visible = !o.userData.lane; });
    for (const G of r3.gates) { G.owner = null; G.group.visible = false; }
    inner.group.visible = true; inner.wall.forEach((w) => { w.group.visible = false; });
    this.men.forEach((m) => { m.live = false; });
    r3.floods({ x: 0, z: -2.6, half: 8 });
    this.meet = -1; this.x = 0; this.cut = 1;
    r3.endZ = 0; r3.runner.rotation.set(0, 0, 0);
    r3.switchTo("run");
  }
  leave() {
    const { r3, inner } = this;
    this.on = false; this.running = false;
    if (inner.on) { inner.leave(); return; }
    inner.group.visible = false;
    r3.laneBits.forEach((o) => { o.visible = true; });
    r3.runner.rotation.set(0, 0, 0); r3.runner.position.set(0, 0, 0);
    r3.floods(null); r3.endZ = 0; r3.fovNow = 0;
    r3.act(null);
  }

  render(play, dt, live) {
    const { r3, inner } = this;
    if (inner.dressed !== play) inner.dress(play);
    if (play.phase === "kick" || play.phase === "after" || play.phase === "party") {
      if (this.running) { this.running = false; inner.on = false; }
      this.on = true;
      inner.render(play, dt, live);
      return 0;
    }
    if (!this.on || !this.running) this.enter();
    const step = live ? dt : 0, ground = play.speed() * ZS, b = play.beat, cam = r3.camera, tall = cam.aspect < 1;

    // a new defender steps out for each step of the sum
    if (play.meet !== this.meet) {
      this.meet = play.meet;
      const m = (this.man = this.men[(play.meet || 0) % 2]);
      Object.assign(m, { live: true, z: -19, x: (Math.random() - 0.5) * 1.6, act: "run", slid: 0, sway: Math.random() * 6 });
      m.f.group.rotation.y = 0; m.f.group.scale.setScalar(1.02);
      m.f.play("run", 0, Math.random());
      if (this.fallen) { this.fallen = false; this.cut = 1; this.men.forEach((o) => { if (o !== m) o.live = false; }); } // back on his feet: a fresh camera angle
    }

    // the runner: a sharp step to one side as he goes past
    const was = this.x, u = b && !b.lost ? clamp(b.t / 0.88, 0, 1) : 0;
    const want = b && !b.lost ? b.side * 1.25 * Math.sin(Math.PI * Math.pow(u, 0.8)) : 0;
    this.x += (want - this.x) * Math.min(1, step * 16);
    const vx = step ? (this.x - was) / step : 0;
    if (b && b.lost) { if (b.t > 0.3 && r3.cur !== "trip") { r3.switchTo("trip"); this.fallen = true; } }
    else { const loco = ground > 6 ? "sprint" : "run"; if (r3.cur !== loco) r3.switchTo(loco); }
    r3.acts.run.timeScale = clamp(ground / 2.29, 1.1, 2); r3.acts.sprint.timeScale = clamp(ground / 5.07, 0.85, 2);
    r3.runner.visible = true;
    r3.runner.position.x = this.x;
    r3.runner.rotation.set(0, clamp(-vx * 0.11, -0.7, 0.7), clamp(-vx * 0.045, -0.3, 0.3));
    if (live) r3.mixer.update(dt);
    r3.runner.updateMatrixWorld(true);
    const p = r3.runner.worldToLocal(r3.pelvis.getWorldPosition(r3.v));
    r3.figure.position.x -= p.x; r3.figure.position.z -= p.z;

    // the ball: at his feet, or knocked away by the tackle
    if (b && b.lost && b.t > 0.3) {
      if (!this.free) { this.free = true; this.loose.set(3.4, 0, 1.2); if (WR.sfx.punch) WR.sfx.punch(); }
      const ease = Math.exp(-step * 1.3); this.loose.multiplyScalar(ease);
      r3.ball.position.x += this.loose.x * step; r3.ball.position.z += (this.loose.z + ground) * step; r3.ball.rotation.z -= (this.loose.x * step) / 0.11;
    } else {
      if (this.free) { this.free = false; r3.ball.position.set(this.x, 0.11, -0.7); }
      r3.dribble(this.x, clamp(vx * 0.05, -0.3, 0.3), ground, dt, live, live);
    }

    for (const m of this.men) this.defend(m, play, b, ground, step);
    // the goalkeeper waits in the distance
    const K = inner.keeper;
    K.group.position.set(0, 0, -100 + r3.endZ + 0.12); K.group.visible = true; K.pose(K.ready(step, 0.6));
    r3.endZ += (play.progress() * 66 - r3.endZ) * Math.min(1, step * 1.6);

    // the camera runs behind him and swings with the sidestep
    this.cut = Math.max(0, this.cut - step * 1.5);
    const c = this.cut * this.cut, fast = u > 0 ? Math.sin(Math.PI * u) : 0;
    this.cam.p.set(this.x * 0.45 + 0.55 + c * 1.6, (tall ? 2.35 : 2.0) - c * 1.1, (tall ? 5.1 : 4.7) - c * 1.4 + fast * 0.5);
    this.cam.l.set(this.x * 0.55 + 0.05, tall ? 0.35 : 0.75, -7);
    cam.position.copy(this.cam.p);
    const q = r3.game.s ? r3.game.s.shake : 0;
    if (q > 0) { cam.position.x += (Math.random() - 0.5) * q * 0.4; cam.position.y += (Math.random() - 0.5) * q * 0.3; }
    const fov = (tall ? 64 : 46) + fast * 8;
    this.fov = this.fov ? this.fov + (fov - this.fov) * Math.min(1, dt * 8) : fov;
    if (Math.abs(cam.fov - this.fov) > 0.01) { cam.fov = this.fov; cam.updateProjectionMatrix(); }
    cam.lookAt(this.cam.l);
    if (r3.film) { r3.film = false; document.body.classList.remove("film"); }
    return ground;
  }

  // One defender. He stands off, creeps closer as time passes, then either lunges the wrong way or wins the ball.
  defend(m, play, b, ground, dt) {
    const f = m.f, g = f.group;
    if (m.z > 7) m.live = false;
    g.visible = m.live;
    if (!m.live) return;
    const mine = m === this.man;
    if (mine && !b) {
      const stand = -(3.5 + 3.4 * play.power()), before = m.z;
      m.z += (stand - m.z) * Math.min(1, dt * 2.6);
      m.sway += dt;
      m.x += (Math.sin(m.sway * 1.7) * 0.4 - m.x) * Math.min(1, dt * 3);
      const pace = dt ? (m.z - before) / dt - ground : 0; // against the turf: positive is towards the ball, negative is backing off
      f.acts.run.timeScale = Math.abs(pace) < 0.6 ? 0.5 * Math.sign(pace || 1) : clamp(pace / 2.29, -1.9, 2);
    } else if (mine && b) {
      if (m.act !== "tackle") { // he commits
        m.act = "tackle";
        m.side = b.lost ? 0 : -b.side;
        const a = f.play("tackle", 0.12, 0.3); a.setLoop(THREE.LoopOnce); a.clampWhenFinished = true; a.timeScale = 1.25;
      }
      const push = 3.4 * Math.exp(-b.t * 1.7);
      if (b.lost && b.t < 0.42) m.z += (-0.75 - m.z) * Math.min(1, dt * 9); // straight through to the ball
      else m.z += (ground + (b.lost ? 1.2 * Math.exp(-b.t * 1.5) : push)) * dt;
      m.x += m.side * push * 0.75 * dt + (b.lost ? (0.35 - m.x) * Math.min(1, dt * 5) : 0);
      const turn = m.side ? m.side * 0.55 : 0.12;
      g.rotation.y += (turn - g.rotation.y) * Math.min(1, dt * 12);
    } else m.z += ground * dt; // beaten and left behind
    f.mixer.update(dt);
    g.position.set(m.x, 0, m.z);
    f.pin();
  }
}
