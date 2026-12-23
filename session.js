"use strict";
(() => {
 // Only the random session identifier is stored on the tab's sessionStorage.
 // The AES key is non-extractable and lives only in SharedWorker / document memory.
 if(typeof SharedWorker!=="function")return;
 let id;
 try{
   id=sessionStorage.getItem("sunday_ephemeral_session_v17");
   if(!/^[a-f0-9]{64}$/.test(id||"")){id=Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,"0")).join("");sessionStorage.setItem("sunday_ephemeral_session_v17",id);}
 }catch{return;}
 let worker,port;
 try{worker=new SharedWorker("./session-worker.js?v=17.0",{name:"Sunday ephemeral session v17",extendedLifetime:true});port=worker.port;port.start();}catch{return;}
 let generation=0,seq=0,ready=false,revoking=false,revokingOther=false;
 const pending=new Map();
 port.onmessage=e=>{
   const m=e.data||{};
   if(Number.isInteger(m.generation))generation=m.generation;
   if(m.event==="lock"||m.event==="logout"){
     revokingOther=true;
     try{if(vault||cryptoKey)lock();if(m.event==="logout"){accountEpoch++;accountSession=null;STORE_KEY=LOCAL_VAULT_KEY;updateAccountUI();show(getStored()?"unlockScreen":"setupScreen");}}
     finally{revokingOther=false;}return;
   }
   const r=pending.get(m.rid);if(r){pending.delete(m.rid);r(m);}
 };
 function request(op,body={}){
   return new Promise(res=>{
     const rid=++seq;const timer=setTimeout(()=>{pending.delete(rid);res(null);},1800);
     pending.set(rid,v=>{clearTimeout(timer);res(v);});
     try{port.postMessage({sid:id,rid,op,generation,...body});}catch{clearTimeout(timer);pending.delete(rid);res(null);}
   });
 }
 function remember(){
   if(!ready||revoking||revokingOther)return;
   void request("remember",{store:STORE_KEY,key:cryptoKey||null,account:accountSession||null});
 }
 window.sundaySessionRemember=remember;
 window.sundaySessionForgetKey=()=>{
   if(!ready||revokingOther)return;revoking=true;
   request("lock").finally(()=>{revoking=false;remember();});
 };
 window.sundaySessionForgetAccount=()=>{
   if(!ready||revokingOther)return;revoking=true;
   request("logout").finally(()=>{revoking=false;remember();});
 };
 window.sundaySessionIdentity=remember;
 const epoch=accountEpoch;
 request("get").then(async state=>{
   ready=true;if(!state||vault||cryptoKey||accountBusy||accountEpoch!==epoch){remember();return;}
   const store=state.store,account=state.account;
   if(account&&store===LOCAL_VAULT_KEY+"_account_"+account.uid){accountSession=account;STORE_KEY=store;updateAccountUI();}
   if(!state.key||state.store!==STORE_KEY){show(getStored()?"unlockScreen":"setupScreen");return;}
   try{
     const stored=getStored();if(!stored)return;
     const data=await decryptVault(stored.record,state.key);
     if(vault||cryptoKey||accountBusy||accountEpoch!==epoch||store!==STORE_KEY)return;
     onlyProfileData(data);cryptoKey=state.key;vault=data;show("appShell");render();touch();
   }catch{cryptoKey=null;vault=null;show(getStored()?"unlockScreen":"setupScreen");window.sundaySessionForgetKey?.();}
 });
 // Don't revoke on reload or a same-origin navigation. Closing the browser destroys RAM.
 // Close only this port on a finished document; the extended worker may last briefly for reload.
 window.addEventListener("pagehide",e=>{if(!e.persisted){try{port.postMessage({sid:id,rid:++seq,op:"disconnect",generation});}catch{}}});
})();
