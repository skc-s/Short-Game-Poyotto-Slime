/* ショートゲーム ぽよっとスライム — service worker
   Network-first for page/shell (Monsters God pattern): installed
   home-screen apps must pick up updates. Pure cache-first leaves
   them stuck on the old version forever, so navigation + app shell
   go to the network first with a 4s timeout, falling back to cache.
   Bump CACHE_VERSION on every content push. */
'use strict';

var CACHE_VERSION = 'v4';
var CACHE_NAME = 'poyotto-slime-' + CACHE_VERSION;
var TIMEOUT_MS = 4000;

var APP_SHELL = [
  './',
  './index.html',
  './assets/manifest.webmanifest',
  './assets/favicon-32.png',
  './assets/favicon-64.png',
  './assets/apple-touch-icon.png',
  './assets/icon-192.png',
  './assets/icon-512.png',
  './assets/icon-maskable-512.png'
];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(function (cache) { return cache.addAll(APP_SHELL); })
      .then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys()
      .then(function (keys) {
        return Promise.all(keys.map(function (key) {
          return (key.indexOf('poyotto-slime-') === 0 && key !== CACHE_NAME) ? caches.delete(key) : null;
        }));
      })
      .then(function () { return self.clients.claim(); })
  );
});

function save(key, res) {
  if (res && res.ok) {
    var copy = res.clone();
    caches.open(CACHE_NAME).then(function (cache) { return cache.put(key, copy); });
  }
  return res;
}

function networkFirst(event, key) {
  var net = fetch(event.request.url, { cache: 'no-cache' }).then(function (res) { return save(key, res); });
  event.waitUntil(net.catch(function () {}));
  var timeout = new Promise(function (resolve) { setTimeout(resolve, TIMEOUT_MS); });
  return Promise.race([net.catch(function () { return null; }), timeout]).then(function (res) {
    if (res && res.ok) return res;
    return caches.match(key).then(function (cached) {
      if (cached) return cached;
      return net;
    });
  });
}

self.addEventListener('fetch', function (event) {
  var request = event.request;
  if (request.method !== 'GET') return;
  var url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  var scope = new URL(self.registration.scope);
  var isGame = url.pathname === scope.pathname || url.pathname === scope.pathname + 'index.html';
  var isShell = APP_SHELL.some(function (f) { return new URL(f, scope).pathname === url.pathname; });
  if (isGame) {
    event.respondWith(networkFirst(event, './index.html'));
  } else if (isShell) {
    event.respondWith(networkFirst(event, request.url));
  } else if (request.mode === 'navigate') {
    // Shared links like ?seed= / ?d=1 : network first, offline falls back to shell.
    event.respondWith(networkFirst(event, './index.html'));
  }
});
