// node tools/core/proof6.cjs [1|2|3]  -> round 6 proof shots (page screenshots, so the dev page's DOM name tags show)
const { chromium } = require('playwright'); const P = '/home/user/classmate/glad-2-win/_proof/';
(async () => {
  const br = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const open = async (q, w, h) => { const pg = await br.newPage({ viewport: { width: w, height: h } }); pg.on('pageerror', e => console.log('PAGEERR', e.message)); pg.on('console', m => m.type() === 'error' && console.log('ERR', m.text()));
    await pg.goto('http://localhost:8871/glad-2-win/dev.html?headless&nowatch&' + q); await pg.waitForFunction('window.ready', null, { timeout: 90000 }); return pg; };
  const shot = async (pg, name) => { await pg.evaluate(() => { game.renderOnce(); game.renderOnce(); }); await pg.screenshot({ path: P + name, type: 'jpeg', quality: 88 }); };
  const only = process.argv[2];
  if (!only || only === '1') { const pg = await open('crew&manual&track=dusty-creek&q=high', 1280, 640);
    console.log('start line', JSON.stringify(await pg.evaluate(() => { const R = game._race(); game.renderOnce(); return { riders: R.riders.map(r => [r.name, r.vehicle, r.sc, r.character, r.number]), tags: window.nameTags, hud: game._hud().speedKmh + ' km/h nitro ' + game._hud().nitro }; }))); await shot(pg, 'game-r6-1.jpg'); await pg.close(); }
  if (!only || only === '2') { const pg = await open('crew&track=dusty-creek&q=high', 1280, 640);
    console.log('gates', JSON.stringify(await pg.evaluate(() => { game.setInput({ gas: 1 }); const R = game._race(); let n = 0; while (!events.some(e => e[0] === 'straight') && n++ < 6000) __sim(1);
      const ok = game.offerGate({ choices: ['54', '56', '63'], correctIndex: 1, timeoutMs: 6000 }); n = 0; while (!game.gateOpen && n++ < 3000) __sim(1); for (let i = 0; i < 8; i++) { __sim(2); __step(1); }
      return { ok, open: game.gateOpen, x: R.player.bike.x, ev: events.filter(e => /gate|straight/.test(e[0])), hudGate: game._hud().gate }; }))); await shot(pg, 'game-r6-2.jpg');
    console.log('pick right', JSON.stringify(await pg.evaluate(() => { const R = game._race(), n0 = R.nitro; game.pickGate(1); let n = 0; while (!events.some(e => e[0] === 'gateResult') && n++ < 600) { __sim(2); __step(1); } return { nitro0: n0, nitro: R.nitro, boost: R.boostT, res: events.filter(e => e[0] === 'gateResult'), crashed: R.player.bike.crashed }; }))); await shot(pg, 'game-r6-2b.jpg'); await pg.close(); }
  if (!only || only === '3') { const pg = await open('lineup&q=high', 1280, 640); console.log('lineup', JSON.stringify(await pg.evaluate(() => { for (let i = 0; i < 3; i++) game.renderOnce(); return window.nameTags; }))); await shot(pg, 'game-r6-3.jpg');
    await pg.evaluate(async () => { await game.setShowcase({ focus: 1 }); }); await pg.waitForTimeout(2500); await shot(pg, 'game-r6-3b.jpg'); await pg.close(); }
  await br.close();
})().catch(e => { console.error(e); process.exit(1); });
