// node tools/shell/r6-shots.cjs [WxH] [which,...] [outPrefix] [stub] : round 6 proof shots on port 8872
// which: select, hub, gate, results, grownups, workshop, title, link. Names used here are test names, never real ones.
const { chromium } = require('playwright');
const [W, H] = (process.argv[2] || '844x390').split('x').map(Number), only = (process.argv[3] || '').split(',').filter(Boolean), out = process.argv[4] || '/tmp/r6-' + W, stub = process.argv[5] === 'stub';
const base = 'http://localhost:8872/glad-2-win/index.html?fast&unlock&nowarm&notips' + (W < 1000 ? '&touch' : '') + (stub ? '&stub' : '');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const errs = [];
  const ctx = await b.newContext({ viewport: { width: W, height: H }, hasTouch: W < 1000 });
  const pg = await ctx.newPage(); pg.on('pageerror', e => errs.push('PAGEERROR ' + e.message)); pg.on('console', m => { if (m.type() === 'error' && !/crew_c\d\.webp|404/.test(m.text() + m.location().url)) errs.push('CONSOLE ' + m.text()); });
  const open = async (q, ms = 1200) => { await pg.goto(base + q); await pg.waitForFunction(() => window.__rdr, null, { timeout: 180000 }); await pg.waitForTimeout(ms); };
  const shot = async n => { await pg.screenshot({ path: `${out}-${n}.jpg`, type: 'jpeg', quality: 86 }); console.log('shot', n); };
  const want = n => !only.length || only.includes(n);
  // first load through the private link: names are stored, the address is cleaned
  await open('&crew=Ace,Bolt,Coda,Dash&years=6,3,3,5&screen=profiles', 2500);
  console.log('url after link:', await pg.evaluate(() => location.search), '| stored:', await pg.evaluate(() => JSON.stringify(JSON.parse(localStorage.getItem('reddirtrush.v1')).crew)));
  if (want('select')) { await shot('select'); await pg.click('.cs-c[data-id=c2]'); await pg.waitForTimeout(1200); await shot('select-c2'); }
  await pg.click('.cs-c[data-id=c2]').catch(() => {}); await pg.waitForTimeout(300); await pg.click('[data-act=csGo]'); await pg.waitForTimeout(1800);
  await pg.evaluate(() => { const s = window.__rdr.store; s.update(p => { p.money = 640; p.tutorial = true; p.races = 3; }); });
  if (want('hub')) { await open('&screen=hub', 2200); await shot('hub'); await pg.click('.rs[data-id=c1]'); await pg.waitForTimeout(1800); console.log('switched to', await pg.evaluate(() => window.__rdr.store.current().name)); await shot('hub-c1'); await pg.click('.rs[data-id=c2]'); await pg.waitForTimeout(600); }
  if (want('title')) { await open('', 1500); await shot('title'); }
  if (want('results')) { await open('&screen=results', 2600); await shot('results'); }
  if (want('grownups')) { await open('&screen=grownups', 900); await pg.evaluate(() => { const e = document.querySelector('.gu-link'); e && e.scrollIntoView({ inline: 'center' }); }); await pg.waitForTimeout(300); await shot('grownups'); }
  if (want('workshop')) { await open('&screen=workshop&puzzle=fuel&year=4', 800); await pg.evaluate(() => { window.__wz.finish(window.__wz.w.check()); window.__wz.finish(window.__wz.w.check()); }); await pg.waitForTimeout(2200); await shot('workshop-how'); }
  if (want('gate')) { await open('&screen=tracks&nointro', 800); await pg.evaluate(() => window.__rdr.store.update(p => { p.tutorial = true; })); await pg.click('[data-act=race]'); await pg.waitForSelector('.gq.live', { timeout: 120000 });
    await pg.evaluate(() => document.querySelectorAll('.ab')[window.__q.answerIndex].click()); await pg.waitForFunction(() => document.body.dataset.scr === 'race', null, { timeout: 60000 });
    await pg.evaluate(() => { const g = window.__rdr.game; window.__iv = setInterval(() => g.setInput({ gas: 1 }), 150); });
    await pg.waitForSelector('.h-gate.show', { timeout: 240000 }); await pg.waitForTimeout(450); await shot('gate'); console.log('gate question', await pg.evaluate(() => JSON.stringify(window.__gq)));
    await pg.evaluate(() => document.querySelector('#hud .ga[data-i="' + window.__gq.answerIndex + '"]').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))); await pg.waitForSelector('.h-gate.won,.h-gate.lost', { timeout: 30000 }); await shot('gate-result');
    if (want('finish')) { await pg.waitForFunction(() => document.body.dataset.scr === 'results', null, { timeout: 420000 }); await pg.waitForTimeout(2500); await shot('results-real'); console.log('quick record', await pg.evaluate(() => JSON.stringify(window.__rdr.store.current().quick))); } }
  console.log(errs.length ? errs.join('\n') : 'no errors'); await b.close();
})();
