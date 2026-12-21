SUNDAY IA - VERSION CON BOVEDA LOCAL CIFRADA

INSTRUCCIONES:
1. Reemplaza en GitHub los archivos index.html, styles.css, app.js, manifest.webmanifest y sw.js por los de este ZIP.
2. Espera a que GitHub Pages publique los cambios.
3. En Chrome Android abre https://domingoperez1812-collab.github.io/sunday-ia/
4. Recarga la página. Si aparece la versión anterior, cierra la PWA y vuelve a abrirla o borra los datos del sitio para actualizar la caché.
5. En el primer uso crea una contraseña maestra de al menos 10 caracteres.
6. Abre Ajustes y pega la clave API de Google AI Studio. La clave se cifra antes de guardarse.
7. Prueba una conversación sencilla.

SEGURIDAD Y LIMITACIONES:
- La bóveda guarda clave API, recuerdos, tareas y mensajes cifrados con AES-256-GCM.
- La clave de cifrado se deriva de la contraseña con PBKDF2-SHA-256.
- La contraseña maestra no se guarda.
- Si olvidas la contraseña, los datos cifrados no se pueden recuperar sin una copia exportada y la contraseña.
- La clave API se descifra en memoria cuando la app está desbloqueada y se usa para llamar directamente a Google Gemini. Un usuario con control del dispositivo/navegador podría inspeccionar la app o interceptar la clave en ejecución. No es equivalente a Android Keystore.
- Los mensajes y los recuerdos seleccionados como contexto se envían a Google Gemini al conversar.
- Este prototipo requiere HTTPS y conexión a Internet para Gemini.
- El nivel gratuito, los modelos disponibles y las cuotas dependen de Google y pueden cambiar.
- No introduzcas información laboral confidencial, datos de terceros, contraseñas de otras cuentas ni documentos sensibles.
- Exporta copias cifradas de forma segura. Nunca publiques el archivo de respaldo.

MODELO CONFIGURADO:
- Usa gemini-3.8-flash, un modelo vigente según la documentación consultada el 20-12-2026. Si tu proyecto AI Studio no tiene acceso, revisa los modelos habilitados en tu cuenta; no compartas la clave.
