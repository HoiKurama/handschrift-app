/* Offline (nur auf der Website, nicht in Claude): Beim ersten Besuch werden alle Teile der App abgelegt.
   Mit Netz kommt alles frisch, ohne Netz oder nach 3 Sekunden aus dem Speicher. Die Handschrift liegt in IndexedDB und kommt hier nie vorbei. */
const SPEICHER = "handschrift-1";
const TEILE = ["./", "lebendig.js", "ersatz.js", "lernen.js", "schreiben.js", "ausgabe.js", "ersatzschrift.json", "grund.json", "manifest.webmanifest", "icon-180.png"];
self.addEventListener("install", e => { self.skipWaiting(); e.waitUntil(caches.open(SPEICHER).then(c => c.addAll(TEILE))); });
self.addEventListener("activate", e => e.waitUntil(caches.keys().then(l => Promise.all(l.filter(n => n.startsWith("handschrift-") && n !== SPEICHER).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener("fetch", e => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin) return;
  const netz = () => fetch(e.request).then(async r => { if (r.ok) { const k = r.clone(); (await caches.open(SPEICHER)).put(e.request, k); } return r; });
  const ablage = () => caches.match(e.request, { ignoreSearch: true }).then(r => r || (e.request.mode === "navigate" ? caches.match("./") : undefined));
  // Seite und Teile gehören zusammen: solange Netz da ist, alles frisch; ohne Netz oder nach 3 s alles aus dem Speicher
  e.respondWith((async () => {
    const n = netz(); n.catch(() => {});
    const schnell = await Promise.race([n.catch(() => null), new Promise(ok => setTimeout(ok, 3000, null))]);
    return schnell || await ablage() || n;
  })());
});
