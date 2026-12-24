// Pin Drop: the game. Flights of five pins, scoring in kilometres, stars, stamps and personal bests.
import { Globe, kmBetween, EARTH_KM } from './globe.js';
import { PACKS } from './places.js';
import { sfx, setSound } from './audio.js';

const $ = (id) => document.getElementById(id);
const fmt = (n) => Math.round(n).toLocaleString('en-GB');
const PINS = 5;

// ---------- tuning ----------
// scale: how big the pack's world is. Star and stamp targets are multiplied by it.
const SCALE = { uk: 0.2, europe: 0.45 };
const scaleOf = (packId) => SCALE[packId] || 1;
const STAR_KM = [8000, 3500, 1250];   // total for five pins: 1, 2, 3 stars (times scale)
const STAMP_KM = 300;                 // a place is stamped at or under this (times scale)
const RATINGS = [[0, 'Bullseye!'], [100, 'So close!'], [300, 'Close!'], [1000, 'Not far'], [Infinity, 'Long way off']];
// Extra circles for places that one circle fits badly. A pin inside any circle is 0 km out.
const EXTRA = {
  england: [[51.2, -1.0, 110], [54.3, -2.0, 90], [50.7, -3.8, 70], [52.4, 0.6, 80]], scotland: [[57.5, -4.0, 100], [55.6, -3.5, 70]], wales: [[51.8, -3.6, 50], [53.0, -3.7, 45]],
  'europe-continent': [[42, 5, 1100], [60, 20, 1100], [55, 40, 1100]], asia: [[60, 100, 2200], [25, 80, 1500], [33, 50, 1300], [10, 110, 1500]], africa: [[20, 8, 1900], [-17, 25, 1800]],
  'north-america': [[60, -110, 2000], [28, -100, 1300]], 'south-america': [[-35, -65, 1500], [0, -65, 1500]], oceania: [[-40, 172, 600], [-6, 145, 700]], antarctica: [[-80, 90, 1500], [-80, -90, 1500], [-80, 180, 1500]],
  'pacific-ocean': [[30, -160, 3000], [-30, -130, 3000], [15, 160, 2500]], 'atlantic-ocean': [[-25, -15, 2000], [42, -40, 1500], [-45, -25, 1500]], 'indian-ocean': [[-5, 70, 2000]], 'arctic-ocean': [[84, 0, 900]],
  'southern-ocean': [[-62, 0, 2000], [-62, 180, 2000], [-62, -90, 2000]],
  andes: [[-33, -70, 500], [0, -78, 400], [-23, -68, 500]], 'rocky-mountains': [[39, -106, 450], [51, -116, 450]], 'lake-baikal': [[55.3, 109.3, 90], [51.9, 104.8, 70]], canada: [[55, -75, 800], [60, -125, 800]], usa: [[38, -82, 600], [40, -115, 600]],
  'mediterranean-sea': [[38, 5, 450], [34, 28, 450]], 'amazon-rainforest': [[-8, -70, 500]], 'great-barrier-reef': [[-14, 144.5, 200], [-21, 151, 250]],
};

// ---------- saved progress (on this device only) ----------
const KEY = 'pindrop.v1';
const today = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
let save = { name: '', year: 0, sound: true, packs: {}, places: {}, daily: { day: '', best: null, stars: 0 }, streak: { last: '', n: 0 } };
try { const raw = localStorage.getItem(KEY); if (raw) save = Object.assign(save, JSON.parse(raw)); } catch (e) { /* play without saving */ }
const store = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch (e) { /* ignore */ } };
const ALL = PACKS.flatMap((p) => p.places.map((x) => ({ ...x, pack: p.id })));
const totalStars = () => Object.values(save.packs).reduce((a, p) => a + (p.stars || 0), 0);
const isStamped = (pl) => save.places[pl.id] != null && save.places[pl.id] <= STAMP_KM * scaleOf(pl.pack);
const stampsIn = (pack) => pack.places.filter((x) => isStamped({ ...x, pack: pack.id })).length;
const starsFor = (km, packId) => { const s = scaleOf(packId); return km <= STAR_KM[2] * s ? 3 : km <= STAR_KM[1] * s ? 2 : km <= STAR_KM[0] * s ? 1 : 0; };

// ---------- scoring ----------
export function scorePin(place, g) {
  if (place.line === 'lat') { const target = { lat: place.value, lon: g.lon, r: 0 }; return { km: Math.abs(g.lat - place.value) * (Math.PI / 180) * EARTH_KM, target, line: place }; }
  if (place.line === 'lon') { const target = { lat: g.lat, lon: place.value, r: 0 }; return { km: kmBetween(g, target), target, line: place }; }
  const zones = [{ lat: place.lat, lon: place.lon, r: place.r || 0 }, ...(EXTRA[place.id] || []).map(([lat, lon, r]) => ({ lat, lon, r }))];
  let best = Infinity, near = zones[0]; for (const z of zones) { const d = Math.max(0, kmBetween(g, z) - z.r); if (d < best) { best = d; near = z; } }
  return { km: best, target: near, zones, main: zones[0] };
}
const ratingFor = (km, packId) => RATINGS.find(([lim]) => km <= lim * scaleOf(packId))[1];

// ---------- picking places ----------
function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function pickPlaces(pack, rand) { const pool = pack.places.map((x) => ({ x, w: rand() + (rand === Math.random && !isStamped({ ...x, pack: pack.id }) ? 0.6 : 0) })); pool.sort((a, b) => b.w - a.w); return pool.slice(0, PINS).map((p) => ({ ...p.x, pack: pack.id })); }
const packsForYear = () => { const y = save.year || 3; const mine = PACKS.filter((p) => p.years.includes(y)); return mine.length ? mine : PACKS; };
function dailyFlight() { const day = today(); const seed = [...day].reduce((a, c) => (a * 31 + c.charCodeAt(0)) | 0, 7); const r = rng(seed + (save.year || 3) * 1000); const mine = packsForYear(); const pack = mine[Math.floor(r() * mine.length)]; return { pack, places: pickPlaces(pack, r), daily: true }; }

// ---------- screens ----------
const globe = new Globe($('gl'));
const screens = ['loading', 'home', 'play', 'done'];
function show(id) { for (const s of screens) $(s).classList.toggle('show', s === id); document.body.dataset.screen = id; }
const starSvg = '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M12 2.500l2.900 6.100 6.600.9-4.800 4.600 1.200 6.600L12 17.500l-5.900 3.200 1.200-6.600L2.500 9.500l6.600-.9z"/></svg>';
const starRow = (n) => [0, 1, 2].map((i) => `<i class="${i < n ? 'on' : ''}">${starSvg}</i>`).join('');
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function goHome() {
  if (save.daily.day !== today()) save.daily = { day: today(), best: null, stars: 0 };
  const d = dailyFlight();
  $('whoName').textContent = save.name || 'Explorer'; $('av').textContent = (save.name || 'E')[0].toUpperCase();
  const streakLive = save.streak.last === today() || save.streak.last === yesterday(); $('streak').textContent = streakLive ? save.streak.n : 0; $('stars').textContent = totalStars();
  $('dailyName').textContent = d.pack.name; $('dailyBest').textContent = save.daily.best == null ? 'Not flown yet' : fmt(save.daily.best) + ' km';
  $('stampCount').textContent = ALL.filter(isStamped).length + ' of ' + ALL.length;
  const order = [...packsForYear(), ...PACKS.filter((p) => !packsForYear().includes(p))].slice(0, 3);
  $('quick').innerHTML = order.map((p) => { const rec = save.packs[p.id]; return `<button class="pk" data-pack="${p.id}"><span class="st">${starRow(rec ? rec.stars : 0)}</span><b>${esc(p.name)}</b><small>${rec && rec.best != null ? 'Best ' + fmt(rec.best) + ' km' : 'New'}</small></button>`; }).join('');
  globe.clearMarks(); hideLabels(); globe.setDots(ALL.filter((x) => !x.line && isStamped(x))); globe.interactive = true; globe.autoSpin = !globe.touchedHome; globe.setOffset(0.13); globe.setView({ dist: globe.homeDist() }, 700);
  show('home'); setTab('globe');
}
const yesterday = () => { const d = new Date(Date.now() - 864e5); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
function setTab(t) { document.querySelectorAll('.tabs button').forEach((b) => b.classList.toggle('on', b.dataset.tab === t)); if (t === 'flights') openFlights(); else if (t === 'bests') openBests(); else $('sheet').classList.remove('show'); }
function openSheet(title, html) { $('sheetTitle').textContent = title; $('sheetBody').innerHTML = html; $('sheet').classList.add('show'); $('sheetBody').scrollTop = 0; }
function openFlights() { const y = save.year || 3; const mine = packsForYear();
  const row = (p) => { const rec = save.packs[p.id]; return `<button class="flight" data-pack="${p.id}"><span><b>${esc(p.name)}</b><small>${esc(p.blurb)}</small><em>${rec && rec.best != null ? 'Best ' + fmt(rec.best) + ' km' : 'Not flown yet'} · ${stampsIn(p)} of ${p.places.length} stamped</em></span><span class="st">${starRow(rec ? rec.stars : 0)}</span></button>`; };
  const rest = PACKS.filter((p) => !mine.includes(p));
  openSheet('Flights', `<h3>For Year ${y}</h3>${mine.map(row).join('')}${rest.length ? '<h3>More to explore</h3>' + rest.map(row).join('') : ''}`); }
function openBests() { const near = ALL.filter((x) => save.places[x.id] != null).sort((a, b) => save.places[a.id] / scaleOf(a.pack) - save.places[b.id] / scaleOf(b.pack)).slice(0, 12);
  const packs = PACKS.filter((p) => save.packs[p.id] && save.packs[p.id].best != null);
  openSheet('Personal bests', `<div class="totals"><div><b>${totalStars()}</b><small>stars of ${PACKS.length * 3}</small></div><div><b>${ALL.filter(isStamped).length}</b><small>places stamped of ${ALL.length}</small></div><div><b>${save.streak.n || 0}</b><small>days in a row</small></div></div>
  <h3>Best flights</h3>${packs.length ? packs.map((p) => `<div class="line"><span>${esc(p.name)}</span><span class="st">${starRow(save.packs[p.id].stars)}</span><b>${fmt(save.packs[p.id].best)} km</b></div>`).join('') : '<p class="empty">Fly a flight to set your first best.</p>'}
  <h3>Nearest pins</h3>${near.length ? near.map((x) => `<div class="line"><span>${esc(x.name)}</span><b>${save.places[x.id] < 1 ? 'Bullseye' : fmt(save.places[x.id]) + ' km'}</b></div>`).join('') : '<p class="empty">Your nearest pins will show here.</p>'}`); }

// ---------- labels pinned to the globe ----------
let labels = [], kmLabel = null;
function addLabel(cls, text, lat, lon, lift, below) { const el = document.createElement('div'); el.className = 'lbl ' + cls; el.textContent = text; $('labels').appendChild(el); labels.push({ el, lat, lon, lift, below }); return el; }
function hideLabels() { $('labels').innerHTML = ''; labels = []; }
globe.onFrame = () => { for (const l of labels) { const p = globe.project(l.lat, l.lon, 0); const up = l.below ? 0 : l.lift * globe.h; l.el.style.transform = `translate(${p.x.toFixed(1)}px,${(p.y - up).toFixed(1)}px) translate(-50%,${l.below ? '0.7rem' : '-100%'})`; l.el.style.opacity = p.front ? 1 : 0; } };

// ---------- confetti ----------
const fx = document.createElement('canvas'); fx.id = 'fx'; document.body.appendChild(fx); let bits = [], fxOn = false;
function confetti(n) { const w = fx.width = innerWidth, h = fx.height = innerHeight; const cols = ['#ffc21f', '#ff5a36', '#9be6f2', '#ffffff', '#4cc48d'];
  for (let i = 0; i < n; i++) bits.push({ x: w / 2 + (Math.random() - 0.5) * w * 0.5, y: h * 0.42, vx: (Math.random() - 0.5) * 9, vy: -6 - Math.random() * 9, r: 4 + Math.random() * 5, a: Math.random() * 6, va: (Math.random() - 0.5) * 0.4, c: cols[i % cols.length], life: 1 });
  if (!fxOn) { fxOn = true; requestAnimationFrame(fxStep); } }
function fxStep() { const x = fx.getContext('2d'); x.clearRect(0, 0, fx.width, fx.height); bits = bits.filter((b) => b.life > 0 && b.y < fx.height + 20);
  for (const b of bits) { b.vy += 0.28; b.vx *= 0.99; b.x += b.vx; b.y += b.vy; b.a += b.va; b.life -= 0.008; x.save(); x.translate(b.x, b.y); x.rotate(b.a); x.globalAlpha = Math.min(1, b.life * 2); x.fillStyle = b.c; x.fillRect(-b.r, -b.r * 0.45, b.r * 2, b.r * 0.9); x.restore(); }
  if (bits.length) requestAnimationFrame(fxStep); else { fxOn = false; x.clearRect(0, 0, fx.width, fx.height); } }

// ---------- a flight ----------
let flight = null;
function startFlight(pack, places, daily) { sfx('start'); globe.setDots(null); flight = { pack, places: places || pickPlaces(pack, Math.random), daily: !!daily, i: 0, total: 0, legs: [] }; $('sheet').classList.remove('show'); show('play'); globe.autoSpin = false; nextPin(); }
function nextPin() { const pl = flight.places[flight.i]; flight.guess = null; flight.state = 'aim';
  $('pips').innerHTML = flight.places.map((_, k) => `<i class="${k < flight.i ? 'd' : k === flight.i ? 'n' : ''}"></i>`).join('') + `<span>Pin ${flight.i + 1} of ${PINS}</span>`;
  $('soFar').textContent = fmt(flight.total) + ' km';
  const text = pl.ask.replace(/^Find\s+/, ''); $('askKick').textContent = 'Find'; const at = $('askText'); at.textContent = text.charAt(0).toUpperCase() + text.slice(1); at.className = text.length > 34 ? 'xs' : text.length > 20 ? 'sm' : text.length > 12 ? 'md' : '';
  $('ask').classList.remove('away'); $('res').classList.remove('show'); $('aim').classList.add('show'); $('btnDrop').disabled = true; $('aimHint').textContent = flight.i === 0 ? 'Spin the globe. Pinch to zoom. Tap to place your pin.' : 'Tap the globe to place your pin.';
  globe.clearMarks(); hideLabels(); globe.interactive = true; globe.pinDrag = true; globe.setOffset(0.02);
  if (flight.i > 0) globe.setView({ dist: Math.max(globe.view.dist, Math.min(globe.homeDist(), 2.6)) }, 600);
}
globe.onTap = (lat, lon) => { if (document.body.dataset.screen === 'home') { globe.touchedHome = true; globe.autoSpin = false; return; } if (!flight || flight.state !== 'aim') return; flight.guess = { lat, lon }; globe.setPin(lat, lon); sfx('place'); if (globe.view.dist > 2.3) { globe.setView({ lat: Math.max(-80, Math.min(80, lat)), lon, dist: Math.max(1.7, globe.view.dist * 0.5) }, 650); $('aimHint').textContent = 'Zoomed in. Drag the pin or tap again to move it.'; $('btnDrop').disabled = false; return; } $('btnDrop').disabled = false; $('aimHint').textContent = 'Happy? Drop it. Or drag the pin to nudge it.'; };
globe.onPinMove = (lat, lon) => { if (flight && flight.state === 'aim') flight.guess = { lat, lon }; };
globe.onMove = () => { if (document.body.dataset.screen === 'home') { globe.touchedHome = true; globe.autoSpin = false; } };

function dropPin() { if (!flight || flight.state !== 'aim' || !flight.guess) return; flight.state = 'reveal'; const pl = flight.places[flight.i], g = flight.guess; const res = scorePin(pl, g); const km = Math.round(res.km);
  globe.interactive = false; globe.pinDrag = false; try { if (navigator.vibrate) navigator.vibrate(km === 0 ? [30, 40, 60] : 25); } catch (e) { /* no buzz */ } $('aim').classList.remove('show'); $('ask').classList.add('away'); sfx('drop'); globe.thump();
  const prev = save.places[pl.id]; const isBest = prev == null || km < prev; if (isBest) save.places[pl.id] = km; const wasStamped = prev != null && prev <= STAMP_KM * scaleOf(pl.pack); const nowStamped = km <= STAMP_KM * scaleOf(pl.pack);
  flight.total += km; flight.legs.push({ name: pl.name, km, stamp: nowStamped && !wasStamped }); store();
  const mark = res.main || res.target; globe.setOffset(0.17);
  const showCard = () => { $('resKm').textContent = fmt(km); if (kmLabel) kmLabel.el.textContent = fmt(km) + ' km'; $('res').classList.add('show'); if (km <= 100 * scaleOf(pl.pack)) confetti(km === 0 ? 90 : 40); sfx(km === 0 ? 'bullseye' : km <= 300 * scaleOf(pl.pack) ? 'good' : 'ok'); };
  const zoneFit = (res.target && res.target.r ? res.target.r : 0) / EARTH_KM * 2.3;
  globe.frame(g, km === 0 && zoneFit ? res.target : mark, 900, () => {
    addLabel('spot', pl.name, mark.lat, mark.lon, 0, true); const pa = globe.project(g.lat, g.lon, 0), pb = globe.project(mark.lat, mark.lon, 0), gap = Math.hypot(pa.x - pb.x, pa.y - pb.y); const mid = globe.midpoint(g, mark); if (gap > 110) addLabel('you', 'Your pin', g.lat, g.lon, 0.115, false); kmLabel = gap > 70 ? { el: addLabel('km', '0 km', mid.lat, mid.lon, 0.03, false), km } : null;
    globe.showResult(g, mark, { zone: res.zones, line: res.line ? pl : null, onProgress: (t) => { $('resKm').textContent = fmt(km * t); if (kmLabel) kmLabel.el.textContent = fmt(km * t) + ' km'; if (Math.random() < 0.3) sfx('tick'); }, onDone: showCard });
  }, zoneFit);
  $('resKm').textContent = '0'; $('resKick').textContent = km === 0 ? 'Right on it' : 'You were';
  const near = km >= 1000 ? Math.round(km / 100) * 100 : Math.round(km / 10) * 10;
  $('resSub').textContent = km === 0 ? (pl.r ? 'Your pin is inside the gold ring.' : 'A perfect pin.') : km < 10 ? 'out. Hardly anything in it.' : `out. About ${fmt(near)} km to the nearest ${km >= 1000 ? '100' : '10'}.`;
  $('medalTitle').textContent = ratingFor(km, pl.pack); $('medal').className = 'medal ' + (km <= 300 * scaleOf(pl.pack) ? 'good' : km <= 1000 * scaleOf(pl.pack) ? 'mid' : 'far');
  $('medalSub').innerHTML = prev == null ? (nowStamped ? 'Stamped in<br>your passport' : 'First try here') : isBest && km < prev ? `New best<br>was ${fmt(prev)} km` : `Your best<br>${fmt(prev)} km`;
  $('factName').textContent = pl.name + (pl.where ? ', ' + pl.where + '.' : '.'); $('factText').textContent = pl.fact || '';
  $('btnNext').textContent = flight.i === PINS - 1 ? 'See how you did' : 'Next pin';
}
function afterPin() { if (!flight || flight.state !== 'reveal') return; flight.i++; if (flight.i < PINS) { sfx('tap'); nextPin(); } else finish(); }
function finish() { const p = flight.pack, total = flight.total, stars = starsFor(total, p.id); const rec = save.packs[p.id] || { best: null, stars: 0, plays: 0 }; const prev = rec.best; const newBest = prev == null || total < prev;
  rec.plays++; if (newBest) rec.best = total; rec.stars = Math.max(rec.stars, stars); save.packs[p.id] = rec;
  if (flight.daily && (save.daily.best == null || total < save.daily.best)) { save.daily.best = total; save.daily.stars = stars; }
  if (save.streak.last !== today()) { save.streak.n = save.streak.last === yesterday() ? save.streak.n + 1 : 1; save.streak.last = today(); }
  store(); flight.state = 'done';
  $('sumKick').textContent = flight.daily ? "Today's flight complete" : 'Flight complete'; $('sumName').textContent = p.name; $('sumStars').innerHTML = starRow(stars); $('sumKm').textContent = fmt(total);
  const s = scaleOf(p.id); const nextStar = stars < 3 ? `Get under ${fmt(STAR_KM[stars] * s)} km for ${stars + 1} star${stars + 1 > 1 ? 's' : ''}.` : 'Three stars. Top flying.';
  $('sumSub').textContent = (prev == null ? 'Your first best for this flight. ' : newBest && total < prev ? `New best. It was ${fmt(prev)} km. ` : `Your best is ${fmt(prev)} km. `) + nextStar;
  $('legs').innerHTML = flight.legs.map((l) => `<li><span>${esc(l.name)}${l.stamp ? ' <em>stamped</em>' : ''}</span><b>${l.km === 0 ? 'Bullseye' : fmt(l.km) + ' km'}</b></li>`).join('');
  globe.clearMarks(); hideLabels(); globe.autoSpin = true; globe.setOffset(0.24); globe.setView({ dist: globe.homeDist() }, 900); show('done'); sfx(stars >= 2 ? 'win' : 'good');
  if (stars === 3) confetti(140); else if (stars === 2) confetti(60);
  [...$('sumStars').children].forEach((el, k) => { el.style.animationDelay = (0.25 + k * 0.22) + 's'; });
}

// ---------- set up and buttons ----------
// The player made on the Classmate home screen, for a first run only: { name, year }, or null. Read only, and treated
// as untrusted text: letters, numbers, spaces, ' and - only, 12 characters at most. "Player" is the default, not a name.
function classmatePlayer() {
  try {
    const p = JSON.parse(localStorage.getItem("classmate.v1")).player;
    if (!p || typeof p !== "object") return null;
    const name = typeof p.name === "string" ? p.name.replace(/[^\p{L}\p{N} '\-]/gu, "").replace(/\s+/g, " ").trim().slice(0, 12).trim() : "";
    const year = [3, 4, 5, 6].includes(p.year) ? p.year : 0;
    const out = { name: name && name !== "Player" ? name : "", year };
    return out.name || out.year ? out : null;
  } catch (e) { return null; }
}
function openSetup(first) { $('setupTitle').textContent = first ? 'Welcome, explorer' : 'Player'; $('nameIn').value = save.name; $('soundIn').checked = save.sound !== false; let y = save.year || 3;
  // First run: start from the Classmate player, so the name and year are not asked for twice. Nothing is saved until "Let's go".
  const cm = first ? classmatePlayer() : null;
  if (cm) { if (!save.name && cm.name) { $('nameIn').value = cm.name; $('setupTitle').textContent = 'Welcome, ' + cm.name; } if (!save.year && cm.year) y = cm.year; }
  $('cmHomeSetup').hidden = !first;
  const draw = () => { $('years').innerHTML = [3, 4, 5, 6].map((n) => `<button class="${n === y ? 'on' : ''}" data-y="${n}">Year ${n}</button>`).join(''); }; draw();
  $('years').onclick = (e) => { const b = e.target.closest('button'); if (b) { y = +b.dataset.y; draw(); } };
  $('setupGo').textContent = first ? "Let's go" : 'Save';
  $('setupGo').onclick = () => { save.name = $('nameIn').value.trim().slice(0, 12) || 'Explorer'; save.year = y; save.sound = $('soundIn').checked; setSound(save.sound); store(); $('setup').classList.remove('show'); sfx('tap'); goHome(); };
  $('setup').classList.add('show'); }
document.addEventListener('click', (e) => { const pk = e.target.closest('[data-pack]'); if (pk) { const p = PACKS.find((x) => x.id === pk.dataset.pack); if (p) startFlight(p); return; } const tab = e.target.closest('.tabs button'); if (tab) { sfx('tap'); setTab(tab.dataset.tab); } });
$('sheetClose').onclick = () => setTab('globe');
$('btnDaily').onclick = () => { const d = dailyFlight(); startFlight(d.pack, d.places, true); };
$('btnWho').onclick = () => openSetup(false);
$('btnDrop').onclick = dropPin; $('btnNext').onclick = afterPin;
$('btnHome').onclick = () => { sfx('tap'); goHome(); }; $('btnAgain').onclick = () => startFlight(flight.pack);
$('btnQuit').onclick = () => $('confirm').classList.add('show'); $('cNo').onclick = () => $('confirm').classList.remove('show'); $('cYes').onclick = () => { $('confirm').classList.remove('show'); flight = null; goHome(); };
$('zin').onclick = () => globe.zoomBy(0.72); $('zout').onclick = () => globe.zoomBy(1.4);
addEventListener('keydown', (e) => { if (e.key === 'Enter' && document.body.dataset.screen === 'play') { if (flight && flight.state === 'aim') dropPin(); else if ($('res').classList.contains('show')) afterPin(); } });

setSound(save.sound !== false);
globe.view.dist = globe.homeDist(); globe.setOffset(0.13);
globe.ready.then(() => { if (!save.name || !save.year) { show('home'); goHome(); openSetup(true); } else goHome(); }).catch((err) => { $('loadmsg').textContent = 'The globe could not load. Check your connection and try again.'; console.error(err); });
// Back to Classmate: when the player came from the Classmate home screen, go back to it rather than forward,
// so the back gesture on the home screen closes the app and does not re-open this game.
let cmGoing = false;
addEventListener("pageshow", () => { cmGoing = false; });
document.addEventListener("click", (e) => {
  const a = e.target && e.target.closest ? e.target.closest(".cmhome") : null;
  if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey) return;
  let via = false;
  try { via = sessionStorage.getItem("classmate.via") === "1" && document.referrer.replace(/(index\.html)?([?#].*)?$/, "") === new URL("../", location.href).href; } catch (x) {}
  if (!via || history.length < 2) return; // a plain link
  e.preventDefault();
  if (cmGoing) return; // a second tap while the first is still on its way
  cmGoing = true;
  // Go back; only if nothing at all has happened after a good while, go forward instead. The wait is long and is
  // called off as soon as this page starts to leave, so a slow phone never does both.
  let left = false;
  const gone = () => { left = true; };
  addEventListener("pagehide", gone, { once: true });
  addEventListener("beforeunload", gone, { once: true });
  document.addEventListener("visibilitychange", gone, { once: true });
  history.back();
  setTimeout(() => { cmGoing = false; if (!left) location.replace(a.href); }, 1500);
});
if ('serviceWorker' in navigator && location.protocol === 'https:' && !/claude/.test(location.hostname)) navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).catch(() => {});
window.PD = { globe, get flight() { return flight; }, get save() { return save; }, scorePin, PACKS, startFlight, dropPin, afterPin };
