# Revisión de IAM — 16 de octubre de 2026

Estado: verificación técnica aprobada; aceptación con correo real y teléfono pendiente.

Se contrastaron RF-001 a RF-013 con las tablas de `REQUERIMIENTOS .docx` y la implementación existente. No se inició el módulo Escuela ni se modificaron los cambios previos de Android.

## Cambios y comprobaciones

- RF-010: el servidor ahora rechaza acceso y renovación al alcanzar exactamente diez minutos de inactividad en aula o treinta minutos en adulto/familia. Antes utilizaba una comparación estrictamente mayor. Tres pruebas nuevas usan un reloj fijo para comprobar el límite sin esperas reales.
- Backend: compilación, tipos, lint y formato correctos; nueve pruebas unitarias y veintidós de integración aprobadas después del cambio. La integración utiliza una base temporal independiente en MariaDB, puerto 3307, que se elimina al terminar.
- Android: `:application:test`, `:data:testDebugUnitTest`, `:app:assembleDebug` y `:app:lintDebug` finalizaron correctamente. Gradle reutilizó las salidas vigentes; sus informes registran 27 pruebas, cero fallos y cero omitidas.
- Las migraciones 001–004 ya estaban aplicadas. El servidor local respondió `status=ok`, `service=backend-lectura`.
- Se verificó la firma APK v2 y se actualizó `LectoAventura_IAM.apk` con la salida de compilación, que era posterior al entregable de la raíz. La URL compilada es `http://127.0.0.1:3000/api/v1`.
- SHA-256 del entregable: `83e21a528e5ca5a9d835e4bd5e5d5f292abf25e90b38117ec9ab96e090d392ae`.

Un primer intento integrado se lanzó antes de terminar la compilación y falló por ausencia de archivos en `dist`; no se contabiliza como verificación funcional. Las ejecuciones posteriores completaron las 22 pruebas, incluida la realizada con la corrección final.

## Dependencias pendientes para aceptación

1. Configurar el proveedor real: faltan `SMTP_HOST`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM` y `PUBLIC_API_URL`; `IAM_MAIL_ENABLED` está desactivado. Introducir secretos solamente en el entorno local, nunca en el chat ni en Git. Usar una URL alcanzable desde el dispositivo donde se abre el correo. La dirección USB local sirve únicamente en el equipo o teléfono con el enlace USB establecido.
2. Reiniciar el procesador tras configurar el correo y comprobar registro, recepción, verificación y recuperación con una cuenta real. Las pruebas actuales validan el transporte simulado, no la entrega a un buzón real.
3. Conectar y autorizar el teléfono por USB, mantenerlo desbloqueado y ejecutar `INICIAR_LECTURA.ps1 -Instalar` desde la raíz. En esta revisión `adb devices -l` no detectó dispositivos.
4. Recorrer en pantalla cuenta adulta, consentimiento, perfil, vinculación familiar, entrada con PIN, cierre, MFA y descarga. Las operaciones que crean consentimientos o eliminan perfiles reales deben corresponder a decisiones reales del responsable; las pruebas automatizadas ya verifican estos casos con datos aislados.

En el entorno encontrado, `IAM_ERASURE_ENABLED=true`; no se cambió esta opción ni se generaron solicitudes reales de eliminación. El procesador está preparado para atender solicitudes autenticadas existentes. Mantener el equipo y el procesador activos es necesario para procesar exportaciones y eliminaciones.

No afirmar cierre funcional al 100 % hasta registrar la entrega de correo y el recorrido del teléfono. El backoffice y la gestión de aulas son aplicaciones/módulos posteriores; la exigencia de MFA administrativo ya se aplica en IAM.
