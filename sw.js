const CACHE = 'sunday-ia-v16.0.1';
const PAGE = new URL('./index.html',self.registration.scope).href;
const ASSETS = ['./index.html','./styles.css?v=16.0','./app.js?v=16.0','./sunday-icon-192.png','./sunday-icon-512.png','./manifest.webmanifest','./accounts.js?v=16.0','./firebase-config.js?v=16.0','./sync.js?v=16.0','./workbench.js?v=16.0','./release.js?v=16.0','./otter-ready.png','./otter-working.png','./otter-review.png','./otter-error.png','./otter-listening.png','./otter-reply.png','./otter-blink.png','./sunday_escritorio.py'];
const STATIC = new Set(ASSETS.map(x=>new URL(x,self.registration.scope).href));
self.addEventListener('install',e=>e.waitUntil((async()=>{
  const cache=await caches.open(CACHE);
  await cache.addAll(ASSETS.map(x=>new Request(new URL(x,self.registration.scope),{cache:'reload'})));
  await self.skipWaiting();
})()));
self.addEventListener('activate',e=>e.waitUntil((async()=>{
  for(const name of await caches.keys()){
    if(name.startsWith('sunday-ia-')&&name!==CACHE)await caches.delete(name);
  }
  await self.clients.claim();
})()));
async function navigate(request){
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),2500);
  try{
    const result=await fetch(request,{cache:'no-cache',signal:controller.signal});
    if(result.ok)return result;
    if(result.status<500)return result;
  }catch{}finally{clearTimeout(timer);}
  return (await (await caches.open(CACHE)).match(PAGE))||Response.error();
}
self.addEventListener('fetch',e=>{
  const {request}=e;
  if(request.method!=='GET'||!request.url.startsWith(self.registration.scope))return;
  if(request.mode==='navigate'){
    const path=new URL(request.url).pathname;
    if(path===new URL(self.registration.scope).pathname||path===new URL(PAGE).pathname)e.respondWith(navigate(request));
  }else if(STATIC.has(request.url)){
    e.respondWith((async()=>{
      const hit=await (await caches.open(CACHE)).match(request);
      return hit||fetch(request);
    })());
  }
});
