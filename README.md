# Sunday IA — Web V16.0

[Abre Sunday IA](https://domingoperez1812-collab.github.io/sunday-ia/).

Asistente personal web con nutria interactiva y bóveda cifrada, memoria, tareas, investigación pública y acciones supervisadas. Se ejecuta en GitHub Pages y se puede instalar como PWA. El complemento independiente de Windows está disponible en la sección Investigar.

## Actualizar sin perder datos
- Exporta primero tu copia cifrada desde Ajustes.
- Recarga la página o cierra y abre la PWA. **No borres los datos del sitio**: eso eliminaría tu bóveda local.
- La versión conserva el formato cifrado v1 y la dirección original. No requiere crear cuenta nueva.

## Uso gratuito y privacidad
- Los comandos locales no consumen cuota de IA. OpenRouter usa solo `openrouter/free`.
- Gemini requiere confirmar que el proyecto no tiene facturación activada. Sunday no puede verificar el estado comercial de la cuenta; no se solicita activar facturación.
- La bóveda cifra datos locales mediante PBKDF2 (SHA-256) y AES-GCM. Las claves API configuradas no se sincronizan; evita poner secretos en mensajes.
- Conversar comparte el mensaje y el contexto pertinente con tu proveedor. Buscar fuentes comparte únicamente la consulta con la fuente seleccionada.
- La voz depende de las funciones del navegador. El dictado puede enviar audio al servicio de voz del navegador, por eso requiere confirmación. La lectura usa una voz española local si existe.
- El complemento Windows es independiente: abre apps permitidas y mueve archivos o carpetas en tu perfil al mismo disco, con revisión antes de realizar cada acción. No usa servidor remoto, no borra, ni controla el ratón o la pantalla.

El ZIP V13 antiguo del repositorio se conserva solo como versión histórica. Consulta LEEME.txt para más detalles.
