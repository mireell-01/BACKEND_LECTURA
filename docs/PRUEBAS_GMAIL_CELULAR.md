# Pruebas de Gmail y Android — módulo 1

No avanzar a Escuela hasta completar la aceptación de IAM.

## Estado verificado

- El backend local responde `status=ok` en `http://127.0.0.1:3000/api/v1/health`.
- La APK utiliza `http://127.0.0.1:3000/api/v1`. Android declara permiso de Internet y permite HTTP local en la variante debug.
- La PC alcanza `smtp.gmail.com:587`; STARTTLS y el certificado se comprobaron correctamente. Esto no demuestra autenticación ni entrega al buzón.
- Gmail está preparado con ese host, puerto y URL local en `.env`. Falta introducir la cuenta y su contraseña de aplicación. El correo no se activó durante esta preparación.
- Comprobación posterior: ADB reconoció el Mi Note 10 Pro autorizado; se instaló la APK correctamente, se estableció `adb reverse tcp:3000 tcp:3000` y se abrió la aplicación. En Mi perfil se observó **Conexión disponible.**, confirmando la comprobación del servicio desde Android. El dispositivo rechazó una pulsación remota con `INJECT_EVENTS`; continuar el recorrido mediante interacción manual del usuario.
- Dos pruebas del asistente de configuración comprueban conservación de la configuración existente, TLS obligatorio, mensaje al propio remitente y ausencia de escritura/envío ante fallo de autenticación. Usan transporte simulado.

## Configurar Gmail

1. Activar la verificación en dos pasos de la cuenta personal Gmail.
2. Crear una contraseña de aplicación llamada LectoAventura en <https://myaccount.google.com/apppasswords>. No usar la contraseña habitual de Google. Algunas cuentas con restricciones no ofrecen esta opción.
3. Desde PowerShell, en la carpeta LECTURA, ejecutar:

```powershell
rtk proxy powershell -NoProfile -File .\CONFIGURAR_GMAIL.ps1
```

El asistente pide el correo y la contraseña con entrada oculta. Verifica la autenticación antes de guardar en `BACKEND_LECTURA/.env`, habilita correo, envía una prueba a la misma cuenta y reinicia el procesador de este proyecto para cargar los cambios. `.env` está excluido de Git y contiene el secreto local: no compartirlo. El script admite cuentas personales `@gmail.com`.

Comprobar Recibidos y Spam. Que Gmail acepte el envío no confirma que el usuario haya recibido el mensaje. Si el envío falla después de guardar, la configuración puede haber quedado guardada; corregir el problema y repetir el asistente.

Fuente: [contraseñas de aplicación de Google](https://support.google.com/accounts/answer/185833?hl=es).

## Conectar el celular

1. Habilitar Opciones de desarrollador y Depuración USB en Android.
2. Conectar con un cable USB que transfiera datos; mantener el celular desbloqueado y aceptar la autorización de depuración para esta computadora.
3. Ejecutar desde LECTURA:

```powershell
rtk proxy powershell -NoProfile -File .\INICIAR_LECTURA.ps1 -Instalar
```

El script verifica MariaDB, inicia backend y procesador, establece `adb reverse tcp:3000 tcp:3000`, instala la APK y abre la aplicación. Si hay varios teléfonos, indicar `-Dispositivo` con el identificador de ADB.

La dirección `127.0.0.1` del teléfono llega a esta PC gracias al túnel USB. Mantener el cable conectado y la PC encendida. No es necesario compartir una red Wi-Fi para este modo. Si se desconecta o reinicia el teléfono, volver a ejecutar el script para restablecer el túnel.

Los enlaces de correo con URL local funcionan en esta computadora o en el celular enlazado por USB. En otro dispositivo no alcanzarán este backend. También se puede copiar el código del correo en el formulario de la app.

## Aceptación pendiente

- Completado: abrir la app y confirmar que reconoce el servidor mediante **Conexión disponible.**
- Registrar una cuenta adulta real de prueba, recibir el correo y verificarla.
- Iniciar sesión, cerrar y volver a entrar.
- Recuperar contraseña, recibir el correo, cambiarla y comprobar que la anterior ya no permite entrar.
- Completar los recorridos de consentimiento, perfil, dispositivo familiar, PIN, MFA y exportación con datos y autorizaciones apropiados.
- Registrar el resultado y cualquier error antes de declarar cierre del módulo 1. No introducir consentimientos ficticios ni perfiles de menores para probar operaciones destructivas; el borrado ya cuenta con pruebas aisladas.
