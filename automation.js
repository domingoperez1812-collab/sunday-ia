"use strict";
(() => {
 const el=id=>document.getElementById(id), maxRoutines=30,maxActivity=120;
 const types={reminder:"Recordatorio",research:"Investigar fuentes",whatsapp:"Borrador WhatsApp",email:"Borrador de correo"};
 const frequencies={daily:"Diaria",weekly:"Semanal"};
 const uid=()=>Array.from(crypto.getRandomValues(new Uint8Array(10)),x=>x.toString(16).padStart(2,"0")).join("");
 let ticking=false, folderRevision=0;
 function state(){
   if(!vault)return false;
   if(!Array.isArray(vault.routines))vault.routines=[];
   if(!Array.isArray(vault.routineDue))vault.routineDue=[];
   if(!Array.isArray(vault.activity))vault.activity=[];
   return true;
 }
 function paused(){return !!vault?.automationPaused;}
 window.sundayIsPaused=paused;
 function save(){void persist(true).catch(()=>{el("routineStatus").textContent="El almacenamiento local está lleno o no disponible. Exporta una copia y revisa el espacio.";});}
 function text(tag,v,cls){const x=document.createElement(tag);x.textContent=v;if(cls)x.className=cls;return x;}
 function btn(label,on,cls){const x=text("button",label,cls);x.type="button";x.onclick=on;return x;}
 function format(at){return Number.isFinite(at)?new Date(at).toLocaleString(undefined,{dateStyle:"medium",timeStyle:"short"}):"Hora no disponible";}
 function log(kind,label,status="ok"){
   if(!state())return;
   if(!["ok","solicitado","error","cancelado","pendiente","pausado"].includes(status))status="pendiente";
   vault.activity.unshift({at:Date.now(),kind:String(kind).slice(0,30),label:String(label).slice(0,100),status});
   vault.activity=vault.activity.slice(0,maxActivity);save();renderHistory();
 }
 window.sundayLog=log;
 function selectView(prefix,view){
   const maps={agenda:{pending:"agendaPending",routines:"agendaRoutines"},work:{research:"workResearch",files:"workFiles",history:"workHistory"}};
   if(!maps[prefix]?.[view])return;
   for(const [key,id] of Object.entries(maps[prefix]))el(id).classList.toggle("hidden",key!==view);
   for(const b of document.querySelectorAll("[data-"+prefix+"-view]")){const selected=b.dataset[prefix+"View"]===view;b.classList.toggle("selected",selected);b.setAttribute("aria-pressed",String(selected));}
 }
 window.sundayView=selectView;
 document.querySelectorAll("[data-agenda-view]").forEach(b=>b.onclick=()=>selectView("agenda",b.dataset.agendaView));
 document.querySelectorAll("[data-work-view]").forEach(b=>b.onclick=()=>selectView("work",b.dataset.workView));
 function gotoTab(tab){document.querySelector('.tab[data-tab="'+tab+'"]').click();}
 function nextAt(time,frequency,from,includeToday=true){
   const [h,m]=time.split(":").map(Number);
   if(!Number.isInteger(h)||!Number.isInteger(m)||h<0||h>23||m<0||m>59)throw new Error("Hora no válida");
   const date=new Date(from);date.setHours(h,m,0,0);
   const days=frequency==="weekly"?7:1;
   if(!includeToday||date.getTime()<=from)date.setDate(date.getDate()+days);
   return date.getTime();
 }
 function advanceAt(r,now){
   const date=new Date(r.nextAt),[h,m]=r.time.split(":").map(Number),days=r.frequency==="weekly"?7:1;
   let count=0;
   do{date.setDate(date.getDate()+days);date.setHours(h,m,0,0);}while(date.getTime()<=now&&++count<10000);
   if(!Number.isFinite(date.getTime())||date.getTime()<=now)return nextAt(r.time,r.frequency,now);
   return date.getTime();
 }
 function validRoutine(r){return !!r&&typeof r.id==="string"&&typeof r.title==="string"&&typeof r.text==="string"&&Object.hasOwn(types,r.type)&&Object.hasOwn(frequencies,r.frequency)&&/^([01]\d|2[0-3]):[0-5]\d$/.test(r.time)&&Number.isFinite(r.nextAt);}
 function tick(){
   if(ticking||!state()||paused()||document.hidden)return;
   ticking=true;let changed=false;const now=Date.now();
   try{
     for(const r of vault.routines.slice(0,maxRoutines)){
       if(!validRoutine(r)||!r.active||r.nextAt>now)continue;
       const when=r.nextAt;
       r.nextAt=advanceAt(r,now);changed=true;
       // At most one open occurrence per routine. No backfill flood after reopening.
       if(!vault.routineDue.some(d=>d.routineId===r.id)){
         vault.routineDue.push({id:uid(),routineId:r.id,title:r.title,type:r.type,text:r.text,dueAt:when});
         vault.routineDue=vault.routineDue.slice(-maxRoutines);
         log("rutina","Nueva revisión pendiente","pendiente");
       }
     }
     if(changed){save();renderRoutines();window.sundayRefreshMascot?.();}
   }finally{ticking=false;}
 }
 window.sundayAutomationTick=tick;
 function renderHistory(){
   if(!state())return;
   const list=el("activityList"),ctx=el("contextHistory");list.replaceChildren();ctx.replaceChildren();
   const today=new Date().toDateString(), recent=vault.activity.filter(x=>x&&new Date(x.at).toDateString()===today).slice(0,3);
   if(!recent.length)ctx.append(text("p","Sin actividad registrada hoy.","hint"));
   for(const v of recent){const i=text("div","","context-event");i.append(text("strong",v.label),text("small",new Date(v.at).toLocaleTimeString(undefined,{hour:"2-digit",minute:"2-digit"})+" · "+v.status));ctx.append(i);}
   if(!vault.activity.length){list.append(text("p","Aquí verás las acciones realizadas, solicitadas o canceladas.","hint"));return;}
   for(const v of vault.activity.slice(0,maxActivity)){
     if(!v||typeof v.label!=="string")continue;
     const article=text("article","","item");
     article.append(text("strong",v.label),text("p",format(v.at)+" · "+(v.kind||"Actividad")+" · "+(v.status||"pendiente"),"meta"));list.append(article);
   }
 }
 function prepareDue(d){
   if(!state()||paused())return;
   if(d.type==="research"){
     if(sensitiveMemory(d.text)||/[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}/.test(d.text)||d.text.length>180){alert("Revisa que la consulta sea pública y breve.");return;}
     if(!confirm("Se consultarán fuentes públicas (Wikipedia, Crossref y Europe PMC). Consulta: "+d.text+". No se enviará el contenido de tu bóveda. ¿Continuar?"))return;
     gotoTab("workbench");selectView("work","research");el("webMode").value="all";window.sundayWorkbenchCommand?.("/investigar "+d.text);
   }else if(d.type==="whatsapp"||d.type==="email"){
     const action=validateAction({type:d.type,text:d.text});
     if(!action||vault.actionsEnabled===false){alert("No se puede preparar: revisa el texto y habilita las acciones en Ajustes.");return;}
     gotoTab("chat");clearSuggestion();offerAction(action);el("actionSuggestion").scrollIntoView({block:"nearest"});el("chatStatus").textContent="Borrador de rutina listo para revisar.";
   }
   log("rutina","Propuesta de rutina preparada","solicitado");
 }
 function renderRoutines(){
   if(!state())return;
   const due=el("routineDue"),list=el("routineList");due.replaceChildren();list.replaceChildren();
   const pending=vault.routineDue.filter(d=>d&&typeof d.id==="string"&&typeof d.title==="string"&&Object.hasOwn(types,d.type));
   if(!pending.length)due.append(text("p","No tienes rutinas pendientes de revisar.","hint"));
   for(const d of pending){
     const card=text("article","","item");card.append(text("strong",d.title),text("p",types[d.type]+" · "+format(d.dueAt),"meta"),text("p",d.text));
     if(d.type!=="reminder"){const b=btn(d.type==="research"?"Buscar fuentes ahora":"Preparar borrador",()=>prepareDue(d));b.disabled=paused();card.append(b);}
     const b=btn("Marcar revisado",()=>{vault.routineDue=vault.routineDue.filter(x=>x.id!==d.id);log("rutina","Revisión marcada","ok");save();renderRoutines();});card.append(b);due.append(card);
   }
   const routines=vault.routines.filter(validRoutine);
   if(!routines.length)list.append(text("p","Crea tu primera rutina para organizar tus pendientes.","hint"));
   for(const r of routines){
     const card=text("article","","item");card.append(text("strong",r.title),text("p",types[r.type]+" · "+frequencies[r.frequency]+" · "+r.time+" · "+(r.active?"Próxima: "+format(r.nextAt):"Desactivada"),"meta"));
     card.append(btn(r.active?"Desactivar":"Activar",()=>{r.active=!r.active;if(r.active)r.nextAt=nextAt(r.time,r.frequency,Date.now());save();renderRoutines();}),btn("Eliminar",()=>{if(!confirm("¿Eliminar esta rutina y descartar sus revisiones pendientes?"))return;vault.routines=vault.routines.filter(x=>x.id!==r.id);vault.routineDue=vault.routineDue.filter(x=>x.routineId!==r.id);save();log("rutina","Rutina eliminada","cancelado");renderRoutines();},"danger"));
     list.append(card);
   }
   el("contextDue").textContent=String(pending.length);el("contextTasks").textContent=vault.tasks.length+" tareas guardadas";
   const agenda=document.querySelector('.tab[data-tab="tasks"]');if(agenda){agenda.dataset.due=String(pending.length);agenda.setAttribute("aria-label",pending.length?"Agenda, "+pending.length+" revisiones pendientes":"Agenda");}
 }
 el("routineForm").onsubmit=e=>{
   e.preventDefault();if(!state()||paused())return;
   const title=el("routineTitle").value.trim(),type=el("routineType").value,content=el("routineText").value.trim(),time=el("routineTime").value,frequency=el("routineFrequency").value;
   if(!title||!content||title.length>100||content.length>500||!Object.hasOwn(types,type)||!Object.hasOwn(frequencies,frequency)||!/^([01]\d|2[0-3]):[0-5]\d$/.test(time))return;
   if(vault.routines.length>=maxRoutines){el("routineStatus").textContent="Límite de 30 rutinas por dispositivo.";return;}
   if(type==="research"&&(content.length>180||sensitiveMemory(content)||/[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}/.test(content))){el("routineStatus").textContent="Usa una consulta pública de hasta 180 caracteres.";return;}
   if(!confirm("Crear rutina: "+title+"\n"+types[type]+" · "+frequencies[frequency]+" a las "+time+" (hora local).\nCada ocurrencia estará pendiente de revisión; no se enviarán mensajes ni se abrirán páginas automáticamente. ¿Guardar?"))return;
   const r={id:uid(),title,type,text:content,time,frequency,nextAt:nextAt(time,frequency,Date.now()),active:true};
   vault.routines.push(r);save();log("rutina","Rutina creada","ok");el("routineTitle").value="";el("routineText").value="";el("routineStatus").textContent="Rutina guardada. Próxima revisión: "+format(r.nextAt)+".";renderRoutines();touch();
 };
 function render(){
   if(!state())return;
   el("pauseBanner").classList.toggle("hidden",!paused());
   el("emergencyStop").disabled=paused();el("mascotEmergency").disabled=paused();el("contextPause").disabled=paused();
   el("contextStatus").textContent=paused()?"Acciones en pausa":"Lista para ayudarte";el("contextMode").textContent=window.sundayLocalAIReady?.()?"IA local de Chrome":vault.apiKey&&vault.geminiFreeConfirmed?"Gemini · proyecto gratuito confirmado":vault.openRouterKey?"OpenRouter · solo modelo gratuito":"Modo local · Sin gastos";
   el("localAutoRead").checked=!!vault.localAutoRead;
   renderRoutines();renderHistory();window.sundayVoiceRefresh?.();window.sundayRefreshMascot?.();
 }
 window.sundayAutomationRender=render;
 el("activityClear").onclick=()=>{if(state()&&confirm("¿Borrar solo el historial local de actividad? No se borrarán recuerdos, tareas ni conversaciones.")){vault.activity=[];save();renderHistory();}};
 function emergency(){
   if(!state()||paused())return;
   vault.automationPaused=true;window.sundayAIOnLock?.();
   if(activeChat){const c=activeChat;activeChat=null;c.abort();el("chatForm").querySelector("button").disabled=false;el("chatCancel").disabled=true;}
   clearAction();clearSuggestion();window.sundayStopVoice?.();window.sundayWorkbenchStop?.();window.sundayPauseSync?.();window.sundayPauseCloud?.();folderRevision++;
   save();log("control","Sunday en pausa","pausado");render();closeCapsule();el("chatStatus").textContent="Sunday está en pausa. Las acciones ya enviadas podrían terminar; lo completado no se deshace automáticamente.";
 }
 window.sundayEmergencyStop=emergency;el("emergencyStop").onclick=emergency;el("contextPause").onclick=emergency;el("contextAgenda").onclick=()=>{gotoTab("tasks");selectView("agenda","routines");};el("contextActivity").onclick=()=>{gotoTab("workbench");selectView("work","history");};
 el("resumeSunday").onclick=()=>{if(!state())return;vault.automationPaused=false;save();log("control","Sunday reanudada","ok");render();window.sundayResumeSync?.();tick();};
 el("localAutoRead").onchange=()=>{if(!state())return;vault.localAutoRead=el("localAutoRead").checked;save();};
 el("folderInspect").onclick=async()=>{
   if(!state()||paused())return;
   const session=vault,ticket=++folderRevision;const status=el("folderStatus"),list=el("folderList");list.replaceChildren();
   if(typeof window.showDirectoryPicker!=="function"){status.textContent="Este navegador no permite seleccionar carpetas. Usa el complemento de escritorio.";return;}
   try{
     const dir=await window.showDirectoryPicker({mode:"read"});if(vault!==session||ticket!==folderRevision||paused())return;
     const items=[];for await(const item of dir.values()){if(vault!==session||ticket!==folderRevision||paused())return;items.push({name:item.name,kind:item.kind});if(items.length>=200)break;}
     items.sort((a,b)=>a.name.localeCompare(b.name));for(const i of items)list.append(text("article",(i.kind==="directory"?"Carpeta · ":"Archivo · ")+i.name,"item"));
     status.textContent=items.length+" elementos del primer nivel"+(items.length===200?" (límite de 200)":"")+". Nada se subió ni modificó.";log("archivos","Carpeta elegida inspeccionada","ok");
   }catch(e){if(vault===session&&ticket===folderRevision)status.textContent=e.name==="AbortError"?"Selección cancelada.":"No se pudo leer la carpeta.";}
 };
 window.sundayAutomationLock=()=>{folderRevision++;el("folderList").replaceChildren();el("folderStatus").textContent="";el("activityList").replaceChildren();el("contextHistory").replaceChildren();el("contextDue").textContent="0";el("contextTasks").textContent="";el("routineDue").replaceChildren();el("routineList").replaceChildren();el("routineTitle").value="";el("routineText").value="";el("routineStatus").textContent="";};
 setInterval(tick,15000);document.addEventListener("visibilitychange",()=>{if(!document.hidden)tick();});
 render();tick();
})();
