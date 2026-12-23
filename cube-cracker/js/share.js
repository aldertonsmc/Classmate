// The score picture (Daily Scramble or a new best): a branded 1080 x 1080 PNG drawn on a canvas.
import { GAME_NAME } from "./config.js";

const STAR = "M12 1.8l3.05 6.55 7.15.85-5.3 4.9 1.45 7.1L12 17.65 5.65 21.2l1.45-7.1-5.3-4.9 7.15-.85z";
const FLAME = "M12.6 1.5c.6 3.4 4.9 5.3 4.9 10.8A5.5 5.5 0 0 1 6.5 12.5c0-1.900.8-3.400 1.900-4.500.3 1.900 1.300 2.800 2.200 2.900-.9-3.100-.1-6.800 2-9.400z";

function loadImage(src) {
  return new Promise((res) => {
    if (!src) return res(null);
    const im = new Image();
    im.onload = () => res(im); im.onerror = () => res(null);
    im.src = src;
  });
}
function path(g, d, x, y, s, fill) {
  g.save(); g.translate(x, y); g.scale(s, s); g.fillStyle = fill; g.fill(new Path2D(d)); g.restore();
}
function pill(g, x, y, w, h, r) {
  g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}

/** Returns a canvas. info: { name, year, timeText, stars, streak, heading, caption, thumb (data URL), slips, chain, crown } */
export async function drawShareCard(info) {
  const W = 1080, H = 1080;
  const c = document.createElement("canvas"); c.width = W; c.height = H;
  const g = c.getContext("2d");
  try { await Promise.all([document.fonts.load('700 100px "Chakra Petch"'), document.fonts.load('600 40px "Outfit"')]); } catch (e) { /* fall back to system fonts */ }
  const D = '"Chakra Petch","Trebuchet MS",sans-serif', B = '"Outfit","Segoe UI",sans-serif';

  // studio backdrop
  g.fillStyle = "#061013"; g.fillRect(0, 0, W, H);
  let gr = g.createRadialGradient(W * 0.72, 120, 0, W * 0.72, 120, 900);
  gr.addColorStop(0, "#12363d"); gr.addColorStop(1, "rgba(6,16,19,0)");
  g.fillStyle = gr; g.fillRect(0, 0, W, H);
  // mat grid
  g.save(); g.globalAlpha = 0.5; g.strokeStyle = "#12343a"; g.lineWidth = 2;
  for (let i = -6; i <= 14; i++) { g.beginPath(); g.moveTo(i * 120, 560); g.lineTo(i * 120 + 300, 1080); g.stroke(); }
  for (let y = 600; y < 1080; y += 70) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
  g.restore();
  gr = g.createLinearGradient(0, 520, 0, 1080); gr.addColorStop(0, "#061013"); gr.addColorStop(0.3, "rgba(6,16,19,0)"); gr.addColorStop(1, "rgba(6,16,19,.9)");
  g.fillStyle = gr; g.fillRect(0, 520, W, 560);

  // heading
  g.textBaseline = "alphabetic";
  g.fillStyle = "#ffb020"; g.font = `600 34px ${D}`;
  g.fillText(String(info.heading || "Daily Scramble" + (info.dateText ? "  ·  " + info.dateText : "")).toUpperCase(), 72, 112);
  const words = GAME_NAME.toUpperCase().split(" ");
  g.font = `700 104px ${D}`;
  g.fillStyle = "#effaf7"; g.fillText(words[0], 72, 218);
  const w0 = g.measureText(words[0] + " ").width;
  g.fillStyle = "#ffb020"; g.fillText(words.slice(1).join(" "), 72 + w0, 218);

  // cube
  const im = await loadImage(info.thumb);
  if (im) {
    gr = g.createRadialGradient(790, 520, 0, 790, 520, 330);
    gr.addColorStop(0, "rgba(61,255,210,.22)"); gr.addColorStop(1, "rgba(61,255,210,0)");
    g.fillStyle = gr; g.fillRect(430, 190, 660, 660);
    g.save(); g.fillStyle = "rgba(0,0,0,.55)"; g.filter = "blur(18px)"; g.beginPath(); g.ellipse(790, 742, 190, 34, 0, 0, Math.PI * 2); g.fill(); g.restore();
    g.drawImage(im, 540, 270, 500, 500);
  }

  // time
  g.save();
  g.shadowColor = "rgba(61,255,210,.6)"; g.shadowBlur = 44;
  g.fillStyle = "#3dffd2"; g.font = `700 220px ${D}`;
  const tw = g.measureText(info.timeText).width;
  const scale = Math.min(1, 520 / tw);
  g.translate(72, 560); g.scale(scale, scale); g.fillText(info.timeText, 0, 0);
  g.restore();
  g.fillStyle = "#9dbab8"; g.font = `500 36px ${B}`;
  g.fillText(info.caption || "to crack today’s cube", 76, 618);

  // stars
  for (let i = 0; i < 3; i++) path(g, STAR, 70 + i * 92, 664, 3.5, i < info.stars ? "#ffd60a" : "#1c3940");

  // chips
  let x = 72; const y = 812;
  const chip = (label, colour, iconPath) => {
    g.font = `600 38px ${B}`;
    const w = g.measureText(label).width + (iconPath ? 112 : 64);
    pill(g, x, y, w, 80, 40); g.fillStyle = "rgba(10,30,35,.9)"; g.fill(); g.strokeStyle = "rgba(120,220,210,.35)"; g.lineWidth = 2.5; g.stroke();
    if (iconPath) path(g, iconPath, x + 26, y + 17, 1.9, colour);
    g.fillStyle = "#effaf7"; g.fillText(label, x + (iconPath ? 82 : 32), y + 53);
    x += w + 18;
  };
  if (info.crown) chip("Crown time", "", null);
  if (info.streak > 0) chip(info.streak + (info.streak === 1 ? " day" : " days") + " in a row", "#ff8413", FLAME);
  if (info.chain > 1) chip("Chain ×" + info.chain, "", null);
  if (info.slips === 0) chip("No slips", "", null);

  // footer
  g.fillStyle = "#effaf7"; g.font = `700 48px ${B}`;
  g.fillText((info.name || "Player") + (info.year ? "  ·  Year " + info.year : ""), 72, 972);
  g.fillStyle = "#7fd9cc"; g.font = `500 32px ${B}`;
  g.fillText("Every right answer turns the cube. Can you beat it?", 72, 1022);
  return c;
}

/** Share with the Web Share API when files are allowed, else download. Returns "shared", "saved" or "cancelled". */
export async function shareCanvas(canvas, { fileName = "daily-scramble.png", title = GAME_NAME, text = "" } = {}) {
  const blob = await new Promise((res) => canvas.toBlob(res, "image/png"));
  if (!blob) throw new Error("no picture");
  try {
    const file = new File([blob], fileName, { type: "image/png" });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({ files: [file], title, text });
      return "shared";
    }
  } catch (e) {
    if (e && e.name === "AbortError") return "cancelled";
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = fileName; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  return "saved";
}
