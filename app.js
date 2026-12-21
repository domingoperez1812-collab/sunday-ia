const $ = id => document.getElementById(id);
const STORE_KEY = "sunday_vault_v1";
const PBKDF2_ITERATIONS = 310000;
const MODEL = "gemini-3.8-flash";
const OPENROUTER_MODEL = "openrouter/free";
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
function emptyVault(){return {apiKey:"",openRouterKey:"",memories:[],tasks:[],messages:[]};}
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
  $("apiStatus").textContent=vault.apiKey?"Clave de Gemini guardada y cifrada.":"Gemini todavía no está configurado.";
  $("openRouterStatus").textContent=vault.openRouterKey?"Clave de OpenRouter guardada y cifrada.":"OpenRouter todavía no está configurado.";
  $("chatStatus").textContent=vault.apiKey?"Gemini es el proveedor principal." : "Configura Gemini en Ajustes para comenzar.";
}
async function unlockWith(password){
  const stored=getStored();
  cryptoKey=await deriveKey(password,unb64(stored.salt));
  vault=await decryptVault(stored.record,cryptoKey);
  if(typeof vault.openRouterKey!=="string") vault.openRouterKey="";
  if(typeof vault.apiKey!=="string") vault.apiKey="";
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
  alert("Clave de Gemini guardada cifrada en este dispositivo.");
});
$("removeApi").addEventListener("click",async()=>{if(confirm("¿Eliminar la clave API de Gemini?")){vault.apiKey="";await persist();render();touch();}});
$("openRouterForm").addEventListener("submit",async e=>{e.preventDefault();const key=$("openRouterKey").value.trim();if(!key){alert("Pega tu clave de OpenRouter.");return;}vault.openRouterKey=key;$("openRouterKey").value="";await persist();render();touch();alert("Clave de OpenRouter guardada cifrada en este dispositivo.");});
$("removeOpenRouter").addEventListener("click",async()=>{if(confirm("¿Eliminar la clave de OpenRouter?")){vault.openRouterKey="";await persist();render();touch();}});
$("memoryForm").addEventListener("submit",async e=>{e.preventDefault();const text=$("memoryText").value.trim();if(!text)return;vault.memories.unshift({category:$("memoryCategory").value,text,at:Date.now()});$("memoryText").value="";await persist();render();touch();});
$("clearMemory").addEventListener("click",async()=>{if(confirm("¿Borrar todos los recuerdos?")){vault.memories=[];await persist();render();touch();}});
$("taskForm").addEventListener("submit",async e=>{e.preventDefault();const text=$("taskText").value.trim();if(!text)return;vault.tasks.unshift({text,mode:$("taskMode").value,at:Date.now()});$("taskText").value="";await persist();render();touch();});

$("chatForm").addEventListener("submit",async e=>{
  e.preventDefault();const text=$("chatInput").value.trim();if(!text)return;
  if(!vault.apiKey && !vault.openRouterKey){alert("Configura al menos Gemini o OpenRouter en Ajustes.");return;}
  $("chatInput").value="";vault.messages.push({role:"user",text,at:Date.now()});addBubble("user",text);
  const wait={role:"assistant",text:"Estoy pensando…"};addBubble("assistant",wait.text);
  const bubbles=$("chatLog").querySelectorAll(".bubble");const answerBubble=bubbles[bubbles.length-1].querySelector("p");
  const recent=vault.messages.slice(-12).map(m=>({role:m.role==="assistant"?"assistant":"user",content:m.text}));
  const memoryText=vault.memories.slice(0,30).map(m=>`- ${m.category}: ${m.text}`).join("\n");
  const system=`Eres Sunday IA, una asistente personal útil, honesta y cuidadosa. Responde en español salvo que te pidan otro idioma. Sé clara y directa. No afirmes haber realizado acciones externas que no hayas ejecutado. Recuerdos autorizados del usuario:\n${memoryText||"Todavía no hay recuerdos."}`;
  const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  async function geminiRequest(){
    const contents=vault.messages.slice(-12).map(m=>({role:m.role==="assistant"?"model":"user",parts:[{text:m.text}]}));
    let lastError;
    for(let attempt=0;attempt<2;attempt++){
      try{
        const response=await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`,{method:"POST",headers:{"Content-Type":"application/json","x-goog-api-key":vault.apiKey},body:JSON.stringify({systemInstruction:{parts:[{text:system}]},contents,generationConfig:{temperature:0.7,maxOutputTokens:1200}})});
        const data=await response.json();
        if(!response.ok){const err=new Error(data.error?.message||`Error HTTP ${response.status}`);err.status=response.status;throw err;}
        const answer=data.candidates?.[0]?.content?.parts?.map(p=>p.text||"").join("").trim();if(!answer)throw new Error("Gemini no devolvió texto.");return answer;
      }catch(err){lastError=err;const retryable=!err.status||err.status===408||err.status===429||err.status>=500;if(!retryable||attempt===1)break;await sleep(1200*(2**attempt));}
    }
    throw lastError;
  }
  async function openRouterRequest(){
    const messages=[{role:"system",content:system},...recent];
    const response=await fetch("https://openrouter.ai/api/v1/chat/completions",{method:"POST",headers:{"Authorization":`Bearer ${vault.openRouterKey}`,"Content-Type":"application/json","HTTP-Referer":"https://domingoperez1812-collab.github.io/sunday-ia/","X-Title":"Sunday IA"},body:JSON.stringify({model:OPENROUTER_MODEL,messages,temperature:0.7,max_tokens:1200})});
    const data=await response.json();if(!response.ok)throw new Error(data.error?.message||`OpenRouter HTTP ${response.status}`);
    const answer=data.choices?.[0]?.message?.content?.trim();if(!answer)throw new Error("El modelo gratuito no devolvió texto.");return answer;
  }
  try{
    let answer,provider;
    if(vault.apiKey){$("chatStatus").textContent="Probando Gemini…";try{answer=await geminiRequest();provider="Gemini";}catch(geminiError){if(!vault.openRouterKey)throw new Error(`Gemini no respondió (${geminiError.message}). Para activar el respaldo gratuito, configura OpenRouter en Ajustes.`);$("chatStatus").textContent="Gemini no respondió. Cambiando al respaldo gratuito…";answer=await openRouterRequest();provider="OpenRouter · modelo gratuito";}}
    else{$("chatStatus").textContent="Usando el respaldo gratuito OpenRouter…";answer=await openRouterRequest();provider="OpenRouter · modelo gratuito";}
    answerBubble.textContent=answer;vault.messages.push({role:"assistant",text:answer,at:Date.now()});await persist();$("chatStatus").textContent=`Respuesta recibida mediante ${provider}. Conversación guardada cifrada.`;
  }catch(err){answerBubble.textContent="Sunday IA no pudo obtener respuesta: "+err.message;$("chatStatus").textContent="Comprueba conexión, claves y límites gratuitos. No se intentó ningún modelo de pago.";}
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
