// Fixed-step 2D bike: chassis rigid body + two sprung wheels on a height-field. No rendering in here.
export const DT = 1 / 120;
export const G = 11.5;
const TAU = Math.PI * 2;
export const wrapAngle = a => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };

export const VEHICLE_PHYS = {
  mx:      { wb: 0.64, rr: 0.30, rf: 0.33, comY: 0.62, mass: 150, inertia: 36, travel: 0.30, k: 9000,  k2: 30000, top: 19.6, accel: 8.6, mu: 1.25, headY: 0.92 },
  bmx:     { wb: 0.56, spinK: 1.2, rr: 0.254, rf: 0.254, comY: 0.60, mass: 95, inertia: 20, travel: 0.2, k: 9500, k2: 60000, top: 19.9, accel: 10.6, mu: 1.2, headY: 0.9 },
  scooter: { wb: 0.5, spinK: 1.35, rr: 0.11, rf: 0.11, comY: 0.55, mass: 85, inertia: 17, travel: 0.16, k: 11000, k2: 90000, top: 20.1, accel: 11.6, mu: 1.15, headY: 0.95 },
};

export function makeParams(vehicle = 'mx', stats = {}, extra = {}) {
  const v = VEHICLE_PHYS[vehicle] || VEHICLE_PHYS.mx;
  const s = { power: 0.5, grip: 0.5, suspension: 0.5, nitro: 0.5, ...stats };
  const p = { ...v, vehicle,
    top: v.top * (0.95 + 0.10 * s.power), accel: v.accel * (0.92 + 0.16 * s.power),
    mu: v.mu * (0.9 + 0.2 * s.grip), k: v.k * (0.9 + 0.2 * s.suspension),
    cComp: 1500 * (0.9 + 0.3 * s.suspension), cReb: 2600, nitroBoost: 1.22 + 0.12 * s.nitro,
    assist: 1, landTol: 1.3, perfectTol: 0.24, flipAssist: 0, ...extra };
  // static sag so the model sits right at rest
  const w = p.mass * G / 2; let c = 0; for (let i = 0; i < 30; i++) c = w / (p.k + p.k2 * c);
  p.sag = c;
  return p;
}

// What game.js gives the player: assists fade with the rider's level; the handicap scales the engine (powerScale 0.8..1.2).
export function playerParams(vehicle, stats, diff = 0.3, handicap = null) {
  const assist = 1 - 0.75 * diff, ps = handicap && handicap.powerScale ? Math.max(0.6, Math.min(1.3, +handicap.powerScale)) : 1;
  const p = makeParams(vehicle, stats, { assist, flipAssist: Math.max(0, Math.min(1, (assist - 0.3) / 0.3)), landTol: 1.3 - 0.45 * diff, perfectTol: 0.17 - 0.04 * diff });
  if (ps !== 1) { p.top *= 0.5 + 0.5 * ps; p.accel *= ps; }      // half of the scale reaches top speed, all of it reaches drive
  return p;
}

export function createBike(track, params, x0 = 0) {
  const b = { track, p: params, x: x0, y: 0, a: 0, vx: 0, vy: 0, w: 0,
    comp: [params.sag, params.sag], contact: [true, true], spin: [0, 0], load: [0, 0],
    airborne: false, airTime: 0, groundTime: 1, offT: 0, rot: 0, maxH: 0, takeoffY: 0,
    crashed: false, crashT: 0, crashes: 0, frozen: false, nitroOn: false, speed: 0, slip: 0,
    landTarget: 0, landIn: 1, predT: 0, flipMode: 0, events: [], time: 0, lastImpact: 0,
    boostT: 0, bogT: 0, wheelieT: 0, trickOpen: false, respawnT: 0, squash: 0, airLean: 0, airStyle: false, holdT: 0 };
  placeOnGround(b, x0, 0);
  return b;
}

export function placeOnGround(b, x, speed) {
  const t = b.track, p = b.p;
  const sl = t.slopeAt(x), ang = Math.atan(sl);
  b.x = x; b.a = ang; b.w = 0;
  b.y = t.heightAt(x) + (p.comY) * Math.cos(ang) + 0.02;
  b.vx = speed * Math.cos(ang); b.vy = speed * Math.sin(ang);
  b.comp[0] = b.comp[1] = p.sag; b.contact[0] = b.contact[1] = true;
  b.airborne = false; b.airTime = 0; b.offT = 0; b.rot = 0; b.crashed = false;
}

function predictLanding(b) {
  const t = b.track; let x = b.x, y = b.y, vy = b.vy; const vx = b.vx, h = 0.05;
  let i = 0; for (; i < 70; i++) { x += vx * h; vy -= G * h; y += vy * h; if (y - b.p.comY * 0.8 < t.heightAt(x)) break; }
  b.landIn = (i + 1) * h;                      // seconds until the wheels touch (used by the flip helper and the camera)
  return Math.atan(t.slopeAt(x));
}

export function crashBike(b, why) {
  if (b.crashed) return;
  b.crashed = true; b.crashT = 1.35; b.crashWhy = why; b.boostT = 0; b.wheelieT = 0; b.crashes++; b.airborne = false; b.nitroOn = false;
  b.w = b.w * 0.4 + (b.vx > 0 ? -6.5 : 6.5); b.vy = Math.max(b.vy, 3.6); b.vx *= 0.8;
  b.events.push({ type: 'crash', why, x: b.x, y: b.y });
}

const HELD = { gas: 0, brake: 1, lean: 0, nitro: false };
export function stepBike(b, inp, dt = DT) {
  if (b.frozen) return;
  const t = b.track, p = b.p;
  b.time += dt;
  if (b.holdT > 0) { b.holdT -= dt; inp = HELD; }                 // handicap head start for the others: engine held on the line
  if (b.crashed) {
    b.crashT -= dt; b.vy -= G * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.a += b.w * dt;
    const gh = t.heightAt(b.x) + 0.55;
    if (b.y < gh) { b.y = gh; const sl = t.slopeAt(b.x);
      if (b.vy < -1.2) { b.vy *= -0.42; b.vx *= 0.8; b.w *= 0.7; } else if (b.vy < 0) b.vy = 0;
      b.vx += -sl * 6 * dt; b.vx *= 1 - 2.6 * dt; b.w *= 1 - 4 * dt;
      const flat = Math.atan(sl), rest = flat + Math.round((b.a - flat) / Math.PI) * Math.PI; b.a += (rest - b.a) * Math.min(1, 5 * dt); }   // settles lying along the slope, never on its nose
    if (b.crashT <= 0) { placeOnGround(b, b.x + 1.5, 9.5); b.respawnT = 0.9; b.events.push({ type: 'respawn', x: b.x }); }
    b.speed = Math.hypot(b.vx, b.vy);
    return;
  }
  const c = Math.cos(b.a), s = Math.sin(b.a);
  let fx = 0, fy = -p.mass * G, tq = 0;
  const gas = inp.gas || 0, brake = inp.brake || 0, lean = inp.lean || 0;
  const nitro = !!inp.nitro; b.nitroOn = nitro;
  // perfect-landing burst, bogged start, launch wheelie timers
  const burst = b.boostT > 0; if (burst) b.boostT -= dt; if (b.bogT > 0) b.bogT -= dt; if (b.wheelieT > 0) b.wheelieT -= dt; if (b.respawnT > 0) b.respawnT -= dt;
  const top = p.top * (nitro ? p.nitroBoost : 1) * (burst ? 1.07 : 1) * (inp.top || 1);
  const rel0 = wrapAngle(b.a - Math.atan(t.slopeAt(b.x)));
  // wheelie limiter: the throttle backs off as the front comes up (fades with assist)
  const ga = Math.max(p.assist, 0.8);          // looping out under power is never fun: the ground helpers keep a floor at every difficulty
  const wl = rel0 > 0.3 ? Math.max(0.25, 1 - (rel0 - 0.3) * 2.6 * (0.35 + 0.65 * ga)) : 1;
  const accel = p.accel * (nitro ? 1.35 : 1) * (burst ? 1.6 : 1) * (b.bogT > 0 ? 0.42 : 1) * wl;
  let nContact = 0, slopeSum = 0, impact = 0; b.slip = 0;
  for (let i = 0; i < 2; i++) {
    const r = i ? p.rf : p.rr, lx = i ? p.wb : -p.wb, ly = r - p.comY - p.sag;
    const wx = b.x + c * lx - s * ly, wy = b.y + s * lx + c * ly;
    const gh = t.heightAt(wx), sl = t.slopeAt(wx), inv = 1 / Math.sqrt(1 + sl * sl), nx = -sl * inv, ny = inv;
    const dist = (wy - gh) * inv - r;
    if (dist < 0) {
      const dn = Math.max(0.35, -s * nx + c * ny);
      const comp = -dist / dn;
      const px = wx - nx * r - b.x, py = wy - ny * r - b.y;
      const vpx = b.vx - b.w * py, vpy = b.vy + b.w * px;
      const vn = vpx * nx + vpy * ny, cv = -vn / dn;
      let F = p.k * comp + p.k2 * comp * comp + (cv > 0 ? p.cComp : p.cReb) * cv;
      if (comp > p.travel) F += 260000 * (comp - p.travel) + (cv > 0 ? 7000 * cv : 0);
      if (F < 0) F = 0;
      if (!b.contact[i] && -vn > impact) impact = -vn;
      fx += F * nx; fy += F * ny; tq += px * F * ny - py * F * nx;
      const tx = ny, ty = -nx, vt = vpx * tx + vpy * ty;
      let Ft = -vt * 6;                                    // rolling resistance
      if (i === 0) {
        if (gas > 0) { Ft += p.mass * accel * gas * Math.max(-0.3, Math.min(1, 2.4 * (1 - vt / top))); }
        else Ft -= Math.sign(vt) * p.mass * 0.9;
      }
      if (brake > 0) Ft -= Math.sign(vt) * Math.min(Math.abs(vt) * 400, p.mass * 7 * brake);
      const lim = p.mu * F;
      if (Math.abs(Ft) > lim) { if (i === 0) b.slip = Math.min(1, (Math.abs(Ft) - lim) / (p.mass * 4)); Ft = Math.sign(Ft) * lim; }
      fx += Ft * tx; fy += Ft * ty; tq += px * Ft * ty - py * Ft * tx;
      b.comp[i] = Math.min(comp, p.travel + 0.05); b.load[i] = F; b.spin[i] = vt / r;
      if (i === 0 && gas > 0 && b.slip > 0) b.spin[i] = vt / r + b.slip * 12;
      if (!b.contact[i]) b.contact[i] = true;
      nContact++; slopeSum += sl;
    } else {
      b.contact[i] = false; b.load[i] = 0;
      b.comp[i] = Math.max(0, b.comp[i] - 2.5 * dt);          // wheel drops out to full extension
      if (i === 0) b.spin[i] += ((gas > 0 ? top * 1.1 / r : 0) - b.spin[i]) * Math.min(1, 3 * dt); else b.spin[i] *= 1 - 0.2 * dt;
    }
  }
  if (b.wheelieT > 0 && gas > 0 && nContact && b.speed < top) { const sh = p.mass * (b.launchK || 5); fx += sh * c; fy += sh * s; }   // holeshot shove (the wheelie itself is drawn by rider.js)
  const groundSlope = nContact ? slopeSum / nContact : t.slopeAt(b.x);
  const groundAng = Math.atan(groundSlope);
  // climb helper: small wheels and light bikes used to stall on the big High Country faces. Below about 30 km/h on an uphill, with
  // the throttle open, the bike is carried up the slope (fades out with speed, so it never adds top speed).
  if (nContact && gas > 0 && groundAng > 0.03 && b.speed < 9.5 && b.bogT <= 0 && b.holdT <= 0) { const f = p.mass * (G * Math.sin(groundAng) * 0.95 + 5) * gas * Math.min(1, (9.5 - b.speed) / 3); fx += f * Math.cos(groundAng); fy += f * Math.sin(groundAng); }
  // lean + assists
  if (nContact) {
    let T = -lean * p.inertia * 7.5;
    const rel = wrapAngle(b.a - groundAng);
    if (ga > 0) {
      if (rel > 0.75 && T > 0) T *= Math.max(0, 1 - (rel - 0.75) * 4 * ga);     // stop loop-outs
      const lim = lean < -0.2 ? 0.9 : 0.3;
      if (rel > lim) T -= p.inertia * (26 * (rel - lim) + (b.w > 0 ? 6 * b.w : 0)) * ga * (0.64 / p.wb);
      if (rel < -0.32) { if (T < 0) T = 0; T += p.inertia * (30 * (-0.32 - rel) + (b.w < 0 ? -6 * b.w : 0)) * p.assist * (0.64 / p.wb); }
    }
    tq += T - b.w * p.inertia * 0.6;
  } else {
    if (p.assist > 0 || p.flipAssist > 0) { b.predT -= dt; if (b.predT <= 0) { b.landTarget = predictLanding(b); b.predT = 0.05; } else b.landIn -= dt; }
    const raw = -lean * p.inertia * 14 * (p.spinK || 1) - b.w * p.inertia * (lean ? 0.5 : 1.4);
    let fa = lean && b.airborne ? p.flipAssist : 0;
    if (fa > 0) {
      // Flip helper (fades out with difficulty): while lean is held the spin is timed so the bike comes round level as it lands.
      // Hold all the way = as many whole flips as fit; a jump too small for one only tilts the bike instead of dumping the rider on their head.
      const dir = lean < 0 ? 1 : -1, tl = Math.max(0.06, b.landIn - 0.05), wMax = 7.6 * Math.sqrt(p.spinK || 1);
      let dd = dir * wrapAngle(b.landTarget - b.a); if (dd < -0.45) dd += TAU;
      const prog = dir * b.rot;
      let k = Math.floor((wMax * 0.85 * tl - dd) / TAU); let wT;
      if (dd > 0.7 && k < 0) {                                  // not enough air left to plan this turn comfortably
        if (prog < 1.3 && dd / tl > wMax * 1.08) { const e = wrapAngle(b.landTarget + dir * 0.45 * Math.min(1, tl * 2) - b.a); wT = Math.max(-6, Math.min(6, e * 7)); b.flipMode = 0; }   // style tilt, then level
        else { wT = dir * Math.min(9.4, dd / tl); b.flipMode = 1; }
      } else { if (k < 0) k = 0; if (prog < 0.8 && dd < 0.7 && k === 0 && wMax * 0.85 * tl > TAU) k = 1; wT = dir * (dd + TAU * k) / tl; b.flipMode = k > 0 || dd > 0.7 ? 1 : 0;
        if (k > 0 || dd > 2) wT = dir * Math.max(Math.abs(wT), Math.min(wMax, 5.2)); }      // snappy rotation early, time to spot the landing late
      const gov = p.inertia * Math.max(-34, Math.min(34, (wT - b.w) * 11));
      tq += gov * fa + raw * (1 - fa);
    } else tq += raw;
    if (!lean && p.assist > 0 && b.airTime > 0.12) {
      let d = wrapAngle(b.landTarget - b.a);
      if (b.w > 3 && d < -0.5 && b.rot > 2.2) d += TAU; else if (b.w < -3 && d > 0.5 && b.rot < -2.2) d -= TAU;   // finish the flip the way it is spinning
      if (d > 1.4) d = 1.4; else if (d < -1.4) d = -1.4;
      tq += p.inertia * (16 * d - 3.5 * b.w) * p.assist;
    }
    if (gas > 0 && !lean) tq += 0;
  }
  // integrate
  b.vx += fx / p.mass * dt; b.vy += fy / p.mass * dt; b.w += tq / p.inertia * dt;
  if (b.w > 9.5) b.w = 9.5; else if (b.w < -9.5) b.w = -9.5;
  if (b.vx < -6) b.vx = -6;
  b.x += b.vx * dt; b.y += b.vy * dt; b.a += b.w * dt;
  b.speed = Math.hypot(b.vx, b.vy);
  // air / ground state
  if (nContact === 0) {
    b.offT += dt;
    if (!b.airborne && b.offT > 0.07) {
      b.airborne = true; b.airTime = b.offT; b.rot = 0; b.airLean = 0; b.airStyle = false; b.takeoffY = b.y; b.maxH = 0; b.predT = 0;
      if (lean < -0.3 && b.vy > 1) { b.vy += 1.3 * -lean; b.events.push({ type: 'preload' }); }
      b.events.push({ type: 'takeoff', x: b.x });
    }
    if (b.airborne) { b.airTime += dt; b.rot += b.w * dt; if (lean) b.airLean += Math.abs(lean) * dt; const hh = b.y - t.heightAt(b.x); if (hh > b.maxH) b.maxH = hh; }
    b.groundTime = 0;
  } else {
    if (b.airborne) {
      b.airborne = false;
      const diff = wrapAngle(b.a - groundAng), ad = Math.abs(diff);
      const flips = Math.round(b.rot / TAU);
      const big = b.airTime > 0.6;
      // Perfect is earned: real air (0.75 s+), both wheels within the tight window on the down-slope, and the rider did something up there (a trick, a flip,
      // or steered the bike with lean). Riding off a jump with the throttle pinned and letting the auto-level do the work is only 'ok'.
      const earned = b.airTime > 0.75 && (b.airStyle || b.airLean > 0.12) && groundSlope < -0.1;      // and it has to come down on a landing ramp, not the flat
      let quality = ad < p.perfectTol && earned ? 'perfect' : ad < p.landTol ? 'ok' : 'crash';
      if (b.trickOpen && quality !== 'crash') quality = 'crash', b.trickFail = true; else b.trickFail = false;
      if (quality === 'perfect') b.boostT = 0.75;
      b.events.push({ type: 'land', quality, airTime: b.airTime, flips, diff, impact, maxH: b.maxH, big, trickFail: b.trickFail, rot: b.rot });
      if (quality === 'crash') crashBike(b, b.trickFail ? 'trick' : 'landing');
      else { b.w *= 0.45; b.lastImpact = impact; }
      b.airTime = 0;
    }
    b.offT = 0; b.groundTime += dt;
  }
  if (!b.crashed) {
    // rider / bodywork hitting the dirt
    const hx = b.x - s * p.headY, hy = b.y + c * p.headY;
    if (hy < t.heightAt(hx) + 0.12) crashBike(b, 'head');
    else if (b.y < t.heightAt(b.x) + 0.18) { b.y = t.heightAt(b.x) + 0.3; crashBike(b, 'bottom'); }
  }
}

// Start-gate result for a bike: boost 0..1 from the gate question (null = no question asked). Shared by the game and the sim.
export function launchBike(b, sb) {
  if (sb === null || sb === undefined) return 'normal';
  if (sb >= 0.5) { b.wheelieT = 0.5 + sb * 0.9; b.launchK = 2.4 + 2.8 * sb; return sb > 0.85 ? 'holeshot' : 'boost'; }
  if (sb < 0.15) { b.bogT = 0.6; return 'bog'; }
  return 'normal';
}

// ---- Rivals ----------------------------------------------------------------------------------------------------------------
// Each rival rides the real physics to a target race time (set by game.js from the simulated gas-only and skilled times for the
// player's vehicle, see tracks/pars.js REF), with a personality: how they spend the race (fast starter, late charger), how often they
// use nitro, how often they make a visible mistake, how much they show off. Catch-up is gentle and symmetric: a rival moves at most
// 30% of the way towards the player, never more than `cap` seconds, so the order a rider earns is the order they finish in.
export const RIVAL_STATS = { power: 0.9, grip: 0.7, suspension: 0.7, nitro: 0.6 };
export const RIVAL_STYLES = {
  steady:  { warp: 0.0,   nitro: 0.5, mistakes: 0.5, flair: 0.25, lag: 1.5, blurb: 'Never puts a wheel wrong' },
  rocket:  { warp: 0.10,  nitro: 0.8, mistakes: 1.0, flair: 0.35, lag: 1.1, blurb: 'Fastest off the line, fades late' },
  closer:  { warp: -0.10, nitro: 0.9, mistakes: 0.7, flair: 0.3,  lag: 1.9, blurb: 'Slow start, saves nitro for the last lap' },
  showman: { warp: 0.03,  nitro: 1.0, mistakes: 1.2, flair: 0.95, lag: 1.5, blurb: 'Tricks off every jump' },
  hunter:  { warp: -0.04, nitro: 0.7, mistakes: 0.8, flair: 0.4,  lag: 1.6, hunt: 1, blurb: 'Sits on your back wheel' },
  wild:    { warp: 0.06,  nitro: 1.0, mistakes: 1.8, flair: 0.6,  lag: 1.3, blurb: 'Flat out, and sometimes off' },
};
// pace (seconds, 0 = off): the front runner on the two welcome tracks rides this far ahead of where the player would be WITHOUT their
// right answers (see creditAnswer), instead of to a fixed time. So riding alone never drops it, and each right answer (a holeshot start,
// a nitro gate burst) is ground it does not chase: answer nothing right and it wins by `pace` seconds, answer right and you pass it.
export const ANSWER_S = 1;                  // seconds of ground one right answer is credited with (a gate burst is worth 0.7 to 1 s)
export function creditAnswer(ai, seconds = ANSWER_S) { if (ai && ai.pace) ai.credit += seconds * ai.total / ai.targetS; }
export function makeRivalAI({ style = 'steady', targetS = 60, total = 1000, seed = 1, cap = 1.5, pace = 0 } = {}) {
  const st = RIVAL_STYLES[style] || RIVAL_STYLES.steady;
  let r = (seed * 9301 + 49297) % 233280; const rnd = () => (r = (r * 9301 + 49297) % 233280) / 233280;
  return { style, st, targetS, total, cap, rnd, t: 0, debt: 0, nextMistake: (9 + rnd() * 16) / st.mistakes, mistakeT: 0, mistakes: 0, tank: 0.3 + 0.3 * rnd(), nitroT: 0, k: 1, seed, events: [], pace, credit: 0, creditNow: 0, free: false };
}
export function aiControl(b, ai, playerProgress, progress, out, dt = DT) {
  out.gas = 1; out.brake = 0; out.lean = 0; out.nitro = false;
  const st = ai.st, T = ai.targetS; ai.t += dt;
  // where this rider means to be by now
  const u = Math.max(0, Math.min(1.3, (ai.t - st.lag) / (T - st.lag))), w = u < 1 ? st.warp * u * (1 - u) * 4 * 0.25 : 0;
  const v = ai.total / (T - st.lag), want = (u + w) * ai.total;
  const cap = ai.cap * v, gp = playerProgress - want;                    // + = the player is ahead of this rider's plan
  let cu = Math.max(-cap, Math.min(cap, gp * (st.hunt ? 0.45 : 0.3)));
  if (ai.t < 3.5) cu = 0;                                                 // the start is the player's to win or lose
  if (ai.debt > 0) ai.debt = Math.max(0, ai.debt - v * dt * 0.07);        // claws a mistake back over about ten seconds
  let err = want + cu - ai.debt - progress;                               // + = behind plan
  if (ai.pace && !ai.free) { ai.creditNow += (ai.credit - ai.creditNow) * Math.min(1, dt * 0.8);
    if (ai.t >= 3.5) { const lead = ai.pace * v * Math.min(1, 0.25 + u * 3); err = Math.max(want - 12 * v, Math.min(want + 12 * v, playerProgress - ai.creditNow + lead)) - ai.debt * 0.4 - progress; } }
  let kT = Math.max(0.7, Math.min(1.2, 1 + err * 0.03)); if (ai.t < 3.5) kT = Math.max(kT, 1 - 0.03 * st.lag);     // everyone launches hard; the plan takes over after the first straight
  // never roll off into a jump face: coming up short is how riders get hurt. Pace is made up or given back on open ground.
  if (!ai.lips) ai.lips = b.track.marks.filter(m => m.type === 'lip').map(m => m.x);
  const xl = ((b.x % b.track.length) + b.track.length) % b.track.length; let near = false; for (const lx of ai.lips) if (lx - xl > -2 && lx - xl < 16) { near = true; break; }
  ai.near = near; ai.k += ((near ? Math.max(0.97, Math.min(kT, 1.09)) : kT) - ai.k) * Math.min(1, dt * 3); out.top = ai.k;
  if (b.airborne) { const d = wrapAngle(b.landTarget - b.a); if (Math.abs(d) > 0.5) out.lean = d > 0 ? -0.6 : 0.6; }
  // nitro: a real tank, filled by tricks and time, spent when behind plan on open ground
  ai.tank = Math.min(1, ai.tank + dt * 0.03 * st.nitro);
  if (ai.nitroT > 0) { ai.nitroT -= dt; ai.tank -= dt * 0.22; out.nitro = !b.airborne && !ai.near; if ((ai.tank <= 0 && err < 9) || err < -4) ai.nitroT = 0; if (ai.tank < 0) ai.tank = 0; }
  else if ((err > 3.5 / st.nitro && ai.tank > 0.25 || err > 9) && !b.airborne && b.groundTime > 0.4 && Math.abs(b.track.slopeAt(b.x + 8)) < 0.1) { ai.nitroT = 0.8 + ai.rnd() * 1.2; ai.events.push('nitro'); }
  // mistakes: a visible bobble (shuts off, front dips), more likely when running away from the player
  if (ai.mistakeT > 0) { ai.mistakeT -= dt; out.gas = 0; out.brake = 0.35; out.nitro = false; out.top = 1; }
  else if (ai.t > 5 && u < 0.93 && !b.airborne && b.groundTime > 0.5 && !b.crashed) {
    ai.nextMistake -= dt * (gp < -cap ? 2.5 : 1);
    if (ai.nextMistake <= 0) { ai.nextMistake = (14 + ai.rnd() * 22) / st.mistakes; ai.mistakeT = 0.55 + ai.rnd() * 0.4; ai.debt += v * 0.5; ai.mistakes++; ai.events.push('mistake'); }
  }
  return out;
}
