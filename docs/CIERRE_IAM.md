# Identidad, Consentimiento y Acceso — estado de implementación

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

Queda por verificar una entrega de correo con el proveedor real y realizar la aceptación visual y funcional en el celular. No hay proveedor SMTP confirmado ni teléfono conectado al terminar la implementación. Por esas dependencias no se declara aceptación de producción ni cierre al 100 %.

Referencias de implementación: [SMTP de Nodemailer](https://nodemailer.com/smtp), [mensajes de Nodemailer](https://nodemailer.com/message), [PDFKit](https://pdfkit.org/docs/getting_started.html) y [lista local de contraseñas](../assets/security/README.md).
