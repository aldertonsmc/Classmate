// Makes the Glad 2 Win brand art in headless Chromium, in the game's own font (Barlow Condensed 800 italic):
//   node glad-2-win/tools/make-art.cjs
// Writes glad-2-win/art/logo_glad2win.svg + .png (1600 wide, transparent), art/logo_glad2win_stacked.svg + .png (1200 wide,
// for square uses), glad-2-win/icons/share.jpg (1200 x 630 link preview, key art + the stacked logo) and
// home/art/glad-2-win.jpg (960 x 720, no lettering: the home screen prints the name itself).
// The small home tile (home/art/glad-2-win-tile.webp, no lettering) is made by app-make-g2w-tile.py from the key render.
// The logo matches the HTML wordmark (`wordmark` in js/app.js, `.wm` in css/r2.css): off-white GLAD and WIN, a big orange 2
// tipped 5 degrees, the striped speed slash behind and the tyre-tread underline.
const { chromium } = require("playwright");
const fs = require("fs"), path = require("path");
const GAME = path.resolve(__dirname, ".."), REPO = path.resolve(GAME, "..");
const uri = (f, type) => "data:" + type + ";base64," + fs.readFileSync(path.join(GAME, f)).toString("base64");
const FONT = uri("fonts/barlow-condensed-latin-800-italic.woff2", "font/woff2");
const DEFS = `<style>@font-face{font-family:G2W;font-weight:800;font-style:italic;src:url(${FONT})}text{font-family:G2W,'Barlow Condensed','Arial Narrow',Impact,sans-serif;font-weight:800;font-style:italic}</style>
<linearGradient id="w" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff"/><stop offset=".5" stop-color="#fff"/><stop offset=".51" stop-color="#d6cfc0"/><stop offset="1" stop-color="#f4efe4"/></linearGradient>
<linearGradient id="o" x1="0" y1="0" x2="0" y2="1"><stop offset=".12" stop-color="#ffc56b"/><stop offset=".5" stop-color="#ff7a3d"/><stop offset=".9" stop-color="#e2480f"/></linearGradient>
<linearGradient id="sf" x1="0" x2="1"><stop offset="0" stop-color="#ff7a3d" stop-opacity="0"/><stop offset=".34" stop-color="#ff7a3d"/><stop offset=".78" stop-color="#ffb347"/><stop offset="1" stop-color="#ff7a3d" stop-opacity="0"/></linearGradient>
<pattern id="sp" width="10" height="52" patternUnits="userSpaceOnUse"><rect width="10" height="28" fill="#fff"/></pattern><mask id="sm"><rect x="-4000" y="-4000" width="9000" height="9000" fill="url(#sp)"/></mask>
<pattern id="tp" width="44" height="52" patternUnits="userSpaceOnUse"><path d="M4 4l18 12 18-12v10l-18 12-18-12zM4 30l18 12 18-12v10l-18 12-18-12z" fill="#fff"/></pattern>
<linearGradient id="tf" x1="0" x2="1"><stop offset="0" stop-color="#fff"/><stop offset=".7" stop-color="#fff" stop-opacity=".75"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient><mask id="tm" maskUnits="userSpaceOnUse" x="-4000" y="-4000" width="9000" height="9000"><rect x="-4000" y="-4000" width="9000" height="9000" fill="url(#tf2)"/></mask>`;
const INK = "#0b0d10";
// one word: a dark keyline and a hard drop so the mark holds on any background, then the filled face
const word = (t, x, y, size, fill, rot) => { const g = rot ? ` transform="rotate(${rot[0]} ${rot[1]} ${rot[2]})"` : "", s = size, a = `x="${x}" font-size="${s}"`;
  return `<g${g}><text ${a} y="${y + s * 0.085}" fill="${INK}" stroke="${INK}" stroke-width="${s * 0.05}" stroke-linejoin="round">${t}</text><text ${a} y="${y}" fill="${INK}" stroke="${INK}" stroke-width="${s * 0.05}" stroke-linejoin="round">${t}</text><text ${a} y="${y}" fill="url(#${fill})">${t}</text></g>`; };
const slash = (x, y, w, h) => `<g transform="skewX(-14)"><rect x="${x + y * 0.2493}" y="${y}" width="${w}" height="${h}" fill="url(#sf)" mask="url(#sm)"/></g>`;
const tread = (x, y, w, id) => `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${x}" x2="${x + w}"><stop offset="0" stop-color="#fff"/><stop offset=".7" stop-color="#fff" stop-opacity=".75"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient><mask id="${id}m" maskUnits="userSpaceOnUse" x="${x}" y="${y}" width="${w}" height="52"><rect x="${x}" y="${y}" width="${w}" height="52" fill="url(#${id})"/></mask><g transform="translate(${x} ${y})"><rect width="${w}" height="52" fill="url(#tp)" opacity=".9" mask="url(#${id}m)" transform="translate(${-x} ${-y})" x="${x}" y="${y}"/></g>`;
const svg = (W, H, body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Glad 2 Win"><defs>${DEFS}</defs>${body}</svg>`;
// m: advance widths per 1px of font size for GLAD, 2 and WIN
function logoWide(m) {
  const F = 400, T = 600, gap = 44, L = 170, B = 470;
  const xg = L, x2 = xg + m.GLAD * F + gap, xw = x2 + m.two * T + gap + 6, end = xw + m.WIN * F, W = Math.ceil(end + 90), H = 640;
  return svg(W, H, slash(0, B - 215, W, 132) + tread(xg + 6, B + 62, end - xg - 40, "t1")
    + word("GLAD", xg, B, F, "w") + word("WIN", xw, B, F, "w") + word("2", x2, B + 52, T, "o", [-5, x2 + m.two * T / 2, B - 160]));
}
function logoStacked(m) {
  const F = 400, T = 640, gap = 40, L = 120;
  const w2 = m.two * T + gap + m.WIN * F, FG = w2 / m.GLAD * 0.985, B1 = 60 + FG * 0.7, B2 = B1 + 130 + F * 0.7;
  const x2 = L, xw = L + m.two * T + gap, W = Math.ceil(L + w2 + 110), H = Math.ceil(B2 + 150);
  return svg(W, H, slash(40, B2 - 215, W - 70, 132) + tread(xw, B2 + 60, m.WIN * F - 10, "t2")
    + word("GLAD", L - 4, B1, FG, "w") + word("WIN", xw, B2, F, "w") + word("2", x2, B2 + 44, T, "o", [-5, x2 + m.two * T / 2, B2 - 160]));
}
const css = `@font-face{font-family:BC;font-weight:800;font-style:italic;src:url(${FONT})}
@font-face{font-family:BC;font-weight:600;src:url(${uri("fonts/barlow-condensed-latin-600-normal.woff2", "font/woff2")})}
@font-face{font-family:B;font-weight:600;src:url(${uri("fonts/barlow-latin-600-normal.woff2", "font/woff2")})}
*{margin:0;box-sizing:border-box}html,body{width:100%;height:100%;overflow:hidden;background:#0f1114}
.bg{position:absolute;inset:0;background:url(${uri("art/a-key.webp", "image/webp")}) no-repeat}.sh{position:absolute;inset:0}
.k{position:absolute;font:600 27px/1 BC,sans-serif;letter-spacing:6px;text-transform:uppercase;color:#ffd9c2}.k i{font-style:normal;color:#ff7a3d;padding:0 10px}
.t{position:absolute;font:600 29px/1.32 B,sans-serif;color:#fff;text-shadow:0 2px 12px rgba(0,0,0,.7)}
.lg{position:absolute;filter:drop-shadow(0 14px 30px rgba(0,0,0,.55))}.lg svg{display:block;width:100%}`;
(async () => {
  const b = await chromium.launch();
  const open = async (w, h, body, bg) => { const p = await b.newPage({ viewport: { width: w, height: h } });
    await p.setContent(`<!doctype html><style>${css}${bg ? "" : "html,body{background:transparent}"}</style>${body}`); await p.evaluate(() => document.fonts.load("italic 800 100px BC").then(() => document.fonts.ready)); await p.waitForTimeout(250); return p; };
  let p = await open(400, 300, "");
  const m = await p.evaluate(() => { const x = document.createElement("canvas").getContext("2d"); x.font = "italic 800 1000px BC"; const w = (t) => x.measureText(t).width / 1000; return { GLAD: w("GLAD"), two: w("2"), WIN: w("WIN") }; });
  await p.close();
  const out = {};
  for (const [name, make, width] of [["logo_glad2win", logoWide, 1600], ["logo_glad2win_stacked", logoStacked, 1200]]) {
    const s = make(m), [, W, H] = s.match(/viewBox="0 0 (\d+) (\d+)"/).map(Number), h = Math.round(width * H / W);
    fs.writeFileSync(path.join(GAME, "art", name + ".svg"), s); out[name] = s;
    p = await open(width, h, s.replace("<svg ", `<svg width="${width}" height="${h}" style="display:block" `));
    await p.screenshot({ path: path.join(GAME, "art", name + ".png"), omitBackground: true }); await p.close();
  }
  // link preview: the key render, the stacked logo on the dark side
  p = await open(1200, 630, `<div class="bg" style="background-size:1240px auto;background-position:0 0"></div>
    <div class="sh" style="background:linear-gradient(90deg,rgba(11,13,16,.9) 0,rgba(11,13,16,.62) 34%,transparent 60%),linear-gradient(180deg,transparent 62%,rgba(20,6,2,.62) 100%)"></div>
    <div class="k" style="left:66px;top:64px">Bike racing<i>·</i>Maths</div>
    <div class="lg" style="left:26px;top:96px;width:452px">${out.logo_glad2win_stacked}</div>
    <div class="t" style="left:66px;top:494px">Big air, tricks and red dirt.<br>Answer fast at the gate for a flying start.</div>`, true);
  await p.screenshot({ path: path.join(GAME, "icons/share.jpg"), type: "jpeg", quality: 88 }); await p.close();
  p = await open(960, 720, `<div class="bg" style="background-size:auto 112%;background-position:36% 0"></div>`, true);
  await p.screenshot({ path: path.join(REPO, "home/art/glad-2-win.jpg"), type: "jpeg", quality: 84 });
  await b.close(); console.log("wrote art/logo_glad2win(.svg|.png), art/logo_glad2win_stacked(.svg|.png), icons/share.jpg, home/art/glad-2-win.jpg");
})();
