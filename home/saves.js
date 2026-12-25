/* Classmate: read-only summaries of each game's save, for the home screen, Records and Grown-ups views.
   Each reader takes the PARSED save (or null / anything) and returns
   { played, opened, stars, starsMax, headline, lastPlayed, records, practised:[{label,value}], name, year, today, progress, streak }
   where a record is { label, value, num, unit, crown, detail, lower }: value is the whole thing in words ("3.65 seconds"),
   num and unit are its two halves for display, detail is a second line for the label, crown marks a Cube Cracker crown
   time and lower says a smaller number is better.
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
  var blank = function () { return { played: false, opened: false, stars: 0, starsMax: null, headline: "Not played yet", lastPlayed: null, records: [], practised: [], name: "", year: null, today: null, progress: null, streak: 0 }; };
  var rec = function (label, n, unit, more) {
    var m = more || {};
    return { label: label, value: n + (unit ? " " + unit : ""), num: String(n), unit: unit || "", crown: m.crown === true, detail: m.detail || "", lower: m.lower === true };
  };
  var two = function (n) { return (n < 10 ? "0" : "") + n; };
  var dayKey = function (d) { return d.getFullYear() + "-" + two(d.getMonth() + 1) + "-" + two(d.getDate()); };
  var todayKey = function () { return dayKey(new Date()); };
  var yesterdayKey = function () { var d = new Date(); d.setDate(d.getDate() - 1); return dayKey(d); };
  var guard = function (fn) { return function (save, extra) { try { return fn(save, extra); } catch (e) { return blank(); } }; };
  // Parse a raw localStorage string. Null for nothing, a corrupt string or anything that is not an object.
  function parse(raw) { if (typeof raw !== "string" || !raw) return null; try { var v = JSON.parse(raw); return isObj(v) ? v : null; } catch (e) { return null; } }

  // ---------------------------------------------------------------- Cube Cracker ("cubecracker.v1")
  // Stars: real, 0 to 3 per puzzle, stored per puzzle (and worked out again by the game from the bests). 24 puzzles = 72, and the welcome
  // cube ("first") is worth 1 more. "fix" and the Daily do not count, as in the game's totalStars().
  var CUBE = [["warm", "2, 5 and 10 warm-up"], ["t3", "3 times table"], ["t4", "4 times table"], ["t8", "8 times table"], ["mix348", "3, 4 and 8 mix"], ["t6", "6 times table"], ["t7", "7 times table"], ["t9", "9 times table"], ["t11", "11 times table"], ["t12", "12 times table"], ["all", "All the tables"], ["check", "Tables Check"], ["square", "Square numbers"], ["cube", "Cube numbers"], ["prime20", "Primes to 20"], ["prime100", "Primes to 100"], ["factor", "Factor pairs"], ["tens", "10, 100 and 1,000"], ["order", "BODMAS"], ["hcflcm", "HCF and LCM"], ["percent", "Percentages"], ["fracof", "Fractions of an amount"], ["algebra", "Find n"], ["mean", "Find the mean"]];
  function cubeTime(ms) { // cut to hundredths, like the game's timer: 12340 -> "12.34", 62340 -> "1:02.34"
    var h = Math.floor(ms / 10), s = Math.floor(h / 100);
    return s < 60 ? s + "." + two(h % 100) : Math.floor(s / 60) + ":" + two(s % 60) + "." + two(h % 100);
  }
  var cubeRec = function (label, ms, more) { var m = more || {}; m.lower = true; return rec(label, cubeTime(ms), ms < 60000 ? "seconds" : "minutes", m); };
  var cubeCracker = guard(function (save) {
    var out = blank(), d = obj(save), puzzles = obj(d.puzzles), prof = obj(d.profile), daily = obj(d.daily), facts = obj(d.facts);
    var solves = 0, cracked = 0, fastest = null, last = null;
    out.starsMax = CUBE.length * 3 + 1;
    out.name = text(prof.name, 12); out.year = yearOf(prof.year);
    CUBE.forEach(function (row) {
      var p = obj(puzzles[row[0]]), best = pos(p.best), score = num(p.bestScore), stars = Math.min(3, int(p.stars));
      out.stars += stars; solves += int(p.count);
      arr(p.solves).concat(arr(p.checks)).forEach(function (s) { last = later(last, isoDay(obj(s).date)); });
      if (row[0] === "check") { if (score !== null && score >= 0) { if (score >= 15) cracked++; out.records.push(rec(row[1], Math.floor(score), "out of 25")); } return; }
      if (best === null) return;
      cracked++;
      if (fastest === null || best < fastest) fastest = best;
      out.records.push(cubeRec(row[1], best, { crown: p.crown === true }));
      if (pos(p.bestAo5)) out.records.push(cubeRec(row[1], p.bestAo5, { detail: "Average of 5" }));
    });
    var first = obj(puzzles.first);
    solves += int(first.count); if (pos(first.best)) out.stars += 1;
    arr(first.solves).forEach(function (s) { last = later(last, isoDay(obj(s).date)); });
    last = later(last, isoDay(daily.date));
    var answers = 0, wrong = 0, seen = 0, tricky = [], topics = {};
    keys(facts).forEach(function (k) {
      var f = obj(facts[k]), n = int(f.n); if (!n) return;
      seen++; answers += n; wrong += Math.min(n, int(f.wrong)); last = later(last, iso(f.lastSeen));
      if (pos(f.miss) && /^\d{1,2}x\d{1,2}$/.test(k)) tricky.push({ k: k.replace("x", " × "), miss: f.miss });
      var topic = k.indexOf(":") > 0 && CUBE_TOPICS[k.split(":")[0]];
      if (topic && int(f.wrong)) { topics[topic] = topics[topic] || { t: topic, n: 0, wrong: 0 }; topics[topic].n += n; topics[topic].wrong += Math.min(n, int(f.wrong)); }
    });
    // The welcome cube is not on the shelf, but it is a real solve the game celebrated, so it is a record.
    if (pos(first.best)) out.records.push(cubeRec("First cube", first.best));
    if (int(daily.bestStreak)) out.records.push(rec("Best daily streak", int(daily.bestStreak), int(daily.bestStreak) === 1 ? "day" : "days"));
    if (pos(daily.ms) && isoDay(daily.date)) out.records.push(cubeRec("Latest Daily Scramble", daily.ms));
    // Today and the streak, by the game's own rule (dailyStatus in cube-cracker/js/store.js): done today means started
    // today with a time; the streak is alive if the last finished Daily was today or yesterday.
    var day = todayKey(), doneDay = typeof daily.done === "string" ? daily.done.slice(0, 10) : !("done" in daily) && typeof daily.date === "string" ? daily.date.slice(0, 10) : "";
    out.today = { name: "Daily Scramble", done: daily.date === day && pos(daily.ms) !== null };
    out.streak = doneDay === day || doneDay === yesterdayKey() ? Math.max(1, int(daily.streak)) : 0;
    out.progress = { n: cracked, total: CUBE.length, words: cracked + " of " + CUBE.length + " cubes cracked" };
    out.played = solves > 0 || answers > 0 || !!isoDay(daily.date) || pos(first.best) !== null;
    out.lastPlayed = last;
    if (out.played) out.headline = fastest !== null ? "Best " + cubeTime(fastest) : cracked ? plural(cracked, "cube") + " cracked" : pos(first.best) ? "First cube " + cubeTime(first.best) : "Just started";
    if (out.played) {
      out.practised.push({ label: "Cubes cracked", value: cracked + " of " + CUBE.length });
      out.practised.push({ label: "Times a cube was solved", value: String(solves) });
      if (answers) {
        out.practised.push({ label: "Questions answered", value: commas(answers) });
        out.practised.push({ label: "Answered right", value: Math.round((100 * (answers - wrong)) / answers) + "%" });
        out.practised.push({ label: "Number facts seen", value: String(seen) });
      }
      tricky.sort(function (a, b) { return b.miss - a.miss; });
      if (tricky.length) out.practised.push({ label: "Facts to practise", value: tricky.slice(0, 5).map(function (t) { return t.k; }).join(", ") });
      var weak = keys(topics).map(function (t) { return topics[t]; }).sort(function (a, b) { return b.wrong / b.n - a.wrong / a.n; });
      if (weak.length) out.practised.push({ label: "Topics to practise", value: weak.slice(0, 3).map(function (t) { return t.t + " (" + t.wrong + " of " + t.n + " missed)"; }).join(", ") });
    }
    return out;
  });

  // ---------------------------------------------------------------- Pin Drop ("pindrop.v1")
  // Stars: real, 0 to 3 per flight pack (best ever), stored in packs[id].stars. 8 packs = 24.
  // Dates: only whole days (streak.last, daily.day). There is no time of day and no per-flight date.
  var PINS = [["uk", "United Kingdom"], ["world", "Continents and oceans"], ["europe", "Europe"], ["peaks", "Rivers and mountains"], ["fire", "Volcanoes and earthquakes"], ["americas", "North and South America"], ["lines", "Lines on the globe"], ["wonders", "World cities and wonders"]];
  // Every place in the game, by flight pack (from pin-drop/js/places.js; the test checks the two lists agree). A place is
  // "stamped" when its best pin is within 300 km times the pack's scale: the rule and the numbers in pin-drop/js/game.js.
  var PIN_PLACES = { uk: "england scotland wales northern-ireland london edinburgh cardiff belfast manchester birmingham liverpool glasgow leeds newcastle bristol ben-nevis yr-wyddfa scafell-pike lake-district lands-end john-o-groats isle-of-wight", world: "europe-continent asia africa north-america south-america oceania antarctica pacific-ocean atlantic-ocean indian-ocean arctic-ocean southern-ocean north-pole south-pole", europe: "france italy germany paris madrid rome berlin lisbon athens dublin amsterdam vienna stockholm oslo warsaw moscow alps mediterranean-sea", peaks: "everest k2 mont-blanc kilimanjaro aconcagua denali matterhorn table-mountain uluru nile-mouth amazon-mouth mississippi-mouth thames-mouth ganges-mouth yangtze-mouth danube-mouth rhine-mouth victoria-falls niagara-falls lake-victoria lake-baikal", fire: "etna vesuvius stromboli eyjafjallajokull fuji krakatoa st-helens kilauea mauna-loa popocatepetl cotopaxi pinatubo erebus teide tambora san-francisco tokyo thingvellir", americas: "canada usa mexico brazil argentina washington-dc new-york ottawa mexico-city rio-de-janeiro brasilia buenos-aires lima amazon-rainforest andes rocky-mountains grand-canyon panama-canal", lines: "equator tropic-of-cancer tropic-of-capricorn arctic-circle antarctic-circle prime-meridian north-pole-line south-pole-line coord-30n-31e coord-52n-0e coord-49n-2e coord-34s-151e coord-36n-140e coord-41n-74w coord-1s-37e coord-40n-116e", wonders: "cairo giza great-wall beijing taj-mahal new-delhi sydney great-barrier-reef wellington machu-picchu petra angkor-wat nairobi timbuktu dubai singapore kyoto" };
  var PIN_SCALE = { uk: 0.2, europe: 0.45 }, PIN_STAMP = 300, PIN_TOTAL = 0;
  keys(PIN_PLACES).forEach(function (k) { PIN_PLACES[k] = PIN_PLACES[k].split(" "); PIN_TOTAL += PIN_PLACES[k].length; });
  var pinDrop = guard(function (save) {
    var out = blank(), d = obj(save), packs = obj(d.packs), places = obj(d.places), streak = obj(d.streak), flights = 0, flown = 0;
    out.starsMax = PINS.length * 3;
    out.name = text(d.name, 12); out.year = yearOf(d.year);
    PINS.forEach(function (row) {
      var p = obj(packs[row[0]]), best = num(p.best);
      out.stars += Math.min(3, int(p.stars)); flights += int(p.plays);
      if (best !== null && best >= 0) { flown++; out.records.push(rec(row[1], commas(best) + " km", "away over 5 pins", { lower: true })); }
    });
    var pinned = 0, bull = 0, stamped = 0, own = Object.prototype.hasOwnProperty;
    keys(PIN_PLACES).forEach(function (pack) {
      PIN_PLACES[pack].forEach(function (id) {
        var km = own.call(places, id) ? num(places[id]) : null; if (km === null || km < 0) return;
        pinned++; if (km < 1) bull++;
        if (km <= PIN_STAMP * (PIN_SCALE[pack] || 1)) stamped++;
      });
    });
    var daily = obj(d.daily), day = todayKey(), live = streak.last === day || streak.last === yesterdayKey();
    out.today = { name: "Today's flight", done: daily.day === day && num(daily.best) !== null };
    out.streak = live ? int(streak.n) : 0; // the game shows 0 once a day has been missed
    out.progress = { n: stamped, total: PIN_TOTAL, words: stamped + " of " + PIN_TOTAL + " places stamped" };
    out.lastPlayed = isoDay(streak.last);
    out.played = flights > 0 || pinned > 0;
    if (out.played) {
      out.headline = stamped ? plural(stamped, "place") + " stamped" : pinned ? plural(pinned, "place") + " tried" : plural(flights, "flight") + " flown";
      if (bull) out.records.push(rec("Bullseyes", bull, ""));
      out.practised.push({ label: "Flights flown", value: String(flights) });
      out.practised.push({ label: "Flight packs tried", value: flown + " of " + PINS.length });
      out.practised.push({ label: "Places stamped", value: stamped + " of " + PIN_TOTAL });
      if (pinned > stamped) out.practised.push({ label: "Places tried", value: String(pinned) });
      if (out.lastPlayed) out.practised.push({ label: "Days in a row", value: String(out.streak) });
    }
    return out;
  });

  // ---------------------------------------------------------------- Wild Track ("wildtrack.v1")
  // Stars: real. 0 to 3 per animal (36 animals) plus 0 to 3 per food chain (6 habitats) = 126, as in the game's totalStars().
  // Dates: NONE are stored. lastPlayed is always null; the app should keep its own "last opened" time.
  // Cube Cracker's topics beyond the times tables, as in cube-cracker/js/learn.js
  var CUBE_TOPICS = { cube: "Cube numbers", prime: "Prime numbers", tens: "× and ÷ by 10, 100, 1,000", ooo: "Order of operations", hcf: "Highest common factor", lcm: "Lowest common multiple", pct: "Percentages", frac: "Fractions of amounts", alg: "Finding n", mean: "Finding the mean" };
  var WILD = { red_deer_stag: "Red deer stag", deer_doe: "Roe deer", red_fox: "Red fox", wolf: "Grey wolf", owl: "Eagle owl", brown_bear: "Brown bear", frog_static: "Common frog", dragonfly: "Hawker dragonfly", dragonfly_red: "Common darter", butterfly: "Large white butterfly", lion: "Lion", elephant: "African elephant", giraffe: "Giraffe", zebra: "Plains zebra", crocodile: "Nile crocodile", clownfish: "Clownfish", blue_tang: "Blue tang", lionfish: "Lionfish", shark: "Great white shark", manta_ray: "Manta ray", sea_turtle: "Green turtle", octopus: "Common octopus", crab_animated: "Red reef crab", jellyfish: "Jellyfish", starfish: "Starfish", dolphin: "Bottlenose dolphin", whale: "Humpback whale", orca: "Orca", tiger: "Tiger", panda: "Giant panda", frog: "Red-eyed tree frog", gecko: "Day gecko", penguin: "Emperor penguin", polar_bear: "Polar bear", sea_lion: "Fur seal", seagull: "Gull" };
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
      out.records.push(rec(h[1] + " food chain", Math.round(t * 10) / 10, "seconds", { lower: true }));
    });
    found.sort(function (a, b) { return b.best - a.best; });
    found.slice(0, 5).reverse().forEach(function (f) { out.records.unshift(rec(f.name + " photograph", f.best, "out of 100")); });
    var photos = Math.max(int(d.played), seen);
    out.played = photos > 0 || found.length > 0 || chainsDone > 0;
    out.progress = { n: found.length, total: Object.keys(WILD).length, words: found.length + " of " + Object.keys(WILD).length + " animals found" };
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
    return topic ? { year: year, topic: topic, label: "Year " + year + " " + topic } : null;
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
        var more = { detail: mode[1] + " · Year " + info.year, lower: mode[2] === "time" };
        if (mode[2] === "time") out.records.push(rec(info.topic, atClock(best), "", more));
        else { out.records.push(rec(info.topic, commas(best), best === 1 ? "point" : "points", more)); if (top === null || best > top) top = best; }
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
      if (matches) out.practised.push({ label: "Matches played recently", value: String(matches) });
      if (missed.length) out.practised.push({ label: "Sums to practise", value: missed.join("; ") });
    }
    return out;
  });

  // ---------------------------------------------------------------- Glad 2 Win ("reddirtrush.v1")
  // The save holds up to four riders: { profiles: [{ id, name, year, best: { trackId: { medal, raceMs, ttMs, tricks } },
  // topics: { topic: { right, total } }, races, tricks: { name: count }, money }], current }. This reads ONE rider: the
  // one picked last (current), or else the rider with the most races.
  // Stars: the game gives medals, not stars, so a medal counts as stars here: bronze (medal 1) = 1, silver (2) = 2,
  // gold (3) = 3, the best medal on each event. 12 events = 36.
  // Dates: the save keeps none, so lastPlayed is always null (the home screen uses its own "opened" time instead).
  // Years: the game's Australian "Year" is the same number as the app's year; the app only knows 3 to 6, so a Year 2 rider reads as no year.
  var G2W = [["dusty-creek", "Dusty Creek"], ["kangaroo-hop", "Kangaroo Hop"], ["mesa-run", "Mesa Run"], ["thunder-gorge", "Thunder Gorge"], ["pelican-point", "Pelican Point"], ["saltbush-sprint", "Saltbush Sprint"], ["shipwreck-dunes", "Shipwreck Dunes"], ["cyclone-alley", "Cyclone Alley"], ["snowgum-ridge", "Snowgum Ridge"], ["brumby-gully", "Brumby Gully"], ["lyrebird-falls", "Lyrebird Falls"], ["summit-showdown", "Summit Showdown"]];
  var G2W_MEDAL = ["", "Bronze", "Silver", "Gold"];
  function g2wTime(ms) { // cut to tenths, like the game's own clock (fmtTime in glad-2-win/js/hud.js): 61230 -> "1:01.2"
    var t = Math.floor(ms / 100), m = Math.floor(t / 600), s = Math.floor((t % 600) / 10);
    return m + ":" + two(s) + "." + (t % 10);
  }
  var glad2win = guard(function (save) {
    var out = blank(), d = obj(save), riders = arr(d.profiles).filter(isObj), p = null, own = Object.prototype.hasOwnProperty;
    out.starsMax = G2W.length * 3;
    riders.forEach(function (r) { if (typeof d.current === "string" && r.id === d.current) p = r; });
    if (!p) riders.forEach(function (r) { if (!p || int(r.races) > int(p.races)) p = r; });
    if (!p) return out;
    var best = obj(p.best), races = int(p.races), medals = [0, 0, 0, 0], ridden = 0, fastest = null;
    out.name = text(p.name, 12); out.year = yearOf(p.year);
    G2W.forEach(function (row) {
      var b = own.call(best, row[0]) ? obj(best[row[0]]) : {}, medal = Math.min(3, int(b.medal)), race = pos(b.raceMs), tt = pos(b.ttMs), pts = int(b.tricks);
      out.stars += medal; if (medal) medals[medal]++;
      if (race !== null || tt !== null || medal || pts) ridden++;
      if (race !== null) { out.records.push(rec(row[1], g2wTime(race), "", { lower: true, detail: medal ? "Race · " + G2W_MEDAL[medal] + " medal" : "Race" })); if (fastest === null || race < fastest) fastest = race; }
      if (tt !== null) out.records.push(rec(row[1], g2wTime(tt), "", { lower: true, detail: "Time trial" }));
      if (pts) out.records.push(rec(row[1], commas(pts), "trick points", { detail: "Best run" }));
    });
    var won = medals[1] + medals[2] + medals[3];
    out.progress = { n: won, total: G2W.length, words: won + " of " + G2W.length + " events medalled" };
    out.played = races > 0 || ridden > 0;
    if (!out.played) return out;
    out.headline = medals[3] ? plural(medals[3], "gold medal") : won ? plural(won, "medal") + " won" : races ? plural(races, "race") + " ridden" : "Just started";
    out.practised.push({ label: "Races ridden", value: String(races) });
    out.practised.push({ label: "Events with a medal", value: won + " of " + G2W.length });
    if (won) out.practised.push({ label: "Medals", value: medals[3] + " gold, " + medals[2] + " silver, " + medals[1] + " bronze" });
    var topics = obj(p.topics), right = 0, total = 0, weak = [];
    keys(topics).forEach(function (k) {
      var t = obj(topics[k]), n = int(t.total), r = Math.min(n, int(t.right)), label = text(k, 30); if (!n || !label) return;
      right += r; total += n;
      if (n >= 3 && r * 2 < n) weak.push({ k: label, miss: n - r });
    });
    if (total) out.practised.push({ label: "Questions right first go", value: right + " of " + total });
    weak.sort(function (a, b) { return b.miss - a.miss; });
    if (weak.length) out.practised.push({ label: "Topics to practise", value: weak.slice(0, 3).map(function (t) { return t.k; }).join(", ") });
    var tricks = obj(p.tricks), kinds = 0; keys(tricks).forEach(function (k) { if (int(tricks[k])) kinds++; });
    if (kinds) out.practised.push({ label: "Different tricks landed", value: String(kinds) });
    return out;
  });

  var NOTE_AT = "classmate.note.added-time"; // written by Added Time itself: { stars, max, at }
  var GAMES = [
    { id: "added-time", name: "Added Time", subject: "Maths", tagline: "Football maths", href: "added-time/", key: "wingrun.v1", cover: "#071a12", accent: "#d8ff3e", read: addedTime },
    { id: "wild-track", name: "Wild Track", subject: "Science", tagline: "Wildlife science", href: "wild-track/", key: "wildtrack.v1", cover: "#3a2a1c", accent: "#e5a93b", read: wildTrack },
    { id: "pin-drop", name: "Pin Drop", subject: "Geography", tagline: "World geography", href: "pin-drop/", key: "pindrop.v1", cover: "#0a2f73", accent: "#ff7a3d", read: pinDrop },
    { id: "cube-cracker", name: "Cube Cracker", subject: "Maths", tagline: "Times tables", href: "cube-cracker/", key: "cubecracker.v1", cover: "#101a3c", accent: "#ffa51f", read: cubeCracker },
    { id: "glad-2-win", name: "Glad 2 Win", subject: "Maths", tagline: "Bike racing", href: "glad-2-win/", key: "reddirtrush.v1", cover: "#2a120c", accent: "#ff7a3d", read: glad2win },
  ];
  // Read one key without ever throwing (storage can be blocked): the parsed object or null.
  function load(key) { try { return parse(root.localStorage.getItem(key)); } catch (e) { return null; } }
  function find(id) { for (var i = 0; i < GAMES.length; i++) if (GAMES[i].id === id) return GAMES[i]; return null; }
  // read("pin-drop") -> the result for that game, straight from this device's storage. Never throws; an unknown id gives the "Not played yet" result.
  function read(id) {
    var out, g = find(id);
    var save = g ? load(g.key) : null;
    try { out = g ? g.read(save, g.id === "added-time" ? load(NOTE_AT) : undefined) : blank(); } catch (e) { out = blank(); }
    out.id = g ? g.id : String(id);
    out.opened = !!save; // the game has been set up on this device, even if nothing has been played yet
    return out;
  }
  function readAll() { return GAMES.map(function (g) { return read(g.id); }); }

  var api = {
    GAMES: GAMES, read: read, readAll: readAll,
    parse: parse, load: load, games: GAMES, NOTE_AT: NOTE_AT,
    addedTime: addedTime, wildTrack: wildTrack, pinDrop: pinDrop, cubeCracker: cubeCracker, glad2win: glad2win,
  };
  if (typeof module === "object" && module.exports) module.exports = api; else root.ClassmateSaves = api;
})(typeof self !== "undefined" ? self : this);
