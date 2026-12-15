// In Full Swing service worker: keeps the app shell in Cache Storage so the game starts with no network.
// launch.js registers it with scope "./". A plain classic worker (no modules, no importScripts), so every browser runs it.
// VERSION must equal VERSION in js/config.js (qa/vr/pwa.mjs checks it). A new VERSION makes a new cache and drops the old one.

const VERSION = "2.3.1";
const PREFIX = "fullswing-";
const CACHE = PREFIX + VERSION;

/* ---------------- the app shell ---------------- */
// Paths are relative to this file (/vr/). Keep JS in step with the files in js/: pwa.mjs fails when one is missing on
// disk or when a file in js/ is not listed here.
const JS = ["skyline-moves.js", "skyline-cues.js", "skyline-audio.js", "skyline-street.js", "strand.js", "skyline.js", "district.js", "config.js", "motion.js", "main.js", "playturn.js", "frame-metrics.js", "render-scale.js", "xr.js", "desktop.js", "mobile.js", "city.js", "physics.js", "cityview.js", "rope.js", "hands.js", "comfort.js", "game.js", "audio.js", "ui.js", "portal.js", "comic.js", "fx.js", "hero.js", "flatcam.js", "target.js", "cutscene.js", "street.js", "streetview.js", "bloom.js", "combat.js", "cars.js", "jobs.js", "actionview.js", "actionhud.js"];
const LIB = ["three.module.min.js", "three.core.min.js", "addons/loaders/GLTFLoader.js", "addons/utils/BufferGeometryUtils.js", "addons/utils/SkeletonUtils.js"];
const PRECACHE = [
  "./index.html",
  "./launch.js",
  "./skyline.html",
  "./mission-controls.css",
  "./manifest.webmanifest",
  "./models/cn-tower.glb",
  "./models/cars/muscle.glb",
  "./models/cars/hatchback.glb",
  "./models/cars/van.glb",
  "./models/cars/muscle-ink.glb",
  "./models/cars/hatchback-ink.glb",
  "./models/cars/van-ink.glb",
  "./privacy.html",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/maskable-512.png",
  "./fonts/bungee-400.woff2",
  "./fonts/bangers-400.woff2",
  "./fonts/barlow-condensed-500.woff2",
  "./fonts/barlow-condensed-700.woff2",
  "./fonts/barlow-condensed-800.woff2",
  "./art/sky.webp",
  "./art/windows.webp",
  "./art/murals.webp",
  "./art/rooms.webp",
  "./art/words.webp",
  "./art/words.json",
  "./art/cutscene/city.webp",
  "./art/cutscene/king.webp",
  "./art/cutscene/clogs.webp",
  "./art/cutscene/king-awake.webp",
  "./art/cutscene/finale.webp",
  "./anim/locomotion.json",
  "./anim/brute-charge.json",
  ...JS.map((f) => "./js/" + f),
  ...LIB.map((f) => "./lib/" + f),
  "/wild/models/king.glb",
  "/wild/models/crew5.glb",
  "/arcade/analytics.js", // the arcade-wide play counter (index.html loads it): offline it must load from the cache
];
const INDEX = new URL("./index.html", self.location.href).href;

/* ---------------- install and activate ---------------- */
self.addEventListener("install", (e) => {
  // cache: "reload" skips the HTTP cache, so a new version never precaches stale files
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(PRECACHE.map(u => new Request(u, { cache: "reload" })));
    // Builds before 2.0 have no update button. Activate for their next
    // navigation. Newer clients accept from a menu or after all tabs close.
    const legacy = (await caches.keys()).some(k => k.startsWith(PREFIX + "1."));
    if (legacy) await self.skipWaiting();
  })());
});

self.addEventListener("message", (e) => {
  if (e.data === "activate") e.waitUntil(self.skipWaiting());
});

self.addEventListener("activate", (e) => {
  // drop only our own old caches: other games on this origin may keep their own
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith(PREFIX) && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

/* ---------------- fetch: one immutable release ---------------- */
// Same-origin GET only. Cross-origin requests (the IWER emulator on ?emulate) and range requests go to the network untouched.
self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET" || req.headers.has("range")) return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith("/api/")) return;
  const nav = req.mode === "navigate";
  // /vr/ and /vr/?source=pwa both mean index.html
  const key = nav && url.pathname.endsWith("/") ? new URL(url.pathname + "index.html", url).href : req;
  e.respondWith(serve(req, key, nav));
});

async function serve(req, key, nav) {
  // Updating individual modules in the background can combine two
  // incompatible builds. Only a complete installation replaces the shell.
  const cache = await caches.open(CACHE);
  const hit = await cache.match(key, { ignoreSearch: nav });
  if (hit) return nav ? plain(hit) : hit;
  try {
    return await fetch(req);
  } catch (err) {
    // offline and not cached: a page falls back to the game, anything else fails as it would without us
    if (nav) {
      const shell = await cache.match(INDEX);
      if (shell) return plain(shell);
    }
    throw err;
  }
}

// The browser refuses a redirected response for a page load, so copy one (if a host ever redirected index.html) without the flag
function plain(res) {
  return res.redirected ? new Response(res.body, { status: res.status, statusText: res.statusText, headers: res.headers }) : res;
}
