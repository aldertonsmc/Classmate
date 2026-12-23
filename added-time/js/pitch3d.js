/* Wing Run: the goalmouth. Shows a shot at goal with a goalkeeper, a free kick wall and a camera that follows the ball.
   The rules (js/shoot.js) decide what happens; this only draws it. */
import * as THREE from "../vendor/three.module.min.js";
import { Footballer, Keeper } from "./players.js";

const WR = window.WR;
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const GLOVES = ["#c6ff2e", "#ff7a1a", "#ff4fa3", "#29d3ff"];
const apart = (a, b) => { const n = (h) => { const v = parseInt(h.slice(1), 16); return [v >> 16, (v >> 8) & 255, v & 255]; }; const p = n(a), q = n(b); return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); };

// Finds where a recorded kick or pass travels and the moment the boot meets the ball, so the run-up can be placed exactly.
export function studyMove(r3, name) {
  const fig = r3.figure, a = r3.acts[name], T = a.getClip().duration, N = 90;
  const toe = r3.boneNamed(/R_Toe0$/), pel = r3.pelvis, keep = fig.position.clone(), h = fig.position.y;
  r3.mixer.stopAllAction(); a.reset(); a.setEffectiveWeight(1); a.setEffectiveTimeScale(1); a.setLoop(THREE.LoopOnce); a.clampWhenFinished = true; a.play();
  fig.position.set(0, h, 0);
  const path = [], toes = []; let best = 0, hit = 0;
  for (let i = 0; i <= N; i++) {
    r3.mixer.setTime((T * i) / N * 0.9999); r3.runner.updateMatrixWorld(true);
    path.push(r3.runner.worldToLocal(pel.getWorldPosition(V(0, 0, 0)))); toes.push(r3.runner.worldToLocal(toe.getWorldPosition(V(0, 0, 0))));
  }
  for (let i = 2; i <= N - 2; i++) { // the fastest forward swing of the right boot, relative to his hips
    const v = (toes[i - 2].z - toes[i + 2].z) - (path[i - 2].z - path[i + 2].z);
    if (v > best) { best = v; hit = i; }
  }
  const off = V(-toes[hit].x + 0.02, 0, -toes[hit].z + 0.16);
  fig.position.copy(keep);
  r3.mixer.stopAllAction(); r3.acts.run.reset().play(); r3.cur = "run";
  return { hitAt: (T * hit) / N, len: T, hipsAt(t) {
    const f = Math.max(0, Math.min(1, t / T)) * (path.length - 1), i = Math.min(path.length - 2, Math.floor(f));
    return path[i].clone().lerp(path[i + 1], f - i).add(off);
  } };
}

export class GoalView {
  constructor(r3) {
    this.r3 = r3;
    this.on = false;
    // goalkeeper and wall, in kits painted for each match
    this.kit = { body: r3.canvasTex(1024), head: r3.canvasTex(512) };
    this.gk = { body: r3.canvasTex(1024), head: r3.canvasTex(512) };
    const clips = { idle: r3.clips.Idle }, moves = { idle: r3.clips.Idle, run: r3.clips.Dribble, tackle: r3.clips.Soccer_Tackle };
    const mats = (t) => [r3.bodyMat.clone(), r3.headMat.clone()].map((m, i) => { m.map = i ? t.head : t.body; return m; });
    this.keeper = new Keeper(r3.source, r3.rest, ...mats(this.gk), clips);
    const [bm, hm] = mats(this.kit);
    this.wall = [0, 1, 2].map((i) => { const f = new Footballer(r3.source, r3.rest, bm, hm, moves); f.play("idle", 0, i * 4.1); f.group.scale.setScalar(1 + (i - 1) * 0.025); return f; });
    this.group = new THREE.Group();
    this.group.add(this.keeper.group, ...this.wall.map((w) => w.group));
    this.group.visible = false;
    r3.scene.add(this.group);
    // the penalty spot and the arc on the edge of the box
    this.extra = new THREE.Group();
    const white = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, depthWrite: false });
    const spot = new THREE.Mesh(new THREE.CircleGeometry(0.12, 20), white); spot.rotation.x = -Math.PI / 2; spot.position.set(0, 0.014, 11);
    const a0 = Math.acos(5.5 / 9.15), arc = new THREE.Mesh(new THREE.RingGeometry(9.08, 9.22, 40, 1, -Math.PI / 2 - a0, 2 * a0), white);
    arc.rotation.x = -Math.PI / 2; arc.position.set(0, 0.014, 11);
    this.extra.add(spot, arc); this.extra.position.z = -100; this.extra.visible = false;
    r3.end.add(this.extra);
    // a streak of light behind the ball: the better the strike, the brighter
    this.trail = []; const dot = r3.dot();
    for (let i = 0; i < 40; i++) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: dot, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
      sp.visible = false; r3.scene.add(sp); this.trail.push(sp);
    }
    this.past = [];
    this.spark = new THREE.Sprite(new THREE.SpriteMaterial({ map: dot, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    this.spark.visible = false; this.spark.userData = { t: 9, size: 1 }; r3.scene.add(this.spark);
    this.cam = { p: V(0, 0, 0), l: V(0, 0, 0) };
    const m = studyMove(r3, "kick");
    this.hitAt = m.hitAt; this.kickLen = m.len; this.hipsAt = m.hipsAt;
    this.from = 0.06; // skip the first frames of the recording so he reacts at once
  }

  dress(play) {
    this.dressed = play; // the same opponents for the whole game
    const { r3 } = this, mine = WR.look().kit;
    const rivals = WR.TEAMS.filter((t) => apart(t.shirt, mine.shirt) > 190);
    const them = rivals[Math.floor(Math.random() * rivals.length)] || WR.teamById("arsenal");
    const hair = WR.HAIR[Math.floor(Math.random() * WR.HAIR.length)][1];
    r3.paintKit({ name: "", number: 5 }, them, this.kit.body);
    r3.paintHair({ hair, cut: "fade" }, this.kit.head, "rgba(190,135,105,0.55)");
    const col = GLOVES.filter((c) => apart(c, mine.shirt) > 150 && apart(c, them.shirt) > 150)[0] || GLOVES[0];
    r3.paintKit({ name: "", number: 1 }, { shirt: col, shirt2: col, pattern: "plain", shorts: "#14161d", socks: col, trim: "#14161d", num: "#14161d" }, this.gk.body, true);
    r3.paintHair({ hair: "#17120f", cut: "short" }, this.gk.head, "rgba(225,180,150,0.4)");
  }

  enter(play) {
    const { r3 } = this;
    this.on = true; this.kickRef = null; this.spotRef = null; this.partied = false;
    if (this.dressed !== play) this.dress(play);
    this.wall.forEach((w, i) => { w.play("idle", 0, i * 4.1); w.group.scale.setScalar(1 + (i - 1) * 0.025); });
    this.group.visible = this.extra.visible = true;
    r3.laneBits.forEach((o) => { o.visible = false; });
    for (const G of r3.gates) { G.owner = null; G.group.visible = false; }
    r3.act(null);
    r3.switchTo("idle");
  }
  leave() {
    const { r3 } = this;
    this.on = false;
    this.group.visible = this.extra.visible = false;
    this.trail.forEach((s) => { s.visible = false; });
    this.spark.visible = false;
    r3.laneBits.forEach((o) => { o.visible = true; });
    r3.runner.rotation.set(0, 0, 0); r3.runner.position.set(0, 0, 0);
    r3.endZ = 0; r3.turn = 0; r3.netHit = r3.netHit && { ...r3.netHit, t: 3.9 };
    r3.floods(null);
    r3.fovNow = 0;
    if (r3.film) { r3.film = false; document.body.classList.remove("film"); }
    r3.act(null);
  }

  // line everything up for the next kick
  place(spot) {
    const { r3 } = this, d = spot.d;
    this.spotRef = spot; this.kickRef = null;
    this.ball = V(spot.x, 0.11, 0); this.vel = null; this.past = [];
    this.goalZ = -d;
    r3.endZ = 100 - d;
    this.yaw = Math.atan2(spot.x, d);
    this.back = V(Math.sin(this.yaw), 0, Math.cos(this.yaw)); this.right = V(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    r3.runner.position.set(spot.x, 0, 0); r3.runner.rotation.set(0, this.yaw, 0);
    this.keeper.group.position.set(spot.x * 0.07, 0, this.goalZ + 0.12);
    this.wall.forEach((w, i) => {
      w.group.visible = !!spot.wall && i < spot.wall;
      const c = this.ball.clone().addScaledVector(this.back, -9.15).addScaledVector(this.right, (i - 1) * 0.62);
      w.group.position.set(c.x, 0, c.z); w.group.rotation.y = this.yaw;
    });
    if (r3.cur !== "idle") r3.switchTo("idle");
    r3.floods({ x: spot.x * 0.5, z: -d * 0.46, half: d * 0.5 + 4.5 });
    this.shake = 0;
    const tall = r3.camera.aspect < 1, far = d + 5;
    this.camHome = {
      p: this.ball.clone().addScaledVector(this.back, tall ? 6 : 4.9).addScaledVector(this.right, tall ? -0.3 : 0.15).setY(tall ? 2.35 : 1.95),
      l: V(spot.x * 0.12, tall ? 0.75 : 1.0, this.goalZ),
      fov: Math.max(24, Math.min(72, (2 * Math.atan(Math.max(4.7 / far / r3.camera.aspect, 2.3 / far)) * 180) / Math.PI)),
    };
    this.cam.p.copy(this.camHome.p).addScaledVector(this.back, 1.6); this.cam.l.copy(this.camHome.l); this.fov = this.camHome.fov + 5;
  }

  // The ball follows the flight that js/flight.js worked out at the strike; this only shows it and what it meets.
  moveBall(play, dt) {
    const k = play.kick, r3 = this.r3, b = this.ball, sh = k && k.shot;
    if (!k || k.t < k.strike || !dt) return;
    const plan = sh.plan, t = k.t - k.strike, p = WR.Flight.at(plan, t, this.fp || (this.fp = [0, 0, 0]));
    const vx = (p[0] - b.x) / dt, vy = (p[1] - b.y) / dt, vz = (p[2] - b.z) / dt, sp = Math.hypot(vx, vy, vz);
    b.set(p[0], p[1], p[2]);
    while (this.ev < plan.events.length && plan.events[this.ev].t <= t) this.meet(plan.events[this.ev++], sh);
    const ball = r3.ball;
    if (p[1] < 0.125) { ball.rotation.x += (vz * dt) / 0.11; ball.rotation.z -= (vx * dt) / 0.11; } // rolling
    else if (this.ev > 0 && plan.events[0].t < t) { ball.rotation.x -= sp * dt * 1.6; ball.rotation.z += sp * dt * 0.7; } // spinning off whatever it hit
    else if (sh.type === "rocket") ball.rotation.x -= sp * dt * 0.12; // a knuckleball hardly turns
    else { ball.rotation.x -= sp * dt * (1.5 + sh.spin[1] * 5); ball.rotation.y += sh.spin[0] * 95 * dt; }
  }
  // what happens when the ball meets something on its way
  meet(e, sh) {
    const r3 = this.r3, s = r3.game.s, hard = e.hard || 0.3;
    if (e.what === "post" || e.what === "bar") {
      WR.sfx.ping(hard);
      if (s) s.shake = Math.max(s.shake || 0, 0.1 + 0.3 * hard);
      this.rattle = { t: 0, hard, what: e.what, x: e.x, y: e.y };
      this.flashAt(e.x, e.y, this.goalZ + 0.1, 0.5 + hard, [3, 3, 2.6]);
      if (navigator.vibrate) navigator.vibrate(30);
    } else if (e.what === "net") {
      r3.netHit = { x: Math.max(-3.4, Math.min(3.4, e.x)), y: Math.min(2.2, e.y) - 1.2, t: 0, amp: 0.35 + hard * 1.25 };
      WR.sfx.net(hard);
    } else if (e.what === "outside") WR.sfx.net(0.25);
    else if (e.what === "glove") { WR.sfx.punch(); this.flashAt(e.x, e.y, this.goalZ + 0.45, 0.45, [2.2, 2.2, 2.2]); }
    else if (e.what === "wall") { WR.sfx.punch(); this.wallHit = { t: 0, x: e.x }; }
    else if (e.what === "bounce" && hard > 0.12) WR.sfx.thud(hard);
    else if (e.what === "boards") WR.sfx.thud(0.7);
  }
  // a quick burst of light where the ball strikes something
  flashAt(x, y, z, size, col) { this.spark.position.set(x, y, z); this.spark.userData = { t: 0, size }; this.spark.material.color.setRGB(col[0], col[1], col[2]); }

  moveKeeper(play, dt) {
    const K = this.keeper, k = play.kick;
    if (!k) { this.gkStart = K.ready(dt, play.phase === "ask" ? 1 : 0.6); K.pose(this.gkStart); this.gkTo = null; return; }
    const sh = k.shot, gx = K.group.position.x, g = sh.gk || { stand: true };
    if (g.stand) { // he never moves for it: through his legs, or it never reached him
      const P = K.ready(dt, 0.25), u = Math.max(0, Math.min(1, (k.t - k.strike - sh.time * 0.55) / 0.3));
      if (sh.type === "megs") { P.y -= 0.2 * u; P.lean += 0.35 * u; P.hl.y -= 0.55 * u; P.hr.y -= 0.55 * u; P.hl.x -= 0.2 * u; P.hr.x += 0.2 * u; }
      this.gkStart = P; K.pose(P); return;
    }
    if (!this.gkTo) { // where his gloves go: js/shoot.js decided whether he gets there
      let x = g.x - gx;
      x = (Math.sign(x) || 1) * Math.max(1.25, Math.min(3.3, Math.abs(x)));
      this.gkTo = { p: V(x, Math.max(0.25, Math.min(2.3, g.y)), 0), late: g.late || 0 };
    }
    const t = k.t - k.strike - sh.time - this.gkTo.late;
    if (t < -0.5) { this.gkStart = K.ready(dt, 0.4); K.pose(this.gkStart); return; }
    K.pose(K.dive(this.gkTo.p, t, this.gkStart));
  }

  moveTaker(play, dt, live) {
    const { r3 } = this, k = play.kick;
    let at;
    if (play.phase === "party") {
      if (!this.partied) { this.partied = true; r3.switchTo(play.record ? "dance" : "win"); r3.runner.rotation.y = Math.PI; r3.runner.position.set(0, 0, 0); this.ball.set(0.75, 0.11, 0.3); }
      at = V(0, 0, 0);
    } else if (k) {
      const rate = (this.hitAt - this.from) / k.strike, t = Math.min(this.kickLen - 0.02, this.from + (k.t < k.strike ? k.t * rate : k.strike * rate + (k.t - k.strike) * 1.15));
      if (r3.cur !== "kick") { r3.switchTo("kick"); r3.acts.kick.setEffectiveTimeScale(0); }
      r3.acts.kick.time = t;
      at = this.hipsAt(t);
    } else at = this.hipsAt(this.from);
    if (live) r3.mixer.update(dt);
    r3.runner.updateMatrixWorld(true);
    const p = r3.runner.worldToLocal(r3.pelvis.getWorldPosition(V(0, 0, 0)));
    r3.figure.position.x += at.x - p.x; r3.figure.position.z += at.z - p.z;
    r3.runner.visible = true;
  }

  render(play, dt, live) {
    const { r3 } = this, cam = r3.camera, k = play.kick, tall = cam.aspect < 1;
    if (!this.on) this.enter(play);
    if (this.spotRef !== play.spot || (k !== this.kickRef && !k) || this.aspect !== cam.aspect) {
      if (play.phase !== "party") { this.ev = 0; this.rattle = null; this.wallHit = null; this.place(play.spot); this.aspect = cam.aspect; }
    }
    this.kickRef = k;
    const step = live ? dt * (k ? k.rate || 1 : 1) : 0; // the rules slow the clock for the best strikes
    this.moveTaker(play, dt, live);
    this.moveBall(play, step);
    this.moveKeeper(play, step);
    r3.ball.position.copy(this.ball); r3.ball.scale.setScalar(1);
    if (play.spot.wall) this.wall.forEach((w, i) => {
      if (live) w.mixer.update(dt);
      const j = k ? (k.t - k.strike - 0.02 - i * 0.03) / 0.62 : -1;
      w.pin(); w.group.position.y = j > 0 && j < 1 ? 1.5 * j * (1 - j) : 0;
    });
    // the light trail
    const flying = k && k.t >= k.strike && k.t <= k.arrive + 0.1;
    // the burst of light off the woodwork or his gloves
    const sp = this.spark, sd = sp.userData;
    if (live) sd.t += dt;
    sp.visible = sd.t < 0.22;
    if (sp.visible) { const f = sd.t / 0.22; sp.scale.setScalar(sd.size * (0.5 + 2.2 * f)); sp.material.opacity = 0.85 * (1 - f) * (1 - f); }
    if (live && flying) {
      const last = this.past[0] || this.ball.clone();
      for (let i = 1; i <= 4; i++) this.past.unshift(last.clone().lerp(this.ball, i / 4));
      this.past.length = Math.min(this.past.length, this.trail.length);
    } else if (live) this.past.length = Math.max(0, this.past.length - 3);
    const hot = k ? k.shot.power : 0;
    this.trail.forEach((s, i) => {
      const p = this.past[i]; s.visible = !!p && hot > 0.3;
      if (!s.visible) return;
      const f = 1 - i / this.trail.length;
      s.position.copy(p); s.scale.setScalar((0.13 + 0.17 * hot) * (0.25 + 0.75 * f));
      if (k.shot.top) s.material.color.setRGB(3.4, 2.1, 0.5); else s.material.color.setRGB(1.1, 1.3, 1.5);
      s.material.opacity = 0.42 * f * hot * Math.min(1, Math.max(0, (p.distanceTo(cam.position) - 2.5) / 4));
    });
    // the camera waits behind his shoulder, then flies in after the shot
    let P = this.camHome.p, L = this.camHome.l, F = this.camHome.fov, quick = 3.2;
    if (play.phase === "party") {
      const ang = 0.4 - Math.min(0.8, play.t * 0.16), r = tall ? 3.9 : 3.8;
      this.cam.p.set(Math.sin(ang) * r, 1.15, Math.cos(ang) * r); this.cam.l.set(0, tall ? 1.25 : 1.05, 0);
      P = this.cam.p.clone(); L = this.cam.l.clone(); F = r3.baseFov; this.fov = F;
    } else if (k && k.shot.type === "wall") { // stay behind him and watch it come back off the wall
      P = this.camHome.p.clone().addScaledVector(this.back, -1.2); F = this.camHome.fov - 6;
    } else if (k && k.t > k.strike * 0.85) {
      const sh = k.shot, gz = this.goalZ, x = Math.max(-3, Math.min(3, sh.x));
      const near = sh.ok ? (tall ? 8.4 - 2.2 * sh.power : 6.6 - 1.4 * sh.power) : tall ? 8.6 : 7;
      P = V(x * 0.3, sh.ok ? 1.5 + 0.2 * sh.power : 1.6, gz + near);
      L = V(x * (tall ? 0.62 : 0.5), (tall ? 1.75 : 1.35) + (sh.kind === "over" ? 0.7 : 0), gz);
      F = tall ? 60 : 44; quick = 5.5;
    }
    const ks = 1 - Math.exp(-dt * quick);
    this.cam.p.lerp(P, ks); this.cam.l.lerp(L, Math.min(1, ks * 1.5)); this.fov += (F - this.fov) * ks;
    cam.position.copy(this.cam.p);
    const s = r3.game.s, q = s ? s.shake : 0;
    if (q > 0) { cam.position.x += (Math.random() - 0.5) * q * 0.45; cam.position.y += (Math.random() - 0.5) * q * 0.3; }
    if (Math.abs(cam.fov - this.fov) > 0.01) { cam.fov = this.fov; cam.updateProjectionMatrix(); }
    cam.lookAt(this.cam.l);
    const film = !!k && (k.shot.ok ? k.t > 0.25 : k.t > 0.25 && !k.done) || play.phase === "party" || play.phase === "intro";
    if (film !== r3.film) { r3.film = film; document.body.classList.toggle("film", film); }
  }
}
