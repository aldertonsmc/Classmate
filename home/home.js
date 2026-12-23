// Classmate home: three views (Games, Records, Grown-ups), the player, the shared star total,
// install and offline status, and the hand-over into each game.
// Rules kept here: nothing from storage is ever written as HTML (textContent only); game saves are read
// through ClassmateSaves and never written (the one exception is "Clear everything" in Grown-ups);
// service workers belong to home/offline.js, not this file.
(function () {
  "use strict";
  var VERSION = "1.0", KEY = "classmate.v1", W = window, D = document, root = D.documentElement;
  var CS = W.ClassmateSaves || null, OFF = W.ClassmateOffline || null, AV = W.ClassmateAvatars || null;
  var SVGNS = "http://www.w3.org/2000/svg";
  var reduce = W.matchMedia ? W.matchMedia("(prefers-reduced-motion: reduce)") : { matches: false };
  var darkQuery = W.matchMedia ? W.matchMedia("(prefers-color-scheme: dark)") : null;

  // Stars to reach each rank. One place to tune.
  var RANKS = [[0, "Starter"], [5, "Bright Spark"], [15, "Star Collector"], [30, "High Flyer"], [60, "Class Star"], [100, "Superstar"], [150, "Shooting Star"], [250, "Legend"]];
  // Everything cleared by "Clear everything on this device" (plus the IndexedDB database "wildtrack"). Nothing else.
  var CLEAR_KEYS = [KEY, "wingrun.v1", "classmate.note.added-time", "wildtrack.v1", "pindrop.v1", "cubecracker.v1", "cubecracker.v1.ui", "cubecracker.v1.bad"];
  var MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  var DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

  // The games. Copy lives here; address, save key and colours are taken from ClassmateSaves.GAMES when it is there.
  var GAMES = [
    { id: "added-time", name: "Added Time", sub: "Football maths", subject: "Maths", href: "added-time/", key: "wingrun.v1", cover: "#070a14", accent: "#d8ff3e", empty: "Play a match to set your first." },
    { id: "wild-track", name: "Wild Track", sub: "Wildlife science", subject: "Science", href: "wild-track/", key: "wildtrack.v1", cover: "#17281f", accent: "#e5a93b", empty: "Find an animal to set your first." },
    { id: "pin-drop", name: "Pin Drop", sub: "Geography", subject: "Geography", href: "pin-drop/", key: "pindrop.v1", cover: "#0a2f73", accent: "#ff7a3d", empty: "Drop a pin to set your first." },
    { id: "cube-cracker", name: "Cube Cracker", sub: "Times tables", subject: "Maths", href: "cube-cracker/", key: "cubecracker.v1", cover: "#0b1216", accent: "#ffa51f", empty: "Crack a cube to set your first." },
  ];
  var FIRST_GAME = "cube-cracker";
  var byId = {};
  GAMES.forEach(function (g) {
    byId[g.id] = g;
    var theirs = CS && Array.isArray(CS.GAMES) ? CS.GAMES.filter(function (x) { return isObj(x) && x.id === g.id; })[0] : null;
    if (!theirs) return;
    if (typeof theirs.href === "string" && /^[a-z-]+\/$/.test(theirs.href)) g.href = theirs.href;
    if (typeof theirs.key === "string" && theirs.key) g.key = theirs.key;
    if (isColour(theirs.cover)) g.cover = theirs.cover;
    if (isColour(theirs.accent)) g.accent = theirs.accent;
  });

  // ---------------------------------------------------------------- small helpers
  function $(id) { return D.getElementById(id); }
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
  function icon(name, size, cls) {
    var s = D.createElementNS(SVGNS, "svg"), u = D.createElementNS(SVGNS, "use");
    s.setAttribute("width", size); s.setAttribute("height", size); s.setAttribute("aria-hidden", "true"); s.setAttribute("focusable", "false");
    if (cls) s.setAttribute("class", cls);
    u.setAttribute("href", "#i-" + name); s.appendChild(u); return s;
  }
  function starCount(n, size) { var c = el("span", "count"); add(c, icon(n > 0 ? "star" : "star-o", size || 18, n > 0 ? "star" : "star-o"), el("b", null, n)); return c; }
  function dayKey(d) { return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); }
  function cleanName(x) {
    var s = typeof x === "string" ? x : "";
    try { s = s.replace(/[^\p{L}\p{N} \-]/gu, ""); } catch (e) { s = s.replace(/[^A-Za-z0-9 \-]/g, ""); }
    return s.replace(/\s+/g, " ").trim().slice(0, 12).trim() || "Player";
  }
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
  function setBar(bar, pct) {
    pct = Math.max(0, Math.min(100, Math.round(pct)));
    bar.setAttribute("aria-valuenow", pct);
    var fill = bar.firstElementChild;
    if (reduce.matches) fill.style.width = pct + "%";
    else W.requestAnimationFrame(function () { W.requestAnimationFrame(function () { fill.style.width = pct + "%"; }); });
  }
  function mb(bytes) { var n = stamp(bytes); return n ? (n >= 1048576 ? Math.round(n / 1048576) + " MB" : Math.max(1, Math.round(n / 1024)) + " KB") : ""; }

  // ---------------------------------------------------------------- the app's own state: classmate.v1
  function fresh() {
    return { v: 1, player: { name: "Player", year: null, avatar: "fox", made: false }, welcomed: false, last: null, opened: {}, seenStars: null, log: [], theme: "auto", focus: null, install: { snoozedUntil: 0, dismissed: 0 }, offlineToast: false };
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
    if (Array.isArray(raw.log)) s.log = raw.log.filter(function (x) { return isObj(x) && /^\d{4}-\d{2}-\d{2}$/.test(x.d) && byId[x.g]; }).map(function (x) { return { d: x.d, g: x.g }; }).slice(-120);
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
        records: pairs(r.records), practised: pairs(r.practised), name: str(r.name, 12), year: yearOf(r.year), broken: broken, of: null,
      };
      out.practised.forEach(function (p) { // "2 of 21": the tile bar and the Grown-ups sentence use it
        var m = /^(\d+) of (\d+)$/.exec(p.value);
        if (m && !out.of && /^(Cubes cracked|Places pinned|Animals found)$/.test(p.label)) out.of = { n: +m[1], total: +m[2] };
      });
      return out;
    });
  }
  function rankOf(total) {
    var i = 0; while (i + 1 < RANKS.length && total >= RANKS[i + 1][0]) i++;
    var next = RANKS[i + 1] || null;
    return { name: RANKS[i][1], next: next ? next[1] : null, need: next ? next[0] - total : 0, pct: next ? (100 * (total - RANKS[i][0])) / (next[0] - RANKS[i][0]) : 100 };
  }
  // Today's daily challenges, only for games already played and only where the save says so plainly.
  function dailies(games) {
    var today = dayKey(new Date()), out = [];
    games.forEach(function (x) {
      if (!x.played) return;
      var d = rawSave(x.g.key), daily = d && isObj(d.daily) ? d.daily : null;
      if (x.id === "cube-cracker") out.push({ g: x.g, name: "Daily Scramble", done: !!daily && daily.done === today });
      if (x.id === "pin-drop") out.push({ g: x.g, name: "Daily Flight", done: !!daily && daily.day === today && typeof daily.best === "number" });
    });
    return out;
  }

  // ---------------------------------------------------------------- render: shell and Games
  var games = [], total = 0, shownTotal = null, wonThisVisit = 0, off = {}, offKnown = false, coverUp = false;
  var nav = $("nav"), chip = $("starChip"), chipNum = $("chipNum");

  function renderPlayer() {
    var p = S.player;
    Array.prototype.forEach.call(D.querySelectorAll("[data-avatar]"), function (n) { setAvatar(n, p.avatar); });
    Array.prototype.forEach.call(D.querySelectorAll("[data-name]"), function (n) { n.textContent = p.name; });
    Array.prototype.forEach.call(D.querySelectorAll("[data-year]"), function (n) { n.textContent = p.year ? "Year " + p.year : ""; });
    $("h-games").textContent = "Hi " + p.name + "!";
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
    var r = rankOf(total), next = total === 0 ? "Win your first star in any game." : r.next ? r.need + " more to " + r.next : "Top rank. Amazing!";
    chip.setAttribute("aria-label", plural(total, "star") + ". Show my stars.");
    D.querySelector("[data-stars-line]").textContent = plural(total, "star");
    $("sideRank").textContent = r.name; $("sideNext").textContent = next; setBar($("sideBar"), r.pct);
    $("stTotal").textContent = total; $("stRank").textContent = r.name; $("stNext").textContent = next; setBar($("stBar"), r.pct);
    var list = empty($("stList"));
    games.slice().sort(function (a, b) { return b.stars - a.stars; }).forEach(function (x) {
      var li = el("li");
      add(li, thumb(x.g), el("span", "grow", x.g.name), x.played ? starCount(x.stars) : el("span", "none", "Not played yet"));
      list.appendChild(li);
    });
    empty($("recTotal"));
    add($("recTotal"), add(starCount(total, 22), el("span", null, total === 1 ? " star" : " stars")), el("span", "small", r.name));
  }
  function needsNet(id) { return W.navigator.onLine === false && offKnown && (!off[id] || off[id].state !== "saved"); }
  function phrase(x) { // the short progress words for a tile
    if (!x.played) return "Not played yet";
    if (x.id === "cube-cracker" && x.of) return x.of.n + " of " + x.of.total + " cubes cracked";
    return x.headline || "";
  }
  function renderHero() {
    var x = games.filter(function (y) { return S.last && y.id === S.last.id; })[0], firstRun = !x;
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
  }
  function renderTiles() {
    games.forEach(function (x) {
      var a = D.querySelector('.tile[data-game="' + x.id + '"]'); if (!a) return;
      var g = x.g, prog = empty(a.querySelector(".tile-prog")), offline = needsNet(g.id), words = phrase(x);
      a.href = g.href; a.style.setProperty("--cover", g.cover); a.style.setProperty("--accent", g.accent);
      a.querySelector(".pill-new").hidden = !!S.opened[g.id];
      a.classList.toggle("needs-net", offline);
      var label = g.name + ". " + g.sub + ". ";
      if (offline) { prog.textContent = "Needs the internet first."; label += "Needs the internet first."; }
      else if (!x.played) { prog.textContent = "Not played yet"; label += "Not played yet."; }
      else {
        var showStars = x.hasStars || x.stars > 0;
        if (showStars) { prog.appendChild(starCount(x.stars, 16)); label += plural(x.stars, "star") + ". "; }
        if (x.id === "cube-cracker" && x.of) {
          var bar = el("span", "bar"); bar.appendChild(el("i"));
          bar.setAttribute("role", "progressbar"); bar.setAttribute("aria-valuemin", "0"); bar.setAttribute("aria-valuemax", "100"); bar.setAttribute("aria-label", words);
          prog.appendChild(bar); setBar(bar, (100 * x.of.n) / x.of.total);
        } else if (words) {
          if (showStars) prog.appendChild(el("span", "dot", "·"));
          prog.appendChild(el("span", null, words));
        }
        label += words ? words + "." : "";
      }
      a.setAttribute("aria-label", label.trim());
    });
  }
  function renderToday() {
    var list = dailies(games), ul = empty($("todayList")), todo = list.filter(function (d) { return !d.done; });
    $("today").hidden = !list.length;
    list.forEach(function (d) {
      var li = el("li"), row = el(d.done ? "div" : "a", "today-row");
      add(row, thumb(d.g), el("span", "grow", d.name));
      if (d.done) { var done = el("span", "today-done"); add(done, add(el("i"), icon("tick", 16)), el("span", null, "Done")); row.appendChild(done); }
      else { row.href = d.g.href; row.setAttribute("data-game", d.g.id); var go = el("span", "today-go", "Play"); go.appendChild(icon("chev", 20)); row.appendChild(go); }
      ul.appendChild(add(li, row));
    });
    var slim = $("todaySlim"); slim.hidden = !todo.length;
    if (todo.length) {
      slim.href = todo[0].g.href; slim.setAttribute("data-game", todo[0].g.id);
      $("todaySlimText").textContent = todo.length > 1 ? "Today: " + todo.length + " daily challenges are ready" : "Today: " + todo[0].name + " is ready";
    } else { slim.removeAttribute("href"); slim.removeAttribute("data-game"); }
  }
  function renderGreeting() {
    var anyPlayed = games.some(function (x) { return x.played; });
    $("greetSub").textContent = wonThisVisit > 0 ? "You won " + wonThisVisit + " more " + (wonThisVisit === 1 ? "star" : "stars") + ". Nice one!" : anyPlayed ? "Ready to play?" : "Pick a game to get started.";
  }

  // ---------------------------------------------------------------- render: Records
  var recOpen = {};
  function valueNode(v) { // "431 km out over 5 pins" -> big number, small words
    var dd = el("dd"), m = /^(\d[\d.,:]*)(?:\s+(.*))?$/.exec(v);
    if (m) { dd.appendChild(el("span", "num", m[1])); if (m[2]) dd.appendChild(el("span", "unit", m[2])); }
    else dd.appendChild(el("span", "plain", v));
    return dd;
  }
  function renderRecords() {
    var body = empty($("recBody")), anyPlayed = games.some(function (x) { return x.played; });
    if (!anyPlayed) {
      var b = el("section", "card rec-banner"), av = el("span", "avatar"), t = el("div");
      setAvatar(av, S.player.avatar);
      add(t, el("h2", null, "Nothing here yet"), el("p", null, "Your best scores will show up here as you play."));
      body.appendChild(add(b, av, t));
    }
    var grid = el("div", "rec-grid");
    games.slice().sort(function (a, b) { return (b.played - a.played) || ((b.last || 0) - (a.last || 0)); }).forEach(function (x) {
      var g = x.g, card = el("section", "card rec"), head = el("div", "rec-head"), h = el("h2", null, g.name), foot = el("div", "rec-foot");
      h.id = "rec-" + g.id; card.setAttribute("aria-labelledby", h.id);
      add(head, thumb(g), h, x.played && (x.hasStars || x.stars > 0) ? starCount(x.stars) : null);
      card.appendChild(head);
      var play = el("a", x.played && x.records.length ? "btn btn-ghost" : "btn");
      play.href = g.href; play.setAttribute("data-game", g.id); play.setAttribute("aria-label", "Play " + g.name);
      add(play, icon("play", 18), el("span", null, "Play"));
      if (x.played && x.records.length) {
        var dl = el("dl"), all = recOpen[g.id] === true, rows = all ? x.records : x.records.slice(0, 3);
        rows.forEach(function (r) { var row = el("div", "rec-row"); add(row, el("dt", null, r.label), valueNode(r.value)); dl.appendChild(row); });
        card.appendChild(dl);
        if (x.records.length > 3) {
          var more = el("button", "rec-more", all ? "Show fewer" : "Show all " + x.records.length);
          more.type = "button"; more.setAttribute("aria-expanded", all ? "true" : "false");
          more.addEventListener("click", function () { recOpen[g.id] = !all; renderRecords(); var again = D.querySelector('[aria-labelledby="rec-' + g.id + '"] .rec-more'); if (again) again.focus(); });
          foot.appendChild(more);
        }
      } else {
        var e = el("div", "rec-empty");
        add(e, el("b", null, "No records yet."), el("span", null, g.empty));
        card.appendChild(e);
      }
      foot.appendChild(play); card.appendChild(foot); grid.appendChild(card);
    });
    body.appendChild(grid);
  }

  // ---------------------------------------------------------------- render: Grown-ups
  function when(ms) {
    if (!ms) return "";
    var d = new Date(ms), now = new Date(), key = dayKey(d);
    if (key === dayKey(now)) return "today";
    if (key === dayKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1))) return "yesterday";
    return "on " + d.getDate() + " " + MONTHS[d.getMonth()] + (d.getFullYear() !== now.getFullYear() ? " " + d.getFullYear() : "");
  }
  function sentence(x) {
    if (x.broken && !x.played) return "Could not read this game's save.";
    if (!x.played) return "Not played yet.";
    var stars = x.hasStars || x.stars > 0 ? " " + plural(x.stars, "star") + "." : "", s = "";
    if (x.id === "cube-cracker" && x.of) s = x.of.n + " of " + x.of.total + " cubes cracked.";
    else if (x.id === "pin-drop" && x.of) s = plural(x.of.n, "place") + " found on the globe.";
    else if (x.id === "wild-track" && x.of) s = plural(x.of.n, "animal") + " identified.";
    else if (x.id === "added-time" && x.year) s = "Playing Year " + x.year + " topics." + (x.headline ? " " + x.headline + "." : "");
    else s = x.headline ? x.headline + "." : "";
    return (s + stars).trim();
  }
  function renderGrown() {
    // This week
    var dots = empty($("dots")), sr = empty($("dotsSr")), now = new Date(), played = {}, n = 0;
    S.log.forEach(function (x) { played[x.d] = true; });
    for (var i = 6; i >= 0; i--) {
      var d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i), on = played[dayKey(d)] === true, cell = el("span", "dot-day" + (on ? " on" : "") + (i === 0 ? " is-today" : ""));
      if (on) n++;
      add(cell, el("span", null, DAYS[d.getDay()].charAt(0)), add(el("i"), on ? icon("tick", 16) : null));
      dots.appendChild(cell);
      sr.appendChild(el("li", null, DAYS[d.getDay()] + (i === 0 ? " (today)" : "") + ": " + (on ? "played" : "not played")));
    }
    $("weekCap").textContent = n ? "Played on " + n + " of the last 7 days." : "No games opened in the last 7 days.";
    // What has been practised
    var prac = empty($("prac"));
    games.slice().sort(function (a, b) { return (b.played - a.played) || ((b.last || 0) - (a.last || 0)); }).forEach(function (x) {
      var row = el("div", "prac-row"), text = el("div", "prac-text"), last = x.played ? (x.last ? "last played " + when(x.last) : "played") : "not played yet";
      add(text, el("h3", null, x.g.name), el("p", "small", x.g.sub + " · " + last), el("p", "sentence", sentence(x)));
      if (x.played && x.practised.length) {
        var dl = el("dl", "prac-dl");
        x.practised.forEach(function (p) {
          var long = p.value.length > 20;
          add(dl, el("dt", long ? "wide" : null, p.label), el("dd", long ? "wide" : null, p.value));
        });
        text.appendChild(dl);
      }
      prac.appendChild(add(row, thumb(x.g), text));
    });
    $("version").textContent = "Version " + VERSION;
    renderInstall(); renderOffline(); renderTheme();
  }

  // ---------------------------------------------------------------- render: everything, and the return moment
  function refresh() {
    games = readGames();
    var before = shownTotal, seen = S.seenStars, map = {}, gained = 0, who = [];
    total = 0;
    games.forEach(function (x) {
      total += x.stars; map[x.id] = x.stars;
      if (seen && x.stars > (seen[x.id] || 0)) { gained += x.stars - (seen[x.id] || 0); who.push(x.id); }
    });
    var seenTotal = 0; if (seen) GAMES.forEach(function (g) { seenTotal += seen[g.id] || 0; });
    var changed = !seen || GAMES.some(function (g) { return (seen[g.id] || 0) !== map[g.id]; });
    S.seenStars = map;
    if (changed && (seen || total > 0)) save();
    if (gained > 0) wonThisVisit += gained;
    renderPlayer(); renderStars(); renderHero(); renderTiles(); renderToday(); renderGreeting(); renderInstall(); renderNet();
    if (view === "records") renderRecords();
    if (view === "grown-ups") renderGrown();
    if (gained > 0) celebrate(gained, who, before === null ? seenTotal : before);
    else if (!counting) setTotal(total);
  }
  var countRaf = 0, counting = false;
  function celebrate(gained, who, from) {
    $("say").textContent = "You won " + gained + " more " + (gained === 1 ? "star" : "stars") + ". " + plural(total, "star") + " in total.";
    var was = rankOf(Math.max(0, total - gained)).name, is = rankOf(total).name;
    if (was !== is) toast("New rank: " + is + "!", { star: true });
    if (reduce.matches) { setTotal(total); return; }
    W.cancelAnimationFrame(countRaf);
    var t0 = 0, to = total; from = Math.min(from, to);
    setTotal(from); counting = true;
    W.setTimeout(function () { // let the page settle first, so the moment is seen
      chip.classList.remove("bump"); void chip.offsetWidth; chip.classList.add("bump");
      var plus = el("span", "plus", "+" + gained); plus.setAttribute("aria-hidden", "true"); chip.appendChild(plus);
      W.setTimeout(function () { if (plus.parentNode) plus.parentNode.removeChild(plus); }, 950);
      who.forEach(function (id) { var t = D.querySelector('.tile[data-game="' + id + '"]'); if (t) { t.classList.remove("pulse"); void t.offsetWidth; t.classList.add("pulse"); } });
      var step = function (now) {
        if (!t0) t0 = now;
        var k = Math.min(1, (now - t0) / 600), e = 1 - Math.pow(1 - k, 3);
        setTotal(Math.round(from + (to - from) * e));
        if (k < 1) countRaf = W.requestAnimationFrame(step);
      };
      countRaf = W.requestAnimationFrame(step);
      W.setTimeout(function () { counting = false; W.cancelAnimationFrame(countRaf); setTotal(total); }, 900); // a hidden tab pauses frames; never leave a wrong number
    }, root.classList.contains("no-launch") ? 350 : 900);
  }

  // ---------------------------------------------------------------- routing
  var VIEWS = { games: ["v-games", "h-games", "Classmate"], records: ["v-records", "h-records", "Records · Classmate"], "grown-ups": ["v-grown-ups", "h-grown", "Grown-ups · Classmate"] };
  var view = "games";
  function route(moveFocus) {
    var id = (W.location.hash || "").slice(1); if (!VIEWS[id]) id = "games";
    view = id;
    Object.keys(VIEWS).forEach(function (k) { $(VIEWS[k][0]).hidden = k !== id; });
    nav.setAttribute("data-view", id);
    Array.prototype.forEach.call(nav.querySelectorAll(".tab"), function (a) { if (a.getAttribute("data-tab") === id) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current"); });
    D.title = VIEWS[id][2];
    if (id === "records") renderRecords();
    if (id === "grown-ups") renderGrown();
    if (moveFocus) { W.scrollTo(0, 0); $(VIEWS[id][1]).focus({ preventScroll: true }); }
  }
  W.addEventListener("hashchange", function () { root.classList.remove("first-paint"); route(true); });
  $("skip").addEventListener("click", function (ev) {
    if (view === "games") { ev.preventDefault(); $("h-games").focus(); }
  });

  // ---------------------------------------------------------------- sheets (native <dialog>: focus trap, Escape and focus return come with it)
  function openSheet(d) {
    if (d.open) return;
    d.classList.remove("closing");
    if (typeof d.showModal === "function") d.showModal(); else d.setAttribute("open", "");
    var h = d.querySelector("h2"); if (h) h.focus({ preventScroll: true });
    d.scrollTop = 0;
  }
  function closeSheet(d, then) {
    if (!d.open || d.classList.contains("closing")) return;
    d.classList.add("closing");
    W.setTimeout(function () {
      d.classList.remove("closing");
      if (typeof d.close === "function") d.close(); else d.removeAttribute("open");
      if (then) then();
    }, reduce.matches ? 0 : 160);
  }
  Array.prototype.forEach.call(D.querySelectorAll("dialog.sheet"), function (d) {
    var shut = function () { if (d.id === "dlgPlayer") skipPlayer(); else closeSheet(d); };
    d.addEventListener("cancel", function (ev) { ev.preventDefault(); shut(); });
    d.addEventListener("click", function (ev) { if (ev.target === d || (ev.target.closest && ev.target.closest("[data-close]"))) shut(); });
  });
  // Radio groups made of buttons: arrow keys move and choose, one tab stop.
  function radios(group, onPick, canClear) {
    var items = function () { return Array.prototype.slice.call(group.querySelectorAll('[role="radio"]')); };
    var pick = function (b, focus) {
      var was = b.getAttribute("aria-checked") === "true";
      items().forEach(function (x) { x.setAttribute("aria-checked", "false"); x.tabIndex = -1; });
      if (!(was && canClear && !focus)) b.setAttribute("aria-checked", "true");
      b.tabIndex = 0; if (focus) b.focus();
      onPick(b.getAttribute("aria-checked") === "true" ? b : null);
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
  var dlgPlayer = $("dlgPlayer"), plName = $("plName"), draft = { avatar: "fox", year: null };
  if (AV) AV.IDS.forEach(function (id) {
    var b = el("button", "face"), a = el("span", "avatar");
    b.type = "button"; b.setAttribute("role", "radio"); b.setAttribute("aria-checked", "false"); b.setAttribute("aria-label", AV.name(id)); b.setAttribute("data-face-set", id);
    setAvatar(a, id); $("plFaces").appendChild(add(b, a));
  });
  var faceGroup = radios($("plFaces"), function (b) { if (b) { draft.avatar = b.getAttribute("data-face-set"); setAvatar($("plBig"), draft.avatar); } });
  var yearGroup = radios($("plYears"), function (b) { draft.year = b ? yearOf(b.getAttribute("data-year-set")) : null; }, true);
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
    plName.value = name;
    setAvatar($("plBig"), draft.avatar);
    faceGroup.set(function (b) { return b.getAttribute("data-face-set") === draft.avatar; });
    yearGroup.set(function (b) { return yearOf(b.getAttribute("data-year-set")) === year && year !== null; });
    if (!S.welcomed) { S.welcomed = true; save(); }
    openSheet(dlgPlayer);
  }
  function skipPlayer() { closeSheet(dlgPlayer); }
  plName.addEventListener("focus", function () { try { plName.select(); } catch (e) {} });
  plName.addEventListener("input", function () {
    var v = plName.value, c;
    try { c = v.replace(/[^\p{L}\p{N} \-]/gu, ""); } catch (e) { c = v.replace(/[^A-Za-z0-9 \-]/g, ""); }
    if (c !== v) plName.value = c;
  });
  $("plForm").addEventListener("submit", function (ev) {
    ev.preventDefault();
    S.player = { name: cleanName(plName.value), year: draft.year, avatar: AV && AV.has(draft.avatar) ? draft.avatar : "fox", made: true };
    S.welcomed = true; save();
    closeSheet(dlgPlayer);
    refresh();
    if (OFF && typeof OFF.persist === "function") { try { Promise.resolve(OFF.persist()).catch(function () {}); } catch (e) {} }
  });
  $("plSkip").addEventListener("click", skipPlayer);
  $("meBtn").addEventListener("click", function () { openPlayer(S.player.made ? "edit" : "welcome"); });
  $("railMe").addEventListener("click", function () { openPlayer(S.player.made ? "edit" : "welcome"); });
  $("editPlayer").addEventListener("click", function () { openPlayer(S.player.made ? "edit" : "welcome"); });
  chip.addEventListener("click", function () { openSheet($("dlgStars")); });
  $("creditsBtn").addEventListener("click", function () { openSheet($("dlgCredits")); });

  // ---------------------------------------------------------------- toasts: one at a time; ones with a button stay until used
  var toastQ = [], toastNow = null, toastsEl = $("toasts");
  function toast(text, opt) { toastQ.push({ text: text, opt: opt || {} }); pump(); }
  function pump() {
    if (toastNow || !toastQ.length || coverUp) return;
    var t = toastQ.shift(), n = el("div", "toast"), gone = false;
    var hide = function () {
      if (gone) return; gone = true; n.classList.add("out");
      W.setTimeout(function () { if (n.parentNode) n.parentNode.removeChild(n); toastNow = null; pump(); }, reduce.matches ? 0 : 170);
    };
    if (t.opt.star) n.appendChild(icon("star", 20, "star"));
    n.appendChild(el("span", null, t.text));
    if (t.opt.action) {
      var b = el("button", "btn", t.opt.action); b.type = "button";
      b.addEventListener("click", function () { hide(); t.opt.run(); });
      n.appendChild(b);
    } else W.setTimeout(hide, 4000);
    toastNow = n; toastsEl.appendChild(n);
  }

  // ---------------------------------------------------------------- appearance
  function applyTheme() {
    var dark = S.theme === "dark" || (S.theme === "auto" && !!darkQuery && darkQuery.matches);
    root.setAttribute("data-theme", dark ? "dark" : "light"); root.setAttribute("data-pref", S.theme);
    Array.prototype.forEach.call(D.querySelectorAll('meta[name="theme-color"]'), function (m) {
      var own = /dark/.test(m.getAttribute("media") || "") ? "#131a33" : "#fffaf0";
      m.setAttribute("content", S.theme === "auto" ? own : dark ? "#131a33" : "#fffaf0");
    });
  }
  var themeGroup = radios($("themeSeg"), function (b) { if (!b) return; S.theme = b.getAttribute("data-theme-set"); save(); applyTheme(); });
  function renderTheme() { themeGroup.set(function (b) { return b.getAttribute("data-theme-set") === S.theme; }); }
  if (darkQuery) { var onScheme = function () { applyTheme(); }; if (darkQuery.addEventListener) darkQuery.addEventListener("change", onScheme); else if (darkQuery.addListener) darkQuery.addListener(onScheme); }

  // ---------------------------------------------------------------- install
  var promptEvent = null, justInstalled = false;
  function isInstalled() { return justInstalled || (W.matchMedia && (W.matchMedia("(display-mode: standalone)").matches || W.matchMedia("(display-mode: window-controls-overlay)").matches)) || W.navigator.standalone === true; }
  function isApple() { var n = W.navigator; return /iPad|iPhone|iPod/.test(n.userAgent || "") || (n.platform === "MacIntel" && n.maxTouchPoints > 1); }
  function renderInstall() {
    var installed = isInstalled(), can = !!promptEvent && !installed;
    $("installCard").hidden = !(can && S.last && Date.now() > S.install.snoozedUntil && S.install.dismissed < 3);
    $("railInstall").hidden = !can;
    $("instBtn").hidden = !can; $("instDone").hidden = !installed;
    $("instSub").textContent = installed || can ? "Opens full screen from the home screen, like any app."
      : isApple() ? "On iPhone or iPad: tap Share, then \"Add to Home Screen\"."
      : "onbeforeinstallprompt" in W ? "Open the browser menu and choose \"Install app\" or \"Add to Home screen\"."
      : "Install is not available in this browser.";
  }
  function askInstall() {
    if (!promptEvent) return;
    var p = promptEvent; promptEvent = null;
    try { p.prompt(); if (p.userChoice && p.userChoice.then) p.userChoice.then(renderInstall, renderInstall); } catch (e) {}
    renderInstall();
  }
  W.addEventListener("beforeinstallprompt", function (ev) { ev.preventDefault(); promptEvent = ev; renderInstall(); });
  W.addEventListener("appinstalled", function () { justInstalled = true; promptEvent = null; renderInstall(); toast("Classmate is installed. Look for the blue C."); });
  ["installNow", "railInstall", "instBtn"].forEach(function (id) { $(id).addEventListener("click", askInstall); });
  $("installLater").addEventListener("click", function () {
    S.install.snoozedUntil = Date.now() + 14 * 86400000; S.install.dismissed++; save(); renderInstall();
    $("h-all").setAttribute("tabindex", "-1"); $("h-all").focus({ preventScroll: true });
  });

  // ---------------------------------------------------------------- saved for offline
  var STATE_WORDS = { saved: "Saved", saving: "Saving…", waiting: "Waiting", failed: "Could not save", none: "Not saved yet" };
  function offSupported() { return !!OFF && OFF.supported !== false && typeof OFF.status === "function"; }
  function applyOffline(list) {
    if (!Array.isArray(list)) return;
    var next = {};
    list.forEach(function (e) {
      if (!isObj(e) || !byId[e.id]) return;
      next[e.id] = { state: STATE_WORDS[e.state] ? e.state : "none", done: whole(e.done), total: whole(e.total), bytes: stamp(e.bytes), held: e.held === true };
    });
    off = next; offKnown = true;
    var saved = GAMES.filter(function (g) { return off[g.id] && off[g.id].state === "saved"; }).length;
    if (saved === GAMES.length && !S.offlineToast) {
      var first = rawSave(KEY) !== null || S.welcomed; // only worth saying to someone who has been here a moment
      S.offlineToast = true; if (first) { save(); toast("All games saved. You can play with no internet."); }
    }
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
    var n = GAMES.length, saved = 0, part = 0, saving = false, failed = false, held = false;
    GAMES.forEach(function (g) {
      var o = off[g.id] || { state: "none", done: 0, total: 0, bytes: 0, held: false }, li = el("li"), right = el("span", "state " + o.state), words = STATE_WORDS[o.state];
      if (o.state === "saved") { saved++; right.appendChild(icon("tick", 16)); }
      if (o.state === "saving") { saving = true; if (o.total) { part += o.done / o.total; words = "Saving… " + Math.round((100 * o.done) / o.total) + "%"; } }
      if (o.state === "failed") failed = true;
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
    bar.hidden = !saving;
    if (saving) { sum.textContent = "Saving games… " + saved + " of " + n; setBar(bar, (100 * (saved + part)) / n); sub.textContent = "Keep this page open until it has finished."; }
    else if (saved === n) { sum.className = "off-sum done"; add(sum, icon("tick", 20), el("span", null, "All " + n + " games saved")); sub.textContent = "Classmate works with no internet."; }
    else {
      sum.textContent = saved + " of " + n + " games saved";
      sub.textContent = held ? "Saving is paused to go easy on mobile data." : failed ? "Some games could not be saved. Check the internet, then try again." : "Games save by themselves when the internet is on.";
      if (held && typeof OFF.start === "function") {
        var go = el("button", "retry", "Save games now"); go.type = "button";
        go.addEventListener("click", function () { try { Promise.resolve(OFF.start()).then(pullOffline, pullOffline); } catch (e) {} });
        sum.appendChild(go); sum.className = "off-sum split";
      }
    }
    rail.hidden = !(saving || saved === n);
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
  var cover = $("cover"), goTimer = 0, slowTimer = 0;
  watchArt($("coverArt"), cover);
  function noteOpen(id) {
    var now = Date.now(), today = dayKey(new Date());
    S.last = { id: id, at: now }; S.opened[id] = now;
    if (!S.log.some(function (x) { return x.d === today && x.g === id; })) S.log.push({ d: today, g: id });
    S.log = S.log.slice(-120);
    save();
    try { sessionStorage.setItem("classmate.via", "1"); } catch (e) {}
  }
  function openGame(g, from) {
    if (coverUp) return;
    coverUp = true;
    noteOpen(g.id);
    var r = from.getBoundingClientRect(), vw = W.innerWidth, vh = W.innerHeight, art = $("coverArt"), src = "home/art/" + g.id + ".jpg";
    cover.style.setProperty("--cover", g.cover);
    cover.classList.remove("no-art");
    if (art.getAttribute("src") !== src) art.src = src;
    $("coverName").textContent = g.name; $("coverMsg").textContent = "Loading…";
    cover.setAttribute("aria-label", "Loading " + g.name);
    cover.style.transition = "none";
    cover.style.clipPath = "inset(" + Math.max(0, r.top) + "px " + Math.max(0, vw - r.right) + "px " + Math.max(0, vh - r.bottom) + "px " + Math.max(0, r.left) + "px round 20px)";
    cover.hidden = false;
    void cover.offsetWidth;
    cover.style.transition = "";
    cover.style.clipPath = "inset(0px round 0px)";
    var href = from.href || g.href;
    goTimer = W.setTimeout(function () { W.location.href = href; }, reduce.matches ? 150 : 420);
    slowTimer = W.setTimeout(function () { $("coverMsg").textContent = "Still loading… this one is big the first time."; }, 6000);
  }
  function hideCover() {
    W.clearTimeout(goTimer); W.clearTimeout(slowTimer);
    coverUp = false; cover.hidden = true; cover.style.clipPath = "";
    pump();
  }
  D.addEventListener("click", function (ev) {
    var a = ev.target.closest ? ev.target.closest("a[data-game]") : null;
    if (!a || ev.defaultPrevented || ev.button || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return;
    var g = byId[a.getAttribute("data-game")]; if (!g) return;
    ev.preventDefault(); openGame(g, a);
  });

  // ---------------------------------------------------------------- clear everything (hold for two seconds)
  var dlgClear = $("dlgClear"), holdBtn = $("clHold"), holdTimer = 0;
  $("clearBtn").addEventListener("click", function () { openSheet(dlgClear); $("clKeep").focus(); });
  function holdStart() { if (holdTimer) return; holdBtn.classList.add("holding"); holdTimer = W.setTimeout(clearEverything, 2000); }
  function holdEnd() { W.clearTimeout(holdTimer); holdTimer = 0; holdBtn.classList.remove("holding"); }
  holdBtn.addEventListener("pointerdown", function (ev) { if (ev.button) return; try { holdBtn.setPointerCapture(ev.pointerId); } catch (e) {} holdStart(); });
  ["pointerup", "pointercancel", "lostpointercapture", "blur"].forEach(function (t) { holdBtn.addEventListener(t, holdEnd); });
  holdBtn.addEventListener("keydown", function (ev) { if (ev.key !== "Enter" && ev.key !== " ") return; ev.preventDefault(); if (!ev.repeat) holdStart(); });
  holdBtn.addEventListener("keyup", function (ev) { if (ev.key === "Enter" || ev.key === " ") holdEnd(); });
  holdBtn.addEventListener("contextmenu", function (ev) { ev.preventDefault(); });
  holdBtn.addEventListener("click", function (ev) { ev.preventDefault(); });
  function clearEverything() {
    holdEnd();
    CLEAR_KEYS.forEach(function (k) { try { localStorage.removeItem(k); } catch (e) {} });
    try { sessionStorage.removeItem("classmate.via"); } catch (e) {}
    try { if (W.indexedDB) W.indexedDB.deleteDatabase("wildtrack"); } catch (e) {}
    S = fresh(); S.welcomed = true; // first-run state, kept in memory only: nothing is written back until the next action
    wonThisVisit = 0; shownTotal = null; recOpen = {};
    applyTheme();
    closeSheet(dlgClear, function () {
      if (W.location.hash && W.location.hash !== "#games") W.location.hash = "#games"; else route(true);
      refresh();
      toast("Everything has been cleared.");
    });
  }

  // ---------------------------------------------------------------- start
  Array.prototype.forEach.call(D.querySelectorAll(".tile"), function (a) { watchArt(a.querySelector("img"), a); });
  watchArt($("heroArt"), $("hero"));
  applyTheme();
  if (!root.classList.contains("no-launch")) { root.classList.add("first-paint"); W.setTimeout(function () { root.classList.remove("first-paint"); }, 2200); }
  route(false);
  refresh();
  pullOffline();
  if (!S.welcomed && !S.player.made) W.setTimeout(function () { if (!coverUp && !D.querySelector("dialog[open]")) openPlayer("welcome"); }, root.classList.contains("no-launch") ? 500 : 1150);

  // Back from a game (including the page cache), another window, or the app coming to the front: read everything again.
  W.addEventListener("pageshow", function (ev) { hideCover(); if (ev.persisted) root.classList.add("no-launch"); S = keepSession(loadState()); refresh(); pullOffline(); });
  D.addEventListener("visibilitychange", function () { if (D.visibilityState === "visible") { refresh(); pullOffline(); } });
  W.addEventListener("storage", function (ev) { if (ev.key === null || ev.key === KEY) { S = keepSession(loadState()); applyTheme(); } refresh(); });
  // After "Clear everything" nothing is on disk yet; do not let a reload of state bring the welcome sheet back mid-visit.
  function keepSession(next) { if (S.welcomed) next.welcomed = true; if (!next.seenStars && S.seenStars) next.seenStars = S.seenStars; return next; }
})();
