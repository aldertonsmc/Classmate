/* Classmate home: keeps the home screen on the device, and saves anything a game without its own worker loads. */
// Each game keeps its own caches ("addedtime-", "pindrop-", "cubecracker-"); only caches starting "classmate-" belong here.
const CACHE = "classmate-home-v1";
const FILES = ["./", "index.html", "manifest.webmanifest", "home/home.css", "home/home.js", "home/icons/logo.svg", "home/icons/icon-192.png", "home/icons/icon-512.png", "home/icons/apple-touch-icon.png", "home/fonts/baloo-2-latin-700-normal.woff2", "home/fonts/baloo-2-latin-800-normal.woff2", "home/fonts/nunito-latin-400-normal.woff2", "home/fonts/nunito-latin-700-normal.woff2", "added-time/icons/share.jpg", "wild-track/icons/share.jpg", "pin-drop/icons/share.jpg", "cube-cracker/icons/share.jpg"];
self.addEventListener("install", (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener("activate", (e) => { e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith("classmate-") && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
// Fresh copy first when online, so a new version shows at once; the saved copy when there is no signal.
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(CACHE).then(async (cache) => {
    try { const res = await fetch(e.request); if (res && res.ok && res.status === 200) cache.put(e.request, res.clone()); return res; }
    catch (err) { const hit = await cache.match(e.request, { ignoreSearch: true }); if (hit) return hit; throw err; }
  }));
});
