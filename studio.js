"use strict";
(() => {
 const el=id=>document.getElementById(id),limits={chats:30,messages:200,templates:30};
 const makeId=()=>Array.from(crypto.getRandomValues(new Uint8Array(12)),b=>b.toString(16).padStart(2,"0")).join("");
 const normalize=s=>String(s??"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim();
 const validMessage=m=>m&&["user","assistant"].includes(m.role)&&typeof m.text==="string"&&m.text.length<=12000;
 const validChat=c=>c&&typeof c.id==="string"&&/^[a-f0-9]{24}$/.test(c.id)&&typeof c.title==="string"&&c.title.length<=80&&Array.isArray(c.messages)&&c.messages.length<=limits.messages&&c.messages.every(validMessage);
 const validTemplate=t=>t&&typeof t.id==="string"&&/^[a-f0-9]{24}$/.test(t.id)&&typeof t.name==="string"&&t.name.length<=70&&typeof t.text==="string"&&t.text.length<=1800;
 function ensure(){
   if(!vault)return false;
   if(!Array.isArray(vault.localChats))vault.localChats=[];
   if(!Array.isArray(vault.promptTemplates))vault.promptTemplates=[];
   if(vault.activeLocalChatId!=="main"&&!vault.localChats.some(c=>validChat(c)&&c.id===vault.activeLocalChatId))vault.activeLocalChatId="main";
   return true;
 }
 function active(){if(!ensure())return null;return vault.localChats.find(c=>validChat(c)&&c.id===vault.activeLocalChatId)||null;}
 window.sundayConversationId=()=>active()?.id||"main";
 window.sundayConversationMessages=()=>active()?.messages||vault?.messages||[];
 window.sundayConversationAtLimit=()=>{const c=active();return !!c&&c.messages.length>=limits.messages-1;};
 function save(){return persist(true).catch(()=>{alert("No se pudo guardar el estudio. Exporta la bóveda y comprueba el espacio del navegador.");});}
 function node(tag,value,cls){const n=document.createElement(tag);n.textContent=value;if(cls)n.className=cls;return n;}
 function btn(label,act,cls){const b=node("button",label,cls);b.type="button";b.onclick=act;return b;}
 function close(id){const d=el(id);if(d.open)d.close();}
 function open(id,field){if(!ensure())return;for(const other of ["commandDialog","conversationDialog","templateDialog"])if(other!==id)close(other);const d=el(id);if(!d.open)d.showModal();el(field)?.focus();}
 for(const b of document.querySelectorAll("[data-close-dialog]"))b.onclick=()=>close(b.dataset.closeDialog);
 for(const id of ["commandDialog","conversationDialog","templateDialog"]){el(id).addEventListener("click",e=>{if(e.target===el(id))close(id);});}
 function tab(name){document.querySelector('.tab[data-tab="'+name+'"]').click();}
 function changeAllowed(){
   if(activeChat){alert("Detén o espera la respuesta actual antes de cambiar de conversación.");return false;}
   if(($("chatInput").value.trim()||pendingAction||pendingMemory)&&!confirm("¿Cambiar de conversación? Se descartará solo el borrador actual o la propuesta sin aprobar."))return false;
   return true;
 }
 function switchTo(id,confirmed=false){
   if(!ensure()||(!confirmed&&!changeAllowed()))return;
   if(id!=="main"&&!vault.localChats.some(c=>validChat(c)&&c.id===id))return;
   clearAction();clearSuggestion();window.sundayStopVoice?.();el("chatInput").value="";
   vault.activeLocalChatId=id;void save();close("conversationDialog");tab("chat");render();touch();el("chatInput").focus();
 }
 function createChat(){
   if(!ensure())return;
   if(vault.localChats.length>=limits.chats){alert("Máximo 30 conversaciones locales. Exporta o elimina una antes de crear otra.");return;}
   if(!el("conversationDialog").open)chats();
   el("newChatForm").classList.remove("hidden");el("newChatName").value="Nueva conversación";el("newChatName").focus();el("newChatName").select();
 }
 el("newChatForm").onsubmit=e=>{
   e.preventDefault();if(!ensure()||!changeAllowed())return;
   const title=el("newChatName").value.trim().slice(0,80);if(!title||vault.localChats.length>=limits.chats)return;
   const item={id:makeId(),title,messages:[],createdAt:Date.now()};
   vault.localChats.push(item);switchTo(item.id,true);window.sundayLog?.("chat","Conversación local creada","ok");
 };
 function renameChat(c){
   const name=prompt("Nuevo nombre",c.title);if(name===null||!name.trim())return;c.title=name.trim().slice(0,80);void save();renderChats();renderHeading();
 }
 function deleteChat(c){
   if(activeChat||!ensure())return;
   if(!confirm("¿Eliminar esta conversación local? Exporta su contenido antes si quieres conservarlo."))return;
   vault.localChats=vault.localChats.filter(x=>x.id!==c.id);
   if(vault.activeLocalChatId===c.id){clearAction();clearSuggestion();window.sundayStopVoice?.();el("chatInput").value="";vault.activeLocalChatId="main";render();}
   void save();renderChats();renderHeading();window.sundayLog?.("chat","Conversación local eliminada","cancelado");
 }
 function renderHeading(){if(!ensure())return;const c=active();el("currentChatTitle").textContent=c?.title||"Conversación principal";el("chatScope").textContent=c?"Solo este dispositivo · cifrado":"Historial principal · compatible con sincronización";}
 function renderChats(){
   if(!ensure())return;const q=normalize(el("conversationQuery").value),root=el("conversationResults");root.replaceChildren();
   const list=[{id:"main",title:"Conversación principal",messages:vault.messages||[]}].concat(vault.localChats.filter(validChat));
   for(const c of list){
     const matched=c.messages.find(m=>validMessage(m)&&normalize(m.text).includes(q)),matchTitle=normalize(c.title).includes(q);
     if(q&&!matchTitle&&!matched)continue;
     const row=node("div","","studio-row"),name=node("strong",c.title),detail=node("small",c.id==="main"?c.messages.length+" mensajes · principal":c.messages.length+" mensajes · dispositivo");
     const select=btn("",()=>switchTo(c.id),"studio-row-select");select.append(name,detail);
     if(q&&matched)select.append(node("small",matched.text.slice(0,140),"search-excerpt"));
     row.append(select);
     if(c.id!=="main"){row.append(btn("Renombrar",()=>renameChat(c),"mini-action"),btn("Eliminar",()=>deleteChat(c),"mini-action danger"));}
     if(c.id===window.sundayConversationId())row.classList.add("current");
     root.append(row);
   }
   if(!root.children.length)root.append(node("p","No hay coincidencias en tus conversaciones.","hint"));
 }
 function chats(){if(!ensure())return;el("newChatForm").classList.add("hidden");el("conversationQuery").value="";renderChats();open("conversationDialog","conversationQuery");}
 el("chatPicker").onclick=chats;el("newChat").onclick=createChat;el("dialogNewChat").onclick=createChat;el("conversationQuery").oninput=renderChats;
 function draft(text){
   if(!ensure()||activeChat)return;
   const f=el("chatInput");if(f.value.trim()&&!confirm("¿Sustituir el borrador actual del chat?"))return;
   tab("chat");f.value=String(text).slice(0,4000);close("templateDialog");close("commandDialog");f.focus();
 }
 function renderTemplates(){
   if(!ensure())return;const root=el("templateResults"),q=normalize(el("templateQuery").value);root.replaceChildren();
   for(const t of vault.promptTemplates.filter(validTemplate)){
     if(q&&!normalize(t.name+" "+t.text).includes(q))continue;
     const row=node("div","","studio-row");const use=btn("",()=>draft(t.text),"studio-row-select");use.append(node("strong",t.name),node("small",t.text.slice(0,140)));row.append(use);
     row.append(btn("Eliminar",()=>{if(!confirm("¿Eliminar esta plantilla local?"))return;vault.promptTemplates=vault.promptTemplates.filter(x=>x.id!==t.id);void save();renderTemplates();},"mini-action danger"));root.append(row);
   }
   if(!root.children.length)root.append(node("p","Guarda una instrucción que uses a menudo.","hint"));
 }
 function templates(){
   if(!ensure())return;
   el("templateQuery").value="";el("templateName").value="";el("templateText").value=el("chatInput").value.trim().slice(0,1800);
   renderTemplates();open("templateDialog","templateName");
 }
 el("templatesOpen").onclick=templates;el("templateQuery").oninput=renderTemplates;
 el("templateForm").onsubmit=e=>{
   e.preventDefault();if(!ensure())return;
   const name=el("templateName").value.trim(),text=el("templateText").value.trim();
   if(!name||!text||name.length>70||text.length>1800)return;
   if(vault.promptTemplates.length>=limits.templates){alert("Máximo 30 plantillas por dispositivo.");return;}
   if([vault.apiKey,vault.openRouterKey].some(k=>k&&text.includes(k))){alert("No guardes claves de configuración en una plantilla.");return;}
   if(!confirm("¿Guardar esta plantilla cifrada solo en este dispositivo?"))return;
   vault.promptTemplates.push({id:makeId(),name,text,at:Date.now()});void save();el("templateName").value="";el("templateText").value="";renderTemplates();window.sundayLog?.("estudio","Plantilla guardada","ok");
 };
 function exportChat(){
   if(!ensure())return;
   const messages=window.sundayConversationMessages();
   if(!messages.length){alert("Esta conversación aún no tiene mensajes.");return;}
   if(!confirm("Descargar esta conversación como TXT sin cifrado. Cualquiera con acceso al archivo podrá leerla. ¿Continuar?"))return;
   const content=messages.map(m=>(m.role==="assistant"?"Sunday":"Tú")+"\n"+m.text).join("\n\n");
   const url=URL.createObjectURL(new Blob([content],{type:"text/plain;charset=utf-8"}));const a=document.createElement("a");a.href=url;a.download="sunday-conversacion.txt";a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);window.sundayLog?.("chat","Descarga de conversación solicitada","solicitado");
 }
 async function copyAnswer(){
   if(!ensure()||window.sundayIsPaused?.())return;
   const last=[...window.sundayConversationMessages()].reverse().find(m=>m.role==="assistant");
   if(!last||!confirm("Copiar la última respuesta al portapapeles. Otras aplicaciones podrían acceder a ella. ¿Continuar?"))return;
   try{await navigator.clipboard.writeText(last.text);window.sundayLog?.("chat","Respuesta copiada","ok");el("chatStatus").textContent="Última respuesta copiada.";tab("chat");}catch{alert("No se pudo copiar. Revisa el permiso del navegador.");}
 }
 function commands(){
   const result=[
    ["Conversar","Abrir Inicio",()=>tab("chat")],["Nueva conversación","Crear chat cifrado local",createChat],["Buscar conversaciones","Buscar en títulos y mensajes",chats],
    ["Plantillas","Guardar o usar instrucciones locales",templates],["Investigar","Consultar fuentes públicas",()=>{tab("workbench");window.sundayView?.("work","research");el("webQuery").focus();}],
    ["Archivos","Explorar archivo o carpeta elegida",()=>{tab("workbench");window.sundayView?.("work","files");}],["Agenda","Ver tareas y rutinas",()=>tab("tasks")],["Rutinas","Ver próximas revisiones",()=>{tab("tasks");window.sundayView?.("agenda","routines");}],
    ["Memoria","Buscar recuerdos aprobados",()=>{tab("memory");el("memorySearch").focus();}],["Historial de actividad","Ver acciones locales",()=>{tab("workbench");window.sundayView?.("work","history");}],["Ajustes","Proveedores gratuitos y privacidad",()=>tab("settings")],
    ["Preparar WhatsApp","Borrador, no se envía automáticamente",()=>draft("/whatsapp ")],["Preparar correo","Borrador, no se envía automáticamente",()=>draft("/correo ")],["Preparar tarea","Registrar una tarea tras aprobación",()=>draft("/tarea ")],
    ["Copiar última respuesta","Acción del portapapeles con revisión",copyAnswer],["Exportar conversación","TXT sin cifrado, requiere confirmación",exportChat],["Pausar Sunday","Detener acciones pendientes",()=>window.sundayEmergencyStop?.()]
   ];
   for(const t of vault.promptTemplates.filter(validTemplate))result.push(["Plantilla: "+t.name,"Insertar borrador, sin enviarlo",()=>draft(t.text)]);
   return result;
 }
 function renderCommands(){
   if(!ensure())return;const root=el("commandResults"),q=normalize(el("commandQuery").value);root.replaceChildren();
   for(const [label,detail,act] of commands().filter(x=>normalize(x[0]+" "+x[1]).includes(q)).slice(0,25)){
     const b=btn("",()=>{close("commandDialog");act();},"command-option");b.append(node("strong",label),node("small",detail),node("span","↵","command-arrow"));root.append(b);
   }
   if(!root.children.length)root.append(node("p","No hay resultados.","hint"));
 }
 function palette(){if(!ensure())return;el("commandQuery").value="";renderCommands();open("commandDialog","commandQuery");}
 el("paletteOpen").onclick=palette;el("paletteOpenMobile").onclick=palette;el("commandQuery").oninput=renderCommands;
 el("commandQuery").onkeydown=e=>{if(e.key==="Enter"){e.preventDefault();el("commandResults").querySelector("button")?.click();}};
 document.addEventListener("keydown",e=>{if(vault&&(e.ctrlKey||e.metaKey)&&!e.altKey&&e.key.toLowerCase()==="k"){e.preventDefault();if(el("commandDialog").open)close("commandDialog");else palette();}});
 window.sundayStudioRender=renderHeading;
 window.sundayStudioLock=()=>{for(const id of ["commandDialog","conversationDialog","templateDialog"])close(id);for(const id of ["commandQuery","conversationQuery","newChatName","templateName","templateText","templateQuery"])el(id).value="";for(const id of ["commandResults","conversationResults","templateResults"])el(id).replaceChildren();el("currentChatTitle").textContent="Conversación principal";el("chatScope").textContent="";};
 // Copy-aware local backup restore; never overwrite a distinct conversation or template by ID.
 window.sundayStudioBackup=(source,target)=>{
   function merge(key,valid,max){
     const own=Array.isArray(target?.[key])?target[key].filter(valid):[], incoming=source?.[key]??[];
     if(!Array.isArray(incoming)||incoming.some(x=>!valid(x)))throw new Error("Conversaciones o plantillas locales inválidas en la copia.");
     const out=own.map(x=>JSON.parse(JSON.stringify(x)));
     for(const item of incoming){
       const prior=out.find(x=>x.id===item.id);if(prior&&JSON.stringify(prior)===JSON.stringify(item))continue;
       const copy=JSON.parse(JSON.stringify(item));if(prior)copy.id=makeId();out.push(copy);
     }
     if(out.length>max)throw new Error("La copia supera el límite local de conversaciones o plantillas. Exporta y revisa antes de restaurar.");
     return out;
   }
   return {localChats:merge("localChats",validChat,limits.chats),promptTemplates:merge("promptTemplates",validTemplate,limits.templates),activeLocalChatId:"main"};
 };
 renderHeading();
})();
