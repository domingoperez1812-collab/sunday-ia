"""Sunday Escritorio V17. Supervised local operations; no remote server, shell or screen access."""
import ctypes
import errno
import json
import os
from pathlib import Path
import shutil
import stat
import subprocess
import sys
import tempfile
import time
import uuid
import webbrowser
from urllib.parse import urlencode

HOME = Path.home()
PROTECTED = {"appdata","application data","local settings","ntuser.dat","ntuser.dat.log1","ntuser.dat.log2","sunday recuperacion","sunday actividad"}
REPARSE = getattr(stat,"FILE_ATTRIBUTE_REPARSE_POINT",1024)
RECOVERY="Sunday Recuperacion"
ACTIVITY="Sunday Actividad"
MAX_COPY=50*1024*1024
SAFE_OPEN={".txt",".md",".pdf",".png",".jpg",".jpeg",".csv"}
INVALID_WINDOWS=set('<>:"/\\|?*')

def safe_path(raw,profile=HOME,allow_recovery=False,allow_root=False):
    """Existing path under the user's home, rejecting hidden and redirected components."""
    root=Path(profile).resolve(strict=True)
    raw=Path(os.path.abspath(raw))
    try:rel=raw.relative_to(root)
    except ValueError as e:raise ValueError("Elige una ruta dentro de tu perfil.") from e
    if not rel.parts:
        if allow_root:return root
        raise ValueError("No se permite operar sobre todo tu perfil.")
    cur=root
    for part in rel.parts:
        if part.startswith(".") or (part.lower() in PROTECTED and not(allow_recovery and part.lower()==RECOVERY.lower())):
            raise ValueError("No se permite acceder a rutas ocultas o de configuración.")
        cur=cur/part;st=cur.lstat()
        if stat.S_ISLNK(st.st_mode) or getattr(st,"st_file_attributes",0)&REPARSE:
            raise ValueError("Los enlaces simbólicos y puntos de unión no están permitidos.")
    if raw.resolve(strict=True)!=raw:raise ValueError("Ruta redirigida no permitida.")
    return raw

def valid_name(name):
    if not isinstance(name,str) or not 1<=len(name)<=160 or name in {".",".."} or name[0]=="." or name[-1] in {" ","."} or any(ord(c)<32 or c in INVALID_WINDOWS for c in name):
        raise ValueError("Introduce un nombre de archivo o carpeta válido sin separadores.")
    if name.split(".")[0].upper() in {"CON","PRN","AUX","NUL",*[f"COM{i}" for i in range(1,10)],*[f"LPT{i}" for i in range(1,10)]}:raise ValueError("Nombre reservado.")
    return name

def identity(path):
    s=path.stat();return s.st_dev,s.st_ino,s.st_mode,s.st_size,s.st_mtime_ns

def prepare_move(source,destination,profile=HOME,name=None,allow_recovery=False):
    src=safe_path(source,profile,allow_recovery);dest=safe_path(destination,profile,allow_recovery,True)
    if not (src.is_file() or src.is_dir()):raise ValueError("Selecciona un archivo o carpeta normal.")
    if not dest.is_dir():raise ValueError("El destino debe ser una carpeta.")
    if src==dest or src in dest.parents:raise ValueError("No se puede mover una carpeta dentro de sí misma.")
    dst=dest/valid_name(src.name if name is None else name)
    if os.path.lexists(dst):raise FileExistsError("Ya existe ese nombre. No se sobrescribirá.")
    if src.stat().st_dev!=dest.stat().st_dev:raise ValueError("Solo se permite mover dentro del mismo disco.")
    return src,dest,dst,identity(src),identity(dest)

def rename_noreplace(src,dst):
    if sys.platform=="win32":
        os.rename(src,dst) # Windows refuses existing destinations
    elif sys.platform.startswith("linux"):
        # Linux atomic renaming with RENAME_NOREPLACE; no unsafe fallback to os.rename.
        libc=ctypes.CDLL(None,use_errno=True)
        fn=getattr(libc,"renameat2",None)
        if fn is None:raise OSError("El sistema no permite renombrar de forma segura sin sobrescribir.")
        fn.argtypes=[ctypes.c_int,ctypes.c_char_p,ctypes.c_int,ctypes.c_char_p,ctypes.c_uint];fn.restype=ctypes.c_int
        if fn(-100,os.fsencode(src),-100,os.fsencode(dst),1)!=0:
            code=ctypes.get_errno();raise OSError(code,os.strerror(code),str(src),None,str(dst))
    else:raise OSError("El movimiento solo está habilitado en Windows y Linux.")

def execute_move(plan,profile=HOME,allow_recovery=False):
    src,dest,dst,old,old_dest=plan
    if prepare_move(src,dest,profile,dst.name,allow_recovery)!=plan:raise OSError("La ruta cambió desde la revisión. Revisa otra vez.")
    rename_noreplace(src,dst);return dst

def prepare_copy(source,destination,profile=HOME,name=None):
    src=safe_path(source,profile);dest=safe_path(destination,profile,False,True)
    if not src.is_file() or src.stat().st_size>MAX_COPY:raise ValueError("Solo archivos normales de hasta 50 MB.")
    if not dest.is_dir():raise ValueError("El destino debe ser una carpeta.")
    dst=dest/valid_name(src.name if name is None else name)
    if os.path.lexists(dst):raise FileExistsError("Ese nombre ya existe. No se sobrescribirá.")
    return src,dest,dst,identity(src),identity(dest)

def execute_copy(plan,profile=HOME):
    src,dest,dst,old,_=plan
    if prepare_copy(src,dest,profile,dst.name)!=plan:raise OSError("La ruta cambió desde la revisión.")
    flags=os.O_RDONLY|getattr(os,"O_NOFOLLOW",0)|getattr(os,"O_BINARY",0)
    fd=os.open(src,flags);out=None;created=None
    try:
        with os.fdopen(fd,"rb") as f:
            st=os.fstat(f.fileno())
            if (st.st_dev,st.st_ino,st.st_mode,st.st_size,st.st_mtime_ns)!=old:raise OSError("El archivo cambió.")
            out=os.open(dst,os.O_WRONLY|os.O_CREAT|os.O_EXCL|getattr(os,"O_BINARY",0),0o600)
            made=os.fstat(out);created=(made.st_dev,made.st_ino)
            with os.fdopen(out,"wb") as g:
                out=None;copied=0
                while True:
                    chunk=f.read(128*1024)
                    if not chunk:break
                    copied+=len(chunk)
                    if copied>MAX_COPY or copied>old[3]:raise OSError("El archivo cambió de tamaño.")
                    g.write(chunk)
                g.flush();os.fsync(g.fileno())
            if copied!=old[3] or identity(src)!=old:raise OSError("El archivo cambió durante la copia.")
        return dst
    except BaseException:
        if out is not None:os.close(out)
        if created:
            try:
                st=dst.lstat()
                if (st.st_dev,st.st_ino)==created and stat.S_ISREG(st.st_mode):dst.unlink()
            except OSError:pass
        raise

def private_dir(profile,name):
    root=Path(profile).resolve(strict=True);p=root/name
    try:p.mkdir(mode=0o700)
    except FileExistsError:pass
    st=p.lstat()
    if not p.is_dir() or stat.S_ISLNK(st.st_mode) or getattr(st,"st_file_attributes",0)&REPARSE:raise ValueError("La carpeta local de Sunday no es segura.")
    return p

def atomic_json(path,data):
    # Writes only Sunday-owned metadata files, never user files. Reject redirected metadata.
    if os.path.lexists(path):
        st=path.lstat()
        if not stat.S_ISREG(st.st_mode) or stat.S_ISLNK(st.st_mode) or getattr(st,"st_file_attributes",0)&REPARSE:raise ValueError("El archivo de historial no es seguro.")
    fd,tmp=tempfile.mkstemp(prefix="sunday-",suffix=".tmp",dir=path.parent)
    try:
        with os.fdopen(fd,"w",encoding="utf-8") as f:json.dump(data,f,ensure_ascii=False);f.flush();os.fsync(f.fileno())
        os.replace(tmp,path)
    finally:
        if os.path.exists(tmp):os.unlink(tmp)

def read_json(path,max_size=250_000):
    st=path.lstat()
    if not stat.S_ISREG(st.st_mode) or stat.S_ISLNK(st.st_mode) or getattr(st,"st_file_attributes",0)&REPARSE or st.st_size>max_size:raise ValueError("Metadatos locales inválidos.")
    return json.loads(path.read_text(encoding="utf-8"))

def history(profile=HOME):
    d=private_dir(profile,ACTIVITY);p=d/"historial.json"
    if not p.exists():return []
    data=read_json(p)
    if not isinstance(data,list):raise ValueError("Historial local inválido.")
    return data[-120:]

def record(kind,detail,profile=HOME):
    # Never send paths or logs to the website or a provider.
    p=private_dir(profile,ACTIVITY)/"historial.json"
    data=history(profile);data.append({"at":time.strftime("%Y-%m-%d %H:%M:%S"),"kind":str(kind)[:40],"detail":str(detail)[:1200]})
    atomic_json(p,data[-120:])

def quarantine(source,profile=HOME,expected=None):
    src=safe_path(source,profile)
    if len(str(src))>1000:raise ValueError("La ruta es demasiado larga para guardar su recuperación segura.")
    if expected is not None and identity(src)!=expected:raise OSError("El origen cambió desde la revisión.")
    if not(src.is_file() or src.is_dir()):raise ValueError("Solo archivos o carpetas normales.")
    root=private_dir(profile,RECOVERY)
    if src.stat().st_dev!=root.stat().st_dev:raise ValueError("La carpeta de recuperación está en otro disco.")
    # A unique bucket carries its durable original path before moving anything.
    bucket=root/uuid.uuid4().hex;bucket.mkdir(mode=0o700);name=valid_name(src.name)
    manifest=bucket/".sunday-restore.json"
    atomic_json(manifest,{"version":1,"original":str(src),"name":name,"at":time.strftime("%Y-%m-%d %H:%M:%S")})
    plan=prepare_move(src,bucket,profile,allow_recovery=True);dst=execute_move(plan,profile,allow_recovery=True)
    return dst

def recoverable(profile=HOME):
    root=private_dir(profile,RECOVERY);items=[]
    for bucket in root.iterdir():
        if len(bucket.name)!=32 or not all(c in "0123456789abcdef" for c in bucket.name):continue
        try:
            safe_path(bucket,profile,True);m=read_json(bucket/".sunday-restore.json",5000);name=valid_name(m["name"])
            source=safe_path(bucket/name,profile,True)
            if m.get("version")==1 and source.name==name:items.append((source,m))
        except (OSError,ValueError,KeyError,TypeError):continue
    return sorted(items,key=lambda item:item[1].get("at",""),reverse=True)[:200]

def prepare_restore(source,profile=HOME):
    root=private_dir(profile,RECOVERY);src=safe_path(source,profile,True)
    if src.parent.parent!=root:raise ValueError("No es una recuperación de Sunday.")
    meta=read_json(src.parent/".sunday-restore.json",5000)
    if meta.get("version")!=1 or meta.get("name")!=src.name:raise ValueError("Metadatos inválidos.")
    original=Path(meta["original"])
    dest=safe_path(original.parent,profile,False,True);valid_name(original.name)
    return prepare_move(src,dest,profile,original.name,True)

def launch(key):
    if sys.platform=="win32":
        root=Path(os.environ.get("SystemRoot",r"C:\Windows"));names={"calc":"calc.exe","editor":"notepad.exe","explorer":"explorer.exe"}
        if key not in names:raise ValueError("Aplicación no permitida.")
        path=root/names[key] if key=="explorer" else root/"System32"/names[key];args=[str(path)]
        if not path.is_file():raise OSError("No se encontró la aplicación.")
    elif sys.platform.startswith("linux"):
        allowed={"calc":["gnome-calculator","kcalc","xcalc"],"editor":["gedit","mousepad","kwrite","kate"],"explorer":["nautilus","thunar","dolphin","pcmanfm"]}
        path=next((shutil.which(n) for n in allowed.get(key,[]) if shutil.which(n)),None)
        if not path:raise OSError("No hay una aplicación permitida instalada para esta acción.")
        args=[path]
    else:raise OSError("Sistema no compatible.")
    subprocess.Popen(args,shell=False,close_fds=True)

def open_file(path,profile=HOME):
    p=safe_path(path,profile)
    if not p.is_file() or p.suffix.lower() not in SAFE_OPEN:raise ValueError("Solo TXT, MD, PDF, PNG, JPG o CSV.")
    if sys.platform=="win32":os.startfile(str(p))
    elif sys.platform.startswith("linux"):
        cmd=shutil.which("xdg-open")
        if not cmd:raise OSError("No hay un visor disponible.")
        subprocess.Popen([cmd,str(p)],shell=False,close_fds=True)
    else:raise OSError("Sistema no compatible.")

def gui():
    import tkinter as tk
    from tkinter import ttk,filedialog,messagebox,simpledialog
    app=tk.Tk();app.title("Sunday · Escritorio supervisado V17");app.geometry("780x650");app.minsize(550,500)
    root=ttk.Frame(app,padding=20);root.pack(fill="both",expand=True)
    ttk.Label(root,text="Sunday · Tu espacio de trabajo",font=("Segoe UI",20,"bold")).pack(anchor="w")
    ttk.Label(root,text="Solo acciones elegidas y revisadas por ti. Sin servidor remoto, shell, pantalla ni ratón.").pack(anchor="w",pady=(5,12))
    status=tk.StringVar(value="Listo.");paused=[False];action_buttons=[]
    tabs=ttk.Notebook(root);tabs.pack(fill="both",expand=True)
    apps=ttk.Frame(tabs,padding=15);files=ttk.Frame(tabs,padding=15);recovery=ttk.Frame(tabs,padding=15);logs=ttk.Frame(tabs,padding=15)
    for page,label in ((apps,"Aplicaciones"),(files,"Archivos"),(recovery,"Recuperación"),(logs,"Historial")):tabs.add(page,text=label)
    def done(kind,result,detail):
        try:record(kind,detail)
        except Exception:result+=" · No se pudo guardar el historial."
        status.set(result);refresh()
    def guarded(fn):
        if paused[0]:status.set("En pausa. Reanuda antes de operar.");return
        try:fn()
        except Exception as exc:messagebox.showerror("Operación no completada",str(exc));status.set("Revisa la operación; no se solicitó sobrescritura.")
    def action_button(frame,label,fn):
        b=ttk.Button(frame,text=label,command=lambda:guarded(fn));b.pack(fill="x",pady=5);action_buttons.append(b)
    def confirm(label,detail):return not paused[0] and messagebox.askyesno("Aprobación requerida",label+"\n\n"+detail+"\n\n¿Continuar?")
    def app_action(key,label):
        if confirm("Abrir aplicación",label):launch(key);done("Aplicación","Apertura solicitada; comprueba el escritorio.",label)
    for key,label in (("calc","Calculadora"),("editor","Editor de texto"),("explorer","Explorador de archivos")):action_button(apps,"Abrir "+label,lambda k=key,l=label:app_action(k,l))
    q=tk.StringVar();ttk.Label(apps,text="Consulta pública en Google").pack(anchor="w",pady=(15,2));ttk.Entry(apps,textvariable=q).pack(fill="x")
    def search():
        query=q.get().strip()
        if not query or len(query)>180:raise ValueError("Escribe una consulta de hasta 180 caracteres.")
        if confirm("Se enviará esta consulta a Google mediante el navegador",query):
            if not webbrowser.open("https://www.google.com/search?"+urlencode({"q":query})):raise OSError("No se pudo solicitar la apertura.")
            done("Búsqueda","Búsqueda solicitada al navegador.","Google (consulta no guardada)")
    action_button(apps,"Revisar y buscar",search)
    def choose(is_folder):
        return (filedialog.askdirectory if is_folder else filedialog.askopenfilename)(initialdir=str(HOME),title="Selecciona el origen")
    def ask_destination():return filedialog.askdirectory(initialdir=str(HOME),title="Selecciona la carpeta de destino")
    def transfer(is_folder,copy=False,rename=False):
        raw=choose(is_folder)
        if not raw:return
        src=safe_path(raw);name=None
        if rename:
            dest=src.parent;name=simpledialog.askstring("Nombre nuevo","Escribe el nombre completo",initialvalue=src.name)
            if name is None:return
        else:
            dest=ask_destination()
            if not dest:return
        if copy:plan=prepare_copy(src,dest,name=name);label="Copiar archivo"
        else:plan=prepare_move(src,dest,name=name);label="Renombrar" if rename else "Mover"
        if confirm(label,f"Origen: {plan[0]}\nDestino: {plan[2]}\nNo se sobrescribirá un archivo existente."):
            result=execute_copy(plan) if copy else execute_move(plan)
            done(label,"Completado: "+str(result),f"{plan[0]} → {result}")
    ttk.Label(files,text="Operaciones dentro de tu perfil. No sobrescribe archivos.").pack(anchor="w",pady=(1,8))
    for label,fn in (("Copiar archivo (hasta 50 MB)",lambda:transfer(False,copy=True)),("Mover archivo",lambda:transfer(False)),("Mover carpeta",lambda:transfer(True)),("Renombrar archivo",lambda:transfer(False,rename=True)),("Renombrar carpeta",lambda:transfer(True,rename=True))):action_button(files,label,fn)
    def read_file():
        raw=choose(False)
        if raw and confirm("Abrir con la aplicación predeterminada",raw):open_file(raw);done("Abrir","Apertura solicitada; comprueba la aplicación.",raw)
    action_button(files,"Abrir documento o imagen",read_file)
    def apart(is_folder):
        raw=choose(is_folder)
        if not raw:return
        src=safe_path(raw);before=identity(src)
        if confirm("Apartar sin borrar",f"Origen: {src}\nSe moverá a {HOME/RECOVERY} con datos para restaurar."):
            result=quarantine(src,expected=before);done("Apartar","Elemento apartado. Disponible en Recuperación.",f"{src} → {result}")
    action_button(files,"Apartar archivo (reversible)",lambda:apart(False));action_button(files,"Apartar carpeta (reversible)",lambda:apart(True))
    ttk.Label(recovery,text="Restaurar elementos apartados. Si su destino está ocupado, no se moverán.").pack(anchor="w")
    rec_list=tk.Listbox(recovery,height=12);rec_list.pack(fill="both",expand=True,pady=8)
    log_list=tk.Listbox(logs,height=14);log_list.pack(fill="both",expand=True)
    rec_items=[]
    def refresh():
        try:
            rec_items[:]=recoverable();rec_list.delete(0,"end")
            for src,m in rec_items:rec_list.insert("end",f"{m.get('at','')} · {m.get('original',src.name)}")
            log_list.delete(0,"end")
            for x in reversed(history()):log_list.insert("end",f"{x.get('at','')} · {x.get('kind','')} · {x.get('detail','')}")
        except Exception:status.set("No se pudo leer el historial o la recuperación local.")
    def restore():
        sel=rec_list.curselection()
        if not sel:return
        src,_=rec_items[sel[0]];plan=prepare_restore(src)
        if confirm("Restaurar",f"{plan[0]}\nA: {plan[2]}"):result=execute_move(plan,allow_recovery=True);done("Restaurar","Restaurado: "+str(result),str(result))
    action_button(recovery,"Restaurar elemento seleccionado",restore)
    ttk.Button(recovery,text="Actualizar lista",command=refresh).pack(fill="x",pady=4)
    ttk.Label(logs,text="Registro local privado de las operaciones; no se envía a internet.").pack(anchor="w")
    ttk.Button(logs,text="Actualizar",command=refresh).pack(anchor="w",pady=5)
    def pause():
        paused[0]=not paused[0]
        for b in action_buttons:b.configure(state="disabled" if paused[0] else "normal")
        pausebtn.configure(text="Reanudar" if paused[0] else "Pausar acciones")
        status.set("Acciones en pausa. No revierte operaciones completadas." if paused[0] else "Acciones disponibles.")
    pausebtn=ttk.Button(root,text="Pausar acciones",command=pause);pausebtn.pack(anchor="w",pady=8)
    ttk.Label(root,textvariable=status,wraplength=720).pack(anchor="w")
    refresh();app.mainloop()

if __name__=="__main__":
    if sys.platform!="win32" and not sys.platform.startswith("linux"):
        print("Complemento para Windows y Linux. La web funciona en otros equipos.");raise SystemExit(1)
    try:gui()
    except ImportError:print("Necesitas Python 3 y Tkinter (gratuitos).");raise SystemExit(1)
