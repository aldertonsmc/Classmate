// Classmate home: three views (Games, Records, Grown-ups), the player, the shared star total,
// install and offline status, and the hand-over into each game.
// Rules kept here: nothing from storage is ever written as HTML (textContent only); game saves are read
// through ClassmateSaves and never written (the one exception is "Clear everything" in Grown-ups);
// service workers belong to home/offline.js, not this file.
(function () {
  "use strict";
  var VERSION = "1.1", KEY = "classmate.v1", W = window, D = document, root = D.documentElement;
  var CS = W.ClassmateSaves || null, OFF = W.ClassmateOffline || null, AV = W.ClassmateAvatars || null;
  var SVGNS = "http://www.w3.org/2000/svg";
  var reduce = W.matchMedia ? W.matchMedia("(prefers-reduced-motion: reduce)") : { matches: false };
  var darkQuery = W.matchMedia ? W.matchMedia("(prefers-color-scheme: dark)") : null;

  // Stars to reach each rank, and each rank's medal colour. One place to tune.
  var RANKS = [[0, "Starter", "#c7d0e6"], [5, "Bright Spark", "#f2a65a"], [15, "Star Collector", "#ffb020"], [30, "High Flyer", "#2f7df6"], [60, "Class Star", "#8b6bd9"], [100, "Superstar", "#1fa97a"], [150, "Shooting Star", "#ff5d6c"], [250, "Legend", "#1b2340"]];
  // Everything cleared by "Clear everything on this device": these keys and the two IndexedDB databases. Nothing else.
  var CLEAR_KEYS = [KEY, "wingrun.v1", "classmate.note.added-time", "wildtrack.v1", "pindrop.v1", "cubecracker.v1", "cubecracker.v1.ui", "cubecracker.v1.bad", "reddirtrush.v1"];
  var CLEAR_DBS = ["wildtrack", "addedtime"];
  var MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  var DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

  // The games: the words only. Address, save key and colours come from ClassmateSaves.GAMES (home/saves.js), the single source.
  var GAMES = [
    { id: "added-time", name: "Added Time", sub: "Football maths", href: "added-time/", key: "wingrun.v1", invite: "Kick off", empty: "Play a match to set your first.", loading: "Warming up…", noun: "" },
    { id: "wild-track", name: "Wild Track", sub: "Wildlife science", href: "wild-track/", key: "wildtrack.v1", invite: "Go exploring", empty: "Find an animal to set your first.", loading: "Packing the camera…", noun: "animals" },
    { id: "pin-drop", name: "Pin Drop", sub: "Geography", href: "pin-drop/", key: "pindrop.v1", invite: "Take off", empty: "Drop a pin to set your first.", loading: "Spinning the globe…", noun: "places" },
    { id: "cube-cracker", name: "Cube Cracker", sub: "Times tables", href: "cube-cracker/", key: "cubecracker.v1", invite: "Crack your first cube", empty: "Crack a cube to set your first.", loading: "Scrambling…", noun: "cubes" },
    { id: "good-2-win", name: "Good 2 Win", sub: "Bike racing", href: "good-2-win/", key: "reddirtrush.v1", invite: "Start your engine", empty: "Finish a race to set your first.", loading: "Warming the engine…", noun: "events" },
  ];
  var FIRST_GAME = "cube-cracker";
  var byId = {};
  GAMES.forEach(function (g) {
    byId[g.id] = g; g.cover = "#1b2340"; g.accent = "#ffb020";
    var theirs = CS && Array.isArray(CS.GAMES) ? CS.GAMES.filter(function (x) { return isObj(x) && x.id === g.id; })[0] : null;
    if (!theirs) return;
    if (typeof theirs.href === "string" && /^[a-z-]+\/$/.test(theirs.href)) g.href = theirs.href;
    if (typeof theirs.key === "string" && theirs.key) g.key = theirs.key;
    if (isColour(theirs.cover)) g.cover = theirs.cover;
    if (isColour(theirs.accent)) g.accent = theirs.accent;
  });

  // ---------------------------------------------------------------- small helpers
  function $(id) { return D.getElementById(id); }
  function all(sel, base) { return Array.prototype.slice.call((base || D).querySelectorAll(sel)); }
  function isObj(x) { return x !== null && typeof x === "object" && !Array.isArray(x); }
  function isColour(x) { return typeof x === "string" && /^#[0-9a-f]{3,8}$/i.test(x); }
  function str(x, max) { return typeof x === "string" ? x.replace(/[\u0000-\u001f]/g, "").trim().slice(0, max || 80) : ""; }
  function whole(x) { return typeof x === "number" && isFinite(x) && x > 0 ? Math.min(1e6, Math.floor(x)) : 0; }
  function stamp(x) { return typeof x === "number" && isFinite(x) && x > 0 && x < 4e12 ? Math.floor(x) : 0; } // a time in ms
  function yearOf(x) { var n = Number(x); return x !== null && x !== "" && n === Math.floor(n) && n >= 3 && n <= 6 ? n : null; }
  function plural(n, one, many) { return n + " " + (n === 1 ? one : many || one + "s"); }
  function el(tag, cls, text) { var e = D.createElement(tag); if (cls) e.className = cls; if (text !== undefined && text !== null) e.textContent = String(text); return e; }
  function add(parent) { for (var i = 1; i < arguments.length; i++) if (arguments[i]) parent.appendChild(arguments[i]); return parent; }
  function empty(node) { while (node.firstChild) node.removeChild(node.firstChild); return node; }
  function svg(tag, attrs) { var e = D.createElementNS(SVGNS, tag); for (var k in attrs) e.setAttribute(k, attrs[k]); return e; }
  function icon(name, size, cls) {
    var s = svg("svg", { width: size, height: size, "aria-hidden": "true", focusable: "false" }), u = svg("use", { href: "#i-" + name });
    if (cls) s.setAttribute("class", cls);
    s.appendChild(u); return s;
  }
  function starCount(n, size) { var c = el("span", "count"); add(c, icon(n > 0 ? "star" : "star-o", size || 18, n > 0 ? "star" : "star-o"), el("b", null, n)); return c; }
  function dayKey(d) { return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); }
  function daysAgo(n) { var d = new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate() - n); }
  function restart(node, cls) { node.classList.remove(cls); void node.offsetWidth; node.classList.add(cls); }
  function shown(node) { return !!node && node.getClientRects().length > 0; }

  // Nicknames: letters, numbers, spaces and hyphens, 12 at most. Obvious rude words fall back to "Player".
  // A short list on purpose: whole words in RUDE_WORD, and RUDE_ANY anywhere in the name (also when split by spaces or written with numbers).
  var RUDE_WORD = /^(ass|arse|poo|poop|bum|bums|wee|sex|sexy|tit|tits|cock|dick|prick|crap|piss|fart|butt|anus|anal|penis|boob|boobs|knob|rape|paki|nazi|turd|willy)$/;
  var RUDE_ANY = /(fuck|fuk|shit|bitch|cunt|wank|bollock|twat|nigg|faggot|retard|spastic|slut|whore|bastard|arsehole|asshole|bumhole|dickhead|bellend|tosser|pussy|porn|vagina|hitler)/;
  function isRude(x) {
    var s = String(x || "").toLowerCase().replace(/0/g, "o").replace(/1/g, "i").replace(/3/g, "e").replace(/4/g, "a").replace(/5/g, "s");
    try { s = s.normalize("NFD").replace(/[\u0300-\u036f]/g, ""); } catch (e) {}
    return RUDE_ANY.test(s.replace(/[^a-z]/g, "")) || s.split(/[^a-z]+/).some(function (w) { return RUDE_WORD.test(w); });
  }
  function tidyName(x) {
    var s = typeof x === "string" ? x : "";
    try { s = s.replace(/[^\p{L}\p{N} \-]/gu, ""); } catch (e) { s = s.replace(/[^A-Za-z0-9 \-]/g, ""); }
    return s.replace(/\s+/g, " ").trim().slice(0, 12).trim();
  }
  function cleanName(x) { var s = tidyName(x); return !s || isRude(s) ? "Player" : s; }
  function setAvatar(node, id) { if (!AV) return; if (node.getAttribute("data-face") === id) return; node.setAttribute("data-face", id); node.innerHTML = AV.svg(id); } // fixed artwork from avatars.js, never stored text
  function thumb(g) {
    var t = el("span", "thumb"), img = el("img");
    t.style.setProperty("--cover", g.cover); img.alt = ""; img.decoding = "async"; img.loading = "lazy";
    watchArt(img, t); img.src = "home/art/" + g.id + "-tile.webp";
    return add(t, img);
  }
  // Missing art: show the game's own colour instead of a broken picture.
  function watchArt(img, holder) {
    img.addEventListener("error", function () { holder.classList.add("no-art"); });
    img.addEventListener("load", function () { holder.classList.remove("no-art"); });
    if (img.complete && img.getAttribute("src") && !img.naturalWidth) holder.classList.add("no-art");
  }
  function setBar(bar, pct, min) {
    pct = Math.max(0, Math.min(100, Math.round(pct)));
    bar.setAttribute("aria-valuenow", pct);
    var fill = bar.firstElementChild, w = (pct > 0 && min ? Math.max(min, pct) : pct) + "%";
    if (reduce.matches) fill.style.width = w;
    else W.requestAnimationFrame(function () { W.requestAnimationFrame(function () { fill.style.width = w; }); });
  }
  function mb(bytes) { var n = stamp(bytes); return n ? (n >= 1048576 ? Math.round(n / 1048576) + " MB" : Math.max(1, Math.round(n / 1024)) + " KB") : ""; }

  // A rank medal: scalloped disc, star, short ribbon. Drawn here so it needs no file. i is the rank's place in RANKS.
  function medal(i) {
    var c = RANKS[Math.max(0, Math.min(RANKS.length - 1, i))][2], s = svg("svg", { viewBox: "0 0 64 64", "aria-hidden": "true", focusable: "false" });
    var rib = c === "#2f7df6" ? "#ffb020" : "#2f7df6", rib2 = c === "#2f7df6" ? "#e09200" : "#1f5fd0";
    s.appendChild(svg("path", { d: "M21 40l-5.500 20 8.500-4.500 5 6.500 5-17z", fill: rib2 }));
    s.appendChild(svg("path", { d: "M43 40l5.500 20-8.500-4.500-5 6.500-5-17z", fill: rib }));
    for (var k = 0; k < 12; k++) { var a = (k / 12) * Math.PI * 2; s.appendChild(svg("circle", { cx: (32 + Math.cos(a) * 19).toFixed(1), cy: (27 + Math.sin(a) * 19).toFixed(1), r: 5.6, fill: c })); }
    s.appendChild(svg("circle", { cx: 32, cy: 27, r: 20, fill: c }));
    s.appendChild(svg("circle", { cx: 32, cy: 27, r: 15.5, fill: "#fff", opacity: i === 7 ? ".14" : ".28" }));
    s.appendChild(svg("path", { d: "M12 3.600l2.500 5.300 5.800.700-4.300 4 1.100 5.700L12 16.500l-5.100 2.800L8 13.600l-4.300-4 5.800-.700z", transform: "translate(17.600 13) scale(1.2)", fill: i === 7 ? "#ffb020" : "#fff", stroke: i === 7 ? "#ffb020" : "#fff", "stroke-width": 1.6, "stroke-linejoin": "round" }));
    s.appendChild(svg("path", { d: "M17 20a17 17 0 0 1 13-9.500", fill: "none", stroke: "#fff", "stroke-width": 2.2, "stroke-linecap": "round", opacity: ".55" }));
    return s;
  }
  function setMedal(node, i) { if (!node || node.getAttribute("data-rank") === String(i)) return; node.setAttribute("data-rank", i); empty(node).appendChild(medal(i)); }

  // ---------------------------------------------------------------- the app's own state: classmate.v1
  function fresh() {
    return { v: 1, player: { name: "Player", year: null, avatar: "fox", made: false }, welcomed: false, last: null, opened: {}, seenStars: null, rankSeen: null, visits: 0, log: [], theme: "auto", focus: null, install: { snoozedUntil: 0, dismissed: 0 }, offlineToast: false };
  }
  function loadState() {
    var s = fresh(), raw = null;
    try { raw = JSON.parse(localStorage.getItem(KEY)); } catch (e) {}
    if (!isObj(raw)) return s;
    var p = isObj(raw.player) ? raw.player : {};
    s.player.name = cleanName(p.name); s.player.year = yearOf(p.year);
    s.player.avatar = AV && typeof p.avatar === "string" && AV.has(p.avatar) ? p.avatar : "fox";
    s.player.made = p.made === true; s.welcomed = raw.welcomed === true || s.player.made;
    if (isObj(raw.last) && byId[raw.last.id]) s.last = { id: raw.last.id, at: stamp(raw.last.at) };
    GAMES.forEach(function (g) {
      if (isObj(raw.opened) && raw.opened[g.id]) s.opened[g.id] = stamp(raw.opened[g.id]) || 1;
      if (isObj(raw.seenStars)) { s.seenStars = s.seenStars || {}; s.seenStars[g.id] = whole(raw.seenStars[g.id]); }
    });
    if (typeof raw.rankSeen === "number" && raw.rankSeen >= 0 && raw.rankSeen < RANKS.length) s.rankSeen = Math.floor(raw.rankSeen);
    s.visits = whole(raw.visits);
    // The days a game was started from here. The streak and the week dots are worked out from this and nothing else.
    if (Array.isArray(raw.log)) s.log = raw.log.filter(function (x) { return isObj(x) && /^\d{4}-\d{2}-\d{2}$/.test(x.d) && byId[x.g]; }).map(function (x) { return { d: x.d, g: x.g }; }).slice(-400);
    if (raw.theme === "light" || raw.theme === "dark") s.theme = raw.theme;
    if (isObj(raw.install)) { s.install.snoozedUntil = stamp(raw.install.snoozedUntil); s.install.dismissed = whole(raw.install.dismissed); }
    s.offlineToast = raw.offlineToast === true;
    return s;
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} }
  var S = loadState();

  // ---------------------------------------------------------------- reading the games
  function rawSave(key) { try { var v = JSON.parse(localStorage.getItem(key)); return isObj(v) ? v : null; } catch (e) { return null; } }
  function pairs(a) {
    return Array.isArray(a) ? a.filter(isObj).map(function (p) { return { label: str(p.label, 80), value: str(p.value, 140) }; }).filter(function (p) { return p.label && p.value; }).slice(0, 60) : [];
  }
  // Records come as { label, value } (older saves.js) or with num, unit, crown, detail and lower as well. Either way
  // the page gets one shape, with plain-word labels, and never the word "(crown)".
  var LABELS = { "2 5 10 warm-up": "2, 5 and 10 warm-up", "3 4 8 mix": "3, 4 and 8 mix", "10 100 1000": "10, 100 and 1,000", "Best Daily streak": "Best daily streak", "Latest Daily time": "Latest daily time" };
  function recordList(a, id) {
    return (Array.isArray(a) ? a : []).filter(isObj).map(function (r) {
      var label = str(r.label, 80), value = str(r.value, 140), out = { label: label, detail: str(r.detail, 60), num: str(r.num, 24), unit: str(r.unit, 40), crown: r.crown === true, lower: r.lower === true, plain: "" };
      if (/\(crown\)/.test(value)) { out.crown = true; value = value.replace(/\s*\(crown\)/, ""); }
      if (!out.num) {
        var m = /^(\d[\d.,:]*)(?:\s+(.*))?$/.exec(value);
        if (m) { out.num = m[1]; out.unit = out.unit || m[2] || ""; } else out.plain = value;
        if (/^km out/.test(out.unit)) { out.num += " km"; out.unit = out.unit.replace(/^km out/, "away"); out.lower = true; }
        if (!out.unit && id === "cube-cracker" && /^\d+\.\d\d$/.test(out.num)) { out.unit = "seconds"; out.lower = true; }
      }
      var at = !out.detail && id === "added-time" ? /^Year (\d) (.+), ([^,]+)$/.exec(label) : null;
      if (at) { out.label = at[2]; out.detail = at[3] + " · Year " + at[1]; }
      var av = /^(.*), average of 5$/.exec(out.label);
      out.label = av ? (LABELS[av[1]] || av[1]) + ", average of 5" : LABELS[out.label] || out.label;
      return out;
    }).filter(function (r) { return r.label && (r.num || r.plain); }).slice(0, 60);
  }
  function readGames() {
    return GAMES.map(function (g) {
      var r = null, raw = null, broken = false;
      try { r = CS && typeof CS.read === "function" ? CS.read(g.id) : null; } catch (e) {}
      if (!isObj(r)) r = {};
      try { raw = localStorage.getItem(g.key); } catch (e) {}
      if (typeof raw === "string" && raw) { try { broken = !isObj(JSON.parse(raw)); } catch (e) { broken = true; } }
      var lp = typeof r.lastPlayed === "string" ? Date.parse(r.lastPlayed) : NaN;
      var out = {
        g: g, id: g.id, played: r.played === true, stars: whole(r.stars), hasStars: r.starsMax !== null && r.starsMax !== undefined,
        headline: str(r.headline, 60), last: Math.max(isFinite(lp) ? lp : 0, S.opened[g.id] > 1 ? S.opened[g.id] : 0) || null,
        records: recordList(r.records, g.id), practised: pairs(r.practised), name: str(r.name, 12), year: yearOf(r.year), broken: broken, of: null,
        opened: r.opened === true || !!S.opened[g.id] || (typeof raw === "string" && !!raw && !broken), today: null,
      };
      // "2 of 21": the tile bar and the Grown-ups sentence use it
      if (isObj(r.progress) && whole(r.progress.total)) out.of = { n: Math.min(whole(r.progress.n), whole(r.progress.total)), total: whole(r.progress.total) };
      else out.practised.forEach(function (p) {
        var m = /^(\d+) of (\d+)$/.exec(p.value);
        if (m && !out.of && +m[2] > 0 && /^(Cubes cracked|Places pinned|Places stamped|Animals found)$/.test(p.label)) out.of = { n: +m[1], total: +m[2] };
      });
      // Today's daily challenge, where the game has one
      if (isObj(r.today) && str(r.today.name, 30)) out.today = { name: str(r.today.name, 30), done: r.today.done === true };
      else if (g.id === "cube-cracker" || g.id === "pin-drop") {
        var d = rawSave(g.key), daily = d && isObj(d.daily) ? d.daily : null, today = dayKey(new Date());
        out.today = g.id === "cube-cracker" ? { name: "Daily Scramble", done: !!daily && daily.done === today } : { name: "Daily Flight", done: !!daily && daily.day === today && typeof daily.best === "number" };
      }
      return out;
    });
  }
  function rankIndex(n) { var i = 0; while (i + 1 < RANKS.length && n >= RANKS[i + 1][0]) i++; return i; }
  function rankOf(n) {
    var i = rankIndex(n), next = RANKS[i + 1] || null;
    return { i: i, name: RANKS[i][1], next: next ? next[1] : null, need: next ? next[0] - n : 0, pct: next ? (100 * (n - RANKS[i][0])) / (next[0] - RANKS[i][0]) : 100 };
  }
  function dailies() { return games.filter(function (x) { return x.today; }).map(function (x) { return { g: x.g, name: x.today.name, done: x.today.done }; }).sort(function (a, b) { return a.name < b.name ? -1 : 1; }); }
  // Days in a row on which a game was started from this screen, counted back from today (or from yesterday, so the
  // run is not lost before today's first game). Worked out from the log in classmate.v1 only.
  function streak() {
    var days = {}, n = 0, today;
    S.log.forEach(function (x) { days[x.d] = true; });
    today = days[dayKey(new Date())] === true;
    for (var i = today ? 0 : 1; i < 400 && days[dayKey(daysAgo(i))]; i++) n++;
    return { n: n, today: today };
  }

  // ---------------------------------------------------------------- render: shell and Games
  var games = [], total = 0, shownTotal = null, wonThisVisit = 0, off = {}, offKnown = false, homeState = "", coverUp = false;
  var nav = $("nav"), chip = $("starChip"), chipNum = $("chipNum");

  function renderPlayer() {
    var p = S.player, named = p.name !== "Player";
    all("[data-avatar]").forEach(function (n) { setAvatar(n, p.avatar); });
    all("[data-name]").forEach(function (n) { n.textContent = p.name; });
    all("[data-year]").forEach(function (n) { n.textContent = p.year ? "Year " + p.year : ""; });
    $("h-games").textContent = named ? "Hi " + p.name + "!" : "Hello!";
    $("meBtn").querySelector(".me-dot").hidden = p.made;
    $("meBtn").setAttribute("aria-label", p.made ? "Your player: " + p.name : "Set up your player");
    $("railMe").setAttribute("aria-label", "Your player: " + p.name + (p.year ? ", Year " + p.year : "") + ". " + plural(total, "star") + ".");
  }
  function setTotal(n) {
    shownTotal = n;
    chipNum.textContent = n;
    var use = chip.querySelector("use"); use.setAttribute("href", n > 0 ? "#i-star" : "#i-star-o");
    chip.querySelector("svg").setAttribute("class", n > 0 ? "star" : "star-o");
    $("sideTotal").textContent = n;
  }
  function renderStars() {
    var r = rankOf(total), next = total === 0 ? "Win your first star in any game." : r.next ? r.need + " more to " + r.next : "Top rank. Amazing!", st = streak();
    chip.setAttribute("aria-label", plural(total, "star") + ". Show my stars.");
    D.querySelector("[data-stars-line]").textContent = plural(total, "star");
    all("[data-medal]").forEach(function (n) { setMedal(n, r.i); });
    $("sideRank").textContent = r.name; $("sideNext").textContent = next; setBar($("sideBar"), r.pct, 4);
    $("sideStars").setAttribute("aria-label", plural(total, "star") + ". " + r.name + ". " + next + " Show my stars.");
    $("stripRankName").textContent = r.name; $("stripNext").textContent = total === 0 ? "Win your first star." : next; setBar($("stripBar"), r.pct, 4);
    $("stripRank").setAttribute("aria-label", r.name + ". " + plural(total, "star") + ". " + next + " Show my stars.");
    $("stTotal").textContent = total; $("stRank").textContent = r.name; $("stNext").textContent = next; setBar($("stBar"), r.pct, 4);
    setMedal($("stMedal"), r.i);
    var nm = $("stNextMedal"); nm.hidden = !r.next; if (r.next) setMedal(nm, r.i + 1);
    var list = empty($("stList"));
    games.slice().sort(function (a, b) { return b.stars - a.stars; }).forEach(function (x) {
      var li = el("li");
      add(li, thumb(x.g), el("span", "grow", x.g.name), x.played ? starCount(x.stars) : el("span", "none", "Not played yet"));
      list.appendChild(li);
    });
    empty($("recTotal"));
    add($("recTotal"), add(starCount(total, 22), el("span", null, total === 1 ? " star" : " stars")), el("span", "small", r.name));
    // The streak: shown from two days in a row. Filled flame once a game has been started today.
    var sc = $("streakChip"), on = st.n >= 2, words = st.n + " days in a row";
    sc.hidden = !on; sc.classList.toggle("due", on && !st.today);
    $("streakNum").textContent = st.n;
    sc.querySelector("use").setAttribute("href", st.today ? "#i-flame" : "#i-flame-o");
    sc.setAttribute("aria-label", "You have played " + words + ". Show my stars.");
    $("stStreak").hidden = !on; $("stStreak").lastElementChild.textContent = "Playing streak: " + words;
  }
  function needsNet(id) { return W.navigator.onLine === false && offKnown && (!off[id] || off[id].state !== "saved"); }
  function phrase(x) { // the short progress words for a tile: "2 of 21 cubes", "63 sums right"
    if (!x.played) return "";
    if (x.of && x.of.n > 0 && x.g.noun) return x.of.n + " of " + x.of.total + " " + x.g.noun;
    return x.headline && x.headline !== "Not played yet" ? x.headline : "Just started";
  }
  function heroGame() {
    var x = games.filter(function (y) { return S.last && y.id === S.last.id; })[0];
    return x || null;
  }
  function renderHero() {
    var x = heroGame(), firstRun = !x;
    if (!x) x = games.filter(function (y) { return y.id === FIRST_GAME; })[0] || games[0];
    var g = x.g, hero = $("hero"), art = $("heroArt"), offline = needsNet(g.id);
    hero.href = g.href; hero.setAttribute("data-game", g.id);
    hero.style.setProperty("--cover", g.cover); hero.style.setProperty("--accent", g.accent);
    var src = "home/art/" + g.id + ".jpg";
    if (art.getAttribute("src") !== src) { hero.classList.remove("no-art"); art.src = src; }
    $("heroEyebrow").textContent = firstRun ? "Start here" : "Jump back in";
    $("heroTitle").textContent = g.name;
    $("heroSub").textContent = offline ? "Needs the internet the first time." : g.sub;
    hero.classList.toggle("dim", offline);
    var hs = $("heroStars"); hs.hidden = !(x.stars > 0);
    hs.querySelector("b").textContent = x.stars; hs.lastElementChild.textContent = x.stars === 1 ? "star" : "stars";
    hero.setAttribute("aria-label", (firstRun ? "Start here: " : "Jump back in: ") + g.name + ", " + g.sub.toLowerCase() + ". " + (x.stars > 0 ? plural(x.stars, "star") + ". " : "") + (offline ? "Needs the internet the first time. " : "") + "Play.");
    // On a phone the hero's own game goes last in the grid, so the first screen shows three different games.
    all(".tiles li").forEach(function (li) { li.classList.toggle("is-hero", !!li.querySelector('.tile[data-game="' + g.id + '"]')); });
  }
  function renderTiles() {
    var anyStarted = games.some(function (y) { return y.played || S.opened[y.id]; });
    games.forEach(function (x) {
      var a = D.querySelector('.tile[data-game="' + x.id + '"]'); if (!a) return;
      var g = x.g, prog = empty(a.querySelector(".tile-prog")), offline = needsNet(g.id), words = phrase(x), line = el("span", "tile-line"), bar = el("span", "bar tile-bar");
      a.href = g.href; a.style.setProperty("--cover", g.cover); a.style.setProperty("--accent", g.accent);
      a.querySelector(".pill-new").hidden = !(anyStarted && !x.played && !S.opened[g.id]); // "New" only means something once another game has been played
      a.classList.toggle("needs-net", offline);
      bar.appendChild(el("i"));
      var label = g.name + ". " + g.sub + ". ";
      if (offline) { line.textContent = "Needs the internet first."; label += "Needs the internet first."; bar.classList.add("ghost"); }
      else if (!x.played) { line.classList.add("invite"); line.textContent = g.invite; label += "Not played yet."; bar.classList.add("ghost"); }
      else {
        var showStars = x.hasStars || x.stars > 0;
        if (showStars) { line.appendChild(starCount(x.stars, 16)); label += plural(x.stars, "star") + ". "; }
        if (words) { if (showStars) line.appendChild(el("span", "dot", "·")); line.appendChild(el("span", "words", words)); label += words + "."; }
        if (x.of) {
          bar.setAttribute("role", "progressbar"); bar.setAttribute("aria-valuemin", "0"); bar.setAttribute("aria-valuemax", "100"); bar.setAttribute("aria-label", x.of.n + " of " + x.of.total + " " + g.noun);
          setBar(bar, (100 * x.of.n) / x.of.total, 8);
        } else bar.classList.add("ghost");
      }
      add(prog, line, bar);
      a.setAttribute("aria-label", label.trim());
    });
  }
  function renderToday() {
    var list = dailies(), ul = empty($("todayList")), todo = list.filter(function (d) { return !d.done; }), st = streak();
    $("today").hidden = !list.length;
    list.forEach(function (d) {
      var li = el("li"), row = el(d.done ? "div" : "a", "today-row"), text = el("span", "grow");
      add(text, el("b", null, d.name), el("span", "today-game", d.g.name));
      add(row, thumb(d.g), text);
      if (d.done) { var done = el("span", "today-done"); add(done, add(el("i"), icon("tick", 16)), el("span", null, "Done")); row.appendChild(done); }
      else { row.href = d.g.href; row.setAttribute("data-game", d.g.id); row.setAttribute("aria-label", d.name + ", " + d.g.name + ". Play."); var go = el("span", "today-go"); add(go, el("i", "today-dot"), el("span", null, "Play"), icon("chev", 20)); row.appendChild(go); }
      ul.appendChild(add(li, row));
    });
    var hs = $("h-today"); hs.textContent = "Today";
    if (st.n >= 2) { var f = el("span", "today-streak"); add(f, icon(st.today ? "flame" : "flame-o", 14), el("span", null, st.n + " days in a row")); hs.appendChild(f); }
    // The phone strip's Today card
    var card = $("stripToday"), thumbs = empty($("stripThumbs")), text;
    card.hidden = !list.length;
    list.forEach(function (d) { var t = thumb(d.g), b = el("i", "badge " + (d.done ? "done" : "todo")); if (d.done) b.appendChild(icon("tick", 12)); thumbs.appendChild(add(t, b)); });
    if (!todo.length) text = list.length > 1 ? "Both done. Nice!" : "Done. Nice!";
    else if (st.n >= 2 && !st.today) text = "Keep your " + st.n + " day streak";
    else text = todo.length > 1 ? todo.length + " daily games ready" : todo[0].name + " is ready";
    $("stripTodayText").textContent = text;
    if (todo.length) { card.href = todo[0].g.href; card.setAttribute("data-game", todo[0].g.id); card.setAttribute("aria-label", "Today: " + text + ". Play " + todo[0].name + ", " + todo[0].g.name + "."); }
    else { card.removeAttribute("href"); card.removeAttribute("data-game"); card.setAttribute("aria-label", "Today: " + text); }
  }
  var LINES = ["Ready to play?", "What will you beat today?", "Pick up where you left off."];
  function renderGreeting() {
    var anyPlayed = games.some(function (x) { return x.played; }), todo = dailies().filter(function (d) { return !d.done; }), sub = $("greetSub");
    sub.classList.toggle("won", wonThisVisit > 0);
    sub.textContent = wonThisVisit > 0 ? "You won " + wonThisVisit + " more " + (wonThisVisit === 1 ? "star" : "stars") + ". Nice one!"
      : !anyPlayed ? "Pick a game to get started."
      : todo.length > 1 ? "Your daily games are ready." : todo.length ? todo[0].name + " is ready."
      : LINES[new Date().getDay() % LINES.length];
  }

  // ---------------------------------------------------------------- render: Records (a trophy shelf, not a table)
  var recOpen = {};
  function playBtn(g) {
    var play = el("a", "btn");
    play.href = g.href; play.setAttribute("data-game", g.id); play.setAttribute("aria-label", "Play " + g.name);
    return add(play, icon("play", 18), el("span", null, "Play"));
  }
  function recordRow(r, top) {
    var row = el("div", "rec-row" + (top ? " best" : "")), dt = el("dt"), dd = el("dd"), name = el("span", "rec-label", r.label);
    if (top) dt.appendChild(icon("trophy", 20, "rec-cup"));
    add(dt, add(el("span", "rec-words"), name, r.detail ? el("span", "rec-detail", r.detail) : null));
    if (r.num) {
      var n = el("span", "rec-num");
      if (r.crown) { var c = el("span", "crown"); c.setAttribute("role", "img"); c.setAttribute("aria-label", "Crown time"); c.appendChild(icon("crown", 16)); n.appendChild(c); }
      n.appendChild(el("span", "num", r.num)); dd.appendChild(n);
      if (r.unit) dd.appendChild(el("span", "unit", r.unit));
    } else dd.appendChild(el("span", "plain", r.plain));
    return add(row, dt, dd);
  }
  function renderRecords() {
    var body = empty($("recBody")), anyPlayed = games.some(function (x) { return x.played; });
    if (!anyPlayed) {
      var b = el("section", "card rec-banner"), av = el("span", "avatar"), t = el("div");
      setAvatar(av, S.player.avatar);
      add(t, el("h2", null, "Your trophy shelf"), el("p", null, "Your best scores will show up here as you play."));
      body.appendChild(add(b, av, t));
    }
    var grid = el("div", "rec-grid" + (anyPlayed ? "" : " rec-grid-first"));
    games.slice().sort(function (a, b) { return (b.played - a.played) || ((b.last || 0) - (a.last || 0)); }).forEach(function (x) {
      var g = x.g, has = x.played && x.records.length > 0, card = el("section", "card rec" + (has ? "" : " rec-slim")), head = el("div", "rec-head"), h = el("h2", null, g.name), title = el("div", "rec-title");
      h.id = "rec-" + g.id; card.setAttribute("aria-labelledby", h.id); card.style.setProperty("--cover", g.cover);
      title.appendChild(h);
      if (!has) { // one row: picture, name, an invitation, Play
        title.appendChild(el("p", "rec-invite", x.played ? "No records yet. " + g.empty : g.empty));
        grid.appendChild(add(card, add(head, thumb(g), title, playBtn(g)))); return;
      }
      if (x.records.some(function (r) { return r.lower; }) && g.id === "pin-drop") title.appendChild(el("p", "rec-note", "Lower is better"));
      add(head, thumb(g), title, x.hasStars || x.stars > 0 ? starCount(x.stars) : null);
      card.appendChild(head);
      var dl = el("dl"), open = recOpen[g.id] === true, rows = open ? x.records : x.records.slice(0, 3), foot = el("div", "rec-foot");
      rows.forEach(function (r, i) { dl.appendChild(recordRow(r, i === 0)); });
      card.appendChild(dl);
      if (x.records.length > 3) {
        var more = el("button", "rec-more", open ? "Show fewer" : "Show all " + x.records.length);
        more.type = "button"; more.setAttribute("aria-expanded", open ? "true" : "false");
        more.addEventListener("click", function () { recOpen[g.id] = !open; renderRecords(); var again = D.querySelector('[aria-labelledby="rec-' + g.id + '"] .rec-more'); if (again) again.focus(); });
        foot.appendChild(more);
      }
      foot.appendChild(playBtn(g)); card.appendChild(foot); grid.appendChild(card);
    });
    body.appendChild(grid);
  }

  // ---------------------------------------------------------------- render: Grown-ups
  function when(ms) {
    if (!ms) return "";
    var d = new Date(ms), now = new Date(), key = dayKey(d);
    if (key === dayKey(now)) return "today";
    if (key === dayKey(daysAgo(1))) return "yesterday";
    return "on " + d.getDate() + " " + MONTHS[d.getMonth()] + (d.getFullYear() !== now.getFullYear() ? " " + d.getFullYear() : "");
  }
  function sentence(x) {
    if (x.broken && !x.played) return "Could not read this game's save.";
    if (!x.played) return x.opened ? (x.id === "added-time" ? "Opened, no match played yet." : "Opened, nothing played yet.") : "Not played yet.";
    var stars = x.hasStars || x.stars > 0 ? " " + plural(x.stars, "star") + "." : "", s = "";
    if (x.id === "cube-cracker" && x.of) s = (x.of.n === 0 && /^First cube/.test(x.headline) ? "First cube solved. " : "") + x.of.n + " of " + x.of.total + " shelf cubes cracked.";
    else if (x.id === "pin-drop" && x.of) s = plural(x.of.n, "place") + " stamped on the globe, out of " + x.of.total + ".";
    else if (x.id === "wild-track" && x.of) s = plural(x.of.n, "animal") + " found, out of " + x.of.total + ".";
    else s = x.headline ? x.headline + " so far." : "";
    return (s + stars).trim();
  }
  // Row names in plain words, whichever version of saves.js wrote them.
  var PLAIN = { "Recent matches kept": "Matches played recently", "Days in a row (last run)": "Daily streak", "Different facts met": "Times-table facts seen", "Solves finished": "Cubes solved, all goes", "Flight packs tried": "Topics flown", "Facts to practise": "Next: facts to practise", "Sums to practise": "Next: sums to practise", "Places pinned": "Places stamped" };
  var pracOpen = null;
  function renderGrown() {
    // This week
    var dots = empty($("dots")), sr = empty($("dotsSr")), played = {}, n = 0;
    S.log.forEach(function (x) { played[x.d] = true; });
    for (var i = 6; i >= 0; i--) {
      var d = daysAgo(i), on = played[dayKey(d)] === true, cell = el("span", "dot-day" + (on ? " on" : "") + (i === 0 ? " is-today" : ""));
      if (on) n++;
      add(cell, el("span", null, DAYS[d.getDay()].charAt(0)), add(el("i"), on ? icon("tick", 16) : null));
      dots.appendChild(cell);
      sr.appendChild(el("li", null, DAYS[d.getDay()] + (i === 0 ? " (today)" : "") + ": " + (on ? "played" : "not played")));
    }
    $("weekCap").textContent = n ? "Played on " + n + " of the last 7 days." : "No games opened in the last 7 days.";
    // What they have practised: one fold per game, the first one open
    var prac = empty($("prac")), first = true;
    games.slice().sort(function (a, b) { return (b.played - a.played) || ((b.last || 0) - (a.last || 0)); }).forEach(function (x) {
      var has = x.played && x.practised.length > 0, text = el("div", "prac-text"), last = x.played ? (x.last ? "last played " + when(x.last) : "played") : x.opened ? "opened" : "not played yet";
      add(text, el("h3", null, x.g.name), el("p", "small", x.g.sub + " · " + last + (x.year ? " · set to Year " + x.year : "")), el("p", "sentence", sentence(x)));
      if (!has) { prac.appendChild(add(el("div", "prac-row"), thumb(x.g), text)); return; }
      var det = el("details", "prac-fold"), sum = el("summary", "prac-row"), dl = el("dl", "prac-dl");
      if (pracOpen === null ? first : pracOpen[x.id] === true) det.open = true;
      first = false;
      det.addEventListener("toggle", function () { if (pracOpen === null) { pracOpen = {}; all("details.prac-fold").forEach(function (o) { pracOpen[o.getAttribute("data-game")] = o.open; }); } pracOpen[x.id] = det.open; });
      det.setAttribute("data-game", x.id);
      x.practised.forEach(function (p) {
        var long = p.value.length > 20;
        add(dl, el("dt", long ? "wide" : null, PLAIN[p.label] || p.label), el("dd", long ? "wide" : null, p.value));
      });
      prac.appendChild(add(det, add(sum, thumb(x.g), text, icon("chev", 20, "fold-chev")), dl));
    });
    $("version").textContent = "Version " + VERSION;
    renderInstall(); renderOffline(); renderTheme();
  }

  // ---------------------------------------------------------------- render: everything, and the return moment
  function refresh() {
    games = readGames();
    var before = shownTotal, seen = S.seenStars, map = {}, gained = 0, who = [], dirty = false;
    total = 0;
    games.forEach(function (x) {
      total += x.stars; map[x.id] = x.stars;
      if (seen && x.stars > (seen[x.id] || 0)) { gained += x.stars - (seen[x.id] || 0); who.push(x.id); }
    });
    var seenTotal = 0; if (seen) GAMES.forEach(function (g) { seenTotal += seen[g.id] || 0; });
    var changed = !seen || GAMES.some(function (g) { return (seen[g.id] || 0) !== map[g.id]; });
    S.seenStars = map;
    if (changed && (seen || total > 0)) dirty = true;
    // The rank last shown to the player: a new one is celebrated once, and only when stars were just won.
    var idx = rankIndex(total), newRank = -1;
    if (S.rankSeen === null) S.rankSeen = rankIndex(Math.max(0, total - gained));
    if (idx > S.rankSeen && gained > 0) newRank = idx;
    if (idx !== S.rankSeen) { S.rankSeen = idx; dirty = true; }
    if (dirty) save();
    if (gained > 0) wonThisVisit += gained;
    renderPlayer(); renderStars(); renderHero(); renderTiles(); renderToday(); renderGreeting(); renderInstall(); renderNet();
    if (view === "records") renderRecords();
    if (view === "grown-ups") renderGrown();
    if (gained > 0) celebrate(gained, who, before === null ? seenTotal : before, newRank);
    else if (!counting) setTotal(total);
  }
  // Stars fly home: one amber star per star won (eight at most) leaves the game's tile and lands in the star total,
  // which ticks up as each one arrives. Reduced motion: the number just changes.
  var counting = false, flyDone = 0;
  function celebrate(gained, who, from, newRank) {
    $("say").textContent = "You won " + gained + " more " + (gained === 1 ? "star" : "stars") + ". " + plural(total, "star") + " in total." + (newRank >= 0 ? " New rank: " + RANKS[newRank][1] + "!" : "");
    var layer = $("fly"), to = total, finish = function () {
      if (!counting) return;
      counting = false; W.clearTimeout(flyDone); empty(layer); setTotal(total);
      all(".me .avatar, .me-card .avatar").forEach(function (a) { restart(a, "hop"); });
      if (newRank >= 0) W.setTimeout(function () { rankUp(newRank); }, 350);
    };
    if (reduce.matches || typeof layer.animate !== "function") { setTotal(total); if (newRank >= 0) rankUp(newRank); return; }
    from = Math.min(from, to); setTotal(from); counting = true;
    W.clearTimeout(flyDone);
    W.setTimeout(function () { // let the page settle first, so the moment is seen
      if (!counting) return;
      var target = shown(chip) ? chip.querySelector("svg") : $("sideStars").querySelector("svg"), bumpEl = shown(chip) ? chip : $("sideStars");
      if (!shown(target) || D.querySelector("dialog[open]") || view !== "games") { finish(); return; }
      var n = Math.min(gained, 8), landed = 0, shownNow = from, t = target.getBoundingClientRect(), tx = t.left + t.width / 2, ty = t.top + t.height / 2;
      who.forEach(function (id) { var tile = D.querySelector('.tile[data-game="' + id + '"]'); if (tile) restart(tile, "pulse"); });
      for (var i = 0; i < n; i++) (function (i) {
        var id = who[i % who.length], src = D.querySelector('.tile[data-game="' + id + '"] .tile-art'), r = src ? src.getBoundingClientRect() : null, hero = $("hero");
        if ((!r || r.top > W.innerHeight - 40 || r.bottom < 0) && hero.getAttribute("data-game") === id) r = hero.getBoundingClientRect();
        var sx = r && r.width ? r.left + r.width * (0.35 + 0.3 * ((i * 7) % 5) / 4) : W.innerWidth / 2, sy = r && r.width ? Math.min(W.innerHeight - 30, r.top + r.height * 0.5) : W.innerHeight - 30;
        var star = icon("star", 22, "fly-star"), mx = (sx + tx) / 2 + (i % 2 ? 46 : -46), my = Math.max(26, Math.min(sy, ty) - 36 - 10 * (i % 3));
        layer.appendChild(star);
        var a = star.animate([
          { transform: "translate(" + sx + "px," + sy + "px) scale(.2)", opacity: 0, offset: 0 },
          { transform: "translate(" + sx + "px," + (sy - 14) + "px) scale(1.25)", opacity: 1, offset: 0.16 },
          { transform: "translate(" + mx + "px," + my + "px) scale(1)", opacity: 1, offset: 0.58 },
          { transform: "translate(" + tx + "px," + ty + "px) scale(.6)", opacity: 1, offset: 0.92 },
          { transform: "translate(" + tx + "px," + ty + "px) scale(.4)", opacity: 0, offset: 1 },
        ], { duration: 760, delay: i * 90, easing: "cubic-bezier(.45,0,.3,1)", fill: "both" });
        a.onfinish = function () {
          if (star.parentNode) star.parentNode.removeChild(star);
          if (!counting) return;
          landed++; shownNow = landed >= n ? to : Math.round(from + ((to - from) * landed) / n);
          setTotal(shownNow); restart(bumpEl, "bump");
          if (landed >= n) finish();
        };
      })(i);
      var plus = el("span", "plus", "+" + gained); plus.setAttribute("aria-hidden", "true"); bumpEl.appendChild(plus);
      W.setTimeout(function () { if (plus.parentNode) plus.parentNode.removeChild(plus); }, 1700);
      flyDone = W.setTimeout(finish, 760 + n * 90 + 900); // a hidden tab pauses animations; never leave a wrong number
    }, root.classList.contains("no-launch") ? 500 : 1100);
  }
  // The new rank moment: once per rank, tap anywhere (or wait) to carry on.
  var rankEl = $("rankUp"), rankTimer = 0;
  function rankUp(i) {
    if (coverUp || !rankEl) return;
    setMedal($("rankMedal"), i);
    $("rankName").textContent = RANKS[i][1] + "!"; rankEl.setAttribute("aria-label", "New rank. You are now a " + RANKS[i][1] + "! Tap to carry on.");
    var burst = empty($("rankBurst"));
    for (var k = 0; k < 14; k++) { var dot = el("i"), a = (k / 14) * 360 + (k % 2 ? 9 : -6); dot.style.setProperty("--a", a + "deg"); dot.style.setProperty("--d", 96 + (k * 37) % 64 + "px"); dot.style.setProperty("--t", (k % 4) * 40 + "ms"); dot.className = k % 3 === 0 ? "amber" : k % 3 === 1 ? "blue" : "sky"; burst.appendChild(dot); }
    rankEl.hidden = false; rankEl.classList.remove("out");
    try { rankEl.focus({ preventScroll: true }); } catch (e) {}
    W.clearTimeout(rankTimer); rankTimer = W.setTimeout(rankDown, 4200);
  }
  function rankDown() {
    if (!rankEl || rankEl.hidden) return;
    W.clearTimeout(rankTimer); rankEl.classList.add("out");
    W.setTimeout(function () { rankEl.hidden = true; rankEl.classList.remove("out"); pump(); }, reduce.matches ? 0 : 200);
  }
  if (rankEl) { rankEl.addEventListener("click", rankDown); rankEl.addEventListener("keydown", function (ev) { if (ev.key === "Escape") rankDown(); }); }

  // ---------------------------------------------------------------- routing
  var VIEWS = { games: ["v-games", "h-games", "Classmate"], records: ["v-records", "h-records", "Records · Classmate"], "grown-ups": ["v-grown-ups", "h-grown", "Grown-ups · Classmate"] };
  var view = "games";
  function route(moveFocus) {
    var id = (W.location.hash || "").slice(1); if (!VIEWS[id]) id = "games";
    view = id;
    Object.keys(VIEWS).forEach(function (k) { $(VIEWS[k][0]).hidden = k !== id; });
    nav.setAttribute("data-view", id);
    all(".tab", nav).forEach(function (a) { if (a.getAttribute("data-tab") === id) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current"); });
    D.title = VIEWS[id][2];
    if (id === "records") renderRecords();
    if (id === "grown-ups") renderGrown();
    if (moveFocus) { W.scrollTo(0, 0); $(VIEWS[id][1]).focus({ preventScroll: true }); }
  }
  W.addEventListener("hashchange", function () { root.classList.remove("first-paint"); route(true); });
  $("skip").addEventListener("click", function (ev) { ev.preventDefault(); $(VIEWS[view][1]).focus(); }); // the view's own heading, inside <main>

  // ---------------------------------------------------------------- sheets (native <dialog>: focus trap, Escape and focus return come with it)
  // Each open sheet adds one history entry, so the Back button (or the Android back gesture) closes the sheet and nothing else.
  function sheetState() { try { return isObj(W.history.state) ? W.history.state.sheet : null; } catch (e) { return null; } }
  function openSheet(d) {
    if (d.open) return;
    d.classList.remove("closing");
    if (typeof d.showModal === "function") d.showModal(); else d.setAttribute("open", "");
    try { W.history.pushState({ sheet: d.id }, ""); } catch (e) {}
    var h = d.querySelector("h2"); if (h) h.focus({ preventScroll: true });
    d.scrollTop = 0;
  }
  function closeSheet(d, then, fromBack) {
    if (!d.open || d.classList.contains("closing")) return;
    d.classList.add("closing");
    W.setTimeout(function () {
      d.classList.remove("closing");
      if (typeof d.close === "function") d.close(); else d.removeAttribute("open");
      if (!fromBack && sheetState() === d.id) {
        // step back over the sheet's own entry, then carry on
        var done = false, go = function () { if (done) return; done = true; W.removeEventListener("popstate", go); if (then) then(); };
        W.addEventListener("popstate", go); W.setTimeout(go, 400);
        try { W.history.back(); } catch (e) { go(); }
      } else if (then) then();
    }, reduce.matches ? 0 : 160);
  }
  W.addEventListener("popstate", function () {
    var open = D.querySelector("dialog.sheet[open]");
    if (open && sheetState() !== open.id) closeSheet(open, null, true);
  });
  try { if (sheetState()) W.history.replaceState(null, ""); } catch (e) {} // a reload with a sheet's entry on top: forget it
  all("dialog.sheet").forEach(function (d) {
    var shut = function () { closeSheet(d); };
    d.addEventListener("cancel", function (ev) { ev.preventDefault(); shut(); });
    d.addEventListener("click", function (ev) { if (ev.target === d || (ev.target.closest && ev.target.closest("[data-close]"))) shut(); });
  });
  // Radio groups made of buttons: arrow keys move and choose, one tab stop. Choosing the chosen one keeps it.
  function radios(group, onPick) {
    var items = function () { return all('[role="radio"]', group); };
    var pick = function (b, focus) {
      items().forEach(function (x) { x.setAttribute("aria-checked", "false"); x.tabIndex = -1; });
      b.setAttribute("aria-checked", "true");
      b.tabIndex = 0; if (focus) b.focus();
      onPick(b);
    };
    group.addEventListener("click", function (ev) { var b = ev.target.closest && ev.target.closest('[role="radio"]'); if (b) pick(b, false); });
    group.addEventListener("keydown", function (ev) {
      var list = items(), i = list.indexOf(D.activeElement), step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[ev.key];
      if (i < 0 || !step) return;
      ev.preventDefault(); pick(list[(i + step + list.length) % list.length], true);
    });
    return { set: function (match) {
      var any = false;
      items().forEach(function (x) { var on = match(x); x.setAttribute("aria-checked", on ? "true" : "false"); x.tabIndex = on ? 0 : -1; if (on) any = true; });
      if (!any && items()[0]) items()[0].tabIndex = 0;
    } };
  }

  // ---------------------------------------------------------------- the player sheet
  var dlgPlayer = $("dlgPlayer"), plName = $("plName"), plWarn = $("plWarn"), draft = { avatar: "fox", year: null };
  if (AV) AV.IDS.forEach(function (id) {
    var b = el("button", "face"), a = el("span", "avatar");
    b.type = "button"; b.setAttribute("role", "radio"); b.setAttribute("aria-checked", "false"); b.setAttribute("aria-label", AV.name(id)); b.setAttribute("data-face-set", id);
    setAvatar(a, id); $("plFaces").appendChild(add(b, a));
  });
  var faceGroup = radios($("plFaces"), function (b) { draft.avatar = b.getAttribute("data-face-set"); setAvatar($("plBig"), draft.avatar); restart(b, "picked"); restart($("plBig"), "picked"); });
  var yearGroup = radios($("plYears"), function (b) { draft.year = yearOf(b.getAttribute("data-year-set")); });
  function warn(text) { plWarn.hidden = !text; plWarn.textContent = text || ""; }
  function openPlayer(mode) {
    var p = S.player, name = p.name, year = p.year, title = "Your player", sub = "", edit = mode === "edit";
    if (!edit) {
      title = "Welcome to Classmate"; sub = "Pick a face and tell us your year.";
      // The games may already know this child: offer what the most recently played one holds.
      var known = games.filter(function (x) { return x.name || x.year; }).sort(function (a, b) { return (b.last || 0) - (a.last || 0); })[0];
      if (known && !p.made) { if (known.name) name = cleanName(known.name); if (known.year) year = known.year; title = "Welcome back"; sub = "Is this still you?"; }
    }
    draft = { avatar: p.avatar, year: year };
    $("plTitle").textContent = title; $("plSub").textContent = sub; $("plSub").hidden = !sub;
    $("plSave").textContent = edit ? "Save" : "Let's go"; $("plSkip").hidden = edit; $("plClose").hidden = !edit;
    $("plLater").hidden = edit; $("plOne").hidden = !edit;
    plName.value = name; warn("");
    setAvatar($("plBig"), draft.avatar);
    faceGroup.set(function (b) { return b.getAttribute("data-face-set") === draft.avatar; });
    yearGroup.set(function (b) { return yearOf(b.getAttribute("data-year-set")) === year && year !== null; });
    if (!S.welcomed) { S.welcomed = true; save(); }
    openSheet(dlgPlayer);
  }
  plName.addEventListener("focus", function () { try { plName.select(); } catch (e) {} });
  plName.addEventListener("input", function () {
    var v = plName.value, c;
    try { c = v.replace(/[^\p{L}\p{N} \-]/gu, ""); } catch (e) { c = v.replace(/[^A-Za-z0-9 \-]/g, ""); }
    if (c !== v) { plName.value = c; warn("Letters and numbers only."); } else warn("");
  });
  $("plForm").addEventListener("submit", function (ev) {
    ev.preventDefault();
    if (isRude(plName.value)) { warn("Try a different nickname."); plName.value = ""; plName.focus(); return; }
    S.player = { name: cleanName(plName.value), year: draft.year, avatar: AV && AV.has(draft.avatar) ? draft.avatar : "fox", made: true };
    S.welcomed = true; save();
    closeSheet(dlgPlayer);
    refresh();
    if (OFF && typeof OFF.persist === "function") { try { Promise.resolve(OFF.persist()).catch(function () {}); } catch (e) {} }
  });
  $("plSkip").addEventListener("click", function () { closeSheet(dlgPlayer); });
  ["meBtn", "railMe", "editPlayer"].forEach(function (id) { $(id).addEventListener("click", function () { openPlayer(S.player.made ? "edit" : "welcome"); }); });
  ["starChip", "streakChip", "stripRank", "sideStars"].forEach(function (id) { $(id).addEventListener("click", function () { openSheet($("dlgStars")); }); });
  // The avatar is alive: it blinks at its own pace, and wobbles when pressed and held.
  ["meBtn", "railMe"].forEach(function (id) {
    var b = $(id), t = 0;
    b.style.setProperty("--blink", (5 + Math.random() * 3).toFixed(2) + "s"); b.style.setProperty("--blink-wait", (1 + Math.random() * 3).toFixed(2) + "s");
    b.addEventListener("pointerdown", function () { W.clearTimeout(t); t = W.setTimeout(function () { var a = b.querySelector(".avatar"); if (a) restart(a, "wobble"); }, 400); });
    ["pointerup", "pointercancel", "pointerleave"].forEach(function (e) { b.addEventListener(e, function () { W.clearTimeout(t); }); });
  });

  // ---------------------------------------------------------------- credits: each game's own credits file, read inside the sheet
  var CREDITS = [["Classmate", "home/CREDITS.txt"]].concat(GAMES.map(function (g) { return [g.name, g.id + "/CREDITS.txt"]; })), creditsBuilt = false;
  function buildCredits() {
    if (creditsBuilt) return; creditsBuilt = true;
    var list = $("crList");
    CREDITS.forEach(function (c) {
      var det = el("details", "cr-fold"), pre = el("pre", "cr-text", "Loading…"), loaded = false;
      add(list, add(det, add(el("summary"), el("span", null, c[0]), icon("chev", 20, "fold-chev")), pre));
      if (c[1] === "home/CREDITS.txt") det.hidden = true; // shown only if the file is there
      var load = function () {
        if (loaded || typeof W.fetch !== "function") { if (!loaded) pre.textContent = "Could not load this just now."; return; }
        loaded = true;
        W.fetch(c[1]).then(function (r) { if (!r.ok) throw 0; return r.text(); }).then(function (t) {
          if (/^\s*<!doctype|^\s*<html/i.test(t)) throw 0; // a "not found" page, not a credits file
          pre.textContent = t.replace(/\r/g, "").trim().slice(0, 40000); det.hidden = false;
        }).catch(function () { loaded = false; pre.textContent = "Could not load this just now. Try again when the internet is on."; });
      };
      if (det.hidden) load(); else det.addEventListener("toggle", function () { if (det.open) load(); });
    });
  }
  $("creditsBtn").addEventListener("click", function () { buildCredits(); openSheet($("dlgCredits")); });

  // ---------------------------------------------------------------- toasts: one at a time; ones with a button stay until used
  var toastQ = [], toastNow = null, toastsEl = $("toasts");
  function toast(text, opt) { toastQ.push({ text: text, opt: opt || {} }); pump(); }
  function pump() {
    if (toastNow || !toastQ.length || coverUp || (rankEl && !rankEl.hidden)) return;
    var t = toastQ.shift(), n = el("div", "toast"), gone = false;
    var hide = function () {
      if (gone) return; gone = true; n.classList.add("out");
      W.setTimeout(function () { if (n.parentNode) n.parentNode.removeChild(n); toastNow = null; pump(); }, reduce.matches ? 0 : 170);
    };
    if (t.opt.star) n.appendChild(icon("star", 20, "star"));
    n.appendChild(el("span", null, t.text));
    if (t.opt.action) {
      var b = el("button", "toast-act", t.opt.action); b.type = "button";
      b.addEventListener("click", function () { hide(); t.opt.run(); });
      n.appendChild(b);
    } else W.setTimeout(hide, 4000);
    toastNow = n; toastsEl.appendChild(n);
  }

  // ---------------------------------------------------------------- appearance
  function applyTheme() {
    var dark = S.theme === "dark" || (S.theme === "auto" && !!darkQuery && darkQuery.matches);
    root.setAttribute("data-theme", dark ? "dark" : "light"); root.setAttribute("data-pref", S.theme);
    all('meta[name="theme-color"]').forEach(function (m) {
      var own = /dark/.test(m.getAttribute("media") || "") ? "#131a33" : "#fffaf0";
      m.setAttribute("content", S.theme === "auto" ? own : dark ? "#131a33" : "#fffaf0");
    });
  }
  var themeGroup = radios($("themeSeg"), function (b) { S.theme = b.getAttribute("data-theme-set"); save(); applyTheme(); });
  function renderTheme() { themeGroup.set(function (b) { return b.getAttribute("data-theme-set") === S.theme; }); }
  if (darkQuery) { var onScheme = function () { applyTheme(); }; if (darkQuery.addEventListener) darkQuery.addEventListener("change", onScheme); else if (darkQuery.addListener) darkQuery.addListener(onScheme); }

  // ---------------------------------------------------------------- install
  var promptEvent = null, justInstalled = false, installing = false;
  function isInstalled() { return justInstalled || (W.matchMedia && (W.matchMedia("(display-mode: standalone)").matches || W.matchMedia("(display-mode: window-controls-overlay)").matches)) || W.navigator.standalone === true; }
  function isApple() { var n = W.navigator; return /iPad|iPhone|iPod/.test(n.userAgent || "") || (n.platform === "MacIntel" && n.maxTouchPoints > 1); }
  function renderInstall() {
    var installed = isInstalled(), can = !!promptEvent && !installed;
    $("installCard").hidden = !(can && S.last && Date.now() > S.install.snoozedUntil && S.install.dismissed < 3);
    $("railInstall").hidden = !can;
    $("instBtn").hidden = !can; $("instDone").hidden = !installed;
    $("instSub").textContent = installing && !installed ? "Installing…"
      : installed || can ? "Free, with no account. Opens full screen from the home screen, like any app."
      : isApple() ? "On iPhone or iPad: tap Share, then \"Add to Home Screen\"."
      : "onbeforeinstallprompt" in W ? "Open the browser menu and choose \"Install app\" or \"Add to Home screen\"."
      : "Install is not available in this browser.";
  }
  function askInstall() {
    if (!promptEvent) return;
    var p = promptEvent; promptEvent = null;
    try {
      p.prompt();
      if (p.userChoice && p.userChoice.then) p.userChoice.then(function (c) {
        if (isObj(c) && c.outcome === "accepted") { installing = true; W.setTimeout(function () { installing = false; renderInstall(); }, 30000); }
        renderInstall();
      }, renderInstall);
    } catch (e) {}
    renderInstall();
  }
  W.addEventListener("beforeinstallprompt", function (ev) { ev.preventDefault(); promptEvent = ev; renderInstall(); });
  W.addEventListener("appinstalled", function () { justInstalled = true; installing = false; promptEvent = null; renderInstall(); toast("Classmate is installed. Look for the blue C."); });
  ["installNow", "railInstall", "instBtn"].forEach(function (id) { $(id).addEventListener("click", askInstall); });
  $("installLater").addEventListener("click", function () {
    S.install.snoozedUntil = Date.now() + 14 * 86400000; S.install.dismissed++; save(); renderInstall();
    $("h-all").setAttribute("tabindex", "-1"); $("h-all").focus({ preventScroll: true });
  });

  // ---------------------------------------------------------------- saved for offline
  // "Works with no internet" is only said when the home screen itself is saved too (list.home.state === "saved").
  var STATE_WORDS = { saved: "Saved", saving: "Saving…", waiting: "Waiting", failed: "Could not save", none: "Not saved yet" };
  function offSupported() { return !!OFF && OFF.supported !== false && typeof OFF.status === "function"; }
  function applyOffline(list) {
    if (!Array.isArray(list)) return;
    var next = {};
    list.forEach(function (e) {
      if (!isObj(e) || !byId[e.id]) return;
      next[e.id] = { state: STATE_WORDS[e.state] ? e.state : "none", done: whole(e.done), total: whole(e.total), bytes: stamp(e.bytes), held: e.held === true, space: e.reason === "space" };
    });
    off = next; offKnown = true;
    homeState = isObj(list.home) && STATE_WORDS[list.home.state] ? list.home.state : "";
    var saved = GAMES.filter(function (g) { return off[g.id] && off[g.id].state === "saved"; }).length;
    // Said once, and not on a child's very first visit, where it would sit on top of the games.
    if (saved === GAMES.length && homeState === "saved" && !S.offlineToast && S.visits >= 2 && !!S.last) { S.offlineToast = true; save(); toast("All games saved. You can play with no internet."); }
    renderOffline(); renderNet();
  }
  function pullOffline() {
    if (!offSupported()) { renderOffline(); return; }
    try { Promise.resolve(OFF.status()).then(applyOffline, function () {}); } catch (e) {}
  }
  function renderOffline() {
    var sum = empty($("offSum")), sub = $("offSub"), bar = $("offBar"), list = empty($("offList")), rail = $("railOffline");
    sum.className = "off-sum";
    if (!offSupported()) { sub.textContent = "Offline play is not available in this browser."; bar.hidden = true; rail.hidden = true; return; }
    var n = GAMES.length, saved = 0, part = 0, saving = false, failed = false, held = false, space = false;
    GAMES.forEach(function (g) {
      var o = off[g.id] || { state: "none", done: 0, total: 0, bytes: 0, held: false, space: false }, li = el("li"), right = el("span", "state " + o.state), words = STATE_WORDS[o.state];
      if (o.state === "saved") { saved++; right.appendChild(icon("tick", 16)); }
      if (o.state === "saving") { saving = true; if (o.total) { part += o.done / o.total; words = "Saving… " + Math.round((100 * o.done) / o.total) + "%"; } }
      if (o.state === "failed") { failed = true; if (o.space) { space = true; words = "Not enough space"; } }
      if (o.held) held = true;
      right.appendChild(el("span", null, words));
      if (o.state === "failed" && typeof OFF.retry === "function") {
        var again = el("button", "retry", "Try again"); again.type = "button"; again.setAttribute("aria-label", "Try saving " + g.name + " again");
        again.addEventListener("click", function () { try { Promise.resolve(OFF.retry(g.id)).then(pullOffline, pullOffline); } catch (e) {} });
        right.appendChild(again);
      }
      var size = mb(o.bytes);
      add(li, el("span", null, g.name + (size && o.state !== "saved" ? " (" + size + ")" : "")), right);
      list.appendChild(li);
    });
    var ready = saved === n && homeState === "saved";
    bar.hidden = !saving;
    if (saving) { sum.textContent = "Saving games… " + saved + " of " + n; setBar(bar, (100 * (saved + part)) / n); sub.textContent = "Keep this page open until it has finished."; }
    else if (ready) { sum.className = "off-sum done"; add(sum, icon("tick", 20), el("span", null, "All " + n + " games saved")); sub.textContent = "Classmate works with no internet."; }
    else if (saved === n) {
      sum.textContent = homeState === "failed" ? "All " + n + " games saved" : "Saving the home screen…";
      sub.textContent = homeState === "failed" ? "The home screen is not saved yet. It will try again when the internet is on." : "Nearly ready to play with no internet.";
    } else {
      sum.textContent = saved + " of " + n + " games saved";
      sub.textContent = held ? "Saving is paused to go easy on mobile data." : space ? "Not enough space on this device to save every game." : failed ? "Some games could not be saved. Check the internet, then try again." : "Games save by themselves when the internet is on.";
      if (held && typeof OFF.start === "function") {
        var go = el("button", "retry", "Save games now"); go.type = "button";
        go.addEventListener("click", function () { try { Promise.resolve(OFF.start()).then(pullOffline, pullOffline); } catch (e) {} });
        sum.appendChild(go); sum.className = "off-sum split";
      }
    }
    rail.hidden = !(saving || ready);
    rail.querySelector("span").textContent = saving ? "Saving games…" : "Saved for offline";
    rail.querySelector("use").setAttribute("href", "#i-cloud");
  }
  var lastNet = null;
  function renderNet() {
    var offline = W.navigator.onLine === false, missing = offline && GAMES.some(function (g) { return needsNet(g.id); });
    $("offBanner").hidden = !offline;
    $("offBanner").lastChild.textContent = missing || !offKnown ? "No internet. Saved games still work." : "No internet. All your games still work.";
    var key = offline + ":" + GAMES.map(function (g) { return needsNet(g.id) ? 1 : 0; }).join("");
    if (lastNet !== null && key !== lastNet && games.length) { renderTiles(); renderHero(); }
    lastNet = key;
  }
  W.addEventListener("online", function () { renderNet(); pullOffline(); });
  W.addEventListener("offline", renderNet);
  if (offSupported()) {
    try { if (typeof OFF.onChange === "function") OFF.onChange(function (list) { if (Array.isArray(list)) applyOffline(list); else pullOffline(); }); } catch (e) {}
    try {
      if (typeof OFF.homeUpdateReady === "function") OFF.homeUpdateReady(function () {
        toast("Classmate has been updated.", { action: "Refresh", run: function () { W.location.reload(); } });
      });
    } catch (e) {}
  }

  // ---------------------------------------------------------------- into a game: the loading cover
  var cover = $("cover"), goTimer = 0, slowTimer = 0, stuckTimer = 0;
  watchArt($("coverArt"), cover);
  function noteOpen(id) {
    var now = Date.now(), today = dayKey(new Date());
    S.last = { id: id, at: now }; S.opened[id] = now;
    if (!S.log.some(function (x) { return x.d === today && x.g === id; })) S.log.push({ d: today, g: id });
    S.log = S.log.slice(-400);
    save();
    try { sessionStorage.setItem("classmate.via", "1"); } catch (e) {}
  }
  function needsNetToast(g, from) {
    toast(g.name + " needs the internet the first time.");
    var t = from && from.closest ? from.closest(".tile, .hero, .today-row, .strip-card, .btn") : null; if (t) restart(t, "shake");
  }
  function openGame(g, from) {
    if (coverUp) return;
    if (needsNet(g.id)) { needsNetToast(g, from); return; } // never hand a child the browser's error page
    var firstTime = !S.opened[g.id];
    coverUp = true;
    noteOpen(g.id);
    var r = from.getBoundingClientRect(), vw = W.innerWidth, vh = W.innerHeight, art = $("coverArt"), src = "home/art/" + g.id + ".jpg";
    cover.style.setProperty("--cover", g.cover); cover.setAttribute("data-game", g.id);
    cover.classList.remove("no-art");
    if (art.getAttribute("src") !== src) art.src = src;
    $("coverName").textContent = g.name; $("coverMsg").textContent = g.loading;
    cover.setAttribute("aria-label", "Loading " + g.name);
    cover.style.transition = "none";
    cover.style.clipPath = "inset(" + Math.max(0, r.top) + "px " + Math.max(0, vw - r.right) + "px " + Math.max(0, vh - r.bottom) + "px " + Math.max(0, r.left) + "px round 20px)";
    cover.hidden = false;
    void cover.offsetWidth;
    cover.style.transition = "";
    cover.style.clipPath = "inset(0px round 0px)";
    var href = from.href || g.href;
    goTimer = W.setTimeout(function () { W.location.href = href; }, reduce.matches ? 150 : 420);
    slowTimer = W.setTimeout(function () { $("coverMsg").textContent = firstTime ? "Still loading… this one is big the first time." : "Still loading…"; }, 6000);
    stuckTimer = W.setTimeout(function () { if (!coverUp) return; hideCover(); toast("That did not open. Try again."); }, 15000); // the page never left: do not sit on "Loading" for ever
  }
  function hideCover() {
    W.clearTimeout(goTimer); W.clearTimeout(slowTimer); W.clearTimeout(stuckTimer);
    coverUp = false; cover.hidden = true; cover.style.clipPath = "";
    pump();
  }
  D.addEventListener("click", function (ev) {
    var a = ev.target.closest ? ev.target.closest("a[data-game]") : null;
    if (!a || ev.defaultPrevented || ev.button || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return;
    var g = byId[a.getAttribute("data-game")]; if (!g) return;
    ev.preventDefault(); openGame(g, a);
  });
  // The hero breathes only while it is on screen.
  if ("IntersectionObserver" in W) { try { new W.IntersectionObserver(function (list) { list.forEach(function (e) { e.target.classList.toggle("live", e.isIntersecting); }); }).observe($("hero")); } catch (e) { $("hero").classList.add("live"); } } else $("hero").classList.add("live");

  // ---------------------------------------------------------------- clear everything: a grown-up check, then hold for two seconds
  var dlgClear = $("dlgClear"), holdBtn = $("clHold"), clAnswer = $("clAnswer"), clHint = $("clHint"), holdTimer = 0, holdAt = 0, gate = 0;
  function gateOk() { return gate > 0 && Number(clAnswer.value.replace(/\D/g, "")) === gate; }
  function gateShow() { var ok = gateOk(); holdBtn.setAttribute("aria-disabled", ok ? "false" : "true"); holdBtn.classList.toggle("off", !ok); if (ok) clHint.textContent = ""; }
  $("clearBtn").addEventListener("click", function () {
    var a = 12 + Math.floor(Math.random() * 4), b = 13 + Math.floor(Math.random() * 4);
    gate = a * b; $("clAsk").textContent = "Grown-ups: what is " + a + " × " + b + "?";
    clAnswer.value = ""; clHint.textContent = ""; gateShow();
    openSheet(dlgClear); $("clKeep").focus();
  });
  clAnswer.addEventListener("input", function () { var v = clAnswer.value.replace(/\D/g, ""); if (v !== clAnswer.value) clAnswer.value = v; gateShow(); });
  function holdStart() {
    if (holdTimer) return;
    if (!gateOk()) { clHint.textContent = "Answer the question first."; return; }
    holdAt = Date.now(); clHint.textContent = ""; holdBtn.classList.add("holding"); holdTimer = W.setTimeout(clearEverything, 2000);
  }
  function holdEnd() {
    if (holdTimer && Date.now() - holdAt < 1900) clHint.textContent = "Keep holding for two seconds.";
    W.clearTimeout(holdTimer); holdTimer = 0; holdBtn.classList.remove("holding");
  }
  holdBtn.addEventListener("pointerdown", function (ev) { if (ev.button) return; try { holdBtn.setPointerCapture(ev.pointerId); } catch (e) {} holdStart(); });
  ["pointerup", "pointercancel", "lostpointercapture", "blur"].forEach(function (t) { holdBtn.addEventListener(t, holdEnd); });
  holdBtn.addEventListener("keydown", function (ev) { if (ev.key !== "Enter" && ev.key !== " ") return; ev.preventDefault(); if (!ev.repeat) holdStart(); });
  holdBtn.addEventListener("keyup", function (ev) { if (ev.key === "Enter" || ev.key === " ") holdEnd(); });
  holdBtn.addEventListener("contextmenu", function (ev) { ev.preventDefault(); });
  holdBtn.addEventListener("click", function (ev) { ev.preventDefault(); });
  dlgClear.addEventListener("close", function () { W.clearTimeout(holdTimer); holdTimer = 0; holdBtn.classList.remove("holding"); });
  function clearEverything() {
    holdTimer = 0; holdBtn.classList.remove("holding");
    if (!dlgClear.open || !gateOk()) return;
    CLEAR_KEYS.forEach(function (k) { try { localStorage.removeItem(k); } catch (e) {} });
    try { sessionStorage.removeItem("classmate.via"); } catch (e) {}
    CLEAR_DBS.forEach(function (n) { try { if (W.indexedDB) W.indexedDB.deleteDatabase(n); } catch (e) {} });
    S = fresh(); S.welcomed = true; S.visits = 2; // first-run state, kept in memory only: nothing is written back until the next action
    wonThisVisit = 0; shownTotal = null; recOpen = {}; pracOpen = null; counting = false;
    applyTheme();
    root.classList.add("hush"); // the finger is still coming up: ignore the page under the sheet for a moment
    closeSheet(dlgClear, function () {
      W.setTimeout(function () { root.classList.remove("hush"); }, 600);
      if (W.location.hash && W.location.hash !== "#games") W.location.hash = "#games"; else route(true);
      refresh();
      toast("Everything has been cleared.");
    });
  }

  // ---------------------------------------------------------------- start
  all(".tile").forEach(function (a) { watchArt(a.querySelector("img"), a); });
  watchArt($("heroArt"), $("hero"));
  applyTheme();
  if (!root.classList.contains("no-launch")) {
    root.classList.add("first-paint"); W.setTimeout(function () { root.classList.remove("first-paint"); }, 2200);
    S.visits++; if (rawSave(KEY)) save(); // one more visit (a visit is one opening of the app, not each return from a game)
  }
  route(false);
  refresh();
  pullOffline();
  if (!S.welcomed && !S.player.made) W.setTimeout(function () { if (!coverUp && !D.querySelector("dialog[open]")) openPlayer("welcome"); }, root.classList.contains("no-launch") ? 500 : 1150);
  // Sent home by the worker because a game could not open with no internet: say so, and tidy the address.
  try {
    var needs = /[?&]needs=([a-z-]+)/.exec(W.location.search || "");
    if (needs) { if (byId[needs[1]]) toast(byId[needs[1]].name + " needs the internet the first time."); W.history.replaceState(W.history.state, "", W.location.pathname + W.location.hash); }
  } catch (e) {}

  // Back from a game (including the page cache), another window, or the app coming to the front: read everything again.
  W.addEventListener("pageshow", function (ev) { hideCover(); if (ev.persisted) root.classList.add("no-launch"); S = keepSession(loadState()); refresh(); pullOffline(); });
  D.addEventListener("visibilitychange", function () { if (D.visibilityState === "visible") { refresh(); pullOffline(); } });
  W.addEventListener("storage", function (ev) { if (ev.key === null || ev.key === KEY) { S = keepSession(loadState()); applyTheme(); } refresh(); });
  // After "Clear everything" nothing is on disk yet; do not let a reload of state bring the welcome sheet back mid-visit.
  function keepSession(next) { if (S.welcomed) next.welcomed = true; if (!next.seenStars && S.seenStars) next.seenStars = S.seenStars; if (next.rankSeen === null) next.rankSeen = S.rankSeen; if (next.visits < S.visits) next.visits = S.visits; return next; }
})();
