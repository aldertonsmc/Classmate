/* Added Time: keeps the whole game on the device so it plays with no signal. Written by a script from the folder's contents. */
// Classmate games share one web address, so only caches starting "addedtime-" belong to this game.
const CACHE = "addedtime-web-v7";
const BYTES = 13709988;
const FILES = ["./","CREDITS.txt","art/card_bronze.webp","art/card_gold.webp","art/card_silver.webp","art/defend_low.webp","art/flood_empty.webp","art/flood_hero.webp","art/flood_wide.webp","art/flood_win.webp","art/pass_above.webp","art/shoot_behind.webp","art/shoot_save.webp","art/wing_side.webp","art/wing_touch.webp","audio/bed.mp3","audio/cheer.mp3","audio/fulltime.mp3","audio/goal.mp3","audio/groan.mp3","audio/kick.mp3","audio/touch1.mp3","audio/touch2.mp3","audio/touch3.mp3","audio/whistle.mp3","fonts.css","icons/apple-touch-icon.png","icons/icon-192.png","icons/icon-512.png","icons/icon-maskable-512.png","index.html","js/app.js","js/art.js","js/art3d.js","js/audio.js","js/columns.js","js/crowd.js","js/defend.js","js/defend3d.js","js/flight.js","js/game.js","js/goals.js","js/lines.js","js/packs.js","js/parties.js","js/pass.js","js/pass3d.js","js/pitch3d.js","js/players.js","js/quiz.js","js/render3d.js","js/season.js","js/share.js","js/shoot.js","js/store.js","js/teams.js","js/years.js","manifest.webmanifest","models/body.jpg","models/body_n.jpg","models/env.jpg","models/fans.jpg","models/fans_m.png","models/girl.json","models/girl_body.jpg","models/girl_body_n.jpg","models/girl_hair.png","models/girl_head_n.jpg","models/girl_scalp.jpg","models/grass_n.jpg","models/hair.png","models/head_n.jpg","models/moves.json","models/party.json","models/player.json","models/scalp.jpg","models/waits.json","season.css","style.css","vendor/jsm/loaders/GLTFLoader.js","vendor/jsm/postprocessing/EffectComposer.js","vendor/jsm/postprocessing/MaskPass.js","vendor/jsm/postprocessing/OutputPass.js","vendor/jsm/postprocessing/Pass.js","vendor/jsm/postprocessing/RenderPass.js","vendor/jsm/postprocessing/ShaderPass.js","vendor/jsm/postprocessing/UnrealBloomPass.js","vendor/jsm/shaders/CopyShader.js","vendor/jsm/shaders/LuminosityHighPassShader.js","vendor/jsm/shaders/OutputShader.js","vendor/jsm/utils/BufferGeometryUtils.js","vendor/three.module.min.js"];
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
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith("addedtime-") && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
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
