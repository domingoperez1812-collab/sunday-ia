const CACHE = 'sunday-ia-v15';
const ASSETS = ['./','./index.html','./styles.css','./styles.css?v=15','./app.js','./app.js?v=15','./sunday-icon-192.png','./sunday-icon-512.png','./manifest.webmanifest','./accounts.js?v=15','./firebase-config.js?v=15','./sync.js?v=15'];
self.addEventListener('install', e => e.waitUntil((async()=>{
  const c = await caches.open(CACHE);
  await c.addAll(ASSETS.map(p=>new Request(p,{cache:'reload'})));
  await self.skipWaiting();
})()));
self.addEventListener('activate', e => e.waitUntil((async()=>{
  for(const k of await caches.keys()) if(k.startsWith('sunday-ia-') && k!==CACHE) await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener('fetch', e=>{
  if(e.request.method!=='GET'||!e.request.url.startsWith(self.registration.scope)) return;
  e.respondWith((async()=>{
    const c=await caches.open(CACHE);
    try {
      const r=await fetch(e.request,{cache:'no-cache'});
      if(r.ok && r.type==="basic") await c.put(e.request,r.clone());
      return r;
    } catch(err) {
      const cached=await c.match(e.request);
      if(cached) return cached;
      if(e.request.mode==='navigate') return (await c.match('./index.html'))||Response.error();
      return Response.error();
    }
  })());
});
