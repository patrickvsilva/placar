// Mude a versão se a lista de arquivos mudar.
const CACHE = 'placar-v3';

const ASSETS = [
  './',
  './index.html',
  './regras.html',
  './style.css',
  './results.js',
  './volleyball.js',
  './beach-tennis.js',
  './app.js',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png',
];

self.addEventListener('install', (event) => {
  const requests = ASSETS.map((url) => new Request(url, { cache: 'reload' }));
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(requests)));
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      // Só caches do placar: o Cache Storage é compartilhado com os outros sites em patrickvsilva.github.io.
      Promise.all(keys.filter((k) => k.startsWith('placar-') && k !== CACHE).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

// Rede primeiro (sempre a versão mais nova), cache como reserva para uso offline.
// 'no-cache' confere cada arquivo com o servidor. Sem isso, o cache HTTP do GitHub Pages
// (10 min) pode misturar arquivos de versões diferentes logo após uma publicação.
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  event.respondWith(
    fetch(event.request, { cache: 'no-cache' })
      .then((response) => {
        if (response.ok && new URL(event.request.url).origin === self.location.origin) {
          const copy = response.clone();
          caches.open(CACHE).then((cache) => cache.put(event.request, copy));
        }
        return response;
      })
      .catch(() => caches.match(event.request, { ignoreSearch: true }))
  );
});
