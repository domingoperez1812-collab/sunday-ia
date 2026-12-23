Sunday IA WEB V17.0
https://domingoperez1812-collab.github.io/sunday-ia/

VERSIÓN 17
- Nuevo panel de escritorio: menú fijo a la izquierda, conversación amplia, resumen de estado, agenda e historial a la derecha. Móvil adaptable, accesibilidad de teclado y movimiento reducido.
- Nutria expresiva con ilustraciones 3D y movimiento dentro de la web; logo vectorial. No es una superposición de otras aplicaciones.
- Bóveda v1 compatible. No se bloquea por inactividad ni al cambiar de pestaña. En navegadores compatibles, una sesión temporal en RAM permite continuar tras recargar. El identificador opaco es lo único guardado en sessionStorage; no se escribe clave criptográfica, contraseña ni token de cuenta en almacenamiento persistente. Si el navegador termina la sesión temporal, pide la contraseña. Usa Bloquear en un equipo compartido.
- La cuenta Firebase puede renovar su token en RAM para sincronizar mientras está activa. Si Firebase rechaza la renovación, solicita iniciar sesión. No se modificaron las reglas de Firebase.
- Agenda: rutinas diarias/semanales por dispositivo, con pendientes que aparecen al estar abierta, desbloqueada y visible, o al regresar. Las rutinas no envían ni abren nada por sí solas y no tienen alarma con la web cerrada. Si pasa el horario, se prepara como máximo una revisión pendiente por rutina.
- Historial cifrado local de resultados; pausa de seguridad detiene nuevas propuestas, búsquedas, voz, rutinas y sincronización. Una operación ya enviada puede terminar; las completadas no se deshacen automáticamente.
- Fuentes públicas: Wikipedia, Crossref y Europe PMC; lectura de extractos disponibles, referencias enlazadas, informe local y borrador de síntesis opcional para la IA. No lee Internet entero ni controla páginas autenticadas. Abre Google mediante enlace con aprobación.
- Local: abre TXT/MD, prepara y guarda notas sin sobrescribir (requiere navegador compatible para guardar en carpeta); inspecciona primer nivel de una carpeta elegida. No lee la pantalla.
- Complemento independiente para Windows/Linux (Python 3 + Tkinter): abre aplicaciones permitidas, documentos no ejecutables, búsqueda Google revisada; copia archivos hasta 50 MB, mueve y renombra archivos/carpetas dentro del perfil, aparta elementos a una carpeta de recuperación y restaura con confirmación. No borra permanentemente, no sobrescribe, no usa servidor de red. Su historial es local. En Windows comprueba las operaciones en tu equipo.
- Proveedores de IA: OpenRouter usa exclusivamente openrouter/free. Gemini requiere confirmar que el proyecto suyo no tiene facturación. Sunday no puede verificar el estado comercial. NO actives facturación ni planes de pago. Los límites dependen del proveedor.
- Voz: dictado revisable si el navegador lo admite (puede enviarse al reconocimiento remoto tras confirmación); lectura solo con voz española local si disponible. La opción de leer respuestas automáticamente es voluntaria y se suspende al ocultar la pestaña.

CUIDA TUS DATOS
No borres los datos del sitio. Exporta copia cifrada antes de realizar cambios significativos. Mantén esta dirección para conservar tu bóveda. El chat envía texto y contexto a tu proveedor de IA cuando lo utilizas. La búsqueda envía solo la consulta pública seleccionada. Las rutinas y el historial son locales por dispositivo. Las claves API de ajustes no se sincronizan; no escribas secretos en mensajes.
