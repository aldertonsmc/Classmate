// Model loading (one loader for everything) + the visual bike and rider: wheels, suspension, poses, crash tumble.
import * as THREE from '../vendor/three.module.min.js';
import { GLTFLoader } from '../vendor/jsm/loaders/GLTFLoader.js';
import { VEHICLE_PHYS } from './physics.js';
import { makeGraphicCanvas } from '../models/graphic.js';

const BASE = new URL('../models/', import.meta.url).href;
const loader = new GLTFLoader();
async function loadGLB(name) {
  try {
    const packed = document.documentElement.dataset.pack === 'json';
    let buf;
    if (packed) { const r = await fetch(BASE + name + '.glb.json'); if (!r.ok) return null; const j = await r.json(); const bin = atob(j.b64); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); buf = u.buffer; }
    else { const r = await fetch(BASE + name + '.glb'); if (!r.ok) return null; buf = await r.arrayBuffer(); }
    const g = await loader.parseAsync(buf, BASE);
    return g.scene;
  } catch (e) { console.warn('model failed', name, e.message); return null; }
}
export const POSES = ['attack', 'jump', 'stand', 'seated', 'superman', 'nohander', 'whip', 'heelclicker', 'tailwhip', 'crash',
  'cancan', 'nacnac', 'cliffhanger', 'tabletop', 'nofoot', 'barspin', 'tuck', 'kickless', 'cheer'];
const BASE_POSES = ['attack', 'jump', 'stand', 'seated'];
// Lazy loading: loadAssets only reads the manifest; assets.ensure(vehicle, { poses, lod }) fetches what a race needs.
export async function loadAssets(onProgress = () => {}) {
  const assets = { vehicles: {}, riders: { mx: {}, bmx: {}, scooter: {} }, lods: {}, riderLods: {}, masks: {}, manifest: null, graphics: new Map(), names: null, jobs: new Map() };
  try { const r = await fetch(BASE + 'manifest.json', { cache: 'no-cache' }); if (r.ok) { assets.manifest = await r.json(); assets.names = new Set((JSON.stringify(assets.manifest).match(/[a-z0-9_]+(?=\.glb")/g) || [])); } } catch (e) { /* no manifest yet */ }
  onProgress(0.5);
  const has = n => assets.names ? assets.names.has(n) : /^(mx|bmx|scooter|rider_(mx|bmx|scooter)_(attack|jump))$/.test(n);
  const once = (name, put) => { if (!assets.jobs.has(name)) assets.jobs.set(name, has(name) ? loadGLB(name).then(s => { if (s) put(s); }) : Promise.resolve()); return assets.jobs.get(name); };
  assets.has = has;
  // the crew's helmet-off heads (manifest `crew`, ids only): fetched on demand for the character select line-up
  assets.heads = {}; assets.crew = (assets.manifest && assets.manifest.crew && assets.manifest.crew.characters) || {};
  assets.ensureHead = id => { const c = assets.crew[id], n = c && c.head_file ? c.head_file.replace(/\.glb$/, '') : null; return n ? once(n, sc => { assets.heads[id] = sc; }) : Promise.resolve(); };
  assets.posesFor = v => POSES.filter(p => has(`rider_${v}_${p}`));
  assets.ensure = (v, { poses = null, extra = null, lod = false, onProgress: op } = {}) => {
    const jobs = []; const lodName = has(`${v}_lod`) ? `${v}_lod` : null, rlod = has(`rider_${v}_attack_lod`);
    if (lod && lodName) jobs.push(once(lodName, s => { assets.lods[v] = s; })); else jobs.push(once(v, s => { assets.vehicles[v] = s; }));
    if (lod && rlod) { assets.riderLods[v] = assets.riderLods[v] || {}; for (const p of ['attack', 'jump']) jobs.push(once(`rider_${v}_${p}_lod`, s => { assets.riderLods[v][p] = s; }));
      for (const p of (extra || [])) jobs.push(once(`rider_${v}_${p}`, s => { assets.riders[v][p] = s; })); }      // rivals: a few full-detail trick poses on top of the LOD body
    else for (const p of (poses || POSES)) jobs.push(once(`rider_${v}_${p}`, s => { assets.riders[v][p] = s; }));
    if (v === 'mx' && !assets.jobs.has('mask')) assets.jobs.set('mask', new Promise(res => { const im = new Image(); im.onload = () => { assets.masks.mx = im; res(); }; im.onerror = () => res(); im.src = new URL('../art/mx_graphic_mask.png', import.meta.url).href; }));
    if (v === 'mx') jobs.push(assets.jobs.get('mask'));
    let done = 0; if (op) jobs.forEach(j => j.then(() => op(++done / jobs.length)));
    return Promise.all(jobs);
  };
  onProgress(1);
  return assets;
}

const mat = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.6, metalness: 0.1, ...o });
function placeholderVehicle(kind) {
  const p = VEHICLE_PHYS[kind], g = new THREE.Group(), ch = new THREE.Group(); ch.name = 'chassis'; g.add(ch);
  const M = { main: mat('#ff7a3d'), dark: mat('#1c1d22'), metal: mat('#9aa0a8', { metalness: 0.7, roughness: 0.35 }), rubber: mat('#17171a', { roughness: 0.95 }), rim: mat('#e8e8ea', { metalness: 0.5 }), accent: mat('#ffffff') };
  for (const k in M) M[k].name = k;
  const box = (w, h, d, m, x, y, rz = 0, par = ch) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), M[m]); b.position.set(x, y, 0); b.rotation.z = rz; par.add(b); return b; };
  const wheel = (name, r, x, par) => { const w = new THREE.Group(); w.name = name; w.position.set(x, r, 0); const tw = Math.max(0.035, r * 0.2); const t = new THREE.Mesh(new THREE.TorusGeometry(r - tw, tw, 8, 20), M.rubber); const d = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.72, r * 0.72, 0.03, 12), M.rim); d.rotation.x = Math.PI / 2; const s = new THREE.Mesh(new THREE.BoxGeometry(r * 1.4, 0.03, 0.04), M.dark); w.add(t, d, s); par.add(w); return w; };
  wheel('wheel_r', p.rr, -p.wb, ch);
  const front = new THREE.Group(); front.name = 'front'; ch.add(front); wheel('wheel_f', p.rf, p.wb, front);
  if (kind === 'scooter') { box(0.62, 0.05, 0.12, 'main', 0, 0.1); box(0.04, 0.8, 0.04, 'metal', 0.31, 0.5, 0.08, front); box(0.05, 0.04, 0.5, 'dark', 0.29, 0.9, 0, front); }
  else if (kind === 'bmx') { box(0.6, 0.04, 0.04, 'main', -0.05, 0.56, 0.1); box(0.62, 0.04, 0.04, 'main', 0.0, 0.42, -0.5); box(0.5, 0.035, 0.04, 'main', -0.3, 0.4, 0.55); box(0.04, 0.55, 0.04, 'metal', 0.4, 0.55, 0.3, front); box(0.05, 0.04, 0.6, 'dark', 0.3, 0.95, 0, front); box(0.2, 0.04, 0.1, 'dark', -0.27, 0.64); }
  else { box(0.8, 0.3, 0.2, 'dark', 0, 0.5); box(0.75, 0.16, 0.24, 'main', -0.1, 0.8, 0.05); box(0.5, 0.05, 0.16, 'main', -0.6, 0.86, 0.25); box(0.06, 0.8, 0.14, 'metal', 0.5, 0.7, 0.42, front); box(0.4, 0.04, 0.16, 'main', 0.62, 0.72, -0.1, front); box(0.05, 0.04, 0.72, 'dark', 0.34, 1.04, 0, front); box(0.7, 0.05, 0.06, 'metal', -0.35, 0.36, -0.1); }
  return g;
}
function placeholderRider() {
  const g = new THREE.Group(); const M = { main: mat('#ff7a3d'), dark: mat('#20222a'), helmet: mat('#ffffff', { roughness: 0.3 }), boot: mat('#18181c') }; for (const k in M) M[k].name = k;
  const cap = (r, l, m, x, y, rz) => { const c = new THREE.Mesh(new THREE.CapsuleGeometry(r, l, 4, 8), M[m]); c.position.set(x, y, 0); c.rotation.z = rz; g.add(c); return c; };
  cap(0.15, 0.36, 'main', -0.12, 1.2, -0.5); cap(0.07, 0.42, 'main', 0.14, 1.2, 1.15).position.z = 0.2; cap(0.07, 0.42, 'main', 0.14, 1.2, 1.15).position.z = -0.2;
  cap(0.09, 0.4, 'dark', -0.2, 0.75, 0.7).position.z = 0.16; cap(0.09, 0.4, 'dark', -0.2, 0.75, 0.7).position.z = -0.16; cap(0.08, 0.3, 'boot', -0.08, 0.48, 0).position.z = 0.18; cap(0.08, 0.3, 'boot', -0.08, 0.48, 0).position.z = -0.18;
  const h = new THREE.Mesh(new THREE.SphereGeometry(0.17, 14, 10), M.helmet); h.position.set(0.1, 1.62, 0); g.add(h);
  return g;
}

function graphicTexture(assets, kind, col, number) {
  const mask = assets.masks[kind]; if (!mask) return null;
  const key = [kind, col.main, col.accent, col.dark, col.plate || '', number].join('|');
  if (!assets.graphics.has(key)) {
    const g = assets.manifest && assets.manifest.vehicles && assets.manifest.vehicles[kind] && assets.manifest.vehicles[kind].graphic;
    const cv = makeGraphicCanvas(mask, { main: col.main, accent: col.accent, dark: col.dark, plate: col.plate, numFill: col.numFill, numEdge: col.numEdge }, number, (g && g.numbers) || [], mask.width > 1024 ? 0.5 : 1);
    const t = new THREE.CanvasTexture(cv); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; assets.graphics.set(key, t);
  }
  return assets.graphics.get(key);
}
const FIXED = new Set(['metal', 'boot', 'dark', 'number', 'rubber']);      // shared fixed-colour materials: never recoloured
function numberTexture(assets, number, col) {
  const fill = col.numFill || col.accent || '#f4f1ea', edge = col.numEdge || col.dark || '#1b1d24', key = 'n|' + number + '|' + fill + '|' + edge; if (assets.graphics.has(key)) return assets.graphics.get(key);
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 256; const g = cv.getContext('2d');
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; const str = String(number).slice(0, 3);
  for (const [cx, size] of [[128, str.length > 1 ? 150 : 170], [384, str.length > 1 ? 190 : 215]]) { g.font = `italic 800 ${size}px "Barlow Condensed", "Arial Narrow", Arial, sans-serif`; g.lineWidth = size * 0.13; g.strokeStyle = edge; g.strokeText(str, cx, 134, 236); g.fillStyle = fill; g.fillText(str, cx, 134, 236); }
  const t = new THREE.CanvasTexture(cv); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; assets.graphics.set(key, t); return t;
}
function setNumber(root, tex) { const n = root.getObjectByName('rider_number'); if (!n) return; n.traverse(o => { if (!o.isMesh) return; const m = Array.isArray(o.material) ? o.material[0] : o.material; m.map = tex; m.alphaTest = 0.5; m.transparent = false; m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -2; m.needsUpdate = true; }); }
function prep(root, colours, shadow, gtex) {
  const own = new Map();
  root.traverse(o => {
    if (!o.isMesh) return; o.castShadow = shadow; o.frustumCulled = false;
    const conv = m => { if (!own.has(m)) { const c = m.clone(); const n = (m.name || '').replace(/_metal$/, ''); const col = FIXED.has(n) ? null : colours[n]; if (col) c.color.set(col); if (n === 'graphic' && gtex) c.map = gtex; own.set(m, c); } return own.get(m); };
    o.material = Array.isArray(o.material) ? o.material.map(conv) : conv(o.material);
  });
  return root;
}

// Where the helmet sits in a pose mesh: centre of the triangles that use the `helmet` material (cached per source scene).
const helmetAt = new WeakMap();
function helmetCentre(src) {
  if (helmetAt.has(src)) return helmetAt.get(src);
  const box = new THREE.Box3(), v = new THREE.Vector3(); src.updateMatrixWorld(true);
  src.traverse(o => { if (!o.isMesh) return; const mats = Array.isArray(o.material) ? o.material : [o.material], pos = o.geometry.attributes.position, idx = o.geometry.index;
    const groups = Array.isArray(o.material) ? o.geometry.groups : [{ start: 0, count: idx ? idx.count : pos.count, materialIndex: 0 }];
    for (const g of groups) { if (!mats[g.materialIndex] || mats[g.materialIndex].name !== 'helmet') continue; const end = Math.min(g.start + g.count, idx ? idx.count : pos.count); for (let i = g.start; i < end; i += 2) { v.fromBufferAttribute(pos, idx ? idx.getX(i) : i).applyMatrix4(o.matrixWorld); box.expandByPoint(v); } } });
  const c = box.isEmpty() ? null : box.getCenter(new THREE.Vector3()); helmetAt.set(src, c); return c;
}
// pose = transform of the whole rider relative to the bike when that pose has no mesh of its own: [pivotX, pivotY, rotZ, dx, dy]
const POSE_XF = { attack: [0, 0, 0, 0, 0], seated: [-0.08, 0.36, 0.06, -0.04, -0.05], jump: [-0.08, 0.36, 0.1, 0, 0.06], superman: [0.34, 1.02, -1.05, 0, 0.05], nohander: [-0.08, 0.36, 0.5, 0, 0.05], heelclicker: [0.34, 1.02, -0.35, 0, 0.22], whip: [-0.08, 0.36, 0.12, 0, 0.05], tailwhip: [0.3, 0.9, 0.1, 0, 0.35], crash: [0, 0.8, 0, 0, 0] };
const FEET = { mx: [-0.08, 0.36], bmx: [-0.1, 0.29], scooter: [0, 0.12] };

// Helmet off: the goggles, strap and anything else that sat on the helmet belong to other materials and would be left floating on the
// face. Per pose model (cached): geometries with those triangles dropped, and the pitch of the head read from where the goggles sat.
const bareAt = new WeakMap();
function bareHead(src) {
  if (bareAt.has(src)) return bareAt.get(src);
  const out = { geo: [], tilt: 0 }, c = helmetCentre(src); bareAt.set(src, out); if (!c) return out;
  const box = new THREE.Box3(), v = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), list = []; src.updateMatrixWorld(true);
  src.traverse(o => { if (o.isMesh) list.push(o); });
  for (const o of list) { if ((Array.isArray(o.material) ? o.material[0] : o.material).name !== 'helmet') continue; const pos = o.geometry.attributes.position; for (let i = 0; i < pos.count; i++) box.expandByPoint(v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld)); }
  if (box.isEmpty()) return out;
  const half = box.getSize(new THREE.Vector3()).multiplyScalar(0.5), R = Math.max(half.x, half.y, half.z) * 1.2, rIn = Math.min(half.x, half.y, half.z) * 0.72; let fx = 0, fy = 0, fw = 0;
  list.forEach((o, n) => { const mat = Array.isArray(o.material) ? o.material[0] : o.material; if (mat.name === 'helmet' || Array.isArray(o.material)) return;
    const g = o.geometry, pos = g.attributes.position, idx = g.index; if (!idx) return; const arr = idx.array, keep = []; let cut = 0;
    for (let i = 0; i + 2 < arr.length; i += 3) {
      v.fromBufferAttribute(pos, arr[i]).applyMatrix4(o.matrixWorld); a.fromBufferAttribute(pos, arr[i + 1]).applyMatrix4(o.matrixWorld); b.fromBufferAttribute(pos, arr[i + 2]).applyMatrix4(o.matrixWorld);
      const far = Math.max(v.distanceTo(c), a.distanceTo(c), b.distanceTo(c)), near = Math.min(v.distanceTo(c), a.distanceTo(c), b.distanceTo(c));
      if (far < R && near > rIn) { cut++; const w = a.clone().sub(v).cross(b.clone().sub(v)).length(); fx += ((v.x + a.x + b.x) / 3 - c.x) * w; fy += ((v.y + a.y + b.y) / 3 - c.y) * w; fw += w; }
      else keep.push(arr[i], arr[i + 1], arr[i + 2]);
    }
    if (cut) { const ng = g.clone(); ng.setIndex(keep); out.geo[n] = ng; } });
  if (fw > 0 && Math.hypot(fx, fy) / fw > 0.02) out.tilt = Math.max(-0.3, Math.min(0.15, Math.atan2(fy, fx) * 0.5));
  return out;
}
// `scale` (the crew: about 0.86 for an 8 year old, 1 for 11+) shrinks rider and vehicle together about the ground point under the bike,
// so the tyres still sit on the dirt; the physics underneath is the same for everyone. `character` adds skin / hair colours.
export function createRider(assets, { vehicle = 'mx', colours = {}, shadow = false, number = '', lod = false, ghost = false, tint = null, scale = 1, character = null, head = false } = {}) {
  const SC = Math.max(0.6, Math.min(1.25, +scale || 1)); if (character) colours = { ...(character.skin ? { skin: character.skin } : {}), ...(character.hair ? { hair: character.hair } : {}), ...colours };
  const p = VEHICLE_PHYS[vehicle] || VEHICLE_PHYS.mx; let sag0 = 0.07;
  const col = { main: '#ff7a3d', accent: '#f4f1ea', dark: '#1b1d24', helmet: '#ff7a3d', ...colours }; if (!col.rim) col.rim = col.main;
  const group = new THREE.Group(), root = new THREE.Group(), tilt = new THREE.Group(), bikeSpin = new THREE.Group(); group.add(root); root.add(tilt); tilt.add(bikeSpin); root.scale.setScalar(SC);
  const src = (lod && assets.lods[vehicle]) || assets.vehicles[vehicle] || assets.lods[vehicle];
  const bike = prep(src ? src.clone(true) : placeholderVehicle(vehicle), col, shadow, src ? graphicTexture(assets, vehicle, col, String(number || '')) : null); bikeSpin.add(bike);
  const wr = bike.getObjectByName('wheel_r'), wf = bike.getObjectByName('wheel_f'), front = bike.getObjectByName('front'), crank = bike.getObjectByName('crank');
  const wr0 = wr ? wr.position.clone() : null, wf0 = wf ? wf.position.clone() : null;
  const forkLower = bike.getObjectByName('fork_lower'), swingarm = bike.getObjectByName('swingarm'), fork0 = forkLower ? forkLower.position.clone() : null;
  const front0 = front ? front.quaternion.clone() : null, qY = new THREE.Quaternion(), AX_Y = new THREE.Vector3(0, 1, 0);
  const susDirect = !!(forkLower && wf && wf.parent === front);
  const frontQi = new THREE.Quaternion(); if (front && wf && wf.parent === front) frontQi.copy(front.quaternion).invert();
  const riderPivot = new THREE.Group(), riderHold = new THREE.Group(); riderPivot.add(riderHold); tilt.add(riderPivot);
  const meshes = {}; let set = assets.riders[vehicle] && Object.keys(assets.riders[vehicle]).length ? assets.riders[vehicle] : assets.riders.mx || {};
  const useLod = lod && assets.riderLods[vehicle] && assets.riderLods[vehicle].attack;
  if (useLod) { set = { ...assets.riderLods[vehicle] }; const full = assets.riders[vehicle] || {}; for (const k in full) if (!set[k] && !BASE_POSES.includes(k) && k !== 'crash' && k !== 'cheer') set[k] = full[k]; }
  const ntex = number !== '' && !ghost && typeof document !== 'undefined' ? numberTexture(assets, String(number), col) : null;
  for (const k in set) { meshes[k] = prep(set[k].clone(true), col, shadow); if (ntex) setNumber(meshes[k], ntex); meshes[k].visible = false; riderHold.add(meshes[k]); }
  if (!meshes.attack) { meshes.attack = prep(placeholderRider(), col, shadow); riderHold.add(meshes.attack); }
  // helmet off (character select): hide the helmet and mount this character's head on the neck, in every pose
  const headSrc = head && character && assets.heads && assets.heads[character.id], crewC = headSrc && assets.crew[character.id];
  if (headSrc) { const drop = (assets.manifest.crew.neck_to_helmet_centre || 0.172);
    for (const k in set) { const c = meshes[k] && helmetCentre(set[k]); if (!c) continue; const bare = bareHead(set[k]), cl = [];
      meshes[k].traverse(o => { if (o.isMesh) cl.push(o); });
      cl.forEach((o, i) => { for (const m of (Array.isArray(o.material) ? o.material : [o.material])) if (m.name === 'helmet' || m.name === 'lens') m.visible = false; if (bare.geo[i]) o.geometry = bare.geo[i]; });
      // the head keeps its middle where the helmet's middle was and tips with the pose (the goggles gave away which way the face points)
      const h = headSrc.clone(true), hold = new THREE.Group(); h.traverse(o => { if (o.isMesh) { o.castShadow = shadow; o.frustumCulled = false; } }); h.scale.setScalar(crewC.head_scale || 1.2);
      const hs = (crewC.head_scale || 1.2) / 1.2, d = drop * hs; hold.rotation.z = bare.tilt; hold.position.set(c.x + Math.sin(bare.tilt) * d, c.y - Math.cos(bare.tilt) * d, c.z); hold.add(h); meshes[k].add(hold); } }
  const fit = new THREE.Vector3(); if (vehicle !== 'mx' && !(assets.riders[vehicle] && assets.riders[vehicle].attack) && !useLod) fit.set(vehicle === 'scooter' ? 0.05 : 0.02, vehicle === 'scooter' ? -0.12 : -0.05, 0);
  if (ghost) group.traverse(o => { if (!o.isMesh) return; const conv = m => { const c = m.clone(); c.transparent = true; c.opacity = tint ? 0.46 : 0.34; c.depthWrite = false; if (c.color) c.color.lerp(new THREE.Color(tint || '#bfe6ff'), tint ? 0.72 : 0.6); if (c.emissive) { c.emissive.set(tint || '#3a6a8a'); if (tint) c.emissive.multiplyScalar(0.35); } return c; }; o.material = Array.isArray(o.material) ? o.material.map(conv) : conv(o.material); o.castShadow = false; o.renderOrder = 3; });
  const headP = new THREE.Vector3(); if (front) { bike.updateMatrixWorld(true); front.getWorldPosition(headP); }
  const chassisN = bike.getObjectByName('chassis'), chassis = chassisN && front && front.parent === chassisN ? chassisN : null, qW = new THREE.Quaternion(); let whipWas = false;
  const chassis0q = chassis ? chassis.quaternion.clone() : null, chassis0p = chassis ? chassis.position.clone() : null, steerP = new THREE.Vector3(), steerAxis = new THREE.Vector3(0, 1, 0);
  if (chassis) { steerP.copy(front.position).applyQuaternion(chassis0q).add(chassis0p); steerAxis.applyQuaternion(front0).applyQuaternion(chassis0q).normalize(); }
  const feet = FEET[vehicle] || FEET.mx;
  const cur = { px: 0, py: 0, rz: 0, dx: 0, dy: 0 }; let shown = null, spinR = 0, spinF = 0, roll = 0, yaw = 0, whipSpin = 0, whipDir = 1, barA = 0, crankA = 0, wv = 0, clock = 0, lay = 0, susR = 0, susF = 0;
  let bob = 0, bobV = 0, airT = 0, wasAir = false, leanS = 0, popS = 0;
  const fall = { on: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, rot: 0, w: 0, sq: 0, hit: false, t: 0 };
  const v = new THREE.Vector3();
  function update(s, dt) {
    // s: {x,y,a,z, comp:[r,f], spin:[r,f], airborne, pose, crashed, lean, gas, speed, vx, vy, wheelie 0..1, impact, ground(x), blink}
    clock += dt; const k = Math.min(1, dt * 11);
    wv += ((s.wheelie || 0) * 0.42 - wv) * Math.min(1, dt * 7);
    const a = s.a + wv, c = Math.cos(s.a), sn = Math.sin(s.a);
    const ox = p.wb * (Math.cos(wv) - 1), oy = p.wb * Math.sin(wv);            // wheelie pivots on the rear tyre
    root.position.set(s.x + sn * p.comY + c * ox - sn * oy, s.y - c * p.comY + sn * ox + c * oy, s.z); root.rotation.z = a;
    spinR -= s.spin[0] * dt / SC; spinF -= s.spin[1] * dt / SC;
    // suspension: wheels ride up into the bike; on the trail bike the fork sliders and the swingarm move with them
    const ks = Math.min(1, dt * 40) || 1; susR += ((s.comp[0] - sag0) / SC - susR) * ks; susF += ((s.comp[1] - sag0) / SC - susF) * ks;
    if (wr) { const d = swingarm ? Math.max(-0.07, Math.min(0.2, susR * 1.15)) : susR; wr.position.copy(wr0); wr.position.y += d; wr.rotation.z = spinR; if (swingarm) swingarm.rotation.z = -Math.asin(Math.max(-0.4, Math.min(0.4, d / 0.512))); }
    if (wf) {
      if (susDirect) { const t = Math.max(-0.02, Math.min(0.2, susF * 1.103 * 1.15)); wf.position.copy(wf0); wf.position.y += t; forkLower.position.copy(fork0); forkLower.position.y += t; }
      else { v.set(0, susF, 0).applyQuaternion(frontQi); wf.position.copy(wf0).add(v); }
      wf.rotation.z = spinF; }
    if (crank && s.gas > 0.1 && !s.airborne) { crankA -= Math.min(14, s.speed * 1.1) * dt; crank.rotation.z = crankA; }
    airT = s.airborne ? airT + dt : 0;
    let pose = s.crashed ? 'crash' : s.pose || (s.airborne ? (airT < 0.28 && meshes.stand ? 'stand' : 'jump') : 'attack');
    const whip = pose === 'whip', table = pose === 'tabletop', kl = pose === 'kickless', tw = pose === 'tailwhip' || kl;
    // crashed: the bike flops onto its side once it has hit the dirt
    lay = s.crashed ? Math.min(1, lay + dt * 2.6) : 0;
    roll += ((s.crashed ? 1.32 * lay : whip ? 1.05 : table ? 1.3 : 0) - roll) * k; yaw += ((whip ? 0.6 : table ? 0.35 : 0) - yaw) * k;
    tilt.rotation.x = roll; tilt.rotation.y = yaw;
    // barspin: the bars (the whole `front` assembly) spin about the steering axis and always finish the turn
    if (front0) { if (pose === 'barspin') barA += dt * 15; else if (barA > 0) { const target = Math.ceil(barA / (Math.PI * 2) - 0.05) * Math.PI * 2; barA = Math.min(target, barA + dt * 19); if (barA >= target) barA = 0; }
      if (barA) front.quaternion.copy(front0).multiply(qY.setFromAxisAngle(AX_Y, barA)); else front.quaternion.copy(front0); }
    if (tw && !whipSpin) whipDir = kl ? -1 : 1;
    // tailwhip: the bike spins flat under the rider and always finishes the turn it is on
    if (tw) whipSpin += dt * 12.5; else if (whipSpin > 0) { const target = Math.ceil(whipSpin / (Math.PI * 2) - 0.05) * Math.PI * 2; whipSpin = Math.min(target, whipSpin + dt * 16); if (whipSpin >= target) whipSpin = 0; }
    // (manifest round 5) the frame or deck alone swings about the steering axis: `chassis` turns about the `front` pivot along the raked
    // steering axis and `front` (its child) is turned back by the same angle, so bars, fork and front wheel stay exactly in the rider's hands
    { const th = whipSpin * whipDir;
      if (chassis && front0) { if (th) { qW.setFromAxisAngle(steerAxis, th); chassis.quaternion.copy(qW).multiply(chassis0q); chassis.position.copy(chassis0p).sub(steerP).applyQuaternion(qW).add(steerP); } else if (whipWas) { chassis.quaternion.copy(chassis0q); chassis.position.copy(chassis0p); } whipWas = !!th; }
      else { const cs = Math.cos(th), sn2 = Math.sin(th); bikeSpin.rotation.y = th; bikeSpin.position.set(headP.x - (headP.x * cs + headP.z * sn2), 0, headP.z - (-headP.x * sn2 + headP.z * cs)); }
      if (front0 && (barA || th)) front.quaternion.copy(front0).multiply(qY.setFromAxisAngle(AX_Y, barA - th)); }
    if (s.crashed && !meshes.crash) pose = meshes.superman ? 'superman' : 'attack';
    const mesh = meshes[pose] ? pose : 'attack';
    if (shown !== mesh) { for (const n in meshes) meshes[n].visible = n === mesh; if (shown) popS = 1; shown = mesh; }
    const xf = meshes[pose] && pose !== 'attack' ? POSE_XF.attack : (POSE_XF[pose] || POSE_XF.attack);
    cur.px += (xf[0] - cur.px) * k; cur.py += (xf[1] - cur.py) * k; cur.rz += (xf[2] - cur.rz) * k; cur.dx += (xf[3] - cur.dx) * k; cur.dy += (xf[4] - cur.dy) * k;
    // body spring: soak up landings, stand tall off the lip
    if (s.impact) bobV -= Math.min(3.2, s.impact * 0.4);
    if (s.airborne && !wasAir) bobV += 1.5; wasAir = !!s.airborne;
    const h = Math.min(dt, 0.03); bobV += (-150 * bob - 13 * bobV) * h; bob += bobV * h; if (bob < -0.17) bob = -0.17; else if (bob > 0.11) bob = 0.11;
    leanS += ((s.lean || 0) - leanS) * Math.min(1, dt * 9); popS = Math.max(0, popS - dt * 7);
    const sus = Math.max(0, ((s.comp[0] + s.comp[1]) * 0.5 - sag0)) * 0.5;
    if (s.crashed) {
      if (!fall.on) { fall.on = true; group.add(riderPivot); fall.x = s.x; fall.y = s.y + 0.5; fall.z = s.z; fall.vx = Math.max(-2, (s.vx || 0) * 0.8) + 2.2; fall.vy = Math.max(4.6, (s.vy || 0) * 0.5 + 4.6); fall.rot = s.a; fall.w = -7.5; fall.sq = 0; fall.t = 0; }
      fall.t += dt;
      const g = s.ground ? s.ground(fall.x) + 0.42 * SC : fall.y;
      fall.vy -= 16 * dt; fall.x += fall.vx * dt; fall.y += fall.vy * dt; fall.rot += fall.w * dt; fall.z += (s.z + 0.55 - fall.z) * Math.min(1, dt * 2);
      if (fall.y < g) { fall.y = g; if (fall.vy < -1.5) { fall.vy *= -0.5; fall.vx *= 0.72; fall.w *= 0.65; fall.sq = 1; fall.hit = true; } else { fall.vy = 0; fall.vx *= 1 - Math.min(1, 4 * dt); fall.w *= 1 - Math.min(1, 6 * dt); const flat = Math.round((fall.rot - Math.PI / 2) / Math.PI) * Math.PI + Math.PI / 2; fall.rot += (flat - fall.rot) * Math.min(1, dt * 6); } }
      fall.sq = Math.max(0, fall.sq - dt * 5);
      riderPivot.position.set(fall.x, fall.y, fall.z); riderPivot.rotation.set(0, 0, fall.rot); riderPivot.scale.set(SC * (1 + fall.sq * 0.25), SC * (1 - fall.sq * 0.3), SC); riderHold.position.set(0, -0.85, 0); riderHold.scale.setScalar(1);
    } else {
      if (fall.on) { fall.on = false; tilt.add(riderPivot); riderPivot.scale.setScalar(1); riderPivot.rotation.set(0, 0, 0); }
      // lean and crouch pivot on the footpegs so hands and feet stay near the bike
      const lr = -leanS * (s.airborne ? 0.16 : 0.2) - bob * 0.55 + (s.wheelie || 0) * -0.12;
      const usePose = cur.rz !== 0 || cur.px !== 0;
      const px = usePose ? cur.px : feet[0], py = usePose ? cur.py : feet[1];
      riderPivot.position.set(px + cur.dx - leanS * 0.05, py + cur.dy + bob * 0.9 - sus, 0); riderPivot.rotation.z = cur.rz + lr;
      riderHold.position.set(-px + fit.x, -py + fit.y, 0);
      riderPivot.scale.set(1 - bob * 0.25, 1 + bob * 0.6 + popS * 0.05, 1);
    }
    group.visible = !(s.blink > 0) || Math.floor(clock * 16) % 2 === 0;
  }
  return { group, update, vehicle, fall, scale: SC, setSag(sg) { sag0 = sg; }, hasPose: n => !!meshes[n] };
}
