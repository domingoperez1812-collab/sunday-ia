const CACHE = 'sunday-ia-v17.0';
const PAGE = new URL('./index.html',self.registration.scope).href;
const ASSETS = ['./index.html','./styles.css?v=17.0','./app.js?v=17.0','./sunday-icon-192.png','./sunday-icon-512.png','./manifest.webmanifest','./accounts.js?v=17.0','./firebase-config.js?v=17.0','./sync.js?v=17.0','./workbench.js?v=17.0','./release.js?v=17.0','./otter-logo.svg','./otter-3d-ready.png','./otter-3d-working.png','./otter-3d-review.png','./otter-3d-error.png','./otter-3d-listening.png','./otter-3d-reply.png','./otter-3d-blink.png','./otter-3d-happy.png','./sunday_escritorio.py','./automation.js?v=17.0','./session.js?v=17.0','./session-worker.js?v=17.0'];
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
