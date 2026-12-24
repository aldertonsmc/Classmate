// Glad 2 Win: saved data (profiles, progress, settings). Never throws when storage is blocked.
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
    owned: Array.isArray(p.owned) ? p.owned.filter(x => typeof x === 'string').slice(0, 80) : [],        // shop items bought (ids from SHOP)
    style: Object.assign({ kit: '', helmet: '', plate: 'plate-std', wheel: 'wheel-std', flame: 'flame-std' }, p.style && typeof p.style === 'object' ? p.style : {}),
    tier: {}, ghosts: p.ghosts && typeof p.ghosts === 'object' ? p.ghosts : {}, wins: +p.wins || 0,
  };
  for (const k in d.best) { const g = d.best[k] && d.best[k].ghost; if (g && g.x) { if (!d.ghosts[k]) d.ghosts[k] = g; delete d.best[k].ghost; } }   // older saves kept the ghost with the time
  for (const v of ['mx', 'bmx', 'scooter']) d.tier[v] = clampInt(p.tier?.[v], 0, 3, 0);
  for (const v of ['mx', 'bmx', 'scooter']) {
    d.upgrades[v] = {};
    for (const s of STATS) d.upgrades[v][s] = clampInt(p.upgrades?.[v]?.[s], 0, MAX_UPGRADE, 0);
  }
  return d;
}
// ---- things to buy. Colour sets only: the game recolours main / accent / dark / helmet (and rim, flame when it supports them).
export const TIER_STEP = 0.04;
export const TIER_COST = [900, 2200, 4500];
export const TIERS = {
  mx: ['Stock 125', 'Club Racer 250', 'Pro 350', 'Factory 450'],
  bmx: ['Street', 'Park Pro', 'Dirt Comp', 'Signature Ti'],
  scooter: ['Stock deck', 'Park deck', 'Pro forged', 'Signature'],
};
export const SHOP = [
  { id: 'kit-reef', type: 'kit', name: 'Reef', cost: 350, c: { main: '#19b5a5', accent: '#ffc83d', dark: '#0d2b3a' } },
  { id: 'kit-bushfire', type: 'kit', name: 'Bushfire', cost: 450, c: { main: '#e8312a', accent: '#ffc83d', dark: '#2a0d0a' } },
  { id: 'kit-nightrun', type: 'kit', name: 'Night run', cost: 600, c: { main: '#15181d', accent: '#7ed321', dark: '#0b0d10' } },
  { id: 'kit-opal', type: 'kit', name: 'Opal', cost: 800, c: { main: '#8e5bff', accent: '#3dd9ff', dark: '#1b1440' } },
  { id: 'kit-wattle', type: 'kit', name: 'Wattle', cost: 1000, c: { main: '#0b6b3a', accent: '#ffc83d', dark: '#06301b' } },
  { id: 'kit-factory', type: 'kit', name: 'Factory', cost: 1500, c: { main: '#ffffff', accent: '#ff7a3d', dark: '#15181d' } },
  { id: 'hel-chrome', type: 'helmet', name: 'Chrome', cost: 400, c: { helmet: '#cfd6de' } },
  { id: 'hel-gold', type: 'helmet', name: 'Gold flake', cost: 700, c: { helmet: '#e0a92e' } },
  { id: 'hel-shark', type: 'helmet', name: 'Shark', cost: 500, c: { helmet: '#3a6ea5' } },
  { id: 'hel-lava', type: 'helmet', name: 'Lava', cost: 600, c: { helmet: '#ff3d1f' } },
  { id: 'hel-stealth', type: 'helmet', name: 'Stealth', cost: 900, c: { helmet: '#22262d' } },
  { id: 'plate-std', type: 'plate', name: 'Club', cost: 0 },
  { id: 'plate-pro', type: 'plate', name: 'Pro black', cost: 300 },
  { id: 'plate-champ', type: 'plate', name: 'Red champ', cost: 650 },
  { id: 'plate-gold', type: 'plate', name: 'Gold number', cost: 1200 },
  { id: 'wheel-std', type: 'wheel', name: 'Alloy', cost: 0, c: { rim: '#cfd6de' } },
  { id: 'wheel-black', type: 'wheel', name: 'Black', cost: 250, c: { rim: '#15181d' } },
  { id: 'wheel-gold', type: 'wheel', name: 'Gold', cost: 500, c: { rim: '#e0a92e' } },
  { id: 'wheel-blue', type: 'wheel', name: 'Electric', cost: 500, c: { rim: '#2f7bff' } },
  { id: 'wheel-lime', type: 'wheel', name: 'Lime', cost: 500, c: { rim: '#7ed321' } },
  { id: 'flame-std', type: 'flame', name: 'Orange', cost: 0, c: { flame: '#ff7a3d' } },
  { id: 'flame-blue', type: 'flame', name: 'Blue burn', cost: 400, c: { flame: '#3dd9ff' } },
  { id: 'flame-green', type: 'flame', name: 'Toxic', cost: 550, c: { flame: '#7ed321' } },
  { id: 'flame-purple', type: 'flame', name: 'Plasma', cost: 750, c: { flame: '#b56bff' } },
  { id: 'flame-pink', type: 'flame', name: 'Hot pink', cost: 750, c: { flame: '#ff4fa3' } },
];
export const shopItem = id => SHOP.find(x => x.id === id) || null;
const GHOST_CAP = 6;   // ghosts kept per rider (about 10 KB each); the oldest goes first
// a ghost as the game records it, trimmed for storage: whole numbers only, at most 3 minutes
function packGhost(g) {
  const n = Math.min(1800, g.x.length), cut = a => Array.isArray(a) ? a.slice(0, n).map(v => Math.round(v)) : [];
  return { v: 1, hz: g.hz || 10, vehicle: g.vehicle, trackId: g.trackId, laps: g.laps, timeMs: Math.round(g.timeMs), x: cut(g.x), y: cut(g.y), a: cut(g.a), at: Date.now() };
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
      let v = (vehicle.base?.[s] ?? 0.5) + (p.upgrades[vehicle.id]?.[s] || 0) * UPGRADE_STEP + (p.tier?.[vehicle.id] || 0) * TIER_STEP;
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
  // ---- shop
  owns(p, id) { const it = shopItem(id); return !!it && (it.cost === 0 || p.owned.includes(id)); },
  buyItem(id) { const p = this.current(), it = shopItem(id); if (!p || !it || this.owns(p, id) || p.money < it.cost) return false; p.money -= it.cost; p.owned.push(id); this.wear(id); return true; },
  wear(id) { const p = this.current(), it = shopItem(id); if (!p || !it || !this.owns(p, id)) return false;
    p.style[it.type] = id; if (it.type === 'kit') Object.assign(p.colours, it.c); if (it.type === 'helmet') p.colours.helmet = it.c.helmet; save(); return true; },
  // the colours the game is given: the rider's own plus rim and flame from what they wear
  coloursFor(p) { return { ...p.colours, rim: shopItem(p.style.wheel)?.c?.rim || '#cfd6de', flame: shopItem(p.style.flame)?.c?.flame || '#ff7a3d' }; },
  buyTier(vehicleId) { const p = this.current(); if (!p) return false; const t = p.tier[vehicleId], cost = TIER_COST[t]; if (t >= 3 || p.money < cost) return false; p.money -= cost; p.tier[vehicleId] = t + 1; save(); return true; },
  // ---- ghosts: each rider's best run per track, for family races
  ghostOf(p, trackId) { const g = p && p.ghosts[trackId]; return g && g.x && g.x.length > 4 ? g : null; },
  saveGhost(trackId, g) { const p = this.current(); if (!p || !g || !Array.isArray(g.x) || g.x.length < 5) return false;
    const old = p.ghosts[trackId]; if (old && old.timeMs <= g.timeMs) return false;
    p.ghosts[trackId] = packGhost(g);
    const ids = Object.keys(p.ghosts).sort((a, b) => (p.ghosts[a].at || 0) - (p.ghosts[b].at || 0));
    while (ids.length > GHOST_CAP) delete p.ghosts[ids.shift()];
    save(); if (!canPersist) { const ks = Object.keys(p.ghosts).filter(k => k !== trackId); if (ks.length) { delete p.ghosts[ks[0]]; save(); } }   // storage full: drop one and try once more
    return true; },
  bestTime(p, trackId) { const b = p.best[trackId]; if (!b) return null; const v = [b.raceMs, b.ttMs, p.ghosts[trackId]?.timeMs].filter(x => x > 0); return v.length ? Math.min(...v) : null; },
  addWin(id) { const p = load().profiles.find(x => x.id === id); if (p) { p.wins++; save(); } },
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
