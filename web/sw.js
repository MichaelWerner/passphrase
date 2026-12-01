/*
 * Service worker: makes the passphrase app work offline.
 *
 * On first visit all files are stored in the browser cache.
 * After that every request is answered from the cache immediately
 * ("stale-while-revalidate"), and a fresh copy is fetched in the
 * background when online, so changes show up on the next start.
 *
 * Bump VERSION when files are added or removed below.
 */

const VERSION = "v1";
const CACHE = `passphrase-${VERSION}`;

const FILES = [
    "./",
    "./index.html",
    "./passphrase.js",
    "./style.css",
    "./manifest.webmanifest",
    "./icons/icon-180.png",
    "./icons/icon-192.png",
    "./icons/icon-512.png",
    "../wordlist-german.txt",
];

self.addEventListener("install", (event) => {
    event.waitUntil(
        caches.open(CACHE)
            .then((cache) => cache.addAll(FILES))
            .then(() => self.skipWaiting())
    );
});

self.addEventListener("activate", (event) => {
    // remove caches from older versions
    event.waitUntil(
        caches.keys()
            .then((keys) => Promise.all(
                keys.filter((key) => key.startsWith("passphrase-") && key !== CACHE)
                    .map((key) => caches.delete(key))
            ))
            .then(() => self.clients.claim())
    );
});

self.addEventListener("fetch", (event) => {
    const request = event.request;
    if (request.method !== "GET" || new URL(request.url).origin !== self.location.origin) {
        return;
    }

    event.respondWith(
        caches.open(CACHE).then(async (cache) => {
            const cached = await cache.match(request, { ignoreSearch: true });

            const network = fetch(request)
                .then((response) => {
                    if (response.ok) {
                        cache.put(request, response.clone());
                    }
                    return response;
                })
                .catch(() => null);

            if (cached) {
                event.waitUntil(network); // refresh in the background
                return cached;
            }
            return (await network) || new Response("Offline", { status: 503, statusText: "Offline" });
        })
    );
});
