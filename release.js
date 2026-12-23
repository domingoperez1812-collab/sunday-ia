"use strict";
// Optional functions kept independent of the encrypted storage format.
(() => {
  const el=id=>document.getElementById(id);
  const recType=window.SpeechRecognition||window.webkitSpeechRecognition;
  let recognition=null, speaking=false, backupBusy=false;
  const voiceInput=el("voiceInput"), voiceRead=el("voiceRead"), voiceStatus=el("voiceStatus");
  function voiceButtons(){
    voiceInput.disabled=!vault||!recType||!!window.sundayIsPaused?.();
    voiceRead.disabled=!vault||!!window.sundayIsPaused?.()||!window.speechSynthesis||!(conversationMessages().some(m=>m.role==="assistant"));
    voiceInput.textContent=recognition?"Detener dictado":"Dictar";
    voiceRead.textContent=speaking?"Detener lectura":"Leer";voiceRead.setAttribute("aria-label",speaking?"Detener lectura":"Leer respuesta");
    window.sundayRefreshMascot?.();
  }
  function stopVoice(){
    const old=recognition;recognition=null;
    if(old)try{old.abort();}catch{}
    if(speaking&&window.speechSynthesis)window.speechSynthesis.cancel();
    speaking=false;voiceButtons();
  }
  voiceInput.onclick=()=>{
    if(!vault||!recType||window.sundayIsPaused?.())return;
    if(recognition){stopVoice();voiceStatus.textContent="Dictado detenido.";return;}
    if(!confirm("El reconocimiento de voz de tu navegador puede enviar audio a su servicio de voz. Sunday solo insertará el texto, no enviará el mensaje ni grabará en segundo plano. ¿Iniciar dictado?"))return;
    const session=vault; const input=el("chatInput");const base=input.value;
    const r=new recType();recognition=r;
    r.lang="es-DO";r.interimResults=false;r.continuous=false;
    r.onresult=e=>{
      if(vault!==session||recognition!==r)return;
      const words=Array.from(e.results).filter(result=>result.isFinal).map(result=>result[0]?.transcript||"").join(" ").trim();
      input.value=[base,words].filter(Boolean).join(" ").slice(0,4000);
      voiceStatus.textContent="Texto insertado. Revísalo antes de enviarlo.";touch();
    };
    r.onerror=e=>{if(recognition===r&&vault===session)voiceStatus.textContent=e.error==="not-allowed"?"No se concedió el permiso de micrófono.":"Dictado no disponible: prueba de nuevo o escribe.";};
    r.onend=()=>{if(recognition===r){recognition=null;voiceButtons();}};
    try{r.start();voiceStatus.textContent="Escuchando…";voiceButtons();touch();}catch{recognition=null;voiceButtons();voiceStatus.textContent="No se pudo iniciar el dictado.";}
  };
  voiceRead.onclick=()=>{
    if(!vault||!window.speechSynthesis||window.sundayIsPaused?.())return;
    if(speaking){stopVoice();voiceStatus.textContent="Lectura detenida.";return;}
    const last=[...conversationMessages()].reverse().find(m=>m.role==="assistant");
    const voice=window.speechSynthesis.getVoices().find(v=>v.localService&&/^es(?:-|$)/i.test(v.lang));
    if(!last||!voice){voiceStatus.textContent="No hay una voz española local disponible. No se enviará texto a otro servicio.";return;}
    const session=vault;const u=new SpeechSynthesisUtterance(last.text.slice(0,6000));u.voice=voice;u.lang=voice.lang;u.rate=.95;
    u.onend=u.onerror=()=>{if(vault===session){speaking=false;voiceButtons();}};
    speaking=true;voiceButtons();window.speechSynthesis.speak(u);touch();
  };
  new MutationObserver(voiceButtons).observe(el("chatLog"),{childList:true,subtree:true});
  new MutationObserver(voiceButtons).observe(el("appShell"),{attributes:true,attributeFilter:["class"]});
  voiceButtons();

  el("geminiFreeConfirmed").onchange=async()=>{
    if(!vault)return;
    if(el("geminiFreeConfirmed").checked&&!vault.apiKey){el("geminiFreeConfirmed").checked=false;alert("Guarda primero tu clave Gemini.");return;}
    const target=vault;target.geminiFreeConfirmed=el("geminiFreeConfirmed").checked;
    try{await persist();if(vault===target)render();}catch{if(vault===target){target.geminiFreeConfirmed=false;el("geminiFreeConfirmed").checked=false;el("apiStatus").textContent="No se pudo guardar la confirmación. Gemini se mantiene desactivado.";}}
  };
  el("chatCancel").onclick=()=>{
    if(!vault||!activeChat)return;
    const c=activeChat;activeChat=null;c.abort();el("chatForm").querySelector("button").disabled=false;el("chatCancel").disabled=true;
    render();window.sundayLog?.("chat","Respuesta detenida","cancelado");el("chatStatus").textContent="Respuesta detenida. El mensaje enviado permanece en tu historial cifrado.";touch();
  };
  function profileValid(data) {
    const profile=onlyProfileData(data);
    for(const m of profile.memories)if(!m||typeof m.text!=="string"||typeof m.category!=="string")throw new Error("Recuerdos inválidos.");
    for(const t of profile.tasks)if(!t||typeof t.text!=="string")throw new Error("Tareas inválidas.");
    for(const m of profile.messages)if(!m||!["user","assistant"].includes(m.role)||typeof m.text!=="string")throw new Error("Historial inválido.");
    return profile;
  }
  async function restore(first){
    if(backupBusy||cloudBusy||activeChat||(!first&&window.sundayIsPaused?.()))return;
    const fileId=first?"backupFirst":"backupFile", passId=first?"backupFirstPass":"backupPass", status=el(first?"backupFirstStatus":"backupStatus"), button=el(first?"backupFirstRestore":"backupRestore");
    const file=el(fileId).files?.[0], password=el(passId).value;
    if(!file||!password){status.textContent="Selecciona la copia e introduce su contraseña maestra.";return;}
    if(file.size>10_000_000){status.textContent="El archivo excede el límite de 10 MB.";return;}
    const target=vault,key=cryptoKey,storage=STORE_KEY,epoch=accountEpoch,owner=accountSession;
    const current=()=>vault===target&&cryptoKey===key&&storage===STORE_KEY&&epoch===accountEpoch&&owner===accountSession;
    if(first?getStored()||target:!target||!key)return;
    backupBusy=true;cloudBusy=true;button.disabled=true;el(passId).value="";el(fileId).value="";status.textContent="Verificando copia…";
    try{
      await saveQueue.catch(()=>{throw new Error("Primero resuelve los cambios locales sin guardar.");});
      const oldRaw=localStorage.getItem(storage);
      const record=checkAccountRecord(JSON.parse(await file.text()));
      const importedKey=await deriveKey(password,unb64(record.salt));
      const decrypted=await decryptVault(record.record,importedKey);const data=profileValid(decrypted);
      if(!current()||(!first&&window.sundayIsPaused?.())||(first&&getStored())||localStorage.getItem(storage)!==oldRaw||activeChat)throw new Error("La sesión cambió; no se restauró nada.");
      const counts=data.memories.length+" recuerdos, "+data.tasks.length+" tareas y "+data.messages.length+" mensajes.";
      if(!confirm("Copia verificada: "+counts+(first?" Se creará la bóveda en este dispositivo.":" Se sustituirán los datos locales. Conserva una copia del estado actual antes de continuar.")+" Tus claves API no se importarán desde el archivo. ¿Restaurar ahora?")){status.textContent="Restauración cancelada.";return;}
      const localExtras=first?{routines:[],activity:[],routineDue:[],automationPaused:false}:{routines:target.routines||[],activity:target.activity||[],routineDue:target.routineDue||[],automationPaused:!!target.automationPaused,localAutoRead:!!target.localAutoRead};
      const studioExtras=window.sundayStudioBackup?.(decrypted,first?null:target)||{};
      const next={...emptyVault(),...data,...localExtras,...studioExtras,apiKey:first?"":target.apiKey,openRouterKey:first?"":target.openRouterKey,geminiFreeConfirmed:!first&&target.geminiFreeConfirmed===true};
      const restoredKey=first?importedKey:key;const salt=first?record.salt:getStored().salt;
      const encrypted=await encryptVault(next,restoredKey);
      if(!current()||(!first&&window.sundayIsPaused?.())||localStorage.getItem(storage)!==oldRaw||activeChat)throw new Error("La sesión cambió; no se restauró nada.");
      // A backup restores to the current local vault; never automatically uploads a restored copy.
      localStorage.setItem(storage+"_auto_sync_v15","off");
      setStored({version:1,salt,record:encrypted});
      if(first){cryptoKey=restoredKey;vault=next;show("appShell");}
      else{clearAction();clearSuggestion();stopVoice();window.sundayWorkbenchLock?.();Object.assign(target,next);delete target.syncBase;vault=target;}
      resetSyncNotice();render();touch();status.textContent="Copia restaurada en este dispositivo. No se envió a internet.";
      if(first)el("chatStatus").textContent="Copia local restaurada. Configura las claves API si necesitas conversar.";
    }catch(e){if(current())status.textContent=e.name==="OperationError"?"Contraseña de copia incorrecta o archivo dañado. No se reemplazó nada.":e.message||"No se pudo restaurar la copia.";}
    finally{backupBusy=false;cloudBusy=false;button.disabled=false;}
  }
  el("backupFirstRestore").onclick=()=>void restore(true);
  el("backupRestore").onclick=()=>void restore(false);
  // Floating mascot: reflects visible, observable actions, not background surveillance.
  const mascot=el("capsuleToggle"), mascotImg=el("mascotImage"), mascotState=el("capsuleState");
  const labels={ready:"¡Hola! ¿Qué hacemos?",working:"Estoy trabajando…",listening:"Te escucho…",review:"¿Lo revisamos?",answer:"¡Aquí lo tienes!",happy:"¡Hecho!",error:"Algo salió mal",paused:"En pausa"};
  const images={ready:"otter-3d-ready.png",working:"otter-3d-working.png",review:"otter-3d-review.png",answer:"otter-3d-reply.png",happy:"otter-3d-happy.png",error:"otter-3d-error.png",listening:"otter-3d-listening.png",paused:"otter-3d-review.png"};
  let lastState="",lastNotice="",noticeUntil=0,mascotTimer=null;
  function updateMascot(){
    if(!vault)return;
    const panel=document.querySelector(".panel.active")?.id;
    const status=panel==="workbench"?el("workbenchStatus").textContent:panel==="settings"?el("backupStatus").textContent:el("chatStatus").textContent;
    let state="ready";
    if(window.sundayIsPaused?.())state="paused";
    else if(recognition)state="listening";
    else if(activeChat||!el("webStop").disabled||backupBusy)state="working";
    else if(pendingMemory||pendingAction||!el("deskPlan").classList.contains("hidden"))state="review";
    else if(speaking)state="answer";
    else {
      if(status!==lastNotice){lastNotice=status;noticeUntil=Date.now()+6500;clearTimeout(mascotTimer);mascotTimer=setTimeout(updateMascot,6650);}
      if(Date.now()<noticeUntil){
        if(/respuesta recibida/i.test(status))state="answer";
        else if(/fuentes encontradas|informe preparado|copia restaurada|guardado cifrad|copiado al portapapeles|archivo guardado|tarea guardada/i.test(status))state="happy";
        else if(/no se pudo|no respondieron|no está disponible|no pude|algo salió mal|límite gratuito/i.test(status))state="error";
      }
    }
    if(state==="ready"&&vault.routineDue?.length)state="review";
    if(state!==lastState){lastState=state;mascot.dataset.state=state;mascotImg.src=images[state];mascotState.textContent=labels[state];}
  }
  mascotImg.onerror=()=>{if(!mascotImg.src.endsWith("/otter-3d-ready.png"))mascotImg.src=images.ready;};
  const reducedMotion=window.matchMedia("(prefers-reduced-motion: reduce)");
  setInterval(()=>{if(vault&&lastState==="ready"&&!reducedMotion.matches&&!document.hidden){mascotImg.src="otter-3d-blink.png";setTimeout(()=>{if(vault&&lastState==="ready")mascotImg.src=images.ready;},165);}},4800);
  window.sundayRefreshMascot=updateMascot;
  el("mascotClose").onclick=()=>{closeCapsule();mascot.focus();};
  el("mascotLock").onclick=lock;
  el("mascotEmergency").onclick=()=>window.sundayEmergencyStop?.();
  document.addEventListener("keydown",e=>{if(e.key==="Escape"&&mascot.getAttribute("aria-expanded")==="true"){closeCapsule();mascot.focus();}});
  document.addEventListener("pointerdown",e=>{if(mascot.getAttribute("aria-expanded")==="true"&&!e.target.closest(".mascot-dock"))closeCapsule();});
  document.querySelectorAll(".tab").forEach(b=>b.addEventListener("click",()=>updateMascot()));
  updateMascot();
  window.sundayAutoRead=()=>{if(vault?.localAutoRead&&!document.hidden&&!window.sundayIsPaused?.()&&!speaking)voiceRead.click();};
  window.sundayVoiceRefresh=voiceButtons;window.sundayStopVoice=stopVoice;
  document.addEventListener("visibilitychange",()=>{if(document.hidden)stopVoice();});
  window.sundayReleaseLock=()=>{
    stopVoice();clearTimeout(mascotTimer);lastState="";lastNotice="";noticeUntil=0;voiceStatus.textContent="Micrófono y lectura detenidos.";el("chatCancel").disabled=true;
    for(const id of ["backupFirst","backupFirstPass","backupFile","backupPass"])el(id).value="";
    el("backupFirstStatus").textContent="";el("backupStatus").textContent="";
  };
})();
