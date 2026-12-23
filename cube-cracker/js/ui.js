// Small helpers shared by the screens: DOM, haptics, roll-ups, toast, confetti, fallback thumbnails.
import { cubeFromMoves, stickers, COLOURS, sizeOfType } from "./cube.js";

export const $ = (id) => document.getElementById(id);
export const params = new URLSearchParams(location.search);
export const FAST = params.get("fast") === "1";
export const SEED = params.has("seed") ? (Number(params.get("seed")) >>> 0) || 1 : null;
export const reducedMotion = () => !!(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches);

export function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}
const SVGNS = "http://www.w3.org/2000/svg";
export function icon(name, cls) {
  const s = document.createElementNS(SVGNS, "svg");
  s.setAttribute("viewBox", "0 0 24 24"); s.setAttribute("aria-hidden", "true");
  if (cls) s.setAttribute("class", cls);
  const u = document.createElementNS(SVGNS, "use"); u.setAttribute("href", "#i-" + name);
  s.appendChild(u);
  return s;
}
export function starRow(n, of = 3, cls = "") {
  const w = el("span", cls);
  for (let i = 0; i < of; i++) w.appendChild(icon("star", i < n ? "on" : ""));
  return w;
}

// ---------- little settings that are not part of the save's profile (same key family)
const UI_KEY = "cubecracker.v1.ui";
let ui = { haptics: true };
const savePrefs = () => { try { localStorage.setItem(UI_KEY, JSON.stringify(ui)); } catch (e) { /* private mode */ } };
try { ui = Object.assign(ui, JSON.parse(localStorage.getItem(UI_KEY) || "{}")); } catch (e) { /* keep defaults */ }
export const uiPrefs = {
  get haptics() { return ui.haptics !== false; },
  set haptics(v) { ui.haptics = !!v; try { localStorage.setItem(UI_KEY, JSON.stringify(ui)); } catch (e) { /* private mode */ } },
  get(k) { return ui[k]; },
  set(k, v) { ui[k] = v; savePrefs(); },
  clear() { ui = { haptics: true }; try { localStorage.removeItem(UI_KEY); } catch (e) { /* ignore */ } },
};

export function haptic(pattern) {
  if (!uiPrefs.haptics || !navigator.vibrate) return;
  try { navigator.vibrate(pattern); } catch (e) { /* not allowed yet */ }
}

// ---------- number roll-up
export function rollUp(node, to, { ms = 800, from = 0, format = (v) => String(Math.round(v)), done } = {}) {
  if (reducedMotion() || FAST || ms <= 0) { node.textContent = format(to); if (done) done(); return; }
  const t0 = performance.now();
  function step(t) {
    const k = Math.min(1, (t - t0) / ms), e = 1 - Math.pow(1 - k, 3);
    node.textContent = format(from + (to - from) * e);
    if (k < 1) requestAnimationFrame(step); else if (done) done();
  }
  requestAnimationFrame(step);
}

// ---------- toast
let toastT = 0;
export function toast(msg, ms = 2200) {
  const t = $("toast");
  t.textContent = msg; t.classList.add("show");
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove("show"), ms);
}

// ---------- confetti (DOM, a short burst, cleaned up after)
const CONF = ["#ffd60a", "#3dffd2", "#ff3b47", "#3b82ff", "#19c46b", "#ff8413", "#ffffff"];
export function clearConfetti() { const b = $("confetti"); if (b) b.textContent = ""; }
export function confetti(n = 70, origin = { x: 0.5, y: 0.36 }) {
  if (reducedMotion() || !Element.prototype.animate) return;
  const box = $("confetti"), W = innerWidth, H = innerHeight;
  for (let i = 0; i < n; i++) {
    const p = document.createElement("i");
    const a = Math.random() * Math.PI * 2, v = 160 + Math.random() * 420;
    const x0 = W * origin.x, y0 = H * origin.y;
    const dx = Math.cos(a) * v, dy = Math.sin(a) * v - 220;
    const s = 0.6 + Math.random() * 0.9, r = (Math.random() * 900 - 450) | 0;
    p.style.background = CONF[i % CONF.length];
    if (i % 3 === 0) p.style.borderRadius = "50%";
    if (i % 4 === 1) p.style.height = "5px";
    box.appendChild(p);
    const dur = 1300 + Math.random() * 900;
    p.animate([
      { transform: `translate(${x0}px,${y0}px) scale(0) rotate(0deg)`, opacity: 1 },
      { transform: `translate(${x0 + dx * 0.7}px,${y0 + dy * 0.8}px) scale(${s}) rotate(${r * 0.5}deg)`, opacity: 1, offset: 0.28, easing: "cubic-bezier(.3,0,.7,1)" },
      { transform: `translate(${x0 + dx}px,${y0 + dy + H * 0.62}px) scale(${s}) rotate(${r}deg)`, opacity: 0 },
    ], { duration: dur, easing: "cubic-bezier(.1,.7,.3,1)", fill: "forwards" }).onfinish = () => p.remove();
  }
}

// ---------- the 2D cube: used for thumbnails, and as the whole cube when there is no WebGL
const shade = (hex, k) => {
  const n = parseInt(hex.slice(1), 16), c = (v) => Math.max(0, Math.min(255, Math.round(v * k)));
  return "rgb(" + c(n >> 16) + "," + c((n >> 8) & 255) + "," + c(n & 255) + ")";
};
export function flatThumb(type, moves = [], size = 256, skin = null) {
  const c = document.createElement("canvas"); c.width = c.height = size;
  const g = c.getContext("2d"), state = cubeFromMoves(sizeOfType(type), moves), n = state.size, st = stickers(state);
  const s = size * 0.4, cx = size / 2, cy = size * 0.47;
  const ax = [0.866 * s, 0.5 * s], ay = [-0.866 * s, 0.5 * s];
  const mirror = type === "mirror";
  const sc = (skin && skin.colours) || null;
  const col = (f, k) => shade(mirror ? (sc && sc.D) || "#e8c27a" : (sc && sc[f]) || COLOURS[f] || "#888888", k);
  // contact shadow
  const sh = g.createRadialGradient(cx, cy + s * 1.02, 0, cx, cy + s * 1.02, s * 1.05);
  sh.addColorStop(0, "rgba(0,0,0,.55)"); sh.addColorStop(1, "rgba(0,0,0,0)");
  g.save(); g.translate(0, (cy + s * 1.02) * 0.72); g.scale(1, 0.28); g.fillStyle = sh; g.fillRect(0, 0, size, size * 2); g.restore();
  const poly = (pts, fill, stroke, lw) => {
    g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.closePath();
    g.lineJoin = "round"; g.fillStyle = fill; g.fill();
    if (stroke) { g.strokeStyle = stroke; g.lineWidth = lw; g.stroke(); }
  };
  // the black body, then each sticker inset with rounded corners
  const body = skin && skin.id && skin.id !== "classic" ? (skin.body || "#d9dde0") : "#07090b", lw = Math.max(2, s * 0.05);
  poly([[cx, cy - s], [cx + ax[0], cy - s + ax[1]], [cx, cy], [cx + ay[0], cy - s + ay[1]]], body, body, lw);
  poly([[cx - 0.866 * s, cy - 0.5 * s], [cx, cy], [cx, cy + s], [cx - 0.866 * s, cy + 0.5 * s]], body, body, lw);
  poly([[cx, cy], [cx + 0.866 * s, cy - 0.5 * s], [cx + 0.866 * s, cy + 0.5 * s], [cx, cy + s]], body, body, lw);
  const inset = 0.11, r = Math.max(1.5, (s / n) * 0.16);
  const cell = (o, u, v, fill, hi) => {
    const p = (a, b) => [o[0] + u[0] * a + v[0] * b, o[1] + u[1] * a + v[1] * b];
    const pts = [p(inset, inset), p(1 - inset, inset), p(1 - inset, 1 - inset), p(inset, 1 - inset)];
    poly(pts, fill, fill, r);
    const gr = g.createLinearGradient(pts[0][0], pts[0][1], pts[2][0], pts[2][1]);
    gr.addColorStop(0, "rgba(255,255,255," + hi + ")"); gr.addColorStop(0.5, "rgba(255,255,255,0)"); gr.addColorStop(1, "rgba(0,0,0,.14)");
    poly(pts, gr, null, 0);
  };
  for (let row = 0; row < n; row++) for (let k = 0; k < n; k++) {
    cell([cx + (k * ax[0] + row * ay[0]) / n, cy - s + (k * ax[1] + row * ay[1]) / n], [ax[0] / n, ax[1] / n], [ay[0] / n, ay[1] / n], col(st.U[row * n + k], 1), 0.42);
    cell([cx - 0.866 * s + (k * ax[0]) / n, cy - 0.5 * s + (k * ax[1] + row * s) / n], [ax[0] / n, ax[1] / n], [0, s / n], col(st.F[row * n + k], 0.86), 0.22);
    cell([cx + (k * 0.866 * s) / n, cy + (-k * 0.5 * s + row * s) / n], [0.866 * s / n, -0.5 * s / n], [0, s / n], col(st.R[row * n + k], 0.7), 0.12);
  }
  return c.toDataURL("image/png");
}

// A short pattern that shows all six colours on the three faces in view: used for the hero, the icon and share pictures.
export const PRETTY = ["R", "U'", "F", "L'", "U"];

// ---------- small generated textures for the trophy shelf (wood grain, brushed brass); a few KB, made once
export function makeTextures() {
  try {
    let seed = 20261223; const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
    const wood = document.createElement("canvas"); wood.width = 320; wood.height = 40;
    let g = wood.getContext("2d");
    for (let i = 0; i < 150; i++) {
      const y = rnd() * 40, x = rnd() * 320, w = 40 + rnd() * 220, light = rnd() < 0.42;
      g.strokeStyle = light ? "rgba(255,214,160," + (0.03 + rnd() * 0.07) + ")" : "rgba(20,8,0," + (0.06 + rnd() * 0.16) + ")";
      g.lineWidth = 0.6 + rnd() * 1.3;
      for (const dx of [0, -320]) { g.beginPath(); g.moveTo(x + dx, y); g.bezierCurveTo(x + dx + w * 0.3, y + (rnd() - 0.5) * 2.4, x + dx + w * 0.7, y + (rnd() - 0.5) * 2.4, x + dx + w, y + (rnd() - 0.5) * 1.6); g.stroke(); }
    }
    const brass = document.createElement("canvas"); brass.width = 160; brass.height = 46;
    g = brass.getContext("2d");
    for (let i = 0; i < 120; i++) {
      const y = rnd() * 46;
      g.fillStyle = rnd() < 0.5 ? "rgba(255,250,225," + (0.03 + rnd() * 0.08) + ")" : "rgba(70,40,0," + (0.03 + rnd() * 0.07) + ")";
      g.fillRect(0, y, 160, 0.5 + rnd() * 0.9);
    }
    const root = document.documentElement.style;
    root.setProperty("--wood", "url(" + wood.toDataURL("image/png") + ")");
    root.setProperty("--brass", "url(" + brass.toDataURL("image/png") + ")");
  } catch (e) { /* plain gradients are fine */ }
}

// ---------- dialogs: one on top at a time, everything behind it inert, focus kept inside and put back after
const MODALS = ["confirm", "nameDlg", "prize", "pause", "vs", "pre"];           // top-most first
const lastFocus = new Map();
export const modalOpen = (id) => $(id).classList.contains("show");
export const topModal = () => MODALS.find(modalOpen) || null;
function syncInert() {
  const top = topModal();
  document.querySelectorAll("body > .screen, body > .sheet, body > .overlay").forEach((n) => { n.inert = !!top && n.id !== top; });
}
export function openModal(id, focusId) {
  const m = $(id);
  if (!m.classList.contains("show")) lastFocus.set(id, document.activeElement);
  m.classList.add("show"); syncInert();
  // keyboards get the main button; touch screens get the dialog itself (no focus ring on a button nobody tabbed to)
  const keys = !!(window.matchMedia && matchMedia("(hover: hover) and (pointer: fine)").matches);
  if (!keys) m.tabIndex = -1;
  setTimeout(() => { if (m.classList.contains("show")) { try { (keys && focusId ? $(focusId) : m).focus({ preventScroll: true }); } catch (e) { /* ignore */ } } }, 60);
}
export function closeModal(id) {
  const m = $(id); if (!m.classList.contains("show")) return false;
  m.classList.remove("show"); syncInert();
  const f = lastFocus.get(id); lastFocus.delete(id);
  if (f && f.isConnected && typeof f.focus === "function" && !f.closest("[inert]")) { try { f.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }
  return true;
}
document.addEventListener("keydown", (e) => {                     // belt and braces where `inert` is not supported
  if (e.key !== "Tab") return;
  const top = topModal(); if (!top) return;
  const list = [...$(top).querySelectorAll("button:not([disabled]):not([hidden]), input:not([hidden]), [tabindex='0']")].filter((n) => n.offsetParent !== null);
  if (!list.length) return;
  const first = list[0], last = list[list.length - 1], a = document.activeElement;
  if (!$(top).contains(a)) { e.preventDefault(); first.focus(); }
  else if (e.shiftKey && a === first) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && a === last) { e.preventDefault(); first.focus(); }
});

// ---------- instant press feedback on game controls (pointerdown, not click)
export function pressable(root, selector, onPress) {
  root.addEventListener("pointerdown", (e) => {
    const b = e.target.closest(selector);
    if (!b || !root.contains(b) || b.disabled) return;
    e.preventDefault();
    b.classList.add("down");
    const up = () => { b.classList.remove("down"); removeEventListener("pointerup", up); removeEventListener("pointercancel", up); };
    addEventListener("pointerup", up); addEventListener("pointercancel", up);
    setTimeout(up, 400);
    onPress(b, e);
  });
}

export const wait = (ms) => new Promise((r) => setTimeout(r, ms));
export const withTimeout = (p, ms) => Promise.race([Promise.resolve(p).catch(() => {}), wait(ms)]);
