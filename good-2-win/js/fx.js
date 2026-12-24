// Effects for the outback world: one-draw-call billboard particles (dust, roost clods, nitro flame),
// nitro speed streaks, and the lens-level post chain (HDR target, bloom, grade, vignette, grain).
// Owned by WORLD. world.js creates both; game.js only ever talks to world.emit / world.update.
import * as THREE from '../vendor/three.module.min.js';

const rnd = Math.random;

// 2x2 atlas: 0 = dust puff A, 1 = dust puff B, 2 = dirt clod, 3 = soft glow. RGB = shading, A = density.
function particleAtlas() {
  const S = 256, cv = document.createElement('canvas'); cv.width = cv.height = S * 2; const g = cv.getContext('2d');
  // noise-eroded puff: a warped radial falloff times fbm, so the shader can eat it away from the thin parts as it ages
  const puff = (ox, oy, seed) => {
    const h = (x, y) => { let n = (x * 374761393 + y * 668265263 + seed * 1442695041) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
    const vn = (x, y) => { const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy); return (h(xi, yi) * (1 - u) + h(xi + 1, yi) * u) * (1 - v) + (h(xi, yi + 1) * (1 - u) + h(xi + 1, yi + 1) * u) * v; };
    const fbm = (x, y) => vn(x, y) * 0.5 + vn(x * 2.03 + 7, y * 2.03 + 3) * 0.27 + vn(x * 4.1 + 13, y * 4.1 + 17) * 0.15 + vn(x * 8.3 + 5, y * 8.3 + 29) * 0.08;
    const im = g.createImageData(S, S), d = im.data;
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const u = x / S, v = y / S, wx = (fbm(u * 3 + 20, v * 3) - 0.5) * 0.3, wy = (fbm(u * 3, v * 3 + 40) - 0.5) * 0.3, dx = (u - 0.5 + wx) * 2, dy = (v - 0.5 + wy) * 2, r = Math.hypot(dx, dy);
      const fall = Math.max(0, 1 - r * 1.08), n = fbm(u * 5.5, v * 5.5), a = Math.min(1, Math.max(0, fall * fall * (3 - 2 * fall) * (0.25 + 1.5 * n))), k = (y * S + x) * 4, c = 215 + 40 * n;
      d[k] = d[k + 1] = d[k + 2] = c; d[k + 3] = a * 255;
    }
    g.putImageData(im, ox, oy);
  };
  puff(0, S, 7); puff(S, S, 131);                       // bottom row of the canvas = atlas row 0
  // clod: a chunky irregular polygon with a lit top edge
  g.save(); g.translate(S / 2, S / 2); g.beginPath();
  const pts = [[-70, -22], [-38, -64], [14, -72], [62, -40], [78, 8], [44, 58], [-10, 70], [-58, 44]]; pts.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.closePath();
  const cg = g.createLinearGradient(-40, -70, 40, 70); cg.addColorStop(0, '#ffffff'); cg.addColorStop(0.45, '#c9c9c9'); cg.addColorStop(1, '#7a7a7a'); g.fillStyle = cg; g.fill(); g.restore();
  // glow
  const gg = g.createRadialGradient(S * 1.5, S / 2, 0, S * 1.5, S / 2, S / 2); gg.addColorStop(0, 'rgba(255,255,255,1)'); gg.addColorStop(0.25, 'rgba(255,255,255,0.55)'); gg.addColorStop(0.6, 'rgba(255,255,255,0.12)'); gg.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gg; g.fillRect(S, 0, S, S);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.NoColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return t;
}

export function createFx(scene, renderer, { tier = 2, hdr = true } = {}) {
  const lum = hdr ? 1 : 0.5;                                   // without the post chain the built-in tone curve runs per sprite: keep dust from glowing
  const N = tier >= 2 ? 1500 : tier === 1 ? 900 : 440;
  const TRAIL_GAP = tier >= 2 ? 0.42 : tier === 1 ? 0.62 : 0.95, TRAIL_LIFE = tier >= 1 ? 2.6 : 1.8, trailEvery = tier >= 2 ? 1 : tier === 1 ? 2 : 3, clodMul = tier >= 2 ? 3 : tier === 1 ? 2 : 1;
  const base = new THREE.PlaneGeometry(1, 1), geo = new THREE.InstancedBufferGeometry();
  geo.index = base.index; geo.setAttribute('position', base.attributes.position); geo.setAttribute('uv', base.attributes.uv);
  const iPos = new Float32Array(N * 3), iSR = new Float32Array(N * 4), iCol = new Float32Array(N * 4), iAge = new Float32Array(N).fill(-1);
  const aPos = new THREE.InstancedBufferAttribute(iPos, 3), aSR = new THREE.InstancedBufferAttribute(iSR, 4), aCol = new THREE.InstancedBufferAttribute(iCol, 4), aAge = new THREE.InstancedBufferAttribute(iAge, 1);
  for (const a of [aPos, aSR, aCol, aAge]) a.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('iPos', aPos); geo.setAttribute('iSR', aSR); geo.setAttribute('iCol', aCol); geo.setAttribute('iAge', aAge); geo.instanceCount = N;
  const atlas = particleAtlas();
  const mat = new THREE.ShaderMaterial({
    uniforms: { map: { value: atlas }, sunS: { value: new THREE.Vector2(-0.72, 0.6) } }, transparent: true, depthWrite: false, toneMapped: true,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
    vertexShader: `attribute vec3 iPos; attribute vec4 iSR; attribute vec4 iCol; attribute float iAge; varying vec2 vUv; varying vec4 vCol; varying float vAdd; varying vec3 vQ;
      void main(){ vec4 mv = viewMatrix * vec4(iPos, 1.0); float fr = floor(iSR.z + 0.5); float add = step(3.5, fr); fr -= add * 4.0;
        float c = cos(iSR.y), s = sin(iSR.y); vec2 p = position.xy * iSR.x; p.x *= iSR.w; p = vec2(c * p.x - s * p.y, s * p.x + c * p.y); mv.xy += p; vQ = vec3(p / max(iSR.x, 1e-4), iAge);
        gl_Position = projectionMatrix * mv; vUv = (uv + vec2(mod(fr, 2.0), floor(fr * 0.5))) * 0.5; vCol = iCol; vAdd = add; }`,
    fragmentShader: `uniform sampler2D map; uniform vec2 sunS; varying vec2 vUv; varying vec4 vCol; varying float vAdd; varying vec3 vQ;
      void main(){ vec4 t = texture2D(map, vUv); float dustK = step(0.0, vQ.z), er = max(vQ.z, 0.0) * 0.5;
        float a = mix(t.a, smoothstep(er, er + 0.62, t.a), dustK) * vCol.a; if (a < 0.003) discard;
        float sh = 1.0 + dustK * (dot(vQ.xy, sunS) * 0.9 + (t.a - 0.5) * 0.25);            // lit from the sun side, thin edges a touch darker
        gl_FragColor = vec4(vCol.rgb * t.rgb * sh * a, a * (1.0 - vAdd));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.renderOrder = 6; scene.add(mesh);

  const vel = new Float32Array(N * 3), life = new Float32Array(N), max = new Float32Array(N), kind = new Uint8Array(N), grow = new Float32Array(N), rotv = new Float32Array(N), alpha = new Float32Array(N), drag = new Float32Array(N);
  let next = 0, time = 0;
  // kinds: 0 dust (drag, slow rise), 1 clod (ballistic), 2 flame (additive, shrinks)
  function spawn(k, x, y, z, vx, vy, vz, size, lifeS, a, r, g, b, frame, gr = 0, dr = 1.6, stretch = 1) {
    const i = next; next = (next + 1) % N;
    iPos[i * 3] = x; iPos[i * 3 + 1] = y; iPos[i * 3 + 2] = z; vel[i * 3] = vx; vel[i * 3 + 1] = vy; vel[i * 3 + 2] = vz;
    iSR[i * 4] = size; iSR[i * 4 + 1] = rnd() * 6.283; iSR[i * 4 + 2] = frame; iSR[i * 4 + 3] = stretch;
    iCol[i * 4] = r; iCol[i * 4 + 1] = g; iCol[i * 4 + 2] = b; iCol[i * 4 + 3] = 0;
    iAge[i] = k === 0 ? 0 : -1; kind[i] = k; life[i] = max[i] = lifeS; grow[i] = gr; alpha[i] = a; drag[i] = dr; rotv[i] = (rnd() - 0.5) * (k === 1 ? 14 : 0.7);
    if (stretch > 2) { iSR[i * 4 + 1] = 0; rotv[i] = 0; }
    if (k === 1) { iSR[i * 4 + 1] = Math.atan2(vy, vx); rotv[i] = 0; }
    return i;
  }
  // sunlit dust is a warm peach, a little over 1.0 so the bloom catches the thick parts
  let DC = [1.2, 0.7, 0.4], CC = [0.82, 0.27, 0.09];
  const dustCol = () => { const j = (0.88 + rnd() * 0.24) * lum; return [DC[0] * j, DC[1] * j, DC[2] * j]; };
  const clodCol = () => { const j = 0.7 + rnd() * 0.7; return [CC[0] * j, CC[1] * j, CC[2] * j]; };
  let PX = null, lightFn = null;                                // the player's x (sight line) and the dusk floodlight pools
  const rival = z => z < -0.7;
  function dust(x, y, z, vx, vy, size, lifeS, a, gr, dr = 1.6, dark = 0) { const c = dustCol(); if (rival(z)) { a *= 0.5; size *= 0.74; lifeS *= 0.62; } if (lightFn) { const lf = lightFn(x); c[0] *= lf; c[1] *= lf * 0.96; c[2] *= lf * 0.86; } if (dark) { const j = lum * (0.8 + rnd() * 0.3); c[0] += (CC[0] * j - c[0]) * dark; c[1] += (CC[1] * j - c[1]) * dark; c[2] += (CC[2] * j - c[2]) * dark; } spawn(0, x + (rnd() - 0.5) * 0.3, y + rnd() * 0.15, z + (rnd() - 0.5) * 0.5, vx, vy, (rnd() - 0.5) * 0.7, size, lifeS, a, c[0], c[1], c[2], rnd() < 0.5 ? 0 : 1, gr, dr); }
  function clod(x, y, z, vx, vy, big = 1) { const c = clodCol(); spawn(1, x + (rnd() - 0.5) * 0.2, y + rnd() * 0.1, z + (rnd() - 0.5) * 0.35, vx, vy, (rnd() - 0.5) * 3.2, (0.045 + rnd() * rnd() * 0.11) * big, 1.6, 1, c[0], c[1], c[2], 2, 0, 0.25, 1.5 + rnd() * 1.1); }

  const lanes = new Map(); let lips = [], trackLen = 0;
  const lane = z => { const k = Math.round(z * 4); let l = lanes.get(k); if (!l) lanes.set(k, l = { n: 0, acc: 0, t: -9, x: 0, y: 0, z, vx: 0, vy: 0, live: false }); return l; };

  // shop flame colours: a hex tint gives [hot core, cooler tail]; the stock orange keeps the blue-white core that cools to orange
  const tints = new Map(), HOT0 = [0.3, 0.7, 1.9], COOL0 = [1.6, 0.5, 0.1], EMB0 = [2.2, 1.0, 0.25];
  function flameOf(hex) { if (!hex || typeof hex !== 'string' || /^#?ff7a3d$/i.test(hex)) return null; let t = tints.get(hex); if (!t) { const c = new THREE.Color(hex), m = Math.max(c.r, c.g, c.b, 0.05), r = c.r / m, g = c.g / m, b = c.b / m;
    t = { hot: [0.5 + r * 1.5, 0.5 + g * 1.5, 0.5 + b * 1.5], cool: [r * 1.7 + 0.03, g * 1.7 + 0.03, b * 1.7 + 0.03], emb: [r * 2.3, g * 2.3, b * 2.3] }; tints.set(hex, t); } return t; }
  function emit(type, x, y, z, vx, vy, n = 1, power = 1, tint = null) {
    if (type === 'dust') {
      if (n >= 4) {                                           // landing or crash: a ring of dust that rolls out along the ground
        const m = Math.round(n * (tier >= 1 ? 1.5 : 0.8) * (rival(z) ? 0.5 : 1));
        for (let i = 0; i < m; i++) { const d = i % 2 ? 1 : -1, sp = (1.8 + rnd() * 3.4) * power; dust(x + d * 0.3, y - 0.05, z, vx * 0.4 + d * sp, 0.25 + rnd() * 0.9 * power, 0.5 + rnd() * 0.4, 1.0 + rnd() * 0.9, 0.34, 1.5 + rnd(), 2.6); }
        for (let i = 0; i < 3; i++) dust(x, y + 0.2, z, vx * 0.5 + (rnd() - 0.5) * 1.5, 1.2 + rnd() * 1.6 * power, 0.8 * power, 1.6 + rnd(), 0.3, 1.4, 1.5);
        for (let i = 0; i < m * clodMul / 2; i++) clod(x, y, z, vx * 0.5 + (rnd() - 0.5) * 7, 2 + rnd() * 4.5 * power);
        return;
      }
      // the hanging trail: one continuous billow. Puffs are laid every `gap` metres of travel (not per frame), big enough to overlap three deep
      const l = lane(z), gap = TRAIL_GAP * Math.max(1, power * 0.9), dx = x - (l.tx ?? x), dy = y - (l.ty ?? y), dist = Math.hypot(dx, dy), fresh = time - (l.tt ?? -9) < 0.3 && dist < 6; l.tt = time;
      if (!fresh) { l.tx = x; l.ty = y; l.acc = gap; }
      l.acc = (l.acc || 0) + dist; 
      while (l.acc >= gap) { l.acc -= gap; const f = dist > 1e-3 ? 1 - Math.min(1, Math.max(0, l.acc / dist)) : 1, px = (l.tx ?? x) + dx * f, py = (l.ty ?? y) + dy * f;
        dust(px + (rnd() - 0.5) * 0.25, py + (rival(z) ? 0.06 : 0.18) + rnd() * 0.22, z, vx + 0.3 + (rnd() - 0.5) * 0.9, 0.35 + rnd() * 0.7, (1.0 + rnd() * 0.45) * Math.min(1.5, power), TRAIL_LIFE * (0.8 + rnd() * 0.5), 0.17 + rnd() * 0.06, 1.0 + rnd() * 0.7, 1.2); }
      l.tx = x; l.ty = y;
    } else if (type === 'roost') {
      const l = lane(z); l.t = time; l.x = x; l.y = y; l.vx = vx; l.vy = vy; l.live = true;
      for (let i = 0; i < n * clodMul + 1; i++) { const sp = 0.4 + rnd() * 1.1, an = (rnd() - 0.5) * 0.85 + 0.12, c = Math.cos(an), s = Math.sin(an); clod(x, y, z, (vx * c - vy * s) * sp, (vx * s + vy * c) * sp + rnd() * 1.5); }
      l.n = (l.n || 0) + 1; if (tier >= 1 || (l.n & 1)) { const sp = 0.3 + rnd() * 0.5; dust(x, y + 0.05, z, vx * sp, vy * sp + 0.4, 0.5, 0.7 + rnd() * 0.5, 0.2, 2.8, 2.0, 0.45); if (n > 1) dust(x - 0.3, y + 0.3, z, vx * sp * 1.4, vy * sp * 1.3, 0.7, 0.9 + rnd() * 0.4, 0.16, 3.0, 1.8, 0.3); }
    } else if (type === 'spark') {                           // nitro flame: blue-white core that cools to orange; it rides along with the bike
      const F = flameOf(tint), H = F ? F.hot : HOT0, Cc = F ? F.cool : COOL0, E = F ? F.emb : EMB0; const l = lane(z), gap = time - (l.st || -9); if (gap > 0.004 && gap < 0.2) l.sv = Math.max(0, Math.min(45, (x - l.sx) / gap)); else if (gap >= 0.2) l.sv = 0; l.st = time; l.sx = x; const bv = l.sv || 0;
      for (let i = 0; i < n; i++) {
        const hot = rnd() < 0.55;
        spawn(2, x + (rnd() - 0.5) * 0.08, y + (rnd() - 0.5) * 0.08, z + (rnd() - 0.5) * 0.12, bv + vx * (0.5 + rnd() * 0.9), vy + (rnd() - 0.5) * 1.6, (rnd() - 0.5), hot ? 0.34 : 0.5, 0.12 + rnd() * 0.16, hot ? 0.9 : 0.5, hot ? H[0] : Cc[0], hot ? H[1] : Cc[1], hot ? H[2] : Cc[2], 7, -0.5, 0.4, 2.6);
      }
      if (rnd() < 0.35) spawn(2, x, y, z, vx * 0.4 + (rnd() - 0.5) * 3, vy + rnd() * 3, (rnd() - 0.5) * 2, 0.06, 0.35 + rnd() * 0.3, 1, E[0], E[1], E[2], 7, 0, 0.6);
    }
  }

  function takeoff(l) {                                       // the rear tyre just left a lip under power: throw a proper fan
    const m = tier >= 2 ? 22 : tier === 1 ? 14 : 8;
    for (let i = 0; i < m; i++) { const sp = 0.5 + rnd() * 1.2, an = (rnd() - 0.5) * 0.8, c = Math.cos(an), s = Math.sin(an); clod(l.x, l.y, l.z, (l.vx * c - l.vy * s) * sp, (l.vx * s + l.vy * c) * sp + 1 + rnd() * 2, 1.3); }
    for (let i = 0; i < m / 3; i++) { const sp = 0.25 + rnd() * 0.5; dust(l.x, l.y + 0.1, l.z, l.vx * sp, l.vy * sp + 0.5, 0.45, 1.3 + rnd() * 1.2, 0.3, 1.7, 1.6); }
  }

  // nitro speed streaks: a handful of long soft additive slivers rushing past the lens
  const SN = tier >= 1 ? 18 : 10;
  const sTex = (() => { const cv = document.createElement('canvas'); cv.width = 128; cv.height = 16; const g = cv.getContext('2d'); const gr = g.createLinearGradient(0, 0, 128, 0); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.7, 'rgba(255,255,255,0.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 16); g.globalCompositeOperation = 'destination-in'; const gv = g.createLinearGradient(0, 0, 0, 16); gv.addColorStop(0, 'rgba(0,0,0,0)'); gv.addColorStop(0.5, 'rgba(0,0,0,1)'); gv.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gv; g.fillRect(0, 0, 128, 16); return new THREE.CanvasTexture(cv); })();
  const sMat = new THREE.MeshBasicMaterial({ map: sTex, color: new THREE.Color(1.6, 1.25, 0.9), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  const streaks = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), sMat, SN); streaks.frustumCulled = false; streaks.renderOrder = 7; streaks.visible = false; scene.add(streaks);
  const sData = []; for (let i = 0; i < SN; i++) sData.push({ x: rnd() * 50 - 25, y: rnd() * 3.6 - 1.6, z: rnd() * 9 - 3, l: 1.6 + rnd() * 2.8, w: 0.1 + rnd() * 0.1, v: 55 + rnd() * 40 });
  const M = new THREE.Matrix4();

  function update(dt, cam, focus, nitro, track) {
    time += dt;
    if (track && track.length !== trackLen) { trackLen = track.length; lips = track.marks.filter(m => m.type === 'lip').map(m => m.x); }
    for (const l of lanes.values()) {
      if (!l.live || time - l.t < 0.075) continue; l.live = false;
      if (!trackLen || Math.hypot(l.vx, l.vy) < 5) continue;
      const lx = ((l.x % trackLen) + trackLen) % trackLen; for (const p of lips) { const d = lx - p; if (d > -2.2 && d < 1.6) { takeoff(l); break; } }
    }
    for (let i = 0; i < N; i++) {
      if (life[i] <= 0) continue;
      life[i] -= dt; const i3 = i * 3, i4 = i * 4;
      if (life[i] <= 0) { iCol[i4 + 3] = 0; iSR[i4] = 0; continue; }
      const u = life[i] / max[i], k = kind[i];
      iPos[i3] += vel[i3] * dt; iPos[i3 + 1] += vel[i3 + 1] * dt; iPos[i3 + 2] += vel[i3 + 2] * dt; iSR[i4 + 1] += rotv[i] * dt;
      const d = Math.max(0, 1 - drag[i] * dt);
      if (k === 1) {
        vel[i3] *= d; vel[i3 + 1] -= 15 * dt; iCol[i4 + 3] = Math.min(1, u * 6); iSR[i4 + 1] = Math.atan2(vel[i3 + 1], vel[i3]);
        if (track && vel[i3 + 1] < 0 && iPos[i3 + 1] < track.heightAt(iPos[i3]) + 0.03) { life[i] = 0; iCol[i4 + 3] = 0; iSR[i4] = 0; if (tier >= 1 && rnd() < 0.22) dust(iPos[i3], iPos[i3 + 1], iPos[i3 + 2], vel[i3] * 0.15, 0.3, 0.22, 0.6, 0.22, 1.2, 2); }
      } else if (k === 2) {
        vel[i3] *= d; vel[i3 + 1] *= d; iSR[i4] = Math.max(0.02, iSR[i4] + grow[i] * dt); iCol[i4 + 3] = alpha[i] * u * u;
        if (iCol[i4 + 2] > 0.6) { iCol[i4] += dt * 7; iCol[i4 + 2] -= dt * 9; }          // blue core cools towards orange
      } else if (k === 0) {
        vel[i3] *= d; vel[i3 + 1] = vel[i3 + 1] * d + 0.22 * dt; vel[i3 + 2] *= d; iSR[i4] += grow[i] * dt * (0.35 + 0.65 * u); iAge[i] = 1 - u;
        let al = alpha[i] * Math.min(1, (1 - u) * 7) * Math.min(1, u * 1.6);
        if (PX !== null) {                                    // keep the race readable: thin anything level with or ahead of the player, and anything drifting towards the lens
          const ax = iPos[i3] - PX; if (ax > -1.0) al *= 1 - 0.66 * Math.min(1, (ax + 1.0) / 1.6);
          const zc = iPos[i3 + 2]; if (zc > 0.3) al *= Math.max(0.2, 1 - (zc - 0.3) * 1.5);
        }
        iCol[i4 + 3] = Math.min(al, 0.3);
      } else if (k === 3) {                                   // confetti: light, draggy, tumbling
        vel[i3] = vel[i3] * d + Math.sin(time * 5 + i) * 2.2 * dt; vel[i3 + 1] = vel[i3 + 1] * d - 4.2 * dt; vel[i3 + 2] *= d; iSR[i4 + 3] = 0.35 + 0.65 * Math.abs(Math.sin(time * 9 + i * 1.7)); iCol[i4 + 3] = Math.min(1, u * 5);
      }
    }
    aPos.needsUpdate = true; aSR.needsUpdate = true; aCol.needsUpdate = true; aAge.needsUpdate = true;
    sMat.opacity += ((nitro ? 0.42 : 0) - sMat.opacity) * Math.min(1, dt * 7);
    streaks.visible = sMat.opacity > 0.02;
    if (streaks.visible) {
      for (let i = 0; i < SN; i++) { const s = sData[i]; s.x -= s.v * dt; if (s.x < -28) { s.x = 26 + rnd() * 8; s.y = rnd() * 3.6 - 1.6; s.z = rnd() * 9 - 3; }
        M.makeScale(s.l, s.w, 1); M.setPosition(focus.x + s.x, focus.y + s.y, s.z); streaks.setMatrixAt(i, M); }
      streaks.instanceMatrix.needsUpdate = true;
    }
  }
  // one-shot bursts for race events (perfect landing, big trick, nitro hit, finish, hard landing, crash)
  function glints(x, y, z, n, speed, r, g, b) { for (let i = 0; i < n; i++) { const a = rnd() * 6.283, sp = speed * (0.3 + rnd()); spawn(2, x + (rnd() - 0.5) * 0.6, y + (rnd() - 0.5) * 0.6, z + (rnd() - 0.5) * 0.8, Math.cos(a) * sp, Math.sin(a) * sp + 1.5, (rnd() - 0.5) * 2, 0.1 + rnd() * 0.16, 0.5 + rnd() * 0.6, 1, r, g, b, 7, -0.1, 1.6); } }
  const FW = [[3.2, 1.2, 0.3], [0.5, 2.2, 3.2], [3.0, 2.6, 0.8], [3.2, 0.6, 1.6], [0.8, 3.0, 1.4]], CF = [[1.3, 0.45, 0.12], [1.2, 1.2, 1.1], [0.1, 0.75, 0.75], [1.3, 1.0, 0.15], [0.2, 0.5, 1.3]]; let fwi = 0;
  function event(kind, x, y, z, k = 1, tint = null) {
    const m = tier >= 2 ? 1 : tier === 1 ? 0.7 : 0.4;
    if (kind === 'perfect') glints(x, y + 0.5, z, 16 * m, 4, 3.2, 2.3, 0.7);
    else if (kind === 'bigtrick') glints(x, y, z, (14 + 22 * k) * m, 6, 3.2, 1.9, 0.6);
    else if (kind === 'finish') { glints(x, y + 1, z, 40 * m * k, 8, 3.2, 2.4, 0.9); glints(x, y + 1, z, 20 * m * k, 6, 3.0, 0.9, 0.3); }
    else if (kind === 'nitro' || kind === 'boost') { const F = flameOf(tint), H = F ? F.hot : [0.4, 0.8, 1.9]; for (let i = 0; i < 12 * m; i++) spawn(2, x - 0.8, y - 0.1, z, -5 - rnd() * 9, (rnd() - 0.5) * 3, (rnd() - 0.5) * 2, 0.4, 0.2 + rnd() * 0.2, 0.8, H[0], H[1], H[2], 7, -0.5, 3, 2.6); for (let i = 0; i < 5 * m; i++) dust(x - 0.9, y - 0.5, z, -2 - rnd() * 3, 0.4 + rnd(), 0.6, 1 + rnd(), 0.28, 1.8, 2); }
    else if (kind === 'land') { for (let i = 0; i < (4 + 8 * k) * m; i++) { const d = i % 2 ? 1 : -1; const c = dustCol(); spawn(0, x + d * 0.4, y + 0.12, z + (rnd() - 0.5) * 0.8, d * (3 + rnd() * 5) * (0.5 + k), 0.15 + rnd() * 0.3, (rnd() - 0.5), 0.45, 0.6 + rnd() * 0.5, 0.26, c[0], c[1], c[2], rnd() < 0.5 ? 0 : 1, 1.6, 3.2, 2.2); } }
    else if (kind === 'firework') { const n = Math.round((40 + 40 * k) * m); for (let i = 0; i < n; i++) { const a = rnd() * 6.283, el = (rnd() - 0.5) * 3.1, sp = (5 + 5 * k) * (0.75 + rnd() * 0.3) * Math.cos(el); spawn(2, x, y, z, Math.cos(a) * sp, Math.sin(a) * sp + 1.2, Math.sin(el) * 3, 0.3 + rnd() * 0.24, 0.9 + rnd() * 0.7, 1, FW[fwi % FW.length][0], FW[fwi % FW.length][1], FW[fwi % FW.length][2], 7, -0.06, 1.9); } spawn(2, x, y, z, 0, 0, 0, 3.2, 0.28, 0.9, 2.4, 2.0, 1.5, 7, 4, 0); fwi++; }
    else if (kind === 'confetti') { const n = Math.round((26 + 30 * k) * m); for (let i = 0; i < n; i++) { const c = CF[(rnd() * CF.length) | 0], j = spawn(3, x + (rnd() - 0.5) * 0.4, y, z + (rnd() - 0.5) * 2.5, (rnd() - 0.5) * 9, 5 + rnd() * 8, (rnd() - 0.5) * 2, 0.17 + rnd() * 0.12, 2.6 + rnd() * 1.6, 1, c[0] * lum, c[1] * lum, c[2] * lum, 2, 0, 1.5, 1); rotv[j] = (rnd() - 0.5) * 16; } }
    else if (kind === 'crash') { for (let i = 0; i < 14 * m; i++) clod(x, y - 0.3, z, (rnd() - 0.5) * 9, 2 + rnd() * 6, 1.3); }
  }
  function clear() { PX = null; life.fill(0); iCol.fill(0); iSR.fill(0); lanes.clear(); aPos.needsUpdate = aSR.needsUpdate = aCol.needsUpdate = true; }
  return { emit, event, update, clear, setPlayer(x) { PX = x; }, setLight(f) { lightFn = f; }, setColours(d, c) { DC = d; CC = c; }, count: N, dispose() { scene.remove(mesh, streaks); geo.dispose(); mat.dispose(); atlas.dispose(); streaks.geometry.dispose(); sMat.dispose(); sTex.dispose(); } };
}

// ---------------------------------------------------------------------------------------------------------------
// Post: scene -> half-float target (MSAA on the top tier) -> bloom pyramid -> one composite pass that does
// exposure, filmic tone curve, grade, vignette, grain and the sRGB encode.
const FS_VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const fsMat = (frag, uniforms) => new THREE.ShaderMaterial({ vertexShader: FS_VERT, fragmentShader: frag, uniforms, depthTest: false, depthWrite: false, toneMapped: false });

export function createPost(renderer, { tier = 2 } = {}) {
  const gl = renderer.getContext(), ok = tier >= 1 && renderer.capabilities.isWebGL2 !== false && !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
  if (!ok) return { ok: false, render() {}, uniforms: null, dispose() {} };
  const bloomOn = tier >= 2;
  const mk = (samples, depth) => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: depth, stencilBuffer: false, samples, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false });
  const rtScene = mk(tier >= 2 ? 4 : 2, true), levels = bloomOn ? [mk(0, false), mk(0, false), mk(0, false)] : [], temps = bloomOn ? [mk(0, false), mk(0, false), mk(0, false)] : [];
  const tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); tri.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
  const quad = new THREE.Mesh(tri, null); quad.frustumCulled = false; const fsScene = new THREE.Scene(); fsScene.add(quad); const fsCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const bright = fsMat(`uniform sampler2D tMap; uniform vec2 px; uniform float thr; varying vec2 vUv;
    vec3 tap(vec2 o){ vec3 c = min(texture2D(tMap, vUv + o * px).rgb, vec3(24.0)); float l = dot(c, vec3(0.2126, 0.7152, 0.0722)); float w = max(l - thr, 0.0) / max(l, 1e-4); return c * w / (1.0 + l * 0.35); }
    void main(){ gl_FragColor = vec4((tap(vec2(-1.0, -1.0)) + tap(vec2(1.0, -1.0)) + tap(vec2(-1.0, 1.0)) + tap(vec2(1.0, 1.0))) * 0.25, 1.0); }`, { tMap: { value: null }, px: { value: new THREE.Vector2() }, thr: { value: 1.05 } });
  const blur = fsMat(`uniform sampler2D tMap; uniform vec2 dir; varying vec2 vUv;
    void main(){ vec3 c = texture2D(tMap, vUv).rgb * 0.227027; c += (texture2D(tMap, vUv + dir * 1.384615).rgb + texture2D(tMap, vUv - dir * 1.384615).rgb) * 0.316216; c += (texture2D(tMap, vUv + dir * 3.230769).rgb + texture2D(tMap, vUv - dir * 3.230769).rgb) * 0.070270; gl_FragColor = vec4(c, 1.0); }`, { tMap: { value: null }, dir: { value: new THREE.Vector2() } });
  const copy = fsMat('uniform sampler2D tMap; varying vec2 vUv; void main(){ gl_FragColor = vec4(texture2D(tMap, vUv).rgb, 1.0); }', { tMap: { value: null } });
  const U = { tScene: { value: rtScene.texture }, tB0: { value: null }, tB1: { value: null }, tB2: { value: null }, bloom: { value: bloomOn ? 0.55 : 0 }, exposure: { value: 1.0 }, time: { value: 0 }, nitro: { value: 0 }, flash: { value: 0 },
    vignette: { value: 0.34 }, grain: { value: 0.028 }, saturation: { value: 0.98 }, contrast: { value: 1.06 }, res: { value: new THREE.Vector2(1, 1) } };
  const final = fsMat(`uniform sampler2D tScene, tB0, tB1, tB2; uniform float bloom, exposure, time, nitro, flash, vignette, grain, saturation, contrast; uniform vec2 res; varying vec2 vUv;
    float hash(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
    vec3 film(vec3 x){ return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
    void main(){
      vec2 d = vUv - 0.5; float r2 = dot(d, d);
      vec3 c;
      if (nitro > 0.01) { vec2 o = d * r2 * 0.011 * nitro; c = vec3(texture2D(tScene, vUv - o).r, texture2D(tScene, vUv).g, texture2D(tScene, vUv + o).b); }
      else c = texture2D(tScene, vUv).rgb;
      ${bloomOn ? 'c += (texture2D(tB0, vUv).rgb * 0.5 + texture2D(tB1, vUv).rgb * 0.3 + texture2D(tB2, vUv).rgb * 0.2) * bloom * (1.0 + flash);' : ''}
      c *= exposure * (1.0 + flash * 0.22) * (1.0 - vignette * smoothstep(0.08, 0.62, r2 * (1.0 + nitro * 0.5)));
      c = film(c);
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c = mix(vec3(l), c, saturation);
      c = (c - 0.5) * contrast + 0.5;
      c += (vec3(0.006, 0.0, 0.016) * (1.0 - l) + vec3(0.012, 0.004, -0.012) * l);       // cool shadows, warm highlights
      c = pow(max(c, 0.0), vec3(1.0 / 2.2));
      c += (hash(gl_FragCoord.xy + fract(time) * 311.0) - 0.5) * grain;
      gl_FragColor = vec4(c, 1.0);
    }`, U);
  let W = 0, H = 0; const size = new THREE.Vector2();
  function resize() {
    renderer.getDrawingBufferSize(size); if (size.x === W && size.y === H) return; W = size.x; H = size.y;
    rtScene.setSize(W, H); U.res.value.set(W, H);
    levels.forEach((l, i) => { const w = Math.max(2, W >> (i + 2)), h = Math.max(2, H >> (i + 2)); l.setSize(w, h); temps[i].setSize(w, h); });
  }
  const pass = (m, target, render) => { quad.material = m; renderer.setRenderTarget(target); render(fsScene, fsCam); };
  function render(scene, camera, rawRender, dt = 0.016) {
    resize(); U.time.value += dt;
    const tm = renderer.toneMapping; renderer.toneMapping = THREE.NoToneMapping;
    renderer.setRenderTarget(rtScene); rawRender(scene, camera);
    if (bloomOn) {
      let src = rtScene;
      levels.forEach((l, i) => {
        const t = temps[i];
        if (i === 0) { bright.uniforms.tMap.value = src.texture; bright.uniforms.px.value.set(1 / W, 1 / H); pass(bright, t, rawRender); }
        else { copy.uniforms.tMap.value = src.texture; pass(copy, t, rawRender); }
        blur.uniforms.tMap.value = t.texture; blur.uniforms.dir.value.set(1 / l.width, 0); pass(blur, l, rawRender);
        blur.uniforms.tMap.value = l.texture; blur.uniforms.dir.value.set(0, 1 / l.height); pass(blur, t, rawRender);
        blur.uniforms.tMap.value = t.texture; blur.uniforms.dir.value.set(1.6 / l.width, 0); pass(blur, l, rawRender);
        src = l;
      });
      U.tB0.value = levels[0].texture; U.tB1.value = levels[1].texture; U.tB2.value = levels[2].texture;
    }
    pass(final, null, rawRender);
    renderer.toneMapping = tm;
  }
  return { ok: true, render, uniforms: U, dispose() { rtScene.dispose(); levels.forEach(l => l.dispose()); temps.forEach(l => l.dispose()); tri.dispose(); for (const m of [bright, blur, copy, final]) m.dispose(); } };
}
