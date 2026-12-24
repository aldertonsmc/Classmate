// Makes the Classmate home pictures and the link-preview picture for Good 2 Win from art/a-key.webp, with the wordmark
// set in the game's own font in headless Chromium.
//   node good-2-win/tools/make-art.cjs
// Writes home/art/good-2-win.jpg (960 x 720, no lettering), home/art/good-2-win-tile.webp (640 x 480, with the wordmark) and good-2-win/icons/share.jpg (1200 x 630).
const { chromium } = require("playwright");
const fs = require("fs"), path = require("path");
const GAME = path.resolve(__dirname, ".."), REPO = path.resolve(GAME, "..");
const uri = (f, type) => "data:" + type + ";base64," + fs.readFileSync(path.join(GAME, f)).toString("base64");
const css = `@font-face{font-family:BC;font-weight:800;font-style:italic;src:url(${uri("fonts/barlow-condensed-latin-800-italic.woff2", "font/woff2")})}
@font-face{font-family:BC;font-weight:600;src:url(${uri("fonts/barlow-condensed-latin-600-normal.woff2", "font/woff2")})}
@font-face{font-family:B;font-weight:600;src:url(${uri("fonts/barlow-latin-600-normal.woff2", "font/woff2")})}
*{margin:0;box-sizing:border-box}html,body{width:100%;height:100%;overflow:hidden;background:#0f1114}
.bg{position:absolute;inset:0;background:url(${uri("art/a-key.webp", "image/webp")}) no-repeat;}
.sh{position:absolute;inset:0}
.wm{position:absolute;font:italic 800 150px/0.84 BC,sans-serif;color:#fff;text-transform:uppercase;letter-spacing:-1px;text-shadow:0 4px 0 rgba(0,0,0,.35),0 10px 34px rgba(0,0,0,.55)}
.wm b{color:#ff7a3d;font-weight:800}
.k{position:absolute;font:600 30px/1 BC,sans-serif;letter-spacing:4px;text-transform:uppercase;color:#ffd9c2}
.k i{font-style:normal;color:#ff7a3d;padding:0 10px}
.t{position:absolute;font:600 31px/1.3 B,sans-serif;color:#fff;text-shadow:0 2px 12px rgba(0,0,0,.6)}`;
const PAGES = {
  // 4:3 key art: the rider high in the frame, the wordmark low on the left over the jump face
  key: { w: 960, h: 720, body: `<div class="bg" style="background-size:auto 112%;background-position:36% 0"></div>
    <div class="sh" style="background:linear-gradient(180deg,transparent 45%,rgba(20,6,2,.78) 100%)"></div>
    <div class="wm" style="left:44px;bottom:38px;font-size:168px">Good <b>2</b> Win</div>` },
  share: { w: 1200, h: 630, body: `<div class="bg" style="background-size:1200px auto;background-position:0 0"></div>
    <div class="sh" style="background:linear-gradient(90deg,rgba(15,8,6,.86) 0,rgba(15,8,6,.6) 36%,transparent 62%),linear-gradient(180deg,transparent 60%,rgba(20,6,2,.6) 100%)"></div>
    <div class="k" style="left:64px;top:92px">Bike racing<i>·</i>Maths</div>
    <div class="wm" style="left:60px;top:140px;font-size:176px">Good<br><b>2</b> Win</div>
    <div class="t" style="left:64px;top:462px">Big air, tricks and red dirt.<br>Answer fast at the gate for a flying start.</div>` },
};
(async () => {
  const b = await chromium.launch();
  const shot = async (name, scale) => {
    const d = PAGES[name], p = await b.newPage({ viewport: { width: d.w, height: d.h }, deviceScaleFactor: scale || 1 });
    await p.setContent(`<!doctype html><style>${css}</style>${d.body}`); await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(300);
    return p;
  };
  // The big picture has no lettering (the home screen sets the game's name over it itself); the tile carries the wordmark.
  let p = await shot("key");
  await p.addStyleTag({ content: ".wm,.sh{visibility:hidden}" });
  await p.screenshot({ path: path.join(REPO, "home/art/good-2-win.jpg"), type: "jpeg", quality: 84 });
  await p.addStyleTag({ content: ".wm,.sh{visibility:visible!important}" });
  // the tile is the same picture at 640 x 480; Chromium cannot write WebP from a screenshot, so the page draws it to a canvas
  const png = await p.screenshot({ type: "png" });
  const webp = await p.evaluate(async (src) => {
    const im = new Image(); im.src = src; await im.decode();
    const c = document.createElement("canvas"); c.width = 640; c.height = 480; const x = c.getContext("2d"); x.imageSmoothingQuality = "high"; x.drawImage(im, 0, 0, 640, 480);
    return c.toDataURL("image/webp", 0.82);
  }, "data:image/png;base64," + png.toString("base64"));
  fs.writeFileSync(path.join(REPO, "home/art/good-2-win-tile.webp"), Buffer.from(webp.split(",")[1], "base64"));
  p = await shot("share"); await p.screenshot({ path: path.join(GAME, "icons/share.jpg"), type: "jpeg", quality: 86 });
  await b.close(); console.log("wrote home/art/good-2-win.jpg, home/art/good-2-win-tile.webp, good-2-win/icons/share.jpg");
})();
