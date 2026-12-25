// Race loop: player + AI rivals on the shared physics, tricks, nitro, camera, events. Interface is fixed in BRIEF.md.
import * as THREE from '../vendor/three.module.min.js';
import { buildTrack } from './track.js';
import { TRACK_DEFS, REGIONS, rivalPlan, TIERS, tierOf } from './tracks/index.js';
export { REGIONS, TIERS };
import { DT, makeParams, createBike, stepBike, aiControl, makeRivalAI, playerParams, launchBike, RIVAL_STATS, RIVAL_STYLES, creditAnswer, ANSWER_S } from './physics.js';
export { KEYMAP, KEY_HELP } from './input.js';
export { RIVAL_STYLES };
import { createWorld, LANE_Z } from './world.js';
import { loadAssets, createRider } from './rider.js';

const built = new Map(); const getTrack = id => { if (!built.has(id)) built.set(id, buildTrack(TRACK_DEFS.find(d => d.id === id) || TRACK_DEFS[0])); return built.get(id); };
export const TRACKS = TRACK_DEFS.map(d => ({ id: d.id, name: d.name, region: d.region, regionId: d.regionId, lengthM: Math.round(getTrack(d.id).length), laps: d.laps, difficulty: d.difficulty, parTimeMs: d.parTimeMs, trickTarget: d.trickTarget || (2000 + 1500 * d.difficulty) * d.laps }));
export const VEHICLES = [
  { id: 'mx', name: 'Trail Bike', blurb: 'Big power, long suspension. Eats jumps for breakfast.', base: { power: 0.7, grip: 0.6, suspension: 0.8, nitro: 0.5 } },
  { id: 'bmx', name: 'BMX', blurb: 'Light and flicky. Spins fast for huge trick combos.', base: { power: 0.45, grip: 0.55, suspension: 0.4, nitro: 0.7 } },
  { id: 'scooter', name: 'Stunt Scooter', blurb: 'Tiny wheels, giant tailwhips. Tricky on the rough stuff.', base: { power: 0.4, grip: 0.45, suspension: 0.3, nitro: 0.8 } },
];
const ALL = ['mx', 'bmx', 'scooter'];
// Trick inputs: a direction tapped or held in the air (held 0.9 s = `holdName`, worth more), or a two-direction sequence
// ('left+up' = left then up within half a second). Flips come from holding lean and combine by name ("Superman Backflip").
const MB = ['mx', 'bmx'], BS = ['bmx', 'scooter'];
// Tricks held back until their pose reads properly (review 4, finding 3): `vehicle:id`. Remove an entry when ASSETS ships a better pose.
const HELD_BACK = new Set([]);            // round 5: ASSETS re-made Can Can, the tailwhips and Kickless Rewind (manifest 20:33), so all are back in
const ALL_TRICKS = [
  { id: 'superman', name: 'Superman', holdName: 'Superman Seat Grab', input: 'up', points: 400, vehicles: MB, pose: 'superman' },
  { id: 'superman', name: 'Superman', holdName: 'Flying Squirrel', input: 'up', points: 400, vehicles: ['scooter'], pose: 'superman' },
  { id: 'nohander', name: 'No Hander', holdName: 'No Hander Lander', input: 'down', points: 250, vehicles: ALL, pose: 'nohander' },
  { id: 'whip', name: 'Whip', holdName: 'Turndown Whip', input: 'left', points: 300, vehicles: ['mx'], pose: 'whip' },
  { id: 'tabletop', name: 'Tabletop', holdName: 'Flat Tabletop', input: 'left', points: 300, vehicles: ['bmx'], pose: 'tabletop' },
  { id: 'barspin', name: 'Barspin', holdName: 'Double Barspin', input: 'left', points: 320, vehicles: ['scooter'], pose: 'barspin' },
  { id: 'heelclicker', name: 'Heel Clicker', holdName: 'Double Heel Clicker', input: 'right', points: 350, vehicles: ['mx'], pose: 'heelclicker' },
  { id: 'tailwhip', name: 'Tailwhip', holdName: 'Double Tailwhip', input: 'right', points: 350, vehicles: BS, pose: 'tailwhip' },
  // two-direction sequences
  { id: 'cancan', name: 'Can Can', holdName: 'Can Can Stretch', input: 'left+up', points: 520, vehicles: ['mx'], pose: 'cancan', seq: true },
  { id: 'nacnac', name: 'Nac Nac', holdName: 'Look Back Nac Nac', input: 'right+down', points: 560, vehicles: ['mx'], pose: 'nacnac', seq: true },
  { id: 'cliffhanger', name: 'Cliffhanger', holdName: 'Big Cliffhanger', input: 'up+down', points: 750, vehicles: ['mx'], pose: 'cliffhanger', seq: true },
  { id: 'nofoot', name: 'No Footer', holdName: 'No Foot Can', input: 'up+right', points: 500, vehicles: BS, pose: 'nofoot', seq: true },
  { id: 'barspin', name: 'Barspin', holdName: 'Double Barspin', input: 'down+left', points: 540, vehicles: ['bmx'], pose: 'barspin', seq: true },
  { id: 'tuck', name: 'Tuck No Hander', holdName: 'Long Tuck', input: 'down+up', points: 460, vehicles: ['bmx'], pose: 'tuck', seq: true },
  { id: 'kickless', name: 'Kickless Rewind', holdName: 'Double Rewind', input: 'right+left', points: 620, vehicles: ['scooter'], pose: 'kickless', seq: true },
  { id: 'backflip', name: 'Backflip', input: 'lean-back', points: 600, vehicles: ALL, flip: 1 },
  { id: 'frontflip', name: 'Frontflip', input: 'lean-forward', points: 700, vehicles: ALL, flip: 1 },
  { id: 'doubleback', name: 'Double Backflip', input: 'lean-back x2', points: 1600, vehicles: ALL, flip: 2 },
  { id: 'doublefront', name: 'Double Frontflip', input: 'lean-forward x2', points: 1900, vehicles: ALL, flip: 2 },
  { id: 'tripleflip', name: 'Triple Flip', input: 'lean x3', points: 3500, vehicles: ALL, flip: 3 },
];
export const TRICKS = ALL_TRICKS.map(t => ({ ...t, vehicles: t.vehicles.filter(v => !HELD_BACK.has(v + ':' + t.id)) })).filter(t => t.vehicles.length);
const RIVAL_TRICKS = { mx: ['superman', 'nohander', 'whip'], bmx: ['superman', 'tabletop', 'nofoot'], scooter: ['superman', 'barspin', 'nohander'] };
const CRASH_KIND = { head: 'faceplant', landing: 'sideways', trick: 'trick', bottom: 'bellyflop' };     // + 'overcooked' / 'nosedive' by landing angle
// number plate looks from the shop: [plate background, number fill, number outline]
const PLATES = { 'plate-pro': ['#15181d', '#ffffff', '#15181d'], 'plate-champ': ['#d8231c', '#ffffff', '#5a0c08'], 'plate-gold': ['#e0a92e', '#2a1a00', '#fff3c8'] };
const lookOf = pl => { const c = { ...(pl.colours || {}) }, P = PLATES[(pl.style || {}).plate]; if (P) { c.plate = P[0]; c.numFill = P[1]; c.numEdge = P[2]; } return c; };
const GHOST_TINTS = ['#6fd3ff', '#ffd24a', '#c58bff'];
const TAU = Math.PI * 2, wrapA = a => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };
const clamp = (x, a, b) => x < a ? a : x > b ? b : x;

export async function createGame(canvas, opts = {}) {
  const asked = opts.quality || 'auto';       // 'auto' goes through to the world untouched so its frame-time probe can pick the tier
  const hi = asked === 'high' || (asked === 'auto' && (navigator.hardwareConcurrency || 4) >= 6 && !/Android|iPhone|iPad/i.test(navigator.userAgent));
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: hi, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, hi ? 2 : 1.25));
  renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.3;
  const world = createWorld(renderer, asked);
  const camera = new THREE.PerspectiveCamera(30, 16 / 9, 0.5, 1200);
  const assets = await loadAssets(opts.onProgress);
  const listeners = {}; const emit = (n, e) => (listeners[n] || []).forEach(f => { try { f(e); } catch (err) { console.error(err); } });
  // input: every source (touch, keyboard, gamepad...) keeps its own state; the game reads the merge
  const sources = {}, input = { gas: 0, brake: 0, lean: 0, trick: null, nitro: false };
  function setInput(i, src = 'main') {
    sources[src] = Object.assign(sources[src] || {}, i);
    let gas = 0, brake = 0, lean = 0, trick = null, nitro = false;
    for (const k in sources) { const s = sources[k]; gas = Math.max(gas, +s.gas || 0); brake = Math.max(brake, +s.brake || 0); lean += +s.lean || 0; trick = trick || s.trick || null; nitro = nitro || !!s.nitro; }
    input.gas = clamp(gas, 0, 1); input.brake = clamp(brake, 0, 1); input.lean = clamp(lean, -1, 1); input.trick = trick; input.nitro = nitro;
  }
  let introOn = false, pend = 0, race = null, show = null, raf = 0, last = 0, acc = 0, paused = false, disposed = false, lastOpts = null, token = 0, baseFov = 30, clock = 0;
  const cam = { x: 0, y: 3, d: 14, shake: 0, intro: 0, fov: 0, kick: 0, kickV: 0, zoom: 1, ts: 1, slowT: 0, slowTo: 1, zoomTo: 1 };
  const fx = (...a) => { try { world.fx?.(...a); } catch (e) { /* optional hook */ } };

  function resize() { const w = canvas.clientWidth || window.innerWidth, h = canvas.clientHeight || window.innerHeight; if (canvas.width !== Math.round(w * renderer.getPixelRatio()) || canvas.height !== Math.round(h * renderer.getPixelRatio())) { renderer.setSize(w, h, false); world.resize?.(w, h); } camera.aspect = w / h; baseFov = camera.aspect < 1.5 ? 38 : 30; }
  function dropRider(r) { world.scene.remove(r.vis.group); if (r.blob) world.scene.remove(r.blob); }
  function clearRace() { if (race) { dropGate(race); for (const r of race.riders) dropRider(r); for (const g of race.ghosts) dropRider(g); race = null; } if (show) { for (const r of show.riders) dropRider(r); show = null; emit('tags', []); camera.clearViewOffset(); world.setShowcase?.(false); } }
  const slowmo = (secs, scale, zoom = 0.78) => { cam.slowT = secs; cam.slowTo = scale; cam.zoomTo = zoom; };

  async function startRace(o = {}) {
    const my = ++token; lastOpts = o;
    const track = getTrack(o.trackId || TRACK_DEFS[0].id);
    const def = track.def, mode = o.mode || 'race', laps = mode === 'freeride' ? 1e6 : (o.laps || def.laps);
    const diff = clamp(o.difficulty ?? TIERS[o.tier] ?? 0.3, 0, 1), pl = o.player || {}, pv = ALL.includes(pl.vehicle) ? pl.vehicle : 'mx';
    const hc = o.handicap ? { startDelayMs: clamp(+o.handicap.startDelayMs || 0, 0, 15000), powerScale: clamp(+o.handicap.powerScale || 1, 0.6, 1.3) } : null;
    const stats = pl.stats || VEHICLES.find(v => v.id === pv).base;
    // rivals: a number (built-in roster) or a list of riders (the crew) that takes the first slots; built-in rivals fill the rest
    const crewR = Array.isArray(o.rivals) ? o.rivals.filter(Boolean).slice(0, 3) : null, nWant = crewR ? Math.max(crewR.length, clamp(o.rivalCount ?? 3, 0, 3)) : (o.rivals ?? 3);
    const plan = mode === 'race' ? rivalPlan(def, { vehicle: pv, diff, n: nWant, laps: o.laps || def.laps }) : [];
    if (crewR) crewR.forEach((c, i) => { const p = plan[i]; if (!p) return; p.builtIn = p.name; if (c.name) p.name = String(c.name); if (ALL.includes(c.vehicle)) p.vehicle = c.vehicle; if (c.colours) p.colours = lookOf(c); if (c.number !== undefined) p.number = String(c.number); p.character = c.character || null; const st = c.personality || c.style; if (RIVAL_STYLES[st]) p.style = st; });
    // ghosts: up to three recorded runs (this rider's best, a brother's, a parent's), each tinted with its owner's colour and name-tagged
    const okG = g => g && g.x && g.x.length > 4;
    const gl = (Array.isArray(o.ghosts) ? o.ghosts : []).filter(g => g && okG(g.data)).slice(0, 3).map(g => ({ name: String(g.name || 'Ghost'), colours: g.colours || {}, data: g.data }));
    if (!gl.length && okG(o.ghost)) gl.push({ name: o.ghostName || 'Your best', colours: pl.colours || {}, data: o.ghost, own: true });
    const gVeh = g => ALL.includes(g.data.vehicle) ? g.data.vehicle : pv;
    // only fetch what this race shows
    const jobs = [assets.ensure(pv, { onProgress: opts.onProgress })];
    for (const r of plan) jobs.push(assets.ensure(r.vehicle, { poses: ['attack', 'jump', ...RIVAL_TRICKS[r.vehicle]], extra: RIVAL_TRICKS[r.vehicle], lod: true }));
    for (const g of gl) jobs.push(assets.ensure(gVeh(g), { poses: ['attack', 'jump'], lod: true }));
    await Promise.all(jobs); if (my !== token || disposed) return null;
    clearRace(); world.setTrack(track); world.raiseGate?.(); world.skipIntro?.(); introOn = false;
    for (const k in sources) { delete sources[k].trick; sources[k].nitro = false; } setInput({}, 'main');      // a new race never inherits a held trick or nitro
    const riders = [], total = track.length * laps;
    const mk = (i, isPlayer, name, vehicle, colours, params, ai, ch = null, num = null) => {
      const bike = createBike(track, params, track.startX - 0.25 * i); bike.frozen = true;
      const vis = createRider(assets, { vehicle, colours, shadow: world.hi, lod: !isPlayer, number: isPlayer ? (pl.number || '8') : (num || String(11 + i * 13)), scale: ch && ch.scale, character: ch }); vis.setSag(params.sag); world.scene.add(vis.group);
      const r = { bike, vis, isPlayer, name, ai, vehicle, sc: vis.scale, character: ch && ch.id || null, colour: colours && colours.main || '#ff7a3d', colours: { ...(colours || {}) }, number: isPlayer ? String(pl.number || '8') : (num || String(11 + i * 13)), tagT: 0, side: 0, z: LANE_Z[i % LANE_Z.length], inp: { gas: 0, brake: 0, lean: 0, nitro: false, top: 1 }, blob: world.makeBlob(), finished: false, timeMs: 0, lap: 1, pose: null, poseT: 0, roostT: 0, progress: 0, impact: 0, react: 0, wheelie: 0, cheerT: 0 };
      r.blob.userData.k = 0.55 + 0.45 * r.sc; riders.push(r); return r;
    };
    const player = mk(0, true, pl.name || 'You', pv, lookOf(pl), playerParams(pv, stats, diff, hc), null, pl.character || null);
    plan.forEach((c, i) => { const r = mk(i + 1, false, c.name, c.vehicle, c.colours, makeParams(c.vehicle, RIVAL_STATS, { assist: 1, landTol: 2.2 }), makeRivalAI({ style: c.style, targetS: c.targetS, total, seed: def.seed + i * 7 + (o.seed || 0), cap: c.cap, pace: c.pace }), c.character || null, c.number || null);
      r.style = c.style; r.react = 0.05 + 0.1 * RIVAL_STYLES[c.style].lag * (0.6 + ((def.seed * (i + 3)) % 5) * 0.1); });
    race = { track, def, mode, laps, riders, player, time: 0, started: false, finished: false, nitro: 0.35, boostT: 0, startBoost: typeof o.startBoost === 'number' ? o.startBoost : null, hudT: 0, handicap: hc, tier: tierOf(diff),
      trick: null, air: [], recover: 0, trickTarget: def.trickTarget || (2000 + 1500 * def.difficulty) * (o.laps || def.laps), targetHit: false, crashKind: null, flame: pl.colours && pl.colours.flame || null, trickPoints: 0, bestCombo: 0, perfect: 0, crashes: 0, chain: 0, chainT: 0, recent: [], lapStart: 0, bestLap: 0, finishX: track.startX + total, results: [], diff, trickHeld: null,
      rec: mode === 'freeride' ? null : { x: [], y: [], a: [] }, recN: 0, ghosts: [], tagT: 0, wasAir: false, rpm: 0.1, bigAir: false, h2h: o._h2h || null, gate: null, tagsOn: false, straights: [], straightN: 0, playerChar: pl.character && pl.character.id || null };
    { // where a nitro gate could go: up to three long straights spread over the race, never the start or the run to the flag
      const L = track.length, all = []; for (let lap = 0; lap < Math.min(laps, 4); lap++) for (const st of track.straights) { const x0 = lap * L + st.x0, x1 = lap * L + st.x1; if (x0 > track.startX + 45 && x1 < race.finishX - 12 && st.len >= 22) all.push({ x0, x1, len: st.len }); }
      // the longest one in each third of the race
      for (let i = 0; i < 3; i++) { const a = track.startX + total * i / 3, b = track.startX + total * (i + 1) / 3, best = all.filter(q => q.x0 >= a && q.x0 < b).sort((p, q) => q.len - p.len)[0]; if (best) race.straights.push(best); } }
    gl.forEach((g, i) => { const tint = g.own ? null : new THREE.Color(g.colours.main || GHOST_TINTS[i]).lerp(new THREE.Color(GHOST_TINTS[i]), g.colours.main ? 0.15 : 1).getStyle();
      const vis = createRider(assets, { vehicle: gVeh(g), colours: g.colours, ghost: true, tint, lod: true }); vis.setSag(0.07); world.scene.add(vis.group);
      race.ghosts.push({ vis, name: g.name, own: !!g.own, colour: g.own ? '#bfe6ff' : (g.colours.main || GHOST_TINTS[i]), data: g.data, timeMs: g.data.timeMs || 0, st: { x: track.startX, y: 0, a: 0, z: -0.75 - 0.9 * i, comp: [0.07, 0.07], spin: [0, 0], airborne: false, pose: null, crashed: false, lean: 0 } }); });
    cam.x = player.bike.x - 4; cam.y = player.bike.y + 0.6; cam.d = 7.5; cam.intro = 1; cam.lead = undefined; cam.cx = undefined; cam.shake = 0; cam.ts = 1; cam.slowT = 0; cam.zoom = 1; cam.zoomTo = 1; cam.fov = 0; cam.kick = cam.kickV = 0;
    resize(); renderFrame(0);
    emit('hud', hudState()); emit('gates', []);                          // a new race starts from a clean HUD: speed 0, nitro at its start value
    setTimeout(() => race && my === token && emit('countdownReady', { trackId: def.id }), 0);
    return race;
  }
  // ---- Head to head, pass the phone: rider 1 runs the track alone, then rider 2 runs it against rider 1's ghost. Each rider has their own
  // vehicle, level, handicap and start boost. The clock starts at the gate for both, so a start delay counts against the delayed rider.
  let h2h = null;
  function h2hOpts(i) { const H = h2h, r = H.riders[i] || {}; return { trackId: H.trackId, laps: H.laps, mode: 'timetrial', player: r, difficulty: r.difficulty ?? H.difficulty, tier: r.tier, handicap: r.handicap || null, startBoost: r.startBoost,
    ghosts: i === 1 && H.runs[0] && H.runs[0].ghost ? [{ name: H.runs[0].name, colours: (H.riders[0] || {}).colours || {}, data: H.runs[0].ghost }] : [], _h2h: { run: i + 1, names: H.riders.map((x, k) => x.name || 'Rider ' + (k + 1)) } }; }
  function startHeadToHead(o = {}) { h2h = { trackId: o.trackId, laps: o.laps, difficulty: o.difficulty, riders: (o.riders || []).slice(0, 2), runs: [] }; return startRace(h2hOpts(0)); }
  function nextHeadToHead(over = {}) { if (!h2h || !h2h.runs[0]) return null; if (over && typeof over.startBoost === 'number') h2h.riders[1] = { ...h2h.riders[1], startBoost: over.startBoost }; return startRace(h2hOpts(1)); }
  function h2hDone(fin) { const H = h2h; if (!H) return; const i = fin.headToHead.run - 1;
    H.runs[i] = { name: H.riders[i]?.name || 'Rider ' + (i + 1), timeMs: fin.timeMs, trickPoints: fin.trickPoints, bestCombo: fin.bestCombo, perfectLandings: fin.perfectLandings, crashes: fin.crashes, handicap: fin.handicap, vehicle: H.riders[i]?.vehicle || 'mx', ghost: fin.ghost };
    if (i === 0) { emit('headToHeadTurn', { next: 2, nextName: H.riders[1]?.name || 'Rider 2', first: { ...H.runs[0], ghost: undefined } }); return; }
    const a = H.runs[0], b = H.runs[1], d = a.timeMs - b.timeMs, w = d === 0 ? -1 : d < 0 ? 0 : 1;
    emit('headToHead', { trackId: H.trackId, runs: [a, b].map(r => ({ ...r, ghost: undefined })), winner: w, winnerName: w < 0 ? null : H.runs[w].name, marginMs: Math.abs(d), tie: w < 0, trickWinner: a.trickPoints === b.trickPoints ? -1 : a.trickPoints > b.trickPoints ? 0 : 1 }); }
  // Drone flyover of the course before the gate question. Returns its length in seconds (0 when there is nothing to fly over).
  // 'introDone' fires when it hands over to the race camera or is skipped.
  function intro(o) { if (!race || race.started || !world.intro) return 0; const d = world.intro(o) || 0; introOn = d > 0; return d; }
  function skipIntro() { if (!introOn) return; world.skipIntro?.(); introOn = false; emit('introDone', { skipped: true }); }
  function setStartBoost(v) { if (race && !race.started) race.startBoost = clamp(+v || 0, 0, 1); }
  function go() {
    if (!race || race.started) return; skipIntro(); const R = race, pb = R.player.bike, sb = R.startBoost;
    R.started = true; for (const r of R.riders) r.bike.frozen = false; world.dropGate?.();
    // Holeshot: a quick right answer launches on the back wheel with a burst and a clear lead; a miss bogs in the gate. The handicap
    // head start (start delay) holds this rider on the line while the clock runs.
    const kind = R.mode === 'freeride' && sb !== null && sb < 0.15 ? 'normal' : launchBike(pb, sb);
    if (sb > 0) for (const r of R.riders) creditAnswer(r.ai, ANSWER_S * sb);      // a right answer at the start gate: ground the pace-setter does not chase
    if (kind === 'holeshot' || kind === 'boost') { R.boostT = 0.3 + sb * 0.5; R.player.wheelie = 1; fx('boost', pb.x, pb.y, 0, sb, R.flame); cam.shake = 0.2 + 0.25 * sb; cam.fov += 4 * sb; }
    if (R.handicap && R.handicap.startDelayMs > 0) pb.holdT = R.handicap.startDelayMs / 1000;
    R.startKind = kind; emit('start', { kind, boost: sb || 0, holdMs: R.handicap ? R.handicap.startDelayMs : 0 });
  }

  function trickDef(dir) { const v = race.player.vehicle; return TRICKS.find(t => t.input === dir && t.vehicles.includes(v)); }
  const isStale = id => race.recent.includes(id);
  const startSay = (d, extra) => emit('trick', { name: d.name, id: d.id, points: Math.round(d.points * (isStale(d.id) ? 0.5 : 1)), stale: isStale(d.id), combo: race.chain + 1, landed: null, state: 'start', ...extra });
  function closeTrick(keep) { const R = race; if (!R.trick) return; if (keep && R.trick.t > 0.25) R.air.push(R.trick); R.trickHeld = R.trick.dir; R.trick = null; R.player.pose = null; R.recover = 0.1; }

  function landPlayer(e) {
    const R = race, crash = e.quality === 'crash', items = [];
    if (R.trick) { R.trick = null; R.player.pose = null; }
    for (const it of R.air) { const held = it.t >= 0.9 && it.def.holdName; items.push({ id: it.def.id + (held ? '+' : ''), name: held ? it.def.holdName : it.def.name, pts: it.def.points * (0.7 + 0.6 * Math.min(1.6, it.t)) * (held ? 1.25 : 1) }); }
    R.air = []; R.recover = 0; R.player.bike.trickOpen = false;
    const n = Math.min(3, Math.abs(e.flips));
    let flip = null; if (n) { const d = TRICKS.find(t => t.id === (n >= 3 ? 'tripleflip' : n === 2 ? (e.flips > 0 ? 'doubleback' : 'doublefront') : (e.flips > 0 ? 'backflip' : 'frontflip'))); flip = { id: d.id, name: d.name, pts: d.points }; }
    if (e.quality === 'perfect') { R.perfect++; R.nitro = Math.min(1, R.nitro + 0.12); cam.fov += 3; fx('perfect', R.player.bike.x, R.track.heightAt(R.player.bike.x), 0, 1); }
    if (!items.length && !flip) { if (crash) { R.chain = 0; return; } if (e.quality === 'perfect') emit('trick', { name: e.quality === 'perfect' ? 'Perfect Landing' : 'Big Air', points: e.quality === 'perfect' ? 100 : 0, combo: R.chain, multiplier: 1, landed: e.quality, state: 'landed', boost: e.quality === 'perfect' }); if (e.quality === 'perfect' && e.big) R.trickPoints += 100; return; }
    // name: one trick + a flip reads as a single move ("Superman Backflip"); otherwise a list
    let name, fused = 1;
    if (flip && items.length === 1) { name = items[0].name + ' ' + flip.name; fused = 1.25; } else name = items.map(i => i.name).concat(flip ? [flip.name] : []).join(' + ');
    const all = flip ? items.concat([flip]) : items;
    if (crash) { R.chain = 0; emit('trick', { name, points: 0, combo: 0, multiplier: 0, landed: 'crash', state: 'landed' }); return; }
    // variety: a move you have not landed lately is worth full points and adds a link to the combo chain (several in one air, and on
    // across jumps while the chain timer lasts); a repeat is stale: half points and no link
    let pts = 0, fresh = 0; const distinct = new Set(), parts = [];
    for (const it of all) { const stale = R.recent.includes(it.id) || distinct.has(it.id); const p = it.pts * (stale ? 0.5 : 1); pts += p; if (!stale) fresh++; distinct.add(it.id); parts.push({ name: it.name, points: Math.round(p / 10) * 10, stale }); }
    for (const id of distinct) { const k = R.recent.indexOf(id); if (k >= 0) R.recent.splice(k, 1); R.recent.push(id); } while (R.recent.length > 3) R.recent.shift();
    R.chain = fresh ? R.chain + fresh : Math.max(1, R.chain); R.chainT = 10;
    const mult = Math.min(5, 1 + 0.25 * (R.chain - 1));
    pts = Math.round(pts * fused * mult * (e.quality === 'perfect' ? 1.5 : 1) / 10) * 10;
    R.trickPoints += pts; R.bestCombo = Math.max(R.bestCombo, R.chain); R.nitro = Math.min(1, R.nitro + pts / 3200);
    if (pts >= 1500 || n >= 2) { slowmo(0.45, 0.3, 0.74); fx('bigtrick', R.player.bike.x, R.player.bike.y, 0, Math.min(1, pts / 4000)); }
    emit('trick', { name, points: pts, combo: R.chain, multiplier: mult, fresh: fresh > 0, stale: fresh === 0, items: parts, landed: e.quality, state: 'landed', boost: e.quality === 'perfect' && e.big, total: R.trickPoints, target: R.trickTarget });
    if (!R.targetHit && R.trickPoints >= R.trickTarget) { R.targetHit = true; emit('trickTarget', { target: R.trickTarget, points: R.trickPoints }); fx('bigtrick', R.player.bike.x, R.player.bike.y, 0, 1); }
  }

  function stepRace(h = DT) {
    const R = race; if (!R || !R.started) return; R.time += h;
    const P = R.player, pb = P.bike;
    if (R.chainT > 0 && !pb.airborne) { R.chainT -= h; if (R.chainT <= 0) R.chain = 0; }
    for (const r of R.riders) {
      const b = r.bike;
      if (r.isPlayer) {
        if (r.finished) { r.inp.gas = b.speed < 9 ? 0.4 : 0; r.inp.brake = b.speed > 11 ? 0.5 : 0; r.inp.lean = 0; r.inp.nitro = false; b.trickOpen = false; }
        else {
          r.inp.gas = input.gas; r.inp.brake = input.brake; r.inp.lean = input.lean;
          const boost = R.boostT > 0; if (boost) R.boostT -= h;
          const useN = input.nitro && R.nitro > 0 && input.gas > 0;
          if (useN) R.nitro = Math.max(0, R.nitro - h * (0.24 - 0.06 * (b.p.nitroBoost - 1.22) / 0.12));
          if (useN && !r.nitroWas) { cam.shake = Math.max(cam.shake, 0.3); cam.fov += 2.5; fx('nitro', b.x, b.y, 0, 1, R.flame); emit('nitro', { on: true }); } else if (!useN && r.nitroWas) emit('nitro', { on: false });
          r.nitroWas = useN; r.inp.nitro = useN || boost;
          r.wheelie = b.wheelieT > 0 ? Math.min(1, b.wheelieT * 2.5) : 0;
          // tricks: hold for more points; you must be back on the bike before the wheels touch down
          if (b.airborne && !b.crashed) {
            const hgt = b.y - R.track.heightAt(b.x);
            if (!R.trick && R.recover <= 0 && input.trick && input.trick !== R.trickHeld && b.airTime > 0.12 && (hgt > 1.3 || b.vy > 2)) { const d = trickDef(input.trick); if (d) { R.trick = { def: d, t: 0, dir: input.trick }; P.pose = d.pose; b.airStyle = true; startSay(d); } }
            if (R.trick) {
              R.trick.t += h; const tr = R.trick;
              if (tr.t >= 0.9 && !tr.heldSaid && tr.def.holdName) { tr.heldSaid = true; emit('trick', { name: tr.def.holdName, points: Math.round(tr.def.points * 1.6), combo: R.chain + 1, landed: null, state: 'start', held: true }); }
              const closing = R.diff < 0.5 && hgt < 1.1 + Math.max(0, -b.vy) * 0.14 && b.vy < 0;      // assist: lets go just in time on the easier settings
              // a second direction straight after the first turns it into the sequence trick ('left+up')
              const seq = !tr.seq && !closing && input.trick && input.trick !== tr.dir && tr.t < 0.55 ? trickDef(tr.dir + '+' + input.trick) : null;
              if (seq) { tr.def = seq; tr.seq = true; tr.dir = input.trick; tr.heldSaid = false; P.pose = seq.pose; startSay(seq, { sequence: true }); }
              else if ((input.trick !== tr.dir && tr.t > 0.3) || closing || tr.t > 2.4) closeTrick(true);
            }
            if (R.recover > 0) R.recover -= h;
            if (R.trickHeld && input.trick !== R.trickHeld) R.trickHeld = null;   // needs a fresh press for the next trick
            b.trickOpen = !!R.trick || R.recover > 0;
          } else { R.trickHeld = null; if (!b.airborne) b.trickOpen = false; }
        }
      } else {
        if (r.finished) { r.inp.gas = b.speed < 9 ? 0.4 : 0; r.inp.brake = b.speed > 11 ? 0.5 : 0; r.inp.lean = 0; r.inp.nitro = false; r.inp.top = 1; }
        else { if (P.finished) r.ai.free = true; aiControl(b, r.ai, pb.x - R.track.startX, b.x - R.track.startX, r.inp, h); if (R.time < r.react) r.inp.gas = 0;
          for (const ev of r.ai.events) { if (ev === 'mistake') { world.emit('dust', b.x, b.y - 0.5, r.z, b.vx * 0.2, 1.2, 10, 1.4); r.impact = 6; emit('rival', { name: r.name, type: 'mistake' }); } else if (ev === 'nitro') { fx('nitro', b.x, b.y, r.z, 0.5); emit('rival', { name: r.name, type: 'nitro' }); } } r.ai.events.length = 0; }
        if (r.pose && r.pose !== 'cheer') { r.poseT -= h; if (r.poseT <= 0 || !b.airborne || b.landIn < 0.3) r.pose = null; }
      }
      stepBike(b, r.inp, h);
      for (const e of b.events) {
        if (e.type === 'land') {
          r.impact = Math.max(r.impact, e.impact);
          world.emit('dust', b.x, R.track.heightAt(b.x) + 0.1, r.z, b.vx * 0.25, 0.6, Math.min(14, 4 + e.impact * 1.2 | 0), 1.2 + Math.min(1, e.impact / 8));
          if (r.isPlayer) { R.lastLand = e; cam.shake = Math.min(0.5, e.impact * 0.04 + (e.big ? 0.08 : 0)); cam.kickV -= Math.min(5, e.impact * 0.55); fx('land', b.x, R.track.heightAt(b.x), r.z, Math.min(1, e.impact / 9)); landPlayer(e); emit('land', { quality: e.quality, impact: e.impact, airTimeMs: Math.round(e.airTime * 1000), big: e.big }); }
        } else if (e.type === 'takeoff') {
          if (r.isPlayer) { if (b.vy > 3) emit('takeoff', { x: b.x, preload: false }); }
          else if (r.ai && r.ai.rnd() < r.ai.st.flair) { const list = RIVAL_TRICKS[r.vehicle].filter(n => r.vis.hasPose(n)); if (list.length && b.vy > 5.2) { r.pose = list[(b.x | 0) % list.length]; r.poseT = 0.6; r.ai.tank = Math.min(1, r.ai.tank + 0.13); } }
        } else if (e.type === 'crash') {
          world.emit('dust', b.x, b.y - 0.4, r.z, b.vx * 0.3, 1.5, 16, 1.6); world.emit('roost', b.x, b.y - 0.4, r.z, b.vx * 0.4, 4, 10);
          fx('crash', b.x, b.y, r.z, r.isPlayer ? 1 : 0.5);
          if (r.isPlayer) { cam.shake = 0.6; R.air = []; R.trick = null; P.pose = null; R.chain = 0; R.crashes++; slowmo(0.3, 0.28, 0.9);
            const ld = e.why === 'landing' && R.lastLand; const kind = ld ? (Math.abs(ld.flips) >= 1 || Math.abs(ld.rot) > 2.4 ? 'overcooked' : ld.diff < 0 ? 'nosedive' : 'looped') : CRASH_KIND[e.why] || 'stack';
            R.crashKind = kind; emit('crash', { kind, why: e.why, x: e.x, y: e.y, speedKmh: Math.round(b.speed * 3.6) }); }
        } else if (e.type === 'respawn') { world.emit('dust', b.x, b.y - 0.5, r.z, 0, 0.8, 8, 1.2); if (r.isPlayer) emit('respawn', { x: e.x }); }
      }
      b.events.length = 0;
      // dust / roost
      if (!b.crashed && b.contact[0]) {
        r.roostT -= h;
        if (r.roostT <= 0) {
          const c = Math.cos(b.a), s = Math.sin(b.a), rx = b.x - c * b.p.wb * r.sc + s * b.p.comY, ry = b.y - s * b.p.wb - c * b.p.comY + 0.05;
          const drive = r.inp.gas * (b.slip > 0.02 || b.speed < 9 || b.bogT > 0 ? 1 : 0.35);
          if (b.speed > 3) world.emit('dust', rx - 0.2, ry, r.z, -b.vx * 0.05, 0.5, 1, 0.8 + b.speed * 0.03);
          if (drive > 0.3 && (r.isPlayer || world.hi)) world.emit('roost', rx - 0.25, ry + 0.05, r.z, -3 - b.speed * 0.22 * drive, 2.5 + b.speed * 0.18 * drive, drive > 0.9 || b.bogT > 0 ? 3 : 1);
          if (r.inp.nitro) world.emit('spark', rx - 0.1, ry + 0.35, r.z, -6, 0.5, 3, 1, r.isPlayer ? R.flame : null);
          r.roostT = 0.035 + (b.speed > 3 || b.bogT > 0 ? 0 : 0.2);
        }
      }
      // laps and finish
      r.progress = b.x - R.track.startX;
      if (!r.finished) {
        const lap = Math.floor(Math.max(0, r.progress) / R.track.length) + 1;
        if (lap > r.lap) { r.lap = lap; if (r.isPlayer) { const lt = R.time - R.lapStart; R.lapStart = R.time; if (!R.bestLap || lt < R.bestLap) R.bestLap = lt; const ms = Math.round(lt * 1000); if (lap <= R.laps) emit('lap', { lap, laps: R.laps, lapMs: ms, lapTimeMs: ms, bestLapMs: Math.round(R.bestLap * 1000), final: lap === R.laps }); } }
        if (b.x >= R.finishX) { r.finished = true; r.timeMs = Math.round(R.time * 1000); R.results.push(r); if (R.results.length === 1 && R.mode === 'race' && r.vis.hasPose('cheer')) r.cheerT = 3.2; if (r.isPlayer) finishRace(); }
      }
    }
    if (pb.airborne !== R.wasAir) { R.wasAir = pb.airborne; emit('air', { airborne: pb.airborne }); }
    { const st = R.straights[R.straightN]; if (st && !P.finished && pb.x >= st.x0 - Math.max(12, pb.speed * 2)) { R.straightN++; emit('straight', { lengthM: Math.round(st.len), etaMs: Math.round(1000 * Math.max(0, st.x0 - pb.x) / Math.max(4, pb.speed)), index: R.straightN, of: R.straights.length }); } }
    if (R.gate) stepGate(R, h);
    // the rest of a right gate's burst, when the straight it stood on was too short for all of it (Kangaroo Hop): paid on the next clear run
    if (R.gateBank > 0.25 && R.boostT <= 0 && !P.finished && !pb.airborne && !pb.crashed && pb.groundTime > 0.3 && !(R.gate && R.gate.state !== 'armed')) { const room = onStraight(R, pb.x, 16);
      if (room) { const bt = Math.min(R.gateBank, clamp((room - 6) / Math.max(8, pb.speed) * 1.3, 0, 2.4)); if (bt > 0.25) { R.gateBank -= bt; R.boostT = Math.max(R.boostT, bt); pb.boostT = Math.max(pb.boostT, bt * 0.85); fx('boost', pb.x, pb.y, 0, 0.7, R.flame); cam.fov += 2.5; } } }
    // ghost recording at 10 Hz
    if (R.rec && !P.finished && R.rec.x.length < 4000 && --R.recN <= 0) { R.recN = 12; R.rec.x.push(Math.round(pb.x * 20)); R.rec.y.push(Math.round(pb.y * 50)); R.rec.a.push(Math.round(pb.a * 100)); }
    // engine note: five gears, revs flare in the air and on wheelspin
    { const u = clamp(pb.speed / (pb.p.top * 1.08), 0, 1) * 5, g = Math.min(4, Math.floor(u)), f = u - g; let want = (g ? 0.42 : 0.12) + (g ? 0.5 : 0.8) * f; if (pb.airborne || pb.slip > 0.2) want = Math.max(want, P.inp.gas * 0.95); if (!P.inp.gas) want *= 0.75; if (P.inp.nitro) want = Math.min(1, want + 0.12); R.rpm += (want - R.rpm) * Math.min(1, h * 9); }
    R.hudT -= h; if (R.hudT <= 0) { R.hudT = 0.1 * cam.ts; emit('hud', hudState()); }
  }
  function position() { const R = race; let pos = 1; for (const r of R.riders) if (!r.isPlayer && (r.finished && !R.player.finished || (!r.finished || !R.player.finished) && r.bike.x > R.player.bike.x && !(R.player.finished && !r.finished))) pos++; return R.player.finished ? R.results.indexOf(R.player) + 1 : pos; }
  function hudState() { const R = race, b = R.player.bike, total = R.track.length * R.laps; return { position: position(), of: R.riders.length, lap: Math.min(R.laps, R.player.lap), laps: R.laps, timeMs: Math.round((R.player.finished ? R.player.timeMs / 1000 : R.time) * 1000), lapTimeMs: Math.round((R.time - R.lapStart) * 1000), nitro: R.nitro, nitroOn: !!b.nitroOn, boost: b.boostT > 0, speedKmh: Math.round(b.speed * 3.6), rpm: clamp(R.rpm, 0, 1), throttle: R.player.finished ? 0 : input.gas, airborne: b.airborne, crashed: b.crashed, progress: clamp(R.player.progress / total, 0, 1), trickPoints: R.trickPoints, trickTarget: R.trickTarget, combo: R.chain, comboT: clamp(R.chainT / 10, 0, 1), multiplier: Math.min(5, 1 + 0.25 * Math.max(0, R.chain - 1)), stale: R.recent.slice(), rivals: R.riders.filter(r => !r.isPlayer).map(r => ({ name: r.name, vehicle: r.vehicle, style: r.style, progress: clamp(r.progress / total, 0, 1), gapM: Math.round(r.bike.x - b.x), nitro: !!r.inp.nitro })),
    tier: R.tier, gate: R.gate ? R.gate.state : null, flip: flipState(), holdMs: Math.max(0, Math.round(b.holdT * 1000)), handicap: R.handicap,
    ghost: R.ghosts.length ? clamp((ghostX(R.ghosts[0].data, R.time) - R.track.startX) / total, 0, 1) : undefined,
    ghosts: R.ghosts.map(g => { const gx = ghostX(g.data, R.time); return { name: g.name, colour: g.colour, progress: clamp((gx - R.track.startX) / total, 0, 1), gapM: Math.round(gx - b.x), timeMs: g.timeMs }; }) }; }
  // Flip cue for the HUD: how far round the current rotation is, and when to let go of lean so the bike comes down wheels first.
  function flipState() { const b = race.player.bike, r = Math.abs(b.rot); if (!b.airborne || b.crashed || r < 0.5 || (r < 1.3 && b.airLean < 0.15)) return null; const off = Math.abs(wrapA(b.a - b.landTarget));
    return { progress: (r % TAU) / TAU, turns: Math.floor(r / TAU), total: r / TAU, dir: b.rot > 0 ? 'back' : 'front', release: r > 4.2 && off < 0.6 && (r % TAU) > 4.2 || (r > 5.4 && b.landIn < 0.4), landInMs: Math.round(Math.max(0, b.landIn) * 1000), level: off < 0.3 }; }
  function ghostX(g, t) { const hz = g.hz || 10, u = Math.min(g.x.length - 1, t * hz), i = Math.floor(u); return (g.x[i] + ((g.x[Math.min(g.x.length - 1, i + 1)] - g.x[i]) * (u - i))) / 20; }
  function finishRace() {
    const R = race; R.finished = true; if (R.gate) dropGate(R);
    const total = R.track.length * R.laps, res = R.riders.map(r => ({ name: r.name, vehicle: r.vehicle, isPlayer: r.isPlayer, character: r.character, number: r.number, colour: r.colour, colours: r.colours, timeMs: r.finished ? r.timeMs : Math.round(R.time * 1000 * total / Math.max(50, r.progress)) })).sort((a, b) => a.timeMs - b.timeMs);
    const pos = res.findIndex(r => r.isPlayer) + 1, me = res[pos - 1], near = res.filter(r => !r.isPlayer).reduce((m, r) => Math.min(m, Math.abs(r.timeMs - me.timeMs)), 1e9);
    const photo = near < 450; slowmo(photo ? 1.1 : 0.6, photo ? 0.2 : 0.35, photo ? 0.66 : 0.76); fx('finish', R.player.bike.x, R.player.bike.y, 0, pos === 1 ? 1 : 0.5);
    const fin = { position: pos, character: R.playerChar, gates: R.gateStats || { offered: 0, correct: 0 }, timeMs: R.player.timeMs, bestLapMs: Math.round((R.bestLap || R.time) * 1000), trickPoints: R.trickPoints, bestCombo: R.bestCombo, trickTarget: R.trickTarget, trickTargetMet: R.trickPoints >= R.trickTarget, perfectLandings: R.perfect, crashes: R.crashes, results: res, trackId: R.def.id, mode: R.mode, photoFinish: photo,
      tier: R.tier, difficulty: R.diff, handicap: R.handicap, startKind: R.startKind, ghostResults: R.ghosts.map(g => ({ name: g.name, timeMs: g.timeMs, beaten: !g.timeMs || R.player.timeMs < g.timeMs })),
      ghost: R.rec ? { v: 1, hz: 10, vehicle: R.player.vehicle, trackId: R.def.id, laps: R.laps, timeMs: R.player.timeMs, x: R.rec.x, y: R.rec.y, a: R.rec.a } : null };
    if (R.h2h) fin.headToHead = { run: R.h2h.run, of: 2, next: R.h2h.run === 1 ? R.h2h.names[1] : null };
    emit('finish', fin); if (R.h2h) h2hDone(fin);
  }

  const tagV = new THREE.Vector3();
  const toScreen = (x, y, z) => { tagV.set(x, y, z).project(camera); const w = canvas.clientWidth || 1, h = canvas.clientHeight || 1; return { x: Math.round((tagV.x * 0.5 + 0.5) * w), y: Math.round((0.5 - tagV.y * 0.5) * h), on: tagV.z < 1 }; };
  // ---- name tags: everyone on the start line and for the first seconds, then whoever is involved in an overtake ----
  function drawTags(R, rdt) {
    if (R.riders.length < 2) return; const P = R.player, all = !R.started || R.time < 4.5; let any = all && !R.finished;
    for (const r of R.riders) { if (r.tagT > 0) r.tagT -= rdt; if (r.isPlayer) continue; const sd = r.bike.x > P.bike.x ? 1 : -1; if (r.side && sd !== r.side && R.time > 4.5 && !r.finished && !P.finished) { r.tagT = 2.6; P.tagT = 2.6; r.passed = sd < 0; } r.side = sd; }
    if (!R.finished) for (const r of R.riders) if (r.tagT > 0) any = true;
    if (!any) { if (R.tagsOn) { R.tagsOn = false; emit('tags', []); } return; }
    R.tagsOn = true; camera.updateMatrixWorld(); const w = canvas.clientWidth || 1, h = canvas.clientHeight || 1;
    const tags = R.riders.map(r => { const p = toScreen(r.bike.x, r.bike.y + (r.vehicle === 'mx' ? 1.22 : 1.3) * r.sc, r.z); return { name: r.name, x: p.x, y: p.y, isPlayer: r.isPlayer, visible: (all || r.tagT > 0) && !r.bike.crashed && p.on && p.x > -40 && p.x < w + 40 && p.y > 0 && p.y < h, colour: r.colour, number: r.number, character: r.character, overtake: !all && r.tagT > 0 ? (r.isPlayer ? 'you' : r.passed ? 'passed' : 'ahead') : null }; });
    // riders bunched on the line: stack their tags instead of piling them on top of each other (the player's stays nearest its rider)
    const put = []; for (const t of tags.filter(t => t.visible).sort((a, b) => b.isPlayer - a.isPlayer || b.y - a.y)) { let moved = true; while (moved) { moved = false; for (const q of put) if (Math.abs(t.x - q.x) < 92 && Math.abs(t.y - q.y) < 25) { t.y = q.y - 25; moved = true; } } put.push(t); }
    emit('tags', tags);
  }
  // ---- nitro gates: three lit rings with answers float ahead on a straight while time runs slow; pick one (tap it, keys 1 2 3, or
  // pickGate), it drops onto the track and the rider goes through it: right = big nitro refill and a burst, wrong = a puff of dust ----
  const GATE_FULL = 1.5;                      // seconds of burst a right gate is owed: what a short straight cannot hold is paid on the next clear run
  const GATE_TS = 0.75;                       // time scale while a gate choice is open
  const GATE_COL = { idle: ['#ff7a3d', '#ffd9c2'], picked: ['#ffd24a', '#fff2c0'], right: ['#3dff8a', '#d6ffe6'], wrong: ['#ff4a4a', '#ffd0d0'], dim: ['#7c8794', '#c9d0d8'] };
  function paintGate(bd, mode) { if (bd.mode === mode) return; bd.mode = mode; const g = bd.cv.getContext('2d'), S = 256, [ring, ink] = GATE_COL[mode]; g.clearRect(0, 0, S, S);
    g.beginPath(); g.arc(128, 128, 104, 0, TAU); g.fillStyle = 'rgba(11,13,18,0.82)'; g.fill();
    g.shadowColor = ring; g.shadowBlur = 22; g.lineWidth = 15; g.strokeStyle = ring; g.beginPath(); g.arc(128, 128, 104, 0, TAU); g.stroke(); g.stroke(); g.shadowBlur = 0;
    g.lineWidth = 3; g.strokeStyle = ink; g.beginPath(); g.arc(128, 128, 104, 0, TAU); g.stroke();
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#ffffff'; const n = bd.label.length; g.font = `italic 800 ${n <= 2 ? 118 : n <= 3 ? 96 : 76}px "Barlow Condensed", "Arial Narrow", Arial, sans-serif`; g.fillText(bd.label, 126, 124, 168);
    g.font = 'italic 800 30px "Barlow Condensed", "Arial Narrow", Arial, sans-serif'; g.fillStyle = ring; g.fillText(mode === 'right' ? 'NITRO!' : mode === 'wrong' ? 'MISS' : String(bd.i + 1), 128, 196);
    bd.tex.needsUpdate = true; }
  function dropGate(R) { const G = R && R.gate; if (!G) return; for (const bd of G.boards) { world.scene.remove(bd.m); bd.m.geometry.dispose(); bd.m.material.dispose(); bd.tex.dispose(); } R.gate = null; emit('gates', []); }
  function offerGate(o = {}) {
    const R = race; if (!R || !R.started || R.finished || R.gate || R.player.finished) return false;
    const choices = (o.choices || []).slice(0, 3).map(String); if (choices.length < 2) return false;
    const boards = choices.map((label, i) => { const cv = document.createElement('canvas'); cv.width = cv.height = 256; const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, depthTest: false, toneMapped: false, fog: false })); m.renderOrder = 20; m.visible = false; world.scene.add(m);
      const bd = { i, label, cv, tex, m, mode: null, k: 0, x: 0, y: 0, s: 1 }; paintGate(bd, 'idle'); return bd; });
    emit('gateArmed', { choices, question: o.question || null });
    R.gate = { state: 'armed', choices, correct: clamp(o.correctIndex | 0, 0, choices.length - 1), timeout: clamp(+o.timeoutMs || 5000, 1500, 12000) / 1000, t: 0, wait: 0, picked: -1, boards, ringX: 0, doneT: 0 };
    return true;
  }
  const onStraight = (R, x, need) => { const L = R.track.length, lx = ((x % L) + L) % L, S = R.track.straights, first = S[0] && S[0].x0 === 0 ? S[0].len : 0; for (const st of S) { const x1 = st.seam && x + (L - lx) < R.finishX - 5 ? st.x1 + first : st.x1; if (lx >= st.x0 + 0.5 && x1 - lx >= need) return Math.min(x1 - lx, R.finishX - 8 - x); } return 0; };
  function gateDone(R, correct, extra) { const G = R.gate; G.state = 'done'; G.doneT = 0; R.gateStats = R.gateStats || { offered: 0, correct: 0 }; R.gateStats.offered++; if (correct) R.gateStats.correct++;
    R.hudT = 0; emit('gateResult', { correct, picked: G.picked, correctIndex: G.correct, answer: G.choices[G.correct], nitro: R.nitro, ...extra }); }
  function pickGate(i) { const R = race, G = R && R.gate; if (!G || G.state !== 'open' || !(i >= 0 && i < G.boards.length)) return false; const pb = R.player.bike;
    G.picked = i | 0; G.state = 'picked'; G.ringX = Math.max(G.boards[i].x, pb.x + 5.5); paintGate(G.boards[i], 'picked'); for (const bd of G.boards) if (bd.i !== i) paintGate(bd, 'dim'); emit('gatePick', { picked: G.picked }); return true; }
  function stepGate(R, h) {      // game time
    const G = R.gate, pb = R.player.bike;
    if (G.state === 'armed') { G.wait += h; const room = !pb.airborne && !pb.crashed && pb.groundTime > 0.12 && pb.respawnT <= 0 ? onStraight(R, pb.x, 13 + pb.speed * 0.9) : 0;
      if (room) { G.state = 'open'; G.t = 0; G.limit = Math.min(G.timeout, Math.max(2, (room - 7) / Math.max(6, pb.speed) / GATE_TS)); emit('gateOffer', { choices: G.choices, timeoutMs: Math.round(G.limit * 1000) }); }
      else if (G.wait > 25) { emit('gateResult', { correct: false, picked: -1, correctIndex: G.correct, answer: G.choices[G.correct], cancelled: true }); dropGate(R); }
      return; }
    if (G.state === 'picked' && (pb.x >= G.ringX || pb.crashed)) {
      const good = G.picked === G.correct && !pb.crashed, bd = G.boards[G.picked];
      // the burst is sized to the run that is left, so the reward never fires the rider into the next jump faster than they can land it
      const bt = clamp((onStraight(R, pb.x, 0) - 6) / Math.max(8, pb.speed) * 1.3, 0.12, 2.4);      // round 8: a long burst, worth about a place (see sim-test)
      if (good) { for (const r of R.riders) creditAnswer(r.ai); if (bt < GATE_FULL) R.gateBank = (R.gateBank || 0) + GATE_FULL - bt; R.nitro = Math.min(1, R.nitro + 0.6); R.boostT = Math.max(R.boostT, bt); pb.boostT = Math.max(pb.boostT, bt * 0.85); cam.shake = Math.max(cam.shake, 0.32); cam.fov += 4; fx('boost', pb.x, pb.y, 0, 1, R.flame); fx('perfect', pb.x, R.track.heightAt(pb.x), 0, 1); paintGate(bd, 'right'); }
      else { world.emit('dust', pb.x, R.track.heightAt(pb.x) + 0.2, 0, pb.vx * 0.2, 1.1, 12, 1.4); paintGate(bd, 'wrong'); paintGate(G.boards[G.correct], 'right'); }
      gateDone(R, good);
    }
  }
  function drawGate(R, rdt, tx, ty, viewW, viewH) {      // real time; boards hover in view ahead of the rider while the choice is open
    const G = R.gate, pb = R.player.bike, n = G.boards.length; if (G.state === 'armed') return;
    if (G.state === 'open') { G.t += rdt; if (pb.crashed) { gateDone(R, false, { cancelled: true }); } else if (G.t >= G.limit) { paintGate(G.boards[G.correct], 'right'); for (const bd of G.boards) if (bd.i !== G.correct) paintGate(bd, 'dim'); gateDone(R, false, { timeout: true }); } }
    if (G.state === 'done') { G.doneT += rdt; if (G.doneT > 1.15) { dropGate(R); return; } }
    const size = Math.min(viewW * 0.15, viewH * 0.36), gy = R.track.heightAt(G.ringX), out = [];
    for (const bd of G.boards) {
      const hx = tx + viewW * (0.085 + (bd.i - (n - 1) / 2) * 0.16), hy = ty + viewH * 0.02 + Math.sin(clock * 3 + bd.i * 1.7) * 0.07; let a = 1, sc = size;
      bd.k = Math.min(1, bd.k + rdt * 5);
      if (G.state === 'open') { bd.x = hx; bd.y = hy + (1 - bd.k) * (1 - bd.k) * viewH * 0.5; sc = size * (0.6 + 0.4 * bd.k); }
      else if (bd.i === G.picked && (G.state === 'picked' || G.state === 'done')) { const e = Math.min(1, rdt * 12); bd.x += (G.ringX - bd.x) * e; bd.y += (gy + 1.2 - bd.y) * e; sc = Math.min(size, 2.5) * (G.state === 'done' ? 1 + G.doneT * 0.5 : 1); a = G.state === 'done' ? Math.max(0, 1 - G.doneT / 0.9) : 1; }
      else if (G.state === 'done' && bd.i === G.correct) { bd.x = G.picked < 0 ? hx : bd.x; bd.y = G.picked < 0 ? hy : bd.y; a = Math.max(0, 1 - G.doneT / 1.1); }
      else { bd.y += rdt * 5; a = Math.max(0, bd.m.material.opacity - rdt * 4); }
      bd.m.visible = a > 0.01; bd.m.material.opacity = a; bd.m.position.set(bd.x, bd.y, 0.02 * bd.i); bd.m.scale.setScalar(sc); bd.m.quaternion.copy(camera.quaternion);
      const p = toScreen(bd.x, bd.y, 0), q = toScreen(bd.x + sc * 0.5, bd.y, 0); bd.px = p.x; bd.py = p.y; bd.pr = Math.abs(q.x - p.x);
      out.push({ index: bd.i, label: bd.label, x: p.x, y: p.y, r: Math.round(bd.pr), visible: G.state === 'open', picked: bd.i === G.picked });
    }
    emit('gates', out);
  }
  function gateAt(cx, cy) { const G = race && race.gate; if (!G || G.state !== 'open') return -1; const rc = canvas.getBoundingClientRect(); let best = -1, bd2 = 1e9; for (const bd of G.boards) { const d = Math.hypot(cx - rc.left - bd.px, cy - rc.top - bd.py); if (d < bd.pr * 1.25 && d < bd2) { bd2 = d; best = bd.i; } } return best; }
  const onTap = e => { const i = gateAt(e.clientX, e.clientY); if (i >= 0) pickGate(i); }; canvas.addEventListener('pointerdown', onTap);
  const focus = new THREE.Vector3(), visState = { comp: null, spin: null };
  function drawRider(r, dt, R) {
    const rb = r.bike, s = visState;
    s.x = rb.x; s.y = rb.y; s.a = rb.a; s.z = r.z; s.comp = rb.comp; s.spin = rb.spin; s.airborne = rb.airborne; s.crashed = rb.crashed; s.lean = r.inp.lean; s.gas = r.inp.gas; s.speed = rb.speed; s.vx = rb.vx; s.vy = rb.vy;
    if (r.cheerT > 0) r.cheerT -= dt;
    s.pose = r.pose || (r.cheerT > 0 && !rb.airborne ? 'cheer' : null) || (!rb.airborne && rb.speed < 1.2 && r.vis.hasPose('seated') ? 'seated' : null); s.wheelie = r.wheelie; s.impact = r.impact; s.ground = R.track.heightAt; s.blink = rb.respawnT > 0 && !rb.crashed ? rb.respawnT : 0;
    r.vis.update(s, dt); r.impact = 0;
    if (r.vis.fall.hit) { r.vis.fall.hit = false; world.emit('dust', r.vis.fall.x, r.vis.fall.y - 0.3, r.z + 0.4, r.vis.fall.vx * 0.3, 1.2, 9, 1.3); }
    world.placeBlob(r.blob, rb.x, rb.y, r.z); r.blob.visible = !rb.crashed;
  }
  function renderFrame(dt, rdt = dt) {
    if (show) return renderShow(rdt);
    if (!race) return; const R = race, b = R.player.bike;
    for (const r of R.riders) drawRider(r, dt, R);
    for (const G of R.ghosts) { const g = G.data, hz = g.hz || 10, u = Math.min(g.x.length - 1, R.time * hz), i = Math.floor(u), j = Math.min(g.x.length - 1, i + 1), f = u - i, st = G.st;
      const px = st.x; st.x = (g.x[i] + (g.x[j] - g.x[i]) * f) / 20; st.y = (g.y[i] + (g.y[j] - g.y[i]) * f) / 50; st.a = (g.a[i] + (g.a[j] - g.a[i]) * f) / 100;
      const v = dt > 0 ? (st.x - px) / dt : 0; st.spin[0] = st.spin[1] = clamp(v, 0, 30) / 0.3; st.airborne = st.y - R.track.heightAt(st.x) > 1.1; st.speed = v; G.vis.update(st, dt);
      G.done = u >= g.x.length - 1; G.vis.group.visible = !G.done && (G.own ? R.started && Math.abs(st.x - b.x) > 0.6 : true); }
    const gh = R.track.heightAt(b.x), hgt = Math.max(0, b.y - gh);
    const k = rdt ? Math.min(1, rdt * 5) : 1;
    cam.intro = Math.max(0, cam.intro - rdt * (R.started ? 1.1 : 0));
    // slow motion + push-in (big tricks, photo finishes); real-time eased
    if (cam.slowT > 0) cam.slowT -= rdt; const gOpen = R.gate && R.gate.state === 'open', tsTo = Math.min(cam.slowT > 0 ? cam.slowTo : 1, gOpen ? GATE_TS : 1), zTo = cam.slowT > 0 ? cam.zoomTo : 1;
    cam.ts += (tsTo - cam.ts) * Math.min(1, rdt * (tsTo < cam.ts ? 14 : 3.5)); cam.zoom += (zTo - cam.zoom) * Math.min(1, rdt * 5); world.setTimeScale?.(cam.ts);
    // field of view: nitro and bursts kick it wide
    const fovTo = (b.nitroOn && !b.crashed ? 5 : 0) + (b.boostT > 0 ? 2.5 : 0) + clamp((b.speed - 17) * 0.35, 0, 2);
    cam.fov += (fovTo - cam.fov) * Math.min(1, rdt * (fovTo > cam.fov ? 9 : 2.5));
    camera.fov = baseFov + cam.fov; camera.updateProjectionMatrix();
    // Framing. The rider sits about a third of the way across with the track ahead filling the rest; short (phone) viewports ride
    // closer so the rider reads, and the camera pulls out with height and climb rate so big air and its landing both fit.
    const vh = canvas.clientHeight || 600, phone = clamp((660 - vh) / 240, 0, 1), tanH = Math.tan(baseFov * Math.PI / 360);
    const air = b.airborne && !b.crashed, rise = air && b.vy > 0 ? b.vy * b.vy / 23 : 0;
    const ground0 = (9.3 + b.speed * 0.17) * (1 - 0.34 * phone) * (0.55 + 0.45 * R.player.sc), ground = ground0 + (11 - ground0) * cam.intro;     // start line: wide enough for the whole banner
    const desk = clamp((vh - 620) / 140, 0, 1);                 // laptop / desktop: stay tight so the rider is never a speck, and come back in quickly after big air
    const wantD = Math.max(ground, (Math.min(11 - 3.6 * desk, (hgt * 0.9 + rise * 0.5) * (1 - 0.22 * desk)) + 2.9 + 0.5 * (1 - phone)) / (2 * tanH)) * cam.zoom * (R.player.finished ? 0.88 : 1);
    cam.d += (wantD - cam.d) * (rdt ? Math.min(1, rdt * (wantD > cam.d ? 3.4 : 1.8 + 1.6 * desk)) : 1);
    const viewH = 2 * cam.d * tanH, viewW = viewH * camera.aspect;
    const at = 0.34 - 0.05 * clamp(b.speed / 19, 0, 1);                                       // rider's place across the screen (0 = left edge)
    const lead = viewW * (0.5 - at) * Math.max(cam.intro * 1.25, clamp(b.vx / 5, 0, 1)) * (b.crashed ? 0.55 : 1);
    cam.lead = cam.lead === undefined || !rdt ? lead : cam.lead + (lead - cam.lead) * Math.min(1, rdt * (lead < cam.lead ? 1.6 : 2.6));
    // follow the bike tightly in x (no lag, so the look-ahead is real); after a stack drift to between the bike and the tumbling rider
    const fl = R.player.vis.fall, fx0 = b.crashed && fl.on ? (b.x + fl.x) * 0.5 : b.x;
    cam.cx = cam.cx === undefined || !rdt ? fx0 : cam.cx + (fx0 - cam.cx) * Math.min(1, rdt * (b.crashed || b.respawnT > 0 ? 5 : 30)); cam.x = cam.cx;
    cam.y += (gh + hgt * 0.5 + 0.42 - cam.y) * k;
    // landing kick: the camera dips and springs back
    { const hh = Math.min(rdt, 0.03); cam.kickV += (-90 * cam.kick - 11 * cam.kickV) * hh; cam.kick += cam.kickV * hh; cam.kick = clamp(cam.kick, -0.7, 0.3); }
    cam.shake = Math.max(0, cam.shake - rdt * 2.4);
    const sx = (Math.random() - 0.5) * cam.shake, sy = (Math.random() - 0.5) * cam.shake;
    const tx = cam.x + cam.lead + sx, ty = cam.y + viewH * (0.21 + 0.025 * desk) - 0.55 + cam.intro * viewH * 0.13 + cam.kick + sy;
    camera.position.set(tx - cam.d * 0.13 - cam.intro * 2.2, ty + 0.5 + cam.d * 0.07, cam.d);
    focus.set(tx, ty, 0); camera.lookAt(focus);
    drawTags(R, rdt); if (R.gate) drawGate(R, rdt, tx, ty, viewW, viewH);
    if (R.ghosts.length) { camera.updateMatrixWorld(); const w = canvas.clientWidth || 1, h = canvas.clientHeight || 1;
      emit('ghostTags', R.ghosts.map(G => { tagV.set(G.st.x, G.st.y + 1.35, G.st.z).project(camera); const x = (tagV.x * 0.5 + 0.5) * w, y = (0.5 - tagV.y * 0.5) * h;
        return { name: G.name, colour: G.colour, own: G.own, x: Math.round(x), y: Math.round(y), visible: !G.done && tagV.z < 1 && x > -40 && x < w + 40 && y > 0 && y < h, side: x < 0 ? 'behind' : x > w ? 'ahead' : 'on', gapM: Math.round(G.st.x - b.x), done: !!G.done }; })); }
    world.update(Math.min(dt, 0.05), camera, focus, b.nitroOn && !b.crashed);
    if (world.render) world.render(camera); else renderer.render(world.scene, camera);
    if (introOn && !(world.introActive && world.introActive())) { introOn = false; emit('introDone', { skipped: false }); }
  }

  // ---- showcase: one bike + rider, hero three-quarter camera, slow orbit (garage and title backdrops) ----
  // `lineup: [{character, vehicle, colours, number, name}]` (up to four) stands the crew side by side for the character select screen;
  // `focus: index` (setShowcase) eases the camera towards one of them and they give a cheer. A `tags` event carries their screen positions.
  const SHOW_ANG = 0.62;
  async function showcase(o = {}) {
    const my = ++token, line = Array.isArray(o.lineup) && o.lineup.length ? o.lineup.slice(0, 4) : null;
    const list = (line || [o]).map(e => ({ ...e, vehicle: ALL.includes(e.vehicle) ? e.vehicle : 'mx' })), v = list[0].vehicle;
    const heads = !!line && o.heads !== false;      // the line-up shows faces: helmets off, each character's own head (models/manifest.json `crew`)
    await Promise.all([...new Set(list.map(e => e.vehicle))].map(k => assets.ensure(k, { poses: ['attack', 'seated', 'jump', ...(line ? ['cheer'] : [])] })).concat(heads ? list.map(e => e.character && assets.ensureHead(e.character.id)) : [])); if (my !== token || disposed) return;
    const keep = show && !o.trackId ? show.track : null; const t = show ? show.t : 0;
    const track = keep || getTrack(o.trackId || TRACK_DEFS[0].id); if (race || !show || show.track !== track) { clearRace(); world.setTrack(track); } else { for (const r of show.riders) dropRider(r); }
    const x0 = track.startX + 12, gap = 1.95, n = list.length;
    const riders = list.map((e, i) => { const params = makeParams(e.vehicle), k = i - (n - 1) / 2, bike = createBike(track, params, x0 + k * gap * Math.cos(SHOW_ANG));
      const vis = createRider(assets, { vehicle: e.vehicle, colours: lookOf(e), number: e.number || '8', shadow: world.hi, scale: e.character && e.character.scale, character: e.character || null, head: heads }); vis.setSag(params.sag); world.scene.add(vis.group);
      const blob = world.makeBlob(); blob.userData.k = 0.55 + 0.45 * vis.scale; return { vis, bike, blob, z: -k * gap * Math.sin(SHOW_ANG), name: e.name || '', character: e.character && e.character.id || null, cheerT: 0 }; });
    const was = show && show.line ? show : null;
    show = { o: { ...o, vehicle: v }, track, t, riders, rider: riders[0], line: !!line, focus: line && o.focus >= 0 && o.focus < n ? o.focus | 0 : -1, cx: was ? was.cx : x0, cz: was ? was.cz : 0, cr: was ? was.cr : 0, x0,
      radius: o.radius || (line ? 4.5 + 1.05 * n : v === 'mx' ? 5.4 : 4.7), shift: o.shift || 0, orbit: o.orbit === undefined ? !line : o.orbit !== false, rider0: o.rider !== false };
    world.setShowcase?.(true); paused = false; resize(); renderShow(0);
  }
  function setShowcase(o = {}) { if (!show) return showcase(o);
    if (show.line && !o.lineup && Object.keys(o).every(k => k === 'focus' || k === 'shift')) { if (o.shift !== undefined) show.shift = o.shift; if (o.focus !== undefined) { const f = o.focus === null || o.focus < 0 || o.focus >= show.riders.length ? -1 : o.focus | 0; if (f !== show.focus && f >= 0) show.riders[f].cheerT = 1.5; show.focus = f; show.o.focus = f; } return Promise.resolve(); }
    const n = { ...show.o, ...o, colours: { ...(show.o.colours || {}), ...(o.colours || {}) } }; if (o.shift !== undefined) show.shift = o.shift; return showcase(n); }
  function renderShow(dt) {
    const S = show; S.t += dt; const F = S.focus >= 0 ? S.riders[S.focus] : null;
    for (const r of S.riders) { const b = r.bike; if (r.cheerT > 0) r.cheerT -= dt;
      r.vis.update({ x: b.x, y: b.y, a: b.a, z: r.z, comp: b.comp, spin: [0, 0], airborne: false, pose: r.cheerT > 0 && r.vis.hasPose('cheer') ? 'cheer' : r.vis.hasPose('seated') ? 'seated' : null, crashed: false, lean: 0, gas: 0, speed: 0 }, dt);
      world.placeBlob(r.blob, b.x, b.y, r.z); }
    const k = dt ? Math.min(1, dt * 3.2) : 1, wx = F ? S.x0 + (F.bike.x - S.x0) * 0.6 : S.x0, wz = F ? F.z * 0.6 : 0, wr = F ? S.radius * 0.8 : S.radius;
    S.cx += (wx - S.cx) * k; S.cz += (wz - S.cz) * k; S.cr = S.cr ? S.cr + (wr - S.cr) * k : wr;
    const ang = SHOW_ANG + (S.orbit ? Math.sin(S.t * 0.22) * 0.42 : Math.sin(S.t * 0.3) * 0.05), r = S.cr, gy = S.track.heightAt(S.cx);
    camera.fov = baseFov; const w = canvas.clientWidth || 1, h = canvas.clientHeight || 1;
    if (S.shift) camera.setViewOffset(w, h, -S.shift * w * 0.5, 0, w, h); else camera.clearViewOffset(); camera.updateProjectionMatrix();
    camera.position.set(S.cx + Math.sin(ang) * r, gy + 1.25 + Math.sin(S.t * 0.17) * 0.12, S.cz + Math.cos(ang) * r);
    focus.set(S.cx, gy + 0.72, S.cz); camera.lookAt(focus);
    if (S.line) { camera.updateMatrixWorld(); emit('tags', S.riders.map((q, i) => { const p = toScreen(q.bike.x, q.bike.y + 1.3 * q.vis.scale, q.z), f = toScreen(q.bike.x, gy, q.z); return { name: q.name, index: i, character: q.character, x: p.x, y: p.y, footY: f.y, isPlayer: false, focus: i === S.focus, visible: p.on && p.x > 0 && p.x < w }; })); }
    world.update(Math.min(dt, 0.05), camera, focus, false);
    if (world.render) world.render(camera); else renderer.render(world.scene, camera);
  }

  const wd = { sum: 0, n: 0 };
  function frame(t) {
    if (disposed) return; raf = requestAnimationFrame(frame);
    const raw = t - last, dt = Math.min(0.1, raw / 1000 || 0); last = t; clock += dt; if (paused || (!race && !show)) return;
    // frame-time watchdog: an average above 24 ms held for 3 s steps the quality down one tier (high -> medium -> low)
    if (raw > 0 && raw < 1500 && opts.watchdog !== false) { wd.sum += Math.min(raw, 250); wd.n++; if (wd.sum >= 3000) { const avg = wd.sum / wd.n; wd.sum = wd.n = 0;
      if (avg > 24 && !world.probing && world.stepDown && world.stepDown()) { console.info(`[glad2win] slow frames (average ${avg.toFixed(1)} ms over 3 s): quality tier is now ${world.quality}`); emit('quality', { tier: world.quality, avgMs: Math.round(avg) }); } } }
    resize();
    if (show) return renderShow(dt);
    // slow motion shrinks the step instead of skipping steps, so it stays smooth
    const ts = cam.ts; acc += dt; let n = 0; while (acc >= DT && n < 14) { stepRace(DT * ts); acc -= DT; n++; } if (n === 14) acc = 0;
    renderFrame(dt * ts, dt);
  }
  raf = requestAnimationFrame(frame);
  window.addEventListener('resize', resize);

  const game = {
    startRace: o => { if (!(o && o._h2h)) h2h = null; return startRace(o); }, go, offerGate, pickGate, gateAt, get gateOpen() { return !!(race && race.gate && race.gate.state === 'open'); }, setInput, setStartBoost, intro, skipIntro, get introActive() { return introOn; }, showcase, setShowcase, startHeadToHead, nextHeadToHead,
    get headToHead() { return h2h ? { run: h2h.runs.length + (h2h.runs.length < 2 ? 1 : 0), runs: h2h.runs.map(r => ({ ...r, ghost: undefined })) } : null; },
    renderOnce() { resize(); if (show) renderShow(0); else renderFrame(0, 0); },
    pause() { paused = true; }, resume() { paused = false; last = performance.now(); acc = 0; },
    restart() { for (const k in sources) delete sources[k].trick; return lastOpts ? startRace(lastOpts) : null; },
    on(n, f) { (listeners[n] = listeners[n] || []).push(f); return () => { listeners[n] = listeners[n].filter(g => g !== f); }; },
    dispose() { disposed = true; cancelAnimationFrame(raf); window.removeEventListener('resize', resize); canvas.removeEventListener('pointerdown', onTap); clearRace(); world.dispose(); renderer.dispose(); },
    get state() { return race ? { airborne: race.player.bike.airborne, speed: race.player.bike.speed, x: race.player.bike.x, y: race.player.bike.y, crashed: race.player.bike.crashed, time: race.time, nitro: race.nitro, finished: race.finished, started: race.started, timeScale: cam.ts, flip: flipState(), holdMs: Math.max(0, race.player.bike.holdT * 1000) } : null; },
    get quality() { return world.quality || asked; }, renderer, world, camera,
    // test hook: advance n fixed steps, render once
    step(n = 1, render = true) { for (let i = 0; i < n; i++) stepRace(DT); pend += n; if (render) { resize(); const d = Math.min(pend * DT, 0.25); renderFrame(d, d); pend = 0; } },
    _race: () => race, _hud: () => race && hudState(), _cam: cam, _input: input,
  };
  return game;
}
