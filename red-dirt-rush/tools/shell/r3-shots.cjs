// node tools/shell/r3-shots.cjs [WxH] [which,...] : round 3 proof shots (race HUD, coach, gate Y2/Y6, garage) on port 8833
const { chromium } = require('playwright');
const [W, H] = (process.argv[2] || '844x390').split('x').map(Number), only = (process.argv[3] || '').split(',').filter(Boolean), out = process.argv[4] || '/tmp/r3-' + W;
const base = 'http://localhost:8833/red-dirt-rush/index.html?fast&unlock' + (W < 1000 ? '&touch' : '');
const prof = (year, tutorial) => ({ v: 1, current: 'p1', settings: { mute: true, quality: 'low' }, profiles: [{ id: 'p1', name: 'ACE', year, number: '66', colours: { main: '#2f7bff', accent: '#ffffff', dark: '#15181d', helmet: '#ff7a3d' }, vehicle: 'mx', money: 950, upgrades: {}, best: {}, topics: {}, races: 2, tricks: {}, tutorial },
  { id: 'p2', name: 'ZED', year: 3, number: '8', colours: { main: '#7ed321', accent: '#15181d', dark: '#15181d', helmet: '#7ed321' }, vehicle: 'bmx', money: 120, topics: {}, races: 6, tutorial: true }] });
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const errs = [];
  const page = async seed => { const ctx = await b.newContext({ viewport: { width: W, height: H }, hasTouch: W < 1000 }); await ctx.addInitScript(s => { if (!localStorage.getItem('reddirtrush.v1')) localStorage.setItem('reddirtrush.v1', s); }, JSON.stringify(seed)); const pg = await ctx.newPage();
    pg.on('pageerror', e => errs.push('PAGEERROR ' + e.message)); pg.on('console', m => { if (m.type() === 'error') errs.push('CONSOLE ' + m.text()); }); return pg; };
  const open = async (pg, q, ms = 900) => { await pg.goto(base + q); await pg.waitForFunction(() => window.__rdr, null, { timeout: 120000 }); await pg.waitForTimeout(ms); };
  const shot = async (pg, n) => { await pg.screenshot({ path: `${out}-${n}.jpg`, type: 'jpeg', quality: 86 }); console.log('shot', n); };
  const want = n => !only.length || only.includes(n);
  if (want('gate2') || want('gate6')) for (const y of [2, 6]) if (want('gate' + y)) { const pg = await page(prof(y, true)); await open(pg, '&screen=tracks&holdq&notips'); await pg.click('[data-act=race]'); await pg.waitForSelector('.gq', { timeout: 90000 }); await pg.waitForTimeout(1200); await shot(pg, 'gate' + y);
    if (y === 2) { const wrong = await pg.evaluate(() => [...document.querySelectorAll('.ab')].findIndex((x, i) => i !== window.__q.answerIndex)); await pg.click(`.ab[data-i="${wrong}"]`); await pg.waitForTimeout(60); await shot(pg, 'gate2-wrong'); } await pg.context().close(); }
  if (want('race') || want('coach')) { const pg = await page(prof(4, false)); await pg.goto(base.replace('?fast&', '?') + '&screen=tracks'); await pg.waitForFunction(() => window.__rdr, null, { timeout: 120000 }); await pg.waitForTimeout(900); await pg.click('[data-act=race]'); await pg.waitForSelector('.gq.live', { timeout: 90000 }); await pg.evaluate(() => document.querySelectorAll('.ab')[window.__q.answerIndex].click());
    await pg.waitForSelector('.h-coach:not([hidden])', { timeout: 60000 }); await pg.waitForTimeout(300); await shot(pg, 'coach');
    await pg.evaluate(() => { const g = window.__rdr.game; setInterval(() => g.setInput({ gas: 1 }), 200); }); await pg.waitForTimeout(6000); await shot(pg, 'race'); await pg.evaluate(() => window.__rdr.hud.crashTag()); await pg.waitForTimeout(400); await shot(pg, 'crash');
    console.log('scr', await pg.evaluate(() => document.body.dataset.scr)); await pg.context().close(); }
  if (want('garage')) { const pg = await page(prof(4, true)); await open(pg, '&screen=garage', 2500); await shot(pg, 'garage'); await pg.click('.tab[data-v=bmx]'); await pg.waitForTimeout(150); await shot(pg, 'garage-swap'); await pg.waitForFunction(() => !document.body.classList.contains('swapping'), null, { timeout: 30000 }); await pg.waitForTimeout(900); await shot(pg, 'garage-bmx'); await pg.context().close(); }
  if (want('menus')) { const pg = await page(prof(4, true)); await open(pg, '&screen=profiles'); await shot(pg, 'profiles'); await pg.click('[data-act=newRider]'); await pg.waitForTimeout(1500); await pg.click('[data-act=dSave]'); await pg.waitForTimeout(300); await shot(pg, 'editor');
    await pg.goto(base.replace('&unlock', '') + '&screen=tracks'); await pg.waitForFunction(() => window.__rdr); await pg.waitForTimeout(900); await pg.click('.trk[data-locked]'); await pg.waitForTimeout(300); await shot(pg, 'tracks'); await open(pg, '&screen=hub', 1500); await shot(pg, 'hub'); await pg.context().close(); }
  console.log(errs.length ? errs.join('\n') : 'no errors'); await b.close();
})();
