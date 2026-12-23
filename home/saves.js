/* Classmate: read-only summaries of each game's save, for the home screen, Records and Grown-ups views.
   Each reader takes the PARSED save (or null / anything) and returns
   { played, stars, starsMax, headline, lastPlayed, records:[{label,value}], practised:[{label,value}], name, year }.
   Readers never write, never throw, and every string they return is plain text: the caller must still set it
   with textContent (or escape it) because names, captions and question text come from storage.
   Works as a plain <script> (window.ClassmateSaves) and in Node (module.exports). ES5 style, no dependencies. */
(function (root) {
  "use strict";
  var isObj = function (x) { return x !== null && typeof x === "object" && !Array.isArray(x); };
  var obj = function (x) { return isObj(x) ? x : {}; };
  var arr = function (x) { return Array.isArray(x) ? x : []; };
  var num = function (x) { return typeof x === "number" && isFinite(x) ? x : null; };
  var pos = function (x) { var n = num(x); return n !== null && n > 0 ? n : null; };
  var int = function (x) { var n = pos(x); return n === null ? 0 : Math.min(1e6, Math.floor(n)); };
  var text = function (x, max) { return typeof x === "string" ? x.replace(/[\u0000-\u001f]/g, "").trim().slice(0, max || 40) : ""; };
  var yearOf = function (x) { var n = Number(x); return x !== null && x !== "" && n === Math.floor(n) && n >= 3 && n <= 6 ? n : null; };
  var plural = function (n, one, many) { return n + " " + (n === 1 ? one : many || one + "s"); };
  var commas = function (n) { return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ","); };
  var keys = function (o) { try { return Object.keys(obj(o)); } catch (e) { return []; } };
  // A time in ms since 1970, only if it is a believable date (2020 to one day ahead of now).
  var iso = function (ms) { var n = num(ms); if (n === null || n < 1577836800000 || n > Date.now() + 86400000) return null; try { return new Date(n).toISOString(); } catch (e) { return null; } };
  // "YYYY-MM-DD" (a local calendar day): noon local time, so the day never slips when shown.
  var isoDay = function (s) {
    var m = typeof s === "string" && /^(\d{4})-(\d{2})-(\d{2})/.exec(s); if (!m) return null;
    var d = new Date(+m[1], +m[2] - 1, +m[3], 12); return isNaN(d) ? null : iso(d.getTime());
  };
  var later = function (a, b) { return !a ? b : !b ? a : a > b ? a : b; };
  var blank = function () { return { played: false, stars: 0, starsMax: null, headline: "Not played yet", lastPlayed: null, records: [], practised: [], name: "", year: null }; };
  var guard = function (fn) { return function (save, extra) { try { return fn(save, extra); } catch (e) { return blank(); } }; };
  // Parse a raw localStorage string. Null for nothing, a corrupt string or anything that is not an object.
  function parse(raw) { if (typeof raw !== "string" || !raw) return null; try { var v = JSON.parse(raw); return isObj(v) ? v : null; } catch (e) { return null; } }

  // ---------------------------------------------------------------- Cube Cracker ("cubecracker.v1")
  // Stars: real, 0 to 3 per puzzle, stored per puzzle (and worked out again by the game from the bests). 21 puzzles = 63.
  // "first" (the welcome cube), "fix" and the Daily are not on the shelf and do not count, as in the game's totalStars().
  var CUBE = [["warm", "2 5 10 warm-up"], ["t3", "3 times table"], ["t4", "4 times table"], ["t8", "8 times table"], ["mix348", "3 4 8 mix"], ["t6", "6 times table"], ["t7", "7 times table"], ["t9", "9 times table"], ["t11", "11 times table"], ["t12", "12 times table"], ["all", "All the tables"], ["check", "Tables Check"], ["square", "Square numbers"], ["cube", "Cube numbers"], ["prime20", "Primes to 20"], ["prime100", "Primes to 100"], ["factor", "Factor pairs"], ["tens", "10 100 1000"], ["order", "BODMAS"], ["hcflcm", "HCF and LCM"], ["mean", "Find the mean"]];
  function cubeTime(ms) { // cut to hundredths, like the game's timer: 12340 -> "12.34", 62340 -> "1:02.34"
    var h = Math.floor(ms / 10), s = Math.floor(h / 100), two = function (n) { return (n < 10 ? "0" : "") + n; };
    return s < 60 ? s + "." + two(h % 100) : Math.floor(s / 60) + ":" + two(s % 60) + "." + two(h % 100);
  }
  var cubeCracker = guard(function (save) {
    var out = blank(), d = obj(save), puzzles = obj(d.puzzles), prof = obj(d.profile), daily = obj(d.daily), facts = obj(d.facts);
    var solves = 0, cracked = 0, fastest = null, last = null;
    out.starsMax = CUBE.length * 3;
    out.name = text(prof.name, 12); out.year = yearOf(prof.year);
    CUBE.forEach(function (row) {
      var p = obj(puzzles[row[0]]), best = pos(p.best), score = num(p.bestScore), stars = Math.min(3, int(p.stars));
      out.stars += stars; solves += int(p.count);
      arr(p.solves).concat(arr(p.checks)).forEach(function (s) { last = later(last, isoDay(obj(s).date)); });
      if (row[0] === "check") { if (score !== null && score >= 0) { if (score >= 15) cracked++; out.records.push({ label: row[1], value: Math.floor(score) + " out of 25" }); } return; }
      if (best === null) return;
      cracked++;
      if (fastest === null || best < fastest) fastest = best;
      out.records.push({ label: row[1], value: cubeTime(best) + (p.crown === true ? " (crown)" : "") });
      if (pos(p.bestAo5)) out.records.push({ label: row[1] + ", average of 5", value: cubeTime(p.bestAo5) });
    });
    var first = obj(puzzles.first);
    solves += int(first.count);
    arr(first.solves).forEach(function (s) { last = later(last, isoDay(obj(s).date)); });
    last = later(last, isoDay(daily.date));
    var answers = 0, wrong = 0, seen = 0, tricky = [];
    keys(facts).forEach(function (k) {
      var f = obj(facts[k]), n = int(f.n); if (!n) return;
      seen++; answers += n; wrong += Math.min(n, int(f.wrong)); last = later(last, iso(f.lastSeen));
      if (pos(f.miss) && /^\d{1,2}x\d{1,2}$/.test(k)) tricky.push({ k: k.replace("x", " × "), miss: f.miss });
    });
    if (int(daily.bestStreak)) out.records.push({ label: "Best Daily streak", value: plural(int(daily.bestStreak), "day") });
    if (pos(daily.ms) && isoDay(daily.date)) out.records.push({ label: "Latest Daily time", value: cubeTime(daily.ms) });
    out.played = solves > 0 || answers > 0 || !!isoDay(daily.date);
    out.lastPlayed = last;
    if (out.played) out.headline = fastest !== null ? "Best " + cubeTime(fastest) : cracked ? plural(cracked, "cube") + " cracked" : pos(first.best) ? "First cube " + cubeTime(first.best) : "Just started";
    if (out.played) {
      out.practised.push({ label: "Cubes cracked", value: cracked + " of " + CUBE.length });
      out.practised.push({ label: "Solves finished", value: String(solves) });
      if (answers) {
        out.practised.push({ label: "Questions answered", value: commas(answers) });
        out.practised.push({ label: "Answered right", value: Math.round((100 * (answers - wrong)) / answers) + "%" });
        out.practised.push({ label: "Different facts met", value: String(seen) });
      }
      tricky.sort(function (a, b) { return b.miss - a.miss; });
      if (tricky.length) out.practised.push({ label: "Facts to practise", value: tricky.slice(0, 5).map(function (t) { return t.k; }).join(", ") });
    }
    return out;
  });

  // ---------------------------------------------------------------- Pin Drop ("pindrop.v1")
  // Stars: real, 0 to 3 per flight pack (best ever), stored in packs[id].stars. 8 packs = 24.
  // Dates: only whole days (streak.last, daily.day). There is no time of day and no per-flight date.
  var PINS = [["uk", "United Kingdom"], ["world", "Continents and oceans"], ["europe", "Europe"], ["peaks", "Rivers and mountains"], ["fire", "Volcanoes and earthquakes"], ["americas", "North and South America"], ["lines", "Lines on the globe"], ["wonders", "World cities and wonders"]];
  var pinDrop = guard(function (save) {
    var out = blank(), d = obj(save), packs = obj(d.packs), places = obj(d.places), streak = obj(d.streak), flights = 0, flown = 0;
    out.starsMax = PINS.length * 3;
    out.name = text(d.name, 12); out.year = yearOf(d.year);
    PINS.forEach(function (row) {
      var p = obj(packs[row[0]]), best = num(p.best);
      out.stars += Math.min(3, int(p.stars)); flights += int(p.plays);
      if (best !== null && best >= 0) { flown++; out.records.push({ label: row[1], value: commas(best) + " km out over 5 pins" }); }
    });
    var pinned = 0, bull = 0;
    keys(places).forEach(function (k) { var km = num(places[k]); if (km === null || km < 0) return; pinned++; if (km < 1) bull++; });
    // The game shows the streak as 0 once a day has been missed; n is the length it reached, so it is shown as "longest recent".
    out.lastPlayed = isoDay(streak.last);
    out.played = flights > 0 || pinned > 0;
    if (out.played) {
      out.headline = pinned ? plural(pinned, "place") + " pinned" : plural(flights, "flight") + " flown";
      if (bull) out.records.push({ label: "Bullseyes", value: String(bull) });
      out.practised.push({ label: "Flights flown", value: String(flights) });
      out.practised.push({ label: "Flight packs tried", value: flown + " of " + PINS.length });
      out.practised.push({ label: "Places pinned", value: pinned + " of 144" });
      if (int(streak.n) && out.lastPlayed) out.practised.push({ label: "Days in a row (last run)", value: String(int(streak.n)) });
    }
    return out;
  });

  // ---------------------------------------------------------------- Wild Track ("wildtrack.v1")
  // Stars: real. 0 to 3 per animal (36 animals) plus 0 to 3 per food chain (6 habitats) = 126, as in the game's totalStars().
  // Dates: NONE are stored. lastPlayed is always null; the app should keep its own "last opened" time.
  var WILD = { red_deer_stag: "Red deer stag", deer_doe: "Roe deer", red_fox: "Red fox", wolf: "Grey wolf", owl: "Eagle owl", brown_bear: "Brown bear", frog_static: "Common frog", dragonfly: "Hawker dragonfly", dragonfly_red: "Common darter", butterfly: "Large white butterfly", lion: "Lion", elephant: "African elephant", giraffe: "Giraffe", zebra: "Plains zebra", crocodile: "Nile crocodile", clownfish: "Clownfish", blue_tang: "Blue tang", lionfish: "Lionfish", shark: "Great white shark", manta_ray: "Manta ray", sea_turtle: "Green turtle", octopus: "Common octopus", crab_animated: "Shore crab", jellyfish: "Jellyfish", starfish: "Starfish", dolphin: "Bottlenose dolphin", whale: "Humpback whale", orca: "Orca", tiger: "Tiger", panda: "Giant panda", frog: "Red-eyed tree frog", gecko: "Day gecko", penguin: "Emperor penguin", polar_bear: "Polar bear", sea_lion: "Fur seal", seagull: "Gull" };
  var HABS = [["woodland", "Woodland"], ["pond", "Pond and meadow"], ["savannah", "Savannah"], ["reef", "Coral sea"], ["rainforest", "Jungle"], ["polar", "Polar ice"]];
  var wildTrack = guard(function (save) {
    var out = blank(), d = obj(save), animals = obj(d.animals), chains = obj(d.chains), found = [], seen = 0, sum = 0;
    out.starsMax = (Object.keys(WILD).length + HABS.length) * 3;
    out.name = text(d.name, 12); out.year = yearOf(d.year);
    Object.keys(WILD).forEach(function (id) {
      var a = obj(animals[id]), best = pos(a.best); seen += int(a.seen);
      if (best === null) return;
      best = Math.min(100, Math.round(best)); sum += best;
      out.stars += Math.min(3, int(a.stars)); found.push({ name: WILD[id], best: best });
    });
    var chainsDone = 0;
    HABS.forEach(function (h) {
      var c = obj(chains[h[0]]), t = pos(c.best); if (t === null) return;
      chainsDone++; out.stars += Math.min(3, int(c.stars));
      out.records.push({ label: h[1] + " food chain", value: (Math.round(t * 10) / 10) + " seconds" });
    });
    found.sort(function (a, b) { return b.best - a.best; });
    found.slice(0, 5).reverse().forEach(function (f) { out.records.unshift({ label: f.name + " photograph", value: f.best + " out of 100" }); });
    var photos = Math.max(int(d.played), seen);
    out.played = photos > 0 || found.length > 0 || chainsDone > 0;
    if (out.played) {
      out.headline = found.length ? plural(found.length, "animal") + " found" : "Just started";
      out.practised.push({ label: "Animals found", value: found.length + " of " + Object.keys(WILD).length });
      out.practised.push({ label: "Photographs taken", value: String(photos) });
      if (found.length) out.practised.push({ label: "Average best photograph", value: Math.round(sum / found.length) + " out of 100" });
      out.practised.push({ label: "Food chains built", value: chainsDone + " of " + HABS.length });
    }
    return out;
  });

  // ---------------------------------------------------------------- Added Time ("wingrun.v1")
  // The save's "stars" field is NOT stars: it is the number of answers got right, ever. The stars the game shows
  // (league points plus cup ties, 303 at most) are worked out from a targets table in added-time/js/goals.js and are
  // not stored. So: stars comes from an optional second argument, the small note the game can leave for the app
  // ({ stars, max }); without it stars is 0, starsMax is null and the honest measure is "sums right".
  var AT_TOPIC = { subtract: "Column subtraction", pass: "Number lines", round: "Rounding", bonds: "Number bonds", frac: "Fractions", place: "Place value", prime: "Primes, squares and factors", percent: "Percentages", rules: "Order and algebra" };
  var AT_MODE = [["endless", "Endless run", "score"], ["sprint", "Race", "time"], ["shoot", "Shooting", "score"], ["defend", "Beat the Defender", "score"], ["pass", "Through Ball", "score"]];
  function atPack(id) { // "round" -> Year 3 Rounding; "y4-times7" -> Year 4, 7 times table; "threes" is the old name of times3
    var m = /^(?:y([3-6])-)?([a-z]+?)(\d{1,2})?$/.exec(id); if (!m) return null;
    var year = m[1] ? +m[1] : 3, topic = m[2] === "times" && m[3] ? m[3] + " times table" : m[2] === "threes" ? "3 times table" : !m[3] && AT_TOPIC[m[2]];
    return topic ? { year: year, label: "Year " + year + " " + topic } : null;
  }
  function atClock(sec) { var t = Math.round(sec * 10), m = Math.floor(t / 600), s = Math.floor((t % 600) / 10); return m + ":" + (s < 10 ? "0" : "") + s + "." + (t % 10); }
  var addedTime = guard(function (save, note) {
    var out = blank(), d = obj(save), packs = obj(d.packs), player = obj(d.player), n = obj(note);
    var matches = 0, topics = 0, last = null, missed = [], top = null;
    out.name = text(player.name || d.name, 10); out.year = yearOf(d.year);
    keys(packs).forEach(function (id) {
      var info = atPack(id), p = obj(packs[id]), touched = false; if (!info) return;
      AT_MODE.forEach(function (mode) {
        var r = obj(p[mode[0]]), hist = arr(r.hist), best = num(r.best);
        hist.forEach(function (h) { last = later(last, iso(obj(h).when)); });
        matches += hist.length; // (only the last five goes of each are kept, so this is "at least")
        var has = mode[2] === "time" ? best !== null && best > 0 : (best !== null && best > 0) || hist.length > 0;
        if (!has) return;
        touched = true;
        if (mode[2] === "time") out.records.push({ label: info.label + ", " + mode[1], value: atClock(best) });
        else { out.records.push({ label: info.label + ", " + mode[1], value: commas(best) + " points" }); if (top === null || best > top) top = best; }
      });
      if (touched) topics++;
      arr(p.missed).forEach(function (m) { var t = text(obj(m).text, 40); if (t && missed.length < 8 && missed.indexOf(t) < 0) missed.push(t); });
    });
    var right = int(d.stars);
    out.played = right > 0 || matches > 0 || out.records.length > 0;
    out.lastPlayed = last;
    if (num(n.stars) !== null && n.stars >= 0) { out.stars = Math.floor(n.stars); out.starsMax = pos(n.max) ? Math.floor(n.max) : 303; }
    if (out.played) {
      out.headline = right ? plural(right, "sum") + " right" : top ? "Best " + commas(top) + " points" : "Just started";
      out.practised.push({ label: "Sums answered right", value: commas(right) });
      out.practised.push({ label: "Topics played", value: String(topics) });
      if (matches) out.practised.push({ label: "Recent matches kept", value: String(matches) });
      if (missed.length) out.practised.push({ label: "Sums to practise", value: missed.join("; ") });
    }
    return out;
  });

  var NOTE_AT = "classmate.note.added-time"; // written by Added Time itself: { stars, max, at }
  var GAMES = [
    { id: "added-time", name: "Added Time", subject: "Maths", tagline: "Football maths", href: "added-time/", key: "wingrun.v1", cover: "#050816", accent: "#d8ff3e", read: addedTime },
    { id: "wild-track", name: "Wild Track", subject: "Science", tagline: "Wildlife science", href: "wild-track/", key: "wildtrack.v1", cover: "#14261b", accent: "#e5a93b", read: wildTrack },
    { id: "pin-drop", name: "Pin Drop", subject: "Geography", tagline: "World geography", href: "pin-drop/", key: "pindrop.v1", cover: "#0b2a5e", accent: "#ff7a3d", read: pinDrop },
    { id: "cube-cracker", name: "Cube Cracker", subject: "Maths", tagline: "Times tables", href: "cube-cracker/", key: "cubecracker.v1", cover: "#061013", accent: "#ffa51f", read: cubeCracker },
  ];
  // Read one key without ever throwing (storage can be blocked): the parsed object or null.
  function load(key) { try { return parse(root.localStorage.getItem(key)); } catch (e) { return null; } }
  function find(id) { for (var i = 0; i < GAMES.length; i++) if (GAMES[i].id === id) return GAMES[i]; return null; }
  // read("pin-drop") -> the result for that game, straight from this device's storage. Never throws; an unknown id gives the "Not played yet" result.
  function read(id) {
    var out, g = find(id);
    try { out = g ? g.read(load(g.key), g.id === "added-time" ? load(NOTE_AT) : undefined) : blank(); } catch (e) { out = blank(); }
    out.id = g ? g.id : String(id);
    return out;
  }
  function readAll() { return GAMES.map(function (g) { return read(g.id); }); }

  var api = {
    GAMES: GAMES, read: read, readAll: readAll,
    parse: parse, load: load, games: GAMES, NOTE_AT: NOTE_AT,
    addedTime: addedTime, wildTrack: wildTrack, pinDrop: pinDrop, cubeCracker: cubeCracker,
  };
  if (typeof module === "object" && module.exports) module.exports = api; else root.ClassmateSaves = api;
})(typeof self !== "undefined" ? self : this);
