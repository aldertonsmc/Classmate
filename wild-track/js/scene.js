// Wild Track: the 3D habitat, the animal and the camera lens.
import * as THREE from "../vendor/three.module.min.js";
import { GLTFLoader } from "../vendor/jsm/loaders/GLTFLoader.js";
import { model, scaleOf, portrait } from "./signs3d.js";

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
const view = { yaw: 0, pitch: 0, baseYaw: 0, fov: 40, fovWide: 50, fovTele: 12, zoom: 0, zoomTo: 0, aimX: 0, aimY: 0, sway: 0, camH: 1, lookH: 0.8, seek: 0, seekTo: 0 };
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
  clearSigns();
  removePet();
  scene.traverse((o) => { if (o.geometry) o.geometry.dispose(); const ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : []; for (const m of ms) { for (const k in m) if (m[k] && m[k].isTexture) m[k].dispose(); m.dispose(); } });
  if (scene.background) scene.background.dispose(); if (scene.environment) scene.environment.dispose();
  scene = null; hab = null; reedRoot = null;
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
  if (!g) { g = a.move === "hover" ? { scene: a.id === "butterfly" ? buildButterfly() : buildDragonfly(a.id === "dragonfly_red"), animations: [] } : await loadGLB(BASE + "animals/" + a.id + ".glb"); if (a.id === "shark") whiteBelly(g.scene); cache.set(a.id, g); }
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

// Dragonflies are built here: four clear veined wings held out flat, a jointed body and very big eyes.
function veins(tint) {
  const c = document.createElement("canvas"); c.width = 512; c.height = 128; const x = c.getContext("2d");
  const edge = () => { x.beginPath(); x.moveTo(6, 70); x.bezierCurveTo(90, 22, 330, 8, 470, 22); x.bezierCurveTo(514, 36, 510, 84, 440, 104); x.bezierCurveTo(300, 126, 100, 118, 6, 78); x.closePath(); };
  edge(); x.fillStyle = tint; x.fill(); x.save(); x.clip(); x.strokeStyle = "rgba(38,34,28,.85)";
  x.lineWidth = 3; for (const k of [0.18, 0.36, 0.55, 0.75]) { x.beginPath(); x.moveTo(6, 74); x.bezierCurveTo(120, 30 + k * 90, 320, 6 + k * 108, 512, 22 + k * 84); x.stroke(); }
  x.lineWidth = 1.4; for (let i = 0; i < 34; i++) { const u = 40 + i * 14; x.beginPath(); x.moveTo(u, 0); x.lineTo(u + (i % 2 ? 9 : -7), 128); x.stroke(); }
  x.restore(); edge(); x.lineWidth = 5; x.strokeStyle = "rgba(38,34,28,.95)"; x.stroke();
  x.fillStyle = "#4a2f1c"; x.fillRect(418, 18, 34, 13); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
function buildDragonfly(red) {
  const g = new THREE.Group(), mat = (c, r = 0.5) => new THREE.MeshStandardMaterial({ color: c, roughness: r, flatShading: true }), put = (geo, m, x, y, z, rx = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.x = rx; g.add(o); return o; };
  const body = mat(red ? 0xc8341f : 0x3d6b3a), band = mat(red ? 0x8d1f14 : 0x2f86b8), dark = mat(0x2a2018), eye = mat(red ? 0x7a1c12 : 0x2f8f8a, 0.15);
  put(new THREE.IcosahedronGeometry(0.075, 1), body, 0, 0, 0.1).scale.set(0.9, 1.05, 1.45);
  put(new THREE.IcosahedronGeometry(0.05, 1), dark, 0, -0.005, 0.245);
  for (const sx of [-1, 1]) put(new THREE.IcosahedronGeometry(0.048, 1), eye, sx * 0.036, 0.016, 0.26);
  for (let i = 0; i < 9; i++) { const r = 0.03 - Math.abs(i - 6) * (i > 6 ? 0.004 : 0.0012); put(new THREE.CylinderGeometry(r, r * 0.94, 0.078, 7), i % 2 ? band : body, 0, -0.004 - i * 0.002, -0.03 - i * 0.076, Math.PI / 2); }
  for (const sx of [-1, 1]) for (let i = 0; i < 3; i++) { const l = put(new THREE.CylinderGeometry(0.006, 0.004, 0.13, 4), dark, sx * 0.045, -0.085, 0.17 - i * 0.045, 0.5); l.rotation.z = sx * 0.5; }
  const tex = veins(red ? "rgba(255,238,214,.34)" : "rgba(214,238,246,.34)"), wm = new THREE.MeshStandardMaterial({ map: tex, transparent: true, side: THREE.DoubleSide, roughness: 0.2, depthWrite: false, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.18 });
  g.userData.wings = [];
  for (const sx of [-1, 1]) for (const [z, len, w, sweep] of [[0.13, 0.56, 0.14, 0.1], [0.045, 0.54, 0.17, -0.12]]) {
    const geo = new THREE.PlaneGeometry(len, w); geo.translate(len / 2, 0, 0); geo.rotateX(-Math.PI / 2);
    const hinge = new THREE.Group(); hinge.position.set(sx * 0.03, 0.065, z); const wing = new THREE.Mesh(geo, wm); if (sx < 0) wing.scale.x = -1; wing.rotation.y = sx * sweep; hinge.add(wing); g.add(hinge); g.userData.wings.push({ hinge, sx, front: z > 0.1 });
  }
  return g;
}
// A large white: creamy wings with dark tips, and two dark spots on each front wing.
function buildButterfly() {
  const g = new THREE.Group(), dark = new THREE.MeshStandardMaterial({ color: 0x3a342c, roughness: 0.9, flatShading: true }), add = (geo, x, y, z, rx = 0, rz = 0) => { const o = new THREE.Mesh(geo, dark); o.position.set(x, y, z); o.rotation.set(rx, 0, rz); g.add(o); return o; };
  add(new THREE.CapsuleGeometry(0.028, 0.3, 2, 6), 0, 0, 0, Math.PI / 2); add(new THREE.IcosahedronGeometry(0.036, 1), 0, 0.005, 0.2);
  for (const sx of [-1, 1]) { add(new THREE.CylinderGeometry(0.004, 0.004, 0.2, 4), sx * 0.045, 0.05, 0.29, 1.1, -sx * 0.4); add(new THREE.IcosahedronGeometry(0.011, 0), sx * 0.082, 0.095, 0.375); }
  const facet = (pts, tris, cols) => { const P = [], C = [], c = new THREE.Color(); tris.forEach((t, i) => { c.set(cols[i]); for (const k of t) { P.push(pts[k][0], 0, pts[k][1]); C.push(c.r, c.g, c.b); } }); const b = new THREE.BufferGeometry(); b.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); b.setAttribute("color", new THREE.Float32BufferAttribute(C, 3)); b.computeVertexNormals(); return b; };
  const wm = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.8, emissive: 0xfff6e0, emissiveIntensity: 0.12 });
  // points are [out from the body, forward]
  const front = facet([[0, 0.1], [0.2, 0.27], [0.4, 0.34], [0.5, 0.27], [0.45, 0.1], [0.3, 0], [0, -0.02], [0.25, 0.28], [0.37, 0.09]], [[0, 1, 6], [1, 5, 6], [1, 7, 5], [7, 8, 5], [8, 4, 5], [1, 2, 7], [2, 3, 7], [3, 8, 7], [3, 4, 8]], [0xfffbef, 0xf3ecd8, 0xfffbef, 0xf7f1de, 0xefe6cd, 0xf3ecd8, 0x2c2823, 0x3b362f, 0x2c2823]);
  const back = facet([[0, 0], [0.28, 0.02], [0.37, -0.1], [0.32, -0.25], [0.16, -0.31], [0, -0.16]], [[0, 1, 5], [1, 2, 5], [2, 3, 5], [3, 4, 5]], [0xf8f1da, 0xefe6c6, 0xf8f1da, 0xe9deb8]);
  g.userData.wings = [];
  for (const sx of [-1, 1]) { const hinge = new THREE.Group(); hinge.position.set(sx * 0.018, 0.02, 0); for (const f of [front, back]) { const w = new THREE.Mesh(f, wm); w.scale.x = sx; hinge.add(w); }
    for (const [x, z] of [[0.2, 0.18], [0.23, 0.07]]) { const d = new THREE.Mesh(new THREE.CircleGeometry(0.026, 7), dark); d.material.side = THREE.DoubleSide; d.rotation.x = -Math.PI / 2; d.position.set(sx * x, 0.004, z); hinge.add(d); }
    g.add(hinge); g.userData.wings.push({ hinge, sx, slow: true }); }
  return g;
}
// A great white is dark on top and white underneath. The model is one colour, so the belly is painted from its shape.
function whiteBelly(model) {
  model.updateMatrixWorld(true); const box = worldBox(model), mid = lerp(box.min.y, box.max.y, 0.36), v = new THREE.Vector3(), n = new THREE.Vector3();
  model.traverse((o) => { if (!o.isMesh) return; const p = o.geometry.attributes.position, N = o.geometry.attributes.normal, k = new Float32Array(p.count), q = new THREE.Matrix3().getNormalMatrix(o.matrixWorld);
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); if (o.isSkinnedMesh) o.applyBoneTransform(i, v); v.applyMatrix4(o.matrixWorld); n.fromBufferAttribute(N, i).applyMatrix3(q).normalize(); k[i] = clamp(0.5 - n.y * 1.6 + (mid - v.y) / (box.max.y - box.min.y) * 3, 0, 1); }
    o.geometry.setAttribute("belly", new THREE.BufferAttribute(k, 1));
    for (const m of [].concat(o.material)) { m.onBeforeCompile = (sh) => {
      sh.vertexShader = "attribute float belly; varying float vBelly;\n" + sh.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n vBelly = belly;");
      sh.fragmentShader = "varying float vBelly;\n" + sh.fragmentShader.replace("#include <map_fragment>", "#include <map_fragment>\n float gr = dot(diffuseColor.rgb, vec3(.33)); diffuseColor.rgb = mix(vec3(gr) * vec3(.82, .92, 1.0), vec3(.86, .89, .9), smoothstep(.42, .62, vBelly));"); }; m.needsUpdate = true; } });
}
// Reeds beside a hovering insect, so its photograph shows where it lives.
let reedRoot = null;
function reedsBy(p) {
  if (reedRoot) { scene.remove(reedRoot); reedRoot = null; } if (hab.id !== "pond" || p.a.move !== "hover") return;
  reedRoot = new THREE.Group(); const s = p.span, stem = [0x7f9a4a, 0x68853c, 0x93a85a].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.9, flatShading: true })), head = new THREE.MeshStandardMaterial({ color: 0x6b4527, roughness: 1, flatShading: true });
  if (p.a.id === "butterfly") { // over a patch of meadow flowers
    const petal = [0xe58ab0, 0xf4c542, 0xb48be0, 0xf2f0ea].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.9, flatShading: true })), cone = new THREE.ConeGeometry(s * 0.1, s * 0.05, 7);
    for (let i = 0; i < 70; i++) { const h = Math.max(s, p.base.y - s * (0.45 + rndIn(i + 40) * 1.3)), g = new THREE.Group(), st = new THREE.Mesh(new THREE.CylinderGeometry(s * 0.012, s * 0.018, h, 4), stem[i % 3]); st.position.y = h / 2; g.add(st);
      const f = new THREE.Mesh(cone, petal[i % 4]); f.position.y = h; f.rotation.x = Math.PI + 0.25; f.castShadow = true; g.add(f); const eyeOf = new THREE.Mesh(new THREE.IcosahedronGeometry(s * 0.032, 0), petal[(i % 4) === 1 ? 3 : 1]); eyeOf.position.y = h + s * 0.03; g.add(eyeOf);
      for (const r of [0, 2.2, 4.1]) { const l = new THREE.Mesh(new THREE.ConeGeometry(s * 0.05, h * 0.7, 3), stem[(i + 1) % 3]); l.position.set(Math.cos(r) * s * 0.07, h * 0.25, Math.sin(r) * s * 0.07); l.rotation.set(Math.sin(r) * 0.35, 0, -Math.cos(r) * 0.35); g.add(l); }
      g.position.copy(p.base).addScaledVector(hab.right, (rndIn(i) - 0.5) * s * 6).addScaledVector(hab.dir, s * (rndIn(i + 20) * 5 - 0.3)).setY(0); reedRoot.add(g); }
    scene.add(reedRoot); return; }
  { // over the edge of the pond
    const n = 30, pool = new THREE.Mesh(new THREE.CircleGeometry(s * 14, n), new THREE.MeshStandardMaterial({ color: 0x1f5c66, roughness: 0.3, metalness: 0.1, flatShading: true, envMapIntensity: 0.7 })); const q = pool.geometry.attributes.position; for (let i = 1; i < q.count - 1; i++) { const k = 0.86 + rndIn(i) * 0.2; q.setXY(i, q.getX(i) * k, q.getY(i) * k); } q.setXY(q.count - 1, q.getX(1), q.getY(1));
    pool.rotation.x = -Math.PI / 2; pool.position.copy(p.base).addScaledVector(hab.dir, s * 7).setY(0.006); pool.receiveShadow = true; reedRoot.add(pool);
    const pad = new THREE.MeshStandardMaterial({ color: 0x5f9a48, roughness: 0.8, flatShading: true, side: THREE.DoubleSide });
    for (let i = 0; i < 12; i++) { const o = new THREE.Mesh(new THREE.CircleGeometry(s * (0.22 + rndIn(i + 9) * 0.25), 10, rndIn(i) * 6, 5.7), pad); o.rotation.x = -Math.PI / 2; o.position.copy(p.base).addScaledVector(hab.right, (rndIn(i + 30) - 0.5) * s * 8).addScaledVector(hab.dir, s * (0.6 + rndIn(i + 50) * 7)).setY(0.012); reedRoot.add(o); } }
  for (let i = 0; i < 26; i++) { const side = i % 2 ? 1 : -1, x = side * s * (0.8 + rndIn(i) * 1.7), back = s * (0.6 + rndIn(i + 20) * 3), h = p.base.y + s * (0.5 + rndIn(i + 40) * 1.6), lean = (rndIn(i + 60) - 0.5) * 0.24, g = new THREE.Group();
    const st = new THREE.Mesh(new THREE.ConeGeometry(s * 0.045, h, 4), stem[i % 3]); st.position.y = h / 2; st.castShadow = true; g.add(st);
    if (i % 4 < 2) { const c = new THREE.Mesh(new THREE.CapsuleGeometry(s * 0.055, s * 0.32, 2, 7), head); c.position.y = h * 0.93; g.add(c); }
    g.position.copy(p.base).addScaledVector(hab.right, x).addScaledVector(hab.dir, back).setY(0); g.rotation.z = lean; reedRoot.add(g); }
  scene.add(reedRoot);
}
const rndIn = (i) => { const x = Math.sin(i * 91.7 + 4.1) * 43758.5; return x - Math.floor(x); };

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
  scene.add(p.root); pet = p; reedsBy(p);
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
  if (a.move === "hover") view.camH = p.base.y + p.d * (a.id === "butterfly" ? 0.36 : 0.3);   // look down a little on insects, so the wings show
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
  view.zoom = view.zoomTo = 0; view.aimX = view.aimY = 0; view.sway = 0; view.seek = view.seekTo = 0; view.pan = null; clearSigns();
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
export function reveal() { if (pet) { pet.glimpse = 0; pet.root.position.copy(pet.base); pet.root.rotation.set(0, pet.face, 0); pet.enter = 0.001; pet.root.visible = true; pet.fade = 0.001; setFade(pet, 0); } }
// A blurred shape crosses the view, as a reward for reading a sign correctly.
// Insects are thin, so they pass close by.
export function glimpse(secs = 1.5, away = 1.5) { if (pet) { pet.pass = secs; pet.away = pet.a.move === "hover" ? away * 0.3 : away; pet.glimpse = 0.001; pet.root.visible = true; pet.fade = 0; } }
// where the passing animal is on screen, in pixels, with a fair margin round it for a finger
export function petAt() { if (!glimpsing()) return null; aim(); const x = _v.x, y = _v.y, far = p3(pet.root.position); return { x: (x + 1) / 2 * canvas.clientWidth, y: (1 - y) / 2 * canvas.clientHeight, r: Math.max(56, (pet.span * 0.6 / (2 * far * Math.tan(view.fov * D2R / 2))) * canvas.clientHeight + 14) }; }
const p3 = (v) => v.distanceTo(camera.position);
export const glimpsing = () => !!(pet && pet.glimpse);

// ----- signs and ordinary things lying in the scene, for the player to find by looking around
let signs = [], signRoot = null;
const artTex = new Map();
// Prints are pressed into the ground itself: a dark hollow with a pale lip on the near side, as low light would show it.
function printTexture(key, svgText) {
  const id = "print:" + key + hab.id; if (artTex.has(id)) return artTex.get(id);
  const c = document.createElement("canvas"); c.width = c.height = 256; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; artTex.set(id, t);
  const [dark, pale, damp] = PRESS[hab.id], src = (col) => "data:image/svg+xml;charset=utf-8," + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="-4 -4 72 72">${svgText.replace(/#4a3825|#6b5338|#8a7050/g, col)}</svg>`);
  Promise.all([dark, pale].map((col) => new Promise((ok) => { const im = new Image(); im.onload = () => ok(im); im.src = src(col); }))).then(([d, l]) => {
    const x = c.getContext("2d"), g = x.createRadialGradient(128, 128, 30, 128, 128, 126); g.addColorStop(0, damp + "66"); g.addColorStop(0.6, damp + "44"); g.addColorStop(1, damp + "00"); x.fillStyle = g; x.fillRect(0, 0, 256, 256);
    x.globalAlpha = 0.75; x.drawImage(l, 0, 7); x.drawImage(l, 2, 4); x.globalAlpha = 0.92; x.drawImage(d, 0, 0); t.needsUpdate = true; });
  return t;
}
const PRESS = { woodland: ["#2a1c0e", "#b08a5c", "#4a3520"], pond: ["#33230f", "#b3935f", "#4f3c20"], savannah: ["#6b4a22", "#e3c08a", "#9a7340"], reef: ["#8a7446", "#fff1c9", "#c7ae78"], rainforest: ["#20160a", "#a07d50", "#3b2c18"], polar: ["#6f93ad", "#ffffff", "#bcd3e2"] };
// Where the lens points while the player searches the ground: tipped down, so things lie at arm's length.
const SEARCH = { fov: 44, down: 30 * D2R };
export function search(on) { view.seekTo = on ? 1 : 0; if (reedRoot) reedRoot.visible = !on; }
export function hideSigns(list) {
  clearSigns(); signRoot = new THREE.Group(); scene.add(signRoot);
  const f = SEARCH.fov * D2R, hw = Math.atan(Math.tan(f / 2) * camera.aspect), reach = clamp(hw * 1.3, 0.44, 0.62), gap = (reach * 2) / Math.max(1, list.length - 1);
  // at least one end of the row is out of view, so there is always some looking to do
  signs = list.map((it, i) => {
    const a = clamp(-reach + gap * i + (Math.random() - 0.5) * gap * 0.3, -0.62, 0.62), d = view.camH / Math.tan(SEARCH.down + f * (0.02 + Math.random() * 0.14)), far = Math.hypot(d, view.camH), yaw = view.baseYaw + a;
    const size = 2 * far * Math.tan(f / 2) * 0.23 * Math.min(1, camera.aspect * 1.35) * (it.print ? 1 : scaleOf(it.key));
    let high = 0; const g = new THREE.Group(); g.position.set(hab.camPos.x + Math.sin(yaw) * d, 0, hab.camPos.z + Math.cos(yaw) * d); g.rotation.y = yaw + Math.PI;
    if (it.print) { const lone = ["drag", "pins"].includes(it.key), steps = lone ? [[0, 0, 1.5]] : [[0, 0, 1], [0.55, -1.15, 0.94], [-0.05, -2.2, 0.9]]; // a trail that leads away
      for (const [x, z, s] of steps) { const pl = new THREE.Mesh(new THREE.PlaneGeometry(size * s, size * s * 1.25), new THREE.MeshBasicMaterial({ map: printTexture(it.key, it.svg), transparent: true, depthWrite: false, color: 0xf2ece0, polygonOffset: true, polygonOffsetFactor: -2 })); pl.rotation.x = -Math.PI / 2; pl.position.set(x * size, 0.004 + size * 0.004, z * size); g.add(pl); } }
    else { const m = model(it.key), turn = (Math.random() - 0.5) * 0.5; m.scale.setScalar(size); m.rotation.y = turn; g.add(m);
      const sh = new THREE.Mesh(new THREE.CircleGeometry(size * 0.55, 20), new THREE.MeshBasicMaterial({ map: softSpot(), transparent: true, depthWrite: false })); sh.rotation.x = -Math.PI / 2; sh.scale.y = 0.72; sh.position.y = 0.003 + size * 0.002; if (!["plankton", "krill"].includes(it.key)) g.add(sh); high = new THREE.Box3().setFromObject(m).getCenter(_v).y; }
    signRoot.add(g);
    return { g, a, size, sign: it.sign, mid: new THREE.Vector3(g.position.x, high, g.position.z), d: far };
  });
  // nothing may stand in front of them
  const zero = new THREE.Matrix4().makeScale(0, 0, 0), touched = new Set();
  for (const sp of hab.spots) for (const s of signs) {
    const dx = sp.pos.x - hab.camPos.x, dz = sp.pos.z - hab.camPos.z, along = dx * Math.sin(view.baseYaw + s.a) + dz * Math.cos(view.baseYaw + s.a), across = Math.abs(dx * Math.cos(view.baseYaw + s.a) - dz * Math.sin(view.baseYaw + s.a));
    if (along > -0.4 && along < s.d + s.size * 1.4 && across < s.size * 0.7 + 0.35) { sp.im.setMatrixAt(sp.i, zero); touched.add(sp.im); }
  }
  touched.forEach((im) => (im.instanceMatrix.needsUpdate = true));
}
let spotTex = null;
function softSpot() { if (spotTex) return spotTex; const c = document.createElement("canvas"); c.width = c.height = 64; const x = c.getContext("2d"), g = x.createRadialGradient(32, 32, 4, 32, 32, 32); g.addColorStop(0, "rgba(12,10,6,.55)"); g.addColorStop(1, "rgba(12,10,6,0)"); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return (spotTex = new THREE.CanvasTexture(c)); }
export const signPicture = (key) => portrait(renderer, key);
export function clearSigns() { if (signRoot) { signRoot.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }); scene.remove(signRoot); } signRoot = null; signs = []; }
export function dropSign(i) { if (signs[i]) signs[i].leave = 0.001; }                       // an ordinary thing that has been looked at
export function setSign(i) { if (i !== null && signs[i]) signs[i].take = 0.001; }              // the sign itself, picked up
export function signAt(i) { const s = signs[i]; if (!s) return null; _v.copy(s.mid).project(camera); return { x: _v.x, y: _v.y, r: (s.size / (2 * s.d * Math.tan(view.fov * D2R / 2))) * canvas.clientHeight }; }
function moveSigns(dt) { for (const s of signs) { if (s.leave && s.leave < 1) { s.leave = Math.min(1, s.leave + dt * 3); s.g.scale.setScalar(Math.max(0.001, 1 - ease(s.leave))); } if (s.take && s.take < 1) { s.take = Math.min(1, s.take + dt * 2.6); const k = 1 + 0.5 * ease(s.take); s.g.scale.setScalar(k); s.g.position.y = s.size * 0.25 * ease(s.take); } } }
export function panTo(what) { const s = signs.find((x) => x.sign); view.pan = what === "sign" && s ? { x: s.a, y: 0 } : { x: 0, y: 0 }; }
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
  if (p.glimpse) { p.glimpse += dt / (p.pass || 1.5); if (p.glimpse >= 1) { p.glimpse = 0; p.root.visible = false; pos.copy(b); return; }
    const k = p.glimpse, w = view.baseYaw + view.aimX, far = p.d * (p.away || 1.5), x = (k - 0.5) * 2.6 * p.span * p.side; if (p.acts.run || p.acts.gallop) play(p, p.acts.gallop ? "gallop" : "run", 0.05);
    pos.set(hab.camPos.x + Math.sin(w) * far + Math.cos(w) * x, (a.move === "hover" ? lerp(view.camH, b.y, p.away || 1) : b.y) + Math.abs(Math.sin(k * 14)) * p.tall * 0.06, hab.camPos.z + Math.cos(w) * far - Math.sin(w) * x); p.root.rotation.y = w + p.side * Math.PI / 2; setFade(p, Math.min(1, Math.sin(k * Math.PI) * (a.move === "hover" ? 3 : 1))); return; }
  if (p.enter) { p.enter = Math.min(1, p.enter + dt / 1.5); const k = 1 - ease(p.enter), land = ["stand", "graze", "hop"].includes(a.move);
    if (land || a.move === "perch") { const fx = Math.sin(p.face), fz = Math.cos(p.face), away = land ? p.span * 0.95 * k : p.span * 2 * k; if (land && p.acts.walk) play(p, p.enter < 0.85 ? "walk" : "idle", 0.25);
      pos.set(b.x - fx * away, b.y + (land ? 0 : p.span * 1.6 * k) + (p.mixer ? 0 : Math.abs(Math.sin(p.t * 9)) * p.tall * 0.05 * Math.min(1, k * 4)), b.z - fz * away); p.root.rotation.set(0, p.face, p.mixer ? 0 : Math.sin(p.t * 9) * 0.05 * Math.min(1, k * 4)); if (p.enter >= 1) { p.enter = 0; pos.copy(b); p.root.rotation.z = 0; } return; }
    if (p.enter >= 1) p.enter = 0; }
  if (a.move === "graze") { if (p.t > p.next) { p.next = p.t + 4 + Math.random() * 4; const opts = ["idle", "eating", "idle_2", "idle_headlow", "idle_2_headlow", "survey"].filter((n) => p.acts[n]); play(p, opts[Math.floor(Math.random() * opts.length)], 0.8); } }
  else if (a.move === "hop") { if (p.t > p.next && p.acts.frog_idle) { p.next = p.t + 5; } p.turn.scale.y = p.turn.scale.x * (1 + 0.03 * Math.sin(t * 3)); }
  else if (a.move === "stand" || a.move === "perch") { p.turn.scale.y = p.turn.scale.x * (1 + 0.008 * Math.sin(t * 1.7)); p.root.rotation.y = p.face + 0.05 * Math.sin(t * 0.4); }
  else if (a.move === "hover") { pos.set(b.x + hab.right.x * 0.4 * p.span * Math.sin(t * 0.9), b.y + 0.2 * p.span * Math.sin(t * 2.3), b.z + hab.right.z * 0.4 * p.span * Math.sin(t * 0.9)); p.root.rotation.z = 0.12 * Math.sin(t * 1.4); const W = p.turn.children[0].userData.wings; if (W) for (const w of W) w.hinge.rotation.z = w.slow ? w.sx * (0.42 + 0.5 * Math.sin(t * 11)) : w.sx * (0.1 + 0.16 * Math.sin(t * 46 + (w.front ? 0 : 1.6))); else if (!p.mixer) p.turn.scale.y = p.turn.scale.x * (1 + 0.25 * Math.sin(t * 38)); }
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
  if (signs.length) moveSigns(dt);
  view.zoom += (view.zoomTo - view.zoom) * Math.min(1, dt * 2.2);
  const z = ease(view.zoom);
  view.seek += (view.seekTo - view.seek) * Math.min(1, dt * 3.2); const sk = ease(clamp(view.seek, 0, 1));
  view.fov = lerp(lerp(view.fovWide, view.fovTele, z), SEARCH.fov, sk); camera.fov = view.fov; camera.updateProjectionMatrix();
  const f = view.fov * D2R, sw = view.sway;
  const sy = sw * f * 0.15 * (Math.sin(t * 0.83) + 0.6 * Math.sin(t * 1.9 + 1)), sp = sw * f * 0.09 * (Math.sin(t * 1.07 + 2) + 0.5 * Math.sin(t * 2.3));
  const off = 1 - z;
  if (view.pan) { const k = Math.min(1, dt * 5); view.aimX += (view.pan.x - view.aimX) * k; view.aimY += (view.pan.y - view.aimY) * k; if (Math.abs(view.pan.x - view.aimX) < 0.004) view.pan = null; }
  const yaw = view.baseYaw + (view.offYaw || 0) * off * 0 + view.aimX + sy + 0.01 * Math.sin(t * 0.3);
  camera.position.copy(hab.camPos); camera.position.y = view.camH;
  const dist = pet ? pet.d : 10, ty = lerp(view.camH, view.lookH, 1);
  const pitch = lerp(Math.atan2(ty - view.camH, dist), -SEARCH.down, sk) + view.aimY + sp;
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
