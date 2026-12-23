/* Added Time: how a struck ball flies. Works a whole shot out in advance, from the boot to the ball lying still:
   gravity, the drag of the air, the swerve and dip that spin gives it, bounces, the posts and the bar, the net and the
   keeper's gloves. js/shoot.js decides what kind of shot it is; js/pitch3d.js plays the result back. No drawing here.
   Distances are metres. x runs along the goal line from the middle of the goal, y is up, and the ball starts at z = 0
   with the goal line at z = -d. */
(function () {
  const WR = (window.WR = window.WR || {});
  const G = 9.81, R = 0.11; // gravity; the ball's radius
  const POST = 3.66, BAR = 2.44, WOOD = 0.07, DEPTH = 1.9; // half the goal's width, its height, the posts' radius, the net's depth
  const DRAG = 0.013, LIFT = 0.053; // for a football: slows by DRAG x speed squared; spin pushes sideways by LIFT x spin x speed squared
  const STEP = 1 / 240, KEEP = 2; // worked out 240 times a second, every second position kept

  const add = (a, b, k) => { a[0] += b[0] * k; a[1] += b[1] * k; a[2] += b[2] * k; return a; };
  const len = (a) => Math.hypot(a[0], a[1], a[2]);

  // The push on the ball in flight. spin: [swerve, dip], how hard it is spinning each way (about 0.3 is a lot);
  // swerve bends it towards +x. wobble: a knuckleball, which hardly spins, drifts one way and then the other.
  function push(v, spin, wobble, t, out) {
    const s = len(v), h = Math.hypot(v[0], v[2]) || 1;
    out[0] = -DRAG * s * v[0]; out[1] = -G - DRAG * s * v[1]; out[2] = -DRAG * s * v[2];
    // swerve acts across the direction of travel, level with the ground; dip acts downwards
    const k = LIFT * s * s;
    out[0] += k * spin[0] * (-v[2] / h); out[2] += k * spin[0] * (v[0] / h);
    out[1] -= k * spin[1];
    if (wobble) { const w = wobble[0] * Math.sin(wobble[1] * t + wobble[2]) * (s / 25) * (s / 25); out[0] += w * (-v[2] / h); out[1] += w * 0.35 * Math.cos(wobble[1] * 0.7 * t + wobble[2]); }
    return out;
  }
  // Where the ball is after T seconds of free flight.
  function reach(from, v0, T, spin, wobble) {
    const p = from.slice(), v = v0.slice(), a = [0, 0, 0];
    for (let t = 0; t < T - 1e-9; t += STEP) { const h = Math.min(STEP, T - t); push(v, spin, wobble, t, a); add(v, a, h); add(p, v, h); }
    return p;
  }
  // The strike that sends the ball through a point after T seconds, whatever the air does to it on the way.
  function aim(from, to, T, spin, wobble) {
    const v = [(to[0] - from[0]) / T, (to[1] - from[1]) / T + 0.5 * G * T, (to[2] - from[2]) / T];
    for (let i = 0; i < 9; i++) { const p = reach(from, v, T, spin, wobble); add(v, [to[0] - p[0], to[1] - p[1], to[2] - p[2]], 0.92 / T); }
    return v;
  }

  // a ball meeting a post or the bar: (a, b) is how far its middle is from the middle of the woodwork, across and along
  function wood(p, v, i, j, a, b, events, t, what) {
    const d = Math.hypot(a, b);
    if (d >= R + WOOD || d === 0) return false;
    const na = a / d, nb = b / d, vn = v[i] * na + v[j] * nb;
    p[i] += na * (R + WOOD - d); p[j] += nb * (R + WOOD - d);
    if (vn >= 0) return false;
    v[i] -= 1.55 * vn * na; v[j] -= 1.55 * vn * nb; // it keeps a little over half its speed off the woodwork
    events.push({ t, what, hard: Math.min(1, -vn / 22), x: p[0], y: p[1] });
    return true;
  }

  /* Plays a strike through to the end. o: { from, v, spin, wobble, gz (the goal line), glove: { z, v } where a keeper's
     hand meets it and the way it leaves him, block: { z, v } a wall it runs into }.
     Gives back { pts, n, dt, events, goal, crossed (when it was wholly over the line), last }. */
  function fly(o) {
    const p = o.from.slice(), v = o.v.slice(), a = [0, 0, 0], gz = o.gz, events = [], pts = [];
    let spin = o.spin.slice(), wobble = o.wobble, glove = o.glove, block = o.block, inside = false, goal = false, crossed = null, past = null, rest = 0, air = true, netted = false, t = 0;
    for (let i = 0; t < 6; i++, t += STEP) {
      if (i % KEEP === 0) pts.push(p[0], p[1], p[2]);
      const z0 = p[2];
      // close to the goal it is worked out eight times as finely, so a ball doing 60 mph meets the woodwork cleanly
      const sub = Math.abs(p[2] - gz) < 0.7 && p[1] < BAR + 0.6 ? 8 : 1, h = STEP / sub;
      for (let j = 0; j < sub; j++) {
        const tj = t + j * h;
        if (air) push(v, spin, wobble, tj, a); else { a[0] = a[2] = 0; a[1] = -G; }
        add(v, a, h); add(p, v, h);
        if (glove && p[2] <= glove.z) { p[2] = glove.z; v[0] = glove.v[0]; v[1] = glove.v[1]; v[2] = glove.v[2]; events.push({ t: tj, what: "glove", hard: 0.6, x: p[0], y: p[1] }); glove = null; spin = [0, 0]; wobble = null; }
        if (block && p[2] <= block.z) { p[2] = block.z; v[0] = block.v[0]; v[1] = block.v[1]; v[2] = block.v[2]; events.push({ t: tj, what: "wall", hard: 0.7, x: p[0], y: p[1] }); block = null; spin = [0, 0]; wobble = null; }
        if (sub > 1) { // the posts and the bar
          let hit = false;
          for (const s of [-1, 1]) if (p[1] < BAR) hit = wood(p, v, 0, 2, p[0] - s * POST, p[2] - gz, events, tj, "post") || hit;
          if (Math.abs(p[0]) < POST) hit = wood(p, v, 1, 2, p[1] - BAR, p[2] - gz, events, tj, "bar") || hit;
          if (hit) { spin = [spin[0] * 0.2, spin[1] * 0.2]; wobble = null; }
        }
      }
      // over the line, between the posts and under the bar
      if (!inside && past === null && z0 >= gz && p[2] < gz) {
        if (Math.abs(p[0]) < POST && p[1] < BAR) inside = true; else past = t;
      }
      if (inside && !goal && p[2] < gz - R) { goal = true; crossed = t; events.push({ t, what: "line", x: p[0], y: p[1] }); }
      if (inside && p[2] > gz + R && v[2] > 0) inside = false; // came back out, off the bar or a post
      if (inside) {
        // the net takes nearly all the pace out of it
        const back = gz - DEPTH + R, side = POST - 0.01 - R, roof = BAR - 0.02 - R;
        let where = null, hard = 0;
        if (p[2] < back) { p[2] = back; if (v[2] < 0) { hard = -v[2]; v[2] *= -0.07; v[0] *= 0.3; v[1] *= 0.3; where = "back"; } }
        if (Math.abs(p[0]) > side) { const s = Math.sign(p[0]); p[0] = s * side; if (v[0] * s > 0) { hard = Math.max(hard, v[0] * s); v[0] *= -0.1; v[1] *= 0.4; v[2] *= 0.4; where = where || "side"; } }
        if (p[1] > roof) { p[1] = roof; if (v[1] > 0) { hard = Math.max(hard, v[1]); v[1] *= -0.1; v[0] *= 0.5; v[2] *= 0.5; where = where || "roof"; } }
        if (where && hard > 1.2 && !netted) { netted = true; events.push({ t, what: "net", where, hard: Math.min(1, hard / 24), x: p[0], y: p[1] }); }
        if (where) { spin = [0, 0]; wobble = null; }
      } else if (p[2] < gz) {
        // behind the goal line but not in the goal: the outside of the net, and the boards behind
        const ox = POST + R - Math.abs(p[0]), oy = BAR + R - p[1], oz = p[2] - (gz - DEPTH - R);
        if (ox > 0 && oy > 0 && oz > 0 && p[2] < gz - R) {
          if (ox <= oy && ox <= oz) { const s = Math.sign(p[0]) || 1; p[0] = s * (POST + R); v[0] = Math.abs(v[0]) * 0.12 * s; v[1] *= 0.5; v[2] *= 0.5; }
          else if (oy <= oz) { p[1] = BAR + R; v[1] = Math.abs(v[1]) * 0.25; v[0] *= 0.7; v[2] *= 0.7; }
          else { p[2] = gz - DEPTH - R; v[2] = -Math.abs(v[2]) * 0.1; }
          if (!netted) { netted = true; events.push({ t, what: "outside", x: p[0], y: p[1] }); }
          spin = [0, 0]; wobble = null;
        }
        if (p[2] < gz - 3.6 && p[1] < 2.6) { p[2] = gz - 3.6; v[2] = Math.abs(v[2]) * 0.25; v[0] *= 0.6; spin = [0, 0]; wobble = null; events.push({ t, what: "boards", hard: 0.3, x: p[0], y: p[1] }); }
      }
      // the grass
      if (p[1] <= R) {
        p[1] = R;
        if (v[1] < -0.9) { events.push({ t, what: "bounce", hard: Math.min(1, -v[1] / 9), x: p[0], y: R }); v[1] *= -0.52; v[0] *= 0.82; v[2] *= 0.82; spin = [spin[0] * 0.3, 0]; wobble = null; }
        else { v[1] = 0; air = false; const s = Math.hypot(v[0], v[2]), slow = Math.max(0, s - 2.4 * STEP); if (s > 0) { v[0] *= slow / s; v[2] *= slow / s; } }
      } else air = true;
      rest = len(v) < 0.12 && p[1] <= R + 0.005 ? rest + STEP : 0;
      if (rest > 0.25) break;
    }
    pts.push(p[0], p[1], p[2]);
    return { pts: new Float32Array(pts), n: pts.length / 3, dt: STEP * KEEP, events, goal, crossed, past, last: t };
  }

  // Where a worked-out shot has the ball at a moment after the strike. out is [x, y, z].
  function at(plan, t, out) {
    const f = Math.max(0, Math.min(plan.n - 1, t / plan.dt)), i = Math.min(plan.n - 2, Math.floor(f)), u = f - i, P = plan.pts;
    for (let k = 0; k < 3; k++) out[k] = P[i * 3 + k] + (P[i * 3 + 3 + k] - P[i * 3 + k]) * u;
    return out;
  }

  WR.Flight = { aim, reach, fly, at, R, POST, BAR, WOOD, DEPTH };
})();
