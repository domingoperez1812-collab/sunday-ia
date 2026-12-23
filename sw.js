const CACHE = 'sunday-ia-v19.0';
const PAGE = new URL('./index.html',self.registration.scope).href;
const ALT_PAGE = new URL('./app-v19.html',self.registration.scope).href;
const OLD_PAGE = new URL("./app-v18.html",self.registration.scope).href;
const VERSION = '19.0';
const ASSETS = ['./index.html','./app-v19.html','./app-v18.html','./styles.css?v=19.0','./app.js?v=19.0','./sunday-icon-192.png','./sunday-icon-512.png','./manifest.webmanifest','./accounts.js?v=19.0','./firebase-config.js?v=19.0','./sync.js?v=19.0','./workbench.js?v=19.0','./release.js?v=19.0','./otter-logo.svg','./otter-3d-ready.png','./otter-3d-working.png','./otter-3d-review.png','./otter-3d-error.png','./otter-3d-listening.png','./otter-3d-reply.png','./otter-3d-blink.png','./otter-3d-happy.png','./sunday_escritorio.py','./automation.js?v=19.0','./studio.js?v=19.0','./session.js?v=19.0','./session-worker.js?v=17.0','./ai-connect.js?v=19.0'];
const STATIC = new Set(ASSETS.map(x=>new URL(x,self.registration.scope).href));
self.addEventListener('install',e=>e.waitUntil((async()=>{
  const cache=await caches.open(CACHE);
  await cache.addAll(ASSETS.map(x=>new Request(new URL(x,self.registration.scope),{cache:'reload'})));
  await self.skipWaiting();
})()));
self.addEventListener('activate',e=>e.waitUntil((async()=>{
  for(const name of await caches.keys()){
    if(name.startsWith('sunday-ia-')&&![CACHE,'sunday-ia-v18.0','sunday-ia-v17.0','sunday-ia-v16.0.1'].includes(name))await caches.delete(name);
  }
  await self.clients.claim();
  for(const client of await self.clients.matchAll({type:'window',includeUncontrolled:true}))client.postMessage({type:'SUNDAY_ACTIVE',version:VERSION});
})()));
async function navigate(request){
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),10000);
  try{
    const result=await fetch(request,{cache:'no-store',signal:controller.signal});
    if(result.ok)return result;
    if(result.status<500)return result;
  }catch{}finally{clearTimeout(timer);}
  const target=new URL(request.url).pathname===new URL(ALT_PAGE).pathname?ALT_PAGE:PAGE;
  return (await (await caches.open(CACHE)).match(target))||Response.error();
}
self.addEventListener('fetch',e=>{
  const {request}=e;
  if(request.method!=='GET'||!request.url.startsWith(self.registration.scope))return;
  if(request.mode==='navigate'){
    const path=new URL(request.url).pathname;
    if(path===new URL(self.registration.scope).pathname||path===new URL(PAGE).pathname||(path===new URL(ALT_PAGE).pathname||path===new URL(OLD_PAGE).pathname))e.respondWith(navigate(request));
  }else if(STATIC.has(request.url)){
    e.respondWith((async()=>{
      const hit=await (await caches.open(CACHE)).match(request);
      return hit||fetch(request);
    })());
  }
});

self.addEventListener('message',e=>{if(e.data?.type==='SUNDAY_VERSION'&&e.source)e.source.postMessage({type:'SUNDAY_ACTIVE',version:VERSION});});
