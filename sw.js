// ============================================================
// Service worker Layout Peta PWA
// Aturan:
//  - Koneksi >= 1 Mbps  -> ambil dari internet (network-first), cache ikut diperbarui
//  - Koneksi <  1 Mbps / Data Saver / offline -> ambil dari cache (cache-first)
//  - Browser tanpa info kecepatan (Safari/iOS, Firefox) -> coba internet,
//    kalau tidak ada respons dalam TIMEOUT_MS pakai cache
// File di folder data/ : diambil SATU KALI saja (saat pertama dibuka), seterusnya selalu dari cache.
//   Data baru hanya terambil lagi jika versi CACHE di bawah dinaikkan.
// Tile Google tidak di-cache (selalu langsung dari internet).
// ============================================================
const CACHE = 'layout-peta-v12';   // NAIKKAN versi ini setiap kali file di folder data/ atau daftar ASSETS berubah
const MIN_MBPS = 1;
const TIMEOUT_MS = 5000;
const ASSETS = ['./', 'index.html', 'manifest.json', 'icon.svg', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'data/kawasan_hutan.js', 'data/desa.js', 'data/tora.js', 'lib/pdf-lib.min.js', 'lib/modern-screenshot.js'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// true = cepat, false = lambat/hemat data/offline, null = browser tidak memberi info
function koneksiCepat() {
  if (!self.navigator.onLine) return false;
  const c = self.navigator.connection;
  if (!c || typeof c.downlink !== 'number') return null;
  if (c.saveData) return false;
  return c.downlink >= MIN_MBPS;
}

// file aplikasi sendiri + library dari CDN boleh di-cache
function bolehCache(u) {
  return u.origin === self.location.origin ||
         /(^|\.)unpkg\.com$|(^|\.)cdnjs\.cloudflare\.com$|(^|\.)jsdelivr\.net$/.test(u.hostname);
}

function dariInternet(e) {
  const req = e.request, u = new URL(req.url);
  // file sendiri: minta server cek versi terbaru (pakai ETag, hemat kuota bila tidak berubah)
  const opsi = u.origin === self.location.origin ? { cache: 'no-cache' } : undefined;
  return fetch(req, opsi).then(res => {
    if (res.ok || res.type === 'opaque') {
      const salinan = res.clone();
      e.waitUntil(caches.open(CACHE).then(c => c.put(req, salinan)));
    }
    return res;
  });
}

async function dariCache(req) {
  const hit = await caches.match(req, { ignoreSearch: true });
  if (hit) return hit;
  if (req.mode === 'navigate') return (await caches.match('./')) || caches.match('index.html');
  return undefined;
}

function batasWaktu(p, ms) {
  return new Promise((ok, gagal) => {
    const t = setTimeout(() => gagal(new Error('timeout')), ms);
    p.then(v => { clearTimeout(t); ok(v); }, err => { clearTimeout(t); gagal(err); });
  });
}

async function internetDulu(e, pakaiBatasWaktu) {
  try {
    const p = dariInternet(e);
    return await (pakaiBatasWaktu ? batasWaktu(p, TIMEOUT_MS) : p);
  } catch (err) {
    const hit = await dariCache(e.request);
    if (hit) return hit;
    throw err;
  }
}

async function cacheDulu(e) {
  return (await dariCache(e.request)) || dariInternet(e);
}

self.addEventListener('fetch', e => {
  const req = e.request, u = new URL(req.url);
  if (req.method !== 'GET' || !bolehCache(u)) return;   // tile Google dll: langsung ke internet

  // folder data/: selalu dari cache, internet hanya dipakai bila file belum ada di cache
  if (u.origin === self.location.origin && /\/data\//.test(u.pathname)) { e.respondWith(cacheDulu(e)); return; }

  const cepat = koneksiCepat();
  if (cepat === true)       e.respondWith(internetDulu(e, false));
  else if (cepat === false) e.respondWith(cacheDulu(e));
  else                      e.respondWith(internetDulu(e, true));
});