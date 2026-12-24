// node shot.js "<query string>" out.jpg [w h]   (needs: python3 -m http.server 8801 -d /home/user/classmate)
const { chromium } = require('playwright');
(async () => {
  const [q, out, w = 1280, h = 720] = process.argv.slice(2);
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: +w, height: +h } });
  p.on('console', m => { if (m.type() === 'error') console.log('ERR', m.text()); }); p.on('pageerror', e => { console.log('PAGEERR', e.message); process.exit(1); });
  await p.goto('http://localhost:' + (process.env.PORT || 8823) + '/red-dirt-rush/tools/export/view.html?' + q);
  await p.waitForFunction(() => document.title === 'ready', null, { timeout: 90000 });
  await p.screenshot({ path: out, type: 'jpeg', quality: 88 }); await b.close();
})();
