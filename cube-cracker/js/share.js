// The score picture (Daily Scramble or a new best): a branded 1080 x 1080 PNG drawn on a canvas.
import { GAME_NAME } from "./config.js";

const STAR = "M12 1.8l3.05 6.55 7.15.85-5.3 4.9 1.45 7.1L12 17.65 5.65 21.2l1.45-7.1-5.3-4.9 7.15-.85z";
const CROWN = "M3 8.2l4.6 3.7L12 5l4.4 6.9L21 8.2l-1.7 9.3a1 1 0 0 1-1 .8H5.700a1 1 0 0 1-1-.8z";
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

/** Returns a canvas. info: { name, year, timeText, stars, streak, heading, caption, thumb (data URL: the cube solved, in the player's skin), slips, chain, crown } */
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

  // cube: solved, in the player's own skin, on an amber ring
  const im = await loadImage(info.thumb);
  if (im) {
    gr = g.createRadialGradient(790, 500, 0, 790, 500, 330);
    gr.addColorStop(0, "rgba(61,255,210,.2)"); gr.addColorStop(1, "rgba(61,255,210,0)");
    g.fillStyle = gr; g.fillRect(430, 170, 660, 660);
    g.save(); g.strokeStyle = "rgba(255,186,70,.75)"; g.lineWidth = 5; g.shadowColor = "rgba(255,160,40,.9)"; g.shadowBlur = 30;
    g.beginPath(); g.ellipse(790, 668, 250, 62, 0, 0, Math.PI * 2); g.stroke(); g.restore();
    g.save(); g.fillStyle = "rgba(0,0,0,.55)"; g.filter = "blur(18px)"; g.beginPath(); g.ellipse(790, 676, 180, 32, 0, 0, Math.PI * 2); g.fill(); g.restore();
    g.drawImage(im, 550, 240, 480, 480);
  }

  // time, with the stars beside the caption
  g.save();
  g.shadowColor = "rgba(61,255,210,.6)"; g.shadowBlur = 44;
  g.fillStyle = "#3dffd2"; g.font = `700 220px ${D}`;
  const tw = g.measureText(info.timeText).width;
  const scale = Math.min(1, 500 / tw);
  g.translate(72, 560); g.scale(scale, scale); g.fillText(info.timeText, 0, 0);
  g.restore();
  for (let i = 0; i < 3; i++) path(g, STAR, 72 + i * 62, 590, 2.3, i < info.stars ? "#ffd60a" : "#1c3940");
  g.fillStyle = "#9dbab8"; g.font = `500 34px ${B}`;
  g.fillText(info.caption || "to crack today’s cube", 76, 694);

  // chips: three at most, each measured, wrapped to a second row if the first is full, the right margin kept
  const chips = [];
  if (info.crown) chips.push({ label: "Crown time", colour: "#ffd60a", icon: CROWN });
  if (info.streak > 0) chips.push({ label: info.streak + (info.streak === 1 ? " day" : " days") + " in a row", colour: "#ff8413", icon: FLAME });
  if (info.chain > 1) chips.push({ label: "Chain ×" + info.chain });
  if (info.slips === 0) chips.push({ label: "No slips" });
  g.font = `600 36px ${B}`;
  const M = 72, GAP = 16, CH = 74, maxX = W - M;
  let x = M, y = 742, rows = 1;
  for (const ch of chips.slice(0, 3)) {
    const w = g.measureText(ch.label).width + (ch.icon ? 104 : 60);
    if (x + w > maxX && x > M) { if (rows === 2) break; rows = 2; x = M; y += CH + 12; }
    if (x + w > maxX) continue;
    pill(g, x, y, w, CH, CH / 2); g.fillStyle = "rgba(10,30,35,.92)"; g.fill(); g.strokeStyle = "rgba(120,220,210,.35)"; g.lineWidth = 2.5; g.stroke();
    if (ch.icon) path(g, ch.icon, x + 24, y + 15, 1.85, ch.colour);
    g.fillStyle = "#effaf7"; g.fillText(ch.label, x + (ch.icon ? 78 : 30), y + 49);
    x += w + GAP;
  }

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
