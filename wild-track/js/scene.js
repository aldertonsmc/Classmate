// Wild Track: the 3D habitat, the animal and the camera lens.
import * as THREE from "../vendor/three.module.min.js";
import { GLTFLoader } from "../vendor/jsm/loaders/GLTFLoader.js";

const BASE = new URL("../assets/", import.meta.url).href;
const D2R = Math.PI / 180;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const ease = (t) => t * t * (3 - 2 * t);

// Models come from several makers and face different ways. yaw turns each to face +Z; lift raises its feet to the ground.
const FIX = {
  dragonfly: { yaw: 0 }, dragonfly_red: { yaw: 0 }, butterfly: { yaw: 0 }, seagull: { yaw: 0 }, crab_animated: { yaw: 0 },
  owl: { yaw: 0 }, polar_bear: { yaw: 180, face: true }, crocodile: { tint: 1.9 },
  starfish: { yaw: 0 }, jellyfish: { yaw: 0 }, octopus: { yaw: 0 }, manta_ray: { yaw: 0 },
};

const gltf = new GLTFLoader(), texl = new THREE.TextureLoader();
// Some hosts cannot serve .glb files. There the same bytes are stored as text in a .json file beside each model.
const PACKED = document.documentElement.dataset.pack === "json";
async function loadGLB(url) {
  if (!PACKED) return gltf.loadAsync(url);
  const j = await (await fetch(url.replace(/\.glb$/, ".json"))).json(), bin = atob(j.b), bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return gltf.parseAsync(bytes.buffer, "");
}
let renderer, canvas, scene, camera, clock, sun, hemi;
let hab = null;            // the loaded habitat
let pet = null;            // the animal in front of the lens
let motes = null, water = null;
const view = { yaw: 0, pitch: 0, baseYaw: 0, fov: 40, fovWide: 50, fovTele: 12, zoom: 0, zoomTo: 0, aimX: 0, aimY: 0, sway: 0, camH: 1, lookH: 0.8 };
let onFrame = null, running = false, slow = 0, ratio = 1;

export function init(cv) {
  canvas = cv;
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  ratio = Math.min(window.devicePixelRatio || 1, 2);
  camera = new THREE.PerspectiveCamera(40, 1, 0.03, 400);
  clock = new THREE.Clock();
  resize();
  new ResizeObserver(resize).observe(canvas);
}
export function resize() {
  if (!renderer) return;
  const w = canvas.clientWidth || 300, h = canvas.clientHeight || 300;
  renderer.setPixelRatio(ratio); renderer.setSize(w, h, false);
  camera.aspect = w / h; camera.updateProjectionMatrix();
  if (pet) frameFor(pet);
}

function seeded(seed) { return () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }; }

export async function loadHabitat(id, progress = () => {}) {
  if (hab && hab.id === id) return hab;
  disposeHabitat();
  const base = BASE + "habitats/" + id + "/";
  const M = await (await fetch(base + "manifest.json")).json();
  const total = 5 + M.props.length; let done = 0; const tick = () => progress(++done / total);
  const S = new THREE.Scene();
  const load = (f) => texl.loadAsync(base + f).then((t) => (tick(), t));
  const [sky, env, gc, gn, gr] = await Promise.all([load("sky.jpg"), load("env.jpg"), load(M.ground.color), load(M.ground.normal), load(M.ground.roughness)]);
  for (const t of [sky, env]) { t.mapping = THREE.EquirectangularReflectionMapping; t.colorSpace = THREE.SRGBColorSpace; }
  S.background = sky; S.backgroundBlurriness = 0.03;
  S.environment = M.water ? sky : env; S.environmentIntensity = M.sky.envIntensity;
  S.fog = new THREE.FogExp2(M.sky.fogColor, M.sky.fogDensityExp2);
  const yaw = M.sky.bestViewYawDeg * D2R, dir = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw)), right = new THREE.Vector3(dir.z, 0, -dir.x);
  const camPos = dir.clone().multiplyScalar(-6);
  // sun, kept at least 14 degrees up so shadows stay readable
  const sd = new THREE.Vector3(...M.sky.sunDir), el = Math.max(sd.y, Math.sin(14 * D2R));
  const sdir = new THREE.Vector3(sd.x, 0, sd.z).normalize().multiplyScalar(Math.sqrt(1 - el * el)).setY(el);
  sun = new THREE.DirectionalLight(M.sky.sunColor, M.sky.sunIntensity);
  sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03; sun.shadow.radius = 4;
  S.add(sun, sun.target);
  { const fill = new THREE.DirectionalLight(0xfff6e6, 0.9); fill.position.copy(dir).multiplyScalar(-10).setY(4); S.add(fill); } // a soft light from behind the camera, so no animal is a dark shape
  hemi = new THREE.HemisphereLight(M.underwater ? 0xbfefff : 0xffffff, M.underwater ? 0x1a5570 : 0x777066, M.underwater ? 0.9 : 0.35); S.add(hemi);
  // ground: a disc that fades into the photograph at its edge
  for (const t of [gc, gn, gr]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(40 / M.ground.tileSizeM, 40 / M.ground.tileSizeM); t.anisotropy = 4; }
  gc.colorSpace = THREE.SRGBColorSpace;
  const R = M.ground.discRadiusM, gg = new THREE.RingGeometry(0.001, R, 64, 10);
  { const p = gg.attributes.position, c = new Float32Array(p.count * 4);
    for (let i = 0; i < p.count; i++) { const r = Math.hypot(p.getX(i), p.getY(i)) / R, k = clamp((1 - r) / 0.4, 0, 1); c.set([1, 1, 1, ease(k)], i * 4); }
    gg.setAttribute("color", new THREE.BufferAttribute(c, 4)); }
  const ground = new THREE.Mesh(gg, new THREE.MeshStandardMaterial({ map: gc, normalMap: gn, roughnessMap: gr, color: M.ground.tint, vertexColors: true, transparent: true }));
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; ground.renderOrder = -1; S.add(ground);
  water = null;
  if (M.water) {
    water = new THREE.Mesh(new THREE.PlaneGeometry(600, 600), new THREE.MeshStandardMaterial({ color: M.water.color, roughness: M.water.roughness, metalness: M.water.metalness, envMapIntensity: 1.6 }));
    water.rotation.x = -Math.PI / 2; water.position.copy(dir.clone().multiplyScalar(M.water.startM + 300)); water.position.y = 0.03; S.add(water);
  }
  // plants and rocks, one instanced mesh per shape
  const rnd = seeded(12345), rr = (a, b) => a + (b - a) * rnd();
  const spots = [];
  for (const p of M.props) {
    const g = await loadGLB(base + p.file); tick();
    const vars = []; g.scene.updateMatrixWorld(true);
    g.scene.traverse((o) => { if (o.isMesh) { if (o.geometry.attributes.color && /ice/.test(p.file)) { o.material.flatShading = true; o.material.envMapIntensity = 1.5; } vars.push(o); } });
    const sc = p.testScatter, lists = vars.map(() => []);
    for (let i = 0; i < sc.count; i++) {
      const vi = Math.floor(rnd() * vars.length), d = rr(sc.distanceRangeM[0], sc.distanceRangeM[1]); let pos;
      if (sc.band) pos = dir.clone().multiplyScalar(d).add(right.clone().multiplyScalar(rr(-14, 14)));
      else { const a = yaw + rr(-0.62, 0.62) + (rnd() < 0.2 ? rr(-2.5, 2.5) : 0); pos = new THREE.Vector3(Math.sin(a) * d, 0, Math.cos(a) * d).add(camPos.clone().setY(0));
        if (M.water && pos.dot(dir) > M.water.startM - 0.5) pos.sub(dir.clone().multiplyScalar(pos.dot(dir) - M.water.startM + rr(0.5, 6)));
        if (pos.length() > 19.5) pos.setLength(rr(15, 19.5)); }
      pos.y = sc.band === "water" ? 0.035 : 0;
      lists[vi].push({ pos, s: rr(sc.scaleRange[0], sc.scaleRange[1]), ry: rr(0, 6.283) });
    }
    vars.forEach((v, vi) => {
      if (!lists[vi].length) return;
      const im = new THREE.InstancedMesh(v.geometry, v.material, lists[vi].length);
      im.castShadow = true; im.receiveShadow = true;
      const local = v.matrixWorld.clone(); local.elements[12] = 0; local.elements[14] = 0;
      const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
      lists[vi].forEach((it, i) => { m.compose(it.pos, q.setFromAxisAngle(up, it.ry), new THREE.Vector3(it.s, it.s, it.s)).multiply(local); im.setMatrixAt(i, m); spots.push({ im, i, pos: it.pos, m: m.clone() }); });
      im.instanceMatrix.needsUpdate = true; S.add(im);
    });
  }
  // drifting specks in the light
  { const n = 220, g = new THREE.BufferGeometry(), a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) a.set([rr(-9, 9), rr(0.05, 4), rr(-9, 9)], i * 3);
    g.setAttribute("position", new THREE.BufferAttribute(a, 3));
    motes = new THREE.Points(g, new THREE.PointsMaterial({ color: M.underwater ? 0xd8f6ff : 0xfff1cf, size: M.underwater ? 0.035 : 0.022, transparent: true, opacity: M.underwater ? 0.6 : 0.5, depthWrite: false, sizeAttenuation: true }));
    S.add(motes); }
  scene = S;
  hab = { id, M, dir, right, camPos, yaw, sdir, spots, fogDensity: M.sky.fogDensityExp2 };
  view.baseYaw = yaw;
  return hab;
}

function disposeHabitat() {
  if (!scene) return;
  removePet();
  scene.traverse((o) => { if (o.geometry) o.geometry.dispose(); const ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : []; for (const m of ms) { for (const k in m) if (m[k] && m[k].isTexture) m[k].dispose(); m.dispose(); } });
  if (scene.background) scene.background.dispose(); if (scene.environment) scene.environment.dispose();
  scene = null; hab = null;
}

// ---------- the animal
const cache = new Map();
function worldBox(obj) {
  const box = new THREE.Box3(); obj.updateMatrixWorld(true);
  obj.traverse((o) => { if (o.isSkinnedMesh) { o.computeBoundingBox(); box.union(o.boundingBox.clone().applyMatrix4(o.matrixWorld)); } else if (o.isMesh) box.expandByObject(o); });
  return box;
}
// Load a model and wrap it so that: it faces +Z, its longest side is `m` metres, its feet are at y = 0 and it is centred.
export async function loadAnimal(a) {
  let g = cache.get(a.id);
  if (!g) { g = await loadGLB(BASE + "animals/" + a.id + ".glb"); cache.set(a.id, g); }
  const model = g.scene, fix = FIX[a.id] || {};
  model.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; const ms = Array.isArray(o.material) ? o.material : [o.material]; for (const m of ms) { m.envMapIntensity = 1; if (m.metalness > 0.5) m.metalness = 0; } } });
  const mixer = g.animations.length ? new THREE.AnimationMixer(model) : null, acts = {};
  if (mixer) for (const c of g.animations) acts[c.name.toLowerCase()] = mixer.clipAction(c);
  const first = acts.idle || acts.frog_idle || acts.swim || acts.swimming_normal || acts.flying || acts.survey || Object.values(acts)[0];
  if (first) { first.play(); mixer.update(0.3); }
  if (fix.tint && !model.userData.tinted) { model.userData.tinted = true; model.traverse((o) => { if (o.isMesh) o.material.color.multiplyScalar(fix.tint); }); }
  if (fix.face && !model.userData.faced) { model.userData.faced = true; addFace(model); }
  model.position.set(0, 0, 0); model.rotation.set(0, 0, 0); model.scale.setScalar(1);
  const turn = new THREE.Group(); turn.add(model);
  let box = worldBox(model), size = box.getSize(new THREE.Vector3());
  // longest horizontal side becomes the length, along Z
  let yawFix = fix.yaw !== undefined ? fix.yaw * D2R : size.x > size.z * 1.15 ? Math.PI / 2 : 0;
  turn.rotation.y = yawFix;
  box = worldBox(turn); size = box.getSize(new THREE.Vector3());
  const s = a.m / Math.max(size.x, size.y, size.z), c = box.getCenter(new THREE.Vector3());
  const AIR = ["swim", "fly", "hover", "float"].includes(a.move);
  turn.scale.setScalar(s); turn.position.set(-c.x * s, AIR ? -c.y * s : -box.min.y * s, -c.z * s);
  const root = new THREE.Group(); root.add(turn);
  return { a, root, turn, mixer, acts, cur: first, len: size.z * s, wide: size.x * s, tall: size.y * s, t: 0, next: 3, fade: 1, startle: 0 };
}

// The polar bear model came with no eyes or nose, so they are added here, in the model's own units.
function addFace(model) {
  let mesh; model.traverse((o) => { if (o.isMesh) mesh = o; }); mesh.material.flatShading = true; mesh.material.color.set(0xf3efe4);
  const dark = new THREE.MeshStandardMaterial({ color: 0x17130f, roughness: 0.45 }), ball = new THREE.IcosahedronGeometry(1, 1);
  for (const [x, y, z, sx, sy, sz] of [[0, -0.005, -0.99, 0.055, 0.035, 0.03], [0.115, 0.125, -0.872, 0.02, 0.024, 0.016], [-0.115, 0.125, -0.872, 0.02, 0.024, 0.016]]) { const m = new THREE.Mesh(ball, dark); m.position.set(x, y, z); m.scale.set(sx, sy, sz); mesh.add(m); }
}

function removePet() { if (pet && scene) scene.remove(pet.root); if (pet && pet.mixer) pet.mixer.stopAllAction(); pet = null; }

export async function placeAnimal(a) {
  removePet();
  const p = await loadAnimal(a), sea = hab.M.underwater, land = !["swim", "fly", "hover", "float"].includes(a.move);
  p.span = Math.max(p.len, p.wide * 0.85);
  const big = Math.max(p.span, p.tall * 1.3);
  p.d = clamp(big * 2.6, 0.55, sea ? 22 : 17);
  p.side = (Math.random() < 0.5 ? -1 : 1);
  p.base = hab.camPos.clone().add(hab.dir.clone().multiplyScalar(p.d));
  p.base.y = land ? 0 : a.move === "hover" ? clamp(p.d * 0.45, 0.3, 1.1) : a.move === "fly" ? 3.2 : Math.max(0.7, p.tall * 0.8 + (a.m > 3 ? 1.5 : 0.4));
  if (a.move === "crawl" || (sea && land)) p.base.y = 0;
  p.root.position.copy(p.base);
  p.face = hab.yaw + p.side * (Math.PI / 2 + (a.move === "perch" ? 1.1 : 0.45)); p.root.rotation.y = p.face;   // side on, turned a little towards the lens
  p.root.visible = false; p.fade = 0;
  scene.add(p.root); pet = p;
  scene.fog.density = hab.fogDensity * (p.d > 14 ? 0.45 : 1);
  // clear plants that would stand inside the animal or right in front of the lens
  const clear = Math.max(p.len, p.wide) * 0.55 + 0.05, zero = new THREE.Matrix4().makeScale(0, 0, 0), touched = new Set();
  for (const sp of hab.spots) {
    const dA = Math.hypot(sp.pos.x - p.base.x, sp.pos.z - p.base.z), rel = sp.pos.clone().sub(hab.camPos), along = rel.dot(hab.dir), across = Math.abs(rel.dot(hab.right));
    const block = dA < clear || (along > 0 && along < p.d && across < 0.12 + along * 0.05 && along < p.d * 0.85 && p.d < 6);
    sp.im.setMatrixAt(sp.i, block ? zero : sp.m); touched.add(sp.im);
  }
  touched.forEach((im) => (im.instanceMatrix.needsUpdate = true));
  // camera height and where the lens rests
  view.camH = land ? clamp(p.tall * 0.62, 0.07, 1.25) : clamp(p.base.y * 0.8, 0.3, 1.6);
  if (land && p.tall < p.span * 0.3) view.camH = Math.max(view.camH, p.span * 0.24);   // look down a little on long flat animals
  if (sea) view.camH = Math.max(view.camH, 0.5);
  if (a.move === "hover") view.camH = p.base.y + p.d * 0.32;   // look down a little on insects, so the wings show
  scene.backgroundBlurriness = p.d < 3 ? 0.1 : 0.03;
  if (a.id === "manta_ray") { p.base.y = p.d * 0.34; p.root.position.y = p.base.y; view.camH = 0.6; view.lookH = p.base.y; }
  view.lookH = p.base.y + (land ? p.tall * 0.5 : 0);
  // light and shadow follow the animal
  sun.target.position.copy(p.base); sun.position.copy(p.base).add(hab.sdir.clone().multiplyScalar(50));
  const r = Math.max(3, big * 1.6); Object.assign(sun.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: 1, far: 120 }); sun.shadow.camera.updateProjectionMatrix();
  // sharper ground for close-up subjects
  const g = scene.children.find((o) => o.geometry && o.geometry.type === "RingGeometry"), k = (p.d < 1.5 ? 6 : p.d < 4 ? 2.5 : 1) * 40 / hab.M.ground.tileSizeM;
  if (g) for (const t of [g.material.map, g.material.normalMap, g.material.roughnessMap]) t.repeat.set(k, k);
  frameFor(p);
  view.zoom = view.zoomTo = 0; view.aimX = view.aimY = 0; view.sway = 0; view.pan = null; spot = null;
  // start looking a little off to one side: the lens finds the animal as the clues come in
  view.offYaw = (Math.random() < 0.5 ? -1 : 1) * 0.5; view.offPitch = 0;
  return p;
}

function frameFor(p) {
  const asp = camera.aspect, fill = 0.5;
  const hf = 2 * Math.atan(p.span / fill / (2 * p.d)), vf = 2 * Math.atan(p.tall / 0.5 / (2 * p.d));
  const fromH = 2 * Math.atan(Math.tan(hf / 2) / asp);
  view.fovTele = clamp(Math.max(fromH, vf) / D2R, 3.5, 48);
  view.fovWide = clamp(view.fovTele * 3.4, 30, 62);
}

export function showEmpty() { removePet(); view.fovWide = view.fovTele = 40; view.camH = 1; view.lookH = 1.05; view.zoom = view.zoomTo = 0; view.aimX = view.aimY = 0; view.sway = 0; view.offYaw = 0;
  if (hab) { for (const sp of hab.spots) sp.im.setMatrixAt(sp.i, sp.m); new Set(hab.spots.map((s) => s.im)).forEach((im) => (im.instanceMatrix.needsUpdate = true)); } }
export function setZoom(z) { view.zoomTo = clamp(z, 0, 1); }
export function reveal() { if (pet) { pet.glimpse = 0; pet.enter = 0.001; pet.root.visible = true; pet.fade = 0.001; setFade(pet, 0); } }
// A blurred shape crosses the view, as a reward for reading a sign correctly.
export function glimpse() { if (pet) { pet.glimpse = 0.001; pet.root.visible = true; pet.fade = 0; } }
export const glimpsing = () => !!(pet && pet.glimpse);

// ----- a sign hidden somewhere in the scene, for the player to find by looking around
let spot = null;
export function hideSign() {
  const f = view.fovWide * D2R, hw = Math.atan(Math.tan(f / 2) * camera.aspect), from = view.aimX, side = from > 0.25 ? -1 : from < -0.25 ? 1 : Math.random() < 0.5 ? -1 : 1;
  const a = clamp(from + side * hw * (0.55 + Math.random() * 0.75), -0.6, 0.6), d = 3.2 + Math.random() * 2, yaw = view.baseYaw + a, floor = hab.M.underwater || Math.random() < 0.6;
  spot = new THREE.Vector3(hab.camPos.x + Math.sin(yaw) * d, floor ? Math.max(0.12, view.camH - d * Math.tan(f * 0.2)) : view.camH + d * 0.05, hab.camPos.z + Math.cos(yaw) * d); spot.a = a;
}
export function clearSign() { spot = null; }
export function signAt() { if (!spot) return null; _v.copy(spot).project(camera); return { x: _v.x, y: _v.y }; }
export function panTo(what) { view.pan = what === "sign" && spot ? { x: spot.a, y: 0 } : { x: 0, y: 0 }; }
export function setSway(s) { view.sway = s; }
export function nudge(dx, dy) { // finger drag, in fractions of the viewfinder
  view.pan = null; const f = view.fov * D2R; view.aimX = clamp(view.aimX - dx * f * camera.aspect, -0.6, 0.6); view.aimY = clamp(view.aimY + dy * f, -0.4, 0.4);
}
export function startle() { if (pet) pet.startle = 1; }

function setFade(p, k) {
  p.root.traverse((o) => { if (o.isMesh) { const ms = Array.isArray(o.material) ? o.material : [o.material]; for (const m of ms) { if (m.userData.op === undefined) { m.userData.op = m.opacity; m.userData.tr = m.transparent; } m.transparent = k < 1 ? true : m.userData.tr; m.opacity = m.userData.op * k; } } });
}

function play(p, name, fadeT = 0.5) {
  const act = p.acts[name]; if (!act || act === p.cur) return;
  act.reset().play(); if (p.cur) p.cur.crossFadeTo(act, fadeT, false); p.cur = act;
}

function animate(p, dt, t) {
  const a = p.a; p.t += dt;
  if (p.mixer) p.mixer.update(dt);
  if (p.fade > 0 && p.fade < 1) { p.fade = Math.min(1, p.fade + dt / 0.9); setFade(p, ease(p.fade)); }
  const pos = p.root.position, b = p.base;
  if (p.glimpse) { p.glimpse += dt / 1.5; if (p.glimpse >= 1) { p.glimpse = 0; p.root.visible = false; pos.copy(b); return; }
    const k = p.glimpse, w = view.baseYaw + view.aimX, far = p.d * 1.5, x = (k - 0.5) * 2.6 * p.span * p.side; if (p.acts.run || p.acts.gallop) play(p, p.acts.gallop ? "gallop" : "run", 0.05);
    pos.set(hab.camPos.x + Math.sin(w) * far + Math.cos(w) * x, b.y + Math.abs(Math.sin(k * 14)) * p.tall * 0.06, hab.camPos.z + Math.cos(w) * far - Math.sin(w) * x); p.root.rotation.y = w + p.side * Math.PI / 2; setFade(p, Math.sin(k * Math.PI)); return; }
  if (p.enter) { p.enter = Math.min(1, p.enter + dt / 1.5); const k = 1 - ease(p.enter), land = ["stand", "graze", "hop"].includes(a.move);
    if (land || a.move === "perch") { const fx = Math.sin(p.face), fz = Math.cos(p.face), away = land ? p.span * 0.95 * k : p.span * 2 * k; if (land && p.acts.walk) play(p, p.enter < 0.85 ? "walk" : "idle", 0.25);
      pos.set(b.x - fx * away, b.y + (land ? 0 : p.span * 1.6 * k) + (p.mixer ? 0 : Math.abs(Math.sin(p.t * 9)) * p.tall * 0.05 * Math.min(1, k * 4)), b.z - fz * away); p.root.rotation.set(0, p.face, p.mixer ? 0 : Math.sin(p.t * 9) * 0.05 * Math.min(1, k * 4)); if (p.enter >= 1) { p.enter = 0; pos.copy(b); p.root.rotation.z = 0; } return; }
    if (p.enter >= 1) p.enter = 0; }
  if (a.move === "graze") { if (p.t > p.next) { p.next = p.t + 4 + Math.random() * 4; const opts = ["idle", "eating", "idle_2", "idle_headlow", "idle_2_headlow", "survey"].filter((n) => p.acts[n]); play(p, opts[Math.floor(Math.random() * opts.length)], 0.8); } }
  else if (a.move === "hop") { if (p.t > p.next && p.acts.frog_idle) { p.next = p.t + 5; } p.turn.scale.y = p.turn.scale.x * (1 + 0.03 * Math.sin(t * 3)); }
  else if (a.move === "stand" || a.move === "perch") { p.turn.scale.y = p.turn.scale.x * (1 + 0.008 * Math.sin(t * 1.7)); p.root.rotation.y = p.face + 0.05 * Math.sin(t * 0.4); }
  else if (a.move === "hover") { pos.set(b.x + hab.right.x * 0.4 * p.span * Math.sin(t * 0.9), b.y + 0.2 * p.span * Math.sin(t * 2.3), b.z + hab.right.z * 0.4 * p.span * Math.sin(t * 0.9)); p.root.rotation.z = 0.12 * Math.sin(t * 1.4); if (!p.mixer) p.turn.scale.y = p.turn.scale.x * (1 + 0.25 * Math.sin(t * 38)); }
  else if (a.move === "fly") { const r = p.len * 0.45, ang = t * 0.55; pos.set(b.x + hab.right.x * r * Math.sin(ang), b.y + 0.4 * Math.sin(ang * 2), b.z + hab.right.z * r * Math.sin(ang)); p.root.rotation.y = hab.yaw + (Math.cos(ang) > 0 ? 1 : -1) * (Math.PI / 2 - 0.3); p.root.rotation.z = 0.25 * Math.sin(ang * 2); }
  else if (a.move === "swim") { const r = p.len * 0.3, ang = t * (a.m > 3 ? 0.22 : 0.45); pos.set(b.x + hab.right.x * r * Math.sin(ang), b.y + p.tall * 0.25 * Math.sin(t * 0.7), b.z + hab.right.z * r * Math.sin(ang));
    p.root.rotation.y = hab.yaw + (Math.cos(ang) > 0 ? 1 : -1) * (Math.PI / 2 - 0.4) * Math.min(1, Math.abs(Math.cos(ang)) * 4) ; if (!p.mixer) p.turn.rotation.y = (p.turn.userData.y0 ??= p.turn.rotation.y) + 0.09 * Math.sin(t * 4); }
  else if (a.move === "float") { pos.y = b.y + 0.3 * Math.sin(t * 0.8); const k = 1 + 0.07 * Math.sin(t * 1.6); p.turn.scale.set(p.turn.scale.z / 1 * (2 - k), p.turn.scale.z * k, p.turn.scale.z); }
  else if (a.move === "crawl") { if (p.acts.walk) { const ang = t * 0.5; pos.set(b.x + hab.right.x * p.len * 0.6 * Math.sin(ang), 0, b.z + hab.right.z * p.len * 0.6 * Math.sin(ang)); } else p.turn.scale.y = p.turn.scale.x * (1 + 0.02 * Math.sin(t * 1.3)); }
}

// where the animal is in the viewfinder: x and y from -1 to 1, 0 is the centre
const _v = new THREE.Vector3();
export function aim() {
  if (!pet) return { x: 9, y: 9 };
  _v.copy(pet.root.position); _v.y += ["swim", "fly", "hover", "float"].includes(pet.a.move) ? 0 : pet.tall * 0.5; _v.project(camera);
  return { x: _v.x, y: _v.y };
}

function frame() {
  if (!running) return;
  requestAnimationFrame(frame);
  const dt = Math.min(clock.getDelta(), 0.1), t = clock.elapsedTime;
  if (!scene) return;
  if (pet) animate(pet, dt, t);
  view.zoom += (view.zoomTo - view.zoom) * Math.min(1, dt * 2.2);
  const z = ease(view.zoom);
  view.fov = lerp(view.fovWide, view.fovTele, z); camera.fov = view.fov; camera.updateProjectionMatrix();
  const f = view.fov * D2R, sw = view.sway;
  const sy = sw * f * 0.15 * (Math.sin(t * 0.83) + 0.6 * Math.sin(t * 1.9 + 1)), sp = sw * f * 0.09 * (Math.sin(t * 1.07 + 2) + 0.5 * Math.sin(t * 2.3));
  const off = 1 - z;
  if (view.pan) { const k = Math.min(1, dt * 5); view.aimX += (view.pan.x - view.aimX) * k; view.aimY += (view.pan.y - view.aimY) * k; if (Math.abs(view.pan.x - view.aimX) < 0.004) view.pan = null; }
  const yaw = view.baseYaw + (view.offYaw || 0) * off * 0 + view.aimX + sy + 0.01 * Math.sin(t * 0.3);
  camera.position.copy(hab.camPos); camera.position.y = view.camH;
  const dist = pet ? pet.d : 10, ty = lerp(view.camH, view.lookH, 1);
  const pitch = Math.atan2(ty - view.camH, dist) + view.aimY + sp;
  camera.lookAt(camera.position.x + Math.sin(yaw) * Math.cos(pitch), camera.position.y + Math.sin(pitch), camera.position.z + Math.cos(yaw) * Math.cos(pitch));
  if (motes) { motes.position.copy(camera.position).setY(0); motes.rotation.y = t * 0.02; motes.position.y = (hab.M.underwater ? 0.25 : 0.06) * Math.sin(t * 0.3); }
  renderer.render(scene, camera);
  // ease off the resolution on slow phones
  if (dt > 0.045) { if (++slow > 40 && ratio > 1) { ratio = Math.max(1, ratio - 0.5); slow = 0; resize(); } } else slow = Math.max(0, slow - 1);
  if (onFrame) onFrame(dt, t);
}
export function start(cb) { onFrame = cb; if (!running) { running = true; clock.getDelta(); requestAnimationFrame(frame); } }
export function stop() { running = false; onFrame = null; }
export function renderOnce() { if (scene) renderer.render(scene, camera); }

// The photograph: a 4:3 crop from the middle of the viewfinder, softened if the focus was off.
export function snapshot(blurPx = 0, W = 640, H = 480) {
  renderer.render(scene, camera);
  const cw = canvas.width, ch = canvas.height, k = Math.min(cw / W, ch / H), sw = W * k, sh = H * k;
  const out = document.createElement("canvas"); out.width = W; out.height = H;
  const x = out.getContext("2d");
  if (blurPx > 0.2 && "filter" in x) x.filter = `blur(${blurPx.toFixed(1)}px)`;
  x.drawImage(canvas, (cw - sw) / 2, (ch - sh) / 2, sw, sh, 0, 0, W, H);
  return out.toDataURL("image/jpeg", 0.82);
}
export const state = { view, get pet() { return pet; }, get hab() { return hab; }, get scene() { return scene; }, get camera() { return camera; }, get renderer() { return renderer; } };
