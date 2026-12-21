// Offline-Betrieb.
// App-Dateien: mit Netz immer die neue Fassung, ohne Netz (oder wenn es zu lange dauert) die gespeicherte.
// Java und JARs (gross, aendern sich nicht): einmal laden (js/offline.js), dann aus dem Speicher,
// auch als Teilstuecke (Range), denn java-web liest die JARs stueckweise.
const APP = 'ramz-app-2';
const JAVA = 'ramz-java-0.1.3'; // gleicher Name wie in js/offline.js

const SHELL = [
  './', 'index.html', 'manifest.webmanifest', 'engine.js',
  'css/tokens.css', 'css/ide.css', 'css/toast.css', 'css/app.css',
  'js/icons.js', 'js/toast.js', 'js/offline.js', 'js/editor.js',
  'fonts/jetbrains-mono-latin-400-normal.woff2',
  'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png',
  'vendor/codemirror/codemirror.js', 'vendor/codemirror/clike.js', 'vendor/codemirror/matchbrackets.js',
  'vendor/codemirror/closebrackets.js', 'vendor/codemirror/active-line.js', 'vendor/codemirror/searchcursor.js', 'vendor/codemirror/show-hint.js',
  'test.html', 'test.js', 'tests.js', 'style.css',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(APP).then((cache) => cache.addAll(SHELL.map((url) => new Request(url, { cache: 'reload' })))));
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith('ramz-') && k !== APP && k !== JAVA).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET' && request.method !== 'HEAD') return;
  const url = new URL(request.url);
  if (!url.href.startsWith(self.registration.scope)) return;
  const path = url.href.slice(self.registration.scope.length);
  if (path.startsWith('vergleich/')) return;
  event.respondWith(/^(vendor\/java-web|lib)\//.test(path) ? java(request) : app(request, event));
});

async function app(request, event) {
  const cache = await caches.open(APP);
  const stored = () => cache.match(request, { ignoreSearch: true });
  if (request.method === 'HEAD') return fetch(request);
  const fresh = fetch(request, { cache: 'no-cache' });
  // Gleich anmelden: auch wenn die gespeicherte Fassung schneller war, wird die neue noch gespeichert.
  event.waitUntil(fresh.then((response) => (response.status === 200 ? cache.put(request, response.clone()) : null)).catch(() => {}));
  const slow = new Promise((resolve) => setTimeout(resolve, 3000)).then(stored);
  try {
    return (await Promise.race([fresh, slow])) || (await fresh);
  } catch (error) {
    const hit = await stored();
    if (hit) return hit;
    throw error;
  }
}

// Gespeicherte Dateien einmal als Blob oeffnen, Teilstuecke werden daraus geschnitten.
const blobs = new Map();
async function stored(url) {
  if (!blobs.has(url)) {
    const cache = await caches.open(JAVA);
    const hit = await cache.match(url);
    if (!hit) return null;
    blobs.set(url, { blob: await hit.blob(), type: hit.headers.get('content-type') || 'application/octet-stream' });
  }
  return blobs.get(url);
}

async function java(request) {
  const hit = await stored(request.url);
  if (!hit) return fetch(request);
  const size = hit.blob.size;
  const headers = { 'content-type': hit.type, 'accept-ranges': 'bytes', 'content-length': String(size) };
  if (request.method === 'HEAD') return new Response(null, { status: 200, headers });
  const range = /^bytes=(\d+)-(\d*)$/.exec(request.headers.get('range') || '');
  if (!range) return new Response(hit.blob, { status: 200, headers });
  const from = Number(range[1]);
  const to = range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
  if (from > to) return new Response(null, { status: 416, headers: { 'content-range': `bytes */${size}` } });
  headers['content-range'] = `bytes ${from}-${to}/${size}`;
  headers['content-length'] = String(to - from + 1);
  return new Response(hit.blob.slice(from, to + 1), { status: 206, headers });
}
