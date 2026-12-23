"""Sunday Escritorio 1.0: supervised local actions, no network service, Windows only."""
import os
import stat
import sys
from pathlib import Path
import subprocess
import webbrowser
from urllib.parse import urlencode

HOME = Path.home()
PROTECTED = {"appdata", "application data", "local settings", "ntuser.dat", "ntuser.dat.log1", "ntuser.dat.log2"}
REPARSE = getattr(stat, "FILE_ATTRIBUTE_REPARSE_POINT", 1024)

def safe_path(raw, profile=HOME):
    """Require an existing ordinary file/directory inside the current user's profile."""
    raw = Path(os.path.abspath(raw))
    profile = Path(profile).resolve(strict=True)
    try:
        rel = raw.relative_to(profile)
    except ValueError:
        raise ValueError("Selecciona una ruta dentro de tu perfil de Windows.")
    if not rel.parts:
        raise ValueError("No se permite seleccionar todo tu perfil.")
    cur = profile
    for part in rel.parts:
        if part.startswith(".") or part.lower() in PROTECTED:
            raise ValueError("No se permite seleccionar rutas ocultas o de configuración.")
        cur = cur / part
        st = cur.lstat()
        if stat.S_ISLNK(st.st_mode) or getattr(st, "st_file_attributes", 0) & REPARSE:
            raise ValueError("No se permiten enlaces simbólicos ni puntos de unión.")
    result = raw.resolve(strict=True)
    if result != raw:
        raise ValueError("No se permiten enlaces o rutas redirigidas.")
    return result

def identity(path):
    st = path.stat()
    return st.st_dev, st.st_ino, st.st_mode, st.st_mtime_ns

def prepare_move(source, destination, profile=HOME):
    src, dest = safe_path(source, profile), safe_path(destination, profile)
    if not (src.is_file() or src.is_dir()):
        raise ValueError("Selecciona un archivo o carpeta normal.")
    if not dest.is_dir():
        raise ValueError("El destino debe ser una carpeta.")
    if src == dest or src in dest.parents:
        raise ValueError("No puedes mover una carpeta dentro de sí misma.")
    dst = dest / src.name
    if os.path.lexists(dst):
        raise FileExistsError("Ya existe ese nombre en el destino. No se sobrescribirá.")
    if src.stat().st_dev != dest.stat().st_dev:
        raise ValueError("Solo se permite mover dentro del mismo disco.")
    return src, dest, dst, identity(src), identity(dest)

def execute_move(proposal, profile=HOME):
    if sys.platform != "win32":
        raise OSError("Mover solo está habilitado en Windows (renombrado sin sobrescritura).")
    src, dest, dst, before, dest_before = proposal
    now = prepare_move(src, dest, profile)
    if now != proposal:
        raise OSError("La ruta cambió desde la revisión. Revisa de nuevo.")
    # Windows os.rename fails when the destination exists. No overwrite or cross-device copy/delete.
    os.rename(src, dst)
    return dst

def launch(key):
    if sys.platform != "win32":
        raise OSError("Este complemento solo está habilitado en Windows.")
    root = Path(os.environ.get("SystemRoot", r"C:\Windows"))
    names = {"calc": "calc.exe", "editor": "notepad.exe", "explorer": "explorer.exe"}
    if key not in names:
        raise ValueError("Aplicación no permitida.")
    exe = root / names[key] if key=="explorer" else root / "System32" / names[key]
    if not exe.is_file():raise OSError("No se encontró la aplicación permitida.")
    subprocess.Popen([str(exe)], shell=False, close_fds=True)

def gui():
    import tkinter as tk
    from tkinter import filedialog, messagebox, ttk
    app = tk.Tk()
    app.title("Sunday · Escritorio supervisado")
    app.geometry("640x520")
    app.minsize(460, 440)
    frame = ttk.Frame(app, padding=18); frame.pack(fill="both", expand=True)
    ttk.Label(frame, text="Sunday · Escritorio local", font=("Segoe UI", 20, "bold")).pack(anchor="w")
    ttk.Label(frame, text="Revisión y aprobación antes de cada operación. No hay servidor,\ncontrol remoto, comandos libres ni borrado automático.").pack(anchor="w", pady=(8,16))
    status = tk.StringVar(value="Listo. Selecciona una acción.")
    def action(key, label):
        if not messagebox.askyesno("Revisar acción", f"¿Abrir {label} en este equipo?"):
            return
        try:
            launch(key); status.set(f"Apertura solicitada: {label}. Confírmala en tu escritorio.")
        except Exception as e:
            messagebox.showerror("No completado", str(e))
    row=ttk.Frame(frame);row.pack(fill="x")
    for key,label in [("calc","Calculadora"),("editor","Editor de texto"),("explorer","Explorador")]:
        ttk.Button(row,text=label,command=lambda k=key,l=label:action(k,l)).pack(side="left",padx=3)
    ttk.Label(frame,text="Buscar en Google",font=("Segoe UI",12,"bold")).pack(anchor="w",pady=(20,4))
    q=tk.StringVar();ttk.Entry(frame,textvariable=q).pack(fill="x")
    def search():
        query=q.get().strip()
        if not query or len(query)>180:
            messagebox.showwarning("Consulta", "Introduce una consulta de hasta 180 caracteres.")
            return
        if messagebox.askyesno("Revisar búsqueda","Esta consulta se enviará a Google mediante tu navegador:\n\n"+query+"\n\n¿Continuar?"):
            webbrowser.open("https://www.google.com/search?"+urlencode({"q":query}))
            status.set("Búsqueda solicitada al navegador. Revisa los resultados.")
    ttk.Button(frame,text="Revisar y buscar",command=search).pack(anchor="w",pady=4)
    ttk.Label(frame,text="Mover archivo o carpeta",font=("Segoe UI",12,"bold")).pack(anchor="w",pady=(18,4))
    ttk.Label(frame,text="Solo dentro de tu perfil, mismo disco, sin reemplazar archivos.").pack(anchor="w")
    def move(is_folder):
        raw=(filedialog.askdirectory if is_folder else filedialog.askopenfilename)(initialdir=str(HOME),title="Selecciona el origen")
        if not raw:return
        dest=filedialog.askdirectory(initialdir=str(HOME),title="Selecciona la carpeta de destino")
        if not dest:return
        try:
            plan=prepare_move(raw,dest)
            if not messagebox.askyesno("Aprobación requerida",f"Se moverá:\n{plan[0]}\n\nA:\n{plan[2]}\n\nEl origen cambiará de ubicación. ¿Confirmas?"):
                status.set("Movimiento cancelado.");return
            result=execute_move(plan);status.set("Movido: "+str(result))
        except Exception as e:
            messagebox.showerror("No se movió",str(e))
    row=ttk.Frame(frame);row.pack(fill="x",pady=5)
    ttk.Button(row,text="Elegir archivo",command=lambda:move(False)).pack(side="left",padx=3)
    ttk.Button(row,text="Elegir carpeta",command=lambda:move(True)).pack(side="left",padx=3)
    ttk.Separator(frame).pack(fill="x",pady=16);ttk.Label(frame,textvariable=status,wraplength=580).pack(anchor="w")
    app.mainloop()

if __name__ == "__main__":
    if sys.platform != "win32":
        print("Este complemento requiere Windows. La web funciona en otros equipos.")
        raise SystemExit(1)
    try:
        gui()
    except ImportError:
        print("Falta Tkinter. Instala Python 3 de python.org con Tcl/Tk (gratuito).")
        raise SystemExit(1)
