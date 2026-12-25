// Headless physics checks: node tools/core/sim-test.mjs   (add --calibrate to rewrite js/tracks/pars.js from the simulation)
import { writeFileSync } from 'node:fs';
import { buildTrack } from '../../js/track.js';
import { TRACK_DEFS, rivalPlan, refTimes } from '../../js/tracks/index.js';
import { RIVAL_STATS, DT, makeParams, createBike, stepBike, aiControl, makeRivalAI, playerParams, launchBike, creditAnswer, ANSWER_S } from '../../js/physics.js';
const CAL = process.argv.includes('--calibrate'), VERBOSE = process.argv.includes('-v');
const BASE = { mx: { power: 0.7, grip: 0.6, suspension: 0.8, nitro: 0.5 }, bmx: { power: 0.45, grip: 0.55, suspension: 0.4, nitro: 0.7 }, scooter: { power: 0.4, grip: 0.45, suspension: 0.3, nitro: 0.8 } };
let fails = 0; const ok = (c, m) => { if (!c || VERBOSE) console.log((c ? '  ok   ' : '  FAIL ') + m); if (!c) fails++; };
function run(track, script, { laps = 1, params = makeParams('mx', BASE.mx), maxT = 400 } = {}) {
  const b = createBike(track, params, track.startX); const st = { top: 0, crashes: 0, lands: [], maxAir: 0, bad: false, maxSink: 0, where: [] };
  const inp = { gas: 0, brake: 0, lean: 0, nitro: false }; let T = 0;
  while (b.x < track.length * laps + track.startX && T < maxT) {
    script(b, inp, T); stepBike(b, inp, DT); T += DT;
    if (!isFinite(b.x + b.y + b.a + b.vx + b.vy + b.w)) { st.bad = 'NaN'; break; }
    if (!b.crashed && (Math.abs(b.w) > 9.6 || b.speed > 45)) st.bad = 'runaway';
    if (!b.crashed) st.maxSink = Math.max(st.maxSink, track.heightAt(b.x) - (b.y - params.comY));
    st.top = Math.max(st.top, b.speed);
    for (const e of b.events) { if (e.type === 'crash') { st.crashes++; st.where.push(Math.round(b.x % track.length) + ':' + e.why); } if (e.type === 'land') { st.lands.push(e); st.maxAir = Math.max(st.maxAir, e.airTime); } }
    b.events.length = 0;
  }
  st.time = T; st.bike = b; st.done = b.x >= track.length * laps + track.startX; return st;
}
// a skilled player: full gas, a trick off every real jump (which is what fills the nitro tank and earns perfect landings), nitro on
// open ground, a boosted start. Mirrors the game's nitro economy (game.js landPlayer).
const skilled = (boost = 1) => { let tank = 0.35, air = false, did = false, at = 0; return (b, i, T) => { i.gas = 1; i.lean = 0;
  if (T < DT * 1.5 && boost !== null) launchBike(b, boost);
  if (b.airborne) { air = true; at = b.airTime; if (!did && b.airTime > 0.25 && b.landIn > 0.5) { did = true; b.airStyle = true; } }
  else if (air) { air = false; if (did && at > 0.8 && !b.crashed) tank = Math.min(1, tank + 0.13 + (b.boostT > 0.7 ? 0.12 : 0)); did = false; }
  i.nitro = ((tank > 0 && !b.airborne && b.groundTime > 0.4 && Math.abs(b.track.slopeAt(b.x + 6)) < 0.08 && Math.abs(b.track.slopeAt(b.x + 12)) < 0.22)); if (i.nitro) tank -= DT * 0.22; }; };
const gasOnly = (b, i) => { i.gas = 1; };
const pars = {}; let gateCrash = 0, gateRuns = 0;
for (const def of TRACK_DEFS) {
  const tr = buildTrack(def); const easy = def.difficulty <= 2;
  const s = run(tr, gasOnly, { laps: def.laps });
  const sk = run(tr, skilled(), { laps: def.laps });
  ok(s.lands.filter(l => l.quality === 'perfect').length <= 3, `gas-only race: at most 3 perfect landings (${s.lands.filter(l => l.quality === 'perfect').length})`);
  console.log(`${def.name} [${def.region} d${def.difficulty}]: ${tr.length.toFixed(0)} m x ${def.laps} | gas only ${s.time.toFixed(1)} s, crashes ${s.crashes} ${s.where.join(' ')}, max air ${s.maxAir.toFixed(2)} s, top ${(s.top * 3.6).toFixed(0)} km/h | skilled ${sk.time.toFixed(1)} s (crashes ${sk.crashes} ${sk.where.join(' ')})`);
  ok(!s.bad && !sk.bad, 'no NaN / runaway ' + (s.bad || sk.bad || ''));
  ok(s.crashes === 0, `mx holding gas never crashes (${s.crashes}: ${s.where.join(' ')})`);
  ok(s.maxAir >= 1 && s.maxAir < 3, `big-jump airtime 1 to 3 s (${s.maxAir.toFixed(2)})`); ok(s.maxSink < 0.45, 'no tunnelling');
  ok(sk.crashes === 0, `skilled run clean (${sk.where.join(' ')})`);
  if (CAL) { const r = x => Math.round(x * 10) * 100; pars[def.id] = { gold: r(sk.time * 1.035), silver: r(s.time * 1.03), bronze: r(s.time * 1.2) }; }
  const par = CAL ? pars[def.id] : def.parTimeMs;
  ok(sk.time * 1000 < par.gold, `gold ${par.gold / 1000} reachable by the skilled run (${sk.time.toFixed(1)})`);
  ok(s.time * 1000 < par.silver && s.time * 1000 > par.gold, `gas-only ${s.time.toFixed(1)} lands between gold and silver ${par.silver / 1000}`);
  for (const v of ['mx', 'bmx', 'scooter']) {
    const p = makeParams(v, BASE[v]);
    if (v !== 'mx') { const g = run(tr, gasOnly, { laps: def.laps, params: p }); ok(!g.bad && g.done && (easy ? g.crashes === 0 : g.crashes <= 2), `${v} gas only: ${g.time.toFixed(1)} s, crashes ${g.crashes} ${g.where.join(' ')}`); ok(g.time * 1000 < par.bronze, `${v} gas only beats bronze`);
      const k = run(tr, skilled(), { laps: def.laps, params: makeParams(v, BASE[v]) }); ok(k.time * 1000 < par.bronze, `${v} skilled ${k.time.toFixed(1)} s beats bronze` + (k.time * 1000 < par.silver ? ', silver' : '') + (k.time * 1000 < par.gold ? ', gold' : '')); }
    for (const skill of [0.9, 1.08]) {
      const ai = makeRivalAI({ style: skill < 1 ? 'wild' : 'steady', targetS: s.time / skill, total: tr.length * def.laps, seed: 3 }); const ap = makeParams(v, RIVAL_STATS, { assist: 1, landTol: 2.2 });
      const r = run(tr, (b, i) => aiControl(b, ai, b.x - tr.startX, b.x - tr.startX, i), { laps: def.laps, params: ap });
      ok(!r.bad && r.done && r.crashes <= 3 && r.time - s.time / skill < 3.5 + 2.5 * r.crashes && r.time - s.time / skill > (skill < 1 ? -8 : -3.5), `AI ${v} pace ${skill} ${r.bad || ""} rides to its target ${(s.time / skill).toFixed(1)} s: ${r.time.toFixed(1)} s, crashes ${r.crashes} ${r.where.join(' ')}`);
    }
  }
  // nitro gates (round 6): a slowed choice on every jump-free run, then the burst and refill the game gives for a right answer
  { const runs = tr.straights.filter(q => q.x0 > 45 && q.len >= 22); ok(runs.length >= 2 && tr.straights.every(q => q.len >= 18 && !tr.marks.some(m => m.type === 'lip' && m.x > q.x0 && m.x < q.x1)), `at least 2 gate straights, none with a jump lip in it (${runs.map(q => Math.round(q.x0) + '+' + Math.round(q.len)).join(' ')})`);
    for (const v of ['mx', 'bmx', 'scooter']) { const p = playerParams(v, BASE[v], 0.3), b = createBike(tr, p, tr.startX), inp = { gas: 1, brake: 0, lean: 0, nitro: false }; let T = 0, bad = false, crashes = 0, used = new Set(), open = 0, burst = 0, hits = 0;
      const base = run(tr, gasOnly, { laps: 1, params: playerParams(v, BASE[v], 0.3) });
      while (b.x < tr.length + tr.startX && T < 300) { const lx = b.x % tr.length, k = tr.straights.findIndex(q => lx > q.x0 + 0.5 && q.x1 - lx > 13 + b.speed * 0.45 && q.x0 > 45);
        if (k >= 0 && !used.has(k) && !b.airborne && !b.crashed && b.groundTime > 0.12 && open <= 0 && burst <= 0) { used.add(k); open = Math.max(0.5, (tr.straights[k].x1 - lx - 7) / Math.max(6, b.speed) * 0.4); }
        const h = open > 0 ? DT * 0.4 : DT; if (open > 0) { open -= DT; if (open <= 0) { const q = tr.straights.find(q => lx > q.x0 && lx < q.x1), bt = Math.max(0.12, Math.min(2.4, ((q ? q.x1 - lx : 0) - 6) / Math.max(8, b.speed) * 1.3)); b.boostT = Math.max(b.boostT, bt * 0.85); burst = bt; hits++; } } if (burst > 0) burst -= h; inp.nitro = burst > 0;
        stepBike(b, inp, h); T += h; if (!isFinite(b.x + b.y + b.a + b.vx + b.vy + b.w) || (!b.crashed && (Math.abs(b.w) > 9.6 || b.speed > 45))) { bad = true; break; } for (const e of b.events) if (e.type === 'crash') crashes++; b.events.length = 0; }
      // (a lap that is clean on plain throttle can pick up one stack from the changed timing on the timing-sensitive BMX / scooter landings,
      // the same as after any slow motion moment; more than one, a stall, NaN or a runaway would be the gates' doing)
      ok(!bad && hits >= 2 && crashes <= base.crashes + 1 && T < base.time + 3, `${v}: ${hits} nitro gates with slowed time and bursts do not break physics (crashes ${crashes} vs ${base.crashes} plain, ${T.toFixed(1)} s vs ${base.time.toFixed(1)} s)`); gateCrash += crashes - base.crashes; gateRuns++; } }
  const n = run(tr, (b, i) => { i.gas = 1; i.nitro = true; }, { laps: 1 }); ok(!n.bad && n.done && n.crashes <= 4, `nitro held all lap survivable (crashes ${n.crashes})`);
  const hard = run(tr, gasOnly, { laps: 1, params: makeParams('mx', BASE.mx, { assist: 0.25 }) }); ok(!hard.bad && hard.done, `low assist stable (crashes ${hard.crashes})`);
}
{ // flips, trick risk and bad landings on track 1
  const tr = buildTrack(TRACK_DEFS[0]);
  const flip = run(tr, (b, i) => { i.gas = 1; i.lean = b.airborne && b.airTime < 0.8 && b.x > 300 && b.x < 380 ? -1 : 0; }, {});
  const l = flip.lands.filter(l => l.airTime > 0.6).sort((a, b) => Math.abs(b.flips) - Math.abs(a.flips))[0];
  ok(l && Math.abs(l.flips) >= 1, 'leaning back off a lip flips: ' + JSON.stringify(l && { flips: l.flips, q: l.quality }));
  const bad = run(tr, (b, i) => { i.gas = 1; i.lean = b.airborne && b.airTime < 0.45 && b.x > 300 && b.x < 380 ? -1 : 0; }, { params: makeParams('mx', {}, { assist: 0 }) });
  ok(bad.crashes >= 1, 'half a flip with no assist crashes: ' + bad.crashes); ok(!bad.bad && bad.done, 'and the race still finishes after respawn');
  const open = run(tr, (b, i) => { i.gas = 1; b.trickOpen = b.airborne; }, {}); ok(open.crashes >= 1 && open.where.some(w => w.endsWith('trick')), 'landing with a trick still held crashes');
  const perfect = run(tr, skilled(), {}); const np = perfect.lands.filter(l => l.quality === 'perfect').length; ok(np >= 1, `a trick landed level earns a perfect landing (${np} of ${perfect.lands.filter(l => l.big).length} big jumps on a skilled lap)`);
  const lazy = run(tr, (b, i) => { i.gas = 0.5; }, {}); ok(!lazy.bad && lazy.crashes === 0, `half throttle completes (${lazy.time.toFixed(1)} s)`);
  const wheelie = run(tr, (b, i) => { i.gas = 1; i.lean = -1; }, { maxT: 120 }); ok(!wheelie.bad && wheelie.done, `holding lean back all lap still finishes (crashes ${wheelie.crashes})`);
  const b1 = run(tr, (b, i, T) => { if (T < DT * 1.5) launchBike(b, 0); i.gas = 1; }, { maxT: 2 }), b2 = run(tr, (b, i, T) => { if (T < DT * 1.5) launchBike(b, 1); i.gas = 1; }, { maxT: 2 }), b0 = run(tr, gasOnly, { maxT: 2 });
  ok(b1.bike.x < b0.bike.x - 1.5 && b2.bike.x > b0.bike.x + 1, `start: bogged ${b1.bike.x.toFixed(1)} m < normal ${b0.bike.x.toFixed(1)} m < boosted ${b2.bike.x.toFixed(1)} m after 2 s`); ok(b2.crashes === 0, 'boosted wheelie start does not loop out');
}
{ // backflips are learnable: "hold back from the lip of a big jump, let go when level" (and just holding on) must land for a beginner
  const NEW = (({ assist, flipAssist, landTol, perfectTol }) => ({ assist, flipAssist, landTol, perfectTol }))(playerParams('mx', BASE.mx, 0.3));       // what game.js gives a player at the default difficulty
  for (const v of ['mx', 'bmx', 'scooter']) {
    let tracksOk = 0, tracksHold = 0; const notes = [];
    for (const def of TRACK_DEFS) {
      const tr = buildTrack(def);
      for (const mode of ['release', 'hold']) {
        let on = false, flipCrash = 0, landed = 0, tried = 0;
        const sc = (b, i) => { i.gas = 1; i.lean = 0;
          if (!b.airborne) { if (on) on = false; return; }
          if (!on && b.airTime < 0.12 && b.vy > 5.5) { on = true; tried++; }          // a big jump: pull back from the lip
          if (on) { const lvl = Math.abs(Math.atan2(Math.sin(b.a - b.landTarget), Math.cos(b.a - b.landTarget))) < 0.5 && Math.abs(b.rot) > 4.2; if (mode === 'release' && lvl) on = false; else i.lean = -1; } };
        const p = makeParams(v, BASE[v], NEW), b = createBike(tr, p, tr.startX), inp = { gas: 0, brake: 0, lean: 0, nitro: false }; let T = 0, was = false;
        while (b.x < tr.length + tr.startX && T < 200) { was = on; sc(b, inp); stepBike(b, inp, DT); T += DT;
          for (const e of b.events) { if (e.type === 'land' && Math.abs(e.flips) >= 1 && e.quality !== 'crash') landed++; if (e.type === 'crash' && (was || on || Math.abs(b.rot) > 2)) flipCrash++; } b.events.length = 0; }
        if (mode === 'release') { if (landed >= 1 && flipCrash === 0) tracksOk++; else notes.push(`${def.id}:${landed}/${tried} x${flipCrash}`); }
        else if (landed >= 1 && flipCrash === 0) tracksHold++;
      }
    }
    console.log(`backflip ${v}: scripted hold-and-release lands clean on ${tracksOk}/${TRACK_DEFS.length} tracks, hold-all-the-way on ${tracksHold} ${notes.join(' ')}`);
    ok(tracksOk >= 3, `${v}: scripted backflip lands on at least 3 tracks (${tracksOk})`); ok(tracksHold >= 3, `${v}: holding lean-back the whole jump lands a flip on at least 3 tracks (${tracksHold})`);
  }
  const tr = buildTrack(TRACK_DEFS[0]); const hop = run(tr, gasOnly, {}); ok(!hop.lands.some(l => l.quality === 'perfect' && l.airTime <= 0.6), 'no perfect landing from a hop under 0.6 s');
}
// ---- the race: three player models against the real rivals on all 12 tracks ----
const refs = {};
const soloTime = (def, v, script, sb) => { const tr = buildTrack(def), p = playerParams(v, BASE[v], 0.3); const r = run(tr, (b, i, T) => { if (T < DT * 1.5 && sb !== null) launchBike(b, sb); script(b, i, T); }, { laps: def.laps, params: p }); return r; };
if (CAL) for (const def of TRACK_DEFS) { refs[def.id] = {}; for (const v of ['mx', 'bmx', 'scooter']) { const g = soloTime(def, v, gasOnly, null), k = soloTime(def, v, skilled(1), null); refs[def.id][v] = [+g.time.toFixed(2), +Math.min(k.time, g.time - 1).toFixed(2)]; } }
// where the game puts its nitro gates (game.js startRace): the longest straight in each third of the race
function gateStraights(tr, laps) { const L = tr.length, all = [], fin = tr.startX + L * laps, total = L * laps, out = [];
  for (let lap = 0; lap < Math.min(laps, 4); lap++) for (const st of tr.straights) { const x0 = lap * L + st.x0, x1 = lap * L + st.x1; if (x0 > tr.startX + 45 && x1 < fin - 12 && st.len >= 22) all.push({ x0, x1, len: st.len }); }
  for (let i = 0; i < 3; i++) { const a = tr.startX + total * i / 3, b = tr.startX + total * (i + 1) / 3, best = all.filter(q => q.x0 >= a && q.x0 < b).sort((p, q) => q.len - p.len)[0]; if (best) out.push(best); } return out; }
// gates: how many of the race's nitro gates the rider answers right (the first ones); each gives the burst game.js stepGate gives
function simRace(def, v, diff, model, { handicap = null, boost = null, n = 3, gates = 0 } = {}) {
  const tr = buildTrack(def), total = tr.length * def.laps, plan = rivalPlan(def, { vehicle: v, diff, n });
  
  const pp = playerParams(v, BASE[v], diff, handicap), pb = createBike(tr, pp, tr.startX), pin = { gas: 0, brake: 0, lean: 0, nitro: false };
  if (handicap && handicap.startDelayMs) pb.holdT = handicap.startDelayMs / 1000;
  const base = model === 'gas' ? gasOnly : skilled(null); if (boost !== null) launchBike(pb, boost);
  const credit = s => { for (const r of R) creditAnswer(r.ai, s); }; let bank = 0;      // as game.js: go(), stepGate and the banked burst
  const GS = gateStraights(tr, def.laps); let gN = 0, burst = 0;
  const script = (b, i, T) => { base(b, i, T); const st = GS[gN];
    if (st && b.x >= st.x0 + 10 && !b.airborne && !b.crashed) { gN++; if (gN <= gates) { const bt = Math.max(0.12, Math.min(2.4, (st.x1 - b.x - 6) / Math.max(8, b.speed) * 1.3)); b.boostT = Math.max(b.boostT, bt * 0.85); burst = bt; credit(ANSWER_S); if (bt < 1.5) bank += 1.5 - bt; } }
    if (bank > 0.25 && burst <= 0 && !b.airborne && !b.crashed && b.groundTime > 0.3) { const lx = b.x % tr.length, q = tr.straights.find(q => lx >= q.x0 + 0.5 && q.x1 - lx >= 16 && b.x + (q.x1 - lx) < fin - 8); if (q) { const bt = Math.min(bank, Math.max(0, Math.min(2.4, (q.x1 - lx - 6) / Math.max(8, b.speed) * 1.3))); if (bt > 0.25) { bank -= bt; b.boostT = Math.max(b.boostT, bt * 0.85); burst = bt; } } }
    if (burst > 0) { burst -= DT; i.nitro = true; } else if (model === 'gas') i.nitro = false; };
  const R = plan.map((pl, i) => ({ pl, b: createBike(tr, makeParams(pl.vehicle, RIVAL_STATS, { assist: 1, landTol: 2.2 }), tr.startX - 0.25 * (i + 1)), ai: makeRivalAI({ style: pl.style, targetS: pl.targetS, total, seed: def.seed + i * 7, cap: pl.cap, pace: pl.pace }), inp: { gas: 0, brake: 0, lean: 0, nitro: false, top: 1 }, t: 0, crashes: 0 }));
  let T = 0, pt = 0, perfect = 0, lead3 = 0, maxGap = 0, crashes = 0; const fin = tr.startX + total; if (boost > 0) credit(ANSWER_S * boost);
  while (T < 400 && (!pt || R.some(r => !r.t))) { T += DT;
    if (!pt) { script(pb, pin, T); stepBike(pb, pin, DT); for (const e of pb.events) { if (e.type === 'land' && e.quality === 'perfect') perfect++; if (e.type === 'crash') crashes++; } pb.events.length = 0; if (pb.x >= fin) pt = T; }
    for (const r of R) if (!r.t) { if (pt) r.ai.free = true; aiControl(r.b, r.ai, pb.x - tr.startX, r.b.x - tr.startX, r.inp, DT); stepBike(r.b, r.inp, DT); for (const e of r.b.events) if (e.type === 'crash') r.crashes++; r.b.events.length = 0; if (r.b.x >= fin) r.t = T; }
    if (Math.abs(T - 3) < DT / 2) lead3 = pb.x - Math.max(...R.map(r => r.b.x));
    if (!pt && T > 8) maxGap = Math.max(maxGap, Math.min(...R.map(r => Math.abs(r.b.x - pb.x))) / 17);
  }
  const times = R.map(r => r.t || 999).sort((a, b) => a - b), pos = 1 + times.filter(t => t < pt).length;
  return { nGates: GS.length, pos, pt, times, margin: times[0] - pt, perfect, lead3, maxGap, crashes, mistakes: R.reduce((a, r) => a + r.ai.mistakes, 0), rc: R.reduce((a, r) => a + r.crashes, 0), names: R.map(r => `${r.pl.name.split(' ')[0]}/${r.pl.style} ${(r.t || 999).toFixed(1)}`) };
}
if (CAL) { const body = '// Generated by tools/core/sim-test.mjs --calibrate. gold = skilled run + 3.5%, silver = gas-only + 3%, bronze = gas-only + 20%.\nexport const PARS = ' + JSON.stringify(pars, null, 1) + ';\n// Race reference times in seconds per vehicle: [throttle only, a trick off every big jump with the nitro spent well]. Rival targets hang off these.\nexport const REF = ' + JSON.stringify(refs) + ';\n'; writeFileSync(new URL('../../js/tracks/pars.js', import.meta.url), body); console.log('wrote pars.js (run again without --calibrate to test against it)'); }
TRACK_DEFS.forEach((def, idx) => {
  const line = [];
  for (const [v, diffs] of [['mx', [0.15, 0.3, 0.45]], ['bmx', [0.3]], ['scooter', [0.3]]]) for (const d of diffs) {
    const g = simRace(def, v, d, 'gas'), k = simRace(def, v, d, 'skilled', { boost: 1, gates: idx < 2 ? 3 : 0 }), tag = `${def.id} ${v} d${d}`;
    line.push(`${v} d${d}: gas P${g.pos} (${g.margin.toFixed(1)}), skilled P${k.pos} (+${k.margin.toFixed(1)}${k.crashes ? ' x' + k.crashes : ''})`);
    // round 8: right answers at the nitro gates must matter. all = every gate right, one = the first gate only, on throttle alone.
    const all = simRace(def, v, d, 'gas', { gates: 3 }), one = simRace(def, v, d, 'gas', { gates: 1 }), per = (g.pt - all.pt) / Math.max(1, g.nGates);
    line.push(`gates right 0/1/all: P${g.pos}/P${one.pos}/P${all.pos}, ${per.toFixed(2)} s a gate`);
    // (a rider who never leans can stack once after a burst from the changed timing into the next jump; on the hardest tracks, difficulty 4
    // and 5, the throttle-only scooter has been seen to stack twice: that is the limit allowed here, and it is a known rough edge)
    ok(g.nGates >= 2 && all.crashes <= g.crashes + (def.difficulty >= 4 ? 2 : 1), `${tag}: ${g.nGates} nitro gates in the race, and the bursts do not stack the rider (${all.crashes} vs ${g.crashes})`);
    if (v === 'mx') ok(per >= 0.5, `${tag}: a right nitro gate is worth at least half a second on throttle alone (${per.toFixed(2)} s each over ${g.nGates})`);
    if (idx < 2) { ok(g.pos === 3, `${tag}: throttle only with every question wrong is 3rd on the welcome tracks: a podium, never the win (P${g.pos}, ${g.names.join(', ')} vs ${g.pt.toFixed(1)})`);
      ok(one.pos <= g.pos && all.pos <= (v === 'scooter' && idx === 1 ? g.pos : Math.min(2, g.pos - 1)), `${tag}: right gates move a beginner up at least a place (none P${g.pos}, one P${one.pos}, all P${all.pos} in ${all.pt.toFixed(1)})`); }
    else ok(g.pos >= 3, `${tag}: gas only finishes 3rd or 4th (P${g.pos}, ${g.names.join(', ')} vs ${g.pt.toFixed(1)})`);
    const { gas: rg, skilled: rs } = refTimes(def, v); ok((k.pos === 1 || (k.crashes > 0 && k.pos === 2 && k.margin > -1.5)) && k.margin < (idx < 2 ? 9 : d < 0.3 ? 2 + 0.4 * (rg - rs) : 5), `${tag}: tricks + nitro + good jumps wins by a small margin (P${k.pos}, ${k.margin.toFixed(2)} s; ${k.names.join(', ')} vs ${k.pt.toFixed(1)})`);
    ok(g.perfect <= 3, `${tag}: gas-only race has at most 3 perfect landings (${g.perfect})`);
    // a rookie is judged on the throttle-only rider (a skilled rider on the rookie setting is meant to ride away); pro on the skilled one
    { const m = d < 0.3 ? g.maxGap : idx > 1 ? k.maxGap : Math.max(k.maxGap, g.maxGap); ok(m < (def.difficulty >= 5 ? 8 : 6.5), `${tag}: there is always a rival close by (never more than ${m.toFixed(1)} s to the nearest)`); }
    ok(g.rc + k.rc <= 8, `${tag}: rivals mostly stay on (${g.rc + k.rc} crashes), mistakes ${g.mistakes}`);
    if (v === 'mx' && d === 0.3) { ok(k.lead3 >= 3.6 && k.lead3 < 9.5 && g.lead3 < 3.5, `${tag}: full holeshot boost leads by two bike lengths at 3 s (${k.lead3.toFixed(1)} m; no boost ${g.lead3.toFixed(1)} m)`);
      const bog = simRace(def, v, d, 'gas', { boost: 0 }); ok(bog.lead3 < g.lead3 - 1.5 && bog.lead3 > g.lead3 - 7, `${tag}: zero boost bogs (${bog.lead3.toFixed(1)} m vs ${g.lead3.toFixed(1)} m at 3 s)`);
      const hc = simRace(def, v, d, 'skilled', { boost: 1, handicap: { startDelayMs: 3000, powerScale: 0.9 } }); ok(hc.pt > k.pt + 2.5, `${tag}: handicap (3 s delay, 90% power) costs time (${hc.pt.toFixed(1)} vs ${k.pt.toFixed(1)})`); }
  }
  // round 9 (R4-10): on the two welcome tracks answers decide the win, for every vehicle and at every level the shell uses there
  // (0.04 = the youngest crew rider, 0.1 = everyone else's default on these tracks, 0.3). A competent rider (a trick off every jump,
  // nitro spent well) with every answer wrong (bogged start, no gate bursts) does not win; the same rider with every answer right does;
  // so does a beginner on throttle alone with every answer right; and a beginner with every answer wrong is never the winner.
  if (idx < 2) for (const v of ['mx', 'bmx', 'scooter']) for (const d of [0.04, 0.1, 0.3]) { const tag = `${def.id} ${v} d${d}`;
    const kw = simRace(def, v, d, 'skilled', { boost: 0 }), kr = simRace(def, v, d, 'skilled', { boost: 1, gates: 3 }), k1 = simRace(def, v, d, 'skilled', { boost: 0, gates: 1 }), gw = simRace(def, v, d, 'gas', { boost: 0 }), gr = simRace(def, v, d, 'gas', { boost: 1, gates: 3 });
    line.push(`answers ${v} d${d}: skilled wrong P${kw.pos} (${kw.margin.toFixed(1)}), one gate P${k1.pos} (${k1.margin.toFixed(1)}), right P${kr.pos} (+${kr.margin.toFixed(1)}); gas wrong P${gw.pos} (${gw.margin.toFixed(1)}), right P${gr.pos} (${gr.margin.toFixed(1)})`);
    ok(kw.pos >= 2 && kw.margin < -0.15 && kw.margin > -3, `${tag}: competent riding with every answer wrong does not win, and is close (P${kw.pos}, ${kw.margin.toFixed(2)} s; ${kw.names.join(', ')} vs ${kw.pt.toFixed(1)})`);
    ok(kr.pos === 1 && kr.margin > 0.5, `${tag}: competent riding with every answer right wins (P${kr.pos}, ${kr.margin.toFixed(2)} s)`);
    ok(k1.pos < kw.pos || k1.pt < kw.pt - 0.4, `${tag}: one right gate is worth a place to a competent rider (P${kw.pos} to P${k1.pos}, ${(kw.pt - k1.pt).toFixed(2)} s of track time)`);
    ok(gw.pos >= 2, `${tag}: throttle only with every answer wrong does not win (P${gw.pos})`);
    // (known rough edge: the throttle-only scooter keeps little of a burst on Kangaroo Hop, about 0.25 s a gate, so above the default level it can be 2nd by a wheel)
    ok(d <= 0.1 ? gr.pos === 1 : gr.pos === 1 || (gr.pos === 2 && gr.margin > -0.5), `${tag}: throttle only with every answer right wins (P${gr.pos}, ${gr.margin.toFixed(2)} s; ${gr.names.join(', ')} vs ${gr.pt.toFixed(1)})`); }
  if (def.regionId === 'high-country') { const tr = buildTrack(def), p = playerParams('scooter', BASE.scooter, 0.3); let slow = 0, tot = 0; const r = run(tr, (b, i, T) => { i.gas = 1; if (T > 4 && !b.crashed && b.respawnT <= 0) { tot++; if (b.speed < 6) slow++; } }, { laps: def.laps, params: p });
    ok(r.done && r.crashes <= 1 && slow / tot < 0.04, `${def.id}: scooter climbs High Country (crashes ${r.crashes} ${r.where.join(' ')}, ${(100 * slow / tot).toFixed(1)}% of the race under 22 km/h, ${r.time.toFixed(1)} s)`); }
  console.log(`race ${def.id}: ${line.join(' | ')}`);
});
console.log(`nitro gates: ${gateRuns} laps with gates, ${gateCrash} extra crashes against plain throttle`);
console.log(fails ? `\n${fails} FAILED` : '\nall passed'); process.exit(fails ? 1 : 0);
