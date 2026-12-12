/* Minhas Anotações — service worker.
   Fica na raiz do app (ao lado do index.html) para controlar a página inteira
   e o Chrome reconhecer o site como instalável no Android.
   Estratégia: rede primeiro para a página e o manifest (atualizações chegam
   sozinhas ao abrir o app com internet); cache primeiro para ícones/assets.
   Chamadas para outros domínios (Google Drive, login, fontes) passam direto. */
var CACHE = 'minhas-anotacoes-v1';
var SHELL = [
  './',
  './index.html',
  './assets/manifest.webmanifest',
  './assets/icon-48.png',
  './assets/icon-72.png',
  './assets/icon-96.png',
  './assets/icon-144.png',
  './assets/icon-192.png',
  './assets/icon-512.png',
  './assets/icon-maskable-512.png',
  './assets/apple-touch-icon.png',
  './assets/favicon-32.png',
  './assets/favicon-16.png'
];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE).then(function (cache) {
      /* um arquivo que falhe não pode derrubar a instalação inteira */
      return Promise.all(SHELL.map(function (url) {
        return cache.add(url).catch(function () {});
      }));
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (key) {
        return key === CACHE ? null : caches.delete(key);
      }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (event) {
  var req = event.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  if (url.origin !== self.location.origin) return; /* Google e fontes: direto na rede */

  var isPage = req.mode === 'navigate' ||
    url.pathname.endsWith('/') ||
    url.pathname.endsWith('/index.html') ||
    url.pathname.endsWith('.webmanifest');

  if (isPage) {
    /* rede primeiro: versão nova publicada aparece ao abrir; sem internet, usa o cache */
    event.respondWith(
      fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' }).then(function (res) {
        if (res && res.ok) {
          var copy = res.clone();
          caches.open(CACHE).then(function (cache) {
            cache.put(req.mode === 'navigate' ? './index.html' : req, copy);
          });
        }
        return res;
      }).catch(function () {
        return caches.match(req, { ignoreSearch: true }).then(function (hit) {
          return hit || caches.match('./index.html');
        });
      })
    );
    return;
  }

  /* ícones e demais arquivos do app: cache primeiro, atualiza em segundo plano */
  event.respondWith(
    caches.match(req).then(function (hit) {
      var network = fetch(req).then(function (res) {
        if (res && res.ok) {
          var copy = res.clone();
          caches.open(CACHE).then(function (cache) { cache.put(req, copy); });
        }
        return res;
      }).catch(function () { return hit; });
      return hit || network;
    })
  );
});
