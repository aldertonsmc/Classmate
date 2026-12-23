/* The crowd: thousands of fans drawn from pictures of real character models, each with their own shirt, timing and nerve. */
import * as THREE from "../vendor/three.module.min.js";

const COLS = 12, ROWS = 12, CALM = 4; // pictures across (4 clapping, 8 cheering) and people down

const VERT = `
attribute vec3 aPos; attribute vec4 aWho; attribute vec3 aTint;
uniform float uT, uEx, uWave, uSide, uScroll, uPer, uFar, uNear;
varying vec2 vUv; varying vec3 vTint; varying float vKind, vShade, vX;
void main() {
  float who = aWho.x, ph = aWho.y, nerve = aWho.z, kind = aWho.w;
  vec3 at = aPos;
  if (uSide > 0.5) at.z = uNear - uPer + mod(at.z + uScroll, uPer);
  vec4 base = modelMatrix * vec4(at, 1.0);
  float wave = exp(-pow((at.x - uWave) / 7.0, 2.0));
  float e = max(smoothstep(nerve - 0.1, nerve + 0.1, uEx), wave);
  float hop = abs(sin(uT * (4.6 + ph * 1.6) + ph * 40.0)) * (0.06 + 0.3 * uEx) * e;
  vec2 size = vec2(1.24, 1.86); float lift = 0.38;
  float col;
  if (e > 0.5) { float k = mod(uT * (7.0 + ph * 3.0) + ph * 97.0, 12.0); col = 5.0 + floor(k < 6.0 ? k : 12.0 - k); }
  else col = ph > 0.45 ? floor(mod(uT * (6.0 + ph * 3.0) + ph * 31.0, 4.0)) : floor(ph * 8.0);
  float flip = fract(ph * 57.0) > 0.5 ? 1.0 : 0.0;
  vec2 q = position.xy;
  vUv = vec2((col + mix(q.x + 0.5, 0.5 - q.x, flip)) / ${COLS}.0, 1.0 - (who + 1.0 - q.y) / ${ROWS}.0);
  if (kind > 0.5 && kind < 1.5) { // a card held up to spell the name
    size = vec2(0.71, 1.12); lift = 0.75 + 0.1 * sin(uT * 3.0 + ph * 30.0) * uEx; hop *= 0.4; vUv = vec2(q.x + 0.5, q.y);
  } else if (kind > 1.5) { // a scarf stretched above the head
    size = vec2(1.2, 0.19); lift = 1.98 + 0.05 * sin(uT * 5.0 + q.x * 5.0 + ph * 20.0); vUv = vec2(q.x + 0.5, q.y);
  }
  if (kind < 1.5) base.xyz += vec3(0.0);
  vec3 right = normalize(vec3(viewMatrix[0][0], 0.0, viewMatrix[2][0]));
  base.xyz += right * q.x * size.x + vec3(0.0, lift + hop + q.y * size.y, 0.0);
  if (uSide > 0.5 && base.z < uFar) base.y = -500.0;
  vKind = kind; vTint = aTint; vX = q.x;
  vShade = (0.72 + 0.34 * fract(ph * 13.0)) * mix(1.0, 0.5, smoothstep(16.0, 36.0, aPos.y));
  gl_Position = projectionMatrix * viewMatrix * base;
}`;
const FRAG = `
uniform sampler2D uMap, uMask; uniform vec3 uA, uB; uniform float uDim;
varying vec2 vUv; varying vec3 vTint; varying float vKind, vShade, vX;
void main() {
  vec3 c; float a = 1.0;
  if (vKind < 0.5) {
    vec4 m = texture2D(uMask, vUv);
    vec2 px = vec2(1344.0, 2016.0) * vUv, dx = dFdx(px), dy = dFdy(px);
    float lod = max(0.0, 0.5 * log2(max(dot(dx, dx), dot(dy, dy))));
    a = m.r * (1.0 + lod * 0.28);
    a = clamp((a - 0.5) / max(fwidth(a), 0.0001) + 0.5, 0.0, 1.0);
    if (a < 0.04) discard;
    c = texture2D(uMap, vUv).rgb;
    c = mix(c * 0.85, vTint * (c * 1.55 + 0.04), m.g);
  } else if (vKind < 1.5) {
    c = vTint * (0.86 + 0.14 * vUv.y);
    if (vUv.x < 0.03 || vUv.x > 0.97 || vUv.y < 0.03) c *= 0.72;
  } else {
    float s = step(0.5, fract(vUv.x * 4.0));
    c = mix(uA, uB, s) * (0.8 + 0.2 * vUv.y);
    if (vUv.x < 0.03 || vUv.x > 0.97) c = uB;
  }
  gl_FragColor = vec4(c * vShade * uDim, a);
  #include <colorspace_fragment>
}`;

export class Crowd {
  constructor(map, mask) {
    map.colorSpace = THREE.SRGBColorSpace;
    for (const t of [map, mask]) { t.anisotropy = 4; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; }
    this.u = { uMap: { value: map }, uMask: { value: mask }, uT: { value: 0 }, uEx: { value: 0.3 }, uWave: { value: -999 }, uA: { value: new THREE.Color() }, uB: { value: new THREE.Color() }, uDim: { value: 1 },
      uScroll: { value: 0 }, uPer: { value: 130 }, uFar: { value: -104 }, uNear: { value: 30 } };
    this.group = new THREE.Group(); this.sides = new THREE.Group();
    this.meshes = []; this.mood = 0.3; this.kick = 0; this.hush = 0; this.hold = 0; this.share = 1;
  }
  mesh(list, side) {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array([-0.5, 0, 0, 0.5, 0, 0, -0.5, 1, 0, 0.5, 1, 0]), 3));
    g.setIndex([0, 1, 2, 2, 1, 3]);
    // shuffled, so a slower device can show fewer without leaving a hole
    for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
    list.sort((a, b) => (b.kind === 1) - (a.kind === 1));
    const n = list.length, p = new Float32Array(n * 3), w = new Float32Array(n * 4), t = new Float32Array(n * 3);
    list.forEach((f, i) => { p.set(f.p, i * 3); w.set([f.who, f.ph, f.nerve, f.kind], i * 4); t.set([f.tint.r, f.tint.g, f.tint.b], i * 3); });
    g.setAttribute("aPos", new THREE.InstancedBufferAttribute(p, 3));
    g.setAttribute("aWho", new THREE.InstancedBufferAttribute(w, 4));
    g.setAttribute("aTint", new THREE.InstancedBufferAttribute(t, 3));
    g.instanceCount = Math.floor(n * this.share);
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: Object.assign({}, this.u, { uSide: { value: side ? 1 : 0 } }), vertexShader: VERT, fragmentShader: FRAG, alphaToCoverage: true, side: THREE.DoubleSide, toneMapped: false }));
    m.frustumCulled = false; m.userData.n = n;
    this.meshes.push(m);
    return m;
  }
  // tier: the shape of the end stand; sides: the shape of the two side stands; look: club colours and the name to spell out
  seat(tier, sides, look) {
    for (const m of this.meshes) { m.geometry.dispose(); m.material.dispose(); m.parent.remove(m); }
    this.meshes = [];
    const col = (h) => new THREE.Color(h), shirts = look.shirts.map(col), on = col(look.cardOn), off = col(look.cardOff);
    this.u.uA.value.copy(col(look.scarfA)); this.u.uB.value.copy(col(look.scarfB));
    const R = Math.random, one = (p, nerve) => ({ p, who: Math.floor(R() * ROWS), ph: R(), nerve, kind: 0, tint: shirts[Math.floor(R() * shirts.length)] });
    const add = (list, p) => {
      const scarf = R() < 0.1, f = one(p, scarf ? -1 : 0.08 + R() * 0.86);
      list.push(f);
      if (scarf) list.push(Object.assign({}, f, { kind: 2 }));
    };
    // the end stand
    const { RAKE, WIDE, LEN, Y0, Z0, ROWS: rows, SEATS: seats } = tier, list = [];
    const mask = document.createElement("canvas"); mask.width = seats; mask.height = rows;
    const x = mask.getContext("2d"), mid = rows * 0.4;
    x.fillStyle = "#fff"; x.textAlign = "center"; x.textBaseline = "middle"; x.font = "900 17px system-ui, sans-serif";
    x.save(); x.translate(seats / 2, mid); x.scale(Math.min(1.9, (seats * 0.25) / Math.max(1, x.measureText(look.name).width)), 1); x.fillText(look.name, 0, 1); x.restore();
    const md = x.getImageData(0, 0, seats, rows).data, half = seats * 0.145;
    for (let r = 0; r < rows; r++) for (let s = 0; s < seats; s++) {
      if (tier.gap(s, r)) continue;
      const up = ((rows - r - 0.5) / rows) * LEN, px = ((s + 0.5) / seats - 0.5) * WIDE;
      const p = [px + (R() - 0.5) * 0.16, Y0 + up * Math.sin(RAKE), Z0 - up * Math.cos(RAKE)];
      if (look.name && Math.abs(s - seats / 2) < half && Math.abs(r - mid) < 9.5) {
        const lit = md[(r * seats + s) * 4 + 3] > 110;
        list.push({ p: [px, p[1], p[2]], who: 0, ph: R(), nerve: 0.3, kind: 1, tint: lit ? on : off });
      } else if (R() > 0.03) add(list, p);
    }
    this.group.add(this.mesh(list, false));
    const S = sides, sl = [];
    for (const side of [-1, 1]) for (let r = 0; r < S.ROWS; r++) for (let s = 0; s < S.SEATS; s++) {
      if (S.gap(s, r) || R() < 0.05) continue;
      const up = ((S.ROWS - r - 0.5) / S.ROWS) * S.LEN;
      add(sl, [side * (S.X0 + up * Math.cos(S.RAKE)), S.Y0 + up * Math.sin(S.RAKE), ((side > 0 ? s + 0.5 : S.SEATS - s - 0.5) / S.SEATS) * S.PER]);
    }
    this.u.uPer.value = S.PER; this.u.uNear.value = S.NEAR;
    this.sides.add(this.mesh(sl, true));
  }
  thin(share) { this.share = share; for (const m of this.meshes) m.geometry.instanceCount = Math.floor(m.userData.n * share); }
  react(what) {
    if (what === "right") { this.kick = Math.max(this.kick, 0.5); this.hush = 0; }
    else if (what === "wrong") { this.hush = 1.5; this.kick = 0; }
    else if (what === "goal") { this.kick = 0.75; this.hold = 3.5; this.hush = 0; }
    else if (what === "wave") this.waveAt = -95;
  }
  update(dt, scroll, far) {
    this.u.uT.value += dt; this.u.uScroll.value = scroll; this.u.uFar.value = far;
    if (this.hold > 0) this.hold -= dt; else this.kick *= Math.exp(-dt * 1.1);
    this.hush = Math.max(0, this.hush - dt);
    const want = this.hush > 0 ? 0.02 : Math.min(1, 0.3 + this.kick);
    this.mood += (want - this.mood) * Math.min(1, dt * (want > this.mood ? 7 : 3.5));
    this.u.uEx.value = this.mood;
    if (this.waveAt !== undefined) { this.waveAt += dt * 62; this.u.uWave.value = this.waveAt; if (this.waveAt > 140) { this.waveAt = undefined; this.u.uWave.value = -999; } }
  }
}
