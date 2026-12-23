/* Added Time: keeps the game on the device so it plays with no signal. */
// Classmate games share one web address, so only caches starting "addedtime-" belong to this game.
const CACHE = "addedtime-web-v3";
const FILES = [
  "./", "art/card_bronze.webp", "art/card_gold.webp", "art/card_silver.webp", "art/defend_low.webp", "art/flood_empty.webp", "art/flood_hero.webp", "art/flood_wide.webp", "art/flood_win.webp", "art/pass_above.webp", "art/shoot_behind.webp", "art/shoot_save.webp", "art/wing_side.webp", "art/wing_touch.webp", "audio/bed.mp3", "audio/cheer.mp3", "audio/fulltime.mp3", "audio/goal.mp3", "audio/groan.mp3", "audio/kick.mp3", "audio/touch1.mp3", "audio/touch2.mp3", "audio/touch3.mp3", "audio/whistle.mp3", "fonts.css", "icons/apple-touch-icon.png", "icons/icon-192.png", "icons/icon-512.png", "icons/icon-maskable-512.png", "index.html", "js/app.js", "js/art.js", "js/art3d.js", "js/audio.js", "js/columns.js", "js/crowd.js", "js/defend.js", "js/defend3d.js", "js/flight.js", "js/game.js", "js/goals.js", "js/lines.js", "js/packs.js", "js/parties.js", "js/pass.js", "js/pass3d.js", "js/pitch3d.js", "js/players.js", "js/quiz.js", "js/render3d.js", "js/season.js", "js/share.js", "js/shoot.js", "js/store.js", "js/teams.js", "js/years.js", "manifest.webmanifest", "models/body.jpg", "models/body_n.jpg", "models/env.jpg", "models/fans.jpg", "models/fans_m.png", "models/grass_n.jpg", "models/hair.png", "models/head_n.jpg", "models/moves.json", "models/party.json", "models/player.json", "models/girl.json", "models/girl_body.jpg", "models/girl_body_n.jpg", "models/girl_scalp.jpg", "models/girl_hair.png", "models/girl_head_n.jpg", "models/scalp.jpg", "models/waits.json", "season.css", "style.css", "vendor/jsm/loaders/GLTFLoader.js", "vendor/jsm/postprocessing/EffectComposer.js", "vendor/jsm/postprocessing/MaskPass.js", "vendor/jsm/postprocessing/OutputPass.js", "vendor/jsm/postprocessing/Pass.js", "vendor/jsm/postprocessing/RenderPass.js", "vendor/jsm/postprocessing/ShaderPass.js", "vendor/jsm/postprocessing/UnrealBloomPass.js", "vendor/jsm/shaders/CopyShader.js", "vendor/jsm/shaders/LuminosityHighPassShader.js", "vendor/jsm/shaders/OutputShader.js", "vendor/jsm/utils/BufferGeometryUtils.js", "vendor/three.module.min.js",
];
self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith("addedtime-") && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())
  );
});
// Serve the saved copy straight away, and refresh it in the background when online.
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(
    caches.open(CACHE).then(async (cache) => {
      const hit = await cache.match(e.request, { ignoreSearch: true });
      const fresh = fetch(e.request).then((res) => { if (res && res.ok) cache.put(e.request, res.clone()); return res; }).catch(() => hit);
      return hit || fresh;
    })
  );
});
