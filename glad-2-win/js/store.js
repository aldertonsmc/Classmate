// Glad 2 Win: saved data (profiles, progress, settings). Never throws when storage is blocked.
const KEY = 'reddirtrush.v1';
const blank = () => ({ v: 1, profiles: [], current: null, crew: { v: 2, names: [], years: [], ages: [] }, settings: { mute: false, quality: 'auto', music: 0.5, sfx: 0.85, ghost: true } });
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
        mem.crew = fixCrew(d.crew);
        mem.profiles = mem.profiles.filter(p => p && p.id).map(fixProfile);
        if (mem.crew.heal) { for (const p of mem.profiles) { const c = crewDef(p.crew); if (c && p.age === 5) { p.age = 0; if (p.year === 2) p.year = c.year; } } delete mem.crew.heal; }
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

// ---- the crew: four built-in characters. First names only (agreed for the public game); a name typed on the device wins.
// build: 1 sturdy .. 0 wiry; hair: [colour, style]; freckles 0..2. Scale by age: 0.78 (5), 0.8 (6), 0.83 (7), 0.86 (8), 0.9 (9), 0.93 (10), 1.0 (11+).
// Kit colours and numbers match the painted portraits (models/manifest.json `crew`).
export const CREW = [
  { id: 'c1', name: 'Jasper', age: 11, year: 6, number: '11', vehicle: 'mx', build: 1, hair: ['#b08a55', 'fringe'], skin: '#f3cfb3', freckles: 1, smile: 'warm', colours: { main: '#ff6a14', accent: '#f4f5f7', dark: '#14203f', helmet: '#ff6a14' } },
  { id: 'c2', name: 'Grayson', age: 8, year: 3, number: '8', vehicle: 'bmx', build: 0, hair: ['#e8cf8a', 'short'], skin: '#f6d6bd', freckles: 2, smile: 'grin', ears: 1, colours: { main: '#0a9aa2', accent: '#f4f5f7', dark: '#0d3a44', helmet: '#f4f5f7' } },
  { id: 'c3', name: 'Cooper', age: 8, year: 3, number: '10', vehicle: 'bmx', build: 0.4, hair: ['#d9b872', 'fringe'], skin: '#eec7a6', freckles: 0, smile: 'warm', colours: { main: '#f2f3f5', accent: '#16234d', dark: '#16234d', helmet: '#f2f3f5' } },
  { id: 'c4', name: 'Lucas', age: 5, year: 2, number: '4', vehicle: 'scooter', build: 0.3, hair: ['#3a2a20', 'short'], skin: '#eec7a6', freckles: 0, smile: 'grin', colours: { main: '#9be11b', accent: '#111315', dark: '#111315', helmet: '#111315' } },
];
export const crewDef = id => CREW.find(c => c.id === id) || null;
export const scaleForAge = age => (age <= 5 ? 0.78 : age <= 6 ? 0.8 : age <= 7 ? 0.83 : age <= 8 ? 0.86 : age <= 9 ? 0.9 : age <= 10 ? 0.93 : 1);
const cleanName = s => String(s ?? '').replace(/[^\p{L}\p{N} '\-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 12).trim();
function fixCrew(c) {
  const o = { names: [], years: [], ages: [] }; if (!c || typeof c !== 'object') return o;
  for (let i = 0; i < 4; i++) { o.names[i] = cleanName(c.names?.[i]); o.years[i] = +c.years?.[i] ? clampInt(c.years[i], 2, 6, 0) : 0; o.ages[i] = +c.ages?.[i] ? clampInt(c.ages[i], 5, 16, 0) : 0; }   // 0 = not set: the character sheet decides
  // saves from the first release turned "not set" into the lowest value for all four (Year 2, age 5): put those back to "not set", once
  if (!c.v) { if (o.ages.every(a => a === 5)) { o.ages = [0, 0, 0, 0]; o.years = o.years.map(y => (y === 2 ? 0 : y)); o.heal = true; } }
  o.v = 2; return o;
}
function fixProfile(p) {
  const d = {
    crew: crewDef(p.crew) ? p.crew : null, age: +p.age ? clampInt(p.age, 5, 99, 0) : 0,
    quick: p.quick && typeof p.quick === 'object' ? p.quick : {},   // recent accuracy and speed per quick-question kind (see recordQuick)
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
    if (d.profiles.filter(x => !x.crew).length >= (p.crew ? 99 : 4)) return null;   // four made-up riders, plus the four crew
    const np = fixProfile(Object.assign({}, p, { id: 'p' + Date.now().toString(36) + Math.floor(Math.random() * 1e4).toString(36) }));
    d.profiles.push(np); d.current = np.id; save(); return np;
  },
  removeProfile(id) { const d = load(); d.profiles = d.profiles.filter(p => p.id !== id); if (d.current === id) d.current = null; save(); },
  // ---- the crew
  crewInfo() { return load().crew; },
  crewName(id) { const i = CREW.findIndex(c => c.id === id); return i < 0 ? 'Rider' : (load().crew.names[i] || CREW[i].name); },
  crewNamed() { return true; },
  // names, school years and ages from the private link or the card: only what is given is changed
  setCrew({ names, years, ages } = {}) {
    const d = load(), c = d.crew;
    CREW.forEach((def, i) => {
      const n = names && names[i] != null ? cleanName(names[i]) : null, y = years ? clampInt(years[i], 2, 6, 0) : 0, a = ages ? clampInt(ages[i], 5, 16, 0) : 0;
      if (n) c.names[i] = n; if (y) c.years[i] = y; if (a) c.ages[i] = a;
      const p = d.profiles.find(x => x.crew === def.id);
      if (p) { if (n) p.name = n; if (y) p.year = y; if (a) p.age = a; }
    });
    save();
  },
  crewProfile(id) { return load().profiles.find(p => p.crew === id) || null; },
  // what a crew member looks like right now: their saved profile when they have played, the character sheet otherwise
  crewLook(id) {
    const def = crewDef(id), i = CREW.indexOf(def), c = load().crew, p = this.crewProfile(id);
    const age = (p && p.age) || c.ages[i] || def.age;
    return { id, def, profile: p, name: p && !/^Rider [1-4]$/.test(p.name) ? p.name : this.crewName(id), year: p ? p.year : (c.years[i] || def.year), age, scale: scaleForAge(age), number: p ? p.number : def.number,
      vehicle: p ? p.vehicle : def.vehicle, colours: p ? this.coloursFor(p) : { ...def.colours, rim: '#cfd6de', flame: '#ff7a3d' }, style: p ? p.style : {} };
  },
  // choose a crew member: their profile is made the first time (own progress, money and question level), then selected
  pickCrew(id, o = {}) {
    const def = crewDef(id); if (!def) return null; const d = load(); let p = this.crewProfile(id);
    if (!p) { const L = this.crewLook(id); p = fixProfile({ id: 'p' + id + Date.now().toString(36), crew: id, name: L.name, year: L.year, age: L.age, number: L.number, vehicle: def.vehicle, colours: { ...def.colours }, money: 0 }); d.profiles.push(p); }
    if (o.name != null && cleanName(o.name)) { p.name = cleanName(o.name); d.crew.names[CREW.indexOf(def)] = p.name; }
    if (o.year) { p.year = clampInt(o.year, 2, 6, p.year); d.crew.years[CREW.indexOf(def)] = p.year; }
    d.current = p.id; save(); return p;
  },
  scaleOf(p) { if (!p) return 1; if (p.crew) return this.crewLook(p.crew).scale; return p.age ? scaleForAge(p.age) : scaleForAge(p.year + 5); },
  // ---- quick questions: a running picture of each kind (how often right, how fast), newest answers weigh most
  recordQuick(key, right, ms) { this.update(p => { const q = p.quick[key] || (p.quick[key] = { n: 0, acc: 0.6, ms: 2500 }); const k = q.n < 2 ? 0.5 : 0.3; q.acc = +(q.acc * (1 - k) + (right ? 1 : 0) * k).toFixed(3); q.ms = Math.round(q.ms * (1 - k) + Math.min(6000, ms || 6000) * k); q.n++; q.at = Date.now(); }); },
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
  setYear(id, year) { const d = load(), p = d.profiles.find(x => x.id === id); if (p) { p.year = clampInt(year, 2, 6, 4); if (p.crew) d.crew.years[CREW.findIndex(c => c.id === p.crew)] = p.year; save(); } },
  rename(id, name) { const d = load(), p = d.profiles.find(x => x.id === id), n = cleanName(name); if (p && n) { p.name = n; if (p.crew) d.crew.names[CREW.findIndex(c => c.id === p.crew)] = n; save(); } return !!(p && n); },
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
