/* Service worker do app Coleta GNSS.
   - Guarda o app (página, manifesto, ícones e Leaflet) para abrir sem internet.
   - Página: rede primeiro (recebe atualizações), cache se estiver offline.
   - Blocos de mapa (Esri, Google, OSM) NÃO são guardados: vão sempre à rede,
     respeitando as condições de uso dos provedores.
   Ao publicar uma nova versão do index.html, aumente VERSAO. */
const VERSAO = 'coleta-gnss-v3';
const APP = [
  './',
  './index.html',
  './manifest.json',
  './icon-192.png',
  './icon-512.png',
  './icon-maskable-512.png',
  './apple-touch-icon.png',
  './favicon-32.png'
];
const CDN = [
  'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.css',
  'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.js'
];
const TILES = /arcgisonline\.com|google\.com\/vt|tile\.openstreetmap\.org/;

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open(VERSAO);
    // um arquivo ausente não pode impedir a instalação
    await Promise.all(APP.concat(CDN).map(u =>
      c.add(new Request(u, { cache: 'reload' })).catch(err => console.warn('SW: não guardou', u, err))));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== VERSAO) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (TILES.test(url.href)) return;                 // mapa: sempre da rede

  if (req.mode === 'navigate') {                    // página: rede, depois cache
    e.respondWith((async () => {
      try {
        const r = await fetch(req);
        const c = await caches.open(VERSAO);
        c.put('./index.html', r.clone());
        return r;
      } catch (_) {
        return (await caches.match('./index.html')) || (await caches.match('./')) ||
          new Response('<h1>Sem conexão</h1><p>Abra o app uma vez com internet.</p>',
            { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
      }
    })());
    return;
  }

  if (url.origin === location.origin || CDN.includes(url.href)) {   // arquivos do app: cache, atualiza em segundo plano
    e.respondWith((async () => {
      const c = await caches.open(VERSAO);
      const hit = await c.match(req, { ignoreSearch: url.origin === location.origin });
      const net = fetch(req).then(r => { if (r && r.ok) c.put(req, r.clone()); return r; }).catch(() => null);
      return hit || (await net) || new Response('', { status: 504 });
    })());
  }
});
