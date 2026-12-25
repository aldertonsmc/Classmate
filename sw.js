/* Classmate home: keeps the home screen on the device. Written by a script from the contents of home/. */
// This worker looks after the home screen's own files only: the page, the manifest and home/. Each game keeps its
// own worker and caches ("addedtime-", "wildtrack-", "pindrop-", "cubecracker-", "glad2win-"); only caches starting "classmate-" belong here.
const CACHE = "classmate-home-v4";
const BUILD = "14f1d765e1f9";
const BYTES = 1009536;
const FILES = ["./","manifest.webmanifest","home/CREDITS.txt","home/art/added-time-tile.webp","home/art/added-time.jpg","home/art/cube-cracker-tile.webp","home/art/cube-cracker.jpg","home/art/glad-2-win-tile.webp","home/art/glad-2-win.jpg","home/art/pin-drop-tile.webp","home/art/pin-drop.jpg","home/art/wild-track-tile.webp","home/art/wild-track.jpg","home/avatars.js","home/boot.js","home/fonts/OFL.txt","home/fonts/baloo-2-latin-700-normal.woff2","home/fonts/baloo-2-latin-800-normal.woff2","home/fonts/nunito-latin-400-normal.woff2","home/fonts/nunito-latin-700-normal.woff2","home/home.css","home/home.js","home/icons/apple-touch-icon.png","home/icons/icon-192.png","home/icons/icon-512.png","home/icons/icon-maskable-512.png","home/icons/icon-mono-512.png","home/icons/logo.svg","home/offline.js","home/saves.js"];
const BASE = new URL("./", self.location).href;
const GAME = /^(added-time|wild-track|pin-drop|cube-cracker|glad-2-win)(\/|$)/;
const MINE = /^(index\.html|manifest\.webmanifest|home\/.+)?$/;
const isPage = (rel) => rel === "" || rel === "index.html";
// Only ever keep a real copy of our own file: never an error page, a redirect, or a wifi sign-in page standing in for it.
async function sound(res, rel) {
  if (!res || res.status !== 200 || res.redirected || res.type !== "basic") return false;
  const html = /text\/html/.test(res.headers.get("content-type") || "");
  if (!isPage(rel)) return !html;
  return html && /manifest\.webmanifest/.test(await res.clone().text());
}
const same = async (a, b) => {
  const x = new Uint8Array(await a.clone().arrayBuffer()), y = new Uint8Array(await b.clone().arrayBuffer());
  if (x.length !== y.length) return false;
  for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return false;
  return true;
};
let told = false;
const tell = async () => {
  if (told) return; told = true;
  for (const c of await self.clients.matchAll({ type: "window" })) c.postMessage({ type: "classmate:home-updated" });
};

// Saving: a few files at a time, each read to the end as it arrives (a reply left unread holds its connection, and six
// of those stop every other download on an HTTP/1.1 server). Files land in a holding cache first, so a dropped download
// carries on where it stopped, and the saved home screen is only swapped once every file is here: never half old, half new.
const STAGE = "classmate-stage-" + BUILD;
const at = (f) => new URL(f, BASE).href;
async function grab(f) {
  const res = await fetch(new Request(at(f), { cache: "reload" }));
  const rel = f === "./" ? "" : f, type = res.headers.get("content-type") || "";
  if (res.status !== 200 || res.redirected || res.type !== "basic") throw new Error("Could not save " + f);
  const body = await res.arrayBuffer();
  const html = /text\/html/.test(type);
  if (isPage(rel) ? !(html && /manifest\.webmanifest/.test(new TextDecoder().decode(body))) : html) throw new Error("Not our file: " + f);
  return new Response(body, { status: 200, headers: { "content-type": type || "application/octet-stream" } });
}
self.addEventListener("install", (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith("classmate-stage-") && k !== STAGE) await caches.delete(k);
    const stage = await caches.open(STAGE);
    const have = new Set((await stage.keys()).map((r) => r.url));
    const todo = FILES.filter((f) => !have.has(at(f)));
    for (let i = 0; i < todo.length; i += 4) {
      await Promise.all(todo.slice(i, i + 4).map(async (f) => {
        let res = null;
        try { res = await grab(f); } catch (err) { res = await grab(f); } // one quiet second go
        await stage.put(at(f), res);
      }));
    }
    const cache = await caches.open(CACHE), keep = new Set(FILES.map(at));
    for (const f of FILES) { const res = await stage.match(at(f)); if (!res) throw new Error("Lost " + f); await cache.put(at(f), res); }
    for (const r of await cache.keys()) if (!keep.has(r.url)) await cache.delete(r);
    await caches.delete(STAGE);
    await self.skipWaiting();
  })());
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith("classmate-") && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin || !url.href.startsWith(BASE)) return;
  const rel = url.pathname.slice(new URL(BASE).pathname.length);
  if (rel === "sw.js") return;
  if (GAME.test(rel)) {
    // Games look after themselves. This worker only sees a game's address while that game is not saved yet: with no
    // internet, go back to the home screen (which says so) rather than a browser error page.
    if (e.request.mode === "navigate") e.respondWith(fetch(e.request).catch(() => Response.redirect(BASE + "?needs=" + GAME.exec(rel)[1], 302)));
    // The home screen's Credits sheet reads each game's CREDITS.txt: with no internet, hand over the copy that game
    // has saved. Read only: nothing is ever written to a game's cache from here. Every other game file is left alone.
    else if (/\/CREDITS\.txt$/.test(rel)) e.respondWith(fetch(e.request).catch(() => caches.match(url.origin + url.pathname, { ignoreSearch: true }).then((hit) => hit || Response.error())));
    return;
  }
  if (!MINE.test(rel)) {
    // A wrong address inside the app: with no signal, go to the home screen rather than a browser error page.
    if (e.request.mode === "navigate") e.respondWith(fetch(e.request).catch(() => Response.redirect(BASE, 302)));
    return;
  }
  // The saved copy at once (so the app opens instantly on a weak signal), refreshed in the background for next time.
  const key = isPage(rel) ? BASE : url.origin + url.pathname;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(key);
    const fresh = fetch(isPage(rel) ? new Request(BASE, { cache: "no-cache" }) : new Request(key, { cache: "no-cache" })).then(async (res) => {
      if (!(await sound(res, rel))) return hit ? null : res;
      const changed = hit ? !(await same(hit, res)) : false;
      if (!hit || changed) await cache.put(key, res.clone());
      if (changed) tell(); // a newer home screen is saved: the page may offer a refresh
      return res;
    }).catch(() => null);
    if (hit) { e.waitUntil(fresh); return hit; }
    return (await fresh) || Response.error();
  })());
});
