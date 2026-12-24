/* Added Time: the menu pictures. Each picture shows his own player, so there is a set drawn in advance for the usual
   one, and js/art3d.js draws the rest on the device for any other name, number, kit or hair and keeps them. */
(function () {
  const WR = window.WR;
  const FILES = { hero: "flood_hero", wide: "flood_wide", empty: "flood_empty", win: "flood_win", side: "wing_side", touch: "wing_touch", save: "shoot_save", behind: "shoot_behind", low: "defend_low", above: "pass_above" };
  const CARDS = ["card_gold", "card_silver", "card_bronze"], ALL = Object.values(FILES).concat(CARDS);
  const DRAWN = "Captain|10|tottenham|#5a3820"; // the player in the pictures that come with the game
  const key = () => { const p = WR.store.data.player; return [p.name, p.number, p.team, p.hair].join("|") + (p.kind === "girl" ? "|girl" : ""); };
  const ready = () => key() === DRAWN || !WR.store.data.player.ready;
  let own = {}, ownKey = "";
  const at = (n) => new URL("art/" + n + ".webp", document.baseURI).href;
  const url = (n) => (ready() ? at(n) : (ownKey === key() && own[n]) || "");
  function paint() {
    for (const [k, f] of Object.entries(FILES)) { const u = url(f); document.documentElement.style.setProperty("--art-" + k, u ? `url("${u}")` : "none"); }
    document.documentElement.classList.toggle("photos", Object.values(FILES).some((f) => !url(f))); // still being taken
  }
  // drawn pictures are kept on the device, one set, for the player they show
  const db = (how, run) => new Promise((ok) => {
    try {
      const q = indexedDB.open("addedtime", 1);
      q.onupgradeneeded = () => q.result.createObjectStore("art");
      q.onerror = () => ok(null);
      q.onsuccess = () => { try { const t = q.result.transaction("art", how), r = run(t.objectStore("art")); t.oncomplete = () => { ok(r && r.result); q.result.close(); }; t.onerror = t.onabort = () => ok(null); } catch (e) { ok(null); } };
    } catch (e) { ok(null); }
  });
  function use(k, set) {
    for (const u of Object.values(own)) URL.revokeObjectURL(u);
    own = {}; ownKey = k;
    for (const [n, b] of Object.entries(set)) own[n] = URL.createObjectURL(b);
  }
  let busy = "";
  async function refresh() {
    paint();
    const k = key();
    if (ready() || ownKey === k || busy === k) return;
    busy = k;
    const kept = await db("readonly", (s) => s.get("set"));
    if (kept && kept.key === k && kept.v === 1) { if (key() === k) { use(k, kept.set); paint(); redraw(); } busy = ""; return; }
    const { draw } = await import(new URL("js/art3d.js", document.baseURI).href);
    const set = {};
    const done = await draw(ALL, (name, blob) => {
      if (key() !== k) return false; // he changed his mind about the kit
      set[name] = blob; if (ownKey !== k) use(k, {}); own[name] = URL.createObjectURL(blob); paint(); if (CARDS.includes(name)) redraw(); return true;
    }).catch((e) => { console.error("Pictures not drawn", e); return false; });
    if (done && key() === k) await db("readwrite", (s) => s.put({ v: 1, key: k, set }, "set"));
    busy = "";
    if (key() !== k) refresh();
  }
  const redraw = () => { const h = document.getElementById("home"); if (WR.Season && h && !h.classList.contains("hidden")) WR.Season.render(true); };
  WR.Art = { url, refresh, ready };
})();
