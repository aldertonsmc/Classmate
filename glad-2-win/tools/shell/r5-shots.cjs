// node tools/shell/r5-shots.cjs [WxH] [which,...] [outPrefix] : round 5 proof shots on port 8852
const { chromium } = require('playwright');
const [W, H] = (process.argv[2] || '844x390').split('x').map(Number), only = (process.argv[3] || '').split(',').filter(Boolean), out = process.argv[4] || '/tmp/r5-' + W;
const base = 'http://localhost:8852/glad-2-win/index.html?fast&unlock&nowarm' + (W < 1000 ? '&touch' : '');
const gh = ms => { const n = Math.round(ms / 100), x = [], y = [], a = []; for (let i = 0; i < n; i++) { x.push(Math.round(i * 30)); y.push(40); a.push(0); } return { v: 1, hz: 10, vehicle: 'mx', trackId: 'dusty-creek', laps: 2, timeMs: ms, x, y, a, at: 1 }; };
const prof = (year, tid) => ({ v: 1, current: 'p1', settings: { mute: true, quality: 'low' }, profiles: [
  { id: 'p1', name: 'ACE', year, number: '66', colours: { main: '#2f7bff', accent: '#ffffff', dark: '#15181d', helmet: '#ff7a3d' }, vehicle: 'mx', money: 1450, upgrades: { mx: { power: 1 } }, best: { [tid]: { raceMs: 63900, medal: 2 } }, topics: {}, races: 4, tricks: { Superman: 2, Whip: 1 }, tutorial: true, owned: ['kit-reef', 'wheel-gold'], style: { wheel: 'wheel-gold' }, tier: { mx: 1 }, ghosts: { [tid]: gh(63900) }, wins: 2 },
  { id: 'p2', name: 'ZED', year: 3, number: '8', colours: { main: '#7ed321', accent: '#15181d', dark: '#15181d', helmet: '#ffc83d' }, vehicle: 'bmx', money: 120, best: { [tid]: { raceMs: 67400, medal: 1 } }, topics: {}, races: 6, tutorial: true, ghosts: { [tid]: gh(67400) }, wins: 1 }] });
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const errs = [];
  const ctx = await b.newContext({ viewport: { width: W, height: H }, hasTouch: W < 1000 });
  const pg = await ctx.newPage(); pg.on('pageerror', e => errs.push('PAGEERROR ' + e.message)); pg.on('console', m => { if (m.type() === 'error') errs.push('CONSOLE ' + m.text()); });
  await pg.goto(base + '&stub'); const tid = await pg.evaluate(async () => (await import('./js/game.js').catch(() => import('./js/game-stub.js'))).TRACKS[0].id);
  const seed = y => pg.evaluate(s => localStorage.setItem('reddirtrush.v1', s), JSON.stringify(prof(y, tid)));
  const open = async (q, ms = 1200) => { await pg.goto(base + q); await pg.waitForFunction(() => window.__rdr, null, { timeout: 180000 }); await pg.waitForTimeout(ms); };
  const shot = async n => { await pg.screenshot({ path: `${out}-${n}.jpg`, type: 'jpeg', quality: 86 }); console.log('shot', n); };
  const want = n => !only.length || only.includes(n);
  await seed(6);
  if (want('results')) { await open('&screen=results', 2600); await shot('results'); }
  if (want('versus')) { await open('&screen=versus'); await shot('versus'); await pg.click('[data-act=vsBoard]'); await pg.waitForTimeout(300); await shot('board'); await open('&screen=vsresult', 1800); await shot('vsresult'); }
  if (want('shop')) { await open('&screen=garage', 2500); await shot('tune'); await pg.click('[data-act=gtab][data-v=shop]'); await pg.waitForTimeout(300); await pg.click('.it.can'); await pg.waitForTimeout(700); await shot('shop'); await pg.click('[data-act=cat][data-v=wheel]'); await pg.waitForTimeout(300); await shot('shop-wheels'); }
  if (want('workshop')) { await open('&screen=workshop&puzzle=tyres'); await shot('workshop'); await pg.evaluate(() => window.__wz.finish({ right: true, working: '2/5 of 30 is 12 psi' })); await pg.waitForTimeout(1500); await shot('workshop-won'); await open('&screen=workshop&puzzle=sprocket&year=2'); await shot('workshop-y2'); }
  if (want('menus')) { await open('&screen=hub', 1500); await shot('hub'); await open('&screen=tricks'); await shot('tricks'); await open('&screen=tracks'); await shot('tracks'); await open('&screen=profiles'); await shot('profiles');
    const h = await pg.$('#hold'), bb = await h.boundingBox(); await pg.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2); await pg.mouse.down(); await pg.waitForTimeout(700); await pg.mouse.up(); await pg.waitForTimeout(500); console.log('hold with mouse ->', await pg.evaluate(() => document.body.dataset.scr)); await shot('grownups'); }
  if (want('gate')) { await seed(6); await open('&screen=tracks&holdq&notips'); await pg.click('[data-act=race]'); await pg.waitForSelector('.gq', { timeout: 120000 }); await pg.waitForTimeout(1500); await shot('gate6'); }
  if (want('h2h')) { await seed(6); await open('&screen=versus&notips'); await pg.click('[data-act=vsGo]'); await pg.waitForSelector('.gq.live', { timeout: 120000 }); await pg.evaluate(() => document.querySelectorAll('.ab')[window.__q.answerIndex].click()); await pg.waitForFunction(() => document.body.dataset.scr === 'race', null, { timeout: 60000 }); await pg.waitForTimeout(700); await shot('holeshot');
    await pg.evaluate(() => { const g = window.__rdr.game; window.__iv = setInterval(() => g.setInput({ gas: 1 }), 200); }); await pg.waitForFunction(() => document.body.dataset.scr === 'handover', null, { timeout: 420000 }); await pg.waitForTimeout(600); await shot('handover');
    await pg.click('[data-act=vsB]'); await pg.waitForSelector('.gq.live', { timeout: 120000 }); await pg.evaluate(() => document.querySelectorAll('.ab')[window.__q.answerIndex].click()); await pg.waitForFunction(() => document.body.dataset.scr === 'race', null, { timeout: 60000 }); await pg.waitForTimeout(2500); await shot('h2h-race');
    await pg.waitForFunction(() => document.body.dataset.scr === 'vsresult', null, { timeout: 420000 }); await pg.waitForTimeout(1500); await shot('h2h-result'); console.log('ghost bytes', await pg.evaluate(() => JSON.stringify(JSON.parse(localStorage.getItem('reddirtrush.v1')).profiles.map(p => Object.values(p.ghosts).map(g => JSON.stringify(g).length))))); }
  console.log(errs.length ? errs.join('\n') : 'no errors'); await b.close();
})();
