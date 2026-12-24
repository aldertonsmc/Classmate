// Track: a smooth height-field built from named features. One lap is `length` metres; x wraps for laps.
const DX = 0.25;
const smooth = t => t * t * (3 - 2 * t);
const ramp = t => Math.pow(t, 1.9);            // concave face: still climbing at the lip

export function buildTrack(def) {
  const H = [0];
  const marks = [];
  let y = 0;
  const X = () => (H.length - 1) * DX;
  const add = (len, fn) => {
    const n = Math.max(1, Math.round(len / DX)), y0 = y;
    for (let i = 1; i <= n; i++) H.push(y0 + fn(i / n));
    y = H[H.length - 1];
  };
  for (const f of def.features) {
    const t = f.t, x0 = X();
    if (t === 'flat') add(f.len, () => 0);
    else if (t === 'roller') add(f.len || 10, u => (f.h || 1) * 0.5 * (1 - Math.cos(2 * Math.PI * u)));
    else if (t === 'whoops') { for (let i = 0; i < (f.n || 5); i++) add(f.len || 5, u => (f.h || 0.5) * 0.5 * (1 - Math.cos(2 * Math.PI * u))); }
    else if (t === 'hill') add(f.len, u => f.h * smooth(u));
    else if (t === 'tabletop') {
      add(f.up || 10, u => f.h * ramp(u)); marks.push({ type: 'lip', x: X() });
      add(f.top || 12, () => 0); marks.push({ type: 'top', x0: X() - (f.top || 12), x1: X() });
      add(f.down || 12, u => -f.h * smooth(u));
    } else if (t === 'double') {
      add(f.up || 10, u => f.h * ramp(u)); marks.push({ type: 'lip', x: X() });
      const g = f.gap || 12; marks.push({ type: 'gap', x0: X(), x1: X() + g });
      add(g, u => -f.h * 0.6 * Math.pow(Math.sin(Math.PI * Math.min(1, u * 1.08)), 0.8));
      add(f.down || 12, u => -y * 0 - f.h * smooth(u));
    } else if (t === 'stepup') {
      add(f.up || 9, u => f.h * 0.6 * ramp(u)); marks.push({ type: 'lip', x: X() });
      add(5, u => f.h * 0.4 * smooth(u)); add(f.len || 10, () => 0);
    } else if (t === 'drop') {
      marks.push({ type: 'lip', x: X() });
      add(f.len || 8, u => -f.h * smooth(u));
    } else if (t === 'kicker') {
      add(f.up || 7, u => f.h * u * u); marks.push({ type: 'lip', x: X() });
      add(f.down || 14, u => -f.h * smooth(u));
    }
    else if (t === 'rhythm') { for (let i = 0; i < (f.n || 4); i++) { add((f.len || 10) * 0.5, u => (f.h || 1.2) * 0.5 * (1 - Math.cos(Math.PI * u))); marks.push({ type: 'lip', x: X() }); add((f.len || 10) * 0.5, u => -(f.h || 1.2) * 0.5 * (1 - Math.cos(Math.PI * u))); } }
    else if (t === 'triple') {
      const g = f.gap || 9, d = f.h * 0.5;
      add(f.up || 11, u => f.h * ramp(u)); marks.push({ type: 'lip', x: X() }); marks.push({ type: 'gap', x0: X(), x1: X() + g * 2 });
      add(g, u => -d * Math.pow(Math.sin(Math.PI * u), 0.8) - f.h * 0.12 * smooth(u));
      add(g, u => -d * Math.pow(Math.sin(Math.PI * u), 0.8) + f.h * 0.12 * smooth(u));
      add(f.down || 14, u => -f.h * smooth(u));
    } else if (t === 'tabletable') {
      const g = f.gap || 8;
      add(f.up || 11, u => f.h * ramp(u)); marks.push({ type: 'lip', x: X() });
      add(f.top || 8, () => 0); marks.push({ type: 'gap', x0: X(), x1: X() + g });
      add(g, u => -f.h * 0.55 * Math.sin(Math.PI * u));
      add(f.top || 8, () => 0); add(f.down || 13, u => -f.h * smooth(u));
    } else if (t === 'finish') {
      add(f.up || 16, u => f.h * ramp(u)); marks.push({ type: 'lip', x: X() }); marks.push({ type: 'finishjump', x: X() });
      add(f.top || 16, u => -f.h * 0.06 * Math.sin(Math.PI * u)); add(f.down || 22, u => -f.h * smooth(u));
    } else if (t === 'stepdown') {
      add(f.up || 8, u => f.h * u * u); marks.push({ type: 'lip', x: X() });
      add(f.down || 18, u => -(f.h + (f.drop || 2)) * smooth(u));
    } else if (t === 'dip') add(f.len || 16, u => -(f.h || 1.5) * 0.5 * (1 - Math.cos(2 * Math.PI * u)));
    if (t !== 'flat' && t !== 'hill') marks.push({ type: 'feature', kind: t, x0, x1: X() });
  }
  if (Math.abs(y) > 0.01) { const d = -y; add(Math.max(20, Math.abs(d) * 6), u => d * smooth(u)); }
  add(24, () => 0);
  // soften hard edges (lips stay crisp enough to launch from)
  for (let pass = 0; pass < 2; pass++) {
    let prev = H[0];
    for (let i = 1; i < H.length - 1; i++) { const c = H[i]; H[i] = (prev + 2 * c + H[i + 1]) / 4; prev = c; }
  }
  const n = H.length - 1, length = n * DX;
  const hs = new Float32Array(H);
  // long-wavelength base (for the terrain around the track)
  const base = new Float32Array(n + 1);
  { const R = 120; let acc = 0, cnt = 0; const pre = new Float64Array(n + 2);
    for (let i = 0; i <= n; i++) pre[i + 1] = pre[i] + hs[i];
    for (let i = 0; i <= n; i++) { const a = Math.max(0, i - R), b = Math.min(n, i + R); let mn = (pre[b + 1] - pre[a]) / (b - a + 1); base[i] = Math.min(mn, hs[i]); }
    for (let p = 0; p < 6; p++) for (let i = 1; i < n; i++) base[i] = Math.min(hs[i], (base[i - 1] + base[i] * 2 + base[i + 1]) / 4);
  }
  const wrap = x => { x %= length; return x < 0 ? x + length : x; };
  const sample = (arr, x) => {
    const u = wrap(x) / DX; let i = Math.floor(u); if (i >= n) i = n - 1; const f = u - i;
    const p1 = arr[i], p2 = arr[i + 1], p0 = arr[i > 0 ? i - 1 : n - 1], p3 = arr[i + 2 <= n ? i + 2 : 1];
    const m1 = (p2 - p0) * 0.5, m2 = (p3 - p1) * 0.5, f2 = f * f, f3 = f2 * f;
    return (2 * f3 - 3 * f2 + 1) * p1 + (f3 - 2 * f2 + f) * m1 + (-2 * f3 + 3 * f2) * p2 + (f3 - f2) * m2;
  };
  const heightAt = x => sample(hs, x);
  // straights: runs of at least 18 m with no jump in them (flats, hills, rollers, whoops and dips count; the lap seam joins the last
  // run to the first), in lap coordinates. x1 may run past `length` for the run that crosses the start line. For nitro gates.
  const CALM = new Set(['roller', 'whoops', 'dip']), straights = [];
  { const jumps = marks.filter(m => m.type === 'feature' && !CALM.has(m.kind)).map(m => [m.x0 - 3, m.x1 + 5]).sort((a, b) => a[0] - b[0]); let a = 0;
    for (const [j0, j1] of jumps) { if (j0 - a >= 18) straights.push({ x0: a, x1: j0, len: j0 - a }); a = Math.max(a, j1); }
    if (length - a >= 18) straights.push({ x0: a, x1: length, len: length - a, seam: true }); }
  return {
    id: def.id, def, length, marks, dx: DX, startX: 10, region: def.regionId || 'red-centre', palette: def.palette || null,
    straights, heightAt, baseAt: x => sample(base, x),
    slopeAt: x => (heightAt(x + 0.06) - heightAt(x - 0.06)) / 0.12,
  };
}
