// node tools/shell/icons.cjs : renders icons/icon-192.png, icon-512.png, maskable-192.png, maskable-512.png and icons/icon.svg
// The mark: the big orange 2 of the GLAD 2 WIN wordmark on night-sky ink, the striped speed slash behind it and a tyre-tread
// strip beneath. No small lettering, so it still reads at 48 px. The maskable pair keeps everything inside the safe circle.
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
const root = path.resolve(__dirname, '../..');
const font = fs.readFileSync(path.join(root, 'fonts/barlow-condensed-latin-800-italic.woff2')).toString('base64');
const art = (mask) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><defs>
<style>@font-face{font-family:G2W;font-weight:800;font-style:italic;src:url(data:font/woff2;base64,${font})}</style>
<linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0e1424"/><stop offset=".6" stop-color="#1b1626"/><stop offset="1" stop-color="#4a1d12"/></linearGradient>
<radialGradient id="g" cx=".5" cy=".62" r=".6"><stop offset="0" stop-color="#ff7a3d" stop-opacity=".42"/><stop offset="1" stop-color="#ff7a3d" stop-opacity="0"/></radialGradient>
<linearGradient id="o" x1="0" y1="0" x2="0" y2="1"><stop offset=".14" stop-color="#ffd27a"/><stop offset=".5" stop-color="#ff7a3d"/><stop offset=".9" stop-color="#e2480f"/></linearGradient>
<linearGradient id="f" x1="0" x2="1"><stop offset="0" stop-color="#ff7a3d" stop-opacity="0"/><stop offset=".45" stop-color="#ff7a3d"/><stop offset="1" stop-color="#ffb347"/></linearGradient>
<pattern id="t" width="46" height="36" patternUnits="userSpaceOnUse"><path d="M3 7l20 15 20-15" fill="none" stroke="#f4efe4" stroke-width="10"/></pattern>
<clipPath id="c"><rect width="512" height="512" ${mask ? '' : 'rx="112"'}/></clipPath></defs>
<g clip-path="url(#c)"><rect width="512" height="512" fill="url(#s)"/><rect width="512" height="512" fill="url(#g)"/>
<g transform="translate(256 256) scale(${mask ? 0.7 : 1}) translate(-256 -256)">
<g transform="skewX(-14)" fill="url(#f)"><rect x="${mask ? -260 : 20}" y="170" width="${mask ? 600 : 320}" height="26"/><rect x="${mask ? -260 : 20}" y="218" width="${mask ? 600 : 320}" height="26"/><rect x="${mask ? -260 : 20}" y="266" width="${mask ? 600 : 320}" height="26"/></g>
<g transform="skewX(-14)"><rect x="138" y="432" width="322" height="36" fill="url(#t)" opacity=".92"/></g>
<g font-family="G2W,'Barlow Condensed','Arial Narrow',Impact,sans-serif" font-weight="800" font-style="italic" text-anchor="middle" font-size="500" transform="rotate(-5 256 256)">
<text x="258" y="420" fill="#0b0d10" stroke="#0b0d10" stroke-width="30" stroke-linejoin="round">2</text>
<text x="252" y="398" fill="#0b0d10" stroke="#0b0d10" stroke-width="30" stroke-linejoin="round">2</text>
<text x="252" y="398" fill="url(#o)">2</text></g></g></g></svg>`;
(async () => {
  fs.writeFileSync(path.join(root, 'icons/icon.svg'), art(false));
  const b = await chromium.launch(); const pg = await b.newPage();
  for (const [name, mask, size] of [['icon-192', 0, 192], ['icon-512', 0, 512], ['maskable-192', 1, 192], ['maskable-512', 1, 512]]) {
    await pg.setViewportSize({ width: size, height: size });
    await pg.setContent(`<body style="margin:0;background:transparent">${art(!!mask).replace('<svg ', `<svg width="${size}" height="${size}" style="display:block" `)}</body>`);
    await pg.evaluate(() => document.fonts.load('italic 800 100px G2W').then(() => document.fonts.ready)); await pg.waitForTimeout(200);
    await pg.screenshot({ path: path.join(root, 'icons', name + '.png'), omitBackground: true });
  }
  await b.close(); console.log('icons written');
})();
