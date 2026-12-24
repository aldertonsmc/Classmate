// Writes glad-2-win/sw.js with the list of every file the game needs offline, made from the folder itself.
// The same worker as the other Classmate games (see cube-cracker/sw.js), with this game's own cache word.
//   node glad-2-win/tools/make-sw.cjs            keeps the cache number (first run: glad2win-web-v1)
//   node glad-2-win/tools/make-sw.cjs --bump     raises it: do this whenever any file in the game changes after release
const fs = require("fs"), path = require("path");
const ROOT = path.resolve(__dirname, ".."), out = path.join(ROOT, "sw.js");
const NAME = "Glad 2 Win", PREFIX = "glad2win-", FIRST = 1;
// Not needed to play: the worker itself, the link-preview picture, working files, proofs, tools, test pages and the
// export notes beside each model (*.glb.json; models/manifest.json IS kept).
const SKIP = (rel) => rel === "sw.js" || rel === "icons/share.jpg" || rel === "dev.html" || rel === "js/game-stub.js"
  || /^(tools|_proof)\//.test(rel) || /\.glb\.json$/.test(rel) || /\.(bak|map|md|blend|blend1|py|log)$/.test(rel) || /(^|\/)[._]/.test(rel);
const files = [];
(function walk(dir) {
  for (const f of fs.readdirSync(dir).sort()) {
    const p = path.join(dir, f), rel = path.relative(ROOT, p).split(path.sep).join("/");
    if (fs.statSync(p).isDirectory()) walk(p); else if (!SKIP(rel)) files.push(rel);
  }
})(ROOT);
const bytes = files.reduce((a, f) => a + fs.statSync(path.join(ROOT, f)).size, 0);
let v = FIRST;
if (fs.existsSync(out)) { const m = /const CACHE = "[a-z0-9]+-web-v(\d+)"/.exec(fs.readFileSync(out, "utf8")); if (m) v = Math.max(v, +m[1] + (process.argv.includes("--bump") ? 1 : 0)); }
const sw = `/* ${NAME}: keeps the whole game on the device so it plays with no signal. Written by a script from the folder's contents. */
// Classmate games share one web address, so only caches starting "${PREFIX}" belong to this game.
const CACHE = "${PREFIX}web-v${v}";
const BYTES = ${bytes};
const FILES = ${JSON.stringify(["./", ...files])};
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
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith("${PREFIX}") && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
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
`;
fs.writeFileSync(out, sw);
console.log(`glad-2-win: ${PREFIX}web-v${v}, ${files.length + 1} entries, ${(bytes / 1048576).toFixed(2)} MB`);
