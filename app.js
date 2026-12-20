const $ = (id) => document.getElementById(id);
const read = (key) => { try { return JSON.parse(localStorage.getItem(key) || "[]"); } catch { return []; } };
const write = (key, value) => localStorage.setItem(key, JSON.stringify(value));
let memories = read("sunday_memories");
let tasks = read("sunday_tasks");
let messages = read("sunday_messages");
function renderChat(){
  $("chatLog").innerHTML="";
  messages.forEach(m=>{const el=document.createElement("div");el.className="bubble "+m.role;const b=document.createElement("b");b.textContent=m.role==="user"?"Tú":"Sunday";const p=document.createElement("p");p.textContent=m.text;el.append(b,p);$("chatLog").append(el);});
  $("chatLog").scrollTop=$("chatLog").scrollHeight;
}
function renderMemories(){
  $("memoryList").innerHTML="";
  memories.forEach((m,i)=>{const el=document.createElement("article");el.className="item";const meta=document.createElement("div");meta.className="meta";meta.textContent=m.category;const p=document.createElement("p");p.textContent=m.text;const del=document.createElement("button");del.textContent="Eliminar";del.onclick=()=>{memories.splice(i,1);write("sunday_memories",memories);renderMemories();};el.append(meta,p,del);$("memoryList").append(el);});
}
function renderTasks(){
  $("taskList").innerHTML="";
  tasks.forEach((t,i)=>{const el=document.createElement("article");el.className="item";const meta=document.createElement("div");meta.className="meta";meta.textContent=t.mode==="approval"?"Requiere aprobación":t.mode==="preauthorized"?"Autorizada previamente":"Solo borrador";const p=document.createElement("p");p.textContent=t.text;const del=document.createElement("button");del.textContent="Eliminar";del.onclick=()=>{tasks.splice(i,1);write("sunday_tasks",tasks);renderTasks();};el.append(meta,p,del);$("taskList").append(el);});
}
document.querySelectorAll(".tab").forEach(btn=>btn.addEventListener("click",()=>{document.querySelectorAll(".tab,.panel").forEach(x=>x.classList.remove("active"));btn.classList.add("active");$(btn.dataset.tab).classList.add("active");}));
$("chatForm").addEventListener("submit",e=>{e.preventDefault();const text=$("chatInput").value.trim();if(!text)return;messages.push({role:"user",text,at:Date.now()});write("sunday_messages",messages);messages.push({role:"assistant",text:"He guardado tu mensaje en esta demostración. Cuando conectemos mi cerebro de IA podré analizarlo y responderte de forma inteligente.",at:Date.now()});write("sunday_messages",messages);$("chatInput").value="";renderChat();});
$("memoryForm").addEventListener("submit",e=>{e.preventDefault();const text=$("memoryText").value.trim();if(!text)return;memories.unshift({category:$("memoryCategory").value,text,at:Date.now()});write("sunday_memories",memories);$("memoryText").value="";renderMemories();});
$("clearMemory").addEventListener("click",()=>{if(confirm("¿Seguro que quieres borrar todos los recuerdos guardados en este navegador?")){memories=[];write("sunday_memories",memories);renderMemories();}});
$("taskForm").addEventListener("submit",e=>{e.preventDefault();const text=$("taskText").value.trim();if(!text)return;tasks.unshift({text,mode:$("taskMode").value,at:Date.now()});write("sunday_tasks",tasks);$("taskText").value="";renderTasks();});
renderChat();renderMemories();renderTasks();
if("serviceWorker" in navigator){window.addEventListener("load",()=>navigator.serviceWorker.register("./sw.js").catch(()=>{}));}
