"use strict";
// Ephemeral same-origin memory only. No fetch, cache, IndexedDB or filesystem.
// A tab's random opaque token identifies its session; not the user's password.
const sessions=new Map();
function validId(id){return typeof id==="string"&&/^[a-f0-9]{64}$/.test(id);}
function validStore(s){return typeof s==="string"&&/^sunday_vault_v1(?:_account_[A-Za-z0-9_-]{1,128})?$/.test(s);}
function validKey(key){return key===null||(key&&key.type==="secret"&&!key.extractable&&key.algorithm?.name==="AES-GCM");}
function get(id){if(!sessions.has(id)){if(sessions.size>=24)return null;sessions.set(id,{generation:0,store:"sunday_vault_v1",key:null,account:null,ports:new Set()});}return sessions.get(id);}
function cleanAccount(x){if(!x)return null;if(!/^[A-Za-z0-9_-]{1,128}$/.test(x.uid||"")||typeof x.token!=="string"||!Number.isFinite(x.expires))return null;return {uid:x.uid,email:String(x.email||"").slice(0,320),token:x.token,refreshToken:typeof x.refreshToken==="string"?x.refreshToken:"",expires:x.expires};}
self.onconnect=e=>{
 const p=e.ports[0];let bound=null;
 p.onmessage=ev=>{
   const m=ev.data||{};if(!validId(m.sid)||typeof m.rid!=="number"||(bound&&bound!==m.sid))return;
   const s=get(m.sid);if(!s)return;bound=m.sid;s.ports.add(p);
   const reply=x=>p.postMessage({rid:m.rid,generation:s.generation,...x});
   if(m.op==="get"){reply({store:s.store,key:s.key,account:s.account});return;}
   if(m.op==="remember"){
     if(m.generation!==s.generation||!validStore(m.store)||!validKey(m.key)){reply({ok:false});return;}
     const account=cleanAccount(m.account);
     if(account?(m.store!=="sunday_vault_v1_account_"+account.uid):m.store!=="sunday_vault_v1"){reply({ok:false});return;}
     s.store=m.store;s.key=m.key;s.account=account;reply({ok:true});return;
   }
   if(m.op==="lock"||m.op==="logout"){
     s.key=null;if(m.op==="logout"){s.account=null;s.store="sunday_vault_v1";}s.generation++;
     for(const other of s.ports){if(other!==p)try{other.postMessage({event:m.op,generation:s.generation});}catch{s.ports.delete(other);}}
     reply({ok:true});return;
   }
   if(m.op==="disconnect"){s.ports.delete(p);p.close();}
 };
 p.start();
};
