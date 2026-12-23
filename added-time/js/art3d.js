/* Added Time: draws the menu pictures on the device for a player's own name, number, kit and hair.
   The pictures that come with the game show the usual player; js/art.js asks for these when he picks another, and keeps them.
   Each picture is the game's own player and stadium, posed and photographed while the menus are up. Loaded only when needed. */
import * as THREE from "../vendor/three.module.min.js";
import { Footballer } from "./players.js";

const WR = window.WR, V = (x, y, z) => new THREE.Vector3(x, y, z), PI = Math.PI;
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
const blobOf = (cv, q) => new Promise((ok) => cv.toBlob(ok, "image/webp", q));
const rgb = (h) => { const v = parseInt(h.slice(1), 16); return [v >> 16, (v >> 8) & 255, v & 255]; };
const apart = (a, b) => { const p = rgb(a), q = rgb(b); return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); };

export async function draw(names, onEach) {
  // the game's own player and stadium have to be there first
  for (let i = 0; i < 240 && !(WR.game.r3 && WR.game.r3.acts && WR.game.r3.clips && WR.game.r3.views && WR.game.r3.crowd); i++) await wait(500);
  const R = WR.game.r3;
  if (!R || !R.acts || !R.clips || !R.views) return false;
  const look = WR.look(), made = [];
  const mk = (size) => ({ body: R.canvasTex(size), head: R.canvasTex(size / 2) });
  const mats = (t) => [R.bodyMat.clone(), R.headMat.clone()].map((m, i) => { m.map = i ? t.head : t.body; made.push(m, i ? t.head : t.body); return m; });
  // his kit, and an opponent whose shirt cannot be mistaken for it
  const mine = mk(2048); R.paintKit(look, look.kit, mine.body); R.paintHair({ hair: look.hair, cut: "short" }, mine.head);
  const rival = ["liverpool", "chelsea", "newcastle", "brighton"].map((id) => WR.teamById(id)).find((t) => t && apart(t.shirt, look.kit.shirt) > 190) || WR.TEAMS.find((t) => apart(t.shirt, look.kit.shirt) > 190) || WR.TEAMS[0];
  const other = mk(1024); R.paintKit({ name: "", number: 5 }, rival, other.body); R.paintHair({ hair: "#17120f", cut: "fade" }, other.head, "rgba(190,135,105,0.55)");
  const me = mats(mine), them = mats(other);
  // one player, frozen at a moment of a recorded move, standing on the grass
  const man = (m, clip, t, o = {}) => {
    const f = new Footballer(R.source, R.rest, m[0], m[1], R.clips); f.play(clip); f.mixer.setTime(t); f.pin(); f.group.rotation.y = o.ry || 0;
    f.group.updateMatrixWorld(true);
    let low = 9; const v = V(0, 0, 0); f.figure.traverse((b) => { if (b.isBone) { b.getWorldPosition(v); low = Math.min(low, v.y); } });
    f.figure.position.y += (o.y !== undefined ? o.y : 0.035) - low; f.group.position.set(o.x || 0, 0, o.z || 0); f.group.updateMatrixWorld(true); return f;
  };
  const ball = (x, y, z) => { const b = R.ball.clone(true); b.position.set(x, y, z); b.rotation.set(0.6, 0.4, 0.2); b.traverse((o) => { o.visible = true; }); return b; };
  const flat = document.createElement("canvas"), fx = flat.getContext("2d", { willReadFrequently: true });
  const copy = (src, W, H) => { flat.width = W; flat.height = H; fx.clearRect(0, 0, W, H); fx.drawImage(src, 0, 0, W, H); };

  // the real stadium from anywhere, with these players on the grass; everything is put back as it was afterwards
  const ground = (objs, cam, o) => {
    const W = o.w, H = o.h, c = R.camera, shown = [R.runner, R.ball, R.motes, ...R.gates.map((G) => G.group), ...R.laneBits].filter(Boolean).map((x) => [x, x.visible]);
    const keep = { p: c.position.clone(), q: c.quaternion.clone(), fov: c.fov, aspect: c.aspect, endZ: R.endZ, sun: [R.sun, R.sun2].map((s) => [s, s.position.clone(), s.target.position.clone()]), time: R.grade && R.grade.uniforms.time.value };
    try {
      if (c.view && c.view.enabled) c.clearViewOffset();
      R.runner.visible = R.ball.visible = false; for (const G of R.gates) G.group.visible = false; if (R.motes) R.motes.visible = false;
      R.laneBits.forEach((x) => { x.visible = !!o.lanes; });
      R.renderer.setPixelRatio(1); R.renderer.setSize(W, H, false); R.composer.setPixelRatio(1); R.composer.setSize(W, H);
      objs.forEach((m) => R.scene.add(m.group || m));
      R.endZ = o.endZ || 0; R.end.position.z = R.endZ; R.sideClip[0].constant = 103.6 - R.endZ; R.boardClip[0].constant = 82 - R.endZ;
      c.fov = cam.fov || 40; c.aspect = W / H; c.updateProjectionMatrix(); c.position.set(...cam.p); c.lookAt(...cam.l); if (cam.roll) c.rotateZ(cam.roll); c.updateMatrixWorld(true);
      R.sun.position.set(-8, 16, 11); R.sun.target.position.set(0, 0, 0); R.sun2.position.set(9, 15, 9); R.sun2.target.position.set(0, 0, 0);
      for (let i = 0; i < 12; i++) R.animateStand(0.1);
      if (R.grade) R.grade.uniforms.time.value = 1;
      R.composer.render(0.016);
      copy(R.renderer.domElement, W, H);
    } finally {
      objs.forEach((m) => R.scene.remove(m.group || m));
      shown.forEach(([x, v]) => { x.visible = v; });
      c.position.copy(keep.p); c.quaternion.copy(keep.q); c.fov = keep.fov; c.aspect = keep.aspect; c.updateProjectionMatrix();
      R.endZ = keep.endZ; R.end.position.z = R.endZ; R.sideClip[0].constant = 103.6 - R.endZ; R.boardClip[0].constant = 82 - R.endZ;
      keep.sun.forEach(([s, p, t]) => { s.position.copy(p); s.target.position.copy(t); });
      if (R.grade) R.grade.uniforms.time.value = keep.time;
      R.resize();
    }
  };
  // the goalmouth pictures borrow the keeper from the shooting view
  const withKeeper = (to, f) => { const g = R.views.goal; g.enter({}); g.place({ x: 0, d: 11 }); const k = g.keeper; k.t = 0; k.pose(k.dive(V(...to), -0.02, k.ready(0, 0))); try { f(); } finally { g.leave(); } };

  // a lit portrait with nothing behind it, for his card: a small renderer of its own, let go at the end
  let ren = null, envT = null, pm = null;
  const studio = async (objs, cam) => {
    const W = 720, H = 800;
    if (!ren) {
      const cv = document.createElement("canvas");
      ren = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true, preserveDrawingBuffer: true });
      ren.toneMapping = THREE.ACESFilmicToneMapping; ren.toneMappingExposure = 1.12; ren.setPixelRatio(1); ren.setSize(W, H, false); ren.setClearColor(0, 0);
      const env = await new THREE.TextureLoader().loadAsync(new URL("models/env.jpg", document.baseURI).href); env.mapping = THREE.EquirectangularReflectionMapping; env.colorSpace = THREE.SRGBColorSpace;
      pm = new THREE.PMREMGenerator(ren); envT = pm.fromEquirectangular(env).texture; env.dispose();
    }
    const s = new THREE.Scene(); s.environment = envT; s.environmentIntensity = 0.9;
    for (const [col, power, x, y, z] of [[0xffffff, 2.6, -1.5, 3, 6], [0xeaf0ff, 1.5, 4, 2, 5], [0x8fb0ff, 1.6, 3, 3, -4], [0xffd9a8, 1.2, -4, 2.5, -3]]) { const l = new THREE.DirectionalLight(col, power); l.position.set(x, y, z); s.add(l); }
    s.add(new THREE.HemisphereLight(0xbfd0ff, 0x35502f, 1.0));
    objs.forEach((m) => s.add(m.group || m));
    const c = new THREE.PerspectiveCamera(cam.fov, W / H, 0.05, 100); c.position.set(...cam.p); c.lookAt(...cam.l);
    ren.render(s, c);
    copy(ren.domElement, W, H);
    // trim to the player himself
    const d = fx.getImageData(0, 0, W, H).data; let x0 = W, y0 = H, x1 = 0, y1 = 0;
    for (let y = 0; y < H; y += 2) for (let x = 0; x < W; x += 2) if (d[(y * W + x) * 4 + 3] > 12) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 > x0 && y1 > y0) { const part = fx.getImageData(x0, y0, x1 - x0 + 2, y1 - y0 + 2); flat.width = part.width; flat.height = part.height; fx.putImageData(part, 0, 0); }
  };

  const still = (clip, t, o) => man(me, clip, t, o);
  const SHOTS = {
    flood_hero: () => ground([still("Idle", 1, { ry: PI }), ball(0.62, 0.11, -0.15)], { p: [0.75, 0.62, 3.0], l: [0.18, 1.42, -3], fov: 62 }, { w: 800, h: 1200, endZ: 50 }),
    flood_wide: () => ground([still("Idle", 1, { ry: PI, x: 1.25 }), ball(1.8, 0.11, -0.15)], { p: [0.6, 0.7, 3.6], l: [0.2, 1.35, -4], fov: 40 }, { w: 1280, h: 720, endZ: 50 }),
    flood_empty: () => ground([], { p: [0, 1.2, 3.6], l: [0, 3.2, -10], fov: 50 }, { w: 1280, h: 800, endZ: 45 }),
    flood_win: () => ground([still("Victory", 3.72, { ry: -0.1 })], { p: [0, 0.7, 3.6], l: [0, 1.12, 0], fov: 38 }, { w: 1000, h: 900, endZ: 30 }),
    wing_touch: () => ground([still("Sprint", 0.47, { ry: PI }), ball(0.25, 0.11, -0.95)], { p: [-3.4, 0.35, 1.6], l: [0.3, 1.0, -1.2], fov: 36, roll: -0.07 }, { w: 1000, h: 900, endZ: 60, lanes: true }),
    wing_side: () => ground([still("Sprint", 0.47, { ry: PI }), ball(0.25, 0.11, -0.95)], { p: [-4.2, 0.5, -0.4], l: [0, 0.95, -0.3], fov: 30, roll: -0.05 }, { w: 1000, h: 900, endZ: 60, lanes: true }),
    defend_low: () => ground([still("Running_Jump", 0.28, { ry: PI / 2, y: 0.5, z: 0.05 }), man(them, "Soccer_Tackle", 0.5, { ry: PI / 2 - 0.6, x: 0.3, z: -0.42 }), ball(1.0, 0.3, 0.62)], { p: [4.2, 0.14, 0.9], l: [0, 0.95, 0], fov: 34, roll: 0.06 }, { w: 1000, h: 900, endZ: 40 }),
    pass_above: () => ground([still("Soccer_Pass", 0.68, { ry: PI - 0.5 }), ball(0.9, 0.11, -2.2), still("Sprint", 0.2, { ry: PI, x: 2.6, z: -5.2 }), man(them, "Dribble", 0.3, { ry: 0.2, x: -0.4, z: -4.2 }), man(them, "Dribble", 0.6, { ry: -0.3, x: 1.7, z: -3.0 }), man(them, "Idle", 0.6, { ry: 0, x: 3.9, z: -6.6 })], { p: [1.2, 11, -1.2], l: [1.2, 0, -3.4], fov: 38 }, { w: 1000, h: 900, endZ: 60 }),
    shoot_behind: () => withKeeper([2.3, 1.7, 0], () => ground([still("Soccer_Penalty_Kick", 0.92, { ry: PI }), ball(1.9, 1.75, -8.6)], { p: [-1.3, 0.45, 2.7], l: [0.7, 1.25, -11], fov: 40, roll: 0.04 }, { w: 1000, h: 900, endZ: 89 })),
    shoot_save: () => withKeeper([-2.5, 1.9, 0], () => ground([ball(-2.6, 2.0, -10.2)], { p: [1.4, 0.9, -6.2], l: [-1.2, 1.3, -11], fov: 44, roll: -0.05 }, { w: 1000, h: 900, endZ: 89 })),
    card_bronze: () => studio([still("Idle", 1, { ry: 0.22 })], { p: [0.15, 1.42, 2.5], l: [0.02, 1.36, 0], fov: 26 }),
    card_silver: () => studio([still("Idle", 2.2, { ry: -0.3 })], { p: [-0.1, 1.3, 2.4], l: [0, 1.36, 0], fov: 26 }),
    card_gold: () => studio([still("Victory", 3.72, { ry: -0.1 })], { p: [0, 1.25, 2.9], l: [0, 1.36, 0], fov: 28 }),
  };
  // only while the menus are up and nothing else wants the picture
  const free = async () => { for (let i = 0; i < 600 && !(WR.quiet && WR.quiet()); i++) await wait(1000); };
  let done = true;
  try {
    for (const name of names) {
      if (!SHOTS[name]) continue;
      await free();
      const card = name.startsWith("card_");
      await SHOTS[name]();
      const blob = await blobOf(flat, card ? 0.9 : 0.8);
      if (!blob || onEach(name, blob) === false) { done = false; break; }
      await wait(120);
    }
  } finally {
    if (ren) { if (pm) pm.dispose(); if (envT) envT.dispose(); ren.dispose(); ren.forceContextLoss(); }
    made.forEach((x) => x.dispose());
  }
  return done;
}
