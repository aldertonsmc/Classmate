/* Classmate home: keeps the home screen on the device. Written by a script from the contents of home/. */
// This worker looks after the home screen's own files only: the page, the manifest and home/. Each game keeps its
// own worker and caches ("addedtime-", "wildtrack-", "pindrop-", "cubecracker-"); only caches starting "classmate-" belong here.
const CACHE = "classmate-home-v2";
const BUILD = "08cf4e71a117";
const BYTES = 791996;
const FILES = ["./","manifest.webmanifest","home/art/added-time-tile.webp","home/art/added-time.jpg","home/art/cube-cracker-tile.webp","home/art/cube-cracker.jpg","home/art/pin-drop-tile.webp","home/art/pin-drop.jpg","home/art/wild-track-tile.webp","home/art/wild-track.jpg","home/avatars.js","home/boot.js","home/fonts/baloo-2-latin-700-normal.woff2","home/fonts/baloo-2-latin-800-normal.woff2","home/fonts/nunito-latin-400-normal.woff2","home/fonts/nunito-latin-700-normal.woff2","home/home.css","home/home.js","home/icons/apple-touch-icon.png","home/icons/icon-192.png","home/icons/icon-512.png","home/icons/icon-maskable-512.png","home/icons/icon-mono-512.png","home/icons/logo.svg","home/offline.js","home/saves.js"];
const BASE = new URL("./", self.location).href;
const GAME = /^(added-time|wild-track|pin-drop|cube-cracker)(\/|$)/;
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

self.addEventListener("install", (e) => {
  e.waitUntil((async () => {
    // Fetch everything fresh from the server first, and only then swap it in, so the saved home screen is never half old, half new.
    const got = await Promise.all(FILES.map(async (f) => {
      const res = await fetch(new Request(new URL(f, BASE).href, { cache: "reload" }));
      if (!(await sound(res, f === "./" ? "" : f))) throw new Error("Could not save " + f);
      return [new URL(f, BASE).href, res];
    }));
    const cache = await caches.open(CACHE);
    await Promise.all(got.map(([u, res]) => cache.put(u, res)));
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
  if (GAME.test(rel) || rel === "sw.js") return; // games look after themselves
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
