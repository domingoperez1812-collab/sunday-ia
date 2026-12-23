"use strict";
// Opt-in, foreground-only sync. The common fingerprint lives in the encrypted local vault.
// Firebase document remains schema 1, with a conditional write against the revision read.
const SYNC_PERIOD=120000, SYNC_CHANGE_PERIOD=20000, SYNC_DAILY_LIMIT=100;
let syncTimer=null, syncLastAttempt=0, syncOwner=null, syncBlocked=false, syncWorking=false, syncPending=false, syncAbort=null;
function stableProfile(value){
  if(Array.isArray(value))return value.map(stableProfile);
  if(value&&typeof value==="object")return Object.fromEntries(Object.keys(value).sort().map(k=>[k,stableProfile(value[k])]));
  return value;
}
function syncProfile(data){return JSON.stringify(stableProfile(onlyProfileData(data)));}
async function syncFingerprint(profile){return b64(await crypto.subtle.digest("SHA-256",enc.encode(profile)));}
function syncDecision(base,local,remote){
  if(remote===null)return base?"conflict":"upload";
  if(local===remote)return "equal";
  if(!base)return "conflict";
  if(remote===base)return "upload";
  if(local===base)return "download";
  return "conflict";
}
function syncStatus(message,notice=false){
  $("autoSyncStatus").textContent=message;
  $("syncNotice").textContent=notice?message:"";
  $("syncNotice").classList.toggle("hidden",!notice);
}
function resetSyncNotice(){
  if(syncAbort)syncAbort.abort();
  clearTimeout(syncTimer);syncTimer=null;syncOwner=null;syncBlocked=false;syncLastAttempt=0;syncPending=false;
  syncStatus("Desactivada.");
}
function syncPreferenceKey(){return STORE_KEY+"_auto_sync_v15";}
function syncEnabled(){try{return localStorage.getItem(syncPreferenceKey())==="on";}catch{return false;}}
function scheduleSync(){
  if(window.sundayIsPaused?.()||syncTimer!==null||!vault||!accountSession||!syncEnabled()||syncBlocked||document.hidden)return;
  syncTimer=setTimeout(()=>{syncTimer=null;runAutoSync();},Math.max(5000,(syncPending?SYNC_CHANGE_PERIOD:SYNC_PERIOD)-(Date.now()-syncLastAttempt)));
}
function noteLocalSyncChange(){
  if(!vault||!accountSession||!syncEnabled()||syncBlocked)return;
  syncPending=true;clearTimeout(syncTimer);syncTimer=null;scheduleSync();
}
function updateAutoSyncUI(){
  if(syncOwner!==accountSession){
    clearTimeout(syncTimer);syncTimer=null;syncOwner=accountSession;syncLastAttempt=0;syncBlocked=false;syncPending=false;
    syncStatus(syncEnabled()&&accountSession?"Esperando sincronización…":"Desactivada.");
  }
  $("autoSyncEnabled").checked=!!accountSession&&syncEnabled();
  $("autoSyncNow").disabled=!accountSession||!syncEnabled();
  if(!accountSession||!syncEnabled()){clearTimeout(syncTimer);syncTimer=null;return;}
  scheduleSync();
}
function syncAvailable(){
  return !!(!window.sundayIsPaused?.()&&vault&&cryptoKey&&accountSession&&syncEnabled()&&!document.hidden&&!activeChat&&!pendingAction&&!pendingMemory&&!(typeof planOperation!=="undefined"&&planOperation));
}
function reserveSyncRead(session){
  const id="sunday_sync_usage_v15_"+session.uid, day=new Date().toISOString().slice(0,10);
  let usage;try{usage=JSON.parse(localStorage.getItem(id)||"null");}catch{}
  const count=usage?.day===day&&Number.isSafeInteger(usage.count)?usage.count:0;
  if(count>=SYNC_DAILY_LIMIT)throw new Error("Límite diario automático alcanzado. Puedes guardar una copia manual.");
  localStorage.setItem(id,JSON.stringify({day,count:count+1}));
}
async function markManualSync(data){
  const target=vault, owner=accountSession, key=cryptoKey;
  if(!target||!owner||!key)return;
  const hash=await syncFingerprint(syncProfile(data));
  if(vault!==target||accountSession!==owner||cryptoKey!==key)return;
  target.syncBase=hash;
  await persist(true);
  if(vault===target&&accountSession===owner){syncBlocked=false;syncStatus(syncEnabled()?"Copia manual vinculada.":"Desactivada.");scheduleSync();}
}
async function runAutoSync(manual=false){
  if(syncWorking||cloudBusy||!syncAvailable()){
    if(manual)syncStatus("Espera a que termine la conversación o la operación y vuelve a intentar.");
    scheduleSync();return;
  }
  if(syncBlocked&&!manual)return;
  if(!manual&&Date.now()-syncLastAttempt<(syncPending?SYNC_CHANGE_PERIOD:SYNC_PERIOD)){scheduleSync();return;}
  const owner=accountSession,target=vault,key=cryptoKey,storage=STORE_KEY,epoch=accountEpoch;
  const identity=()=>vault===target&&accountSession===owner&&cryptoKey===key&&STORE_KEY===storage&&accountEpoch===epoch;
  syncWorking=true;cloudBusy=true;syncLastAttempt=Date.now();syncBlocked=false;syncPending=false;
  const controller=new AbortController();syncAbort=controller;
  const timeout=setTimeout(()=>controller.abort(),15000);
  try{
    await requireCloudSession(controller.signal);
    await saveQueue.catch(()=>{throw new Error("No se pudo guardar la bóveda local. No se sincronizará.");});
    if(!identity()||!syncAvailable())return;
    const stored=getStored(), local=syncProfile(target), rawStored=localStorage.getItem(storage);
    const isCurrent=()=>identity()&&syncAvailable()&&syncProfile(target)===local&&localStorage.getItem(storage)===rawStored;
    if(!stored?.salt)throw new Error("No se encontró la bóveda cifrada.");
    const localHash=await syncFingerprint(local);
    if(!isCurrent())return;
    reserveSyncRead(owner);
    syncStatus("Comprobando copia cifrada…");
    const doc=await cloudRead(owner,controller.signal);
    if(!isCurrent())return;
    let remote=null,remoteHash=null;
    if(doc){
      const record=sourceRecord(doc);
      if(record.salt!==stored.salt){syncBlocked=true;syncStatus("Sincronización pausada: las copias usan bóvedas distintas. Exporta la copia local antes de elegir manualmente cuál conservar.",true);return;}
      try{remote=onlyProfileData(await decryptVault(record.record,key));}catch{syncBlocked=true;syncStatus("Sincronización pausada: no se pudo descifrar la copia remota. No se reemplazó nada.",true);return;}
      remoteHash=await syncFingerprint(syncProfile(remote));
    }
    if(!isCurrent())return;
    const base=typeof target.syncBase==="string"?target.syncBase:null, decision=syncDecision(base,localHash,remoteHash);
    if(decision==="conflict"){
      syncBlocked=true;syncStatus("Hay copias diferentes o falta la copia remota. No se sobrescribió nada. Exporta una copia local y revisa ambos dispositivos antes de guardar o restaurar manualmente.",true);return;
    }
    if(decision==="upload"){
      const encrypted=await encryptVault(JSON.parse(local),key);
      const value=JSON.stringify({version:1,salt:stored.salt,record:encrypted});
      if(value.length>850000){syncBlocked=true;syncStatus("Copia demasiado grande. Exporta una copia local.",true);return;}
      if(!isCurrent())return;
      if(doc&&!doc.updateTime)throw new Error("No se pudo comprobar la revisión remota.");
      const condition=doc?"currentDocument.updateTime="+encodeURIComponent(doc.updateTime):"currentDocument.exists=false";
      const res=await fetch(cloudUrl(owner)+"?"+condition,{method:"PATCH",signal:controller.signal,headers:{Authorization:"Bearer "+owner.token,"Content-Type":"application/json"},body:JSON.stringify({fields:{snapshot:{stringValue:value},schema:{integerValue:"1"}}})});
      if(!identity())return;
      if(!res.ok){syncBlocked=true;syncStatus("No se pudo guardar sin riesgo. Se detuvo la sincronización; revisa las copias y vuelve a comprobar.",true);return;}
      // Even if there were new local edits during the write, this is the exact last shared version.
      target.syncBase=localHash;await persist(true);
      if(identity())syncStatus("Copia cifrada enviada · "+new Date().toLocaleTimeString());
    }else if(decision==="download"){
      if(!isCurrent())return;
      Object.assign(target,remote);target.syncBase=remoteHash;
      await persist(true);
      if(identity()){render();syncStatus("Cambios recibidos · "+new Date().toLocaleTimeString());}
    }else{
      if(!isCurrent())return;
      if(target.syncBase!==localHash){target.syncBase=localHash;await persist(true);}
      if(identity())syncStatus("Copias al día · "+new Date().toLocaleTimeString());
    }
  }catch(e){
    if(identity()&&syncEnabled()&&!document.hidden){
      const msg=e?.message||"";
      syncStatus(msg.startsWith("Tu sesión venció")||msg.startsWith("Límite diario")?msg:"No se pudo sincronizar. Tus datos siguen en el dispositivo; se intentará más tarde.",true);
      if(msg.startsWith("Tu sesión venció")||msg.startsWith("Límite diario"))syncBlocked=true;
    }
  }finally{
    clearTimeout(timeout);if(syncAbort===controller)syncAbort=null;
    syncWorking=false;cloudBusy=false;
    if(identity())scheduleSync();
    else if(vault&&accountSession)updateAutoSyncUI();
  }
}
$("autoSyncEnabled").addEventListener("change",async()=>{
  if(!vault||!accountSession)return;
  const target=vault;
  if($("autoSyncEnabled").checked&&!confirm("Activar sincronización automática de recuerdos, tareas y conversaciones cifrados en este dispositivo. Revisa si escribiste secretos en tus mensajes. ¿Continuar?")){
    $("autoSyncEnabled").checked=false;return;
  }
  const enabled=$("autoSyncEnabled").checked;
  try{localStorage.setItem(syncPreferenceKey(),enabled?"on":"off");}catch{ $("autoSyncEnabled").checked=syncEnabled();syncStatus("No se pudo guardar esta preferencia.",true);return;}
  syncBlocked=false;clearTimeout(syncTimer);syncTimer=null;
  if(vault!==target)return;
  updateAutoSyncUI();
  if(enabled){clearTimeout(syncTimer);syncTimer=null;runAutoSync(true);}else {if(syncAbort)syncAbort.abort();syncStatus("Desactivada.");}
});
$("autoSyncNow").addEventListener("click",()=>{clearTimeout(syncTimer);syncTimer=null;runAutoSync(true);});
document.addEventListener("visibilitychange",()=>{if(document.hidden){if(syncAbort)syncAbort.abort();clearTimeout(syncTimer);syncTimer=null;}else updateAutoSyncUI();});
window.sundayPauseSync=()=>{if(syncAbort)syncAbort.abort();clearTimeout(syncTimer);syncTimer=null;syncStatus("En pausa por orden del usuario.",true);};
window.sundayResumeSync=()=>{syncBlocked=false;updateAutoSyncUI();};
window.addEventListener("storage",e=>{
  if(e.key===STORE_KEY&&vault){lock();alert("La bóveda cambió en otra pestaña. Desbloquéala de nuevo para evitar reemplazar datos.");}
});
