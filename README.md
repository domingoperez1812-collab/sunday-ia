# Sunday IA — Web V18.0

[Abre Sunday IA](https://domingoperez1812-collab.github.io/sunday-ia/).

Sunday es una nutria asistente 3D con logo vectorial, y V18 tiene un estudio claro con barra de navegación compacta, conversación amplia con compositor inferior, y un espacio exclusivo para la nutria. Móvil con navegación inferior y diseño independiente. Las capacidades están limitadas a funciones comprobables y supervisadas.

## Uso gratuito

- No se activan planes ni facturación. Todas las acciones locales y las consultas a las fuentes públicas son gratuitas. OpenRouter solicita solo `openrouter/free`; Gemini necesita una clave y confirmación explícita de proyecto sin facturación.
- No existe un agente que controle otras páginas o tu pantalla. Puedes investigar fuentes públicas (Wikipedia, Crossref, Europe PMC), preparar una síntesis revisable, explorar carpetas elegidas y abrir búsquedas generales con tu aprobación.
- El complemento Python local de Windows/Linux permite operaciones de archivos supervisadas, apartar y restaurar elementos sin borrado permanente, abrir apps permitidas e inspeccionar su historial local.
- Las rutinas no ejecutan acciones externas solas. Solo crean pendientes de revisión mientras la web está visible y desbloqueada, o al regresar; no se programan alarmas cuando esté cerrada.

## Sesión privada y actualización

La bóveda v1 conserva los datos existentes. La web no se bloquea al ocultarla ni por inactividad. Una SharedWorker compatible mantiene la clave AES no extraíble en memoria para una recarga si sobrevive la sesión; en navegadores incompatibles o si la sesión se termina, pide contraseña. Cerrar el navegador elimina esa memoria. Utiliza Bloquear para impedir acceso en equipos compartidos. No se guardan claves crudas, contraseñas ni tokens de cuenta en localStorage/sessionStorage.

Si todavía aparece una interfaz anterior, abre [el acceso actualizado](https://domingoperez1812-collab.github.io/sunday-ia/app-v18.html) en el mismo navegador. La versión debe indicar V18.0. **No borres los datos del sitio.** Recarga o cierra y vuelve a abrir la PWA. Exporta copias cifradas y guárdalas de forma privada. Consulta LEEME.txt para las funciones y limitaciones.

El ZIP antiguo V13 se conserva únicamente como historial.

## Interacción V18
Pulsa Ctrl/⌘+K para buscar acciones. El selector de conversación conserva el historial principal y permite chats locales separados, buscables por título o mensajes. Puedes guardar plantillas reutilizables cifradas; insertarlas no envía nada. Copiar o exportar TXT requiere revisión, y el archivo TXT no está cifrado. Las conversaciones y plantillas nuevas son locales por dispositivo; una copia cifrada local puede incorporarlas sin sobrescribir otras distintas. Las rutinas y actividad siguen siendo locales.

Ideas conceptuales: [LobeHub](https://github.com/lobehub/lobehub) (menú rápido), [Open WebUI](https://github.com/open-webui/open-webui) (espacio de trabajo/plantillas) y [Jan](https://github.com/janhq/jan) (privacidad local y proveedores explícitos). Implementación original sin copiar código ni agregar paquetes de pago.
