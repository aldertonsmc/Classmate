/* Pin Drop: keeps the whole game on the device so it plays with no signal. Written by a script from the folder's contents. */
// Classmate games share one web address, so only caches starting "pindrop-" belong to this game.
const CACHE = "pindrop-web-v6";
const BYTES = 5834281;
const FILES = ["./","CREDITS.txt","fonts/dm-sans-latin-400-normal.woff2","fonts/dm-sans-latin-500-normal.woff2","fonts/dm-sans-latin-700-normal.woff2","fonts/outfit-latin-600-normal.woff2","fonts/outfit-latin-700-normal.woff2","fonts/outfit-latin-800-normal.woff2","fonts.css","icons/apple-touch-icon.png","icons/icon-192.png","icons/icon-512.png","icons/icon-maskable-512.png","index.html","js/areas.js","js/audio.js","js/game.js","js/globe.js","js/places.js","js/score.js","manifest.webmanifest","maps/data.png","maps/height.png","maps/land.webp","maps/rivers.png","maps/uk.png","style.css","vendor/three.module.min.js"];
const at = (f) => new URL(f, self.registration.scope).href;
// Is a window showing this game right now?
const inPlay = async () => (await self.clients.matchAll({ type: "window", includeUncontrolled: true })).some((c) => c.url.startsWith(self.registration.scope));
// Fetch a few files at a time, fresh from the server, keeping each as it lands: progress shows, and a dropped download carries on next time.
self.addEventListener("install", (e) => {
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    const have = new Set((await cache.keys()).map((r) => r.url));
    const todo = FILES.map(at).filter((u) => !have.has(u));
    for (let i = 0; i < todo.length; i += 4) {
      await Promise.all(todo.slice(i, i + 4).map(async (u) => {
        const res = await fetch(new Request(u, { cache: "reload" }));
        if (res.status !== 200 || res.redirected) throw new Error("Could not save " + u);
        await cache.put(u, res);
      }));
    }
    // A first install starts work at once. A newer version waits while a game is being played, so nothing changes under it.
    if (!(self.registration.active && (await inPlay()))) await self.skipWaiting();
  })());
});
self.addEventListener("message", (e) => {
  if (e.data === "classmate:activate-if-idle") e.waitUntil(inPlay().then((busy) => busy || self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith("pindrop-") && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
// Serve the saved copy straight away, and refresh it in the background when online.
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(CACHE).then(async (cache) => {
    const hit = await cache.match(e.request, { ignoreSearch: true });
    const fresh = fetch(e.request).then((res) => { if (res && res.status === 200 && !res.redirected && res.type === "basic") cache.put(e.request, res.clone()).catch(() => {}); return res; }).catch(() => hit);
    return hit || fresh;
  }));
});
