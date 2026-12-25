// Wild Track: screens and the flow of an expedition.
import * as S from "./scene.js";
import { HABITATS, ANIMALS, byId, inHabitat, VERBS, CHAINS, ODD, WEBS, TRACK_PIC } from "./data.js";
import { sign, life, LIFE, picture, PRINTS, WATCH, ODD_BY, oddName } from "./art.js";
import { questionsFor, lineup, adaptQ, captionQ, shuffle, topicOf } from "./keys.js";
import { data, save, reset, found, foundCount, starsFor, totalStars, putPhoto, getPhoto } from "./store.js";
import { unlock, sfx, ambience, setSound, preload } from "./audio.js";
import { CREDITS } from "./credits.js";

const $ = (s, el = document) => el.querySelector(s);
const page = $("#page"), track = $("#track"), panel = $("#panel"), cv = $("#cv"), vf = $("#vf");
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const stars = (n, of = 3) => `<span class="st">${"★".repeat(n)}<i>${"★".repeat(of - n)}</i></span>`;
const ASSET = new URL("../assets/", import.meta.url).href;
const thumb = (id) => `${ASSET}thumbs/${id}.webp`;
const totalFound = () => foundCount(ANIMALS);
const open = (h) => totalFound() >= h.need;
const GROUPS = { mammal: "Mammal", bird: "Bird", reptile: "Reptile", amphibian: "Amphibian", fish: "Fish", insect: "Insect", crustacean: "Crustacean", mollusc: "Mollusc", jellyfish: "Jellyfish", echinoderm: "Starfish family" };
const ICON = {
  map: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2z"/><path d="M9 4v14M15 6v14"/></svg>',
  book: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M4 5a2 2 0 012-2h13v16H6a2 2 0 00-2 2z"/><path d="M4 21V5M9 8h6"/></svg>',
  cup: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"><path d="M7 4h10v5a5 5 0 01-10 0zM7 6H4a3 3 0 003 4M17 6h3a3 3 0 01-3 4M12 14v4M8 20h8"/></svg>',
  cog: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0116 0" stroke-linecap="round"/></svg>',
  arrow: '<svg viewBox="0 0 32 18" fill="none" stroke="#b9502a" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M2 9h26M21 3l7 6-7 6"/></svg>',
};

let mode = "track", sceneReady = false, round = null, tab = "woodland";

function showPage(html, nav) {
  S.stop(); ambience("");
  track.hidden = true; page.hidden = false; page.classList.remove("wild");
  page.innerHTML = `<div class="inner">${html}</div>`;
  let n = $(".nav"); if (n) n.remove();
  if (nav) { n = document.createElement("nav"); n.className = "nav";
    n.innerHTML = [["home", "Explore", ICON.map], ["journal", "Journal", ICON.book], ["records", "Records", ICON.cup], ["me", data.name || "Me", ICON.cog]].map(([k, l, i]) => `<button data-go="${k}" class="${k === nav ? "on" : ""}">${i}<span>${esc(l)}</span></button>`).join("");
    $("#app").appendChild(n); }
  page.scrollTop = 0;
}
document.addEventListener("click", (e) => {
  unlock();
  const b = e.target.closest("[data-go]"); if (!b) return;
  sfx("page", 0.5);
  ({ home, journal: () => journal(tab), records, me: () => settings(false), credits })[b.dataset.go]();
});

// ---------- home
function home() {
  if (!data.year) return settings(true);
  const tf = totalFound(), next = HABITATS.find((h) => !open(h));
  const cards = HABITATS.map((h, i) => {
    const list = inHabitat(h.id), n = foundCount(list), ok = open(h), ch = data.chains[h.id];
    const sub = mode === "track" ? `${n} of ${list.length} found` : ch ? `Best ${ch.best.toFixed(1)} s` : "Not played yet";
    return `<button class="hab ${i === 0 ? "big" : ""} ${ok ? "" : "lock"}" data-hab="${h.id}" ${ok ? "" : "disabled"} style="background-image:url(${ASSET}habitats/${h.id}/tile.jpg)">
      ${ok ? `<span class="n">${mode === "track" ? `${n}/${list.length}` : ch ? stars(ch.stars) : "New"}</span>` : ""}
      <span class="txt"><small>${esc(h.place)}</small><h3>${esc(h.name)}</h3><small>${ok ? sub : `Find ${h.need - tf} more ${h.need - tf === 1 ? "animal" : "animals"} to open`}</small>
      ${mode === "track" ? `<span class="pb"><b style="width:${(100 * n) / list.length}%"></b></span>` : ""}</span></button>`;
  }).join("");
  showPage(`
    <div class="top"><a id="cmHome" class="cmhome" href="../" aria-label="Back to Classmate" title="Back to Classmate"><span class="cmpill"><svg class="cmchev" viewBox="0 0 16 16" aria-hidden="true"><path d="M10 3 5 8l5 5" fill="none" stroke="#1b2340" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg><svg class="cmmark" viewBox="20 22 84 76" aria-hidden="true"><circle cx="55" cy="60" r="27" fill="none" stroke="#2f7df6" stroke-width="18" stroke-linecap="round" stroke-dasharray="126.3 43.4" transform="rotate(46 55 60)"/><circle cx="90" cy="60" r="9.5" fill="#ffb020"/></svg></span></a><span class="logo">Wild <i>Track</i></span><button class="who" data-go="me"><b>${esc((data.name || "?")[0].toUpperCase())}</b>Year ${data.year}</button></div>
    <div class="tally"><div><h2>${tf} of ${ANIMALS.length} animals found</h2><p>${next ? `${next.name} opens at ${next.need} found` : "Every habitat is open"}</p></div>
      <div class="stars">★ ${totalStars()}</div><div class="meter"><b style="width:${(100 * tf) / ANIMALS.length}%"></b></div></div>
    <div class="modes"><button data-mode="track" class="${mode === "track" ? "on" : ""}">Track and photograph</button><button data-mode="chains" class="${mode === "chains" ? "on" : ""}">Food chains</button></div>
    <div class="habs">${cards}</div>`, "home");
  page.querySelectorAll("[data-mode]").forEach((b) => (b.onclick = () => { mode = b.dataset.mode; home(); }));
  page.querySelectorAll("[data-hab]").forEach((b) => (b.onclick = () => { sfx("page", 0.5); mode === "track" ? expedition(b.dataset.hab) : chains(b.dataset.hab); }));
}

// ---------- first run and settings
// The player made on the Classmate home screen, for a first run only: { name, year }, or null. Read only, and treated
// as untrusted text: letters, numbers, spaces, ' and - only, 12 characters at most. "Player" is the default, not a name.
function classmatePlayer() {
  try {
    const p = JSON.parse(localStorage.getItem("classmate.v1")).player;
    if (!p || typeof p !== "object") return null;
    const name = typeof p.name === "string" ? p.name.replace(/[^\p{L}\p{N} '\-]/gu, "").replace(/\s+/g, " ").trim().slice(0, 12).trim() : "";
    const year = [3, 4, 5, 6].includes(p.year) ? p.year : 0;
    const out = { name: name && name !== "Player" ? name : "", year };
    return out.name || out.year ? out : null;
  } catch (e) { return null; }
}
function settings(first) {
  let year = data.year || 3;
  // First run: start from the Classmate player, so the name and year are not asked for twice. Nothing is saved until "Start exploring".
  const cm = first ? classmatePlayer() : null, name = !data.name && cm && cm.name ? cm.name : data.name;
  if (cm && !data.year && cm.year) year = cm.year;
  showPage(`
    ${first ? `<div class="top"><a id="cmHome" class="cmhome" href="../" aria-label="Back to Classmate" title="Back to Classmate"><span class="cmpill"><svg class="cmchev" viewBox="0 0 16 16" aria-hidden="true"><path d="M10 3 5 8l5 5" fill="none" stroke="#1b2340" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg><svg class="cmmark" viewBox="20 22 84 76" aria-hidden="true"><circle cx="55" cy="60" r="27" fill="none" stroke="#2f7df6" stroke-width="18" stroke-linecap="round" stroke-dasharray="126.3 43.4" transform="rotate(46 55 60)"/><circle cx="90" cy="60" r="9.5" fill="#ffb020"/></svg></span></a><span class="logo">Wild <i>Track</i></span></div>` : ""}
    <div class="sheet"><h2>${first ? (cm && cm.name ? `Ready to track, ${esc(cm.name)}?` : "Who is tracking today?") : "Your field kit"}</h2><p class="sub">${first ? "Find the animal from its clues, then take its photograph." : "Change your name, school year or sound."}</p>
      <label class="lab" for="nm">Nickname</label><input class="field" id="nm" maxlength="12" autocomplete="off" value="${esc(name)}" placeholder="Your nickname">
      <label class="lab">School year</label><div class="years">${[3, 4, 5, 6].map((y) => `<button data-y="${y}" class="${y === year ? "on" : ""}">${y}<small>Year</small></button>`).join("")}</div>
      <p class="sub">The clues get harder as the years go up.</p>
      ${first ? "" : `<label class="lab">Sound</label><div class="row"><button class="btn ghost" id="snd">${data.sound ? "Sound is on" : "Sound is off"}</button></div>`}
      <div class="row" style="margin-top:1rem"><button class="btn gold" id="ok">${first ? "Start exploring" : "Save"}</button></div>
    </div>
    ${first ? "" : `<div class="sheet"><h2>More</h2><div class="row" style="margin-top:.6rem"><button class="btn ghost" data-go="credits">Credits</button><a class="btn ghost" href="../" style="text-decoration:none">All Classmate games</a></div>
      <div class="row" style="margin-top:.6rem"><button class="btn ghost" id="wipe">Start again from nothing</button></div></div>`}`, first ? null : "me");
  page.querySelectorAll("[data-y]").forEach((b) => (b.onclick = () => { year = +b.dataset.y; page.querySelectorAll("[data-y]").forEach((x) => x.classList.toggle("on", x === b)); }));
  $("#ok").onclick = () => { data.name = $("#nm").value.trim().slice(0, 12); data.year = year; save(); home(); };
  const snd = $("#snd"); if (snd) snd.onclick = () => { setSound(!data.sound); save(); snd.textContent = data.sound ? "Sound is on" : "Sound is off"; };
  const wipe = $("#wipe"); if (wipe) wipe.onclick = () => { if (wipe.dataset.sure) { reset(); home(); } else { wipe.dataset.sure = 1; wipe.textContent = "Tap again to delete every photo and score"; } };
}
function credits() {
  showPage(`<div class="sheet"><h2>Credits</h2><p class="sub">Wild Track is built from freely licensed work. Thank you to everyone who shared it.</p><div class="credits" style="margin-top:.8rem">${CREDITS}</div>
    <div class="row" style="margin-top:1rem"><button class="btn ghost" data-go="me">Back</button></div></div>`, "me");
}

// ---------- journal
async function journal(habId) {
  tab = habId || tab;
  const list = inHabitat(tab), h = HABITATS.find((x) => x.id === tab);
  showPage(`<div class="sheet"><h2>Field journal</h2><p class="sub">${foundCount(list)} of ${list.length} found in ${esc(h.name.toLowerCase())}. Tap a photo to read your notes.</p>
    <div class="tabs" style="margin-top:.7rem">${HABITATS.map((x) => `<button data-tab="${x.id}" class="${x.id === tab ? "on" : ""}">${esc(x.name)}</button>`).join("")}</div>
    <div class="album">${list.map((a) => { const r = data.animals[a.id]; return r && r.best ? `<button class="pol" data-a="${a.id}"><span class="ph"><img alt="" data-photo="${a.id}" src="${thumb(a.id)}"></span><span class="nm">${esc(a.name)}</span><span class="sc"><span>Best ${r.best}</span>${stars(r.stars)}</span></button>`
      : `<div class="pol"><span class="ph sil"><img alt="" src="${thumb(a.id)}"></span><span class="nm">Not found yet</span><span class="sc"><span>${open(h) ? "Out there somewhere" : "Habitat locked"}</span></span></div>`; }).join("")}</div></div>`, "journal");
  page.querySelectorAll("[data-tab]").forEach((b) => (b.onclick = () => journal(b.dataset.tab)));
  page.querySelectorAll("[data-a]").forEach((b) => (b.onclick = () => animalCard(b.dataset.a)));
  for (const im of page.querySelectorAll("[data-photo]")) { const u = await getPhoto(im.dataset.photo); if (u) im.src = u; }
}
async function animalCard(id) {
  const a = byId[id], r = data.animals[id], u = await getPhoto(id);
  const young = { live: "Born live", egg: "Hatches from an egg", meta: "Hatches from an egg, then changes shape", larva: "Hatches from an egg as a tiny larva" }[a.young];
  showPage(`<div class="sheet"><div class="shot" style="width:min(100%,22rem)"><img alt="Your photograph of the ${esc(a.name)}" src="${u || thumb(id)}"><div class="stamp">${r.best}<small>BEST</small></div><p class="cap">${esc(r.cap || a.name)}</p></div>
    <h2 style="margin-top:1rem">${esc(a.name)}</h2><p class="sub">${stars(r.stars)} · photographed ${r.seen} ${r.seen === 1 ? "time" : "times"}</p>
    <div class="facts"><div class="fact"><b>Group</b><span>${GROUPS[a.group]}, ${["mammal", "bird", "reptile", "amphibian", "fish"].includes(a.group) ? "a vertebrate" : "an invertebrate"}</span></div>
      <div class="fact"><b>Eats</b><span>${esc(a.eats[0].toUpperCase() + a.eats.slice(1))}. It is ${a.diet === "omnivore" ? "an" : "a"} ${a.diet}.</span></div>
      <div class="fact"><b>Young</b><span>${young}</span></div>
      <div class="fact"><b>Sign</b><span>${esc(a.track)}</span></div>
      <div class="fact"><b>Adapted</b><span>${esc(a.adapt.q)} ${esc(a.adapt.opts[a.adapt.a])}.</span></div>
      <div class="fact"><b>Did you know</b><span>${esc(a.fact)}</span></div></div>
    <div class="row" style="margin-top:1rem"><button class="btn ghost" data-go="journal">Back</button><button class="btn gold" id="again">Photograph it again</button></div></div>`, "journal");
  $("#again").onclick = () => expedition(a.hab, a.id);
}

// ---------- records
function records() {
  const rows = HABITATS.map((h) => { const list = inHabitat(h.id), got = list.filter((a) => found(a.id)), avg = got.length ? Math.round(got.reduce((n, a) => n + data.animals[a.id].best, 0) / got.length) : 0, ch = data.chains[h.id];
    return `<div class="rec"><div><b>${esc(h.name)}</b><br><span>${got.length} of ${list.length} found${got.length ? ` · average photo ${avg}` : ""}${ch ? ` · food chains ${ch.best.toFixed(1)} s` : ""}</span></div><em>${got.length === list.length ? "Complete" : open(h) ? "" : "Locked"}</em></div>`; }).join("");
  const top = ANIMALS.filter((a) => found(a.id)).sort((x, y) => data.animals[y.id].best - data.animals[x.id].best).slice(0, 5);
  showPage(`<div class="sheet"><h2>${data.name ? esc(data.name) + "'s records" : "Records"}</h2><p class="sub">${totalFound()} animals found · ${totalStars()} stars · ${data.played} photographs taken</p>${rows}</div>
    <div class="sheet"><h2>Best photographs</h2>${top.length ? top.map((a, i) => `<div class="rec"><div><b>${i + 1}. ${esc(a.name)}</b><br><span>${stars(data.animals[a.id].stars)}</span></div><em>${data.animals[a.id].best}</em></div>`).join("") : `<p class="sub" style="margin-top:.5rem">Take your first photograph to start the list.</p>`}</div>`, "records");
}

// ---------- an expedition: clues, the animal, the photograph, the caption
const vfBlur = (px) => { cv.style.filter = px > 0.15 ? `blur(${px.toFixed(2)}px)` : ""; };
function banner(text, ms = 1800) { const b = $("#banner"); b.textContent = text; b.hidden = false; b.style.animation = "none"; void b.offsetWidth; b.style.animation = ""; clearTimeout(banner.t); banner.t = setTimeout(() => (b.hidden = true), ms); }

async function expedition(habId, wantId) {
  const h = HABITATS.find((x) => x.id === habId);
  page.hidden = true; const n = $(".nav"); if (n) n.remove();
  track.hidden = false; $("#loading").hidden = false; $("#load-bar").style.width = "0"; $("#banner").hidden = true; $("#ring").hidden = true;
  $("#load-text").textContent = `Setting out for the ${h.name.toLowerCase()}`;
  $("#hud-place").textContent = h.name; panel.innerHTML = "";
  if (!sceneReady) { S.init(cv); sceneReady = true; }
  preload(["shutter", "right", "wrong", "rustle", "whoosh", "stamp", "tape", "focus", h.amb]);
  try { await S.loadHabitat(habId, (p) => ($("#load-bar").style.width = Math.round(p * 100) + "%")); }
  catch (e) { $("#load-text").textContent = "The habitat could not be loaded. Check your connection and try again."; setTimeout(home, 2500); return; }
  await nextAnimal(habId, wantId);
  $("#loading").hidden = true; ambience(h.amb);
}

async function nextAnimal(habId, wantId) {
  const list = inHabitat(habId), unseen = list.filter((a) => !found(a.id) && (!round || round.a.id !== a.id));
  const pool = unseen.length ? unseen : list.filter((a) => !round || round.a.id !== a.id).sort((x, y) => (data.animals[x.id]?.best || 0) - (data.animals[y.id]?.best || 0)).slice(0, 3);
  const a = wantId ? byId[wantId] : pool[Math.floor(Math.random() * pool.length)];
  const qs = questionsFor(a, data.year, data.known, data.last);
  data.last = qs.map(topicOf);
  round = { a, hab: habId, qs, i: 0, right: 0, first: 0, total: qs.length + 1 + (data.year >= 5 ? 1 : 0), tags: [], redo: [], phase: "clue", f: 0, t0: performance.now() };
  $("#ring").hidden = true; spotsEl.innerHTML = ""; $(".brk").classList.remove("ok");
  await S.placeAnimal(a); S.setZoom(0); S.setSway(0);
  S.start(tick); hud(); clue();
}

function hud() {
  const r = round, steps = r.qs.length + 1;
  track.classList.toggle("reading", !["photo", "seek"].includes(r.phase)); track.classList.toggle("seeking", r.phase === "seek"); track.classList.toggle("shooting", r.phase === "photo");
  $("#hud-step").textContent = r.phase === "seek" ? `Find sign ${r.i + 1} of ${steps}` : r.phase === "again" ? "Look again" : r.phase === "clue" ? `Sign ${Math.min(r.i + 1, steps)} of ${steps}` : r.phase === "photo" ? "Take the shot" : "";
  const z = ["clue", "seek", "again"].includes(r.phase) ? (r.i / steps) * 0.85 : 1;
  $("#hud-zoom").style.width = z * 100 + "%"; $("#hud-mm").textContent = Math.round(70 + z * 530) + " mm";
  $("#hud-sharp").textContent = "";
}
function trail() { return `<div class="trail"><em>Key so far</em>${round.tags.map((t) => `<span class="${t.ok ? "" : "learnt"}">${esc(t.t)}</span>`).join("") || `<em style="text-transform:none;letter-spacing:0">Something is hiding here</em>`}</div>`; }
const an = (name) => { const n = /^(African|Nile|Arctic)/.test(name) ? name : name[0].toLowerCase() + name.slice(1); return `${/^[aeiou]/i.test(n) ? "an" : "a"} ${n}`; };

const signPic = (k) => { const u = S.signPicture(k); return u ? `<img alt="" src="${u}">` : sign(k); };

// One question. retry: a wrong tap is crossed out and the player goes again, with no marks for the second try.
function ask({ label, clueText, pic, q, opts, a, why, retry, onDone }) {
  panel.innerHTML = `${trail()}<div class="clue"><span class="cpic">${signPic(pic)}</span><p><small>${label}</small>${esc(clueText)}</p></div><p class="q">${esc(q)}</p>
    <div class="opts ${opts.length === 2 ? "two" : ""}">${opts.map((o, i) => `<button class="opt" data-i="${i}">${esc(o)}</button>`).join("")}</div>`;
  panel.scrollTop = 0; panel.classList.remove("done"); let first = true;
  panel.querySelectorAll(".opt").forEach((b) => (b.onclick = () => {
    const ok = +b.dataset.i === a;
    if (!ok && retry && first) { first = false; b.disabled = true; b.classList.add("wrong"); sfx("wrong", 0.8); const old = $(".why", panel); if (old) old.remove();
      const w = document.createElement("p"); w.className = "why no"; w.innerHTML = `<b>Not that one.</b> ${esc(retry)}`; $(".opts").before(w); return; }
    const w0 = $(".why", panel); if (w0) w0.remove();
    panel.classList.add("done");
    panel.querySelectorAll(".opt").forEach((x) => { x.disabled = true; const i = +x.dataset.i; if (i === a) x.classList.add("right"); else if (x === b) x.classList.add("wrong"); else x.classList.add("dim"); });
    sfx(ok ? "right" : "wrong", ok ? 0.7 : 0.8); if (!ok) sfx("rustle", 0.6);
    const w = document.createElement("p"); w.className = "why" + (ok ? "" : " no"); w.innerHTML = `<b>${ok ? "Yes." : "Not quite."}</b> ${ok ? "" : `The answer is <u>${esc(opts[a])}</u>. `}${esc(why)}`;
    const nx = document.createElement("button"); nx.className = "btn gold next"; nx.textContent = "Carry on";
    $(".opts").after(w, nx); panel.scrollTop = panel.scrollHeight;
    nx.onclick = () => { nx.onclick = null; nx.disabled = true; onDone(ok && first); }; // once only: a double tap must not count twice
    if (ok && round && ["clue", "again"].includes(round.phase)) { S.glimpse(1.1, 2.1); }
  }));
}

// First find the sign. Some are things an animal left behind, lying in the scene among ordinary things.
// Others are the animal itself, going past: those are watched for.
const spotsEl = $("#spots");
function seek(pic, then) {
  const r = round, watch = WATCH.includes(pic); r.phase = "seek"; hud(); S.setZoom(0.12 * r.i); S.panTo("centre"); clearInterval(r.watcher); r.tapped = null; S.clearSigns();
  // never two watches running: the second time you are already watching it, so the clue comes straight away
  if (watch && r.watched) { r.watched = false; S.search(false); S.glimpse(1.6); sfx("rustle", 0.35); panel.innerHTML = ""; setTimeout(() => round === r && then(true), 900); return; }
  r.watched = watch; S.search(!watch);
  panel.classList.remove("done"); spotsEl.innerHTML = "";
  const head = watch ? "Something is moving" : r.i === 0 ? "Something has been here" : r.i === r.qs.length ? "One last sign" : "Find the next sign";
  const hint = watch ? "Keep still and watch. Tap it as it goes past." : r.i === 0 ? "Drag the picture to look around. Tap something an animal has left behind." : "Look around. Tap something an animal has left behind.";
  panel.innerHTML = `${trail()}<div class="seek"><p class="q">${head}</p><p class="hint" id="seekhint" aria-live="polite">${hint}</p><button class="btn ghost" id="showme"${watch ? " hidden" : ""}>${watch ? "I saw it" : "Show me"}</button></div>`;
  let over = false;
  const got = () => { if (over || round !== r) return; over = true; clearInterval(r.watcher); sfx("rustle", 0.6); S.setSign(null); setTimeout(() => { spotsEl.innerHTML = ""; if (round === r) { S.clearSigns(); S.search(false); then(); } }, 420); };
  if (watch) {
    let passes = 0, missed = 0; const go = () => { if (over || round !== r) return clearInterval(r.watcher); if (++passes > 3 || missed > 2) { const b = $("#showme"); if (b) b.hidden = false; } S.glimpse(2.6); sfx("rustle", 0.35); };
    clearInterval(r.watcher); r.watcher = setInterval(go, 3800); setTimeout(go, 700);
    r.tapped = (x, y) => { const p = S.petAt(); if (p && Math.hypot(x - p.x, y - p.y) < p.r) return got();
      missed++; sfx("page", 0.4); if ($("#seekhint")) $("#seekhint").textContent = p ? `Only leaves moved there. Look further ${x < p.x ? "right" : "left"}.`.replace("leaves", r.hab === "reef" ? "water" : r.hab === "polar" ? "snow" : r.hab === "savannah" ? "grass" : "leaves") : "It has gone behind something. Wait for it to come past again."; };
    $("#showme").onclick = got; return;
  }
  r.tapped = null;
  const odd = shuffle(ODD_BY[r.hab].filter((k) => !(pic === "weed" && k === "seagrass"))).slice(0, 2), things = Math.random() < 0.2 ? [odd[0], pic, odd[1]] : Math.random() < 0.5 ? [pic, ...odd] : [...odd, pic]; // mostly out of view to begin with
  S.hideSigns(things.map((k) => ({ key: k, svg: picture(k), print: PRINTS.includes(k), sign: k === pic })));
  spotsEl.innerHTML = things.map((k, i) => `<button class="spot" data-i="${i}" aria-label="Something on the ground"></button>`).join("");
  $("#showme").onclick = () => { S.panTo("sign"); const b = spotsEl.children[things.indexOf(pic)]; if (b) b.classList.add("here"); };
  [...spotsEl.children].forEach((b, i) => (b.onclick = () => {
    if (over || r.phase !== "seek" || dragged) return;
    if (things[i] === pic) { b.classList.add("got"); S.setSign(i); got(); return; }
    b.remove(); S.dropSign(i); sfx("page", 0.5); $("#seekhint").textContent = `That is only ${oddName(things[i])}. No animal left it. Keep looking.`;
  }));
}
function moveSpots() {
  for (const b of spotsEl.children) { const p = S.signAt(+b.dataset.i); if (!p) continue; b.style.left = 50 + p.x * 50 + "%"; b.style.top = 50 - p.y * 50 + "%"; b.style.width = b.style.height = Math.max(56, p.r) + "px"; b.hidden = Math.abs(p.x) > 1.15; }
}

function clue() {
  const r = round;
  if (r.i < r.qs.length) {
    const q = r.qs[r.i];
    seek(q.pic, (still) => { r.phase = "clue"; hud();
      ask({ label: still ? "Still watching" : "You notice", clueText: q.clue, pic: q.pic, q: q.q, opts: q.opts, a: q.a, why: q.why, onDone: (ok) => {
        const k = topicOf(q); if (ok) { r.right++; r.first++; data.known[k] = (data.known[k] || 0) + 1; } else { data.known[k] = 0; r.redo.push(q); }
        r.tags.push({ t: q.tag, ok }); r.i++; sfx("whoosh", 0.35); clue(); } }); });
  } else if (r.redo.length) again();
  else {
    const l = lineup(r.a);
    seek(TRACK_PIC[r.a.id], () => { r.phase = "clue"; hud();
      ask({ label: "One last sign", clueText: r.a.track, pic: TRACK_PIC[r.a.id], q: "What have you found?", opts: l.opts, a: l.a, retry: `Check it against your key: ${r.tags.map((t) => t.t.toLowerCase()).join(", ")}.`, why: `It is ${an(r.a.name)}. ${l.why}`, onDone: (ok) => { if (ok) { r.right++; r.first++; } r.i++; showAnimal(); } }); });
  }
}
// A clue read wrongly comes straight back, for half marks.
function again() {
  const r = round, q = r.redo.shift(), opts = shuffle(q.opts); r.phase = "again"; hud();
  ask({ label: "Look at this sign again", clueText: q.clue, pic: q.pic, q: q.q, opts, a: opts.indexOf(q.opts[q.a]), why: q.why, onDone: (ok) => { if (ok) { r.right += 0.5; const t = r.tags.find((x) => x.t === q.tag && !x.ok); if (t) t.ok = true; } clue(); } });
}

function showAnimal() {
  const r = round; r.phase = "seen"; hud(); S.panTo("centre");
  S.setZoom(1); S.reveal(); sfx("rustle", 0.7); sfx("focus", 0.5);
  setTimeout(() => banner(r.a.name, 2200), 500);
  if (data.year >= 5) {
    const q = adaptQ(r.a);
    setTimeout(() => round === r && ask({ label: "Look closely", clueText: "Every animal is adapted to the place it lives.", pic: "magnify", q: q.q, opts: q.opts, a: q.a, why: q.why, onDone: (ok) => { if (ok) { r.right++; r.first++; } photo(); } }), 1700);
  } else setTimeout(() => round === r && photo(), 2300);
}

const SHOOT_HINT = "Drag the picture to keep the animal in the frame. Press the button when the ring is small and green.";
function photo() {
  const r = round; r.phase = "photo"; r.lost = ""; r.tPhoto = performance.now(); hud(); panel.classList.remove("done");
  S.setSway(1 + (data.year - 3) * 0.3); $("#ring").hidden = false;
  panel.innerHTML = `${trail()}<div class="shoot"><p class="q">Take the photograph</p><p class="hint" aria-live="polite">${SHOOT_HINT}</p>
    <div class="meterf"><b id="fm"></b></div><button class="shutter" id="shutter" aria-label="Take the photograph"></button></div>`;
  $("#shutter").onclick = shoot;
}

function tick(dt, t) {
  const r = round; if (!r) return;
  const z = S.state.view.zoom;
  moveSpots();
  if (r.phase === "seek") vfBlur(S.glimpsing() ? mist(r) : 0);
  else if (r.phase === "clue" || r.phase === "again") vfBlur(S.glimpsing() ? mist(r) + 2 : 2.2);
  else if (r.phase === "seen") vfBlur(0);
  else if (r.phase === "photo") {
    const period = 2.3 - 0.2 * (data.year - 3);
    r.f = 0.5 + 0.5 * Math.sin(((performance.now() - r.tPhoto) / 1000) * (2 * Math.PI / period) - 1.2);
    const a = S.aim(); r.off = Math.hypot(a.x, a.y * 0.8);
    const lost = r.off < 0.8 ? "" : Math.abs(a.x) > Math.abs(a.y) ? (a.x < 0 ? "left" : "right") : a.y > 0 ? "up" : "down", hint = $(".shoot .hint", panel);
    if (hint && r.lost !== lost) { r.lost = lost; hint.textContent = lost ? `Look ${lost}. The animal is slipping out of the picture.` : SHOOT_HINT; }
    const ring = $("#ring"), size = 3.2 + 9 * (1 - r.f);
    ring.firstElementChild.style.width = ring.firstElementChild.style.height = size + "rem";
    ring.classList.toggle("ok", r.f > 0.86); $(".brk").classList.toggle("ok", r.off < 0.4);
    vfBlur((1 - r.f) * 3.5);
    const fm = $("#fm"); if (fm) fm.style.width = Math.round(quality(r) * 100) + "%";
  } else vfBlur(0);
}
// how hard the passing animal is to make out: only a smudge at the first sign, clearer with each one read
const mist = (r) => (r.a.move === "hover" ? Math.max(1.2, 2 - 0.3 * r.i) : Math.max(3.5, 9 - 1.6 * r.i)) * Math.max(1, cv.clientHeight / 420);
const quality = (r) => { const f = Math.min(1, Math.max(0, (r.f - 0.2) / 0.62)), fr = Math.min(1, Math.max(0, 1.25 - r.off / 0.6)); return (0.6 * f + 0.4 * fr) * Math.min(1, Math.max(0, (1.25 - r.off) / 0.45)); }; // nothing in the frame, nothing for sharpness

function shoot() {
  const r = round; if (r.phase !== "photo") return;
  r.q = quality(r); r.phase = "shot"; S.setSway(0); vfBlur(0);
  sfx("shutter", 0.9); const fl = $("#flash"); fl.classList.remove("go"); void fl.offsetWidth; fl.classList.add("go");
  r.url = S.snapshot((1 - r.q) * 5); $("#ring").hidden = true; hud();
  caption();
}

function caption() {
  const r = round, c = captionQ(r.a), parts = r.a.line.split("___");
  panel.innerHTML = `<div class="shot"><img alt="Your photograph" src="${r.url}"><p class="cap">${esc(parts[0])}<u id="blank">&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;</u>${esc(parts[1])}</p></div>
    <p class="q" style="font-size:1.2rem">Choose the best word for your caption</p><div class="opts" style="grid-template-columns:repeat(3,1fr)">${c.opts.map((o, i) => `<button class="opt" style="text-align:center" data-i="${i}">${esc(o)}</button>`).join("")}</div>`;
  sfx("tape", 0.5); panel.scrollTop = 0;
  panel.querySelectorAll(".opt").forEach((b) => (b.onclick = () => {
    const ok = +b.dataset.i === c.a; r.capOk = ok;
    panel.querySelectorAll(".opt").forEach((x) => { x.disabled = true; const i = +x.dataset.i; if (i === c.a) x.classList.add("right"); else if (x === b) x.classList.add("wrong"); else x.classList.add("dim"); });
    $("#blank").textContent = r.a.verb; sfx(ok ? "right" : "wrong", 0.7);
    const w = document.createElement("p"); w.className = "why" + (ok ? "" : " no"); w.innerHTML = `<b>${esc(r.a.verb[0].toUpperCase() + r.a.verb.slice(1))}:</b> ${esc(VERBS[r.a.verb])}.${ok ? "" : ` <b>${esc(c.opts[+b.dataset.i])}</b> means it ${esc(VERBS[c.opts[+b.dataset.i]] || "moved another way")}.`}`;
    const nx = document.createElement("button"); nx.className = "btn gold next"; nx.textContent = "See your photograph";
    panel.append(w, nx); panel.scrollTop = panel.scrollHeight; nx.onclick = () => { nx.onclick = null; result(); };
  }));
}

function result() {
  const r = round, a = r.a, before = totalFound();
  const clues = Math.round((60 * Math.min(r.right, r.total)) / r.total), focus = Math.round(25 * r.q), cap = r.capOk ? 15 : 0, score = clues + focus + cap, st = starsFor(score);
  // Too few signs read correctly at the first try: it was spotted, but it does not go in the journal yet. Second tries earn marks, not the page.
  const had = found(a.id), earned = had || r.first / r.total >= 0.4;
  const rec = data.animals[a.id] || { best: 0, stars: 0, seen: 0, cap: "" }, old = rec.best, better = earned && score > old;
  data.played++;
  if (earned) { data.animals[a.id] = rec; rec.seen++; if (better) { rec.best = Math.max(score, 1); rec.stars = st; rec.cap = a.line.replace("___", a.verb); putPhoto(a.id, r.url); } }
  save();
  const opened = HABITATS.find((h) => h.need > before && h.need <= totalFound()), half = (n) => String(n).replace(".5", "½").replace(/^0½/, "½");
  r.phase = "done"; hud(); sfx(earned ? "stamp" : "page", 0.9);
  panel.innerHTML = `<div class="res"><div class="shot"><img alt="Your photograph of the ${esc(a.name)}" src="${r.url}"><div class="stamp">${score}<small>OF 100</small></div><p class="cap">${esc(a.name)}</p></div>
      <div><div class="bigst">${"★".repeat(earned ? st : 0)}<i>${"★".repeat(3 - (earned ? st : 0))}</i></div><p class="best">${!earned ? "Spotted, but not in your journal yet" : !had ? "New in your journal" : better ? `New best. Your old best was ${old}` : `Your best is still ${old}`}</p></div>
      <div class="bd"><div><span>Signs read right</span><b>${half(r.right)} of ${r.total} · ${clues}</b></div><div><span>Sharp and in frame</span><b>${focus} of 25</b></div><div><span>Caption word</span><b>${cap} of 15</b></div></div></div>
    <p class="dyk">${earned ? `<b>${opened ? `${esc(opened.name)} is now open.` : "Did you know?"}</b> ${esc(a.fact)}` : `<b>Track it again.</b> Read ${Math.ceil(r.total * 0.4)} of the ${r.total} signs correctly first time and this page is yours. You already know what to look for.`}</p>
    <div class="row next last"><button class="btn ghost" id="toj">Journal</button><button class="btn gold" id="more">${earned ? "Next animal" : "Track it again"}</button></div>`;
  panel.scrollTop = 0;
  $("#toj").onclick = () => { round = null; journal(a.hab); };
  $("#more").onclick = () => { panel.innerHTML = ""; nextAnimal(a.hab, earned ? undefined : a.id); };
}

// drag to aim the lens
let dragged = false;
{ let last = null, from = null;
  vf.addEventListener("pointerdown", (e) => { if (e.target.closest("button:not(.spot)")) return; dragged = false; last = from = { x: e.clientX, y: e.clientY }; });
  vf.addEventListener("pointermove", (e) => { if (!last || !round || !["photo", "seek"].includes(round.phase)) return;
    if (!dragged && Math.hypot(e.clientX - from.x, e.clientY - from.y) > 8) { dragged = true; vf.setPointerCapture(e.pointerId); }
    if (!dragged && round.phase === "seek") return;
    const r = vf.getBoundingClientRect(); S.nudge((e.clientX - last.x) / r.width, (e.clientY - last.y) / r.height); last = { x: e.clientX, y: e.clientY }; });
  const up = (e) => { if (last && !dragged && e.type === "pointerup" && round && round.phase === "seek" && round.tapped) { const b = vf.getBoundingClientRect(); round.tapped(e.clientX - b.left, e.clientY - b.top); } last = null; };
  vf.addEventListener("pointerup", up); vf.addEventListener("pointercancel", up); }
$("#quit").onclick = () => { if (round) clearInterval(round.watcher); round = null; spotsEl.innerHTML = ""; home(); };

// ---------- food chains: built out in the habitat, then broken to see what happens
function chains(habId) {
  const h = HABITATS.find((x) => x.id === habId), picked = shuffle(CHAINS[habId].map((c, i) => ({ c, odd: ODD[habId][i] }))).slice(0, 5), set = picked.map((x) => x.c), rounds = set.length + (data.year >= 5 ? 1 : 0);
  const nameToId = { ...Object.fromEntries(ANIMALS.map((a) => [a.name, a.id])), "Red deer": "red_deer_stag" };
  const pic = (name) => `<span class="pic">${LIFE[name] ? life(name) : `<img alt="" src="${thumb(nameToId[name])}">`}</span><b>${esc(name)}</b>`;
  let ci = 0, miss = 0, t0 = performance.now(), held = 0, stopAt = 0, timer = null;
  const time = () => ((stopAt || performance.now()) - t0 - held) / 1000, clock = () => time().toFixed(1);
  const pause = () => { if (!stopAt) stopAt = performance.now(); }, go = () => { if (stopAt) { held += performance.now() - stopAt; stopAt = 0; } };
  const frame = (body) => {
    showPage(`<div class="chainpage"><div class="cbar"><button class="ib" data-go="home" aria-label="Leave food chains"><svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg></button><span class="chip">${esc(h.name)}</span><span class="pips">${Array.from({ length: rounds }, (_, i) => `<i class="${i < ci ? "d" : i === ci ? "n" : ""}"></i>`).join("")}</span><span class="chip mono" id="ck">${clock()} s</span></div>${body}</div>`, null);
    page.classList.add("wild"); page.style.setProperty("--scene", `url(${ASSET}habitats/${h.id}/tile.jpg)`);
    clearInterval(timer); timer = setInterval(() => { const k = $("#ck"); if (k) k.textContent = clock() + " s"; else clearInterval(timer); }, 100);
  };
  const links = (chain, cell) => `<div class="links n${chain.length}">${chain.map((n, i) => `${i ? `<span class="arrow" data-k="${i}">${ICON.arrow}<em>eaten by</em></span>` : `<span class="sun" aria-hidden="true"></span>`}${cell(n, i)}`).join("")}</div>`;
  const shake = (b) => { miss++; sfx("wrong", 0.8); b.classList.remove("wrong"); void b.offsetWidth; b.classList.add("wrong"); };
  const low = (x) => x.toLowerCase().replace(/^nile/, "Nile");
  const build = () => {
    go(); const chain = set[ci], odd = picked[ci].odd, pool = shuffle([...chain.map((n, i) => ({ n, i })), { n: odd[0], i: -1 }]); let at = 0;
    frame(`<div class="say"><h2 id="say">What makes its own food?</h2><p id="sub">Every food chain starts with a producer, which uses sunlight. One tile here does not belong.</p></div>
      ${links(chain, (n, i) => `<span class="node empty" data-n="${i}"><span class="num">${i + 1}</span></span>`)}
      <div class="pool">${pool.map((p) => `<button class="node" data-i="${p.i}">${pic(p.n)}</button>`).join("")}</div>`);
    page.querySelectorAll(".pool .node").forEach((b) => (b.onclick = () => {
      const i = +b.dataset.i;
      if (i < 0) { shake(b); $("#sub").textContent = `The ${low(odd[0])} does not belong in this chain. It eats ${odd[1]}.`; return; }
      if (i !== at) { shake(b); $("#sub").textContent = at === 0 ? `${chain[i]} must eat to get energy, so it is not the producer.` : `${chain[i]} does not eat ${chain[at - 1].toLowerCase()} in this chain.`; return; }
      const slot = page.querySelector(`[data-n="${i}"]`); slot.className = "node in"; slot.innerHTML = pic(chain[i]); b.classList.add("used"); b.disabled = true;
      const ar = page.querySelector(`.arrow[data-k="${i}"]`); if (ar) ar.classList.add("flow");
      at++; sfx("right", 0.6, 1 + at * 0.08);
      if (at < chain.length) { $("#say").textContent = `What eats the ${chain[i].toLowerCase().replace(/^nile/, "Nile")}?`; $("#sub").textContent = i === 0 ? "The energy from the sun is now in the plant. It moves to whatever eats it." : "The energy moves along to the next animal."; }
      else { $("#say").textContent = "The chain is complete"; $("#sub").textContent = "Energy flows from the sun, all the way along."; page.querySelector(".pool").classList.add("gone"); pause(); setTimeout(() => page.contains(slot) && quiz(chain), 1500); }
    }));
  };
  const plural = (t) => t.replace(/(krill|plankton|fish|deer|algae)s\b/g, "$1").replace("deers", "deer").replace(/flys\b/, "flies").replace(/butterflys\b/, "butterflies").replace(/mouses\b/, "mice");
  const quiz = (chain) => {
    go(); const n = chain.length, kinds = [];
    if (data.year <= 4) kinds.push({ q: "Tap a predator", ok: (i) => i >= 2, why: "A predator hunts and eats other animals." }, { q: "Tap an animal that is prey", ok: (i) => i >= 1 && i < n - 1, why: "Prey are animals that get eaten by a predator." }, { q: "Tap a consumer", ok: (i) => i >= 1, why: "A consumer cannot make its own food, so it has to eat." });
    const gone = 1 + Math.floor(Math.random() * (n - 2)), up = Math.random() < 0.5;
    const what = up ? { gone, q: `All the ${low(chain[gone])}s vanish. What happens to the ${low(chain[gone + 1])}?`, opts: ["There will be fewer, with less to eat", "There will be more, with more space", "Nothing changes"], hit: gone + 1, grow: false, why: `The ${low(chain[gone + 1])} has lost a food it depends on. Every link matters.` }
      : { gone, q: `All the ${low(chain[gone])}s vanish. What happens to the ${low(chain[gone - 1])}?`, opts: ["There will be more, with less eating it", "There will be fewer, as they needed each other", "Nothing changes"], hit: gone - 1, grow: true, why: `With no ${low(chain[gone])} eating it, the ${low(chain[gone - 1])} can spread.` };
    what.q = plural(what.q);
    // Years 5 and 6: with four links, follow the change two links along
    if (data.year >= 5 && n === 4 && Math.random() < 0.7) { const down = Math.random() < 0.5, w = down
      ? { gone: 3, q: `All the ${low(chain[3])}s vanish. What happens to the ${low(chain[1])} in the end?`, opts: ["There will be fewer, as more things hunt it", "There will be more, with fewer hunters", "Nothing changes, it is two links away"], hit: 1, grow: false, why: `With no ${low(chain[3])}, more ${plural(low(chain[2]) + "s")} survive. They eat more ${plural(low(chain[1]) + "s")}. A change runs all along the chain.` }
      : { gone: 1, q: `All the ${low(chain[1])}s vanish. What happens to the ${low(chain[3])} in the end?`, opts: ["There will be fewer, as its food runs short", "There will be more, with fewer rivals", "Nothing changes, it is two links away"], hit: 3, grow: false, why: `With no ${low(chain[1])}, the ${low(chain[2])} goes hungry. Then the ${low(chain[3])} has less to eat too.` };
      w.q = plural(w.q); return vanish(chain, w); }
    if (data.year >= 4 && (data.year > 4 || Math.random() < 0.5)) return vanish(chain, what);
    const k = kinds[Math.floor(Math.random() * kinds.length)];
    frame(`<div class="say"><h2>${k.q}</h2><p>The arrows show where the energy goes: into whatever does the eating.</p></div>${links(chain, (x, i) => `<button class="node in" data-i="${i}">${pic(x)}</button>`)}<div id="after"></div>`);
    page.querySelectorAll(".arrow").forEach((x) => x.classList.add("flow"));
    page.querySelectorAll(".links .node").forEach((b) => (b.onclick = () => { if (!k.ok(+b.dataset.i)) return shake(b); b.classList.add("pick"); page.querySelectorAll(".links .node").forEach((x) => (x.disabled = true)); after(k.why); }));
  };
  const vanish = (chain, w) => {
    const right = w.opts[0], opts = shuffle(w.opts);
    frame(`<div class="say"><h2>${esc(w.q)}</h2></div>${links(chain, (x, i) => `<span class="node in ${i === w.gone ? "lost" : ""}" data-n="${i}">${pic(x)}</span>`)}<div id="after"><div class="opts">${opts.map((o) => `<button class="opt">${esc(o)}</button>`).join("")}</div></div>`);
    page.querySelectorAll(".arrow").forEach((x) => { if (+x.dataset.k !== w.gone && +x.dataset.k !== w.gone + 1) x.classList.add("flow"); else x.classList.add("cut"); });
    page.querySelectorAll(".opt").forEach((b) => (b.onclick = () => { if (b.textContent !== right) { shake(b); b.disabled = true; return; } page.querySelector(`[data-n="${w.hit}"]`).classList.add(w.grow ? "more" : "fewer"); after(w.why); }));
  };
  const after = (why, nextStep) => { sfx("right", 0.7); pause(); $("#after").innerHTML = `<p class="why"><b>Yes.</b> ${esc(why)}</p><button class="btn gold" id="nx">${nextStep ? "Carry on" : ci + 1 < set.length ? "Next chain" : ci + 1 < rounds ? "Now a food web" : "Finish"}</button>`; $("#nx").onclick = () => { $("#nx").onclick = null; if (nextStep) return nextStep(); ci++; ci < set.length ? build() : ci < rounds ? web(0) : done(); }; };
  // Years 5 and 6 finish with a small web: one hunter, two kinds of prey, and what happens when one of them goes
  const web = (step) => {
    go(); const [p1, h1, p2, h2, top] = WEBS[habId], one = p1 === p2, L = (x) => low(x), qs = [
      { q: `All the ${L(h1)}s vanish. What will the ${L(top)} do?`, opts: [`Eat more ${plural(L(h2) + "s")}`, `Start eating ${L(p1)}`, "Die out at once"], hit: 4, cls: "pick", why: `In a web an animal can have more than one food. The ${L(top)} still has ${plural(L(h2) + "s")}.` },
      { q: `So what happens to the ${L(h2)}s at first?`, opts: ["There will be fewer, hunted more than before", `There will be more, as the ${L(top)} leaves them alone`, "Nothing changes, no link was cut near it"], hit: 3, cls: "fewer", why: `The ${L(top)} now hunts ${plural(L(h2) + "s")} for all its food, so fewer are left.` },
      ...(one ? [] : [{ q: `And what happens to the ${L(p1)}?`, opts: [`There will be more, with no ${L(h1)} eating it`, "There will be less, with fewer animals about", "Nothing changes"], hit: 0, cls: "more", why: `Nothing here is eating the ${L(p1)} now, so it can spread.` }])], w = qs[step], right = w.opts[0];
    const cell = (x, i) => `<span class="node in ${i === 1 ? "lost" : ""}" data-n="${i}" style="grid-area:n${i}">${pic(x)}</span>`;
    frame(`<div class="say"><h2>${esc(plural(w.q))}</h2><p>Arrows show where the energy goes.</p></div>
      <div class="web ${one ? "one" : ""}">${cell(p1, 0)}${one ? "" : cell(p2, 2)}${cell(h1, 1)}${cell(h2, 3)}${cell(top, 4)}<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"></svg></div>
      <div id="after"><div class="opts">${shuffle(w.opts).map((o) => `<button class="opt">${esc(o)}</button>`).join("")}</div></div>`);
    // arrows run from the edge of one tile to the edge of the next, whichever way the web is laid out
    const box = page.querySelector(".web"), draw = () => { if (!page.contains(box)) return; const B = box.getBoundingClientRect(), art = box.querySelector(":scope > svg"), at = (i) => { const r = box.querySelector(`[data-n="${i}"]`).getBoundingClientRect(); return { x: r.left + r.width / 2 - B.left, y: r.top + r.height / 2 - B.top, w: r.width / 2 + 7, h: r.height / 2 + 7 }; };
      art.setAttribute("viewBox", `0 0 ${B.width} ${B.height}`);
      art.innerHTML = [[0, 1], [one ? 0 : 2, 3], [1, 4], [3, 4]].map(([a, b]) => { const f = at(a), g = at(b), dx = g.x - f.x, dy = g.y - f.y, L2 = Math.hypot(dx, dy), ux = dx / L2, uy = dy / L2, out = (o) => Math.min(o.w / Math.abs(ux || 1e-6), o.h / Math.abs(uy || 1e-6)), s = out(f), e = L2 - out(g), P = (t, side = 0) => `${(f.x + ux * t - uy * side).toFixed(1)} ${(f.y + uy * t + ux * side).toFixed(1)}`;
        return `<path class="${a === 1 || b === 1 ? "cut" : ""}" d="M${P(s)}L${P(e)}M${P(e - 9, 8)}L${P(e)}L${P(e - 9, -8)}"/>`; }).join(""); };
    setTimeout(draw, 450); // once the tiles have landed
    page.querySelectorAll(".opt").forEach((b) => (b.onclick = () => { if (b.textContent !== right) { shake(b); b.disabled = true; return; } page.querySelector(`[data-n="${w.hit}"]`).classList.add(w.cls); after(w.why, step + 1 < qs.length ? () => web(step + 1) : null); }));
  };
  const done = () => {
    clearInterval(timer); const total = +clock() + miss * 3, st = miss === 0 ? 3 : miss <= 2 ? 2 : 1, old = data.chains[habId], better = !old || total < old.best;
    if (better) data.chains[habId] = { best: total, stars: Math.max(st, old ? old.stars : 0) }; else old.stars = Math.max(old.stars, st);
    save(); sfx("stamp", 0.9);
    showPage(`<div class="sheet" style="text-align:center"><h2>${esc(h.name)} food chains</h2><div class="bigst" style="margin:.6rem 0">${"★".repeat(st)}<i>${"★".repeat(3 - st)}</i></div>
      <p style="font-family:var(--display);font-weight:800;font-size:2.6rem;line-height:1">${total.toFixed(1)} s</p><p class="sub">${miss ? `${miss} wrong ${miss === 1 ? "tap" : "taps"}, 3 seconds added for each` : "Not one wrong tap"}</p>
      <p class="best" style="margin-top:.5rem">${!old ? "First time on the board" : better ? `New best. Your old best was ${old.best.toFixed(1)} s` : `Your best is ${old.best.toFixed(1)} s`}</p>
      <div class="row" style="margin-top:1rem"><button class="btn ghost" data-go="home">Home</button><button class="btn gold" id="again">Play again</button></div></div>`, null);
    page.classList.add("wild");
    $("#again").onclick = () => chains(habId);
  };
  build();
}

// Back to Classmate: when the player came from the Classmate home screen, go back to it rather than forward,
// so the back gesture on the home screen closes the app and does not re-open this game.
let cmGoing = false;
addEventListener("pageshow", () => { cmGoing = false; });
document.addEventListener("click", (e) => {
  const a = e.target && e.target.closest ? e.target.closest(".cmhome") : null;
  if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey) return;
  let via = false;
  try { via = sessionStorage.getItem("classmate.via") === "1" && document.referrer.replace(/(index\.html)?([?#].*)?$/, "") === new URL("../", location.href).href; } catch (x) {}
  if (!via || history.length < 2) return; // a plain link
  e.preventDefault();
  if (cmGoing) return; // a second tap while the first is still on its way
  cmGoing = true;
  // Go back; only if nothing at all has happened after a good while, go forward instead. The wait is long and is
  // called off as soon as this page starts to leave, so a slow phone never does both.
  let left = false;
  const gone = () => { left = true; };
  addEventListener("pagehide", gone, { once: true });
  addEventListener("beforeunload", gone, { once: true });
  document.addEventListener("visibilitychange", gone, { once: true });
  history.back();
  setTimeout(() => { cmGoing = false; if (!left) location.replace(a.href); }, 1500);
});
// Keeps the whole game on the device so every habitat plays with no signal.
if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost") && !/claude/.test(location.hostname)) navigator.serviceWorker.register("sw.js", { updateViaCache: "none" }).catch(() => {});

window.WT = { clue, S, data, get round() { return round; }, home, expedition, chains };
home();
