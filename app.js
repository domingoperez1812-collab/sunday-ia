const $ = id => document.getElementById(id);
const STORE_KEY = "sunday_vault_v1";
const PBKDF2_ITERATIONS = 310000;
const MODEL = "gemini-3.8-flash";
let cryptoKey = null;
let vault = null;
let lockTimer = null;

const b64 = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes)));
const unb64 = value => Uint8Array.from(atob(value), c => c.charCodeAt(0));
const enc = new TextEncoder();
const dec = new TextDecoder();

function getStored(){ try{return JSON.parse(localStorage.getItem(STORE_KEY)||"null");}catch{return null;} }
function setStored(value){ localStorage.setItem(STORE_KEY, JSON.stringify(value)); }

async function deriveKey(password, salt){
  const material = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({name:"PBKDF2",salt,iterations:PBKDF2_ITERATIONS,hash:"SHA-256"},material,{name:"AES-GCM",length:256},false,["encrypt","decrypt"]);
}
async function encryptVault(data,key){
  const iv=crypto.getRandomValues(new Uint8Array(12));
  const cipher=await crypto.subtle.encrypt({name:"AES-GCM",iv},key,enc.encode(JSON.stringify(data)));
  return {version:1,iv:b64(iv),ciphertext:b64(cipher)};
}
async function decryptVault(record,key){
  const plain=await crypto.subtle.decrypt({name:"AES-GCM",iv:unb64(record.iv)},key,unb64(record.ciphertext));
  return JSON.parse(dec.decode(plain));
}
function emptyVault(){return {apiKey:"",memories:[],tasks:[],messages:[]};}
async function persist(){
  if(!cryptoKey||!vault)return;
  const record=await encryptVault(vault,cryptoKey);
  const old=getStored();
  setStored({version:1,salt:old.salt,record});
}
function show(id){["setupScreen","unlockScreen","appShell"].forEach(x=>$(x).classList.toggle("hidden",x!==id));}
function lock(){
  clearTimeout(lockTimer);lockTimer=null;cryptoKey=null;vault=null;
  $("masterPassword").value="";
  $("newPassword").value="";$("confirmPassword").value="";
  show("unlockScreen");
}
function scheduleLock(){
  clearTimeout(lockTimer);
  lockTimer=setTimeout(()=>{if(!document.hidden)lock();},60000);
}
function touch(){scheduleLock();}
function addBubble(role,text){
  const el=document.createElement("div");el.className="bubble "+role;
  const name=document.createElement("b");name.textContent=role==="user"?"Tú":"Sunday";
  const p=document.createElement("p");p.textContent=text;el.append(name,p);$("chatLog").append(el);
  $("chatLog").scrollTop=$("chatLog").scrollHeight;
}
function render(){
  $("chatLog").innerHTML="";vault.messages.forEach(m=>addBubble(m.role,m.text));
  $("memoryList").innerHTML="";
  vault.memories.forEach((m,i)=>{const el=document.createElement("article");el.className="item";const meta=document.createElement("div");meta.className="meta";meta.textContent=m.category;const p=document.createElement("p");p.textContent=m.text;const del=document.createElement("button");del.textContent="Eliminar";del.onclick=async()=>{vault.memories.splice(i,1);await persist();render();touch();};el.append(meta,p,del);$("memoryList").append(el);});
  $("taskList").innerHTML="";
  vault.tasks.forEach((t,i)=>{const el=document.createElement("article");el.className="item";const meta=document.createElement("div");meta.className="meta";meta.textContent=t.mode==="approval"?"Requiere aprobación":t.mode==="preauthorized"?"Autorizada previamente":"Solo borrador";const p=document.createElement("p");p.textContent=t.text;const del=document.createElement("button");del.textContent="Eliminar";del.onclick=async()=>{vault.tasks.splice(i,1);await persist();render();touch();};el.append(meta,p,del);$("taskList").append(el);});
  $("apiStatus").textContent=vault.apiKey?"Hay una clave API cifrada guardada en este dispositivo.":"Todavía no has guardado una clave API.";
  $("chatStatus").textContent=vault.apiKey?"Gemini está configurado. Tus mensajes se envían directamente a Google para generar respuestas.":"Configura tu clave API en Ajustes para comenzar.";
}
async function unlockWith(password){
  const stored=getStored();
  cryptoKey=await deriveKey(password,unb64(stored.salt));
  vault=await decryptVault(stored.record,cryptoKey);
  show("appShell");render();touch();
}
$("setupForm").addEventListener("submit",async e=>{
  e.preventDefault();
  const p=$("newPassword").value, c=$("confirmPassword").value;
  if(p.length<10){alert("Usa al menos 10 caracteres.");return;}
  if(p!==c){alert("Las contraseñas no coinciden.");return;}
  const salt=crypto.getRandomValues(new Uint8Array(16));
  cryptoKey=await deriveKey(p,salt);vault=emptyVault();
  // Importa los datos del prototipo anterior y los cifra en la bóveda nueva.
  try { vault.memories=JSON.parse(localStorage.getItem("sunday_memories")||"[]"); } catch {}
  try { vault.tasks=JSON.parse(localStorage.getItem("sunday_tasks")||"[]"); } catch {}
  try { vault.messages=JSON.parse(localStorage.getItem("sunday_messages")||"[]"); } catch {}
  const record=await encryptVault(vault,cryptoKey);
  setStored({version:1,salt:b64(salt),record});
  ["sunday_memories","sunday_tasks","sunday_messages"].forEach(k=>localStorage.removeItem(k));
  show("appShell");render();touch();
});
$("unlockForm").addEventListener("submit",async e=>{
  e.preventDefault();$("unlockError").textContent="";
  try{await unlockWith($("masterPassword").value);}
  catch{$("unlockError").textContent="Contraseña incorrecta o bóveda dañada. Inténtalo otra vez.";$("masterPassword").value="";}
});
$("lockBtn").addEventListener("click",lock);
$("lockNowBtn").addEventListener("click",lock);
document.addEventListener("visibilitychange",()=>{if(document.hidden&&cryptoKey)lock();});
window.addEventListener("pagehide",()=>{cryptoKey=null;vault=null;});
document.addEventListener("click",()=>{if(cryptoKey)touch();});
document.addEventListener("keydown",()=>{if(cryptoKey)touch();});

document.querySelectorAll(".tab").forEach(btn=>btn.addEventListener("click",()=>{document.querySelectorAll(".tab,.panel").forEach(x=>x.classList.remove("active"));btn.classList.add("active");$(btn.dataset.tab).classList.add("active");touch();}));
$("apiForm").addEventListener("submit",async e=>{
  e.preventDefault();const key=$("apiKey").value.trim();if(!key){alert("Pega tu clave API.");return;}
  vault.apiKey=key;$("apiKey").value="";await persist();render();touch();
  alert("Clave guardada cifrada en este dispositivo.");
});
$("removeApi").addEventListener("click",async()=>{if(confirm("¿Eliminar la clave API de Sunday IA?")){vault.apiKey="";await persist();render();touch();}});
$("memoryForm").addEventListener("submit",async e=>{e.preventDefault();const text=$("memoryText").value.trim();if(!text)return;vault.memories.unshift({category:$("memoryCategory").value,text,at:Date.now()});$("memoryText").value="";await persist();render();touch();});
$("clearMemory").addEventListener("click",async()=>{if(confirm("¿Borrar todos los recuerdos?")){vault.memories=[];await persist();render();touch();}});
$("taskForm").addEventListener("submit",async e=>{e.preventDefault();const text=$("taskText").value.trim();if(!text)return;vault.tasks.unshift({text,mode:$("taskMode").value,at:Date.now()});$("taskText").value="";await persist();render();touch();});

$("chatForm").addEventListener("submit",async e=>{
  e.preventDefault();const text=$("chatInput").value.trim();if(!text)return;
  if(!vault.apiKey){alert("Primero guarda tu clave API en Ajustes.");return;}
  $("chatInput").value="";vault.messages.push({role:"user",text,at:Date.now()});addBubble("user",text);
  const wait={role:"assistant",text:"Estoy pensando…"};addBubble("assistant",wait.text);
  const bubbles=$("chatLog").querySelectorAll(".bubble");const answerBubble=bubbles[bubbles.length-1].querySelector("p");
  $("chatStatus").textContent="Conectando directamente con Google Gemini…";
  try{
    const recent=vault.messages.slice(-12).map(m=>({role:m.role==="assistant"?"model":"user",parts:[{text:m.text}]}));
    const memoryText=vault.memories.slice(0,30).map(m=>`- ${m.category}: ${m.text}`).join("\n");
    const system=`Eres Sunday IA, una asistente personal útil, honesta y cuidadosa. Responde en español salvo que te pidan otro idioma. Sé clara y directa. No afirmes haber realizado acciones externas que no hayas ejecutado. Recuerdos autorizados del usuario:\n${memoryText||"Todavía no hay recuerdos."}`;
    const response=await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`,{
      method:"POST",headers:{"Content-Type":"application/json","x-goog-api-key":vault.apiKey},
      body:JSON.stringify({systemInstruction:{parts:[{text:system}]},contents:recent,generationConfig:{temperature:0.7,maxOutputTokens:1200}})
    });
    const data=await response.json();
    if(!response.ok)throw new Error(data.error?.message||`Error HTTP ${response.status}`);
    const answer=data.candidates?.[0]?.content?.parts?.map(p=>p.text||"").join("").trim()||"No recibí una respuesta de Gemini.";
    answerBubble.textContent=answer;vault.messages.push({role:"assistant",text:answer,at:Date.now()});
    await persist();$("chatStatus").textContent="Respuesta recibida. La conversación se guardó cifrada en este dispositivo.";
  }catch(err){
    answerBubble.textContent="No pude conectar con Gemini: "+err.message;
    $("chatStatus").textContent="Revisa tu conexión, la clave API y los límites de tu cuenta de Google AI Studio.";
  }
  touch();
});
$("exportBtn").addEventListener("click",async()=>{
  const stored=getStored();const blob=new Blob([JSON.stringify(stored)],{type:"application/json"});
  const url=URL.createObjectURL(blob);const a=document.createElement("a");a.href=url;a.download="sunday-ia-boveda-cifrada.json";a.click();URL.revokeObjectURL(url);
});

if(!window.isSecureContext||!crypto?.subtle){
  $("setupScreen").classList.remove("hidden");
  $("setupScreen").innerHTML="<h1>Se necesita conexión segura</h1><p>Abre Sunday IA mediante HTTPS en Chrome para utilizar el cifrado del navegador.</p>";
}else{
  const stored=getStored();show(stored?"unlockScreen":"setupScreen");
}
if("serviceWorker" in navigator){window.addEventListener("load",()=>navigator.serviceWorker.register("./sw.js").catch(()=>{}));}
