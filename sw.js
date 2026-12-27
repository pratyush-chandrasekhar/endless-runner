// OFFLINE PLAY. A "service worker" is a small script the browser keeps and runs
// between the page and the internet. On the first visit it stores every file of
// the game. Later, with no internet, it answers from that store.
//
// When you change a picture, model or library, raise VERSION, or players keep the old one.
const VERSION = "runner-2";
const FILES = [
  "./", "index.html", "manifest.json", "CREDITS.txt",
  "kit.js", "characters.js", "city.js", "weather.js", "sound.js", "places.js", "scene.js",
  "shop.js", "goals.js", "settings.js", "share.js", "game.js",
  "lib/engine.min.js", "lib/sunset.exr", "lib/baloo2-600.woff2", "lib/baloo2-800.woff2",
  "models/man.bin", "models/man-brows.webp", "models/man-clothes-normal.webp", "models/man-clothes.webp",
  "models/man-eyes.webp", "models/man-hair.webp", "models/man-lashes.webp", "models/man-shoes.webp", "models/man-skin.webp",
  "textures/gravel-arm.webp", "textures/gravel-diff.webp", "textures/gravel-nor.webp",
  "textures/paving-arm.webp", "textures/paving-diff.webp", "textures/paving-nor.webp", "textures/plaster-diff.webp",
  "icons/icon-180.png", "icons/icon-192.png", "icons/icon-512.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(VERSION).then((store) => store.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (event) => {       // throw away older versions of this game
  event.waitUntil(caches.keys()
    .then((names) => Promise.all(names.filter((name) => name.startsWith("runner-") && name !== VERSION).map((name) => caches.delete(name))))
    .then(() => self.clients.claim()));
});

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== "GET" || url.origin !== location.origin) return;
  const isBig = /\/(lib|models|textures|icons)\//.test(url.pathname);
  event.respondWith(isBig ? storeFirst(event.request) : internetFirst(event.request));
});
// Big files hardly ever change: use the stored copy, it is instant.
async function storeFirst(request) {
  return (await caches.match(request, { ignoreSearch: true })) || fetch(request);
}
// The code changes often: ask the internet, and use the stored copy without it.
async function internetFirst(request) {
  const store = await caches.open(VERSION);
  try {
    const fresh = await fetch(request);
    if (fresh.ok) store.put(request, fresh.clone()).catch(() => {});
    return fresh;
  } catch (error) {
    const kept = await store.match(request, { ignoreSearch: true });
    if (kept) return kept;
    throw error;
  }
}
