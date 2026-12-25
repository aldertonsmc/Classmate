/* Glad 2 Win: keeps the whole game on the device so it plays with no signal. Written by a script from the folder's contents. */
// Classmate games share one web address, so only caches starting "glad2win-" belong to this game.
const CACHE = "glad2win-web-v1";
const BYTES = 35003245;
const FILES = ["./","CREDITS.txt","art/a-key.webp","art/a-play.webp","art/bmx.webp","art/crew_c1.webp","art/crew_c1_full.webp","art/crew_c2.webp","art/crew_c2_full.webp","art/crew_c3.webp","art/crew_c3_full.webp","art/crew_c4.webp","art/crew_c4_full.webp","art/crew_lineup.webp","art/ground_alpine_dirt_diff.jpg","art/ground_dirt_diff.jpg","art/ground_dirt_nor.jpg","art/ground_laterite_diff.jpg","art/ground_laterite_nor.jpg","art/ground_meadow_diff.jpg","art/ground_sand_diff.jpg","art/ground_wetsand_diff.jpg","art/logo_glad2win.png","art/logo_glad2win.svg","art/logo_glad2win_stacked.png","art/logo_glad2win_stacked.svg","art/mx.webp","art/mx_graphic_mask.png","art/scooter.webp","css/r2.css","css/r3.css","css/r6.css","css/shell.css","fonts/barlow-condensed-latin-600-normal.woff2","fonts/barlow-condensed-latin-800-italic.woff2","fonts/barlow-latin-400-normal.woff2","fonts/barlow-latin-600-normal.woff2","icons/icon-192.png","icons/icon-512.png","icons/icon.svg","icons/maskable-192.png","icons/maskable-512.png","index.html","js/app.js","js/audio.js","js/classmate.js","js/fx.js","js/game.js","js/garage3d.js","js/hud.js","js/input.js","js/physics.js","js/questions.js","js/rider.js","js/store.js","js/track.js","js/tracks/index.js","js/tracks/pars.js","js/workshop.js","js/world.js","manifest.webmanifest","models/bmx.glb","models/bmx_lod.glb","models/crew_head_c1.glb","models/crew_head_c2.glb","models/crew_head_c3.glb","models/crew_head_c4.glb","models/env_arch.glb","models/env_flag.glb","models/env_gate.glb","models/env_gum_a.glb","models/env_gum_b.glb","models/env_gum_c.glb","models/env_podium.glb","models/env_rock_a.glb","models/env_rock_b.glb","models/env_spinifex.glb","models/env_termite.glb","models/env_tyres.glb","models/env_windmill.glb","models/graphic.js","models/manifest.json","models/mx.glb","models/mx_lod.glb","models/rider_bmx_attack.glb","models/rider_bmx_attack_lod.glb","models/rider_bmx_barspin.glb","models/rider_bmx_cheer.glb","models/rider_bmx_crash.glb","models/rider_bmx_jump.glb","models/rider_bmx_jump_lod.glb","models/rider_bmx_nofoot.glb","models/rider_bmx_nohander.glb","models/rider_bmx_stand.glb","models/rider_bmx_superman.glb","models/rider_bmx_tabletop.glb","models/rider_bmx_tailwhip.glb","models/rider_bmx_tuck.glb","models/rider_mx_attack.glb","models/rider_mx_attack_lod.glb","models/rider_mx_barhop.glb","models/rider_mx_cancan.glb","models/rider_mx_cheer.glb","models/rider_mx_cliffhanger.glb","models/rider_mx_crash.glb","models/rider_mx_heelclicker.glb","models/rider_mx_jump.glb","models/rider_mx_jump_lod.glb","models/rider_mx_nacnac.glb","models/rider_mx_nohander.glb","models/rider_mx_seated.glb","models/rider_mx_stand.glb","models/rider_mx_superman.glb","models/rider_mx_whip.glb","models/rider_scooter_attack.glb","models/rider_scooter_attack_lod.glb","models/rider_scooter_barspin.glb","models/rider_scooter_cheer.glb","models/rider_scooter_crash.glb","models/rider_scooter_jump.glb","models/rider_scooter_jump_lod.glb","models/rider_scooter_kickless.glb","models/rider_scooter_nofoot.glb","models/rider_scooter_nohander.glb","models/rider_scooter_stand.glb","models/rider_scooter_superman.glb","models/rider_scooter_tailwhip.glb","models/rider_stand_cheer.glb","models/rider_stand_idle.glb","models/scooter.glb","models/scooter_lod.glb","vendor/jsm/loaders/GLTFLoader.js","vendor/jsm/utils/BufferGeometryUtils.js","vendor/three.module.min.js"];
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
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith("glad2win-") && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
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
