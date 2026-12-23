/* Added Time: a picture of a score to send to friends. Two kinds: one great result in a single game, and the season so far.
   The picture is drawn here on the device and handed to the phone's own share sheet, or saved. Nothing is uploaded. */
(function () {
  const WR = window.WR, $ = (id) => document.getElementById(id);
  const W = 1080, H = 1350, NIGHT = "#050816", VOLT = "#d9ff43", STAR = "#f6cf6a", HOT = "#ff3d81", MUTED = "#aab5d8", INK = "#0a1030";
  const DISPLAY = '"Barlow Condensed", "Arial Narrow", sans-serif', TEXT = '"Barlow", "Segoe UI", Roboto, sans-serif';
  const load = (src) => new Promise((ok) => { if (!src) return ok(null); const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });
  const nth = (n) => n + (n === 1 ? "st" : n === 2 ? "nd" : n === 3 ? "rd" : "th");

  // one line of lettering. o: size, weight, italic, color, align, spacing (px), max (shrinks to fit), font
  function put(c, text, x, y, o) {
    text = o.plain ? String(text) : String(text).toUpperCase();
    let size = o.size;
    const set = () => { c.font = `${o.italic ? "italic " : ""}${o.weight || 800} ${size}px ${o.font || DISPLAY}`; if ("letterSpacing" in c) c.letterSpacing = (o.spacing || 0) + "px"; };
    set();
    if (o.max) while (c.measureText(text).width > o.max && size > 20) { size -= 2; set(); }
    c.textAlign = o.align || "left"; c.textBaseline = o.base || "alphabetic"; c.fillStyle = o.color || "#fff";
    if (o.shadow) { c.shadowColor = "rgba(0,0,0,.75)"; c.shadowBlur = o.shadow; c.shadowOffsetY = o.shadow / 5; }
    c.fillText(text, x, y);
    c.shadowColor = "transparent"; c.shadowBlur = 0; c.shadowOffsetY = 0;
    const w = c.measureText(text).width;
    if ("letterSpacing" in c) c.letterSpacing = "0px";
    return w;
  }
  // a picture filling a box, cropped rather than squashed; fx, fy: which part to keep (0 to 1)
  function cover(c, img, x, y, w, h, fx, fy) {
    if (!img) return;
    const k = Math.max(w / img.width, h / img.height), sw = w / k, sh = h / k;
    c.drawImage(img, (img.width - sw) * (fx === undefined ? 0.5 : fx), (img.height - sh) * (fy === undefined ? 0.5 : fy), sw, sh, x, y, w, h);
  }
  function star(c, x, y, r, on) {
    c.beginPath();
    for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, q = i % 2 ? r * 0.42 : r; c.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); }
    c.closePath();
    if (on) { c.shadowColor = "rgba(246,207,106,.55)"; c.shadowBlur = r * 0.7; }
    c.fillStyle = on ? STAR : "#39446e"; c.fill(); c.shadowColor = "transparent"; c.shadowBlur = 0;
  }
  // the badge: the 90+ ring beside ADDED TIME
  function logo(c, x, y, s) {
    const r = 62 * s, cx = x + r, cy = y + r;
    c.lineWidth = 15 * s; c.lineCap = "butt";
    c.beginPath(); c.arc(cx, cy, r - 8 * s, 0, Math.PI * 2); c.fillStyle = "rgba(5,8,22,.85)"; c.fill();
    c.beginPath(); c.arc(cx, cy, r - 8 * s, -Math.PI / 2 + (Math.PI * 300) / 180, -Math.PI / 2 + Math.PI * 2); c.strokeStyle = "rgba(255,255,255,.28)"; c.stroke();
    c.beginPath(); c.arc(cx, cy, r - 8 * s, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 300) / 180); c.strokeStyle = VOLT; c.stroke();
    put(c, "90+", cx - 2 * s, cy + 16 * s, { size: 46 * s, weight: 800, italic: true, align: "center" });
    put(c, "Added", x + r * 2 + 22 * s, y + 46 * s, { size: 46 * s, weight: 900, italic: true, spacing: 9 * s, shadow: 12 });
    put(c, "Time", x + r * 2 + 20 * s, y + 122 * s, { size: 88 * s, weight: 900, italic: true, color: VOLT, shadow: 12 });
  }
  function tag(c, text, x, y, o) { // a solid label; x is its middle, or its right edge with o.right
    c.font = `${o.italic ? "italic " : ""}900 ${o.size}px ${DISPLAY}`; if ("letterSpacing" in c) c.letterSpacing = (o.spacing || 0) + "px";
    const w = c.measureText(text.toUpperCase()).width + o.size * 1.3, h = o.size * 1.55, left = o.right ? x - w : x - w / 2;
    c.fillStyle = o.bg; c.fillRect(left, y, w, h);
    put(c, text, left + w / 2 + (o.spacing || 0) / 2, y + h * 0.73, { size: o.size, weight: 900, italic: o.italic, color: o.color, align: "center", spacing: o.spacing });
  }
  function box(c, x, y, w, h, value, label, hot) {
    c.fillStyle = hot ? VOLT : "rgba(22,31,62,.94)"; c.fillRect(x, y, w, h);
    put(c, value, x + w / 2, y + h * 0.56, { size: h * 0.5, weight: 900, italic: true, color: hot ? INK : "#fff", align: "center", max: w - 24 });
    put(c, label, x + w / 2, y + h * 0.86, { size: h * 0.17, weight: 700, color: hot ? INK : MUTED, align: "center", spacing: 3, max: w - 16 });
  }
  // who it belongs to, along the bottom of every picture
  function footer(c, ask) {
    const p = WR.store.data.player, y = H - 150;
    c.fillStyle = "rgba(255,255,255,.14)"; c.fillRect(60, y, W - 120, 2);
    c.fillStyle = "#fff"; c.fillRect(60, y + 34, 84, 84);
    put(c, p.number, 102, y + 97, { size: 60, weight: 900, color: INK, align: "center", max: 72 });
    put(c, p.name || "Player", 168, y + 80, { size: 60, weight: 900, italic: true, max: 430 });
    put(c, (p.name || "Player") + " FC · Every answer counts", 170, y + 118, { size: 26, weight: 700, color: MUTED, spacing: 3, max: 420 });
    put(c, ask, W - 60, y + 98, { size: 58, weight: 900, italic: true, color: VOLT, align: "right", max: 400 });
  }
  function stage(art, upTo) { // the night stadium behind everything, fading into the dark
    const cv = document.createElement("canvas"); cv.width = W; cv.height = H;
    const c = cv.getContext("2d");
    c.fillStyle = NIGHT; c.fillRect(0, 0, W, H);
    cover(c, art, 0, 0, W, upTo, 0.5, 0.3);
    const g = c.createLinearGradient(0, 0, 0, upTo);
    g.addColorStop(0, "rgba(5,8,22,.62)"); g.addColorStop(0.3, "rgba(5,8,22,.08)"); g.addColorStop(0.62, "rgba(5,8,22,.3)"); g.addColorStop(1, NIGHT);
    c.fillStyle = g; c.fillRect(0, 0, W, upTo + 2);
    return [cv, c];
  }
  const fonts = () => (document.fonts ? Promise.all(['italic 900 80px "Barlow Condensed"', '800 40px "Barlow Condensed"', '700 40px "Barlow Condensed"', 'italic 800 40px "Barlow Condensed"', '500 30px "Barlow"'].map((f) => document.fonts.load(f))).catch(() => 0) : Promise.resolve());

  /* One result. m: { title, sub, year, art (file name), stars, score (as shown), unit, record, stats: [[value, label], ...] } */
  async function match(m) {
    await fonts();
    const [cv, c] = stage(await load(WR.Art.url(m.art)), 800);
    logo(c, 60, 56, 1);
    tag(c, "Full time", W - 60, 78, { size: 38, bg: "#fff", color: INK, spacing: 8, right: true });
    if (m.record) tag(c, "New record", W / 2, 640, { size: 46, bg: HOT, color: "#fff", italic: true, spacing: 4 });
    put(c, m.title, W / 2, 830, { size: 132, weight: 900, italic: true, align: "center", max: W - 120, shadow: 24 });
    put(c, m.sub + " · Year " + m.year, W / 2, 884, { size: 38, weight: 700, color: MUTED, align: "center", spacing: 7, max: W - 160 });
    for (let i = 0; i < 3; i++) star(c, W / 2 + (i - 1) * 150, 966, 64, i < m.stars);
    put(c, m.score, W / 2, 1150, { size: 150, weight: 900, italic: true, color: VOLT, align: "center", max: 560 });
    const side = m.stats.slice(0, 2);
    side.forEach(([v, l], i) => box(c, i ? W - 60 - 200 : 60, 1050, 200, 118, v, l));
    footer(c, "Can you beat it?");
    return cv;
  }

  /* The season so far, for the year he is playing. */
  async function season() {
    await fonts();
    const G = WR.Goals, d = WR.store.data, year = d.year, L = G.league(year), cup = G.cup(year), card = G.card(year), p = d.player;
    const [cv, c] = stage(await load(WR.Art.url("flood_hero")), 760);
    logo(c, 60, 56, 1);
    tag(c, "Year " + year + " season", W - 60, 78, { size: 38, bg: "#fff", color: INK, spacing: 6, right: true });
    put(c, (p.name || "Player") + " FC", 60, 640, { size: 112, weight: 900, italic: true, max: W - 120, shadow: 24 });
    put(c, nth(L.place), 60, 830, { size: 210, weight: 900, italic: true, color: VOLT, shadow: 20 });
    c.font = `italic 900 210px ${DISPLAY}`; const pw = c.measureText(nth(L.place).toUpperCase()).width;
    put(c, "in the", 86 + pw, 746, { size: 42, weight: 700, color: MUTED, spacing: 6 });
    put(c, "Year " + year + " league", 86 + pw, 816, { size: 70, weight: 900, italic: true, max: W - 150 - pw });
    const bw = (W - 120 - 3 * 14) / 4, by = 872, list = [[L.points, "League points"], ["★ " + G.allStars(), "Stars in all"], [cup.won + "/" + cup.ties.length, "Cup ties won"], [card.overall === null ? "–" : card.overall, "Player rating"]];
    list.forEach(([v, l], i) => box(c, 60 + i * (bw + 14), by, bw, 132, v, l, i === 0));
    // his six skills, each against the mark for the year
    card.skills.forEach((s, i) => {
      const col = i % 2, row = Math.floor(i / 2), x = 60 + col * 494, y = 1046 + row * 50, w = 466;
      put(c, s.value === null ? "–" : s.value, x, y + 30, { size: 42, weight: 900, italic: true, color: s.value !== null && s.value >= 80 ? VOLT : "#fff" });
      put(c, s.name, x + 66, y + 28, { size: 32, weight: 700, spacing: 3 });
      c.fillStyle = "rgba(255,255,255,.14)"; c.fillRect(x + 220, y + 8, w - 220, 16);
      if (s.value !== null) { c.fillStyle = s.value >= 80 ? VOLT : STAR; c.fillRect(x + 220, y + 8, ((w - 220) * (s.value - 40)) / 59, 16); }
      c.fillStyle = "#fff"; c.fillRect(x + 220 + ((w - 220) * 40) / 59 - 2, y + 2, 4, 28);
    });
    footer(c, "Can you beat me?");
    return cv;
  }

  // ----- showing and sending it -----
  let file = null, link = "", words = "";
  async function open(make, name, text) {
    const cv = await make(), blob = await new Promise((ok) => cv.toBlob(ok, "image/png"));
    if (!blob) return;
    if (link) URL.revokeObjectURL(link);
    link = URL.createObjectURL(blob); words = text;
    try { file = new File([blob], name + ".png", { type: "image/png" }); } catch (e) { file = null; }
    $("shareImg").src = link;
    const can = !!(file && navigator.canShare && navigator.canShare({ files: [file] }));
    $("btnShareGo").classList.toggle("hidden", !can);
    $("btnShareSave").classList.toggle("ghost", can);
    $("share").classList.remove("hidden");
  }
  const save = () => { const a = document.createElement("a"); a.href = link; a.download = file ? file.name : "added-time.png"; document.body.append(a); a.click(); a.remove(); };
  function init() {
    $("btnShareGo").addEventListener("click", async () => {
      try { await navigator.share({ files: [file], title: "Added Time", text: words }); }
      catch (e) { if (e && e.name !== "AbortError") { $("btnShareGo").classList.add("hidden"); $("btnShareSave").classList.remove("ghost"); save(); } } // sharing is not allowed here: save it instead
    });
    $("btnShareSave").addEventListener("click", save);
    $("btnShareClose").addEventListener("click", () => $("share").classList.add("hidden"));
    $("share").addEventListener("click", (e) => { if (e.target === $("share")) $("share").classList.add("hidden"); });
  }
  const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  WR.Share = {
    init, draw: { match, season },
    match: (m) => open(() => match(m), "added-time-" + slug(m.title), `${m.score} in ${m.title} on Added Time. Can you beat it?`),
    season: () => { const d = WR.store.data, L = WR.Goals.league(d.year); return open(season, "added-time-season", `${nth(L.place)} in the Year ${d.year} league on Added Time. Can you beat me?`); },
  };
})();
