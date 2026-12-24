/* Cube Cracker: keeps the whole game on the device so it plays with no signal. Written by a script from the folder's contents. */
// Classmate games share one web address, so only caches starting "cubecracker-" belong to this game.
const CACHE = "cubecracker-web-v3";
const BYTES = 2659525;
const FILES = ["./","CREDITS.txt","art/studio_small_08_512.hdr","fonts/chakra-petch-latin-500-normal.woff2","fonts/chakra-petch-latin-600-normal.woff2","fonts/chakra-petch-latin-700-normal.woff2","fonts/outfit-latin-400-normal.woff2","fonts/outfit-latin-500-normal.woff2","fonts/outfit-latin-600-normal.woff2","fonts/outfit-latin-700-normal.woff2","fonts/outfit-latin-800-normal.woff2","fonts.css","icons/apple-touch-icon.png","icons/icon-192.png","icons/icon-512.png","icons/icon-maskable-512.png","index.html","js/app.js","js/audio.js","js/config.js","js/cube.js","js/learn.js","js/questions.js","js/scene.js","js/share.js","js/solve.js","js/store.js","js/ui.js","manifest.webmanifest","style.css","vendor/RGBELoader.js","vendor/RoundedBoxGeometry.js","vendor/three.module.min.js"];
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
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith("cubecracker-") && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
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
