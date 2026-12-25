// node sheet.js <outdir> [dir=_stage] [filter]   one 400x440 side shot and one three-quarter shot per rider pose (needs the server on $PORT, default 8843); stitch with sheet.py
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
(async () => {
  const [out, dir = '', filt = ''] = process.argv.slice(2), M = path.join(__dirname, '..', '..', 'models');
  const man = JSON.parse(fs.readFileSync(path.join(M, 'manifest.json')));
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 400, height: 440 } });
  p.on('pageerror', e => console.log('PAGEERR', e.message));
  for (const k of Object.keys(man.riders)) {
    if (filt && !k.includes(filt)) continue;
    if (fs.existsSync(path.join(out, k + '_q.jpg'))) continue;
    const kind = k.split('_')[0], veh = kind === 'stand' ? '' : kind + '%2B';
    for (const [tag, cam] of [['s', 'az=90&el=6&d=5.4&ty=1.0'], ['q', 'az=38&el=14&d=5.4&ty=1.0']]) {
      await p.goto(`http://localhost:${process.env.PORT || 8843}/glad-2-win/tools/export/view.html?m=${veh}rider_${k}&${cam}&label=${k}${dir ? '&dir=' + dir : ''}`);
      await p.waitForFunction(() => document.title === 'ready', null, { timeout: 90000 });
      await p.screenshot({ path: path.join(out, `${k}_${tag}.jpg`), type: 'jpeg', quality: 90 });
    }
    console.log(k);
  }
  await b.close();
})();
