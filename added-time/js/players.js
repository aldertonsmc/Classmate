/* Wing Run: the other footballers. Each is a copy of the modelled player in another kit, with his own moves.
   The goalkeeper's dives are posed joint by joint, so his gloves go exactly where the ball does. */
import * as THREE from "../vendor/three.module.min.js";

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const mix = (a, b, k) => a + (b - a) * k;
const ease = (k) => { k = Math.max(0, Math.min(1, k)); return k * k * (3 - 2 * k); };

// Unpacks the stored moves: one rotation per joint per frame.
export function readClips(mv, reach = 1) { // reach: how far this figure's hips travel compared with the one the moves were fitted to
  const dec = (b64, T) => { const raw = atob(b64), u8 = new Uint8Array(raw.length); for (let i = 0; i < raw.length; i++) u8[i] = raw.charCodeAt(i); return new T(u8.buffer); };
  const nb = mv.bones.length, clips = {};
  for (const c of mv.clips) {
    const q = dec(c.q, Int16Array), N = c.frames, times = new Float32Array(N);
    for (let f = 0; f < N; f++) times[f] = (f / (N - 1)) * c.duration;
    const hips = dec(c.p, Float32Array);
    if (reach !== 1) for (let i = 0; i < hips.length; i++) hips[i] *= reach;
    const tracks = [new THREE.VectorKeyframeTrack("Bip01.position", times, hips)];
    mv.bones.forEach((bn, j) => {
      const vals = new Float32Array(N * 4);
      for (let f = 0; f < N; f++) for (let k = 0; k < 4; k++) vals[f * 4 + k] = q[(f * nb + j) * 4 + k] / 32767;
      tracks.push(new THREE.QuaternionKeyframeTrack(bn + ".quaternion", times, vals));
    });
    clips[c.name] = new THREE.AnimationClip(c.name, c.duration, tracks);
  }
  return clips;
}

function copyFigure(src) {
  const twin = new Map(), out = src.clone(true);
  const pair = (a, b) => { twin.set(a, b); a.children.forEach((c, i) => pair(c, b.children[i])); };
  pair(src, out);
  src.traverse((a) => {
    if (!a.isSkinnedMesh) return;
    const b = twin.get(a);
    b.bind(new THREE.Skeleton(a.skeleton.bones.map((o) => twin.get(o)), a.skeleton.boneInverses), a.bindMatrix);
    b.frustumCulled = false;
  });
  return out;
}

export class Footballer {
  // rest: the joint positions of the model as it was made, before any move was played on the original
  constructor(src, rest, bodyMat, headMat, clips) { // the two materials are named "body" and "head"
    this.group = new THREE.Group();
    this.figure = copyFigure(src);
    this.figure.position.set(0, 0, 0); this.figure.rotation.set(0, 0, 0);
    this.bones = {};
    this.figure.traverse((o) => {
      if (o.isMesh) { o.material = o.material.name === "head" ? headMat : bodyMat; o.castShadow = true; }
      const r = rest.get(o.name);
      if (r) { o.position.copy(r.p); o.quaternion.copy(r.q); this.bones[o.name.replace("Bip01_", "")] = o; }
    });
    this.group.add(this.figure);
    this.mixer = new THREE.AnimationMixer(this.figure);
    this.acts = {};
    for (const k in clips) this.acts[k] = this.mixer.clipAction(clips[k]);
    this.cur = null;
  }
  play(name, fade, at) {
    const a = this.acts[name], was = this.cur && this.acts[this.cur];
    if (!a || a === was) return a;
    a.reset(); a.time = at || 0; a.setEffectiveWeight(1); a.play();
    if (was) a.crossFadeFrom(was, fade === undefined ? 0.25 : fade, false);
    this.cur = name;
    return a;
  }
  // hold him on the spot: the recorded move may travel, the group decides where he is
  pin() {
    this.group.updateMatrixWorld(true);
    const p = this.group.worldToLocal(this.bones.Pelvis.getWorldPosition(this.tmp || (this.tmp = V(0, 0, 0))));
    this.figure.position.x -= p.x; this.figure.position.z -= p.z;
  }
}

export class Keeper extends Footballer {
  constructor(src, rest, bodyMat, headMat, clips) {
    super(src, rest, bodyMat, headMat, clips);
    // measure him standing, then remember that stance as the starting point of every pose
    this.play("idle"); this.mixer.setTime(0.5); this.group.updateMatrixWorld(true);
    this.stance = Object.entries(this.bones).map(([k, b]) => [b, b.quaternion.clone(), b.position.clone()]);
    this.mixer.stopAllAction(); this.cur = null;
    for (const [b, q, p] of this.stance) { b.quaternion.copy(q); b.position.copy(p); }
    this.group.updateMatrixWorld(true);
    const w = (n) => this.bones[n].getWorldPosition(V(0, 0, 0)), d = (a, b) => w(a).distanceTo(w(b));
    this.arm = d("R_UpperArm", "R_Forearm") + d("R_Forearm", "R_Hand");
    this.leg = d("R_Thigh", "R_Calf") + d("R_Calf", "R_Foot");
    this.trunk = w("R_UpperArm").y - w("Pelvis").y;
    this.root = { q: this.bones.Bip01.getWorldQuaternion(new THREE.Quaternion()), off: w("Pelvis").sub(w("Bip01")) };
    this.q1 = new THREE.Quaternion(); this.q2 = new THREE.Quaternion(); this.q3 = new THREE.Quaternion();
    this.t = 0;
  }

  // turn a joint, given the turn in world directions
  turn(bone, q) {
    bone.getWorldQuaternion(this.q1).premultiply(q);
    bone.parent.getWorldQuaternion(this.q2).invert();
    bone.quaternion.copy(this.q2.multiply(this.q1));
    bone.updateMatrixWorld(true);
  }
  // bend an arm or leg so its end reaches a point, with the elbow or knee pushed towards "pole"
  reach(up, low, end, goal, pole) {
    const B = this.bones, a = B[up].getWorldPosition(V(0, 0, 0)), b = B[low].getWorldPosition(V(0, 0, 0)), c = B[end].getWorldPosition(V(0, 0, 0));
    const l1 = a.distanceTo(b), l2 = b.distanceTo(c), dir = goal.clone().sub(a);
    const L = Math.max(0.12, Math.min(dir.length(), (l1 + l2) * 0.995)); dir.normalize();
    const cos = Math.max(-1, Math.min(1, (l1 * l1 + L * L - l2 * l2) / (2 * l1 * L)));
    const side = pole.clone().addScaledVector(dir, -pole.dot(dir)).normalize();
    const knee = a.clone().addScaledVector(dir, l1 * cos).addScaledVector(side, l1 * Math.sqrt(1 - cos * cos));
    this.turn(B[up], this.q3.setFromUnitVectors(b.sub(a).normalize(), knee.clone().sub(a).normalize()));
    B[low].getWorldPosition(b); B[end].getWorldPosition(c);
    this.turn(B[low], this.q3.setFromUnitVectors(c.sub(b).normalize(), a.addScaledVector(dir, L).sub(b).normalize()));
  }

  /* One pose. p: hips (x along the goal line, y up, z out towards the taker); roll: how far he has tipped over sideways;
     lean: how far his chest is forward; hands and feet are points in the same space. */
  pose(P) {
    for (const [b, q, p] of this.stance) { b.quaternion.copy(q); b.position.copy(p); }
    const B = this.bones, g = this.group;
    g.updateMatrixWorld(true);
    const roll = new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), -P.roll);
    const twist = new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), P.twist || 0);
    const body = roll.clone().multiply(twist);
    this.turn(B.Bip01, body);
    const hip = V(P.x, P.y, P.z), now = g.worldToLocal(B.Pelvis.getWorldPosition(V(0, 0, 0)));
    this.figure.position.add(hip.sub(now));
    g.updateMatrixWorld(true);
    const across = V(1, 0, 0).applyQuaternion(body), front = V(0, 0, 1).applyQuaternion(body);
    const bend = new THREE.Quaternion().setFromAxisAngle(across, P.lean / 3), side = new THREE.Quaternion().setFromAxisAngle(front, -(P.curl || 0) / 3);
    for (const s of ["Spine", "Spine1", "Spine2"]) if (B[s]) this.turn(B[s], bend.clone().multiply(side));
    this.turn(B.Head, new THREE.Quaternion().setFromAxisAngle(across, -P.lean * 0.8)); // eyes stay on the ball
    const G = (v) => g.localToWorld(v.clone());
    for (const [S, hand, foot, k] of [["L", P.hl, P.fl, 1], ["R", P.hr, P.fr, -1]]) {
      const hw = G(hand), sh = B[S + "_UpperArm"].getWorldPosition(V(0, 0, 0)), cl = B[S + "_Clavicle"].getWorldPosition(V(0, 0, 0));
      // the shoulder blade follows a high reach
      const from = sh.clone().sub(cl).normalize(), to = hw.clone().sub(cl).normalize();
      this.turn(B[S + "_Clavicle"], new THREE.Quaternion().slerp(this.q3.setFromUnitVectors(from, to), 0.3 * (P.stretch || 0)));
      const out = across.clone().multiplyScalar(k * 0.8).addScaledVector(front, -0.35).add(V(0, -0.5, 0));
      this.reach(S + "_UpperArm", S + "_Forearm", S + "_Hand", hw, out);
      const flat = B[S + "_Foot"].getWorldQuaternion(new THREE.Quaternion());
      this.reach(S + "_Thigh", S + "_Calf", S + "_Foot", G(foot), front.clone().addScaledVector(across, k * 0.3));
      if (P.planted) { // boots stay flat on the grass until he takes off
        B[S + "_Foot"].parent.getWorldQuaternion(this.q2).invert();
        const free = B[S + "_Foot"].quaternion.clone();
        B[S + "_Foot"].quaternion.copy(this.q2.multiply(flat)).slerp(free, 1 - P.planted);
      }
    }
    g.updateMatrixWorld(true);
  }

  // on his toes, arms out, shifting from side to side
  ready(dt, lively) {
    this.t += dt;
    const t = this.t, b = Math.abs(Math.sin(t * 4.6)) * 0.045 * lively, x = Math.sin(t * 1.5) * 0.16 * lively, h = Math.sin(t * 9.2) * 0.03;
    this.x0 = x;
    return { x, y: 0.79 + b, z: 0.08, roll: Math.sin(t * 1.5) * 0.04, lean: 0.5, planted: 1, stretch: 0,
      hl: V(x + 0.52, 0.98 + h, 0.42), hr: V(x - 0.52, 0.98 - h, 0.42), fl: V(x * 0.7 + 0.34, 0.1 + b * 0.8, 0), fr: V(x * 0.7 - 0.34, 0.1 + b * 0.8, 0) };
  }

  /* A full-length dive. to: the point his gloves go for. t: seconds before (-) or after (+) the ball gets there. */
  dive(to, t, start) {
    const s = Math.sign(to.x) || 1, R = this.arm + this.trunk + 0.02;
    const low = 1 - Math.min(1, to.y / 2), th = mix(1.02, 1.5, Math.pow(low, 0.8));
    const ax = (roll) => V(s * Math.sin(roll), Math.cos(roll), 0); // along his body, feet to head
    const over = (roll) => V(s * Math.cos(roll), -Math.sin(roll), 0); // across his body, towards the ground side
    const near = s > 0 ? "fl" : "fr", far = s > 0 ? "fr" : "fl", hn = s > 0 ? "hl" : "hr", hf = s > 0 ? "hr" : "hl";
    const c = ax(th), hip = V(to.x - c.x * R, Math.max(0.3, Math.min(1.18, to.y - c.y * R)), 0.32);
    const x0 = start.x, push = V(x0 + s * 0.5, 0.1, 0.12);
    const air = (o, roll, k1, k2) => { // legs trailing: the lower one long, the top one drawn up
      const a = ax(roll), v = over(roll), H = V(o.x, o.y, o.z);
      o[near] = H.clone().addScaledVector(a, -this.leg * k1).addScaledVector(v, 0.1).add(V(0, 0, -0.16));
      o[far] = H.clone().addScaledVector(a, -this.leg * k2).addScaledVector(v, -0.12).add(V(0, 0, 0.12));
      return o;
    };
    const keys = [
      [-0.5, start],
      [-0.3, { x: x0 + s * 0.2, y: 0.64, z: 0.14, roll: s * 0.2, lean: 0.62, planted: 1, stretch: 0, [hn]: V(x0 + s * 0.75, 0.75, 0.45), [hf]: V(x0 - s * 0.15, 0.8, 0.5), [near]: push.clone(), [far]: V(x0 - s * 0.32, 0.1, 0) }],
      [-0.13, { x: mix(x0 + s * 0.25, hip.x, 0.52), y: mix(0.74, hip.y, 0.62), z: 0.24, roll: s * th * 0.62, lean: 0.25, planted: 0.45, stretch: 0.6, [hn]: V(mix(x0, to.x, 0.72), mix(1.15, to.y, 0.6), 0.42), [hf]: V(mix(x0, to.x, 0.58), mix(1.4, to.y + 0.25, 0.6), 0.45), [near]: push.clone().add(V(0, 0.03, 0)), [far]: V(mix(x0, hip.x, 0.1), 0.5, 0.25) }],
      [0, air({ x: hip.x, y: hip.y, z: 0.32, roll: s * th, lean: -0.12, curl: s * 0.12, twist: -s * 0.12, planted: 0, stretch: 1, [hn]: to.clone().add(V(0, -0.07, 0.3)), [hf]: to.clone().add(V(-s * 0.03, 0.11, 0.32)) }, th, 0.97, 0.66)],
      [0.3, air({ x: hip.x + s * 0.42, y: 0.2, z: 0.34, roll: s * 1.6, lean: 0.12, planted: 0, stretch: 0.7, [hn]: V(hip.x + s * 1.42, 0.12, 0.45), [hf]: V(hip.x + s * 1.3, 0.3, 0.55) }, 1.6, 0.95, 0.72)],
      [0.62, air({ x: hip.x + s * 0.62, y: 0.16, z: 0.36, roll: s * 1.62, lean: 0.4, planted: 0, stretch: 0.3, [hn]: V(hip.x + s * 1.34, 0.1, 0.62), [hf]: V(hip.x + s * 1.12, 0.22, 0.68) }, 1.62, 0.9, 0.62)],
    ];
    let i = 0;
    while (i < keys.length - 2 && t > keys[i + 1][0]) i++;
    const [ta, A] = keys[i], [tb, Z] = keys[i + 1], u = Math.max(0, Math.min(1, (t - ta) / (tb - ta)));
    const k = i === 0 ? ease(u) : i === 3 ? u : i === 4 ? 1 - (1 - u) * (1 - u) : u; // straight through the air, soft at each end
    const o = {};
    for (const f of ["x", "y", "z", "roll", "lean", "curl", "twist", "planted", "stretch"]) o[f] = mix(A[f] || 0, Z[f] || 0, k);
    if (i === 3) o.y = mix(A.y, Z.y, u * u * 0.75 + u * 0.25); // he falls faster and faster
    for (const f of ["hl", "hr", "fl", "fr"]) o[f] = A[f].clone().lerp(Z[f], k);
    for (const f of ["fl", "fr", "hl", "hr"]) o[f].y = Math.max(0.09, o[f].y);
    return o;
  }
}
