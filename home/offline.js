/* Classmate: saves the home screen and the games on the device so they play with no internet.
   Sets window.ClassmateOffline. Registers the home worker (sw.js) and then each game's own worker, one at a time,
   smallest first. It only reads the games' caches to count what has arrived; each game still owns its own cache.
   Fails quietly where service workers or storage are blocked. Plain script, no dependencies. */
(function () {
  "use strict";
  // Smallest download first, so something is ready quickly.
  var GAMES = [
    { id: "cube-cracker", prefix: "cubecracker-" },
    { id: "pin-drop", prefix: "pindrop-" },
    { id: "added-time", prefix: "addedtime-" },
    { id: "wild-track", prefix: "wildtrack-" },
    { id: "good-2-win", prefix: "good2win-" },
  ];
  var ORDER = ["added-time", "wild-track", "pin-drop", "cube-cracker", "good-2-win"]; // the order status() answers in
  var nav = window.navigator || {};
  var supported = false;
  try { supported = !!nav.serviceWorker && !!window.caches && (location.protocol === "https:" || location.hostname === "localhost" || location.hostname === "127.0.0.1"); } catch (e) {}

  var state = {};   // id -> { phase: "idle"|"queued"|"saving"|"failed", tries, reg, want }
  GAMES.forEach(function (g) { state[g.id] = { phase: "idle", tries: 0, reg: null, want: null, wantAt: 0, wanting: null, reason: "", mended: false }; });
  var homeS = { want: null, wantAt: 0, wanting: null, tries: 0, failed: false, begun: false };
  var listeners = [], updateFns = [], updateSeen = false, lastJson = "", timer = null, running = false, started = false, held = false;
  var base = new URL("./", document.baseURI).href;

  function find(id) { for (var i = 0; i < GAMES.length; i++) if (GAMES[i].id === id) return GAMES[i]; return null; }
  function safe(fn, arg) { try { fn(arg); } catch (e) {} }
  function standalone() { try { return window.matchMedia("(display-mode: standalone)").matches || nav.standalone === true; } catch (e) { return false; } }
  // Hold the big downloads back on Data Saver, or on a slow mobile connection, until a grown-up says go (start()).
  function shouldHold() {
    try {
      var c = nav.connection || nav.mozConnection || nav.webkitConnection;
      if (!c) return false;
      if (c.saveData) return true;
      var slow = /(^|-)2g$|^3g$/.test(c.effectiveType || "") || (typeof c.downlink === "number" && c.downlink > 0 && c.downlink < 1.5);
      return c.type === "cellular" && slow;
    } catch (e) { return false; }
  }

  // What a game's worker says it will save: { cache, files: [absolute urls], bytes }. Read from the worker file itself,
  // so this page holds no copy of any list.
  function expected(g) {
    var s = state[g.id];
    if (s.want && Date.now() - s.wantAt < 30000) return Promise.resolve(s.want);
    if (nav.onLine === false) return Promise.resolve(s.want); // no internet: go by the last answer, or by what is on the device
    if (s.wanting) return s.wanting; // one request at a time, however many callers ask
    s.wanting = fetch(g.id + "/sw.js", { cache: "no-store" }).then(function (r) {
      if (!r.ok || r.redirected) throw new Error("no worker file");
      return r.text();
    }).then(function (t) {
      var name = (/const CACHE = "([^"]+)"/.exec(t) || [])[1];
      var list = (/const FILES = \[([\s\S]*?)\];/.exec(t) || [])[1] || "";
      var bytes = Number((/const BYTES = (\d+)/.exec(t) || [])[1]) || 0;
      var scope = new URL(g.id + "/", base).href;
      var files = (list.match(/"[^"]+"/g) || []).map(function (q) { return new URL(q.slice(1, -1), scope).href; });
      if (!name || name.indexOf(g.prefix) !== 0 || !files.length) throw new Error("worker file not understood");
      s.want = { cache: name, files: files, bytes: bytes }; s.wantAt = Date.now();
      return s.want;
    }).catch(function () { return s.want; /* offline: the last answer, or null */ }).then(function (w) { s.wanting = null; return w; });
    return s.wanting;
  }

  // The home screen's own worker: what it says it will save, read from sw.js the same way.
  function homeExpected() {
    var s = homeS;
    if (s.want && Date.now() - s.wantAt < 30000) return Promise.resolve(s.want);
    if (nav.onLine === false) return Promise.resolve(s.want);
    if (s.wanting) return s.wanting;
    s.wanting = fetch("sw.js", { cache: "no-store" }).then(function (r) {
      if (!r.ok || r.redirected) throw new Error("no worker file");
      return r.text();
    }).then(function (t) {
      var name = (/const CACHE = "([^"]+)"/.exec(t) || [])[1];
      var list = (/const FILES = \[([\s\S]*?)\];/.exec(t) || [])[1] || "";
      var files = (list.match(/"[^"]+"/g) || []).map(function (q) { return new URL(q.slice(1, -1), base).href; });
      if (!name || name.indexOf("classmate-home-") !== 0 || !files.length) throw new Error("worker file not understood");
      s.want = { cache: name, files: files }; s.wantAt = Date.now();
      return s.want;
    }).catch(function () { return s.want; }).then(function (w) { s.wanting = null; return w; });
    return s.wanting;
  }
  // Is the home screen itself on the device? "saved" only when its worker is active and every file it lists is in its cache.
  function home() {
    var out = { state: "none", done: 0, total: 0 };
    if (!supported) return Promise.resolve(out);
    return Promise.all([
      nav.serviceWorker.getRegistration(base).catch(function () { return null; }),
      homeExpected(),
    ]).then(function (r) { return caches.keys().then(function (k) { r.push(k); return r; }, function () { r.push([]); return r; }); }).then(function (r) {
      var reg = r[0] && r[0].scope === base ? r[0] : null, want = r[1];
      var names = r[2].filter(function (k) { return k.indexOf("classmate-home-") === 0; });
      var active = !!(reg && reg.active), busy = !!(reg && reg.installing);
      var finish = function (done, total, complete) {
        out.done = Math.min(done, total); out.total = total;
        // While a newer home screen downloads behind it, the saved one still opens.
        if (active && (complete || ((busy || reg.waiting) && names.length))) { out.state = "saved"; out.done = out.total = total || done; }
        else if (busy || (homeS.begun && !homeS.failed)) out.state = "saving";
        else if (homeS.failed) out.state = "failed";
        return out;
      };
      var count = function (name, files) {
        return keysOf(name).then(function (keys) {
          if (!files) return finish(keys.length, keys.length, active && keys.length > 0);
          var have = {}, n = 0;
          keys.forEach(function (q) { have[q.url] = 1; });
          files.forEach(function (u) { if (have[u]) n++; });
          return finish(n, files.length, n >= files.length);
        });
      };
      if (!want) return names.length ? count(names[names.length - 1], null) : finish(0, 0, false);
      if (names.indexOf(want.cache) < 0) {
        // Not swapped in yet: count what has arrived in the holding cache.
        var stage = r[2].filter(function (k) { return k.indexOf("classmate-stage-") === 0; })[0];
        if (!stage) return finish(0, want.files.length, false);
        return keysOf(stage).then(function (k) { return finish(k.length, want.files.length, false); });
      }
      return count(want.cache, want.files);
    }).catch(function () { return out; });
  }
  function homeReady() { return home().then(function (h) { return h.state === "saved"; }); }
  // Register the home worker, and try again a few times if its install fails (a dropped connection carries on from what arrived).
  function homeInstall() {
    if (!supported) return;
    homeS.begun = true; homeS.failed = false;
    nav.serviceWorker.register("sw.js", { scope: "./", updateViaCache: "none" }).then(function (reg) {
      var watch = function (w) {
        if (!w) return;
        w.addEventListener("statechange", function () {
          if (w.state === "redundant" && !reg.active) {
            if (homeS.tries < 3 && nav.onLine !== false) { homeS.tries++; setTimeout(homeInstall, homeS.tries * 2500); }
            else homeS.failed = true;
          }
          if (w.state === "activated") homeS.tries = 0;
          lastJson = ""; tell();
        });
      };
      reg.addEventListener("updatefound", function () { watch(reg.installing); });
      watch(reg.installing);
      lastJson = ""; tell();
    }).catch(function () { homeS.failed = true; tell(); });
  }

  // The requests in a cache, or none if it is not there. Never creates a cache.
  function keysOf(name) {
    return caches.has(name).then(function (yes) { return yes ? caches.open(name).then(function (c) { return c.keys(); }) : []; }).catch(function () { return []; });
  }
  function one(g) {
    var s = state[g.id], out = { id: g.id, state: "none", done: 0, total: 0, bytes: 0, held: false, reason: "" };
    if (!supported) return Promise.resolve(out);
    var scope = new URL(g.id + "/", base).href;
    // The list of caches is read last, after the worker file has answered, and every cache is checked again just before
    // it is opened: opening a cache that a new worker has just cleared away would bring it back, empty, for good.
    return Promise.all([
      nav.serviceWorker.getRegistration(scope).catch(function () { return null; }),
      expected(g),
    ]).then(function (r) { return caches.keys().then(function (k) { r.push(k); return r; }, function () { r.push([]); return r; }); }).then(function (r) {
      var reg = r[0] && r[0].scope === scope ? r[0] : null, want = r[1];
      var names = r[2].filter(function (k) { return k.indexOf(g.prefix) === 0; });
      var active = !!(reg && reg.active), busy = !!(reg && reg.installing);
      var finish = function (done, total, complete) {
        out.done = Math.min(done, total); out.total = total; out.bytes = want ? want.bytes : 0;
        if (active && (complete || (!want && names.length) || (busy && names.length > 1) || (reg.waiting && names.length))) {
          // The whole game is on the device. (While a newer version downloads, the saved one still plays.)
          out.state = "saved"; out.done = out.total = total || done;
        } else if (busy || s.phase === "saving") out.state = "saving";
        else if (s.phase === "failed") { out.state = "failed"; out.reason = s.reason || ""; }
        else if (s.phase === "queued" || (held && !started)) { out.state = "waiting"; out.held = held && !started; }
        else out.state = done > 0 && s.phase !== "idle" ? "saving" : "none";
        return out;
      };
      if (!want) { // cannot read the worker file (offline): go by what is here
        if (!names.length) return finish(0, 0, false);
        return keysOf(names[names.length - 1]).then(function (k) { return finish(k.length, k.length, active && k.length > 0); });
      }
      if (names.indexOf(want.cache) < 0) return finish(0, want.files.length, false);
      return keysOf(want.cache).then(function (keys) {
        var have = {}, n = 0;
        keys.forEach(function (q) { have[q.url] = 1; });
        want.files.forEach(function (u) { if (have[u]) n++; });
        return finish(n, want.files.length, n >= want.files.length);
      });
    }).catch(function () { return out; });
  }

  // The four games in order, and on the same array .home = { state, done, total } for the home screen itself.
  function status() {
    return Promise.all([Promise.all(ORDER.map(function (id) { return one(find(id)); })), home()]).then(function (r) { r[0].home = r[1]; return r[0]; });
  }

  function tell() {
    return status().then(function (list) {
      var j = JSON.stringify(list) + JSON.stringify(list.home);
      if (j !== lastJson) { lastJson = j; listeners.forEach(function (fn) { safe(fn, list); }); }
      var busy = list.some(function (x) { return x.state === "saving"; }) || running || list.home.state === "saving";
      clearTimeout(timer); timer = null;
      if (busy && listeners.length) timer = setTimeout(tell, 250);
      return list;
    });
  }

  // Register one game's worker and wait until it has finished installing (true) or failed (false).
  function install(g) {
    var s = state[g.id];
    s.phase = "saving"; tell();
    return nav.serviceWorker.register(g.id + "/sw.js", { scope: g.id + "/", updateViaCache: "none" }).then(function (reg) {
      s.reg = reg;
      nudge(reg);
      return new Promise(function (done) {
        var settled = false, finish = function (ok) { if (!settled) { settled = true; done(ok); } };
        var track = function (w) {
          if (!w) return;
          var check = function () {
            if (w.state === "installed" || w.state === "activating" || w.state === "activated") finish(true);
            else if (w.state === "redundant") finish(!!reg.active && reg.active !== w ? "old" : false);
            tell();
          };
          w.addEventListener("statechange", check); check();
        };
        reg.addEventListener("updatefound", function () { track(reg.installing); });
        if (reg.installing) track(reg.installing);
        else if (reg.waiting || reg.active) {
          // Already here: look for a newer version now (the browser does not, for a worker registered before),
          // and carry on to the next game if there is none.
          var none = function () { if (reg.installing) track(reg.installing); else finish(true); };
          try { reg.update().then(none, none); } catch (e) { none(); }
        }
      });
    }).then(function (ok) {
      if (ok === true || ok === "old") {
        s.phase = "idle";
        return one(g).then(function (st) {
          if (st.state === "saved") { s.tries = 0; s.mended = false; s.reason = ""; return true; }
          var reg = s.reg;
          if (ok === true && reg && reg.active && !reg.installing && !reg.waiting && !s.mended && nav.onLine !== false) {
            // The worker is in place but files are missing from its cache (the browser cleared some, or a cache was removed).
            // Nothing would ever fetch them again, so start that game's worker afresh: it downloads only what is missing.
            s.mended = true;
            return reg.unregister().then(function () { return install(g); }, function () { return false; });
          }
          if (ok !== true || s.mended) { s.phase = "failed"; return why(g).then(function () { return false; }); }
          return true;
        });
      }
      s.phase = "failed"; return why(g).then(function () { return false; });
    }, function () { s.phase = "failed"; return why(g).then(function () { return false; }); });
  }
  // Why did a game not save? "space" when the device has less room left than the game still needs, otherwise "".
  function why(g) {
    var s = state[g.id];
    return Promise.all([estimate(), one(g)]).then(function (r) {
      var e = r[0], st = r[1], need = st.bytes ? st.bytes * (st.total ? 1 - st.done / st.total : 1) : 0;
      // (a megabyte of slack: the browser refuses a file a little before the very last byte is used)
      s.reason = e && e.quota > 0 && need > 0 && e.quota - e.usage < need + 1048576 ? "space" : "";
    }).catch(function () { s.reason = ""; });
  }

  // A newer version of a game that is waiting may take over now, if no window is playing that game.
  function nudge(reg) { try { if (reg && reg.waiting) reg.waiting.postMessage("classmate:activate-if-idle"); } catch (e) {} }

  function run() {
    if (!supported || running) return Promise.resolve();
    running = true;
    var queue = GAMES.filter(function (g) { return state[g.id].phase === "queued"; });
    var step = function () {
      var g = queue.shift();
      if (!g) { running = false; return tell(); }
      return install(g).then(function (ok) {
        var s = state[g.id];
        if (!ok && s.tries < 2 && nav.onLine !== false) { // try again shortly, carrying on from what has arrived
          s.tries++; s.phase = "queued";
          return new Promise(function (r) { setTimeout(r, s.tries * 3000); }).then(function () { queue.unshift(g); return tell(); });
        }
        return tell();
      }).then(step);
    };
    return step().catch(function () { running = false; });
  }

  // Start saving every game that is not saved yet. Call it from a button to override the hold on mobile data.
  function start() {
    if (!supported) return Promise.resolve([]);
    started = true; held = false;
    GAMES.forEach(function (g) { var s = state[g.id]; if (s.phase !== "saving") { s.phase = "queued"; s.tries = 0; s.mended = false; } });
    tell(); run();
    return status();
  }

  function retry(id) {
    var g = find(id);
    if (!supported || !g) return Promise.resolve(null);
    var s = state[g.id];
    if (s.phase !== "saving") { s.phase = "queued"; s.tries = 0; s.mended = false; }
    started = true;
    tell(); run();
    return one(g);
  }

  function onChange(fn) {
    if (typeof fn !== "function") return function () {};
    listeners.push(fn);
    lastJson = ""; tell();
    return function () { listeners = listeners.filter(function (f) { return f !== fn; }); };
  }

  // fn() is called once when a newer home screen has been saved and a reload would show it.
  function homeUpdateReady(fn) {
    if (typeof fn !== "function") return;
    updateFns.push(fn);
    if (updateSeen) safe(fn);
  }
  function announceUpdate() { if (updateSeen) return; updateSeen = true; updateFns.forEach(function (fn) { safe(fn); }); }

  // Ask the browser to keep records and saved games even when the device is short of space. Answers true or false.
  function persist() {
    try {
      if (!nav.storage || !nav.storage.persist) return Promise.resolve(false);
      return nav.storage.persisted().then(function (yes) { return yes || nav.storage.persist(); }).then(function (v) { return !!v; }, function () { return false; });
    } catch (e) { return Promise.resolve(false); }
  }
  function persisted() {
    try { return nav.storage && nav.storage.persisted ? nav.storage.persisted().then(function (v) { return !!v; }, function () { return false; }) : Promise.resolve(false); }
    catch (e) { return Promise.resolve(false); }
  }
  // About how much space Classmate is using: { usage, quota } in bytes, or null where the browser will not say.
  function estimate() {
    try {
      if (!nav.storage || !nav.storage.estimate) return Promise.resolve(null);
      return nav.storage.estimate().then(function (e) { return { usage: e.usage || 0, quota: e.quota || 0 }; }, function () { return null; });
    } catch (e) { return Promise.resolve(null); }
  }
  // Look for a newer version of the home screen and of every game now (a "Check again" button).
  function check() {
    if (!supported) return Promise.resolve(false);
    return nav.serviceWorker.getRegistrations().then(function (regs) {
      return Promise.all(regs.filter(function (r) { return r.scope.indexOf(base) === 0; }).map(function (r) { return r.update().catch(function () {}); }));
    }).then(function () { GAMES.forEach(function (g) { state[g.id].wantAt = 0; }); homeS.wantAt = 0; tell(); return true; }, function () { return false; });
  }

  window.ClassmateOffline = {
    supported: supported,
    status: status, start: start, retry: retry, onChange: onChange, home: home, homeReady: homeReady,
    homeUpdateReady: homeUpdateReady, persist: persist, persisted: persisted, estimate: estimate, check: check,
    held: function () { return held && !started; },
  };
  if (!supported) return;

  try {
    // The home screen's own worker.
    var had = !!nav.serviceWorker.controller;
    nav.serviceWorker.addEventListener("controllerchange", function () { if (had) announceUpdate(); had = true; });
    nav.serviceWorker.addEventListener("message", function (e) { if (e.data && e.data.type === "classmate:home-updated") announceUpdate(); });

    // The games, a few seconds after the home screen has painted, so neither download competes with the first view.
    var begin = function () {
      if (started) return;
      held = shouldHold() && !standalone();
      if (held) { tell(); return; }
      start();
    };
    var idle = function (fn, ms) { setTimeout(function () { if ("requestIdleCallback" in window) window.requestIdleCallback(fn, { timeout: 2000 }); else fn(); }, ms); };
    var later = function () { idle(homeInstall, 300); idle(begin, 3000); };
    if (document.readyState === "complete") later(); else window.addEventListener("load", later);

    // Leaving for a game: the queue lives in this page, which sleeps while a game is open. Hand every game still waiting
    // to the browser now, so saving carries on in the background (each worker downloads by itself once registered).
    window.addEventListener("pagehide", function () {
      // (A child who taps a game in the first three seconds leaves before the queue has begun: the same hand-over then.)
      if (held || (!started && shouldHold() && !standalone())) return;
      if (!homeS.begun) homeInstall();
      GAMES.forEach(function (g) {
        if (started && state[g.id].phase !== "queued") return;
        try { nav.serviceWorker.register(g.id + "/sw.js", { scope: g.id + "/", updateViaCache: "none" }).catch(function () {}); } catch (e) {}
      });
    });

    window.addEventListener("online", function () { // back on the internet: pick up anything that failed
      var any = false;
      GAMES.forEach(function (g) { var s = state[g.id]; if (s.phase === "failed") { s.phase = "queued"; s.tries = 0; any = true; } });
      if (any) { tell(); run(); }
      if (homeS.failed) { homeS.tries = 0; homeInstall(); }
    });
    window.addEventListener("pageshow", function (e) { // back from a game: let waiting versions in, refresh the picture
      if (!e.persisted) return;
      GAMES.forEach(function (g) { nudge(state[g.id].reg); });
      lastJson = ""; tell();
    });
    window.addEventListener("appinstalled", function () { persist(); if (!started) start(); });
    if (standalone()) persist();
  } catch (e) {}
})();
