// Headless physics checks: node tools/core/sim-test.mjs   (add --calibrate to rewrite js/tracks/pars.js from the simulation)
import { writeFileSync } from 'node:fs';
import { buildTrack } from '../../js/track.js';
import { TRACK_DEFS } from '../../js/tracks/index.js';
import { DT, makeParams, createBike, stepBike, aiControl } from '../../js/physics.js';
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
// a skilled player: full gas, a nitro tank that refills from perfect landings, used on the flat; start boost
const skilled = () => { let tank = 0.35, air = false; return (b, i, T) => { i.gas = 1; i.lean = 0; if (b.airborne) air = true; else if (air) { air = false; if (b.boostT > 0.7) tank = Math.min(1, tank + 0.2); }
  if (T < DT * 1.5) b.wheelieT = 1.5; i.nitro = ((tank > 0 && !b.airborne && b.groundTime > 0.4 && Math.abs(b.track.slopeAt(b.x + 6)) < 0.08 && Math.abs(b.track.slopeAt(b.x + 12)) < 0.22)); if (i.nitro) tank -= DT * 0.22; }; };
const gasOnly = (b, i) => { i.gas = 1; };
const pars = {};
for (const def of TRACK_DEFS) {
  const tr = buildTrack(def); const easy = def.difficulty <= 2;
  const s = run(tr, gasOnly, { laps: def.laps });
  const sk = run(tr, skilled(), { laps: def.laps });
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
    for (const skill of [0.86, 1.0]) {
      const ai = { skill, band: 0.5, seed: 1, flair: 0.3 }; const ap = makeParams(v, { power: 0.6, grip: 0.6, suspension: 0.7, nitro: 0.5 }, { assist: 1, landTol: 1.6 });
      const r = run(tr, (b, i) => aiControl(b, ai, b.x, b.x, i), { laps: def.laps, params: ap });
      ok(!r.bad && r.done && r.crashes <= 3, `AI ${v} skill ${skill} ${r.bad || ""} finishes in ${r.time.toFixed(1)} s, crashes ${r.crashes} ${r.where.join(' ')}`);
    }
  }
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
  const perfect = run(tr, gasOnly, {}); ok(perfect.lands.some(l => l.quality === 'perfect' && l.big), 'perfect landings happen on a gas-only lap');
  const lazy = run(tr, (b, i) => { i.gas = 0.5; }, {}); ok(!lazy.bad && lazy.crashes === 0, `half throttle completes (${lazy.time.toFixed(1)} s)`);
  const wheelie = run(tr, (b, i) => { i.gas = 1; i.lean = -1; }, { maxT: 120 }); ok(!wheelie.bad && wheelie.done, `holding lean back all lap still finishes (crashes ${wheelie.crashes})`);
  const b1 = run(tr, (b, i, T) => { if (T < DT * 1.5) b.bogT = 1.1; i.gas = 1; }, { maxT: 2 }), b2 = run(tr, (b, i, T) => { if (T < DT * 1.5) b.wheelieT = 1.5; i.gas = 1; }, { maxT: 2 }), b0 = run(tr, gasOnly, { maxT: 2 });
  ok(b1.bike.x < b0.bike.x - 1.5 && b2.bike.x > b0.bike.x + 1, `start: bogged ${b1.bike.x.toFixed(1)} m < normal ${b0.bike.x.toFixed(1)} m < boosted ${b2.bike.x.toFixed(1)} m after 2 s`); ok(b2.crashes === 0, 'boosted wheelie start does not loop out');
}
{ // backflips are learnable: "hold back from the lip of a big jump, let go when level" (and just holding on) must land for a beginner
  const NEW = { assist: 0.775, flipAssist: 1, landTol: 1.165, perfectTol: 0.236 };       // what game.js gives a player at the default difficulty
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
if (CAL) { writeFileSync(new URL('../../js/tracks/pars.js', import.meta.url), '// Generated by tools/core/sim-test.mjs --calibrate. gold = skilled run + 3.5%, silver = gas-only + 3%, bronze = gas-only + 20%.\nexport const PARS = ' + JSON.stringify(pars, null, 1) + ';\n'); console.log('wrote pars.js'); }
console.log(fails ? `\n${fails} FAILED` : '\nall passed'); process.exit(fails ? 1 : 0);
