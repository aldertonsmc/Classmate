// node tools/shell/shots.cjs [stub|real] [WxH] [outPrefix] : walks the shell and saves screenshots (test tool)
const { chromium } = require('playwright');
const mode = process.argv[2] || 'stub', [W, H] = (process.argv[3] || '1280x592').split('x').map(Number), out = process.argv[4] || '/tmp/g2w-' + mode + '-' + W;
const only = (process.argv[5] || '').split(',').filter(Boolean);
const base = 'http://localhost:8814/red-dirt-rush/index.html?fast&unlock&touch&notips' + (mode === 'stub' ? '&stub' : '');
const seed = { v: 1, current: 'p1', settings: { mute: true, quality: 'low' }, profiles: [
  { id: 'p1', name: 'ACE', year: 5, number: '66', colours: { main: '#2f7bff', accent: '#ffffff', dark: '#15181d', helmet: '#ff7a3d' }, vehicle: 'mx', money: 950, upgrades: { mx: { power: 2, grip: 1 } },
    best: { 'gibber-flats': { medal: 3, raceMs: 58210, ttMs: 57300 }, 'spinifex-run': { medal: 2, raceMs: 71200 } }, topics: { 'Times tables': { right: 9, total: 10 }, Decimals: { right: 3, total: 6 }, Fractions: { right: 1, total: 4 }, Money: { right: 5, total: 5 } }, races: 14, tricks: { Superman: 3, Whip: 1 }, tutorial: true },
  { id: 'p2', name: 'ZED', year: 3, number: '8', colours: { main: '#7ed321', accent: '#15181d', dark: '#15181d', helmet: '#7ed321' }, vehicle: 'bmx', money: 120, topics: { Addition: { right: 6, total: 8 }, Subtraction: { right: 2, total: 5 } }, races: 6, tutorial: true }] };
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await b.newContext({ viewport: { width: W, height: H }, hasTouch: true });
  await ctx.addInitScript(s => { if (!localStorage.getItem('reddirtrush.v1')) localStorage.setItem('reddirtrush.v1', s); }, JSON.stringify(seed));
  const pg = await ctx.newPage(); const errs = [];
  pg.on('pageerror', e => errs.push('PAGEERROR ' + e.message)); pg.on('console', m => { if (m.type() === 'error') errs.push('CONSOLE ' + m.text()); });
  const shot = async n => { const o = await pg.evaluate(() => { const H = innerHeight, W = innerWidth, bad = []; document.querySelectorAll('#screen *, #hud > *').forEach(e => { if (e.closest('.tracks,.tbook,.gu-t,.gu-body,svg,.pause,[hidden]') && !e.matches('.tracks,.tbook,.gu-body')) return; const r = e.getBoundingClientRect(); if (!r.width || !r.height || getComputedStyle(e).visibility === 'hidden') return; if (r.bottom > H + 2 || r.right > W + 2 || r.top < -2 || r.left < -2) bad.push((e.className && e.className.baseVal === undefined ? e.tagName + '.' + e.className : e.tagName) + ' ' + [r.left, r.top, r.right, r.bottom].map(Math.round).join(',')); }); return bad.slice(0, 5); }); if (o.length) console.log('  OVERFLOW ' + n + ': ' + o.join(' | ')); await pg.screenshot({ path: `${out}-${n}.jpg`, type: 'jpeg', quality: 88 }); console.log('shot', n); };
  const open = async (q, ms = 900) => { await pg.goto(base + q); await pg.waitForFunction(() => window.__rdr, null, { timeout: 90000 }); await pg.waitForTimeout(ms); };
  const want = n => !only.length || only.includes(n);
  if (want('title')) { await open('', 1600); await shot('title'); }
  if (want('hub')) { await open('&screen=hub'); await shot('hub'); }
  if (want('garage')) { await open('&screen=garage', 1200); await pg.click('.up-b[data-s=grip]'); await pg.waitForTimeout(260); await shot('garage'); }
  if (want('tracks')) { await open('&screen=tracks'); await shot('tracks'); await pg.evaluate(() => { __rdr.go('hub'); }); await pg.click('[data-v=timetrial]'); await pg.waitForTimeout(700); await shot('tt'); }
  if (want('gate')) { await open('&screen=tracks&holdq'); await pg.click('[data-act=race]'); await pg.waitForSelector('.gq', { timeout: 60000 }); await pg.waitForTimeout(900); await shot('gate');
    await pg.click('.ab.x, .ab:nth-child(1)'); await pg.waitForTimeout(700); await shot('gate2'); await pg.waitForSelector('.lights', { timeout: 20000 }); await pg.waitForTimeout(350); await shot('lights');
    await pg.waitForFunction(() => document.body.dataset.scr === 'gate' && !document.querySelector('.lights'), null, { timeout: 30000 }).catch(() => {}); await pg.waitForTimeout(mode === 'stub' ? 1500 : 2500); await shot('race'); }
  if (want('results')) { await open('&screen=results', 2600); await shot('results'); }
  for (const k of ['tyres', 'sprocket', 'fuel', 'bolts', 'pay']) if (want('ws') || want(k)) { await open('&screen=workshop&puzzle=' + k, 800); await shot('ws-' + k); }
  if (want('tricks')) { await open('&screen=tricks'); await shot('tricks'); }
  if (want('grownups')) { await open('&screen=grownups'); await shot('grownups'); }
  if (want('tips')) { await pg.goto(base.replace('&notips', '') + '&screen=tracks&holdq'); await pg.waitForFunction(() => window.__rdr); await pg.evaluate(() => { __rdr.store.update(p => { p.tutorial = false; }); }); await pg.waitForTimeout(600); await pg.click('[data-act=race]'); await pg.waitForSelector('.tips', { timeout: 60000 }); await pg.waitForTimeout(900); await shot('tips'); }
  console.log(errs.length ? errs.join('\n') : 'no errors'); await b.close();
})();
