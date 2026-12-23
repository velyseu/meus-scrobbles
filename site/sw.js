// Rede primeiro; a cópia guardada entra quando não há internet, quando o servidor falha ou depois de 4 segundos.
const CACHE = "scrobbles-15";
const BASE = ["./", "estilo.css", "comum.js", "som.js", "disco.js", "telas.js", "dados.json", "diario.json", "manifest.webmanifest", "capa-192.png", "fontes/schibsted.woff2"];
self.addEventListener("install", e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(BASE)).then(() => self.skipWaiting())));
self.addEventListener("activate", e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith("scrobbles-") && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  const guardada = () => caches.match(e.request, { ignoreSearch: true });
  const rede = fetch(e.request, { cache: "no-cache" }).then(r => {
    if (r.ok) { const copia = r.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(e.request, copia))); }
    return r;
  });
  const demora = new Promise(ok => setTimeout(ok, 4000));
  e.respondWith(Promise.race([rede, demora]).catch(() => {}).then(async r => r?.ok ? r : await guardada() || r || rede));
  e.waitUntil(rede.catch(() => {}));
});
