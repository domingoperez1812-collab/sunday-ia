# Sunday IA — Web V17.0

[Abre Sunday IA](https://domingoperez1812-collab.github.io/sunday-ia/).

Sunday es una nutria asistente 3D con logo vectorial, una interfaz de escritorio adaptable a móvil, chat, bóveda cifrada, agenda, memoria, acciones y configuración privada. Las capacidades están limitadas a funciones comprobables y supervisadas.

## Uso gratuito

- No se activan planes ni facturación. Todas las acciones locales y las consultas a las fuentes públicas son gratuitas. OpenRouter solicita solo `openrouter/free`; Gemini necesita una clave y confirmación explícita de proyecto sin facturación.
- No existe un agente que controle otras páginas o tu pantalla. Puedes investigar fuentes públicas (Wikipedia, Crossref, Europe PMC), preparar una síntesis revisable, explorar carpetas elegidas y abrir búsquedas generales con tu aprobación.
- El complemento Python local de Windows/Linux permite operaciones de archivos supervisadas, apartar y restaurar elementos sin borrado permanente, abrir apps permitidas e inspeccionar su historial local.
- Las rutinas no ejecutan acciones externas solas. Solo crean pendientes de revisión mientras la web está visible y desbloqueada, o al regresar; no se programan alarmas cuando esté cerrada.

## Sesión privada y actualización

La bóveda v1 conserva los datos existentes. La web no se bloquea al ocultarla ni por inactividad. Una SharedWorker compatible mantiene la clave AES no extraíble en memoria para una recarga si sobrevive la sesión; en navegadores incompatibles o si la sesión se termina, pide contraseña. Cerrar el navegador elimina esa memoria. Utiliza Bloquear para impedir acceso en equipos compartidos. No se guardan claves crudas, contraseñas ni tokens de cuenta en localStorage/sessionStorage.

**No borres los datos del sitio.** Recarga o cierra y vuelve a abrir la PWA. Exporta copias cifradas y guárdalas de forma privada. Consulta LEEME.txt para las funciones y limitaciones.

El ZIP antiguo V13 se conserva únicamente como historial.
