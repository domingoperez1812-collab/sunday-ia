"use strict";
(() => {
 const p=new URLSearchParams(location.search), codes=p.getAll("code"),states=p.getAll("state");
 history.replaceState(null,"",location.pathname);
 const b=document.getElementById("callbackReturn"),s=document.getElementById("callbackStatus");
 if(codes.length!==1||states.length!==1||!/^[A-Za-z0-9._~-]{8,1024}$/.test(codes[0])||!/^[A-Za-z0-9_-]{43}$/.test(states[0])){s.textContent="No se recibió una conexión válida. Regresa a Sunday e inténtalo nuevamente.";return;}
 let callback="sundayia-orbit://openrouter/callback?"+new URLSearchParams({code:codes[0],state:states[0]});
 s.textContent="La autorización está lista. Abre Sunday para completar la conexión de forma segura.";
 b.disabled=false;b.onclick=()=>{if(!callback)return;const next=callback;callback="";b.disabled=true;location.assign(next);};
})();
