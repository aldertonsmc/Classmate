/* Pin Drop: keeps the game on the device so it plays with no signal. */
// Classmate games share one web address, so only caches starting "pindrop-" belong to this game.
const CACHE = "pindrop-web-v3";
const FILES = ["./", "fonts.css","fonts/dm-sans-latin-400-normal.woff2","fonts/dm-sans-latin-500-normal.woff2","fonts/dm-sans-latin-700-normal.woff2","fonts/outfit-latin-600-normal.woff2","fonts/outfit-latin-700-normal.woff2","fonts/outfit-latin-800-normal.woff2","icons/apple-touch-icon.png","icons/icon-192.png","icons/icon-512.png","icons/icon-maskable-512.png","index.html","js/audio.js","js/game.js","js/globe.js","js/places.js","manifest.webmanifest","maps/data.png","maps/height.png","maps/land.webp","maps/rivers.png","maps/uk.png","style.css","vendor/three.module.min.js"];
self.addEventListener("install", (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener("activate", (e) => { e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith("pindrop-") && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
// Serve the saved copy straight away, and refresh it in the background when online.
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(CACHE).then(async (cache) => { const hit = await cache.match(e.request, { ignoreSearch: true }); const fresh = fetch(e.request).then((res) => { if (res && res.ok) cache.put(e.request, res.clone()); return res; }).catch(() => hit); return hit || fresh; }));
});
