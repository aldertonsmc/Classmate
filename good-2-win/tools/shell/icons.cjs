// node tools/shell/icons.cjs : renders icons/icon-192.png, icon-512.png, maskable-192.png, maskable-512.png and icons/icon.svg
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
const root = path.resolve(__dirname, '../..');
const font = fs.readFileSync(path.join(root, 'fonts/barlow-condensed-latin-800-italic.woff2')).toString('base64');
const art = (mask, embed) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><defs>
<linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#141a2e"/><stop offset=".55" stop-color="#3a2a4e"/><stop offset=".8" stop-color="#c8603a"/><stop offset="1" stop-color="#ffb36a"/></linearGradient>
<linearGradient id="o" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffc56b"/><stop offset=".5" stop-color="#ff7a3d"/><stop offset="1" stop-color="#e2480f"/></linearGradient>
${embed ? `<style>@font-face{font-family:BC;src:url(data:font/woff2;base64,${font})}</style>` : ''}</defs>
<rect width="512" height="512" ${mask ? '' : 'rx="104"'} fill="url(#s)"/>
<path d="M0 392C90 350 150 356 230 380S400 372 512 340V512H0Z" fill="#b5391a"/><path d="M0 440C140 400 280 430 512 392V512H0Z" fill="#7d2410"/>
<g transform="translate(256 256) scale(${mask ? 0.74 : 0.92}) translate(-256 -256)">
<g transform="skewX(-14)" fill="#ff7a3d"><rect x="40" y="214" width="250" height="13" opacity=".9"/><rect x="10" y="240" width="270" height="13" opacity=".75"/><rect x="60" y="266" width="210" height="13" opacity=".6"/></g>
<g font-family="${embed ? 'BC,' : ''}'Barlow Condensed','Arial Narrow',Impact,sans-serif" font-weight="800" font-style="italic" text-anchor="middle">
<text x="262" y="392" font-size="430" fill="#0b0d10" transform="rotate(-5 256 256)">2</text>
<text x="252" y="380" font-size="430" fill="url(#o)" transform="rotate(-5 256 256)">2</text>
<text x="128" y="150" font-size="104" fill="#fff" stroke="#0b0d10" stroke-width="10" paint-order="stroke">GOOD</text>
<text x="398" y="440" font-size="104" fill="#fff" stroke="#0b0d10" stroke-width="10" paint-order="stroke">WIN</text></g></g></svg>`;
(async () => {
  fs.writeFileSync(path.join(root, 'icons/icon.svg'), art(false, false));
  const b = await chromium.launch(); const pg = await b.newPage();
  for (const [name, mask, size] of [['icon-192', 0, 192], ['icon-512', 0, 512], ['maskable-192', 1, 192], ['maskable-512', 1, 512]]) {
    await pg.setViewportSize({ width: size, height: size });
    await pg.setContent(`<body style="margin:0;background:transparent">${art(!!mask, true).replace('<svg ', `<svg width="${size}" height="${size}" `)}</body>`);
    await pg.evaluate(() => document.fonts.ready); await pg.waitForTimeout(150);
    await pg.screenshot({ path: path.join(root, 'icons', name + '.png'), omitBackground: true });
  }
  await b.close(); console.log('icons written');
})();
