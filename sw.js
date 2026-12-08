// Naikkan versi ini setiap kali index.html atau file di folder data/ diganti
const CACHE='layout-peta-v3';
const ASSETS=['./','index.html','manifest.json','icon.svg','data/kawasan_hutan.js','data/desa.js'];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url);
  if(e.request.method!=='GET'||u.hostname.endsWith('google.com'))return; // tile Google tidak di-cache
  e.respondWith(caches.match(e.request).then(hit=>hit||fetch(e.request).then(res=>{
    if(res.ok&&(u.origin===location.origin||/unpkg\.com|cdnjs\.cloudflare\.com/.test(u.hostname))){const c=res.clone();caches.open(CACHE).then(x=>x.put(e.request,c));}
    return res;})));
});
