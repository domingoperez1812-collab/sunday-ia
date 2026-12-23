"use strict";
(() => {
 const el=id=>document.getElementById(id);
 const pendingKey="sunday_oauth_pkce_v19";
 const validState=x=>typeof x==="string"&&/^[A-Za-z0-9_-]{43}$/.test(x);
 const validCode=x=>typeof x==="string"&&/^[A-Za-z0-9._~-]{8,1024}$/.test(x);
 const encode=bytes=>b64(bytes).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
 const random=()=>encode(crypto.getRandomValues(new Uint8Array(32)));
 let oauth=null, exchangeBusy=false, oauthAbort=null, localSession=null, localOwner=null, localBusy=false, localAbort=null, localAvailability="unavailable";
 const opts={expectedInputs:[{type:"text",languages:["es"]}],expectedOutputs:[{type:"text",languages:["es"]}]};
 const status=t=>el("aiConnectStatus").textContent=t;
 // Consume authorization response exactly once; don't retain code or verifier across reload.
 const params=new URLSearchParams(location.search);
 if(params.has("code")||params.has("state")||params.has("error")){
   let saved=null;
   try{saved=JSON.parse(sessionStorage.getItem(pendingKey)||"null");}catch{}
   try{sessionStorage.removeItem(pendingKey);}catch{}
   const codes=params.getAll("code"),states=params.getAll("state");
   history.replaceState(history.state,"",location.pathname);
   if(codes.length===1&&states.length===1&&validCode(codes[0])&&validState(states[0])&&saved&&saved.state===states[0]&&validState(saved.verifier)&&Number.isFinite(saved.at)&&Date.now()-saved.at>=0&&Date.now()-saved.at<600000&&typeof saved.store==="string"&&typeof saved.salt==="string"){
     oauth={...saved,code:codes[0]};status("Conexión autorizada. Inicia sesión en Sunday para guardarla.");el("loginHint").textContent="Conexión autorizada: inicia sesión para guardarla.";
   }else status("Conexión cancelada, caducada o no válida. Puedes intentarlo otra vez.");
 }
 async function exchange(){
   if(!vault||!oauth||exchangeBusy)return;
   const target=vault, value=oauth;oauth=null;exchangeBusy=true;
   const current=()=>vault===target&&STORE_KEY===value.store&&getStored()?.salt===value.salt&&!window.sundayIsPaused?.()&&!oauthAbort?.signal.aborted;
   try{
     if(!current()||Date.now()-value.at>=600000)throw new Error("Conexión cancelada o sesión diferente.");
     if(target.openRouterKey&&!confirm("¿Reemplazar la conexión de OpenRouter guardada en este dispositivo?"))return;
     status("Conectando con OpenRouter…");oauthAbort=new AbortController();
     const {response,data}=await requestJSON("https://openrouter.ai/api/v1/auth/keys",{method:"POST",signal:oauthAbort.signal,headers:{"Content-Type":"application/json"},body:JSON.stringify({code:value.code,code_verifier:value.verifier,code_challenge_method:"S256"}),cache:"no-store",referrerPolicy:"no-referrer"},15000);
     if(!current()||!response.ok||typeof data?.key!=="string"||!/^sk-or-v1-[a-zA-Z0-9_-]{20,256}$/.test(data.key))throw new Error("No se pudo verificar la conexión. Inténtalo de nuevo.");
     const old=target.openRouterKey;
     target.openRouterKey=data.key;
     try{await persist();}catch(e){if(vault===target)target.openRouterKey=old;throw new Error("No se pudo guardar la conexión cifrada.");}
     if(vault===target){render();status("IA conectada. Solo se usan modelos gratuitos de OpenRouter.");}
   }catch(e){status(e.message||"No se completó la conexión.");}
   finally{exchangeBusy=false;oauthAbort=null;refresh();}
 }
 async function connect(){
   if(!vault||exchangeBusy||window.sundayIsPaused?.()||activeChat)return;
   if(!confirm("Conecta tu cuenta de OpenRouter sin copiar claves. Sunday solo solicitará modelos gratuitos (límites de disponibilidad). No compres créditos ni actives servicios de pago. Al conversar, tus mensajes y recuerdos relevantes se enviarán al proveedor. ¿Continuar?"))return;
   const target=vault,store=STORE_KEY,salt=getStored()?.salt,state=random(),verifier=random();
   try{
     await saveQueue;
     const challenge=encode(await crypto.subtle.digest("SHA-256",enc.encode(verifier)));
     if(vault!==target||store!==STORE_KEY||window.sundayIsPaused?.())return;
     sessionStorage.setItem(pendingKey,JSON.stringify({state,verifier,store,salt,at:Date.now()}));
     const callback=new URL("app-v19.html",location.href);callback.search="";callback.hash="";
     const next=new URL("https://openrouter.ai/auth");next.search=new URLSearchParams({callback_url:callback.href,code_challenge:challenge,code_challenge_method:"S256",state,key_label:"Sunday IA · modelos gratuitos"}).toString();
     location.assign(next.href);
   }catch{status("No se pudo iniciar la conexión. Comprueba la conexión segura y almacenamiento de sesión.");}
 }
 async function detect(){
   try{localAvailability=typeof globalThis.LanguageModel?.availability==="function"?await LanguageModel.availability(opts):"unavailable";}
   catch{localAvailability="unavailable";}
   refresh();
 }
 function refresh(){
   el("enableLocalAI").classList.toggle("hidden",localAvailability==="unavailable");
   el("enableLocalAI").disabled=!!window.sundayIsPaused?.();
   el("enableLocalAI").textContent=localSession?"Desactivar IA local":localBusy?"Cancelar preparación":"Usar IA en este equipo";
   el("connectAI").textContent=vault?.openRouterKey?"Reconectar IA":"Conecta tu IA";
   el("connectAI").disabled=exchangeBusy||!!window.sundayIsPaused?.();
   if(vault&&oauth&&!exchangeBusy)void exchange();
 }
 function stopLocal(){
   if(localAbort)localAbort.abort();
   localAbort=null;localBusy=false;
   try{localSession?.destroy();}catch{}
   localSession=null;localOwner=null;
 }
 async function enable(){
   if(!vault||window.sundayIsPaused?.()||activeChat)return;
   if(localBusy){stopLocal();refresh();status("Preparación cancelada.");return;}
   if(localSession){stopLocal();render();refresh();status("IA local desactivada.");return;}
   if(localAvailability==="unavailable"){status("Este navegador no admite IA local. Usa Conecta tu IA.");return;}
   if(!confirm("Tu navegador puede descargar un modelo de varios GB. Hazlo con Wi-Fi sin límite de datos. La IA local procesa los mensajes en este equipo, sin clave ni coste por consulta. ¿Activar?"))return;
   const target=vault,controller=new AbortController();localAbort=controller;localBusy=true;refresh();
   try{
     const model=await LanguageModel.create({...opts,signal:controller.signal,monitor(m){m.addEventListener("downloadprogress",e=>{if(localAbort===controller)status("Preparando IA local: "+Math.round(Math.max(0,Math.min(1,e.loaded))*100)+"%");});}});
     if(vault!==target||localAbort!==controller||controller.signal.aborted){model.destroy();return;}
     localSession=model;localOwner=target;render();status("IA local lista. Tus consultas no se envían a otra IA.");
   }catch{if(localAbort===controller)status("La IA local no pudo iniciarse. Comprueba compatibilidad de Chrome y espacio disponible, o conecta OpenRouter.");}
   finally{if(localAbort===controller){localBusy=false;refresh();}}
 }
 window.sundayLocalAIReady=()=>!!localSession&&localOwner===vault;
 window.sundayLocalPrompt=async(system,recent,signal)=>{
   if(!window.sundayLocalAIReady())throw new Error("Activa la IA local.");
   const owner=vault,session=localSession;
   // Create independent prompt session to avoid accumulating repeated conversation context.
   const child=await LanguageModel.create({...opts,signal,initialPrompts:[{role:"system",content:system.slice(0,12000)}]});
   try{
     if(vault!==owner||localSession!==session||signal.aborted)throw new Error("Sesión cancelada.");
     const input=recent.slice(-8).map(m=>({role:m.role,content:m.content.slice(0,3000)}));
     const result=await child.prompt(input,{signal});
     if(typeof result!=="string"||!result.trim())throw new Error("La IA local no devolvió texto.");
     return result.trim();
   }finally{child.destroy();}
 };
 window.sundayAIRefresh=refresh;
 window.sundayAIOffer=()=>{status("Conecta tu IA gratuita o activa la IA local, si tu equipo la admite.");el("connectAI").focus();};
 window.sundayAIOnLock=()=>{oauth=null;oauthAbort?.abort();try{sessionStorage.removeItem(pendingKey);}catch{}stopLocal();status("");refresh();};
 el("connectAI").onclick=()=>void connect();el("enableLocalAI").onclick=()=>void enable();
 void detect();
})();
