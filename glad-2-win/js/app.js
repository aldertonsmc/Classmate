// Glad 2 Win: screens and flow around the race.
import { store, CREW, STATS, MAX_UPGRADE, UPGRADE_STEP, upgradeCost, SHOP, shopItem, TIERS, TIER_COST, TIER_STEP } from './store.js';
import { audio, buzz } from './audio.js';
import { createShowcase } from './garage3d.js';
import { makeQuestion, timeLimit, YEARS, quickQuestion, nearMiss } from './questions.js';
import { makePuzzle, BONUS, STAT_LABEL } from './workshop.js';
import { createHud, fmtTime } from './hud.js';

const Q = new URLSearchParams(location.search);
// The private set-up link: ?crew=A,B,C,D (and &years=6,3,3,5 &ages=11,8,8,10). The names go into this device's storage and
// the address is cleaned straight away, so they are not left in the address bar, the history or a shared screenshot.
(function crewLink() {
  const c = Q.get('crew'), y = Q.get('years'), a = Q.get('ages'); if (c == null && y == null && a == null) return;
  try { store.setCrew({ names: c != null ? c.split(',') : null, years: y ? y.split(',').map(Number) : null, ages: a ? a.split(',').map(Number) : null }); } catch (e) {}
  try { const u = new URL(location.href); ['crew', 'years', 'ages'].forEach(k => u.searchParams.delete(k)); const q = u.searchParams.toString().replace(/=(?=&|$)/g, ''); history.replaceState(history.state, '', u.pathname + (q ? '?' + q : '') + u.hash); } catch (e) {}
})();
const $ = (s, r = document) => r.querySelector(s);
const screen = $('#screen'), bg = $('#bg'), canvasHost = () => $('#game');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const wait = ms => new Promise(r => setTimeout(r, Q.has('fast') ? Math.min(ms, 120) : ms));
const PALETTE = ['#ff7a3d', '#e8312a', '#ffc83d', '#7ed321', '#19b5a5', '#2f7bff', '#8e5bff', '#ff4fa3', '#ffffff', '#15181d'];
const MEDAL = ['', 'Bronze', 'Silver', 'Gold'];
const sc = createShowcase();
let readyCb = null;
const ORD = n => ['', 'st', 'nd', 'rd'][n] || 'th';
const IC = {
  back: '<svg viewBox="0 0 24 24"><path d="M14 5l-7 7 7 7"/></svg>',
  snd: '<svg viewBox="0 0 24 24"><path d="M4 9v6h4l5 4V5L8 9z"/><path d="M17 9a4 4 0 0 1 0 6"/></svg>',
  mute: '<svg viewBox="0 0 24 24"><path d="M4 9v6h4l5 4V5L8 9z"/><path d="M17 9l5 6M22 9l-5 6"/></svg>',
};

// ---------- game module: the real one when it loads, otherwise the stub ----------
let G = null, game = null, gameReady = null, hud = null, loadP = 0;
async function loadGame() {
  let mod = null;
  if (!Q.has('stub')) { try { mod = await import('./game.js'); if (!mod.createGame || !mod.TRACKS?.length || !mod.VEHICLES?.length) mod = null; } catch (e) { console.info('game.js not ready, using the stub:', e.message); } }
  if (!mod) mod = await import('./game-stub.js');
  G = mod;
  const prog = p => { loadP = p; const i = $('.load i'); if (i) i.style.width = Math.round(p * 100) + '%'; };
  try { game = await mod.createGame(canvasHost(), { quality: Q.get('quality') || store.settings.quality || 'auto', onProgress: prog }); }
  catch (e) {
    console.warn('createGame failed, using the stub:', e);
    const old = canvasHost(), c = document.createElement('canvas'); c.id = 'game'; old.replaceWith(c);   // a fresh canvas: the old one may hold a WebGL context
    G = await import('./game-stub.js'); game = await G.createGame(c, { onProgress: prog });
  }
  // warm every vehicle now, under the loading bar and behind the title art, so the garage swap is instant later
  if (typeof game.showcase === 'function' && !mod.IS_STUB && !Q.has('nowarm')) for (const v of ['scooter', 'bmx']) { try { await Promise.race([game.showcase({ vehicle: v, plain: true }), new Promise(r => setTimeout(r, 5000))]); } catch (e) {} prog(1); }
  prog(1);
  // touch (hud.js) and keyboard (core's input.js) both call setInput; merge them so neither wipes the other
  const src = { kb: {}, touch: {} };
  const send = () => { const a = src.kb, b = src.touch; game.setInput({ gas: Math.max(a.gas || 0, b.gas || 0), brake: Math.max(a.brake || 0, b.brake || 0),
    lean: Math.max(-1, Math.min(1, (a.lean || 0) + (b.lean || 0))), trick: b.trick || a.trick || null, nitro: !!(a.nitro || b.nitro) }); };
  const via = name => new Proxy(game, { get(t, k) { if (k === 'setInput') return i => { src[name] = Object.assign({}, src[name], i); send(); }; const v = t[k]; return typeof v === 'function' ? v.bind(t) : v; } });
  const kbGame = via('kb');
  hud = createHud($('#hud'), { onRestart: () => restartRace(), onQuit: () => quitRace() });
  hud.attach(via('touch'));
  game.on('finish', e => onFinish(e));
  game.on('countdownReady', () => readyCb && readyCb());
  game.on('hud', e => coachTick(e));
  game.on('takeoff', () => { if (coach) { coach.jump = performance.now(); coach.jumps = (coach.jumps || 0) + 1; } });
  game.on('approach', () => { if (coach) coach.approach = performance.now(); });
  game.on('straight', e => onStraight(e)); game.on('gateOffer', e => onGateOffer(e)); game.on('gatePick', e => hud.gateSelect(e && e.picked)); game.on('gateResult', e => onGateResult(e));
  game.on('tags', t => csTags(t));
  game.on('air', e => { if (coach && e && !e.airborne) coach.jump = 0; });
  try { game.preload?.(); } catch (e) {}
  game.on('trick', e => { if (raceCtx && e.state === 'landed' && e.landed && e.landed !== 'crash' && e.name) store.recordTrick(e.name); });
  if (!G.IS_STUB) { try { const inp = await import('./input.js'); inp.attachKeyboard ? inp.attachKeyboard(kbGame) : stubKeys(kbGame); } catch (e) { stubKeys(kbGame); } } else stubKeys(kbGame);
  const t = $('.tap'); if (t) { t.textContent = 'Tap to start'; t.classList.add('ready'); } $('.load')?.classList.add('done');
  window.__rdr = { game: via('kb'), G, store, go, audio, hud };
  if (current === 'title' && hero('title')) setBg('live');
}
function stubKeys(game) { // simple keyboard when core's input.js is absent
  const k = {}; const send = () => game.setInput({ gas: k.ArrowUp || k.w ? 1 : 0, brake: k.ArrowDown || k.s ? 1 : 0, lean: (k.d || k.ArrowRight ? 1 : 0) - (k.a || k.ArrowLeft ? 1 : 0), nitro: !!k[' '], trick: k.i ? 'up' : k.k ? 'down' : k.j ? 'left' : k.l ? 'right' : null });
  addEventListener('keydown', e => { if (e.target.tagName === 'INPUT') return; k[e.key] = true; send(); }); addEventListener('keyup', e => { k[e.key] = false; send(); });
}

// ---------- screen plumbing ----------
let current = '', state = { mode: 'race', trackId: null, garageVehicle: null, garTab: 'tune', shopCat: 'kit', vs: null };
const screens = {};
const setCur = n => { current = n; document.body.dataset.scr = n; };
function toast(text, at) { document.querySelectorAll('.toast').forEach(x => x.remove()); const d = document.createElement('div'); d.className = 'toast'; d.textContent = text; document.body.appendChild(d); if (at) { const r = at.getBoundingClientRect(); d.style.left = Math.max(120, Math.min(innerWidth - 120, r.left + r.width / 2)) + 'px'; d.style.top = Math.max(8, r.top - 8) + 'px'; d.classList.add('at'); } setTimeout(() => d.remove(), 2200); }
const shake = el => el && el.animate([{ transform: 'translateX(-.45rem)' }, { transform: 'translateX(.45rem)' }, { transform: 'translateX(-.3rem)' }, { transform: 'translateX(.3rem)' }, { transform: 'none' }], { duration: 320 });
function go(name, arg) {
  current = name; screen.className = ''; screen.onclick = null; document.body.dataset.scr = name;
  if (name !== 'gate') audio.music('menu');
  const wipe = $('#wipe'); wipe.classList.remove('go'); void wipe.offsetWidth; wipe.classList.add('go');
  screens[name](arg);
}
// backdrop: 'on' key art, 'dim' blurred art, 'off' the race, 'live' the showcase scene with a text shade, 'livedim' the scene darkened
function setBg(mode, art = 'key') { bg.className = mode === 'on' ? '' : mode; bg.dataset.art = art; document.body.dataset.bg = mode; }
// what this game build understands (the stub says so; the real game is read for the words)
const can = k => { if (!G) return false; if (G.FEATURES && k in G.FEATURES) return !!G.FEATURES[k]; const src = can.src || (can.src = String(G.createGame));
  return { lineup: /lineup/, rivalList: /Array\.isArray\(o\.rivals\)|crewR/, gates: /offerGate/, character: /character/ }[k]?.test(src) || false; };
// the character the game should build for a rider: crew looks (skin, hair, build) and a size for their age; physics is the same for all
const charOf = p => { const L = p.crew ? store.crewLook(p.crew) : null, d = L && L.def; return d ? { id: d.id, scale: L.scale, age: L.age, skin: d.skin, hair: d.hair[0], hairStyle: d.hair[1], freckles: d.freckles, build: d.build } : { id: null, scale: store.scaleOf(p) }; };
const charOfLook = L => ({ id: L.id, scale: L.scale, age: L.age, skin: L.def.skin, hair: L.def.hair[0], hairStyle: L.def.hair[1], freckles: L.def.freckles, build: L.def.build });
let lineupOn = false;
// put the rider's own bike on the hero camera; false when the game has no showcase (then the screens use still art)
function hero(kind, vehicleId) {
  if (!game) return false;
  const p = store.current(); if (lineupOn) { lineupOn = false; sc.off(); }
  return sc.show(game, { ...(p && can('character') ? { character: charOf(p) } : {}), vehicle: vehicleId || p?.vehicle || 'mx', colours: p ? store.coloursFor(p) : { main: '#ff7a3d', accent: '#ffffff', dark: '#15181d', helmet: '#ff7a3d' }, number: p?.number || '2', plain: kind !== 'garage', shift: kind === 'garage' ? -0.46 : kind === 'hub' ? 0.34 : 0.4, radius: kind === 'garage' ? ((vehicleId || p?.vehicle) === 'mx' ? 6.9 : 6.1) : undefined });
}
function topbar(title, back) {
  const p = store.current();
  return `<div class="top">${back ? `<button class="ib" data-act="nav" data-to="${back}" aria-label="Back">${IC.back}</button>` : ''}<h2>${title}</h2><span class="sp"></span>
    ${p ? `<span class="pill who5">${p.crew ? crewArt(store.crewLook(p.crew), { head: true }) : ''}${esc(p.name)}<b>Yr ${p.year}</b></span><span class="pill money">Prize money<b>$${p.money}</b></span>` : ''}
    <button class="ib" data-act="mute" aria-label="Sound">${audio.muted ? IC.mute : IC.snd}</button></div>`;
}
const isDark = c => { const m = /^#?([0-9a-f]{6})$/i.exec(String(c || '')); if (!m) return false; const n = parseInt(m[1], 16); return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) < 110; };
// the plate is the kit's accent with the main colour as its edge; a dark accent takes white numbers, a pale main colour a dark edge line
const plate = (p, cls = '') => { const a = p.colours.accent === p.colours.main ? '#fff' : p.colours.accent === '#15181d' ? '#e9e6df' : p.colours.accent; return `<div class="plate ${cls} ${p.style?.plate || ''}" style="--m:${p.colours.main};--a:${a}${!p.style?.plate && isDark(a) ? ';color:#fff' : ''}">${esc(p.number)}</div>`; };
const lightOr = c => (c === '#15181d' ? '#e9e6df' : c);
const medalCount = p => { const c = [0, 0, 0, 0]; Object.values(p.best).forEach(b => { if (b.medal) c[b.medal]++; }); return c; };
const vehicle = id => G.VEHICLES.find(v => v.id === id) || G.VEHICLES[0];
// tint the studio render towards the chosen main colour (art is teal, hue about 185)
function tint(hex) {
  const n = parseInt(hex.slice(1), 16), r = (n >> 16) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  if (d < 0.08) return `grayscale(1) brightness(${mx > 0.5 ? 1.15 : 0.6})`;
  let h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h = (h * 60 + 360) % 360;
  return `hue-rotate(${Math.round(h - 185)}deg)`;
}

document.addEventListener('click', e => {
  const t = e.target.closest('[data-act]'); if (!t) return;
  audio.unlock();
  const a = t.dataset.act, h = actions[a]; if (!h) return;
  if (a === 'nav') (t.dataset.to === current ? 0 : audio.back()); else if (!t.dataset.quiet) audio.click();
  h(t);
});
const actions = {
  nav: t => go(t.dataset.to),
  mute: t => { audio.toggleMute(); t.innerHTML = audio.muted ? IC.mute : IC.snd; },
};

// "hold for 2 seconds" door to the grown-ups page
// hub on a short screen (a phone on its side): the door sits just above the rider card, right-aligned, so it can never cover the plate
function placeHold() { const b = $('.hubfoot .hold, .hold.above'), card = $('.panel.card'); if (!b || !card) return; const short = innerHeight <= 500; b.classList.toggle('above', short);
  if (short) { const r = card.getBoundingClientRect(); b.style.right = Math.max(6, innerWidth - r.right) + 'px'; b.style.bottom = (innerHeight - r.top + 6) + 'px'; } else { b.style.right = b.style.bottom = ''; } }
addEventListener('resize', () => { if ($('.hubfoot')) placeHold(); });
const holdBtn = () => `<button class="hold" id="hold" aria-label="Grown-ups: hold for 2 seconds"><i></i><span>Grown-ups: hold 2 s</span></button>`;
function wireHold() {
  const b = $('#hold'); if (!b) return; let tm = 0; const ms = Q.has('fast') ? 300 : 2000;
  b.style.setProperty('--ms', ms + 'ms');
  // mouse, pen and touch: the press is captured, so a restyle or a small slip of the pointer does not cancel it; only letting go does
  // Letting go after the full time also opens the door: on a busy device the browser can deliver the release before the timer.
  let t0 = 0; const open = () => { clearTimeout(tm); tm = 0; b.classList.remove('on'); audio.select(); go('grownups'); };
  const start = e => { if (tm) return; e.preventDefault?.(); try { b.setPointerCapture(e.pointerId); } catch (x) {} b.classList.add('on'); t0 = performance.now(); tm = setTimeout(open, ms); };
  const end = () => { if (tm && performance.now() - t0 >= ms) return open(); clearTimeout(tm); tm = 0; b.classList.remove('on'); };
  b.addEventListener('pointerdown', start); b.addEventListener('mousedown', start); b.addEventListener('keydown', e => { if (e.key === ' ' || e.key === 'Enter') start(e); });
  ['pointerup', 'pointercancel', 'mouseup', 'keyup'].forEach(n => b.addEventListener(n, end));
  b.addEventListener('click', e => e.stopPropagation());
}
const CMBACK = `<a class="cmhome cmb" href="../" aria-label="Back to Classmate">${IC.back}<span>Classmate</span></a>`;
const TREAD = `<svg class="tread" viewBox="0 0 600 26" preserveAspectRatio="none" aria-hidden="true"><defs><pattern id="tp" width="22" height="26" patternUnits="userSpaceOnUse"><path d="M2 2l9 6 9-6v5l-9 6-9-6zM2 15l9 6 9-6v5l-9 6-9-6z" fill="currentColor"/></pattern><linearGradient id="tf" x1="0" x2="1"><stop offset="0" stop-color="#fff"/><stop offset=".7" stop-color="#fff" stop-opacity=".7"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient><mask id="tm"><rect width="600" height="26" fill="url(#tf)"/></mask></defs><rect width="600" height="26" fill="url(#tp)" mask="url(#tm)"/></svg>`;
const wordmark = (cls = '') => `<div class="wm ${cls}" role="img" aria-label="Glad 2 Win"><span class="sl"></span><span class="g">Glad</span><span class="two">2</span><span class="w">Win</span>${TREAD}</div>`;
const BADGE = `<div class="badge"><svg viewBox="0 0 24 24"><path d="M12 2l2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 15.6 6.6 18.5l1.2-6L3.3 8.3l6.1-.7z"/></svg><div><small>Season one</small><b>Red Dirt Rush</b><small>Championship</small></div></div>`;

// ---------- title ----------
screens.title = () => {
  setBg(hero('title') ? 'live' : 'on');
  screen.className = 'title';
  screen.innerHTML = `${CMBACK}<div class="logo">${wordmark()}<div class="sub">${BADGE}<span class="tagline">Outback motocross · BMX · scooter</span></div></div>
    <div class="foot"><div><div class="tap ${game ? 'ready' : ''}">${game ? 'Tap to start' : 'Loading'}</div><div class="load ${game ? 'done' : ''}"><i style="width:${loadP * 100}%"></i></div></div><span style="flex:1"></span>
    <button class="ib" data-act="mute" aria-label="Sound">${audio.muted ? IC.mute : IC.snd}</button></div>`;
  screen.onclick = async e => {
    if (e.target.closest('a,[data-act]')) return;
    audio.unlock(); audio.select(); audio.music('menu');
    try { if (matchMedia('(pointer:coarse)').matches && document.documentElement.requestFullscreen) { await document.documentElement.requestFullscreen({ navigationUI: 'hide' }); } } catch (x) {}
    try { window.screen.orientation?.lock?.('landscape').catch(() => {}); } catch (x) {}
    if (!game) await gameReady;
    go(store.current() ? 'hub' : 'profiles');
  };
};

// ---------- profiles ----------
// a little side-on rider in the profile's own colours (frame, trim, helmet, number)
function riderArt(p, o = {}) {
  const c = p.colours, rim = shopItem(p.style?.wheel)?.c?.rim || '#cfd6de', m = c.main, a = lightOr(c.accent === c.main ? '#ffffff' : c.accent), h = c.helmet || m, sc = p.vehicle === 'scooter', bmx = p.vehicle === 'bmx';
  const wheels = sc ? '<circle cx="30" cy="78" r="8"/><circle cx="92" cy="78" r="8"/>' : `<circle cx="28" cy="70" r="${bmx ? 14 : 16}"/><circle cx="94" cy="70" r="${bmx ? 14 : 16}"/>`;
  const frame = sc ? `<path d="M30 76H88L84 40" fill="none" stroke="${m}" stroke-width="6" stroke-linecap="round"/><path d="M78 38h12" stroke="${a}" stroke-width="5" stroke-linecap="round"/>`
    : `<path d="M28 70L48 46H78L94 70M48 46L60 70H28M78 46L60 70" fill="none" stroke="${m}" stroke-width="${bmx ? 5 : 7}" stroke-linejoin="round" stroke-linecap="round"/><path d="M76 36l8 12" stroke="${a}" stroke-width="5" stroke-linecap="round"/>${bmx ? '' : `<path d="M40 42h26l-4 8H44z" fill="${a}"/><path d="M14 58l22-10 6 6-20 8z" fill="${m}"/>`}`;
  return `<svg class="rart" viewBox="0 0 122 92" aria-hidden="true"><ellipse cx="61" cy="88" rx="48" ry="3.500" fill="#0006"/><g fill="none" stroke="#15181d" stroke-width="6">${wheels}</g><g fill="none" stroke="${rim}" stroke-width="${rim === '#cfd6de' ? 1.5 : 2.6}">${wheels}</g>${frame}${o.stand ? '<path d="M50 88l10-22 10 22M44 88h32" fill="none" stroke="#8b939e" stroke-width="3" stroke-linecap="round"/>' : ''}
    ${o.hot ? `<circle class="hot" cx="${o.hot[0]}" cy="${o.hot[1]}" r="${o.hot[2] || 13}"/>` : ''}${o.rider === false ? '</svg>' : ''}`
    + (o.rider === false ? '' : `<path d="M52 ${sc ? 44 : 40}L58 20L74 24L80 ${sc ? 40 : 38}" fill="none" stroke="${m}" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/><path d="M54 ${sc ? 44 : 42}L${sc ? 56 : 60} ${sc ? 72 : 62}" stroke="#15181d" stroke-width="8" stroke-linecap="round"/>
    <circle cx="62" cy="12" r="10.500" fill="${h}" stroke="#0b0d10" stroke-width="1.500"/><path d="M63 9h10v6H65z" fill="#0b0d10"/><path d="M53 10a9.500 9.500 0 0 1 9-8" stroke="${a}" stroke-width="2.500" fill="none"/>
    <rect x="52" y="24" width="15" height="11" rx="2" fill="#fff" transform="rotate(12 60 30)"/><text x="59.500" y="33" text-anchor="middle" font-family="Barlow Condensed" font-weight="800" font-size="9" fill="#15181d" transform="rotate(12 60 30)">${esc(p.number)}</text></svg>`);
}
// ---------- choose your rider: the crew of four, plus "make your own" ----------
// A portrait drawn from the character sheet (hair, freckles, build, smile) in the rider's own kit; younger riders are drawn smaller.
// Painted portraits (art/crew_c1.webp ...) replace the drawing when they are on the server.
const crewImg = {};
function crewArt(L, o = {}) {
  const d = L.def, c = L.colours, m = c.main, a = lightOr(c.accent === m ? '#ffffff' : c.accent), [hc, hs] = d.hair, sk = d.skin, sh = '#0000002e', w = 30 + d.build * 9;
  if (crewImg[L.id] && !o.head) return `<img class="cart" src="${crewImg[L.id]}" alt="" style="--s:${L.scale}">`;
  const fr = d.freckles ? Array.from({ length: d.freckles * 7 }, (_, i) => { const side = i % 2 ? 1 : -1, k = Math.floor(i / 2); return `<circle cx="${60 + side * (5 + (k * 5.3) % 13)}" cy="${63 + ((k * 3.7) % 7) - (k % 3)}" r=".9"/>`; }).join('') + '<circle cx="59" cy="62" r=".8"/><circle cx="62" cy="64" r=".8"/>' : '';
  const hair = hs === 'fringe'
    ? `<path d="M34 58c-5-24 8-39 27-39 20 0 31 14 26 37-3-9-7-14-12-17-8 6-20 9-30 7-6 2-9 6-11 12z" fill="${hc}"/><path d="M45 46c8 2 22 0 31-8M52 24c-6 2-11 7-13 13M70 23c5 2 9 6 11 11" stroke="#fff" stroke-opacity=".22" stroke-width="2" fill="none" stroke-linecap="round"/><path d="M40 30l-4-5M56 20l-1-6M74 23l4-5" stroke="${hc}" stroke-width="4" stroke-linecap="round"/>`
    : `<path d="M35 55c-4-22 8-35 25-35s30 13 25 35c-2-8-5-13-9-16-10 3-22 3-32 0-4 3-7 8-9 16z" fill="${hc}"/><path d="M42 28l3-6 4 5 4-7 4 6 5-7 4 7 5-5 3 6 4-3 1 7" fill="${hc}" stroke="${hc}" stroke-width="2" stroke-linejoin="round"/><path d="M48 30c7-3 17-3 24 0" stroke="#fff" stroke-opacity=".25" stroke-width="2" fill="none" stroke-linecap="round"/>`;
  const mouth = d.smile === 'grin' ? `<path d="M49 72q11 11 22 0z" fill="#7a2f2a"/><path d="M51 72.500h18v2.600q-9 2.500-18 0z" fill="#fff"/>` : `<path d="M50 72q10 7 20 0" fill="none" stroke="#7a2f2a" stroke-width="2.400" stroke-linecap="round"/>`;
  const er = d.ears ? 6.2 : 4.6, face = `<ellipse cx="${60 - 24 - (d.ears ? 2 : 0.500)}" cy="60" rx="${er - 1}" ry="${er + 1}" fill="${sk}"/><ellipse cx="${60 + 24 + (d.ears ? 2 : 0.500)}" cy="60" rx="${er - 1}" ry="${er + 1}" fill="${sk}"/>
    <ellipse cx="60" cy="57" rx="${23 + d.build * 1.5}" ry="26" fill="${sk}"/><path d="M40 66q20 26 40 0q-4 17-20 17t-20-17z" fill="${sh}"/>${hair}
    <g fill="#b9794f" opacity=".7">${fr}</g><ellipse cx="50.500" cy="58" rx="2.700" ry="3.300" fill="#2b2320"/><ellipse cx="69.500" cy="58" rx="2.700" ry="3.300" fill="#2b2320"/><circle cx="51.400" cy="57" r=".9" fill="#fff"/><circle cx="70.400" cy="57" r=".9" fill="#fff"/>
    <path d="M45 51.500q5.500-3 10.500-.6M64.500 50.900q5-2.400 10.500.6" stroke="${hc}" stroke-width="2.200" fill="none" stroke-linecap="round" style="filter:brightness(.7)"/><path d="M59 62.500q-2 4 1.500 4.500" stroke="#0003" stroke-width="1.500" fill="none" stroke-linecap="round"/>${mouth}
    <ellipse cx="44.500" cy="67" rx="4.500" ry="2.600" fill="#ff8a7a" opacity=".28"/><ellipse cx="75.500" cy="67" rx="4.500" ry="2.600" fill="#ff8a7a" opacity=".28"/>`;
  if (o.head) return `<svg class="chead" viewBox="30 14 60 72" aria-hidden="true">${face}</svg>`;
  return `<svg class="cart" viewBox="0 0 120 150" style="--s:${L.scale}" aria-hidden="true"><g>
    <path d="M${60 - w - 12} 150c0-26 8-40 ${w - 2}-44h28c${w - 10} 4 ${w - 2} 18 ${w - 2} 44z" fill="${m}"/><path d="M${60 - w - 12} 150c0-12 2-22 6-30l9 6c-3 7-4 15-4 24zM${60 + w + 12} 150c0-12-2-22-6-30l-9 6c3 7 4 15 4 24z" fill="${a}"/>
    <path d="M44 107q16 13 32 0l4 5q-20 16-40 0z" fill="${c.dark || '#15181d'}"/><rect x="52" y="84" width="16" height="24" rx="6" fill="${sk}"/><path d="M52 96q8 6 16 0v6q-8 6-16 0z" fill="${sh}"/>
    <rect x="${60 - 15}" y="121" width="30" height="22" rx="3" fill="#fff" transform="skewX(-6)" style="transform-origin:60px 132px"/><text x="60" y="139" text-anchor="middle" font-family="Barlow Condensed" font-weight="800" font-style="italic" font-size="20" fill="#15181d">${esc(L.number)}</text>
    <g transform="translate(0 9)">${face}</g></g></svg>`;
}
CREW.forEach(c => { if (Q.has('noart')) return; fetch(`art/crew_${c.id}.webp`, { method: 'HEAD' }).then(r => { if (!r.ok || !/image/.test(r.headers.get('content-type') || '')) return; crewImg[c.id] = `art/crew_${c.id}.webp`; if (current === 'profiles') screens.profiles({ quiet: 1 }); }).catch(() => {}); });
let cs = { sel: null }, cmSeed = null;
// first run only: the player made on the Classmate home screen names whichever character is chosen first, unless a set-up link named the crew
const seedName = () => (!store.profiles().length && !store.crewNamed() && window.ClassmatePlayer && window.ClassmatePlayer.name) || '';
function csTags(tags) {   // the game's own screen positions of the line-up: a name tag floats over each rider
  if (current !== 'profiles' || !lineupOn || !Array.isArray(tags)) return;
  tags.forEach(t => { const el = screen.querySelector(`.cs-tag[data-i="${t.index}"]`); if (!el) return; el.hidden = !t.visible; el.style.transform = `translate(${Math.round(Math.max(40, Math.min(innerWidth - 40, t.x)))}px,${Math.round(Math.max(64, t.y - 6 - innerHeight * 0.15))}px) translate(-50%,-100%)`; });
}
screens.profiles = (arg = {}) => {
  const looks = CREW.map(c => store.crewLook(c.id)), cur = store.current(), mine = store.profiles().filter(p => !p.crew);
  if (!cs.sel || !(CREW.find(c => c.id === cs.sel) || mine.find(p => p.id === cs.sel))) cs.sel = cur ? (cur.crew || cur.id) : 'c1';
  const si = CREW.findIndex(c => c.id === cs.sel);
  // the live line-up behind the cards when the game can stand the crew side by side
  // (painted portraits carry the screen on their own: with all four in, the cards are the show and the 3D line-up stays off unless ?lineup asks)
  let live = false; const painted = !Q.has('lineup') && CREW.every(c => crewImg[c.id]);
  if (painted && lineupOn) { lineupOn = false; sc.off(); }
  if (!painted && game && can('lineup')) { try { if (!lineupOn) { sc.off(); live = sc.show(game, { lineup: looks.map(L => ({ character: charOfLook(L), vehicle: L.vehicle, colours: L.colours, number: L.number, name: L.name })), focus: si, radius: Math.max(10.5, Math.min(16, 25 / (innerWidth / innerHeight))) }); lineupOn = live; } else { live = true; game.setShowcase?.({ focus: si }); } } catch (e) { live = false; lineupOn = false; } }
  setBg(live ? 'live' : 'dim'); screen.className = 'cs' + (live ? ' live' : '');
  const seed = seedName();
  const card = (L, i) => { const p = L.profile, m = p ? medalCount(p) : null, on = cs.sel === L.id;
    return `<div class="cs-c ${on ? 'on' : ''} ${cur && cur.crew === L.id ? 'cur' : ''}" data-act="csSel" data-quiet="1" data-id="${L.id}" role="button" tabindex="0" style="--m:${L.colours.main};--d:${i * 0.07}s">
      <div class="cs-p">${crewArt(L, { head: live })}</div><div class="cs-n">${plate({ number: L.number, colours: L.colours, style: L.style }, 'sm')}<div><b>${esc(on && seed && !p ? seed : L.name)}</b><span>Year ${L.year}</span></div></div>
      <div class="cs-m">${p ? `<i class="dot m3"></i>${m[3]} <i class="dot m2"></i>${m[2]} <i class="dot m1"></i>${m[1]}<em>$${p.money}</em>` : `<em class="new">${esc(vehicle(L.vehicle).name)} · new</em>`}</div></div>`; };
  const own = mine.map(p => `<div class="cs-c own ${cs.sel === p.id ? 'on' : ''}" data-act="csSel" data-quiet="1" data-id="${p.id}" role="button" tabindex="0" style="--m:${p.colours.main}"><div class="cs-p">${riderArt(p)}</div><div class="cs-n">${plate(p, 'sm')}<div><b>${esc(p.name)}</b><span>Year ${p.year}</span></div></div><div class="cs-m"><em>$${p.money}</em></div></div>`).join('');
  const make = mine.length < 4 ? `<button class="cs-c mk" data-act="newRider"><div class="plus">+</div><b>Make your own</b><span>Your name, number and colours</span></button>` : '';
  const L = si >= 0 ? looks[si] : null, P = L ? L.profile : mine.find(p => p.id === cs.sel), nm = L ? (seed && !L.profile ? seed : L.name) : P.name, yr = L ? L.year : P.year;
  screen.innerHTML = `${topbar('Choose your <b>rider</b>', cur ? 'hub' : 'title')}
    ${live ? looks.map((x, i) => `<button class="cs-tag ${i === si ? 'on' : ''}" data-act="csSel" data-quiet="1" data-id="${x.id}" data-i="${i}" style="--m:${x.colours.main}" hidden>${esc(i === si && seed && !x.profile ? seed : x.name)}</button>`).join('') : ''}
    <div class="cs-row ${arg.quiet ? '' : 'in'}">${looks.map(card).join('')}${own}${make}</div>
    <div class="cs-foot"><label class="cs-f"><span class="lab">Name</span><input class="field" id="cs-name" maxlength="12" autocomplete="off" autocapitalize="words" spellcheck="false" value="${esc(nm)}" aria-label="Rider name"></label>
      <div class="cs-f"><span class="lab">School year</span><div class="chips">${YEARS.map(y => `<button class="chip ${y === yr ? 'on' : ''}" data-act="csYear" data-quiet="1" data-v="${y}">${y}</button>`).join('')}</div></div>
      <span style="flex:1"></span>${store.persistent ? '' : '<div class="lab nosave">Saving is off in this browser</div>'}${holdBtn()}
      <button class="btn pri big" data-act="csGo" data-quiet="1">Ride as <em id="cs-as">${esc(nm)}</em></button></div>`;
  wireHold();
  $('#cs-name').oninput = e => { const v = e.target.value.trim(); $('#cs-as').textContent = v || nm; const b = $('.cs-c.on .cs-n b'); if (b && v) b.textContent = v; const t = $('.cs-tag.on'); if (t && v) t.textContent = v; };
  $('#cs-name').onchange = e => { const v = e.target.value.trim(); if (!v) return; if (L) store.setCrew({ names: CREW.map((c, i) => (i === si ? v : null)) }); else store.rename(P.id, v); };
  if (!arg.quiet) $('.cs-c.on')?.scrollIntoView({ inline: 'center', block: 'nearest' });
};
actions.csSel = t => { if (cs.sel === t.dataset.id) return; cs.sel = t.dataset.id; audio.tick(); const x = $('.cs-row').scrollLeft; screens.profiles({ quiet: 1 }); $('.cs-row').scrollLeft = x; audio.whoosh?.(); };
actions.csYear = t => { const y = +t.dataset.v, i = CREW.findIndex(c => c.id === cs.sel); audio.tick();
  if (i >= 0) store.setCrew({ years: CREW.map((c, k) => (k === i ? y : 0)) }); else store.setYear(cs.sel, y);
  const x = $('.cs-row').scrollLeft, nmv = $('#cs-name').value; screens.profiles({ quiet: 1 }); $('.cs-row').scrollLeft = x; $('#cs-name').value = nmv; $('#cs-name').oninput({ target: $('#cs-name') }); };
actions.csGo = () => { const name = $('#cs-name').value.trim(), i = CREW.findIndex(c => c.id === cs.sel);
  if (i >= 0) store.pickCrew(cs.sel, { name: name && name !== store.crewName(cs.sel) ? name : null }); else { if (name) store.rename(cs.sel, name); store.select(cs.sel); }
  audio.select(); buzz(30); lineupOn = false; sc.off(); go('hub'); };
// one tap on the hub swaps to another rider (each has their own progress, money and question level)
actions.swRider = t => { const id = t.dataset.id; if (CREW.find(c => c.id === id)) store.pickCrew(id); else store.select(id); cs.sel = id; audio.select(); sc.off(); go('hub'); };   // a fresh showcase: the new rider's own bike, size and colours
// removing a rider lives on the grown-ups page (behind the hold) and asks twice
actions.rm = t => { if (t.dataset.sure) { store.removeProfile(t.dataset.id); audio.back(); go(store.profiles().length ? 'grownups' : 'profiles'); } else { t.dataset.sure = 1; t.textContent = 'Sure? Tap again to remove ' + t.dataset.n + ' for good'; t.classList.add('sure'); setTimeout(() => { if (t.isConnected) { delete t.dataset.sure; t.textContent = 'Remove rider'; t.classList.remove('sure'); } }, 4000); } };
let draft = null;
actions.newRider = () => { lineupOn = false; sc.off(); draft = { name: '', year: 4, number: String(1 + Math.floor(Math.random() * 98)), main: PALETTE[store.profiles().length % 8], accent: '#ffffff' }; go('editor'); };
screens.editor = () => {
  const d = draft;
  const live = !!game && sc.show(game, { vehicle: 'mx', colours: { main: d.main, accent: d.accent, dark: '#15181d', helmet: d.main }, number: d.number || '7', plain: true, shift: 0.5 });
  setBg(live ? 'live' : 'dim'); screen.classList.toggle('ed-live', live);
  screen.innerHTML = `${topbar('New <b>rider</b>', 'profiles')}<div class="body in">
    <div class="panel form">
      <span class="lab">Name</span><input class="field" id="f-name" maxlength="12" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="Your name" value="${esc(d.name)}">
      <span class="lab">School year</span><div class="chips">${YEARS.map(y => `<button class="chip ${y === d.year ? 'on' : ''}" data-act="dYear" data-v="${y}">${y}</button>`).join('')}</div>
      <span class="lab">Race number</span><input class="field num" id="f-num" maxlength="2" inputmode="numeric" pattern="[0-9]*" value="${esc(d.number)}">
      <span class="lab">Colour</span><div class="chips">${PALETTE.slice(0, 8).map(c => `<button class="sw ${c === d.main ? 'on' : ''}" style="--k:${c}" data-act="dCol" data-v="${c}" aria-label="colour"></button>`).join('')}</div>
    </div>
    <div class="panel side ${live ? 'slim' : ''}"><div id="d-plate"></div><div class="d" id="d-name" style="font-size:2rem"></div><button class="btn pri big" data-act="dSave" data-quiet="1">Let's ride</button></div></div>`;
  const sync = () => { d.name = $('#f-name').value.trim(); d.number = $('#f-num').value.replace(/\D/g, '').slice(0, 2); $('#d-plate').innerHTML = plate({ number: d.number || '?', colours: { main: d.main, accent: d.accent } }); $('#d-name').textContent = d.name || 'Rider'; if (live && d.number) sc.show(game, { vehicle: 'mx', colours: { main: d.main, accent: d.accent, dark: '#15181d', helmet: d.main }, number: d.number, plain: true, shift: 0.5 }); };
  $('#f-name').oninput = sync; $('#f-num').oninput = sync; sync();
};
actions.dYear = t => { draft.name = $('#f-name').value; draft.number = $('#f-num').value; draft.year = +t.dataset.v; screens.editor(); };
actions.dCol = t => { draft.name = $('#f-name').value; draft.number = $('#f-num').value; draft.main = t.dataset.v; screens.editor(); };
actions.dSave = () => {
  const name = $('#f-name').value.trim(), number = $('#f-num').value.replace(/\D/g, '') || '7';
  if (!name) { audio.deny(); const f = $('#f-name'); f.classList.add('bad'); f.placeholder = 'Type your name'; shake(f); toast('Type your name first', f); f.focus(); return; }
  store.addProfile({ name, year: draft.year, number, colours: { main: draft.main, accent: draft.accent, helmet: draft.main, dark: '#15181d' }, money: 0 });
  audio.select(); go('hub');
};

// ---------- hub ----------
screens.hub = () => {
  const p = store.current(); if (!p) return go('profiles');
  const live = hero('hub'); setBg(live ? 'live' : 'on');
  const v = vehicle(p.vehicle), m = medalCount(p), total = G.TRACKS.length, tl = trickList(p), landed = tl.filter(t => t.count).length;
  const sw = [...CREW.map(c => store.crewLook(c.id)).map(L => ({ id: L.id, name: L.name, on: p.crew === L.id, art: crewArt(L, { head: true }), m: L.colours.main })), ...store.profiles().filter(x => !x.crew).map(x => ({ id: x.id, name: x.name, on: x.id === p.id, art: `<i class="ini">${esc(x.name[0] || '?')}</i>`, m: x.colours.main }))];
  screen.innerHTML = `${topbar(CMBACK + wordmark('mini'))}<div class="body">
    <div class="menu in">
      <button class="mi first" data-act="mode" data-v="race"><b>Championship</b><span>Red Dirt Rush · ${m[1] + m[2] + m[3]} of ${total} events medalled</span></button>
      <button class="mi" data-act="mode" data-v="timetrial"><b>Time trial</b><span>Just you and the clock. Beat your best</span></button>
      <button class="mi fam" data-act="nav" data-to="versus"><b>Family race</b><span>${store.profiles().length > 1 ? 'Race another rider, with a fair head start' : 'Add a second rider to race each other'}</span></button>
      <button class="mi" data-act="nav" data-to="garage"><b>Garage</b><span>Bikes, colours, number and upgrades</span></button>
      <button class="mi" data-act="nav" data-to="tricks"><b>Trick book</b><span>${landed} of ${tl.length} tricks landed</span></button>
    </div>
    <div class="panel card ${live ? 'slim' : ''}" style="animation:rise .5s .2s both">${live ? '' : `<div class="veh"><img src="art/${v.id}.webp" alt="" style="filter:${tint(p.colours.main)}"></div>`}
      <div class="row">${plate(p, 'sm')}<div><div class="nm">${esc(p.name)}</div><div class="lab">${esc(v.name)}</div></div><span style="flex:1"></span>
      <div class="medals"><i class="dot m3"></i>${m[3]} <i class="dot m2"></i>${m[2]} <i class="dot m1"></i>${m[1]}</div></div>
      ${p.bonus ? `<div class="tune">Workshop tune ready: +${Math.round(p.bonus.amount * 100)}% ${STAT_LABEL[p.bonus.stat]}</div>` : ''}</div></div><div class="hubfoot"><div class="rsw" role="group" aria-label="Switch rider">${sw.map(x => `<button class="rs ${x.on ? 'on' : ''}" data-act="${x.on ? 'nav' : 'swRider'}" ${x.on ? 'data-to="profiles"' : ''} data-quiet="1" data-id="${x.id}" style="--m:${x.m}" aria-label="${x.on ? 'Riding now: ' : 'Switch to '}${esc(x.name)}">${x.art}<span>${esc(x.name)}</span></button>`).join('')}<button class="rs more" data-act="nav" data-to="profiles" aria-label="All riders">${IC.back}</button></div>${holdBtn()}</div>`;
  wireHold(); placeHold(); $('.panel.card')?.addEventListener('animationend', placeHold, { once: true }); setTimeout(placeHold, 900);   // (the card slides up as it arrives: measure again when it has landed)
};
actions.mode = t => { state.mode = t.dataset.v; state.trackId = null; go('tracks'); };

// ---------- garage ----------
screens.garage = (arg = {}) => {
  const p = store.current(); if (!p) return go('profiles');
  const v = vehicle(state.garageVehicle || p.vehicle); state.garageVehicle = v.id;
  const live = hero('garage', v.id); setBg(live ? 'live' : 'dim'); document.body.dataset.bg = live ? 'garage' : 'dim';
  const chosen = p.vehicle === v.id;
  const stats = STATS.map(s => {
    const base = v.base[s] ?? 0.5, lvl = p.upgrades[v.id][s], up = lvl * UPGRADE_STEP, bo = p.bonus && p.bonus.stat === s ? p.bonus.amount : 0, cost = upgradeCost(lvl);
    return `<div class="stat ${arg.bought === s ? 'bought' : ''}" data-s="${s}"><span class="n">${STAT_LABEL[s]}<small>${'<i class="on"></i>'.repeat(lvl)}${'<i></i>'.repeat(MAX_UPGRADE - lvl)}</small></span><div class="sbar"><i class="bo" style="width:${Math.min(100, (base + up + bo) * 100)}%"></i><i class="up" style="width:${Math.min(100, (base + up) * 100)}%"></i><i style="width:${base * 100}%"></i></div>
      <button class="up-b ${p.money >= cost ? 'can' : ''}" data-act="buy" data-quiet="1" data-s="${s}" ${lvl >= MAX_UPGRADE ? 'disabled' : ''}>${lvl >= MAX_UPGRADE ? 'Maxed' : '+ $' + cost}</button></div>`;
  }).join('');
  const row = (label, key) => `<div class="crow"><span class="lab n">${label}</span><div class="chips">${PALETTE.map(c => `<button class="sw ${p.colours[key] === c ? 'on' : ''}" style="--k:${c}" data-act="col" data-quiet="1" data-k="${key}" data-v="${c}" aria-label="${label} colour"></button>`).join('')}</div></div>`;
  const tab = state.garTab, tier = p.tier[v.id], names = TIERS[v.id] || TIERS.mx, tcost = TIER_COST[tier];
  const tierRow = `<div class="tier ${arg.tiered ? 'bought' : ''}"><div class="tl"><span class="lab">Stage ${tier + 1} of 4</span><b>${esc(names[tier])}</b><div class="tpips">${names.map((n, i) => `<i class="${i <= tier ? 'on' : ''}" title="${esc(n)}"></i>`).join('')}</div></div>
    ${tier >= 3 ? '<span class="lab ok">Top stage</span>' : `<div class="tn"><span class="lab">Next: ${esc(names[tier + 1])}</span><small>+${Math.round(TIER_STEP * 100)}% everything</small></div><button class="up-b ${p.money >= tcost ? 'can' : ''}" data-act="tier" data-quiet="1">$${tcost}</button>`}</div>`;
  const CATS = [['kit', 'Jersey kits'], ['helmet', 'Helmets'], ['plate', 'Plates'], ['wheel', 'Wheels'], ['flame', 'Nitro flame']];
  const item = it => { const own = store.owns(p, it.id), on = p.style[it.type] === it.id && (it.type !== 'kit' || (p.colours.main === it.c.main && p.colours.accent === it.c.accent)) && (it.type !== 'helmet' || p.colours.helmet === it.c.helmet);
    const sw = it.type === 'kit' ? `<i class="swk" style="background:linear-gradient(115deg,${it.c.main} 0 55%,${it.c.accent} 55% 80%,${it.c.dark} 80%)"></i>` : it.type === 'helmet' ? `<i class="swh" style="--k:${it.c.helmet}"></i>` : it.type === 'plate' ? plate({ number: p.number, colours: p.colours, style: { plate: it.id } }, 'sm') : it.type === 'wheel' ? `<i class="sww" style="--k:${it.c.rim}"></i>` : `<i class="swf" style="--k:${it.c.flame}"></i>`;
    return `<button class="it ${own ? 'own' : ''} ${on ? 'on' : ''} ${!own && p.money >= it.cost ? 'can' : ''} ${arg.got === it.id ? 'got' : ''}" data-act="shop" data-quiet="1" data-id="${it.id}">${sw}<b>${esc(it.name)}</b><span>${on ? 'Wearing' : own ? 'Wear it' : '$' + it.cost}</span></button>`; };
  const pane = tab === 'tune' ? `${tierRow}${stats}${p.bonus ? `<div class="lab" style="color:var(--ok)">Workshop tune: +${Math.round(p.bonus.amount * 100)}% ${STAT_LABEL[p.bonus.stat]} next race</div>` : ''}`
    : tab === 'paint' ? `${row('Frame', 'main')}${row('Trim', 'accent')}${row('Helmet', 'helmet')}<div class="crow"><span class="lab n">Number</span><div class="numpick"><button class="ib" data-act="num" data-d="-1" data-quiet="1" aria-label="Number down">${IC.back}</button>${plate(p, 'sm')}<button class="ib flip" data-act="num" data-d="1" data-quiet="1" aria-label="Number up">${IC.back}</button></div></div>`
    : `<div class="cats">${CATS.map(([k, n]) => `<button class="chip ${state.shopCat === k ? 'on' : ''}" data-act="cat" data-v="${k}">${n}</button>`).join('')}</div><div class="items">${SHOP.filter(x => x.type === state.shopCat).map(item).join('')}</div>`;
  const left = SHOP.filter(x => x.cost && !p.owned.includes(x.id) && x.cost <= p.money).length;   // only what can be bought right now; the badge hides at zero
  screen.innerHTML = `${topbar('The <b>garage</b>', 'hub')}<div class="body ${arg.quiet ? '' : 'in'}">
    <div class="gar-l"><div class="tabs">${G.VEHICLES.map(x => `<button class="tab ${x.id === v.id ? 'on' : ''}" data-act="veh" data-v="${x.id}">${esc(x.name)}</button>`).join('')}</div>
      <div class="stage ${live ? 'live' : ''}">${live ? '' : `<img src="art/${v.id}.webp" alt="${esc(v.name)}" style="filter:${tint(p.colours.main)}">`}
        <div class="cap"><b>${esc(v.name)} <em>${esc(names[tier])}</em></b><span>${esc(v.blurb || '')}</span></div></div></div>
    <div class="panel gar-r g5"><div class="gtabs"><button class="g5t ${tab === 'tune' ? 'on' : ''}" data-act="gtab" data-v="tune">Tune</button><button class="g5t ${tab === 'paint' ? 'on' : ''}" data-act="gtab" data-v="paint">Paint</button><button class="g5t ${tab === 'shop' ? 'on' : ''}" data-act="gtab" data-v="shop">Shop<i>${left}</i></button><span style="flex:1"></span>
        <button class="btn sm ${chosen ? '' : 'pri'}" data-act="ride" data-quiet="1" ${chosen ? 'disabled' : ''}>${chosen ? 'Your ride' : 'Ride this one'}</button></div><div class="gpane">${pane}</div></div></div>`;
  if (arg.got || arg.tiered) { const el = arg.got ? $('.it.got') : $('.tier'); if (el) { const b = el.getBoundingClientRect(); burst(b.left + b.width / 2, b.top + b.height / 2, 16); } $('.money')?.animate([{ transform: 'scale(1.18)', filter: 'brightness(1.8)' }, { transform: 'none', filter: 'none' }], { duration: 500 }); }
  if (arg.bought) { // the bolt-on moment: sparks off the bar, the level pip pops, the price floats away
    const r = $(`.stat[data-s="${arg.bought}"]`), bar = r.querySelector('.sbar'), up = r.querySelector('.up');
    const w = parseFloat(up.style.width); up.style.width = Math.max(0, w - UPGRADE_STEP * 100) + '%'; requestAnimationFrame(() => requestAnimationFrame(() => { up.style.width = w + '%'; }));
    const b = bar.getBoundingClientRect(), x = b.left + b.width * w / 100, y = b.top + b.height / 2;
    for (let i = 0; i < 14; i++) { const s = document.createElement('i'); s.className = 'spark'; s.style.left = x + 'px'; s.style.top = y + 'px'; document.body.appendChild(s); const a = Math.random() * 6.28, d = 30 + Math.random() * 70;
      s.animate([{ transform: 'translate(0,0) scale(1)', opacity: 1 }, { transform: `translate(${Math.cos(a) * d}px,${Math.sin(a) * d + 30}px) scale(0)`, opacity: 0 }], { duration: 450 + Math.random() * 350, easing: 'cubic-bezier(.1,.7,.3,1)' }).onfinish = () => s.remove(); }
    const f = document.createElement('div'); f.className = 'floaty'; f.textContent = `+${Math.round(UPGRADE_STEP * 100)}% ${STAT_LABEL[arg.bought]}`; f.style.left = x + 'px'; f.style.top = y + 'px'; document.body.appendChild(f);
    f.animate([{ transform: 'translate(-50%,-50%) scale(.6)', opacity: 0 }, { transform: 'translate(-50%,-150%) scale(1.15)', opacity: 1, offset: 0.25 }, { transform: 'translate(-50%,-260%)', opacity: 0 }], { duration: 1300 }).onfinish = () => f.remove();
    $('.money')?.animate([{ transform: 'scale(1.18)', filter: 'brightness(1.8)' }, { transform: 'none', filter: 'none' }], { duration: 500 });
  }
};
function burst(x, y, n = 14, cols) { for (let i = 0; i < n; i++) { const sp = document.createElement('i'); sp.className = 'spark'; sp.style.left = x + 'px'; sp.style.top = y + 'px'; if (cols) sp.style.background = cols[i % cols.length]; document.body.appendChild(sp); const a = Math.random() * 6.28, d = 30 + Math.random() * 80;
  sp.animate([{ transform: 'translate(0,0) scale(1)', opacity: 1 }, { transform: `translate(${Math.cos(a) * d}px,${Math.sin(a) * d + 30}px) scale(0)`, opacity: 0 }], { duration: 450 + Math.random() * 350, easing: 'cubic-bezier(.1,.7,.3,1)' }).onfinish = () => sp.remove(); } }
const poor = t => { audio.deny(); const m = $('.money'); m && m.animate([{ transform: 'scale(1.2)', background: '#ff5a4d' }, { transform: 'none' }], { duration: 400 }); shake(t); const p = store.current(), it = shopItem(t.dataset.id), need = (it ? it.cost : TIER_COST[p.tier[state.garageVehicle]]) - p.money; toast(`$${need} more to go. Race to earn it`, t); };
actions.gtab = t => { state.garTab = t.dataset.v; screens.garage({ quiet: 1 }); };
actions.cat = t => { state.shopCat = t.dataset.v; screens.garage({ quiet: 1 }); };
actions.shop = t => { const p = store.current(), id = t.dataset.id;
  if (store.owns(p, id)) { store.wear(id); audio.chink(3); screens.garage({ quiet: 1 }); }
  else if (store.buyItem(id)) { audio.upgrade(); buzz([20, 40, 20, 40, 60]); screens.garage({ quiet: 1, got: id }); }
  else poor(t); };
actions.tier = t => { if (store.buyTier(state.garageVehicle)) { audio.upgrade(); audio.medal?.(1); buzz([30, 40, 30, 40, 90]); screens.garage({ quiet: 1, tiered: 1 }); toast('New stage: ' + (TIERS[state.garageVehicle] || TIERS.mx)[store.current().tier[state.garageVehicle]]); } else poor(t); };
// swapping vehicles: the old model is hidden at once behind a dust curtain, and the new one drops in when it has loaded
let swapN = 0;
actions.veh = t => { if (t.dataset.v === state.garageVehicle) return; const n = ++swapN; document.body.classList.add('swapping'); state.garageVehicle = t.dataset.v; audio.whoosh?.();
  requestAnimationFrame(() => { screens.garage({ quiet: 1 }); const done = () => { if (n !== swapN) return; try { game.renderOnce?.(); } catch (e) {} requestAnimationFrame(() => requestAnimationFrame(() => { if (n !== swapN) return; document.body.classList.remove('swapping'); document.body.classList.add('swapped'); audio.thud?.(0.5); setTimeout(() => document.body.classList.remove('swapped'), 700); })); };
    Promise.resolve(sc.pending).then(done, done); setTimeout(done, 3000); }); };
actions.ride = () => { store.update(p => { p.vehicle = state.garageVehicle; }); audio.select(); screens.garage({ quiet: 1 }); };
actions.col = t => { store.update(p => { p.colours[t.dataset.k] = t.dataset.v; if (t.dataset.k === 'helmet') p.style.helmet = ''; else p.style.kit = ''; }); audio.chink(PALETTE.indexOf(t.dataset.v)); screens.garage({ quiet: 1 }); };
actions.num = t => { store.update(p => { const n = ((parseInt(p.number, 10) || 1) - 1 + (+t.dataset.d) + 99) % 99 + 1; p.number = String(n); }); audio.tick(); screens.garage({ quiet: 1 }); };
actions.buy = t => { if (store.buyUpgrade(state.garageVehicle, t.dataset.s)) { audio.upgrade(); buzz([20, 40, 20, 40, 60]); screens.garage({ quiet: 1, bought: t.dataset.s }); } else { audio.deny(); const m = $('.money'); m && m.animate([{ transform: 'scale(1.2)', background: '#ff5a4d' }, { transform: 'none' }], { duration: 400 }); t.animate([{ transform: 'translateX(-.3rem)' }, { transform: 'translateX(.3rem)' }, { transform: 'none' }], { duration: 180 }); } };

// ---------- championship ladder ----------
const unlocked = (p, i) => i === 0 || (p.best[G.TRACKS[i - 1].id]?.medal || 0) >= 1 || Q.has('unlock');
const LOCK = '<svg class="lock" viewBox="0 0 24 24"><rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3" fill="none"/></svg>';
const SKIES = [['#27375f', '#e8875a', '#ffd59a', '#b5391a', '#7d2410'], ['#5b3b78', '#f08a7a', '#ffd7b0', '#a8452c', '#6b2618'], ['#1f4a6e', '#f2b25c', '#fff0c4', '#c0582a', '#8a3414'], ['#3a2a4e', '#d9566a', '#ffb884', '#8f2f22', '#5a1a14']];
function regionArt(i, ri, region = '') { // a painted postcard per region: red centre mesas, white dunes and turquoise water on the coast, blue ranges and snow gums in the high country
  let seed = i * 97 + 13; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const kind = /coast|opal|beach|bay|reef/i.test(region) ? 'coast' : /high|alp|snow|mount|range|summit/i.test(region) ? 'high' : /forest|gum|bush|river|creek country/i.test(region) ? 'bush' : 'red';
  const sky = (a, b, c) => `<defs><linearGradient id="sk${i}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${a}"/><stop offset=".62" stop-color="${b}"/><stop offset="1" stop-color="${c}"/></linearGradient></defs><rect width="200" height="100" fill="url(#sk${i})"/>`;
  const open = `<svg class="art" viewBox="0 0 200 100" preserveAspectRatio="xMidYMid slice" aria-hidden="true">`;
  const sx = 40 + rnd() * 120;
  if (kind === 'coast') { const dune = (y, a) => { let d = `M0 100V${y}`; for (let x = 0; x <= 200; x += 25) d += `Q${x + 12} ${y - a * (0.4 + rnd())} ${x + 25} ${y + (rnd() - 0.5) * 4}`; return d + 'V100Z'; };
    return `${open}${sky('#1f8fd0', '#7fd3ee', '#e9fbff')}<circle cx="${sx}" cy="22" r="9" fill="#fffbe0"/><circle cx="${sx}" cy="22" r="18" fill="#fffbe0" opacity=".25"/>
      <rect y="56" width="200" height="30" fill="#18b7b0"/><rect y="56" width="200" height="5" fill="#0e8fa8"/><path d="M0 70q25-4 50 0t50 0 50 0 50 0" stroke="#fff" stroke-width="1.500" fill="none" opacity=".7"/><path d="M20 63h30M90 66h40M150 61h24" stroke="#fff" stroke-width="1" opacity=".5"/>
      <path d="${dune(78, 9)}" fill="#f7efdc"/><path d="${dune(88, 7)}" fill="#fffaf0"/><path d="M${20 + rnd() * 120} 84l3-9 3 9M${150 + rnd() * 30} 90l2-7 3 7" stroke="#8aa05a" stroke-width="1.500" fill="none"/></svg>`; }
  if (kind === 'high') { const peaks = (base, amp, n) => { let d = `M0 100V${base}`; for (let k = 0; k <= n; k++) d += `L${k * 200 / n - 200 / n / 2} ${base - amp * (0.45 + rnd() * 0.55)}L${k * 200 / n} ${base - amp * 0.2 * rnd()}`; return d + 'V100Z'; };
    const tree = x => `<path d="M${x} 96V80" stroke="#e8e2d2" stroke-width="1.500"/><circle cx="${x - 2}" cy="78" r="5" fill="#5d8a6b"/><circle cx="${x + 3}" cy="75" r="4" fill="#6f9c78"/>`;
    return `${open}${sky('#2c4f86', '#8fb7d9', '#e6f0f2')}<path d="${peaks(64, 40, 4)}" fill="#6d8fb8"/><path d="M38 36l8-10 8 12-5-3-4 4-3-5zM138 40l7-9 7 10-5-2-3 3z" fill="#fff" opacity=".85"/><path d="${peaks(78, 26, 6)}" fill="#3f6d8f"/>
      <path d="M0 100V88C40 80 70 92 110 85S170 80 200 88V100Z" fill="#3c6b4a"/>${tree(30 + rnd() * 30)}${tree(120 + rnd() * 50)}</svg>`; }
  if (kind === 'bush') return `${open}${sky('#3c6fa0', '#bfd9c0', '#f3edc8')}<path d="M0 100V70Q50 56 100 68T200 62V100Z" fill="#6c8f4e"/><path d="M0 100V84Q60 74 120 84T200 80V100Z" fill="#4c6d38"/><path d="M60 86V58M150 90V64" stroke="#e8e2d2" stroke-width="2"/><circle cx="58" cy="54" r="10" fill="#5d8a55"/><circle cx="152" cy="60" r="9" fill="#6f9c62"/></svg>`;
  const c = SKIES[ri % SKIES.length];
  const ridge = (base, amp) => { let d = `M0 100V${base}`; let x = 0; while (x < 200) { const w = 14 + rnd() * 30, h = base - rnd() * amp; d += `L${x + 3} ${h}H${Math.min(200, x + w)}L${Math.min(200, x + w + 4)} ${base}`; x += w + 6 + rnd() * 26; } return d + 'V100Z'; };
  return `${open}${sky(c[0], c[1], c[2])}<circle cx="${sx}" cy="62" r="13" fill="#fff3c8" opacity=".9"/><circle cx="${sx}" cy="62" r="24" fill="#fff3c8" opacity=".18"/>
    <path d="${ridge(72, 26)}" fill="${c[3]}" opacity=".55"/><path d="${ridge(84, 22)}" fill="${c[3]}"/><path d="M0 100V90C40 84 70 94 110 88S170 82 200 90V100Z" fill="${c[4]}"/></svg>`;
}
// each event gets its own card: the region's postcard with that track's own jump line, flags and a sun or floodlit dusk
function trackArt(i, ri, t) {
  let seed = i * 7919 + 101; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  let d = 'M0 100V93', x = 0; const flags = [];
  while (x < 190) { const w = 14 + rnd() * 22, h = 5 + rnd() * (6 + (t.difficulty || 1) * 3.2); if (rnd() < 0.55) { d += `L${x + w * 0.55} ${93 - h}L${x + w * 0.7} ${93 - h}L${x + w} 93`; flags.push([x + w * 0.62, 93 - h]); } else d += `Q${x + w / 2} ${93 - h * 0.7} ${x + w} 93`; x += w + 4 + rnd() * 14; d += `L${x} 93`; }
  const dusk = /final|showdown|finale|night|dusk/i.test(t.name + ' ' + (t.time || '')) ? '<rect width="200" height="100" fill="#1a1035" opacity=".5"/><path d="M30 20l-16 70h32zM170 20l-16 70h32z" fill="#fff6c8" opacity=".16"/><circle cx="30" cy="20" r="3" fill="#fff6c8"/><circle cx="170" cy="20" r="3" fill="#fff6c8"/>' : '';
  const extra = `${dusk}<path d="${d}V100Z" fill="#1b0f0a" opacity=".82"/>${flags.slice(0, 3).map(([fx, fy], k) => `<path d="M${fx} ${fy}v-9" stroke="#fff" stroke-width=".8"/><path d="M${fx} ${fy - 9}l6 2-6 2z" fill="${k % 2 ? '#ffc83d' : '#ff7a3d'}"/>`).join('')}`;
  return regionArt(i, ri, t.region || '').replace(/<\/svg>\s*$/, extra + '</svg>');
}
screens.tracks = () => {
  const p = store.current(); if (!p) return go('profiles');
  setBg('dim', 'play');
  const tt = state.mode === 'timetrial';
  if (!state.trackId) { let i = G.TRACKS.findIndex((t, i) => unlocked(p, i) && !(p.best[t.id]?.medal)); if (i < 0) i = 0; state.trackId = G.TRACKS[i].id; }
  const regions = [...new Set(G.TRACKS.map(t => t.region || ''))];
  const cards = G.TRACKS.map((t, i) => {
    const b = p.best[t.id] || {}, open = unlocked(p, i), best = tt ? b.ttMs : b.raceMs, ri = regions.indexOf(t.region || ''), first = i === 0 || G.TRACKS[i - 1].region !== t.region;
    return `<div class="ev ${open ? '' : 'lock'} ${b.medal ? 'done' : ''}">${first ? `<div class="rgn"><i></i>${esc(t.region || 'Outback')}</div>` : '<div class="rgn none"></div>'}
      <button class="panel trk ${t.id === state.trackId ? 'sel' : ''}" data-act="trk" data-id="${t.id}" ${open ? '' : 'data-locked="1"'}>
      ${trackArt(i, ri, t)}<div class="no">${String(i + 1).padStart(2, '0')}</div>${open ? (b.medal ? `<div class="medal m${b.medal}">${MEDAL[b.medal][0]}</div>` : '<svg class="medal-o" viewBox="0 0 24 24" aria-label="No medal yet"><path d="M8 2l4 7 4-7"/><circle cx="12" cy="15" r="6"/></svg>') : LOCK}
      <div class="nm">${esc(t.name)}</div><div class="rg">${open ? `${t.laps} laps · ${t.lengthM} m` : 'Win a medal on ' + esc(G.TRACKS[i - 1].name) + ' to unlock'}</div>
      <div class="pips">${[1, 2, 3, 4, 5].map(n => `<i class="${n <= t.difficulty ? 'on' : ''}"></i>`).join('')}</div>
      <div class="meta"><span>${tt ? 'Best run' : 'Best race'}</span><b>${best ? fmtTime(best, 2) : '--'}</b></div></button>
      <div class="node"><i class="m${b.medal || 0}"></i></div></div>`;
  }).join('');
  const t = G.TRACKS.find(x => x.id === state.trackId), ghost = store.settings.ghost !== false, tb = p.best[t.id]?.ghost;
  screen.innerHTML = `${topbar(tt ? 'Time <b>trial</b>' : 'Red Dirt Rush <b>Championship</b>', 'hub')}<div class="tracks ladder in">${cards}</div>
    <div class="tfoot"><div class="info"><b>${esc(t.name)}</b> &nbsp; <i class="dot m3"></i> ${fmtTime(t.parTimeMs.gold)} &nbsp;<i class="dot m2"></i> ${fmtTime(t.parTimeMs.silver)} &nbsp;<i class="dot m1"></i> ${fmtTime(t.parTimeMs.bronze)}${tt ? '' : ' &nbsp;or finish on the podium'}</div>
    ${tt ? `<button class="tog ${ghost && tb ? 'on' : ''}" data-act="ghost" ${tb ? '' : 'disabled'}><i></i>Ghost of your best${tb ? '' : ' (set a run first)'}</button>` : ''}
    <button class="btn pri big" data-act="race" data-quiet="1">${tt ? 'Start run' : 'To the gate'}</button></div>`;
  $('.trk.sel')?.scrollIntoView({ inline: 'center', block: 'nearest' });
};
actions.trk = t => { if (t.dataset.locked) { audio.deny(); shake(t); const i = G.TRACKS.findIndex(x => x.id === t.dataset.id); toast(`Win a medal on ${G.TRACKS[Math.max(0, i - 1)].name} first`, t); return; } state.trackId = t.dataset.id; const x = $('.tracks').scrollLeft; screens.tracks(); $('.tracks').scrollLeft = x; $('.tracks').classList.remove('in'); };
actions.ghost = t => { store.setSetting('ghost', store.settings.ghost === false); t.classList.toggle('on', store.settings.ghost !== false); };
actions.race = () => { audio.select(); go('gate'); };

// ---------- start gate: the question happens on the start line, with the riders waiting ----------
let raceCtx = null;
// Controls are taught inside the first race: the game freezes on the moment and waits for the one input it is asking for.
let coach = null;
const COACH = [
  { when: (e, c) => performance.now() - c.t0 > 250, key: 'gas', title: 'Hold GAS', touch: 'Keep your right thumb on GAS to ride', keys: 'Hold the up arrow (or W) to ride' },
  // shown on the way up a jump face (the bike is climbing fast), never on the flat; the first take-off is the latest it can come
  { when: (e, c) => performance.now() - c.t1 > 600 && ((c.approach && !e.airborne && performance.now() - c.approach < 1200) || (c.jump && performance.now() - c.jump < 450)), key: 'back', title: 'Lean back', touch: 'Lean back up a jump to fly higher. Level out to land', keys: 'Left arrow (or A) leans back up a jump for more height. Right (or D) leans forward' },
  // tied to the game's own take-off event: a real jump, a moment after the wheels leave the lip
  { when: (e, c) => e.airborne && c.jump && c.jump > c.t1 && performance.now() - c.jump > 120 && performance.now() - c.t1 > 500, key: 'trick', title: 'Tap TRICK', touch: 'In the air, tap TRICK. Land it to bank the points', get keys() { return `In the air press ${['left', 'down', 'right'].map(d => KEYNUM[d]).join(', ')} or ${KEYNUM.up}. Land it to bank the points`; } },
  { when: e => e.nitro > 0.2 && !e.airborne, key: 'nitro', title: 'Hit NITRO', touch: 'Tricks fill NITRO. Use it on a straight', keys: 'Tricks fill nitro. Space bar on a straight' },
];
async function coachTick(e) {
  const c = coach; if (!c || c.busy || current !== 'race' || !raceCtx || raceCtx.token !== c.token || hud.paused) return;
  const st = COACH[c.step]; if (!st) { coach = null; return; }
  if (c.t1 == null) c.t1 = performance.now();
  // how fast the bike is climbing, from the game's own state (metres gained over the last half second while on the ground)
  try { const y = game.state?.y; if (y != null) { (c.ys ||= []).push(y); if (c.ys.length > 6) c.ys.shift(); c.climb = e.airborne || e.speedKmh < 15 ? 0 : y - c.ys[0]; } } catch (x) {}
  if (hud.gateOpen) return;   // never freeze the race over a nitro gate question
  if (!st.when(e, c)) return;
  c.busy = true; try { game.pause(); } catch (x) {}
  await hud.coach({ title: st.title, text: hud.isTouch ? st.touch : st.keys, key: st.key, step: c.step + 1, of: COACH.length, auto: Q.has('fast') || Q.has('auto') ? 700 : 9000 });
  if (coach !== c) return;
  if (!hud.paused) { try { game.resume(); } catch (x) {} }
  c.step++; c.t1 = performance.now(); c.busy = false;
  if (c.step >= 3) store.update(pp => { pp.tutorial = true; });   // gas, lean and trick seen: that is the lesson. Nitro is a bonus tip
  if (c.step >= COACH.length) coach = null;
}
const SEG = 12;
function askQuestion(q, t, alive) {
  return new Promise(res => {
    const long = q.prompt.length > 16, LIMIT = (q.seconds || timeLimit(q, q.year || 4)) * 1000, S0 = Math.round(LIMIT / 1000);
    screen.innerHTML = `<div class="gq panel"><div class="gq-h"><span class="eyebrow">Start gate · ${esc(t.name)}</span><span class="gq-s">${S0}</span></div><div class="gq-t"><i></i></div>
      <div class="q ${long ? 'long' : ''} ${q.prompt.length > 44 ? 'xl' : ''}">${esc(q.prompt)}</div>${q.pic ? `<div class="q-pic">${esc(q.pic)}</div>` : ''}
      <div class="ans ${q.choices.length === 3 ? 'three' : ''}">${q.choices.map((c, i) => `<button class="ab" data-i="${i}">${esc(c)}</button>`).join('')}</div>
      <div class="bm"><span class="lab">Holeshot boost</span><div class="bmeter">${'<i></i>'.repeat(SEG)}</div><b class="bp">0%</b></div>
      <div class="verdict"><span class="lab">Right and fast fills the boost</span></div></div>`;
    const bar = $('.gq-t i'), num = $('.gq-s'), panel = $('.gq'); let t0 = 0, done = false, lastSec = S0, raf = 0;   // t0 stays 0 (clock stopped) until the panel is fully on screen
    const tick = () => { if (done || !alive()) return; const el = performance.now() - t0, left = Math.max(0, LIMIT - el);
      bar.style.transform = `scaleX(${left / LIMIT})`; const s = Math.ceil(left / 1000); if (s !== lastSec) { lastSec = s; num.textContent = s; if (s <= 3 && s > 0) audio.tick(); bar.classList.toggle('low', s <= 2); }
      if (left <= 0) return answer(-1); raf = requestAnimationFrame(tick); };
    // the clock starts only when the panel has finished sliding in and has been painted; answering early is fine and counts as instant
    const start = () => { if (t0 || done || Q.has('holdq')) return; requestAnimationFrame(() => requestAnimationFrame(() => { if (t0 || done) return; t0 = performance.now(); panel.classList.add('live'); tick(); })); };
    panel.addEventListener('animationend', e => { if (e.target === panel) start(); }); setTimeout(start, 900);
    const answer = async i => {
      if (done) return; done = true; cancelAnimationFrame(raf);
      const el = t0 ? performance.now() - t0 : 0, right = i === q.answerIndex, ans = q.choices[q.answerIndex];
      const boost = right ? Math.max(0.5, Math.min(1, 1.15 - el / LIMIT * 0.75)) : 0;   // a right answer is never worth less than half
      store.recordAnswer(q.topic, right);
      screen.querySelectorAll('.ab').forEach((b, k) => { b.disabled = true; b.classList.add(k === q.answerIndex ? 'good' : k === i ? 'badc' : 'fade'); });
      const v = $('.verdict'); v.className = 'verdict ' + (right ? 'ok' : 'no');
      // wrong answers are gentle: one line of working, then on with the race
      const working = q.working || `The answer is ${ans}`;
      v.innerHTML = `<span>${right ? (boost > 0.85 ? 'Holeshot! Full boost' : boost > 0.55 ? 'Nice. Big boost' : 'Correct. Boost ready') : (i < 0 ? 'Out of time. ' : nearMiss(q.choices[i], ans) ? 'So close. ' : 'Not this time. ') + esc(working)}</span>`;
      const lit = Math.round(boost * SEG), segs = screen.querySelectorAll('.bmeter i'), bp = $('.bp');
      if (right) { audio.right(); audio.boostFill(boost); audio.blip(); buzz(30); } else audio.wrong();
      $('.gq').classList.add(right ? 'won' : 'lost');
      for (let k = 0; k < lit; k++) { await wait(45); if (!alive()) return; segs[k].classList.add('on'); bp.textContent = Math.round((k + 1) / lit * boost * 100) + '%'; }
      await wait(right ? 900 : 2600 + Math.min(2500, working.length * 45));
      if (!alive()) return;
      $('.gq').classList.add('out'); await wait(300);
      res(boost);
    };
    screen.onclick = e => { const b = e.target.closest('.ab'); if (b) answer(+b.dataset.i); };
  });
}
screens.gate = async () => {
  const p = store.current(), t = G.TRACKS.find(x => x.id === state.trackId), v = vehicle(p.vehicle), q = makeQuestion(Q.get('year') || p.year, p.topics);
  const token = Math.random(), alive = () => raceCtx?.token === token;
  raceCtx = { track: t, mode: state.mode, startBoost: 0, token, gates: 0, gate: null, gateLog: [], year: +Q.get('year') || p.year, vs: state.vs && state.vs.live ? state.vs : null };
  screen.className = 'gate'; screen.innerHTML = ''; hud.hide(); audio.music(null); sc.off();
  const vs = state.vs && state.vs.live ? state.vs : null; if (!vs) state.vs = null;
  // ghosts: your own best in a time trial; in a family race the other rider's run, in their colours, with the head start applied
  let ghostBits = {};
  if (vs && vs.ghost) { const opp = store.profiles().find(x => x.id === vs.ghostOf), delay = vs.forId === p.id ? vs.delayMs : -vs.delayMs;   // + = the ghost sets off later (the live rider's head start)
    const src = String(game.startRace), native = typeof game.startHeadToHead === 'function' || (/ghosts/.test(src) && /handicap/.test(src));   // feature-detect the round 5 game API
    // The game's handicap holds the LIVE rider at the gate (its clock runs meanwhile). So: when the ghost's rider has the head start,
    // the game holds this rider; when this rider has it, the ghost's run is shifted later instead. vs.holdMs is taken off the time afterwards.
    vs.holdMs = native && delay < 0 ? -delay : 0;
    const who = { name: opp?.name || 'Ghost', colours: opp ? store.coloursFor(opp) : {} };
    ghostBits = native ? (delay >= 0 ? { ghosts: [{ ...who, data: shiftGhost(vs.ghost, delay) }], handicap: { startDelayMs: 0, powerScale: 1 } } : { ghosts: [{ ...who, data: vs.ghost }], handicap: { startDelayMs: -delay, powerScale: 1 } })
      : { ghost: shiftGhost(vs.ghost, delay), ghosts: [{ name: opp?.name || 'Ghost', colours: opp ? store.coloursFor(opp) : {}, data: shiftGhost(vs.ghost, delay) }], handicap: { startDelayMs: 0, powerScale: 1 } }; }
  else if (state.mode === 'timetrial' && store.settings.ghost !== false) { const g = store.ghostOf(p, t.id); if (g) ghostBits = { ghost: g }; }
  const opts = boost => ({ trackId: t.id, mode: state.mode, laps: t.laps, player: { vehicle: v.id, colours: store.coloursFor(p), number: p.number, name: p.name, stats: store.statsFor(p, v), style: { ...p.style }, character: charOf(p), scale: store.scaleOf(p) },
    rivals: state.mode === 'race' ? (can('rivalList') ? crewRivals(p) : 3) : 0, rivalCount: 3, difficulty: gentle(p) ? 0.04 : Math.min(1, 0.1 + (t.difficulty - 1) * 0.2), startBoost: boost, ...ghostBits });
  const ready = () => new Promise(r => { let fired = false; readyCb = () => { if (!fired) { fired = true; r(); } }; setTimeout(readyCb, Q.has('fast') ? 300 : 2500); });
  let rd = ready();
  await game.resume?.(); await game.startRace(opts(0));
  await rd; if (!alive()) return;
  setBg('off'); audio.startEngine(v.id);
  // drone flyover of the course, then the question over the start line, then the lights. A tap or key skips it; a restart never shows it.
  const fly = !state.noIntro && !Q.has('nointro') && typeof game.intro === 'function' ? game.intro() : 0; state.noIntro = false;
  if (fly > 0) { setCur('flyover');
    screen.innerHTML = `<div class="flyover"><small>${esc(t.region || '')}</small><b>${esc(t.name)}</b><span>${state.mode === 'timetrial' ? 'Time trial' : state.mode === 'freeride' ? 'Free ride' : 'Race'} · ${t.laps} ${t.laps === 1 ? 'lap' : 'laps'} · ${Math.round(t.lengthM * t.laps / 10) * 10} m</span><em>Tap to skip</em></div>`;
    await new Promise(res => { let off = null; const done = () => { if (!off) return; off(); off = null; clearTimeout(tm); removeEventListener('pointerdown', done); removeEventListener('keydown', done); res(); };
      off = game.on('introDone', done) || (() => {}); const tm = setTimeout(done, Q.has('intro') ? 90000 : Q.has('fast') ? 350 : fly * 1000 + 2500); setTimeout(() => { if (off) { addEventListener('pointerdown', done); addEventListener('keydown', done); } }, 250); });
    game.skipIntro?.(); if (!alive()) return; $('.flyover')?.classList.add('out'); setCur('gate'); }
  await wait(fly > 0 ? 250 : 500); if (!alive()) return; screen.innerHTML = '';
  window.__q = q;
  const boost = await askQuestion(q, t, alive); if (!alive()) return;
  raceCtx.startBoost = boost;
  if (typeof game.setStartBoost === 'function') game.setStartBoost(boost);
  else if (boost > 0) { rd = ready(); await game.startRace(opts(boost)); await rd; if (!alive()) return; }   // older game: rebuild the line with the boost
  // start lights
  setCur('lights'); screen.className = 'pass'; screen.innerHTML = `<div class="lights"><i></i><i></i><i></i></div>`;
  hud.show(state.mode, t.laps); hud.freeze();
  const L = screen.querySelectorAll('.lights i');
  for (let i = 0; i < 3; i++) { await wait(700); if (!alive()) return; L[i].classList.add('r'); audio.beep(false); if (i === 2) audio.blip(); }
  await wait(700 + Math.random() * 500); if (!alive()) return;
  $('.lights').classList.add('g'); audio.beep(true); audio.gate(); buzz(60);
  screen.insertAdjacentHTML('beforeend', `<div class="gobig">Go!</div>`);
  setCur('race'); hud.show(state.mode, t.laps); game.go(); audio.music('race');
  if (!p.tutorial && !Q.has('notips')) coach = { step: 0, t0: performance.now(), busy: false, token };
  // the gate answer pays off where everyone can see it: a stamp across the screen as the gate drops
  // (stamped after the first race frames have drawn, so a slow first frame cannot swallow it)
  const stamp = () => { if (!alive() || current !== 'race') return; if (boost > 0) { hud.banner(`${boost > 0.85 ? 'Holeshot!' : 'Boost start!'} Boost ${Math.round(boost * 100)}%`, 'holeshot', 2000); audio.nitro?.(); buzz([30, 30, 80]); } else hud.banner('Slow gate. No boost', 'slowgate', 1500); };
  requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(stamp)));
  await wait(900); if (current === 'race' && alive()) screen.innerHTML = '';
};
// the youngest riders (six and under) always meet the gentlest rivals, whatever the track
const gentle = p => { const a = p && (p.crew ? store.crewLook(p.crew).age : p.age); return !!a && a <= 6; };
// the crew as rivals: the other three characters, on the bikes and in the colours they have saved
const crewRivals = p => CREW.filter(c => c.id !== p.crew).slice(0, 3).map(c => { const L = store.crewLook(c.id); return { name: L.name, vehicle: L.vehicle, colours: L.colours, number: L.number, character: charOfLook(L) }; });
// ---------- nitro gates: up to three quick questions a race, each on a straight; the right gate is a nitro hit ----------
const GATES_PER_RACE = 3;
function onStraight(e) {
  const c = raceCtx; if (!c || current !== 'race' || c.gate || c.gates >= GATES_PER_RACE || typeof game.offerGate !== 'function' || Q.has('nogates') || (coach && coach.step < 3) || hud.paused) return;
  if (e && e.lengthM != null && e.lengthM < 45) return;
  const p = store.current(), q = quickQuestion(c.year, p && p.quick), timeoutMs = c.year <= 3 ? 6500 : 5500;
  let ok = false; try { ok = game.offerGate({ choices: q.choices, correctIndex: q.answerIndex, timeoutMs, question: q.prompt }) !== false; } catch (x) {}
  if (!ok) return;
  c.gates++; c.gate = { q, t0: 0, token: c.token, shown: false }; window.__gq = q;
  // the stub opens the gate at once; the real game opens it when there is room on the straight ('gateOffer')
  c.gate.tm = setTimeout(() => { if (raceCtx === c && c.gate && !c.gate.shown) { c.gate = null; c.gates--; hud.gateOff(); } }, 30000);
}
function onGateOffer(e) {
  const c = raceCtx, g = c && c.gate; if (!g || g.shown) return; g.shown = true; g.t0 = performance.now();
  hud.gate({ prompt: g.q.prompt, choices: g.q.choices, timeoutMs: (e && e.timeoutMs) || 4500, keys: !!G.IS_STUB, onPick: i => { if (!g.pickMs) g.pickMs = performance.now() - g.t0; try { game.pickGate(i); } catch (x) {} } });
}
function onGateResult(e) {
  const c = raceCtx, g = c && c.gate; if (!g) return; clearTimeout(g.tm); c.gate = null; e = e || {};
  const q = g.q, right = !!(e.correct ?? e.right), ans = q.choices[q.answerIndex], sum = q.prompt.replace(/= \?$/, '= ' + ans).replace(/\?$/, ' is ' + ans).replace('? =', ans + ' =');
  if (e.cancelled && (e.picked == null || e.picked < 0)) { c.gates--; hud.gateOff(); return; }   // a crash or no room: not the rider's answer, so it does not count
  if (!g.shown) { hud.gate({ prompt: q.prompt, choices: q.choices, timeoutMs: 1 }); }
  hud.gateResult(right, right ? 'Nitro!' : (e.timeout ? 'Too late: ' : '') + sum, q.answerIndex);
  const ms = g.pickMs || (g.t0 ? performance.now() - g.t0 : 6000);
  store.recordAnswer(q.topic, right); store.recordQuick(q.key, right, right ? ms : 6000); c.gateLog.push(right);
}
// a ghost shifted in time: + ms waits on the line first, − ms has already gone
function shiftGhost(g, ms) { const hz = g.hz || 10, n = Math.round(ms / 1000 * hz); if (!n) return g; const sh = a => n > 0 ? Array(n).fill(a[0]).concat(a) : a.slice(Math.min(a.length - 2, -n)); return { ...g, x: sh(g.x), y: sh(g.y), a: sh(g.a), timeMs: g.timeMs + ms }; }
function restartRace() { state.noIntro = true; coach = null; hud.gateOff?.(); audio.stopEngine(); raceCtx = null; hud.hide(); go('gate'); }
function quitRace() { coach = null; audio.stopEngine(); raceCtx = null; hud.hide(); try { game.resume(); } catch (e) {} hero('hub'); if (state.vs) { state.vs = null; go('versus'); } else go('tracks'); }

// ---------- results ----------
function medalFor(mode, track, e) {
  const par = track.parTimeMs, byTime = e.timeMs <= par.gold ? 3 : e.timeMs <= par.silver ? 2 : e.timeMs <= par.bronze ? 1 : 0;
  const byPos = mode === 'race' ? Math.max(0, 4 - e.position) : 0;
  return Math.max(byTime, byPos);
}
const ANSWER_PRIZE = 40;
async function onFinish(e) {
  if (!raceCtx) return;
  const { track, mode, startBoost, vs, gateLog } = raceCtx; clearTimeout(raceCtx.gate?.tm); raceCtx = null; hud.gateOff(); coach = null; hud.coachOff?.();
  const me = store.current(), fam = store.profiles().filter(x => x.id !== me.id).map(x => ({ name: x.name, ms: store.bestTime(x, track.id), p: x })).filter(x => x.ms).sort((a, b) => a.ms - b.ms), myOld = store.bestTime(me, track.id);
  let medal = medalFor(mode, track, e);
  // gold needs at least one right answer in the race (the start gate or a nitro gate); with none it is capped at silver and the results say why
  const asked = (startBoost != null ? 1 : 0) + (gateLog || []).length, rightN = (startBoost > 0 ? 1 : 0) + (gateLog || []).filter(Boolean).length;
  const goldRule = !vs && medal === 3 && asked > 0 && rightN === 0; if (goldRule) medal = 2;
  if (e.ghost && e.ghost.x && !(vs && vs.holdMs)) store.saveGhost(track.id, e.ghost);   // (a run that waited at the gate for a head start is not a fair best)   // every rider's best run on every track is kept (as a ghost) for family races
  if (vs) return vsFinish(vs, e, track, medal);
  const placePrize = mode === 'race' ? ([0, 400, 250, 150, 80][e.position] || 50) : 60 + medal * 60;
  const trickPrize = Math.min(300, Math.round((e.trickPoints || 0) / 50) * 5), perfectPrize = (e.perfectLandings || 0) * 10;
  const answerPrize = rightN * ANSWER_PRIZE;   // every right answer pays: the start gate and each nitro gate (shown as its own line on the results)
  const prize = placePrize + trickPrize + perfectPrize + answerPrize;
  const rec = store.recordResult(track.id, mode, { timeMs: e.timeMs, medal, trickPoints: e.trickPoints, prize });
  hud.freeze(); hud.banner(mode === 'race' ? (e.position === 1 ? 'Winner' : 'Finished ' + e.position + ORD(e.position)) : 'Run complete', 'final', 1500);
  audio.setEngine({ rpm0to1: 0.1, load0to1: 0, speed0to1: 0.2 }); audio.music(null);
  await wait(1500);
  audio.stopEngine(); hud.hide();
  go('results', { goldRule, e, track, mode, medal, prize, rec, startBoost, fam, myOld, gateLog: gateLog || [], parts: [[mode === 'race' ? 'Finish place' : 'Run', placePrize], ['Tricks', trickPrize], ['Perfect landings', perfectPrize], ['Right answers', answerPrize]], asked, rightN, answerPrize });
}
const RIBBON = m => `<div class="gong m${m}"><i class="rb"></i><div class="medal big m${m}">${m ? MEDAL[m][0] : ''}</div></div>`;
// rivals have no saved colours: give each name its own from the palette, never the player's
const rivalLook = (name, k, mine) => { let h = 0; for (const ch of String(name)) h = (h * 31 + ch.charCodeAt(0)) >>> 0; let c = PALETTE[h % 8]; if (c === mine) c = PALETTE[(h + 3) % 8]; return { name, number: String(10 + h % 89), vehicle: ['mx', 'bmx', 'scooter'][(h >> 3) % 3], colours: { main: c, accent: '#ffffff', helmet: PALETTE[(h + k + 5) % 8] }, style: {} }; };
function confetti(n = 70) {
  const host = document.createElement('div'); host.className = 'confetti'; screen.appendChild(host);
  const cols = ['#ff7a3d', '#ffc83d', '#7ed321', '#3dd9ff', '#ff4fa3', '#ffffff'];
  for (let i = 0; i < n; i++) { const c = document.createElement('i'); c.style.cssText = `left:${Math.random() * 100}%;background:${cols[i % cols.length]};width:${5 + Math.random() * 6}px;height:${8 + Math.random() * 8}px`; host.appendChild(c);
    const x = (Math.random() - 0.5) * 240, r = (Math.random() - 0.5) * 1400, dur = 1900 + Math.random() * 2200;
    c.animate([{ transform: 'translate(0,-10vh) rotate(0)', opacity: 1 }, { transform: `translate(${x * 0.6}px,55vh) rotate(${r * 0.6}deg)`, opacity: 1, offset: 0.6 }, { transform: `translate(${x}px,110vh) rotate(${r}deg)`, opacity: 0.9 }], { duration: dur, delay: Math.random() * 900, easing: 'cubic-bezier(.2,.5,.6,1)', fill: 'both' }); }
  setTimeout(() => host.remove(), 5500);
}
const secs = ms => (Math.abs(ms) / 1000).toFixed(Math.abs(ms) < 10000 ? 2 : 1) + ' s';
screens.results = r => {
  const p = store.current();
  if (!r) { const tr = G.TRACKS[0], o = store.profiles().find(x => x.id !== p.id); r = { e: { position: 1, timeMs: 61230, bestLapMs: 29880, trickPoints: 4350, bestCombo: 4, perfectLandings: 5, results: [{ name: p.name, timeMs: 61230, isPlayer: true }, ...CREW.filter(c => c.id !== p.crew).slice(0, 3).map((c, k) => ({ name: store.crewName(c.id), character: c.id, timeMs: [62900, 64100, 66000][k] }))] }, track: tr, mode: 'race', medal: 3, prize: 885, rec: { newBest: true, prevBest: 62810 }, startBoost: 0.92, gateLog: [true, true, false], asked: 4, rightN: 3, answerPrize: 120, fam: o ? [{ name: o.name, ms: 61900, p: o }] : [], myOld: 62810, parts: [['Finish place', 400], ['Tricks', 300], ['Perfect landings', 50], ['Right answers', 120]] }; r.prize = 870; }   // demo data for ?screen=results
  setBg('livedim', 'play');
  const { e, track, mode, medal, prize, rec } = r, fam = r.fam || [];
  const delta = rec.prevBest != null ? e.timeMs - rec.prevBest : null, beat = rec.newBest && rec.prevBest != null;
  // the podium: the real riders in their colours, on the steps, in finishing order (a time trial puts the rider up alone)
  const res = mode === 'race' ? (e.results || []).slice(0, 3) : [{ name: p.name, timeMs: e.timeMs, isPlayer: true }], order = mode === 'race' ? [1, 0, 2] : [0];
  // a crew rival stands on the podium as themselves: their bike, their colours, their number
  const crewOf = x => { const c = CREW.find(c => c.id === x.character || store.crewLook(c.id).name === x.name); if (!c || c.id === p.crew) return null; const L = store.crewLook(c.id); return { name: L.name, number: L.number, vehicle: L.vehicle, colours: L.colours, style: L.style || {} }; };
  // every rider on the podium wears what they wore on the track: the game's finish rows carry each rider's kit colours, number and bike
  const kitOf = (x, k) => { const b = crewOf(x) || rivalLook(x.name, k, p.colours.main), c = x.colours && x.colours.main ? x.colours : x.colour ? { main: x.colour, accent: '#ffffff', helmet: x.colour } : null;
    return c ? { ...b, name: x.name, number: x.number != null ? String(x.number) : b.number, vehicle: x.vehicle || b.vehicle, colours: { ...c, helmet: c.helmet || c.main } } : b; };
  const who = (x, k) => x.isPlayer ? p : kitOf(x, k);
  const onPodium = mode !== 'race' || e.position <= 3;
  const podium = `<div class="pod5 ${mode === 'race' ? '' : 'solo'}">${order.map(k => res[k] ? `<div class="pd p${k + 1} ${res[k].isPlayer ? 'me' : ''}" style="--d:${0.25 + [0.5, 0.95, 0.15][k]}s"><div class="rd">${riderArt(who(res[k], k))}</div><span class="who">${esc(res[k].name)}</span><div class="blk"><b>${mode === 'race' ? k + 1 : (medal ? MEDAL[medal][0] : '')}</b><span class="tm">${fmtTime(res[k].timeMs, 2)}</span></div></div>` : '<div class="pd"></div>').join('')}</div>`;
  // one headline and one next goal
  const par = track.parTimeMs, nextM = medal < 3 ? [['bronze', 'Bronze'], ['silver', 'Silver'], ['gold', 'Gold']][medal] : null;
  const bro = fam.find(f => e.timeMs < f.ms && (r.myOld == null || r.myOld >= f.ms)), ahead = fam.filter(f => f.ms < e.timeMs).pop();
  const lines = [];
  if (bro) lines.push(`<div class="hl fam"><b>You beat ${esc(bro.name)}'s time!</b><span>${fmtTime(bro.ms, 2)} is beaten by ${secs(bro.ms - e.timeMs)}</span></div>`);
  if (beat) lines.push(`<div class="hl nb"><b>New best</b><span>${secs(delta)} faster than your old ${fmtTime(rec.prevBest, 2)}</span></div>`);
  if (lines.length > 1) lines.length = 1;   // one headline; a new best also shows on the time row
  const goal = r.goldRule ? `<b class="gr">So close to gold!</b> Gold needs one right answer, at the start gate or a nitro gate. Get one next race and it is yours` : ahead ? `${esc(ahead.name)}'s best is ${fmtTime(ahead.ms, 2)}. You were ${secs(e.timeMs - ahead.ms)} off` : nextM ? `${nextM[1]} is ${fmtTime(par[nextM[0]], 1)}. ${e.timeMs > par[nextM[0]] ? 'You were ' + secs(e.timeMs - par[nextM[0]]) + ' off' : 'Finish on the podium to take it'}` : fam.length ? 'Fastest in the family on this track' : 'Gold. Nothing left to prove here';
  const titleTxt = medal ? MEDAL[medal] + ' medal' : mode === 'race' ? 'Finished ' + e.position + ORD(e.position) : 'Run complete';
  screen.className = 'res5';
  screen.innerHTML = `${topbar(esc(track.name) + ' <b>' + (mode === 'race' ? 'result' : 'time trial') + '</b>')}<div class="body">
    <div class="res-l5"><div class="res-h m${medal}">${medal ? `<div class="slam">${RIBBON(medal)}</div>` : ''}<div><div class="d mt">${titleTxt}</div>
      ${mode === 'race' ? `<div class="pos">${e.position}<small>${ORD(e.position)}</small><em>of ${Math.max(e.position, (e.results || []).length || 4)}</em></div>` : `<div class="pos tt">${fmtTime(e.timeMs, 2)}</div>`}</div></div>
      ${podium}</div>
    <div class="panel res-r r5">${lines.join('')}
      <div class="rrow"><span>Time</span><b>${fmtTime(e.timeMs, 2)}${beat ? `<em class="ok">new best, ${secs(delta)} faster</em>` : rec.newBest ? '<em class="ok">first time set</em>' : ''}${!beat && delta != null ? `<em class="${delta <= 0 ? 'ok' : 'no'}">${delta <= 0 ? '−' : '+'}${secs(delta)} on your best</em>` : ''}</b></div>
      ${lines.length ? '' : `<div class="rrow"><span>Best lap</span><b>${fmtTime(e.bestLapMs, 2)}</b></div>`}
      <div class="rrow"><span>Tricks</span><b><i id="tp-n">0</i><em>${[(e.bestCombo || 0) > 1 ? 'best combo x' + e.bestCombo : '', e.perfectLandings ? e.perfectLandings + ' perfect' : ''].filter(Boolean).join(' · ')}</em></b></div>
      <div class="rrow"><span>Gate start</span>${r.startBoost > 0 ? `<b>${r.startBoost > 0.85 ? 'Holeshot' : 'Boost'} ${Math.round(r.startBoost * 100)}%</b>` : '<b class="soft">Missed<em>nail the question for a boost</em></b>'}</div>
      ${(r.gateLog || []).length ? `<div class="rrow"><span>Nitro gates</span><b>${r.gateLog.filter(Boolean).length} of ${r.gateLog.length}<em class="gl">${r.gateLog.map(x => `<i class="${x ? 'ok' : 'no'}"></i>`).join('')}</em></b></div>` : ''}
      ${r.asked ? `<div class="rrow ans"><span>Right answers</span><b class="${r.rightN ? '' : 'soft'}">${r.rightN} of ${r.asked}<em class="${r.rightN ? 'ok' : ''}">${r.rightN ? `+$${r.answerPrize} bonus ($${ANSWER_PRIZE} each)` : `$${ANSWER_PRIZE} for each right answer`}</em></b></div>` : ''}
      <div class="rrow tot"><span>Prize money<small id="pz-n"></small></span><b id="prize">$0</b></div>
      <div class="goal"><i></i><span>${goal}</span></div>
    </div></div>
    <div class="foot"><button class="btn" data-act="retry">Race again</button><button class="btn pri big" data-act="nav" data-to="workshop">To the workshop</button></div>`;
  // the moment: medal slams down, the crowd goes up, confetti for any medal or a family record
  audio.medal(medal); if (medal) buzz([30, 60, 30, 60, 120]);
  if (medal || bro) { setTimeout(() => { if (current === 'results') { audio.cheer?.(medal === 3 || bro ? 1 : 0.6); audio.thud?.(0.9); } }, Q.has('fast') ? 50 : 420); confetti(medal === 3 || bro ? 90 : 45); }
  // tricks and prize money count up, part by part
  const el = $('#prize'), note = $('#pz-n'), tp = $('#tp-n'), parts = (r.parts || [['', prize]]).filter(x => x[1] > 0), t0 = performance.now(); let n = 0;
  const step = () => { if (current !== 'results' || !el.isConnected) return; const k = Math.min(1, (performance.now() - t0 - 900) / (Q.has('fast') ? 200 : 1700)), kt = Math.max(0, Math.min(1, (performance.now() - t0 - 300) / (Q.has('fast') ? 150 : 900)));
    tp.textContent = Math.round((e.trickPoints || 0) * (1 - (1 - kt) ** 2)).toLocaleString('en-AU');
    if (k > 0) { const val = Math.round(prize * (1 - (1 - k) ** 2)); el.textContent = '$' + val; let acc = 0; const cur = parts.find(x => (acc += x[1]) >= val) || parts[parts.length - 1]; if (cur && cur[0]) note.textContent = k < 1 ? cur[0] + ' +$' + cur[1] : ''; if (++n % 4 === 0 && k < 1) audio.coin(n / 4); }
    if (k < 1) requestAnimationFrame(step); else { el.animate([{ transform: 'scale(1.35)' }, { transform: 'none' }], { duration: 350 }); audio.chink(4); const b = el.getBoundingClientRect(); burst(b.left + b.width / 2, b.top + b.height / 2, 10, ['#ffc83d', '#fff']); } };
  step();
};
actions.retry = () => go('gate');

// ---------- family race: race another rider on this device, with a fair head start ----------
// A fair head start for the slower of two riders on a track: from their best times there when both have one (four fifths of the gap),
// otherwise two seconds for every school year between them. The slider can change it.
function fairStart(a, b, trackId) {
  const ta = store.bestTime(a, trackId), tb = store.bestTime(b, trackId);
  if (ta && tb) { const d = Math.round(Math.abs(ta - tb) * 0.8 / 500) * 500; return { forId: ta > tb ? a.id : b.id, ms: Math.min(15000, d), why: 'from your best times here' }; }
  const dy = a.year - b.year; return { forId: dy > 0 ? b.id : a.id, ms: Math.min(15000, Math.abs(dy) * 2000), why: dy ? `${Math.abs(dy)} school ${Math.abs(dy) === 1 ? 'year' : 'years'} apart` : 'same school year' };
}
let vsDraft = null;
screens.versus = () => {
  const p = store.current(); if (!p) return go('profiles');
  setBg(sc.on ? 'livedim' : 'dim'); state.vs = null;
  const others = store.profiles().filter(x => x.id !== p.id), all = store.profiles();
  if (!vsDraft || vsDraft.me !== p.id || !others.find(x => x.id === vsDraft.opp)) vsDraft = { me: p.id, kind: 'h2h', opp: others[0]?.id || null, trackId: state.trackId || G.TRACKS[0].id, ms: null, forId: null, board: false };
  const d = vsDraft, opp = others.find(x => x.id === d.opp), tracks = G.TRACKS.filter((t, i) => unlocked(p, i) || (opp && unlocked(opp, i)));
  if (!tracks.find(t => t.id === d.trackId)) d.trackId = tracks[0].id;
  const t = G.TRACKS.find(x => x.id === d.trackId), fair = opp ? fairStart(p, opp, t.id) : null;
  if (opp && d.ms == null) { d.ms = fair.ms; d.forId = fair.forId; }
  const oppGhost = opp ? store.ghostOf(opp, t.id) : null, signed = opp ? (d.forId === p.id ? d.ms : -d.ms) : 0, forP = all.find(x => x.id === d.forId);
  const board = tr => all.map(x => ({ x, ms: store.bestTime(x, tr.id) })).sort((a, b) => (a.ms || 9e9) - (b.ms || 9e9));
  const rows = board(t).map((r, i) => `<div class="fr ${r.x.id === p.id ? 'me' : ''}"><b class="rk">${r.ms ? i + 1 : ''}</b>${plate(r.x, 'sm')}<span>${esc(r.x.name)}<small>Year ${r.x.year}${r.x.wins ? ' · ' + r.x.wins + (r.x.wins === 1 ? ' win' : ' wins') : ''}</small></span><b class="tm">${r.ms ? fmtTime(r.ms, 2) : 'no time yet'}</b></div>`).join('');
  const full = `<div class="fb-all">${G.TRACKS.map(tr => { const b = board(tr), top = b[0].ms ? b[0] : null; return `<div class="fbr"><span>${esc(tr.name)}</span>${all.map(x => { const ms = store.bestTime(x, tr.id); return `<b class="${top && top.x.id === x.id ? 'top' : ''}" style="--m:${x.colours.main}"><small>${esc(x.name)}</small>${ms ? fmtTime(ms, 2) : '--'}</b>`; }).join('')}</div>`; }).join('')}</div>`;
  const can = !!opp && (d.kind === 'h2h' || !!oppGhost);
  screen.className = 'vs5';
  screen.innerHTML = `${topbar('Family <b>race</b>', 'hub')}<div class="body in">
    <div class="panel vs-l">${!opp ? `<div class="vs-none"><b class="d">It takes two</b><span>Add another rider on this device, then race each other here.</span><button class="btn pri" data-act="nav" data-to="profiles">Add a rider</button></div>` : `
      <div class="seg"><button class="${d.kind === 'h2h' ? 'on' : ''}" data-act="vsKind" data-v="h2h"><b>Head to head</b><span>Pass the phone: one runs, then the other</span></button><button class="${d.kind === 'ghost' ? 'on' : ''}" data-act="vsKind" data-v="ghost"><b>Race a rider</b><span>Chase the ghost of their best run</span></button></div>
      <div class="vrow"><span class="lab">Against</span><div class="chips">${others.map(x => `<button class="chip who ${x.id === d.opp ? 'on' : ''}" data-act="vsOpp" data-v="${x.id}" style="--m:${x.colours.main}"><i></i>${esc(x.name)}<small>Yr ${x.year}</small></button>`).join('')}</div></div>
      <div class="vrow"><span class="lab">Track</span><div class="chips trks">${tracks.map(x => `<button class="chip ${x.id === d.trackId ? 'on' : ''}" data-act="vsTrk" data-v="${x.id}">${esc(x.name)}</button>`).join('')}</div></div>
      <div class="vrow hc"><span class="lab">Fair play</span><div class="hcb"><div class="hct"><b id="hc-t">${d.ms ? `Head start: ${(d.ms / 1000).toFixed(1).replace('.0', '')} s for ${esc(forP?.name || '')}` : 'Level start'}</b><button class="lnk" data-act="vsFair">Suggested: ${fair.ms ? (fair.ms / 1000).toFixed(1).replace('.0', '') + ' s for ' + esc(all.find(x => x.id === fair.forId).name) : 'level'} (${fair.why})</button></div>
        <div class="hcs"><span style="--m:${opp.colours.main}">${esc(opp.name)}</span><input type="range" class="rng" id="hc" min="-15000" max="15000" step="500" value="${signed}" aria-label="Head start"><span style="--m:${p.colours.main}">${esc(p.name)}</span></div></div></div>`}</div>
    <div class="panel vs-r"><div class="fb-h"><b class="d">${d.board ? 'Family records' : esc(t.name)}</b><button class="lnk" data-act="vsBoard">${d.board ? 'This track' : 'All tracks'}</button></div>${d.board ? full : `<div class="fb">${rows}</div>
      <div class="vs-note">${!opp ? '' : d.kind === 'h2h' ? `${esc(p.name)} rides first, then ${esc(opp.name)} chases that run. Each rider gets a gate question from their own school year.` : oppGhost ? `You race ${esc(opp.name)}'s best run here (${fmtTime(oppGhost.timeMs, 2)}), shown as a ghost in their colours.` : `${esc(opp.name)} has not finished a run on this track yet, so there is no ghost to race. Try head to head.`}</div>`}
      <button class="btn pri big" data-act="vsGo" data-quiet="1" ${can ? '' : 'disabled'}>${d.kind === 'h2h' ? `${esc(p.name)} to the gate` : 'Race the ghost'}</button></div></div>`;
  const hc = $('#hc'); if (hc) hc.addEventListener('input', () => { const v = +hc.value; d.ms = Math.abs(v); d.forId = v >= 0 ? p.id : opp.id; $('#hc-t').textContent = d.ms ? `Head start: ${(d.ms / 1000).toFixed(1).replace('.0', '')} s for ${v >= 0 ? p.name : opp.name}` : 'Level start'; audio.tick(); });
};
const vsRe = fn => t => { fn(t); const x = $('.trks')?.scrollLeft; screens.versus(); if ($('.trks')) $('.trks').scrollLeft = x; $('.body').classList.remove('in'); };
actions.vsKind = vsRe(t => { vsDraft.kind = t.dataset.v; });
actions.vsOpp = vsRe(t => { vsDraft.opp = t.dataset.v; vsDraft.ms = null; });
actions.vsTrk = vsRe(t => { vsDraft.trackId = t.dataset.v; vsDraft.ms = null; });
actions.vsFair = vsRe(() => { vsDraft.ms = null; });
actions.vsBoard = vsRe(() => { vsDraft.board = !vsDraft.board; });
actions.vsGo = () => { const d = vsDraft, p = store.current(), opp = store.profiles().find(x => x.id === d.opp); if (!opp) return;
  state.mode = 'timetrial'; state.trackId = d.trackId; audio.select();
  state.vs = d.kind === 'h2h' ? { live: true, kind: 'h2h', stage: 1, a: p.id, b: opp.id, delayMs: d.ms || 0, forId: d.forId, ghost: null, ghostOf: null, trackId: d.trackId }
    : { live: true, kind: 'ghost', stage: 2, a: opp.id, b: p.id, delayMs: d.ms || 0, forId: d.forId, ghost: store.ghostOf(opp, d.trackId), ghostOf: opp.id, aMs: store.ghostOf(opp, d.trackId).timeMs, trackId: d.trackId };
  go('gate'); };
async function vsFinish(vs, e, track, medal) {
  const rec = store.recordResult(track.id, 'timetrial', { timeMs: e.timeMs - (vs.holdMs || 0), medal, trickPoints: e.trickPoints, prize: 0 });
  hud.freeze(); hud.banner('Run complete', 'final', 1300); audio.setEngine({ rpm0to1: 0.1, load0to1: 0, speed0to1: 0.2 }); audio.music(null);
  await wait(1300); audio.stopEngine(); hud.hide(); try { game.resume(); } catch (x) {} hero('hub');
  if (vs.kind === 'h2h' && vs.stage === 1) { vs.aMs = e.timeMs; vs.ghost = e.ghost && e.ghost.x ? e.ghost : null; vs.ghostOf = vs.a; vs.live = false; state.vs = vs; return go('handover', vs); }
  vs.bMs = e.timeMs - (vs.holdMs || 0); vs.live = false; state.vs = null; go('vsresult', vs);
}
// pass the phone: rider A is done, rider B takes over (and becomes the current rider, so the question is from B's year)
screens.handover = vs => {
  const a = store.profiles().find(x => x.id === vs.a), b = store.profiles().find(x => x.id === vs.b); if (!a || !b) return go('hub');
  setBg(sc.on ? 'livedim' : 'dim'); screen.className = 'vs5 hand';
  const forB = vs.forId === b.id;
  screen.innerHTML = `<div class="hand-c"><div class="eyebrow">Head to head · ${esc(G.TRACKS.find(t => t.id === vs.trackId).name)}</div>
    <div class="hand-a">${riderArt(a)}<div><span class="lab">${esc(a.name)} set</span><b class="d">${fmtTime(vs.aMs, 2)}</b></div></div>
    <h2 class="d">Pass the phone to <em style="color:${lightOr(b.colours.main)}">${esc(b.name)}</em></h2>
    <p>${vs.delayMs ? (forB ? `${esc(b.name)} gets a ${secs(vs.delayMs).replace('.00', '').replace('.0 ', ' ')} head start: ${esc(a.name)}'s ghost waits on the line.` : `${esc(a.name)}'s ghost sets off ${secs(vs.delayMs).replace('.00', '').replace('.0 ', ' ')} early. Chase it down.`) : 'Level start. First across the line wins.'}</p>
    <button class="btn pri big" data-act="vsB" data-quiet="1">${esc(b.name)} is ready</button></div>`;
  state.vs = vs;
};
actions.vsB = () => { const vs = state.vs; if (!vs) return go('hub'); store.select(vs.b); vs.stage = 2; vs.live = true; state.mode = 'timetrial'; state.trackId = vs.trackId; audio.select(); go('gate'); };
screens.vsresult = vs => {
  const ps = store.profiles();
  if (!vs) { if (ps.length < 2) return go('versus'); vs = { kind: 'h2h', a: ps[0].id, b: ps[1].id, aMs: 63900, bMs: 66100, delayMs: 3000, forId: ps[1].id, trackId: G.TRACKS[0].id, demo: true }; }   // demo data for ?screen=vsresult
  const a = ps.find(x => x.id === vs.a), b = ps.find(x => x.id === vs.b); if (!a || !b) return go('hub');
  // the head start is taken off the time of the rider who was given it; the smaller adjusted time wins
  const adjA = vs.aMs - (vs.forId === a.id ? vs.delayMs : 0), adjB = vs.bMs - (vs.forId === b.id ? vs.delayMs : 0), aWins = adjA < adjB, margin = Math.abs(adjA - adjB), dead = margin < 10;
  const w = aWins ? a : b, l = aWins ? b : a, track = G.TRACKS.find(t => t.id === vs.trackId);
  if (!vs.demo && !vs.counted && !dead) { vs.counted = true; store.addWin(w.id); const cur = store.current(); if (cur) store.update(pp => { pp.money += pp.id === w.id ? 250 : 100; }); }
  setBg(sc.on ? 'livedim' : 'dim'); screen.className = 'vs5 vres';
  const card = (x, ms, adj, win) => `<div class="vc ${win ? 'win' : ''}" style="--m:${x.colours.main}"><div class="rd">${riderArt(x)}</div><div class="blk"><b>${win ? 1 : 2}</b></div><span class="who">${esc(x.name)}</span><b class="tm">${fmtTime(ms, 2)}</b>${vs.delayMs && vs.forId === x.id ? `<small>${fmtTime(adj, 2)} with the ${secs(vs.delayMs).replace('.00', '').replace('.0 ', ' ')} head start</small>` : '<small>&nbsp;</small>'}</div>`;
  screen.innerHTML = `${topbar('Family race <b>result</b>')}<div class="vres-b"><div class="vres-h"><span class="eyebrow">${esc(track.name)} · ${vs.kind === 'h2h' ? 'head to head' : 'ghost race'}</span>
      <h2 class="d">${dead ? 'Dead heat!' : `<em style="color:${lightOr(w.colours.main)}">${esc(w.name)}</em> wins`}</h2><div class="mg">${dead ? 'Nothing in it. Go again' : `by ${secs(margin)}${vs.delayMs ? ' on fair-play time' : ''}`}</div></div>
    <div class="vcs">${aWins ? card(a, vs.aMs, adjA, !dead) + card(b, vs.bMs, adjB, false) : card(b, vs.bMs, adjB, !dead) + card(a, vs.aMs, adjA, false)}</div></div>
    <div class="foot"><button class="btn" data-act="nav" data-to="versus">Family records</button><button class="btn" data-act="nav" data-to="hub">Done</button><button class="btn pri big" data-act="vsAgain" data-quiet="1">${vs.kind === 'h2h' ? `Rematch: ${esc(l.name)} goes first` : 'Rematch'}</button></div>`;
  state.vsLast = { vs, loser: l.id, winner: w.id };
  audio.medal(3); setTimeout(() => { if (current === 'vsresult') audio.cheer?.(1); }, Q.has('fast') ? 50 : 400); confetti(90); buzz([30, 60, 30, 60, 120]);
};
actions.vsAgain = () => { const L = state.vsLast; if (!L) return go('versus'); const vs = L.vs, first = vs.kind === 'h2h' ? L.loser : vs.b, second = first === vs.a ? vs.b : vs.a;
  store.select(first); state.mode = 'timetrial'; state.trackId = vs.trackId; audio.select();
  if (vs.kind === 'h2h') state.vs = { live: true, kind: 'h2h', stage: 1, a: first, b: second, delayMs: vs.delayMs, forId: vs.forId, ghost: null, ghostOf: null, trackId: vs.trackId };
  else { const opp = store.profiles().find(x => x.id === vs.a), g = store.ghostOf(opp, vs.trackId); if (!g) return go('versus'); state.vs = { ...vs, live: true, stage: 2, ghost: g, aMs: g.timeMs, counted: false, bMs: null }; }
  go('gate'); };

// ---------- workshop: one hands-on job ----------
screens.workshop = () => {
  const p = store.current(); if (!p) return go('profiles'); setBg('dim');
  const z = makePuzzle(Q.get('year') || p.year, Q.get('puzzle'));
  const v = vehicle(p.vehicle), base = store.statsFor(p, v, false)[z.stat], scv = p.vehicle === 'scooter';
  const HOT = { tyres: z.rear ? (scv ? [30, 78, 11] : [28, 70, 19]) : scv ? [92, 78, 11] : [94, 70, 19], sprocket: scv ? [30, 78, 11] : [28, 70, 10], fuel: scv ? [60, 72, 10] : [53, 45, 11], bolts: scv ? [84, 44, 10] : [60, 60, 11], pay: scv ? [60, 74, 12] : [66, 58, 12] }[z.kind];
  const PART = { tyres: z.rear ? 'Rear tyre' : 'Front tyre', sprocket: 'Rear sprocket', fuel: 'Nitro bottle', bolts: 'Cylinder head', pay: 'New part' }[z.kind];
  screen.className = 'wk5';
  screen.innerHTML = `${topbar('Work<b>shop</b> · ' + esc(z.title))}<div class="body in">
    <div class="panel wz-bike"><span class="lab">Job on ${esc(p.name)}'s ${esc(v.name.toLowerCase())}</span><div class="wb-art">${riderArt(p, { rider: false, stand: true, hot: HOT })}</div>
      <b class="wb-part">${PART}</b><div class="wb-stat"><span>${STAT_LABEL[z.stat]}</span><div class="sbar"><i class="bo" style="width:${base * 100}%"></i><i style="width:${base * 100}%"></i></div><em id="wb-pc">+${Math.round(BONUS * 100)}% if you get it right</em></div></div>
    <div class="panel wz"><div class="story">${esc(z.story)}</div><div class="wz-w">${z.html}</div></div></div>
    <div class="foot wz-f"><div class="verdict" id="wz-v"></div><span style="flex:1"></span>
      <button class="btn sm" data-act="next" id="wz-skip">Skip</button><button class="btn pri big" id="wz-go" data-quiet="1">${z.kind === 'bolts' ? 'Tap the bolts' : 'Check it'}</button></div>`;
  const won = () => { const bk = $('.wz-bike'); bk.classList.add('won'); $('.wz-bike .bo').style.width = Math.min(100, (base + BONUS) * 100) + '%'; $('#wb-pc').textContent = `+${Math.round(BONUS * 100)}% ${STAT_LABEL[z.stat]} fitted for the next race`; const h = $('.wz-bike .hot'); if (h) { const b = h.getBoundingClientRect(); burst(b.left + b.width / 2, b.top + b.height / 2, 18, ['#5fe08a', '#ffc83d', '#fff']); } };
  let tries = 0, over = false; const vEl = $('#wz-v'), goB = $('#wz-go');
  const finish = res => {
    if (over) return; tries++;
    if (tries === 1) store.recordAnswer('Workshop: ' + z.topic, res.right);
    if (res.right) { over = true; store.update(pp => { pp.bonus = { stat: z.stat, amount: BONUS }; }); audio.right(); audio.upgrade(); buzz([20, 40, 60]);
      vEl.className = 'verdict ok'; vEl.innerHTML = `<span>Spot on. ${esc(res.working)}</span>`; won(); $('.wz').classList.add('won'); }
    else if (tries < 2 && z.kind !== 'bolts') { audio.wrong(); vEl.className = 'verdict no'; vEl.innerHTML = `<span>Not quite. Have one more go</span>`; $('.wz-w').animate([{ transform: 'translateX(-.4rem)' }, { transform: 'translateX(.4rem)' }, { transform: 'none' }], { duration: 220 }); return; }
    else { over = true; audio.wrong(); vEl.className = 'verdict no'; vEl.innerHTML = `<span>Not this time. Follow the steps</span>`; $('.wz-bike').classList.add('lost');
      // the method, step by step, beside the job (and on the jug itself when the job can show it)
      const steps = (res.steps && res.steps.length ? res.steps : String(res.working || '').split(/, so |, and |: | so /)).map(x => x.trim()).filter(Boolean);
      $('.wz .story').insertAdjacentHTML('afterend', `<ol class="how"><li class="hh">Here is how</li>${steps.map((x, k) => `<li style="--d:${0.15 + k * 0.5}s"><i>${k + 1}</i>${esc(x[0].toUpperCase() + x.slice(1))}</li>`).join('')}</ol>`); $('.wz').classList.add('showhow'); try { w.reveal?.(); } catch (x) {} $('#wb-pc').textContent = 'No tune this time'; }
    $('.wz-w').classList.add('locked'); $('#wz-skip').hidden = true; goB.textContent = 'Next event'; goB.dataset.act = 'next'; goB.onclick = null;
  };
  const w = z.mount($('.wz-w'), { sound: audio, auto: finish });
  if (z.kind === 'bolts') goB.disabled = true;
  goB.onclick = e => { if (over) return; e.stopPropagation(); audio.click(); finish(w.check()); };
  window.__wz = { z, w, finish };
};
actions.next = () => {
  const p = store.current(), i = Math.max(0, G.TRACKS.findIndex(t => t.id === state.trackId)), n = G.TRACKS[i + 1];
  if (n && unlocked(p, i + 1) && (p.best[G.TRACKS[i].id]?.medal || 0) >= 1) state.trackId = n.id;
  go('tracks');
};

// ---------- trick book ----------
// the game names a landing by what was in it ("Superman Backflip"), so a trick counts as landed when its name appears in any landing
function trickList(p) {
  const got = p.tricks || {}, keys = Object.keys(got).map(k => [k.toLowerCase(), got[k]]), seen = new Map();
  for (const t of G.TRICKS) { const e = seen.get(t.name); if (e) { e.vehicles = [...new Set([...e.vehicles, ...(t.vehicles || [])])]; continue; }
    const n = t.name.toLowerCase(), h = (t.holdName || '').toLowerCase();
    seen.set(t.name, { ...t, vehicles: [...(t.vehicles || [])], count: keys.reduce((a, [k, c]) => a + (k.includes(n) || (h && k.includes(h)) ? c : 0), 0), held: h ? keys.some(([k]) => k.includes(h)) : false }); }
  return [...seen.values()].sort((a, b) => a.points - b.points);
}
const ARROW = { up: 'M12 19V5M5 12l7-7 7 7', down: 'M12 5v14M5 12l7 7 7-7', left: 'M19 12H5M12 5l-7 7 7 7', right: 'M5 12h14M12 5l7 7-7 7' };
// the keys come from the game's own map (input.js KEYMAP), so the book can never disagree with the controls
const keyName = c => String(c || '').replace(/^Key|^Digit/, '').replace(/^Arrow(.*)$/, '$1 arrow');
const KEYNUM = new Proxy({ up: 'I', down: 'K', left: 'J', right: 'L' }, { get: (t, d) => { const m = G && G.KEYMAP, k = m && m['trick' + String(d)[0].toUpperCase() + String(d).slice(1)]; return k && k.length ? keyName(k[0]) : t[d]; } });
// a small pose picture per trick: the bike and a stick rider, bent to the trick's shape (drawn here; the game cannot render stills cheaply)
function poseArt(t, veh) {
  const n = (t.name + ' ' + t.id).toLowerCase(), flip = t.flip ? (/front/.test(n) ? 150 : -150) : 0, sc = veh === 'scooter';
  let bike = 0, body = [[50, 38], [56, 20]], arm = [70, 30], leg = [52, 52], frame = 0, head = [58, 13];   // hips -> shoulders, hand, foot
  if (/superman/.test(n)) { body = [[34, 22], [54, 24]]; arm = [70, 30]; leg = [14, 20]; head = [60, 20]; }
  else if (/no.?hand|nohander/.test(n)) { arm = [66, 4]; }
  else if (/tail ?whip|rewind/.test(n)) { frame = 55; body = [[52, 26], [58, 10]]; leg = [50, 40]; head = [60, 3]; }
  else if (/whip|table/.test(n)) { bike = -38; }
  else if (/can ?can|nac/.test(n)) { leg = [30, 30]; }
  else if (/heel|click/.test(n)) { body = [[50, 30], [58, 14]]; leg = [74, 14]; head = [58, 7]; }
  else if (/bar ?hop/.test(n)) { leg = [82, 24]; body = [[52, 32], [56, 15]]; head = [56, 8]; }
  else if (/bar ?spin/.test(n)) { arm = [64, 8]; }
  else if (/no ?foot/.test(n)) { leg = [34, 56]; }
  else if (/seat|grab/.test(n)) { body = [[40, 24], [56, 22]]; leg = [22, 30]; arm = [44, 38]; head = [62, 18]; }
  const wheels = sc ? '<circle cx="26" cy="62" r="6"/><circle cx="78" cy="62" r="6"/>' : '<circle cx="24" cy="56" r="12"/><circle cx="80" cy="56" r="12"/>';
  const fr = sc ? '<path d="M26 60H74L71 30M65 29h12"/>' : '<path d="M24 56L42 38H68L80 56M42 38L52 56H24M68 38L52 56M66 28l7 12"/>';
  return `<svg class="pose" viewBox="0 0 104 76" aria-hidden="true"><g transform="rotate(${flip + bike} 52 46)"><g class="pb" ${frame ? `transform="rotate(${frame} 76 40)"` : ''}>${wheels}${fr}</g>
    <g class="pr"><path d="M${body[0]}L${body[1]}L${arm}M${body[0]}L${leg}"/><circle cx="${head[0]}" cy="${head[1]}" r="6.500"/></g></g>${flip ? `<path class="pa" d="M88 20a40 40 0 0 ${flip < 0 ? 0 : 1}-30-14" /><path class="pa" d="M${flip < 0 ? '58 6l8-3M58 6l5 7' : '58 6l8-3M58 6l5 7'}"/>` : ''}</svg>`;
}
let kbSeen = false; addEventListener('keydown', e => { if (!e.target.closest?.('input')) kbSeen = true; }, { passive: true });
screens.tricks = () => {
  const p = store.current(); if (!p) return go('profiles');
  setBg(sc.on ? 'livedim' : 'dim');
  const mine = p.vehicle, list = trickList(p);
  const n = list.filter(t => t.count).length;
  screen.innerHTML = `${topbar('Trick <b>book</b>', 'hub')}<div class="tb-head"><div class="lab">${n} of ${list.length} landed</div><div class="tb-bar"><i style="width:${n / Math.max(1, list.length) * 100}%"></i></div></div>
    <div class="tbook in">${list.map(t => { const c = t.count, can = !t.vehicles || t.vehicles.includes(mine), dirs = String(t.input || '').split(/[+, ]+/).filter(d => ARROW[d]), spin = !dirs.length;
      const showKeys = kbSeen || !hud?.isTouch;
      return `<div class="panel tk ${c ? 'got' : ''} ${can ? '' : 'cant'}">${poseArt(t, (t.vehicles || []).includes(mine) ? mine : (t.vehicles || ['mx'])[0])}<div class="tk-in">${dirs.map(d => `<svg viewBox="0 0 24 24"><path d="${ARROW[d]}"/></svg>`).join('') || `<svg viewBox="0 0 24 24" ${/forward/.test(t.input) ? 'style="transform:scaleX(-1)"' : ''}><path d="M20 15a8 8 0 1 0-8 6"/><path d="M12 17v5l-4-2.500"/></svg>`}</div>
        <div class="tk-b"><b>${esc(t.name)}</b><span>${dirs.length ? (showKeys ? 'Press ' + dirs.map(d => KEYNUM[d]).join(' then ') + (hud?.isTouch ? ' or swipe ' + dirs.join(' then ') : '') : 'Swipe ' + dirs.join(' then ') + ' on TRICK') : /lean-(back|forward)/.test(t.input) ? 'Hold lean ' + (/back/.test(t.input) ? 'back' : 'forward') + ' in the air' + (/x2/.test(t.input) ? ', twice round' : ' for a full turn') : 'In the air'}</span><span class="vs">${t.holdName ? `<i class="${t.held ? 'hd' : ''}">Hold it: ${esc(t.holdName)}</i>` : (t.vehicles || []).map(x => esc(vehicle(x).name)).join(' · ')}</span></div>
        <div class="tk-p"><b>${t.points}</b><span>points</span><em>${c ? 'Landed ' + c + (c === 1 ? ' time' : ' times') : can ? 'Not landed yet' : (t.vehicles || []).map(x => esc(vehicle(x).name)).join(' and ') + ' only'}</em></div></div>`; }).join('')}</div>`;
};

// ---------- grown-ups ----------
screens.grownups = () => {
  setBg(sc.on ? 'livedim' : 'dim');
  const ps = store.profiles(), vol = audio.volumes;
  const col = p => { const tp = Object.entries(p.topics || {}).sort((a, b) => b[1].total - a[1].total), tot = tp.reduce((a, [, x]) => a + x.total, 0), rt = tp.reduce((a, [, x]) => a + x.right, 0);
    return `<div class="panel gu"><div class="gu-h">${plate(p, 'sm')}<div><b>${esc(p.name)}</b><span class="lab">${p.races} races · ${tot ? Math.round(rt / tot * 100) + '% right of ' + tot : 'no questions yet'}</span></div></div>
      <div class="gu-y"><span class="lab">School year</span><div class="chips">${YEARS.map(y => `<button class="chip ${y === p.year ? 'on' : ''}" data-act="guYear" data-id="${p.id}" data-v="${y}">${y}</button>`).join('')}</div></div>
      <button class="rm-g" data-act="rm" data-quiet="1" data-id="${p.id}" data-n="${esc(p.name)}">Remove rider</button><div class="gu-t">${tp.length ? tp.map(([name, x]) => { const k = x.right / Math.max(1, x.total); return `<div class="gt"><span>${esc(name)}</span><div class="gb"><i class="${k >= 0.8 ? 'hi' : k >= 0.5 ? 'mid' : 'lo'}" style="width:${Math.max(4, k * 100)}%"></i></div><b>${x.right}/${x.total}</b></div>`; }).join('') : '<div class="lab">Topics appear here after the first race</div>'}</div></div>`; };
  screen.innerHTML = `${topbar('For the <b>grown-ups</b>', store.current() ? 'hub' : 'profiles')}<div class="body gu-body in">${ps.map(col).join('') || '<div class="panel gu"><div class="lab">No riders yet</div></div>'}
    <div class="panel gu set"><b class="d">Sound</b><label><span class="lab">Music</span><input type="range" class="rng" min="0" max="1" step="0.05" value="${vol.music}" data-vol="music"></label><label><span class="lab">Effects</span><input type="range" class="rng" min="0" max="1" step="0.05" value="${vol.sfx}" data-vol="sfx"></label>
      <div class="gu-link"><b class="d">Set riders' names</b><span>The four built-in riders are Jasper, Grayson, Cooper and Lucas. You can change the names on this device. Open this link once on each device, with your own names (and school years if you like). The names stay on the device and the link cleans itself.</span>
        <code id="gu-url">${esc(location.origin + location.pathname)}?crew=Name1,Name2,Name3,Name4&amp;years=6,3,3,5</code><button class="btn sm" data-act="guCopy" data-quiet="1">Copy link</button></div>
      <p>Each race starts with one question from the rider's school year, and up to three quick nitro-gate questions come on the straights (they lean towards the facts a rider is slow or wrong on) (Australian Curriculum, Years 2 to 6). The workshop job after a race is a hands-on maths task. Bars show how many were right first go. Everything stays on this device.</p><a class="link cmhome" href="../">Back to Classmate</a></div></div>`;
  screen.querySelectorAll('[data-vol]').forEach(r => r.addEventListener('input', () => { audio.setVolume(r.dataset.vol, +r.value); if (r.dataset.vol === 'sfx') audio.tick(); }));
};
actions.guCopy = async t => { const txt = $('#gu-url').textContent; let ok = false; try { await navigator.clipboard.writeText(txt); ok = true; } catch (e) { try { const r = document.createRange(); r.selectNodeContents($('#gu-url')); const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r); ok = document.execCommand('copy'); } catch (x) {} }
  audio.chink?.(3); t.textContent = ok ? 'Copied' : 'Select and copy'; setTimeout(() => { if (t.isConnected) t.textContent = 'Copy link'; }, 2000); };
actions.guYear = t => { store.setYear(t.dataset.id, +t.dataset.v); const x = $('.gu-body').scrollLeft; screens.grownups(); $('.gu-body').scrollLeft = x; $('.gu-body').classList.remove('in'); };

// ---------- boot ----------
addEventListener('contextmenu', e => { if (!e.target.closest('input')) e.preventDefault(); });
addEventListener('pointerdown', () => audio.unlock(), { passive: true });
// ?auto : plays the whole loop by itself (new rider, gate question, race on the gas, results, workshop, next event). A test flag.
async function autoPlay() {
  let asked = null;
  for (;;) { await new Promise(r => setTimeout(r, 600)); try {
    if (current === 'title') { if (game) go(store.current() ? 'hub' : 'profiles'); }
    else if (current === 'profiles') { const ps = store.profiles(); if (ps.length) { store.select(ps[0].id); go('hub'); } else { store.pickCrew('c1', { year: +Q.get('year') || 0 }); go('hub'); } }
    else if (current === 'hub') { state.mode = 'race'; state.trackId = null; go('tracks'); }
    else if (current === 'tracks') go('gate');
    else if (current === 'gate') { const b = screen.querySelectorAll('.ab'), g = $('.gq'); if (b.length && g && g !== asked && g.classList.contains('live')) { asked = g; const k = [...b].findIndex(x => !x.disabled); if (k >= 0) { await new Promise(r => setTimeout(r, 800)); const right = window.__q?.answerIndex ?? 0; b[right].click(); } } }
    else if (current === 'race') { if (hud.gateOpen && window.__gq && !window.__gq.auto) { window.__gq.auto = 1; $('#hud .ga[data-i="' + window.__gq.answerIndex + '"]')?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); } const g = window.__rdr.game, air = $('#hud .t-trk')?.classList.contains('air'); g.setInput({ gas: 1, brake: 0, lean: 0, nitro: $('#hud .t-nit')?.classList.contains('ready'), trick: air && Math.random() < 0.3 ? 'up' : null }); }
    else if (current === 'results') go('workshop');
    else if (current === 'workshop') { if (window.__wz && !$('#wz-go').dataset.act) window.__wz.finish({ right: true, working: 'auto run' }); else actions.next(); }
  } catch (e) { console.warn('auto', e); } }
}
if (Q.has('auto')) autoPlay();
document.body.dataset.scr = current = 'title';
screens.title();
gameReady = loadGame().then(() => {
  const j = Q.get('screen'); // test hook: ?screen=garage
  if (j && screens[j] && (store.current() || j === 'profiles' || j === 'title' || j === 'grownups')) go(j);
}).catch(e => { console.error(e); const t = $('.tap'); if (t) t.textContent = 'Could not load. Reload to try again'; });
