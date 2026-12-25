// node tools/core/proof.cjs   -> round 5 proof screenshots (page screenshots, so DOM name tags show) + a head-to-head flow check
const { chromium } = require('playwright'); const P = '/home/user/classmate/glad-2-win/_proof/';
(async () => {
  const br = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const open = async (q, w, h) => { const pg = await br.newPage({ viewport: { width: w, height: h } }); pg.on('pageerror', e => console.log('PAGEERR', e.message)); pg.on('console', m => m.type() === 'error' && console.log('ERR', m.text()));
    await pg.goto('http://localhost:8871/glad-2-win/dev.html?headless&' + q); await pg.waitForFunction('window.ready', null, { timeout: 90000 }); return pg; };
  const shot = async (pg, name) => { await pg.evaluate(() => { __step(1); __step(1); }); await pg.screenshot({ path: P + name, type: 'jpeg', quality: 88 }); };
  const only = process.argv[2];
  if (!only || only === '4') { const pg = await open('track=dusty-creek&d=0.3&boost=1', 1280, 640); console.log('start', await pg.evaluate(() => { game.setInput({ gas: 1 }); __sim(100); for (let i = 0; i < 6; i++) { __sim(8); __step(1); } const R = game._race(); return { t: R.time, kind: R.startKind, lead: R.player.bike.x - Math.max(...R.riders.slice(1).map(r => r.bike.x)), ev: events.filter(e => e[0] === 'start') }; })); await shot(pg, 'game-r5-4.jpg');
    console.log('lead at 3 s', await pg.evaluate(() => { __sim(360 - Math.round(game._race().time * 120)); const R = game._race(); return R.player.bike.x - Math.max(...R.riders.slice(1).map(r => r.bike.x)); })); await pg.close(); }
  if (!only || only === '1') { const pg = await open('track=dusty-creek&d=0.3', 1280, 640); console.log('pack', await pg.evaluate(() => { game.setInput({ gas: 1 }); const R = game._race(), b = R.player.bike; let best = null;
      for (let i = 0; i < 4200; i++) { __sim(1);  if (R.time > 9 && !b.airborne && b.groundTime > 0.4) { const near = R.riders.slice(1).filter(r => Math.abs(r.bike.x - b.x) < 8).length; if (near >= 2) { best = R.time; break; } } }
      for (let i = 0; i < 5; i++) { __sim(4); __step(1); } return { best, t: R.time, hud: game._hud().position, gaps: game._hud().rivals.map(r => r.name + ' ' + r.style + ' ' + r.gapM), perfect: R.perfect, nitro: R.nitro }; })); await shot(pg, 'game-r5-1.jpg'); await pg.close(); }
  if (!only || only === '2') { const pg = await open('track=dusty-creek&mode=timetrial&rivals=0', 1280, 640);
    console.log('h2h', await pg.evaluate(async () => { const col = { main: '#2f6fe0', accent: '#f4f1ea', dark: '#1b1d24', helmet: '#2f6fe0' }, col2 = { main: '#ff7a3d', accent: '#f4f1ea', dark: '#1b1d24', helmet: '#ff7a3d' };
      await game.startHeadToHead({ trackId: 'dusty-creek', riders: [{ name: 'Little Brother', vehicle: 'bmx', colours: col, difficulty: 0.15 }, { name: 'Big Brother', vehicle: 'mx', colours: col2, difficulty: 0.45, handicap: { startDelayMs: 700, powerScale: 0.95 } }] });
      game.go(); game.setInput({ gas: 1 }); for (let i = 0; i < 14000 && !game._race().finished; i++) __sim(1); const t1 = window.lastFinish.timeMs, hold = events.find(e => e[0] === 'start')[1].holdMs;
      await game.nextHeadToHead({ startBoost: 0.6 }); game.go(); for (let i = 0; i < 330; i++) __sim(1);
      window.__resume = () => { for (let i = 0; i < 14000 && !game._race().finished; i++) __sim(1); return events.filter(e => e[0] === 'headToHead' || e[0] === 'headToHeadTurn').map(e => JSON.stringify(e[1]).slice(0, 330)); };
      for (let i = 0; i < 5; i++) { __sim(3); __step(1); } return { t1, hold, tags: window.tags, hudGhosts: game._hud().ghosts }; })); await shot(pg, 'game-r5-2.jpg'); console.log('h2h result', await pg.evaluate(() => window.__resume())); await pg.close(); }
  if (!only || only === '3') { const pg = await open('track=snowgum-ridge&d=0.3', 1366, 768); console.log('laptop', await pg.evaluate(() => { game.setInput({ gas: 1 }); const R = game._race(), b = R.player.bike, cam = game.camera; __sim(1500); for (let i = 0; i < 600 && (b.airborne || b.groundTime < 0.6); i++) __sim(1); for (let i = 0; i < 14; i++) { __sim(2); __step(1); }
      const Pj = (x, y) => { const v = cam.position.clone().set(x, y, 0).project(cam); return (.5 - v.y * .5) * innerHeight; }; return { riderPx: Math.round(Pj(b.x, b.y - 0.62) - Pj(b.x, b.y + 0.93)), groundAt: +(Pj(b.x, R.track.heightAt(b.x)) / innerHeight).toFixed(2), air: b.airborne }; })); await shot(pg, 'game-r5-3.jpg'); await pg.close(); }
  await br.close();
})().catch(e => { console.error(e); process.exit(1); });
