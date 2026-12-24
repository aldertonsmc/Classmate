// node tools/core/shot.cjs out.jpg "query" WxH 'js script run in page (async, has game)'   -> prints script result + errors
const { chromium } = require('playwright');
(async () => {
  const [out, query = '', size = '844x390', script = ''] = process.argv.slice(2); const [w, h] = size.split('x').map(Number);
  const br = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const pg = await br.newPage({ viewport: { width: w, height: h } }); const logs = [];
  pg.on('console', m => { if (m.type() === 'error') logs.push(m.text()); }); pg.on('pageerror', e => logs.push('PAGEERR ' + e.message));
  await pg.goto('http://localhost:8832/red-dirt-rush/dev.html?headless&' + query); await pg.waitForFunction('window.ready', null, { timeout: 90000 });
  await pg.exposeFunction('__save', (name, url) => { require('fs').writeFileSync(name, Buffer.from(url.split(',')[1], 'base64')); return true; });
  await pg.evaluate(() => { window.__shot = name => { window.game.renderOnce(); return window.__save(name, document.getElementById('c').toDataURL('image/jpeg', 0.9)); }; });   // grabs the canvas straight after a render
  const res = await pg.evaluate('(async()=>{' + script + '})()');
  console.log(JSON.stringify(res));
  if (out && out !== '-') await pg.evaluate(n => window.__shot(n), out);
  console.log(JSON.stringify(res), JSON.stringify(await pg.evaluate('window.errors')), logs.slice(0, 5).join('\n')); await br.close();
})().catch(e => { console.error(e); process.exit(1); });
