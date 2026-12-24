// Good 2 Win: saved data (profiles, progress, settings). Never throws when storage is blocked.
const KEY = 'reddirtrush.v1';
const blank = () => ({ v: 1, profiles: [], current: null, settings: { mute: false, quality: 'auto', music: 0.5, sfx: 0.85, ghost: true } });
let mem = null;
let canPersist = true;

function load() {
  if (mem) return mem;
  mem = blank();
  try {
    const raw = window.localStorage.getItem(KEY);
    if (raw) {
      const d = JSON.parse(raw);
      if (d && typeof d === 'object' && Array.isArray(d.profiles)) {
        mem = Object.assign(blank(), d);
        mem.settings = Object.assign(blank().settings, d.settings || {});
        mem.profiles = mem.profiles.filter(p => p && p.id).map(fixProfile);
      }
    }
  } catch (e) { canPersist = false; }
  return mem;
}
function save() {
  if (!mem) return;
  try { window.localStorage.setItem(KEY, JSON.stringify(mem)); canPersist = true; } catch (e) { canPersist = false; }
}
export const STATS = ['power', 'grip', 'suspension', 'nitro'];
export const MAX_UPGRADE = 4;
export const UPGRADE_STEP = 0.06;
export const upgradeCost = level => 200 + level * 150;

function fixProfile(p) {
  const d = {
    id: p.id, name: String(p.name || 'Rider').slice(0, 12), year: clampInt(p.year, 2, 6, 4),
    number: String(p.number ?? '7').slice(0, 2),
    colours: Object.assign({ main: '#ff7a3d', accent: '#ffffff', dark: '#15181d', helmet: '#ff7a3d' }, p.colours || {}),
    vehicle: ['mx', 'bmx', 'scooter'].includes(p.vehicle) ? p.vehicle : 'mx',
    money: Math.max(0, Math.round(+p.money || 0)),
    upgrades: {}, best: p.best && typeof p.best === 'object' ? p.best : {},
    topics: p.topics && typeof p.topics === 'object' ? p.topics : {},
    races: +p.races || 0, bonus: p.bonus || null,
    tricks: p.tricks && typeof p.tricks === 'object' ? p.tricks : {}, tutorial: !!p.tutorial,
  };
  for (const v of ['mx', 'bmx', 'scooter']) {
    d.upgrades[v] = {};
    for (const s of STATS) d.upgrades[v][s] = clampInt(p.upgrades?.[v]?.[s], 0, MAX_UPGRADE, 0);
  }
  return d;
}
function clampInt(n, lo, hi, def) { n = Math.round(+n); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : def; }

export const store = {
  get persistent() { load(); return canPersist; },
  get settings() { return load().settings; },
  setSetting(k, v) { load().settings[k] = v; save(); },
  profiles() { return load().profiles; },
  current() { const d = load(); return d.profiles.find(p => p.id === d.current) || null; },
  select(id) { load().current = id; save(); },
  addProfile(p) {
    const d = load();
    if (d.profiles.length >= 4) return null;
    const np = fixProfile(Object.assign({}, p, { id: 'p' + Date.now().toString(36) + Math.floor(Math.random() * 1e4).toString(36) }));
    d.profiles.push(np); d.current = np.id; save(); return np;
  },
  removeProfile(id) { const d = load(); d.profiles = d.profiles.filter(p => p.id !== id); if (d.current === id) d.current = null; save(); },
  update(fn) { const p = this.current(); if (p) { fn(p); save(); } return p; },
  // stats for a race = vehicle base + upgrades + one-race workshop bonus, each clamped 0..1
  statsFor(p, vehicle, withBonus = true) {
    const out = {};
    for (const s of STATS) {
      let v = (vehicle.base?.[s] ?? 0.5) + (p.upgrades[vehicle.id]?.[s] || 0) * UPGRADE_STEP;
      if (withBonus && p.bonus && p.bonus.stat === s) v += p.bonus.amount;
      out[s] = Math.max(0, Math.min(1, v));
    }
    return out;
  },
  buyUpgrade(vehicleId, stat) {
    const p = this.current(); if (!p) return false;
    const lvl = p.upgrades[vehicleId][stat]; const cost = upgradeCost(lvl);
    if (lvl >= MAX_UPGRADE || p.money < cost) return false;
    p.money -= cost; p.upgrades[vehicleId][stat] = lvl + 1; save(); return true;
  },
  recordTrick(name) { if (!name) return; const p = this.current(); if (p) { p.tricks[name] = (p.tricks[name] || 0) + 1; save(); } },
  setYear(id, year) { const p = load().profiles.find(x => x.id === id); if (p) { p.year = clampInt(year, 2, 6, 4); save(); } },
  recordAnswer(topic, right) {
    this.update(p => { const t = p.topics[topic] || (p.topics[topic] = { right: 0, total: 0 }); t.total++; if (right) t.right++; });
  },
  // returns { newBest, prevBest, medalImproved }
  recordResult(trackId, mode, r) {
    const out = { newBest: false, prevBest: null, medalImproved: false };
    this.update(p => {
      const b = p.best[trackId] || (p.best[trackId] = {});
      const key = mode === 'timetrial' ? 'ttMs' : 'raceMs';
      out.prevBest = b[key] ?? null;
      if (r.timeMs > 0 && (b[key] == null || r.timeMs < b[key])) { b[key] = r.timeMs; out.newBest = true; }
      if (r.medal && (b.medal || 0) < r.medal) { b.medal = r.medal; out.medalImproved = true; }
      if ((r.trickPoints || 0) > (b.tricks || 0)) b.tricks = r.trickPoints;
      p.money += r.prize || 0; p.races++; p.bonus = null;
    });
    return out;
  },
};
