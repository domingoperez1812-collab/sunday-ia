"use strict";
const PUBLIC_SITE="https://domingoperez1812-collab.github.io/sunday-ia/";
const LOCAL_VAULT_KEY="sunday_vault_v1";
const accountConfig=window.SUNDAY_FIREBASE||{};
let accountSession=null, accountBusy=false, accountEpoch=0, cloudBusy=false,cloudManualAbort=null;
const AC=$;
function configReady(){return /^AIza[\w-]{20,}$/.test(accountConfig.apiKey||"")&&/^[a-z0-9-]{6,30}$/.test(accountConfig.projectId||"");}
function accountIdentity(){return accountSession?accountSession.uid:"";}
function accountStatus(text){AC("accountStatus").textContent=text;}
function authMessage(code){
  if(["INVALID_LOGIN_CREDENTIALS","INVALID_PASSWORD","EMAIL_NOT_FOUND","USER_DISABLED"].includes(code))return "Correo o contraseña incorrectos, o cuenta no disponible.";
  if(["API_KEY_INVALID","API_KEY_SERVICE_BLOCKED","API_KEY_HTTP_REFERRER_BLOCKED"].includes(code))return "Firebase rechazó la configuración de acceso.";
  if(code==="WEAK_PASSWORD"||code==="PASSWORD_DOES_NOT_MEET_REQUIREMENTS")return "La contraseña no cumple los requisitos de Firebase.";
  if(code==="INVALID_EMAIL")return "Introduce un correo válido.";
  if(code==="EMAIL_EXISTS")return "Ese correo ya tiene una cuenta. Inicia sesión.";
  if(code==="TOO_MANY_ATTEMPTS_TRY_LATER")return "Demasiados intentos. Espera y vuelve a probar.";
  if(code==="OPERATION_NOT_ALLOWED")return "El administrador debe activar el acceso por correo en Firebase.";
  return "No se pudo completar el acceso. Revisa la conexión y la configuración.";
}
async function authCall(action,body){
  if(!configReady())throw new Error("El administrador aún no ha configurado Firebase. [CONFIG]");
  const etapa={signUp:"REGISTRO",signInWithPassword:"ACCESO",lookup:"VERIFICACION",sendOobCode:"CORREO"}[action]||"AUTH";
  let response,data;
  try{
    ({response,data}=await requestJSON("https://identitytoolkit.googleapis.com/v1/accounts:"+action+"?key="+encodeURIComponent(accountConfig.apiKey),{
      method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body),cache:"no-store"
    }));
  }catch{throw new Error("No se pudo contactar a Firebase. ["+etapa+" · RED]");}
  if(!data||typeof data!=="object")throw new Error("Respuesta no válida de Firebase. ["+etapa+" · HTTP "+response.status+"]");
  if(!response.ok){
    const raw=String(data.error?.message||"").split(" : ")[0];
    const reason=data.error?.details?.find(x=>x?.reason==="API_KEY_INVALID"||x?.reason==="API_KEY_SERVICE_BLOCKED"||x?.reason==="API_KEY_HTTP_REFERRER_BLOCKED")?.reason;
    const known=["API_KEY_INVALID","API_KEY_SERVICE_BLOCKED","API_KEY_HTTP_REFERRER_BLOCKED","INVALID_LOGIN_CREDENTIALS","INVALID_PASSWORD","EMAIL_NOT_FOUND","USER_DISABLED","EMAIL_EXISTS","TOO_MANY_ATTEMPTS_TRY_LATER","OPERATION_NOT_ALLOWED","INVALID_EMAIL","WEAK_PASSWORD","PASSWORD_DOES_NOT_MEET_REQUIREMENTS","INVALID_ID_TOKEN","TOKEN_EXPIRED","USER_NOT_FOUND","ADMIN_ONLY_OPERATION","CONFIGURATION_NOT_FOUND","QUOTA_EXCEEDED","CAPTCHA_CHECK_FAILED","MISSING_RECAPTCHA_TOKEN","INVALID_RECAPTCHA_TOKEN"];
    const code=reason|| (known.includes(raw)?raw:"HTTP "+response.status);
    throw new Error(authMessage(code)+" ["+etapa+" · "+code+"]");
  }
  return data;
}
function updateAccountUI(){
  AC("accountBadge").textContent=accountSession?"Cuenta activa":"Uso local";
  AC("accountEmailLabel").textContent=accountSession?accountSession.email:"Sin cuenta conectada";
  AC("cloudPanel").classList.toggle("hidden",!accountSession);
  AC("accountSetupOptions").classList.toggle("hidden",!accountSession);
  AC("accountConfigNote").classList.toggle("hidden",configReady());
  AC("accountSignout").classList.toggle("hidden",!accountSession);
}
async function switchVault(session){
  const epoch=++accountEpoch;
  if(cryptoKey)lock();
  await saveQueue.catch(()=>{});
  if(epoch!==accountEpoch)return;
  if(typeof selectedBackup!=="undefined")selectedBackup=null;
  if(!session)window.sundaySessionForgetAccount?.();
  accountSession=session;
  STORE_KEY=session?LOCAL_VAULT_KEY+"_account_"+session.uid:LOCAL_VAULT_KEY;
  updateAccountUI();window.sundaySessionIdentity?.();show(getStored()?"unlockScreen":"setupScreen");
}
AC("accountEntry").addEventListener("click",async()=>{
  if(accountBusy||cloudBusy)return;
  if(typeof selectedBackup!=="undefined")selectedBackup=null;
  if(cryptoKey)lock();
  accountEpoch++;await saveQueue.catch(()=>{});
  AC("accountPassword").value="";accountStatus("");updateAccountUI();show("accountScreen");
});
AC("useLocalAccount").addEventListener("click",async()=>{if(!accountBusy&&!cloudBusy)await switchVault(null);});
AC("accountSignout").addEventListener("click",async()=>{if(!accountBusy&&!cloudBusy)await switchVault(null);});
AC("backToVault").addEventListener("click",()=>{if(!accountBusy){accountEpoch++;show(getStored()?"unlockScreen":"setupScreen");}});
function setAuthBusy(value){accountBusy=value;for(const id of ["accountLogin","accountRegister","accountReset","accountVerify","useLocalAccount","backToVault","accountSignout"])AC(id).disabled=value;}
async function performAuth(kind){
  if(accountBusy)return;
  const email=AC("accountEmail").value.trim(),password=AC("accountPassword").value;
  if(!email||!AC("accountEmail").checkValidity()){accountStatus("Introduce un correo válido.");return;}
  if(kind!=="reset"&&(!password||(kind==="register"&&password.length<8))){accountStatus("Introduce tu contraseña de cuenta (mínimo 8 caracteres al registrarte).");return;}
  setAuthBusy(true);accountStatus("Conectando…");
  try{
    if(kind==="reset"){
      try{await authCall("sendOobCode",{requestType:"PASSWORD_RESET",email});}catch(e){if(!configReady())throw e;}
      accountStatus("Si el correo tiene una cuenta, recibirás instrucciones de recuperación.");return;
    }
    const data=await authCall(kind==="register"?"signUp":"signInWithPassword",{email,password,returnSecureToken:true});
    const lookup=await authCall("lookup",{idToken:data.idToken});
    const user=lookup.users?.[0];
    if(!user?.emailVerified){
      if(kind==="register"||kind==="verify"){
        await authCall("sendOobCode",{requestType:"VERIFY_EMAIL",idToken:data.idToken});
        accountStatus("Revisa tu correo y confirma la dirección. Después inicia sesión nuevamente.");
      }else accountStatus("Debes verificar tu correo antes de usar la cuenta. Pulsa Reenviar verificación si la necesitas.");
      return;
    }
    if(!/^[A-Za-z0-9_-]{1,128}$/.test(data.localId))throw new Error("Identidad no válida.");
    AC("accountPassword").value="";
    await switchVault({uid:data.localId,email:user.email||email,token:data.idToken,refreshToken:typeof data.refreshToken==="string"?data.refreshToken:"",expires:Date.now()+Number(data.expiresIn||3600)*1000});
  }catch(error){accountStatus(error.message||"No se pudo conectar.");}
  finally{AC("accountPassword").value="";setAuthBusy(false);}
}
AC("accountForm").addEventListener("submit",e=>{e.preventDefault();performAuth("login");});
AC("accountRegister").addEventListener("click",()=>performAuth("register"));
AC("accountVerify").addEventListener("click",()=>performAuth("verify"));
AC("accountReset").addEventListener("click",()=>performAuth("reset"));

async function requireCloudSession(signal){
  const session=accountSession,epoch=accountEpoch;
  if(!session)throw new Error("Abre Cuenta e inicia sesión.");
  if(Date.now()<session.expires-60000)return session;
  if(!session.refreshToken)throw new Error("Tu sesión venció. Abre Cuenta e inicia sesión nuevamente.");
  const {response,data}=await requestJSON("https://securetoken.googleapis.com/v1/token?key="+encodeURIComponent(accountConfig.apiKey),{
    method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body:new URLSearchParams({grant_type:"refresh_token",refresh_token:session.refreshToken}),cache:"no-store",signal
  });
  if(accountSession!==session||accountEpoch!==epoch||signal?.aborted)throw new Error("La sesión cambió.");
  if(!response.ok||data?.user_id!==session.uid||typeof data.id_token!=="string"||typeof data.refresh_token!=="string"||!Number.isFinite(Number(data.expires_in)))throw new Error("Tu sesión venció. Abre Cuenta e inicia sesión nuevamente.");
  session.token=data.id_token;session.refreshToken=data.refresh_token;session.expires=Date.now()+Number(data.expires_in)*1000;window.sundaySessionIdentity?.();return session;
}
function cloudUrl(session){return "https://firestore.googleapis.com/v1/projects/"+encodeURIComponent(accountConfig.projectId)+"/databases/(default)/documents/sundayAccounts/"+encodeURIComponent(session.uid);}
async function cloudRead(session,signal){
  const {response:res,data}=await requestJSON(cloudUrl(session),{headers:{Authorization:"Bearer "+session.token},cache:"no-store",signal});
  if(res.status===404)return null;
  if(!res.ok)throw new Error("No se pudo acceder a tu copia. Comprueba la sesión y las reglas de Firebase.");
  if(!data||typeof data!=="object")throw new Error("Respuesta no válida del servicio de copias.");
  return data;
}
function cloudError(text){AC("cloudStatus").textContent=text;AC("accountSetupStatus").textContent=text;}
function onlyProfileData(data){
  if(!data||!Array.isArray(data.memories)||!Array.isArray(data.tasks)||!Array.isArray(data.messages))throw new Error("La copia no es válida.");
  return {memories:data.memories,tasks:data.tasks,messages:data.messages,memorySuggestions:data.memorySuggestions!==false,actionsEnabled:data.actionsEnabled!==false};
}
function checkAccountRecord(o){
  if(!o||o.version!==1||o.record?.version!==1||typeof o.salt!=="string"||typeof o.record.iv!=="string"||typeof o.record.ciphertext!=="string")throw new Error("Copia inválida.");
  if(unb64(o.salt).length!==16||unb64(o.record.iv).length!==12||unb64(o.record.ciphertext).length<16)throw new Error("Copia dañada.");
  return o;
}
function sourceRecord(doc){
  const value=doc?.fields?.snapshot?.stringValue;
  if(typeof value!=="string"||value.length>850000)throw new Error("No existe una copia válida.");
  return checkAccountRecord(JSON.parse(value));
}
async function uploadCloud(){
  if(window.sundayIsPaused?.()){cloudError("Sunday está en pausa.");return;}
  if(cloudBusy){cloudError("Hay otra operación de copia en curso. Intenta de nuevo en unos segundos.");return;}
  if(!vault)return;
  cloudBusy=true;const controller=new AbortController();cloudManualAbort=controller;
  try{
    const session=await requireCloudSession(controller.signal),source=vault,key=cryptoKey,stored=getStored(),epoch=accountEpoch;
    if(!confirm("Enviar una copia CIFRADA de tus recuerdos, tareas y conversaciones a Firebase. No se incluirán tus claves API como configuración. Revisa que no hayas escrito secretos en tus mensajes. ¿Continuar?"))return;
    const snapshot=JSON.parse(JSON.stringify(onlyProfileData(source)));
    const encrypted=await encryptVault(snapshot,key);
    const value=JSON.stringify({version:1,salt:stored.salt,record:encrypted});
    if(value.length>850000)throw new Error("La copia es demasiado grande. Exporta una copia local.");
    const previous=await cloudRead(session,controller.signal);
    if(previous&&!confirm("Ya tienes una copia en tu cuenta. ¿Reemplazarla con los datos de este dispositivo?"))return;
    if(controller.signal.aborted||window.sundayIsPaused?.()||accountEpoch!==epoch||accountSession!==session||vault!==source)throw new Error("Se canceló la operación al cambiar de sesión.");
    const precondition=previous?"currentDocument.updateTime="+encodeURIComponent(previous.updateTime):"currentDocument.exists=false";
    const {response:res}=await requestJSON(cloudUrl(session)+"?"+precondition,{method:"PATCH",signal:controller.signal,headers:{Authorization:"Bearer "+session.token,"Content-Type":"application/json"},body:JSON.stringify({fields:{snapshot:{stringValue:value},schema:{integerValue:"1"}}})});
    if(!res.ok)throw new Error("No se guardó la copia. Puede haber cambiado en otro dispositivo o estar bloqueada por las reglas.");
    if(typeof markManualSync==="function"&&accountSession===session&&vault===source&&accountEpoch===epoch)await markManualSync(snapshot);
    cloudError("Copia cifrada guardada en tu cuenta. Las claves API permanecen en este dispositivo.");
  }catch(e){cloudError(e.message);}finally{if(cloudManualAbort===controller)cloudManualAbort=null;cloudBusy=false;}
}
async function restoreCloud(password,initial){
  if(window.sundayIsPaused?.())return;
  if(cloudBusy)return;
  cloudBusy=true;const controller=new AbortController();cloudManualAbort=controller;
  try{
    const session=await requireCloudSession(controller.signal),epoch=accountEpoch,localVault=vault,key=cryptoKey,storage=STORE_KEY;
    if(!initial&&!localVault)throw new Error("Desbloquea primero tu bóveda.");
    if(initial&&getStored())throw new Error("Ya existe una bóveda en este dispositivo.");
    if(!password)throw new Error("Introduce la contraseña maestra de la copia.");
    if(!initial&&!confirm("Se reemplazarán recuerdos, tareas y conversaciones de este dispositivo. Tus claves API locales se conservarán. ¿Continuar?"))return;
    const record=sourceRecord(await cloudRead(session,controller.signal));
    const cloudKey=await deriveKey(password,unb64(record.salt));
    const data=onlyProfileData(await decryptVault(record.record,cloudKey));
    if(controller.signal.aborted||window.sundayIsPaused?.()||accountEpoch!==epoch||accountSession!==session||STORE_KEY!==storage||(!initial&&(vault!==localVault||cryptoKey!==key))||(initial&&getStored()))throw new Error("La sesión cambió; operación cancelada.");
    if(initial){
      const newVault={...data,apiKey:"",openRouterKey:""};
      const encrypted=await encryptVault(newVault,cloudKey);
      if(controller.signal.aborted||window.sundayIsPaused?.()||accountEpoch!==epoch||STORE_KEY!==storage||getStored())throw new Error("La sesión cambió.");
      setStored({version:1,salt:record.salt,record:encrypted});cryptoKey=cloudKey;vault=newVault;
    }else{
      if(activeChat){activeChat.abort();activeChat=null;AC("chatForm").querySelector("button[type=submit]").disabled=false;AC("chatCancel").disabled=true;}
      clearSuggestion();clearAction();
      Object.assign(localVault,data);await persist();
    }
    if(accountEpoch===epoch&&vault){if(typeof markManualSync==="function")await markManualSync(data);if(accountEpoch===epoch&&vault){show("appShell");render();touch();}}
    cloudError("Copia restaurada. Configura tus claves API locales si es un dispositivo nuevo.");
  }catch(e){cloudError(e.name==="OperationError"?"Contraseña maestra incorrecta o copia dañada.":e.message);}
  finally{if(cloudManualAbort===controller)cloudManualAbort=null;cloudBusy=false;}
}
AC("cloudUpload").addEventListener("click",uploadCloud);
AC("cloudRestore").addEventListener("click",async()=>{const p=AC("cloudPassword").value;AC("cloudPassword").value="";await restoreCloud(p,false);});
AC("cloudInitialRestore").addEventListener("click",async()=>{const p=AC("accountRestorePassword").value;AC("accountRestorePassword").value="";await restoreCloud(p,true);});
AC("adoptLocal").addEventListener("click",async()=>{
  if(cloudBusy||!accountSession||getStored())return;cloudBusy=true;
  try{
    const epoch=accountEpoch,record=checkAccountRecord(JSON.parse(localStorage.getItem(LOCAL_VAULT_KEY)||"null"));
    const password=AC("accountRestorePassword").value;AC("accountRestorePassword").value="";
    const key=await deriveKey(password,unb64(record.salt));const data=await decryptVault(record.record,key);onlyProfileData(data);
    if(accountEpoch!==epoch||getStored())throw new Error("Sesión modificada.");
    if(!confirm("Copiar tu bóveda local a esta cuenta en ESTE dispositivo. La original se conservará. ¿Continuar?"))return;
    setStored(record);cryptoKey=key;vault=data;
    show("appShell");render();touch();cloudError("Bóveda local copiada. No se ha enviado nada a la nube.");
  }catch(e){cloudError("No se pudo copiar la bóveda local. Comprueba que exista y que la contraseña sea correcta.");}
  finally{cloudBusy=false;}
});
AC("shareSunday").addEventListener("click",async()=>{
  try{
    if(window.SundayBridge&&typeof nativeRequest==="function"){await nativeRequest("share",PUBLIC_SITE);return;}
    if(navigator.share){await navigator.share({title:"Sunday IA",text:"Prueba Sunday IA, asistente personal.",url:PUBLIC_SITE});return;}
    await navigator.clipboard.writeText(PUBLIC_SITE);alert("Enlace copiado.");
  }catch{alert("Enlace para compartir: "+PUBLIC_SITE);}
});
updateAccountUI();

window.sundayPauseCloud=()=>{if(cloudManualAbort)cloudManualAbort.abort();};
