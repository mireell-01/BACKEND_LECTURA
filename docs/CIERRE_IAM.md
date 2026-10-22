# Identidad, Consentimiento y Acceso — estado de implementación

Seguimiento vigente: [matriz de aceptación del módulo 1](ACEPTACION_MODULO_1.md). El paso al módulo 2 depende de completar esa aceptación, incluidos Gmail y los recorridos del dispositivo.

Revisión más reciente: [16 de octubre de 2026](REVISION_IAM_2026-10-16.md), con corrección de inactividad, 31 pruebas backend aprobadas y APK actualizada. Correo real y aceptación en teléfono siguen pendientes. Los resultados siguientes conservan la revisión del día 15.

Actualización: 15 de octubre de 2026. Esta revisión sustituye los pendientes de desarrollo anteriores de IAM. No se ha iniciado el módulo Escuela.

## Alcance implementado

| Requisitos    | Aplicación y servidor                                                                                                                                                         |
| ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| RF-001        | Registro docente/familiar; cuenta pendiente, Argon2id y lista local de 10 001 contraseñas comunes; no se envían contraseñas a terceros                                        |
| RF-002        | Verificación de un solo uso por 24 horas, reenvío que invalida el token anterior, formulario del enlace y código en Android                                                   |
| RF-003/RF-004 | Login, renovación rotativa en memoria, recuperación uniforme y cambio de contraseña por token de 30 minutos                                                                   |
| RF-005        | Registro explícito de autorización, versión, fecha, otorgante, medio y referencia de evidencia; consulta propia y revocación                                                  |
| RF-006        | Perfil con alias, año/mes, avatar y PIN; edad entre 5 y 13 años; máximo de seis perfiles familiares                                                                           |
| RF-007        | Aula o dispositivo familiar vinculado → alias/avatar → PIN; vinculación cifrada con Android Keystore; `/me` confirma identidad                                                |
| RF-008        | Cinco fallos de PIN, bloqueo de 15 minutos y restablecimiento autorizado; se rechazan secuencias, repetidos y año de nacimiento                                               |
| RF-009        | Roles del servidor dirigen aventura y panel adulto; se rechazan accesos ajenos. El backoffice administrativo pertenece a su aplicación posterior                              |
| RF-010        | Cierre remoto/local; control de actividad con reloj monotónico; aula 10 minutos, adulto/familia 30; renovación sin persistir sesiones al terminar el proceso                  |
| RF-011        | Configuración TOTP, confirmación y ocho códigos de recuperación; login con autenticador o recuperación de un solo uso; servidor exige MFA administrativo                      |
| RF-012        | Solicitud, generación real JSON/PDF, consulta de estado, enlaces firmados por formato durante 72 horas y limpieza de archivos vencidos                                        |
| RF-013        | Solicitud con suspensión inmediata, borrado transaccional y anonimización de auditoría; conserva únicamente sumas y conteos globales por habilidad si se configura esa opción |

La sesión de aula guarda su contexto y vuelve a validar matrícula y aula tanto en solicitudes autenticadas como en refresh. Los enlaces de correo llevan el token en el fragmento; abrir el enlace no consume el token. Se requiere confirmar el formulario.

Los formularios de consentimiento registran una autorización real que el responsable debe poseer: no inventan un documento ni declaran cumplimiento legal. Una institución debe existir y tener al docente vinculado para registrar consentimiento institucional; crear instituciones y aulas corresponde a Escuela.

## Ejecución local

Desde LECTURA, `INICIAR_LECTURA.ps1 -Instalar` aplica migraciones, inicia servidor y procesador de tareas, enlaza el teléfono mediante USB e instala `LectoAventura_IAM.apk`. Se requiere un celular conectado y autorizado. MariaDB local usa 3307 para evitar el conflicto con Laragon.

Desde BACKEND_LECTURA, los comandos independientes son:

```powershell
rtk proxy npm run build
rtk proxy npm run db:migrate
rtk proxy npm run iam:jobs
```

Configurar `DB_PORT=3307` en el entorno de estos comandos si se utiliza la instancia local iniciada por el script. `iam:jobs` revisa solicitudes cada minuto. No se envían correos ni se borran perfiles por el mero hecho de iniciar el servidor: el correo requiere configuración habilitada y la eliminación requiere una solicitud autenticada y confirmada en la aplicación.

Las migraciones 002–004 agregan almacenamiento privado de exportaciones, el circuito de borrado autorizado y el contexto de las sesiones de aula. Las tablas de puntos siguen siendo inmutables para operaciones normales; el borrado solo se permite durante una solicitud de eliminación en proceso para ese perfil. Se mantienen las claves foráneas.

## Configuración para operación

- Correo: completar `SMTP_HOST`, `SMTP_PORT` (465/587), `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM`, `PUBLIC_API_URL` y activar `IAM_MAIL_ENABLED=true` en `.env`. Reiniciar el procesador. TLS es obligatorio; no se desactiva la validación de certificados. No compartir `.env` ni contraseñas en el chat.
- Eliminación: `IAM_ERASURE_ENABLED=true`. `IAM_RETAIN_AGGREGATES=true` conserva solo conteos/sumas globales sin alumno, aula, fecha individual ni texto; `false` descarta también ese agregado. La tabla agregada no se publica mediante una API. No se deben publicar cohortes pequeñas ni diferencias que permitan reidentificar a alguien.
- Mantener `iam:jobs` activo y supervisar sus contadores de fallos para cumplir los plazos de 24 horas y 10 días hábiles. Un equipo apagado no procesa solicitudes. En producción se necesita un servicio supervisado y backend HTTPS.
- Incluir `assets/security` en el despliegue. La lista de contraseñas es local y acotada; debe actualizarse periódicamente.
- Cada nuevo módulo o tabla con datos de estudiantes debe ampliar y probar los adaptadores de exportación/borrado. El trabajo actual cubre las tablas del esquema presente; una copia de respaldo externa requiere su propia política de expiración y restauración.

## Verificación y cierre pendiente

Resultado: 28 pruebas backend y 27 Android aprobadas; compilación, tipos, lint y formato del backend correctos; APK debug y lint Android completados sin errores. La exportación de muestra se renderizó y revisó en dos páginas sin perder sus doce registros.

Las pruebas usan una base temporal aislada y transporte de correo simulado. Cubren identidad, restricciones de autorización, PIN, consentimiento, renovación, contexto familiar, matrícula retirada, MFA, generación y caducidad de descargas, reintentos de correo, borrado transaccional y aislamiento de otros estudiantes. No se insertan cuentas ni consentimientos de prueba en la base principal.

En la revisión local del 15 de octubre de 2026 volvieron a pasar las 22 pruebas de integración backend y las seis pruebas unitarias; pasaron la compilación, los tests y lint Android. Se enlazó el servicio local, se instalaron las migraciones 001–004 (ya aplicadas), se recompiló y firmó el APK con la dirección USB `http://127.0.0.1:3000/api/v1`, y se instaló por USB en el Mi Note 10 Pro. La base `bd_lectura` mantiene las tablas IAM, con cero cuentas, perfiles y consentimientos de prueba.

La aceptación en el equipo sigue incompleta: el teléfono se bloqueó y entró en reposo durante la instalación, así que no se pudo observar ni recorrer la interfaz. Tampoco está confirmada una configuración SMTP real: `.env` mantiene `IAM_MAIL_ENABLED=false`. Falta configurar un proveedor, activar el envío y probar registro, verificación y recuperación con una cuenta de correo real. No se habilitaron tareas de eliminación ni se crearon solicitudes reales. No declarar aceptación funcional completa hasta terminar estos pasos. Para generar el APK USB otra vez, ejecutar `powershell -NoProfile -File .\scripts\preparar-compilacion.ps1 -ApiBaseUrl http://127.0.0.1:3000/api/v1` desde `APP_LECTURA`.

Referencias de implementación: [SMTP de Nodemailer](https://nodemailer.com/smtp), [mensajes de Nodemailer](https://nodemailer.com/message), [PDFKit](https://pdfkit.org/docs/getting_started.html) y [lista local de contraseñas](../assets/security/README.md).
