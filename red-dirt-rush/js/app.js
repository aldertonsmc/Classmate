// Good 2 Win: screens and flow around the race.
import { store, STATS, MAX_UPGRADE, UPGRADE_STEP, upgradeCost } from './store.js';
import { audio, buzz } from './audio.js';
import { createShowcase } from './garage3d.js';
import { makeQuestion, timeLimit, YEARS } from './questions.js';
import { makePuzzle, BONUS, STAT_LABEL } from './workshop.js';
import { createHud, fmtTime } from './hud.js';

const Q = new URLSearchParams(location.search);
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
  try { game = await mod.createGame(canvasHost(), { quality: store.settings.quality || 'auto', onProgress: prog }); }
  catch (e) {
    console.warn('createGame failed, using the stub:', e);
    const old = canvasHost(), c = document.createElement('canvas'); c.id = 'game'; old.replaceWith(c);   // a fresh canvas: the old one may hold a WebGL context
    G = await import('./game-stub.js'); game = await G.createGame(c, { onProgress: prog });
  }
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
  try { game.preload?.(); } catch (e) {}
  game.on('trick', e => { if (raceCtx && e.state === 'landed' && e.landed && e.landed !== 'crash' && e.name) store.recordTrick(e.name); });
  if (!G.IS_STUB) { try { const inp = await import('./input.js'); inp.attachKeyboard ? inp.attachKeyboard(kbGame) : stubKeys(kbGame); } catch (e) { stubKeys(kbGame); } } else stubKeys(kbGame);
  const t = $('.tap'); if (t) { t.textContent = 'Tap to start'; t.classList.add('ready'); } $('.load')?.classList.add('done');
  window.__rdr = { game: via('kb'), G, store, go, audio, hud };
  if (current === 'title' && hero('title')) setBg('live');
}
function stubKeys(game) { // simple keyboard when core's input.js is absent
  const k = {}; const send = () => game.setInput({ gas: k.ArrowRight || k.ArrowUp || k.w ? 1 : 0, brake: k.ArrowDown || k.s ? 1 : 0, lean: (k.d ? 1 : 0) - (k.a ? 1 : 0), nitro: !!k[' '], trick: k['1'] ? 'up' : k['2'] ? 'down' : k['3'] ? 'left' : k['4'] ? 'right' : null });
  addEventListener('keydown', e => { if (e.target.tagName === 'INPUT') return; k[e.key] = true; send(); }); addEventListener('keyup', e => { k[e.key] = false; send(); });
}

// ---------- screen plumbing ----------
let current = '', state = { mode: 'race', trackId: null, garageVehicle: null };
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
// put the rider's own bike on the hero camera; false when the game has no showcase (then the screens use still art)
function hero(kind, vehicleId) {
  if (!game) return false;
  const p = store.current();
  return sc.show(game, { vehicle: vehicleId || p?.vehicle || 'mx', colours: p ? { ...p.colours } : { main: '#ff7a3d', accent: '#ffffff', dark: '#15181d', helmet: '#ff7a3d' }, number: p?.number || '2', plain: kind !== 'garage', shift: kind === 'garage' ? -0.46 : kind === 'hub' ? 0.34 : 0.4, radius: kind === 'garage' ? ((vehicleId || p?.vehicle) === 'mx' ? 6.9 : 6.1) : undefined });
}
function topbar(title, back) {
  const p = store.current();
  return `<div class="top">${back ? `<button class="ib" data-act="nav" data-to="${back}" aria-label="Back">${IC.back}</button>` : ''}<h2>${title}</h2><span class="sp"></span>
    ${p ? `<span class="pill">${esc(p.name)}<b>Yr ${p.year}</b></span><span class="pill money">Prize money<b>$${p.money}</b></span>` : ''}
    <button class="ib" data-act="mute" aria-label="Sound">${audio.muted ? IC.mute : IC.snd}</button></div>`;
}
const plate = (p, cls = '') => `<div class="plate ${cls}" style="--m:${p.colours.main};--a:${p.colours.accent === p.colours.main ? '#fff' : lightOr(p.colours.accent)}">${esc(p.number)}</div>`;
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
const holdBtn = () => `<button class="hold" id="hold" aria-label="Grown-ups: hold for 2 seconds"><i></i><span>Grown-ups: hold 2 s</span></button>`;
function wireHold() {
  const b = $('#hold'); if (!b) return; let tm = 0; const ms = Q.has('fast') ? 300 : 2000;
  const stop = () => { clearTimeout(tm); b.classList.remove('on'); };
  b.style.setProperty('--ms', ms + 'ms');
  b.addEventListener('pointerdown', e => { e.preventDefault(); b.classList.add('on'); tm = setTimeout(() => { stop(); audio.select(); go('grownups'); }, ms); });
  ['pointerup', 'pointerleave', 'pointercancel'].forEach(n => b.addEventListener(n, stop));
}
const TREAD = `<svg class="tread" viewBox="0 0 600 26" preserveAspectRatio="none" aria-hidden="true"><defs><pattern id="tp" width="22" height="26" patternUnits="userSpaceOnUse"><path d="M2 2l9 6 9-6v5l-9 6-9-6zM2 15l9 6 9-6v5l-9 6-9-6z" fill="currentColor"/></pattern><linearGradient id="tf" x1="0" x2="1"><stop offset="0" stop-color="#fff"/><stop offset=".7" stop-color="#fff" stop-opacity=".7"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient><mask id="tm"><rect width="600" height="26" fill="url(#tf)"/></mask></defs><rect width="600" height="26" fill="url(#tp)" mask="url(#tm)"/></svg>`;
const wordmark = (cls = '') => `<div class="wm ${cls}" role="img" aria-label="Good 2 Win"><span class="sl"></span><span class="g">Good</span><span class="two">2</span><span class="w">Win</span>${TREAD}</div>`;
const BADGE = `<div class="badge"><svg viewBox="0 0 24 24"><path d="M12 2l2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 15.6 6.6 18.5l1.2-6L3.3 8.3l6.1-.7z"/></svg><div><small>Season one</small><b>Red Dirt Rush</b><small>Championship</small></div></div>`;

// ---------- title ----------
screens.title = () => {
  setBg(hero('title') ? 'live' : 'on');
  screen.className = 'title';
  screen.innerHTML = `<div class="logo">${wordmark()}<div class="sub">${BADGE}<span class="tagline">Outback motocross · BMX · scooter</span></div></div>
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
function riderArt(p) {
  const c = p.colours, m = c.main, a = lightOr(c.accent === c.main ? '#ffffff' : c.accent), h = c.helmet || m, sc = p.vehicle === 'scooter', bmx = p.vehicle === 'bmx';
  const wheels = sc ? '<circle cx="30" cy="78" r="8"/><circle cx="92" cy="78" r="8"/>' : `<circle cx="28" cy="70" r="${bmx ? 14 : 16}"/><circle cx="94" cy="70" r="${bmx ? 14 : 16}"/>`;
  const frame = sc ? `<path d="M30 76H88L84 40" fill="none" stroke="${m}" stroke-width="6" stroke-linecap="round"/><path d="M78 38h12" stroke="${a}" stroke-width="5" stroke-linecap="round"/>`
    : `<path d="M28 70L48 46H78L94 70M48 46L60 70H28M78 46L60 70" fill="none" stroke="${m}" stroke-width="${bmx ? 5 : 7}" stroke-linejoin="round" stroke-linecap="round"/><path d="M76 36l8 12" stroke="${a}" stroke-width="5" stroke-linecap="round"/>${bmx ? '' : `<path d="M40 42h26l-4 8H44z" fill="${a}"/><path d="M14 58l22-10 6 6-20 8z" fill="${m}"/>`}`;
  return `<svg class="rart" viewBox="0 0 122 92" aria-hidden="true"><ellipse cx="61" cy="88" rx="48" ry="3.500" fill="#0006"/><g fill="none" stroke="#15181d" stroke-width="6">${wheels}</g><g fill="none" stroke="#cfd6de" stroke-width="1.500">${wheels}</g>${frame}
    <path d="M52 ${sc ? 44 : 40}L58 20L74 24L80 ${sc ? 40 : 38}" fill="none" stroke="${m}" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/><path d="M54 ${sc ? 44 : 42}L${sc ? 56 : 60} ${sc ? 72 : 62}" stroke="#15181d" stroke-width="8" stroke-linecap="round"/>
    <circle cx="62" cy="12" r="10.500" fill="${h}" stroke="#0b0d10" stroke-width="1.500"/><path d="M63 9h10v6H65z" fill="#0b0d10"/><path d="M53 10a9.500 9.500 0 0 1 9-8" stroke="${a}" stroke-width="2.500" fill="none"/>
    <rect x="52" y="24" width="15" height="11" rx="2" fill="#fff" transform="rotate(12 60 30)"/><text x="59.500" y="33" text-anchor="middle" font-family="Barlow Condensed" font-weight="800" font-size="9" fill="#15181d" transform="rotate(12 60 30)">${esc(p.number)}</text></svg>`;
}
screens.profiles = () => {
  setBg('dim');
  const ps = store.profiles();
  const slots = [0, 1, 2, 3].map(i => {
    const p = ps[i];
    if (!p) return i === ps.length ? `<button class="panel slot new" data-act="newRider"><div class="plus">+</div><div class="lab">New rider</div></button>` : '';
    const m = medalCount(p);
    return `<div class="panel slot" data-act="pick" data-id="${p.id}" role="button" tabindex="0" style="--m:${p.colours.main}">${riderArt(p)}<div class="nm">${esc(p.name)}</div><div class="lab">Year ${p.year} · $${p.money}</div>
      <div class="medals"><i class="dot m3"></i>${m[3]} <i class="dot m2"></i>${m[2]} <i class="dot m1"></i>${m[1]}</div><button class="rm" data-act="rm" data-id="${p.id}">Remove</button></div>`;
  }).join('');
  screen.innerHTML = `${topbar('Who is <b>riding?</b>', 'title')}<div class="slots in">${slots}</div><div class="foot">${store.persistent ? '' : '<div class="lab">Saving is switched off in this browser, so progress lasts until you close the tab</div>'}<span style="flex:1"></span>${holdBtn()}</div>`;
  wireHold();
};
actions.pick = t => { store.select(t.dataset.id); audio.select(); go('hub'); };
actions.rm = t => { if (t.dataset.sure) { store.removeProfile(t.dataset.id); go('profiles'); } else { t.dataset.sure = 1; t.textContent = 'Tap again to remove'; t.style.color = '#ff5a4d'; } };
let draft = null;
actions.newRider = () => { draft = { name: '', year: 4, number: String(1 + Math.floor(Math.random() * 98)), main: PALETTE[store.profiles().length % 8], accent: '#ffffff' }; go('editor'); };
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
  screen.innerHTML = `${topbar(wordmark('mini'))}<div class="body">
    <div class="menu in">
      <button class="mi first" data-act="mode" data-v="race"><b>Championship</b><span>Red Dirt Rush · ${m[1] + m[2] + m[3]} of ${total} events medalled</span></button>
      <button class="mi" data-act="mode" data-v="timetrial"><b>Time trial</b><span>Just you and the clock. Beat your best</span></button>
      <button class="mi" data-act="nav" data-to="garage"><b>Garage</b><span>Bikes, colours, number and upgrades</span></button>
      <button class="mi" data-act="nav" data-to="tricks"><b>Trick book</b><span>${landed} of ${tl.length} tricks landed</span></button>
      <button class="mi" data-act="nav" data-to="profiles"><b>Change rider</b><span>Up to four riders on this device</span></button>
    </div>
    <div class="panel card ${live ? 'slim' : ''}" style="animation:rise .5s .2s both">${live ? '' : `<div class="veh"><img src="art/${v.id}.webp" alt="" style="filter:${tint(p.colours.main)}"></div>`}
      <div class="row">${plate(p, 'sm')}<div><div class="nm">${esc(p.name)}</div><div class="lab">${esc(v.name)}</div></div><span style="flex:1"></span>
      <div class="medals"><i class="dot m3"></i>${m[3]} <i class="dot m2"></i>${m[2]} <i class="dot m1"></i>${m[1]}</div></div>
      ${p.bonus ? `<div class="tune">Workshop tune ready: +${Math.round(p.bonus.amount * 100)}% ${STAT_LABEL[p.bonus.stat]}</div>` : ''}</div></div><div class="hubfoot">${holdBtn()}</div>`;
  wireHold();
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
  screen.innerHTML = `${topbar('The <b>garage</b>', 'hub')}<div class="body ${arg.quiet ? '' : 'in'}">
    <div class="gar-l"><div class="tabs">${G.VEHICLES.map(x => `<button class="tab ${x.id === v.id ? 'on' : ''}" data-act="veh" data-v="${x.id}">${esc(x.name)}</button>`).join('')}</div>
      <div class="stage ${live ? 'live' : ''}">${live ? '' : `<img src="art/${v.id}.webp" alt="${esc(v.name)}" style="filter:${tint(p.colours.main)}">`}
        <div class="cap"><b>${esc(v.name)}</b><span>${esc(v.blurb || '')}</span></div></div></div>
    <div class="panel gar-r">${stats}${p.bonus ? `<div class="lab" style="color:var(--ok)">Workshop tune: +${Math.round(p.bonus.amount * 100)}% ${STAT_LABEL[p.bonus.stat]} next race</div>` : ''}<hr>
      ${row('Frame', 'main')}${row('Trim', 'accent')}${row('Helmet', 'helmet')}
      <div class="crow"><span class="lab n">Number</span><div class="numpick"><button class="ib" data-act="num" data-d="-1" data-quiet="1" aria-label="Number down">${IC.back}</button>${plate(p, 'sm')}<button class="ib flip" data-act="num" data-d="1" data-quiet="1" aria-label="Number up">${IC.back}</button></div><span style="flex:1"></span>
        <button class="btn ${chosen ? '' : 'pri'}" data-act="ride" data-quiet="1" ${chosen ? 'disabled' : ''}>${chosen ? 'Your ride' : 'Ride this one'}</button></div></div></div>`;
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
// swapping vehicles: the old model is hidden at once behind a dust curtain, and the new one drops in when it has loaded
let swapN = 0;
actions.veh = t => { if (t.dataset.v === state.garageVehicle) return; const n = ++swapN; document.body.classList.add('swapping'); state.garageVehicle = t.dataset.v; audio.whoosh?.();
  requestAnimationFrame(() => { screens.garage({ quiet: 1 }); const done = () => { if (n !== swapN) return; try { game.renderOnce?.(); } catch (e) {} requestAnimationFrame(() => requestAnimationFrame(() => { if (n !== swapN) return; document.body.classList.remove('swapping'); document.body.classList.add('swapped'); audio.thud?.(0.5); setTimeout(() => document.body.classList.remove('swapped'), 700); })); };
    Promise.resolve(sc.pending).then(() => wait(120)).then(done, done); setTimeout(done, 6000); }); };
actions.ride = () => { store.update(p => { p.vehicle = state.garageVehicle; }); audio.select(); screens.garage({ quiet: 1 }); };
actions.col = t => { store.update(p => { p.colours[t.dataset.k] = t.dataset.v; }); audio.chink(PALETTE.indexOf(t.dataset.v)); screens.garage({ quiet: 1 }); };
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
      ${regionArt(i, ri, t.region || '')}<div class="no">${String(i + 1).padStart(2, '0')}</div>${open ? `<div class="medal m${b.medal || 0}">${b.medal ? MEDAL[b.medal][0] : ''}</div>` : LOCK}
      <div class="nm">${esc(t.name)}</div><div class="rg">${open ? `${t.laps} laps · ${t.lengthM} m` : 'Medal on ' + esc(G.TRACKS[i - 1].name)}</div>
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
  { when: (e, c) => performance.now() - c.t0 > 250, key: 'gas', title: 'Hold GAS', touch: 'Keep your right thumb on GAS to ride', keys: 'Hold the right arrow (or W) to ride' },
  { when: (e, c) => e.progress > 0.012 && !e.airborne && performance.now() - c.t1 > 1800, key: 'back', title: 'Lean back', touch: 'Lean back up a jump to fly higher. Level out to land', keys: 'A leans back up a jump for more height. D leans forward' },
  { when: (e, c) => e.airborne && performance.now() - c.t1 > 900, key: 'trick', title: 'Tap TRICK', touch: 'In the air, tap TRICK. Land it to bank the points', keys: 'In the air press 1, 2, 3 or 4. Land it to bank the points' },
  { when: e => e.nitro > 0.2 && !e.airborne, key: 'nitro', title: 'Hit NITRO', touch: 'Tricks fill NITRO. Use it on a straight', keys: 'Tricks fill nitro. Space bar on a straight' },
];
async function coachTick(e) {
  const c = coach; if (!c || c.busy || current !== 'race' || !raceCtx || raceCtx.token !== c.token || hud.paused) return;
  const st = COACH[c.step]; if (!st) { coach = null; return; }
  if (c.t1 == null) c.t1 = performance.now();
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
      v.innerHTML = `<span>${right ? (boost > 0.85 ? 'Holeshot! Full boost' : boost > 0.55 ? 'Nice. Big boost' : 'Correct. Boost ready') : (i < 0 ? 'Out of time. ' : 'So close. ') + esc(working)}</span>`;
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
  const p = store.current(), t = G.TRACKS.find(x => x.id === state.trackId), v = vehicle(p.vehicle), q = makeQuestion(Q.get('year') || p.year);
  const token = Math.random(), alive = () => raceCtx?.token === token;
  raceCtx = { track: t, mode: state.mode, startBoost: 0, token };
  screen.className = 'gate'; screen.innerHTML = ''; hud.hide(); audio.music(null); sc.off();
  const opts = boost => ({ trackId: t.id, mode: state.mode, laps: t.laps, player: { vehicle: v.id, colours: { ...p.colours }, number: p.number, name: p.name, stats: store.statsFor(p, v) },
    rivals: state.mode === 'race' ? 3 : 0, difficulty: Math.min(1, 0.1 + (t.difficulty - 1) * 0.2), startBoost: boost, ghost: state.mode === 'timetrial' && store.settings.ghost !== false ? (p.best[t.id]?.ghost || null) : null });
  const ready = () => new Promise(r => { let fired = false; readyCb = () => { if (!fired) { fired = true; r(); } }; setTimeout(readyCb, Q.has('fast') ? 300 : 2500); });
  let rd = ready();
  await game.resume?.(); await game.startRace(opts(0));
  await rd; if (!alive()) return;
  setBg('off'); audio.startEngine(v.id);
  await wait(500); if (!alive()) return;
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
  if (boost > 0.5) hud.message(boost > 0.85 ? 'Holeshot boost' : 'Start boost', 1400, 'up');
  await wait(900); if (current === 'race' && alive()) screen.innerHTML = '';
};
function restartRace() { coach = null; audio.stopEngine(); raceCtx = null; hud.hide(); go('gate'); }
function quitRace() { coach = null; audio.stopEngine(); raceCtx = null; hud.hide(); try { game.resume(); } catch (e) {} hero('hub'); go('tracks'); }

// ---------- results ----------
function medalFor(mode, track, e) {
  const par = track.parTimeMs, byTime = e.timeMs <= par.gold ? 3 : e.timeMs <= par.silver ? 2 : e.timeMs <= par.bronze ? 1 : 0;
  const byPos = mode === 'race' ? Math.max(0, 4 - e.position) : 0;
  return Math.max(byTime, byPos);
}
async function onFinish(e) {
  if (!raceCtx) return;
  const { track, mode, startBoost } = raceCtx; raceCtx = null; coach = null; hud.coachOff?.();
  const medal = medalFor(mode, track, e);
  const placePrize = mode === 'race' ? ([0, 400, 250, 150, 80][e.position] || 50) : 60 + medal * 60;
  const trickPrize = Math.min(300, Math.round((e.trickPoints || 0) / 50) * 5), perfectPrize = (e.perfectLandings || 0) * 10;
  const prize = placePrize + trickPrize + perfectPrize;
  const rec = store.recordResult(track.id, mode, { timeMs: e.timeMs, medal, trickPoints: e.trickPoints, prize });
  if (mode === 'timetrial' && rec.newBest && e.ghost && e.ghost.x) store.update(pp => { pp.best[track.id].ghost = e.ghost; });   // the game's own recording of the run, replayed as the ghost next time
  hud.freeze(); hud.banner(mode === 'race' ? (e.position === 1 ? 'Winner' : 'Finished ' + e.position + ORD(e.position)) : 'Run complete', 'final', 1500);
  audio.setEngine({ rpm0to1: 0.1, load0to1: 0, speed0to1: 0.2 }); audio.music(null);
  await wait(1500);
  audio.stopEngine(); hud.hide();
  go('results', { e, track, mode, medal, prize, rec, startBoost, parts: [[mode === 'race' ? 'Finish place' : 'Run', placePrize], ['Tricks', trickPrize], ['Perfect landings', perfectPrize]] });
}
const RIBBON = m => `<div class="gong m${m}"><i class="rb"></i><div class="medal big m${m}">${m ? MEDAL[m][0] : ''}</div></div>`;
screens.results = r => {
  const p = store.current();
  if (!r) { const tr = G.TRACKS[0]; r = { e: { position: 1, timeMs: 61230, bestLapMs: 29880, trickPoints: 4350, bestCombo: 4, perfectLandings: 5, results: [{ name: p.name, timeMs: 61230, isPlayer: true }, { name: 'Dusty', timeMs: 62900 }, { name: 'Bluey', timeMs: 64100 }, { name: 'Rocket', timeMs: 66000 }] }, track: tr, mode: 'race', medal: 3, prize: 885, rec: { newBest: true, prevBest: 62810 }, startBoost: 0.92, parts: [['Finish place', 400], ['Tricks', 435], ['Perfect landings', 50]] }; }   // demo data for ?screen=results
  setBg('livedim', 'play');
  const { e, track, mode, medal, prize, rec } = r;
  const delta = rec.prevBest != null ? e.timeMs - rec.prevBest : null, beat = rec.newBest && rec.prevBest != null;
  const res = (e.results || []).slice(0, 3), order = [1, 0, 2];
  const podium = mode === 'race' && res.length ? `<div class="podium">${order.map(k => res[k] ? `<div class="pd p${k + 1} ${res[k].isPlayer ? 'me' : ''}"><span class="who">${esc(res[k].name)}</span><span class="tm">${fmtTime(res[k].timeMs, 1)}</span><div class="blk"><b>${k + 1}</b></div></div>` : '<div class="pd"></div>').join('')}</div>` : '';
  screen.innerHTML = `${topbar(esc(track.name) + ' <b>' + (mode === 'race' ? 'result' : 'time trial') + '</b>')}<div class="body">
    <div class="res-l">${beat ? '<div class="nbflash"><span>New best</span></div>' : ''}
      <div class="res-m">${RIBBON(medal)}<div><div class="d mt" style="color:${['var(--dim)', 'var(--bronze)', 'var(--silver)', 'var(--gold)'][medal]}">${medal ? MEDAL[medal] + ' medal' : 'No medal this time'}</div>
      ${mode === 'race' ? `<div class="pos">${e.position}<small>${ORD(e.position)}</small><em>of ${Math.max(e.position, (e.results || []).length || 4)}</em></div>` : `<div class="pos tt">${fmtTime(e.timeMs, 2)}</div>`}</div></div>
      ${podium || (medal ? '' : '<div class="lab">Bronze is ' + fmtTime(track.parTimeMs.bronze) + '. You can do it</div>')}</div>
    <div class="panel res-r">
      <div class="rrow"><span>Time</span><b>${fmtTime(e.timeMs, 2)}${rec.newBest ? ' <i class="newbest">New best</i>' : ''}${delta != null ? `<em class="${delta <= 0 ? 'ok' : 'no'}">${delta <= 0 ? '−' : '+'}${(Math.abs(delta) / 1000).toFixed(2)} s on your best</em>` : '<em>first time set</em>'}</b></div>
      <div class="rrow"><span>Best lap</span><b>${fmtTime(e.bestLapMs, 2)}</b></div>
      <div class="rrow"><span>Tricks</span><b>${(e.trickPoints || 0).toLocaleString('en-AU')}<em>best combo x${e.bestCombo || 0} · ${e.perfectLandings || 0} perfect</em></b></div>
      <div class="rrow"><span>Gate start</span>${r.startBoost > 0 ? `<b>${Math.round(r.startBoost * 100)}%<em>holeshot boost</em></b>` : '<b class="soft">Missed<em>nail the question next time for a boost</em></b>'}</div>
      <div class="rrow tot"><span>Prize money<small id="pz-n"></small></span><b id="prize">$0</b></div>
    </div></div>
    <div class="foot"><button class="btn" data-act="retry">Race again</button><button class="btn pri big" data-act="nav" data-to="workshop">To the workshop</button></div>`;
  audio.medal(medal); if (medal) buzz([30, 60, 30, 60, 120]);
  // prize money counts up part by part
  const el = $('#prize'), note = $('#pz-n'), parts = (r.parts || [['', prize]]).filter(x => x[1] > 0), t0 = performance.now(); let n = 0;
  const step = () => { if (current !== 'results' || !el.isConnected) return; const k = Math.min(1, (performance.now() - t0 - 900) / (Q.has('fast') ? 200 : 1700));
    if (k > 0) { const val = Math.round(prize * (1 - (1 - k) ** 2)); el.textContent = '$' + val; let acc = 0; const cur = parts.find(x => (acc += x[1]) >= val) || parts[parts.length - 1]; if (cur && cur[0]) note.textContent = k < 1 ? cur[0] + ' +$' + cur[1] : ''; if (++n % 4 === 0 && k < 1) audio.coin(n / 4); }
    if (k < 1) requestAnimationFrame(step); else { el.animate([{ transform: 'scale(1.35)' }, { transform: 'none' }], { duration: 350 }); audio.chink(4); } };
  step();
};
actions.retry = () => go('gate');

// ---------- workshop: one hands-on job ----------
screens.workshop = () => {
  const p = store.current(); if (!p) return go('profiles'); setBg('dim');
  const z = makePuzzle(Q.get('year') || p.year, Q.get('puzzle'));
  screen.innerHTML = `${topbar('Work<b>shop</b> · ' + esc(z.title))}<div class="body in">
    <div class="panel wz"><div class="story">${esc(z.story)}</div><div class="wz-w">${z.html}</div></div></div>
    <div class="foot wz-f"><div class="reward"><svg viewBox="0 0 24 24"><path d="M14.5 3a5 5 0 0 0-4.6 6.9L3 16.8V21h4.2l6.9-6.9A5 5 0 0 0 21 9.5c0-.6-.1-1.200-.3-1.700L17.500 11 14 10l-1-3.500 3.200-3.200A5 5 0 0 0 14.500 3z"/></svg><span>Do the job right for</span><b>+${Math.round(BONUS * 100)}% ${STAT_LABEL[z.stat]}</b><span>next race</span></div>
      <div class="verdict" id="wz-v"></div><span style="flex:1"></span>
      <button class="btn sm" data-act="next" id="wz-skip">Skip</button><button class="btn pri big" id="wz-go" data-quiet="1">${z.kind === 'bolts' ? 'Tap the bolts' : 'Check it'}</button></div>`;
  let tries = 0, over = false; const v = $('#wz-v'), goB = $('#wz-go');
  const finish = res => {
    if (over) return; tries++;
    if (tries === 1) store.recordAnswer('Workshop: ' + z.topic, res.right);
    if (res.right) { over = true; store.update(pp => { pp.bonus = { stat: z.stat, amount: BONUS }; }); audio.right(); audio.upgrade(); buzz([20, 40, 60]);
      v.className = 'verdict ok'; v.innerHTML = `<span>Spot on. ${esc(res.working)}</span>`; $('.reward').classList.add('won'); $('.reward span').textContent = 'Tuned:'; $('.wz').classList.add('won'); }
    else if (tries < 2 && z.kind !== 'bolts') { audio.wrong(); v.className = 'verdict no'; v.innerHTML = `<span>Not quite. Have one more go</span>`; $('.wz-w').animate([{ transform: 'translateX(-.4rem)' }, { transform: 'translateX(.4rem)' }, { transform: 'none' }], { duration: 220 }); return; }
    else { over = true; audio.wrong(); v.className = 'verdict no'; v.innerHTML = `<span>Here is how: ${esc(res.working)}</span>`; $('.reward').classList.add('lost'); }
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
const KEYNUM = { up: 1, down: 2, left: 3, right: 4 };
screens.tricks = () => {
  const p = store.current(); if (!p) return go('profiles');
  setBg(sc.on ? 'livedim' : 'dim');
  const mine = p.vehicle, list = trickList(p);
  const n = list.filter(t => t.count).length;
  screen.innerHTML = `${topbar('Trick <b>book</b>', 'hub')}<div class="tb-head"><div class="lab">${n} of ${list.length} landed</div><div class="tb-bar"><i style="width:${n / Math.max(1, list.length) * 100}%"></i></div></div>
    <div class="tbook in">${list.map(t => { const c = t.count, can = !t.vehicles || t.vehicles.includes(mine), dirs = String(t.input || '').split(/[+, ]+/).filter(d => ARROW[d]), spin = !dirs.length;
      return `<div class="panel tk ${c ? 'got' : ''} ${can ? '' : 'cant'}"><div class="tk-in">${dirs.map(d => `<svg viewBox="0 0 24 24"><path d="${ARROW[d]}"/></svg>`).join('') || `<svg viewBox="0 0 24 24" ${/forward/.test(t.input) ? 'style="transform:scaleX(-1)"' : ''}><path d="M20 15a8 8 0 1 0-8 6"/><path d="M12 17v5l-4-2.500"/></svg>`}</div>
        <div class="tk-b"><b>${esc(t.name)}</b><span>${dirs.length ? 'Swipe ' + dirs.join(' then ') + ' · key ' + dirs.map(d => KEYNUM[d]).join(' ') : /lean-(back|forward)/.test(t.input) ? 'Hold lean ' + (/back/.test(t.input) ? 'back' : 'forward') + ' in the air' + (/x2/.test(t.input) ? ', twice round' : ' for a full turn') : 'In the air'}</span><span class="vs">${t.holdName ? `<i class="${t.held ? 'hd' : ''}">Hold it: ${esc(t.holdName)}</i>` : (t.vehicles || []).map(x => esc(vehicle(x).name)).join(' · ')}</span></div>
        <div class="tk-p"><b>${t.points}</b><span>points</span><em>${c ? 'Landed ' + c + (c === 1 ? ' time' : ' times') : can ? 'Not landed yet' : (t.vehicles || []).map(x => esc(vehicle(x).name)).join(' and ') + ' only'}</em></div></div>`; }).join('')}</div>`;
};

// ---------- grown-ups ----------
screens.grownups = () => {
  setBg(sc.on ? 'livedim' : 'dim');
  const ps = store.profiles(), vol = audio.volumes;
  const col = p => { const tp = Object.entries(p.topics || {}).sort((a, b) => b[1].total - a[1].total), tot = tp.reduce((a, [, x]) => a + x.total, 0), rt = tp.reduce((a, [, x]) => a + x.right, 0);
    return `<div class="panel gu"><div class="gu-h">${plate(p, 'sm')}<div><b>${esc(p.name)}</b><span class="lab">${p.races} races · ${tot ? Math.round(rt / tot * 100) + '% right of ' + tot : 'no questions yet'}</span></div></div>
      <div class="gu-y"><span class="lab">School year</span><div class="chips">${YEARS.map(y => `<button class="chip ${y === p.year ? 'on' : ''}" data-act="guYear" data-id="${p.id}" data-v="${y}">${y}</button>`).join('')}</div></div>
      <div class="gu-t">${tp.length ? tp.map(([name, x]) => { const k = x.right / Math.max(1, x.total); return `<div class="gt"><span>${esc(name)}</span><div class="gb"><i class="${k >= 0.8 ? 'hi' : k >= 0.5 ? 'mid' : 'lo'}" style="width:${Math.max(4, k * 100)}%"></i></div><b>${x.right}/${x.total}</b></div>`; }).join('') : '<div class="lab">Topics appear here after the first race</div>'}</div></div>`; };
  screen.innerHTML = `${topbar('For the <b>grown-ups</b>', store.current() ? 'hub' : 'profiles')}<div class="body gu-body in">${ps.map(col).join('') || '<div class="panel gu"><div class="lab">No riders yet</div></div>'}
    <div class="panel gu set"><b class="d">Sound</b><label><span class="lab">Music</span><input type="range" class="rng" min="0" max="1" step="0.05" value="${vol.music}" data-vol="music"></label><label><span class="lab">Effects</span><input type="range" class="rng" min="0" max="1" step="0.05" value="${vol.sfx}" data-vol="sfx"></label>
      <p>Each race starts with one question from the rider's school year (Australian Curriculum, Years 2 to 6). The workshop job after a race is a hands-on maths task. Bars show how many were right first go. Everything stays on this device.</p><a class="link" href="../">Back to Classmate</a></div></div>`;
  screen.querySelectorAll('[data-vol]').forEach(r => r.addEventListener('input', () => { audio.setVolume(r.dataset.vol, +r.value); if (r.dataset.vol === 'sfx') audio.tick(); }));
};
actions.guYear = t => { store.setYear(t.dataset.id, +t.dataset.v); const x = $('.gu-body').scrollLeft; screens.grownups(); $('.gu-body').scrollLeft = x; $('.gu-body').classList.remove('in'); };

// ---------- boot ----------
addEventListener('contextmenu', e => { if (!e.target.closest('input')) e.preventDefault(); });
addEventListener('pointerdown', () => audio.unlock(), { passive: true });
// ?auto : plays the whole loop by itself (new rider, gate question, race on the gas, results, workshop, next event). A test flag.
async function autoPlay() {
  let asked = null;
  for (;;) { await new Promise(r => setTimeout(r, 600)); try {
    if (current === 'title') { if (game) go(store.current() ? 'hub' : 'profiles'); }
    else if (current === 'profiles') { const ps = store.profiles(); if (ps.length) { store.select(ps[0].id); go('hub'); } else { store.addProfile({ name: 'AUTO', year: +Q.get('year') || 4, number: '2', colours: { main: '#ff7a3d', accent: '#ffffff', helmet: '#ff7a3d', dark: '#15181d' }, money: 0 }); go('hub'); } }
    else if (current === 'hub') { state.mode = 'race'; state.trackId = null; go('tracks'); }
    else if (current === 'tracks') go('gate');
    else if (current === 'gate') { const b = screen.querySelectorAll('.ab'), g = $('.gq'); if (b.length && g && g !== asked && g.classList.contains('live')) { asked = g; const k = [...b].findIndex(x => !x.disabled); if (k >= 0) { await new Promise(r => setTimeout(r, 800)); const right = window.__q?.answerIndex ?? 0; b[right].click(); } } }
    else if (current === 'race') { const g = window.__rdr.game, air = $('#hud .t-trk')?.classList.contains('air'); g.setInput({ gas: 1, brake: 0, lean: 0, nitro: $('#hud .t-nit')?.classList.contains('ready'), trick: air && Math.random() < 0.3 ? 'up' : null }); }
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
