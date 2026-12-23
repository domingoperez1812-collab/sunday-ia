"use strict";
// Public queries and local documents have independent controls. Neither lane uses the chat model.
(() => {
  const el=id=>document.getElementById(id);
  const open=()=>document.querySelector('[data-tab="workbench"]').click();
  const ws=el('workbenchStatus'), fs=el('deskStatus');
  let search=null, proposal=null, writing=false, revision=0;
  let latest={query:"",items:[]};
  const enc=new TextEncoder();
  const maxText=80000;
  const field=el('deskText'), filename=el('deskName');
  const plain=(s,max=400)=>typeof s==='string'?s.replace(/<[^>]*>/g,' ').replace(/&(?:quot|#34);/g,'"').replace(/&(?:amp|#38);/g,'&').replace(/&nbsp;/g,' ').replace(/\s+/g,' ').trim().slice(0,max):"";
  const wikiHosts={es:"es.wikipedia.org",en:"en.wikipedia.org"};
  const protect={
    // Queries sent to third-party search sources are public information only.
    ok(q){return !!q&&q.length<=180&&!sensitiveMemory(q)&&!/[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}/.test(q);}
  };
  function wikiURL(lang,q){
    const url=new URL("https://"+wikiHosts[lang]+"/w/api.php");
    url.search=new URLSearchParams({action:"query",list:"search",srsearch:q,srlimit:"5",format:"json",formatversion:"2",origin:"*"});
    return url;
  }
  function crossURL(q){
    const url=new URL("https://api.crossref.org/works");
    url.search=new URLSearchParams({query:q,rows:"5",select:"DOI,title,container-title,published"});
    return url;
  }
  async function get(url,parent){
    const {response,data}=await requestJSON(url,{credentials:"omit",referrerPolicy:"no-referrer",redirect:"error",signal:parent},8500);
    if(!response.ok||!data)throw new Error("Fuente no disponible");
    return data;
  }
  async function wiki(lang,q,signal){
    const data=await get(wikiURL(lang,q),signal);
    if(!Array.isArray(data.query?.search))throw new Error("Formato no reconocido");
    return data.query.search.slice(0,5).filter(i=>i&&Number.isSafeInteger(i.pageid)&&i.pageid>0&&plain(i.title)).map(i=>({
      title:plain(i.title,170), detail:plain(i.snippet),
      source:"Wikipedia · "+(lang==="es"?"español":"inglés"),
      url:"https://"+wikiHosts[lang]+"/?curid="+i.pageid
    }));
  }
  async function health(q,signal){
    const url=new URL("https://www.ebi.ac.uk/europepmc/webservices/rest/search");
    url.search=new URLSearchParams({query:q,format:"json",pageSize:"5",resultType:"lite"});
    const data=await get(url,signal);
    if(!Array.isArray(data.resultList?.result))throw new Error("Formato no reconocido");
    return data.resultList.result.slice(0,5).filter(r=>r&&typeof r.id==="string"&&/^[A-Za-z0-9.-]{1,40}$/.test(r.id)&&typeof r.source==="string"&&/^[A-Z]{2,5}$/.test(r.source)&&plain(r.title)).map(r=>({title:plain(r.title,200),detail:[plain(r.authorString,100),plain(r.journalTitle,120),plain(r.pubYear,8)].filter(Boolean).join(" · "),source:"Europe PMC · referencia",url:"https://europepmc.org/article/"+encodeURIComponent(r.source)+"/"+encodeURIComponent(r.id)}));
  }
  async function cross(q,signal){
    const data=await get(crossURL(q),signal);
    if(!Array.isArray(data.message?.items))throw new Error("Formato no reconocido");
    return data.message.items.slice(0,5).filter(i=>i&&typeof i.DOI==="string"&&/^10\.\d{4,9}\/[\w.()/:;+-]+$/i.test(i.DOI)&&plain(i.title?.[0])).map(i=>{
      const year=i.published?.["date-parts"]?.[0]?.[0];
      return {title:plain(i.title[0],200),detail:[plain(i["container-title"]?.[0],160),Number.isInteger(year)?year:""].filter(Boolean).join(" · "),source:"Crossref · referencia",url:"https://doi.org/"+i.DOI.split("/").map(encodeURIComponent).join("/")};
    });
  }
  function node(tag,text,cls){
    const out=document.createElement(tag);out.textContent=text;if(cls)out.className=cls;return out;
  }
  function showResults(items){
    const frag=document.createDocumentFragment();
    for(const v of items){
      const card=node("article","","item");
      const link=node("a",v.title,"source-link");link.href=v.url;link.target="_blank";link.rel="noopener noreferrer";link.referrerPolicy="no-referrer";
      card.append(node("div",v.source,"meta"),link);if(v.detail)card.append(node("p",v.detail));
      frag.append(card);
    }
    el('webResults').replaceChildren(frag);
    el('webMakeDraft').disabled=!items.length;
  }
  function resetResults(){latest={query:"",items:[]};showResults([]);el('webMore').classList.add('hidden');el('webMore').removeAttribute("href");}
  function cancel(status){
    const x=search;search=null;x?.controller.abort();
    el('webSubmit').disabled=false;el('webStop').disabled=true;
    if(status)ws.textContent=status;
  }
  async function find(q,mode){
    if(!vault)return;
    q=q.trim();
    if(!protect.ok(q)){ws.textContent="Escribe una consulta pública de hasta 180 caracteres, sin contraseñas, contactos ni datos privados.";return;}
    cancel();resetResults();
    const current={controller:new AbortController(),session:vault};search=current;
    el('webSubmit').disabled=true;el('webStop').disabled=false;
    ws.textContent=mode==="all"?"Consultando fuentes públicas…":mode==="health"?"Consultando Europe PMC…":mode==="papers"?"Consultando Crossref…":mode==="both"?"Consultando Wikipedia y Crossref…":"Consultando Wikipedia en español…";
    const valid=()=>search===current&&vault===current.session&&!current.controller.signal.aborted;
    const signal=current.controller.signal;
    try{
      const attempts=mode==="all"?[wiki("es",q,signal),cross(q,signal),health(q,signal)]:mode==="health"?[health(q,signal)]:mode==="papers"?[cross(q,signal)]:mode==="both"?[wiki("es",q,signal),cross(q,signal)]:[wiki("es",q,signal)];
      const result=await Promise.allSettled(attempts);
      if(!valid())return;
      let matches=result.flatMap(r=>r.status==="fulfilled"?r.value:[]), incomplete=result.some(r=>r.status==="rejected");
      if(!matches.length&&mode==="wiki"){
        ws.textContent="Intentando Wikipedia en inglés…";
        try{matches=await wiki("en",q,signal);}catch{incomplete=true;}
      }
      if(!valid())return;
      latest={query:q,items:matches};showResults(matches);
      const more=new URL("https://www.google.com/search");more.searchParams.set("q",q);
      el("webMore").href=more.href;el("webMore").classList.remove("hidden");
      ws.textContent=matches.length?matches.length+" fuentes encontradas"+(incomplete?" · Una fuente no respondió.":". Revisa el enlace antes de citarlo."):incomplete?"No respondieron las fuentes seleccionadas. Puedes abrir la búsqueda general.":"No encontré resultados en las fuentes seleccionadas.";
    }finally{if(search===current)cancel();}
  }
  el('webSearch').addEventListener('submit',e=>{e.preventDefault();void find(el('webQuery').value,el('webMode').value);});
  el('webStop').onclick=()=>cancel("Búsqueda detenida. No se harán más consultas.");
  function clearPlan(){
    proposal=null;revision++;el('deskPlan').classList.add('hidden');el('deskPlanBody').textContent="";el('deskPlanName').textContent="";
  }
  function baseName(s){
    s=s.trim().replace(/\.txt$/i,'');
    return /^[\p{L}\p{N}][\p{L}\p{N} _-]{0,45}$/u.test(s)&&!/^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i.test(s)?s:null;
  }
  function prepare(){
    if(!vault||writing)return;
    const name=baseName(filename.value), text=field.value;
    clearPlan();
    if(!name||!text.trim()||enc.encode(text).length>maxText){fs.textContent="Usa un nombre sencillo y un texto de hasta 80 KB.";return;}
    const suffix=Array.from(crypto.getRandomValues(new Uint8Array(5)),x=>x.toString(16).padStart(2,"0")).join("");
    proposal={name:name+"-"+suffix+".txt",text,session:vault,revision};
    el('deskPlanName').textContent=proposal.name;el('deskPlanBody').textContent=proposal.text;
    el('deskPlan').classList.remove('hidden');fs.textContent="Revisa nombre y contenido. Aún no se guardó nada.";
  }
  function edit(){if(proposal){clearPlan();fs.textContent="El borrador cambió. Revísalo de nuevo antes de guardar.";}else revision++;}
  filename.addEventListener("input",edit);field.addEventListener("input",edit);
  el('deskPrepare').onclick=prepare;
  el('deskCancel').onclick=()=>{clearPlan();fs.textContent="Guardado cancelado."};
  el('webMakeDraft').onclick=()=>{
    if(!vault||!latest.items.length||writing)return;
    if(field.value.trim()&&!confirm("¿Reemplazar el borrador de esta pantalla? No se modificará ningún archivo."))return;
    clearPlan();filename.value="Fuentes Sunday";
    field.value=["Búsqueda: "+latest.query,"",...latest.items.flatMap(i=>[i.title+" ("+i.source+")",i.url,i.detail,""])].join("\n");
    fs.textContent="Revisa el borrador de fuentes antes de guardarlo.";filename.focus();
  };
  // A picker can hide the page on some platforms. After any lock/identity change, the approval is invalid.
  el('deskSave').onclick=async()=>{
    if(!proposal||proposal.session!==vault||writing)return;
    const p=proposal;
    if(typeof window.showDirectoryPicker!=="function"){fs.textContent="Este navegador no da acceso a carpetas. Usa Descargar TXT.";return;}
    const still=()=>proposal===p&&vault===p.session&&p.revision===revision;
    writing=true;el('deskSave').disabled=true;el('deskDownload').disabled=true;
    let stream;
    try{
      const dir=await window.showDirectoryPicker({mode:"readwrite"});
      if(!still())return;
      try{await dir.getFileHandle(p.name);throw new Error("No se sobrescribió un archivo existente. Prepara un nombre nuevo.");}
      catch(e){if(e.name!=="NotFoundError")throw e;}
      if(!still())return;
      const handle=await dir.getFileHandle(p.name,{create:true});
      if(!still())return;
      if((await handle.getFile()).size!==0){throw new Error("Ya hay un archivo con contenido. No se sobrescribió.");}
      if(!still())return;
      stream=await handle.createWritable({mode:"exclusive"});
      if(!still()){await stream.abort();stream=null;return;}
      await stream.write(p.text);
      if(!still()){await stream.abort();stream=null;return;}
      await stream.close();stream=null;
      if(still()){clearPlan();fs.textContent="Archivo guardado: "+p.name;}
    }catch(e){
      if(stream)try{await stream.abort();}catch{}
      if(still())fs.textContent=e.name==="AbortError"?"No se eligió ninguna carpeta.":e.name==="NotAllowedError"?"No se concedió acceso a esa carpeta.":e.message||"No se pudo guardar.";
    }finally{writing=false;el('deskSave').disabled=false;el('deskDownload').disabled=false;}
  };
  el('deskDownload').onclick=()=>{
    if(!proposal||proposal.session!==vault||writing)return;
    const p=proposal,url=URL.createObjectURL(new Blob([p.text],{type:'text/plain;charset=utf-8'}));
    const a=document.createElement("a");a.href=url;a.download=p.name;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
    clearPlan();fs.textContent="Descarga solicitada: "+p.name;
  };
  el('deskRead').addEventListener("change",async e=>{
    const session=vault,file=e.currentTarget.files?.[0];e.currentTarget.value="";
    if(!session||!file)return;clearPlan();const current=revision;
    if(!/\.(txt|md)$/i.test(file.name)||file.size>maxText){fs.textContent="Selecciona un TXT o Markdown de hasta 80 KB.";return;}
    if(field.value.trim()&&!confirm("¿Reemplazar el borrador con el archivo que elegiste? No se modificará el original."))return;
    try{
      const text=await file.text();
      if(vault!==session||current!==revision)return;
      if(text.includes("\0"))throw new Error("El archivo no parece texto.");
      filename.value="Copia de texto";field.value=text;fs.textContent="Archivo abierto en el borrador. No se subió a internet.";
    }catch{if(vault===session)fs.textContent="No pude abrir ese archivo de texto.";}
  });
  window.sundayWorkbenchCommand=text=>{
    const cmd=/^\/investigar(?:\s+([\s\S]*))?$/iu.exec(text);
    if(!cmd)return false;
    open();el("webQuery").value=(cmd[1]||"").slice(0,180);el("webQuery").focus();
    if(cmd[1]?.length>180){ws.textContent="Acorta la consulta manualmente antes de buscar.";return true;}
    if(cmd[1])void find(cmd[1],el("webMode").value);
    return true;
  };
  window.sundayWorkbenchLock=()=>{
    cancel();resetResults();clearPlan();
    fs.textContent="";ws.textContent="";field.value="";filename.value="";el("webQuery").value="";el("deskRead").value="";
  };
})();
