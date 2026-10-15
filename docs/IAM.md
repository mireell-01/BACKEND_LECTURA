# Módulo Identidad y Acceso

Estado actualizado y recorridos Android: [CIERRE_IAM.md](CIERRE_IAM.md). La implementación incluye los procesadores de correo, exportación y eliminación; la entrega real de correo depende de configurar SMTP.

Primera implementación funcional del backend. Usa MariaDB existente en `127.0.0.1:3306`, Clean Architecture y transacciones de repositorio. Las entidades y casos de uso no importan NestJS ni mysql2.

## Funcionalidades implementadas

- Registro adulto con rol `DOCENTE` o `FAMILIAR`; no se permite autoasignar roles administrativos.
- Normalización del correo, validación de contraseña y hash Argon2id.
- Cuenta pendiente hasta consumir un token de verificación de un solo uso, válido por 24 horas.
- Login con JWT de 15 minutos y refresh opaco en cookie httpOnly, SameSite strict. Solo se guarda el hash del refresh en la tabla de sesiones.
- Rotación transaccional de refresh: un token solo puede renovarse una vez, incluso en solicitudes concurrentes.
- Validación de sesión contra la base en cada solicitud protegida: logout, cambio de contraseña, revocación y estado de cuenta tienen efecto inmediato.
- Inactividad de 30 minutos para adultos y contexto familiar; 10 minutos en aula.
- Recuperación de contraseña con respuesta pública uniforme, token de 30 minutos y revocación de sesiones tras el cambio.
- Consentimiento parental o institucional, creación de perfil mínimo, listado de perfiles vinculados, máximo de seis perfiles familiares y restablecimiento autorizado del PIN.
- Acceso infantil con dispositivo familiar de 30 días o código de aula activa y matrícula vigente. El contexto se verifica antes de evaluar el PIN.
- PIN de cuatro dígitos, rechazo de repetidos/secuencias/año de nacimiento, cinco fallos persistidos y bloqueo de 15 minutos.
- MFA TOTP opcional para familiares/docentes, cifrado AES-256-GCM del secreto y ocho códigos de recuperación almacenados como hashes de un solo uso.
- Roles administrativos requieren MFA para login; su aprovisionamiento inicial pertenece al módulo Administración y no se expone en el registro público.
- Auditoría y outbox para las operaciones principales. Errores HTTP con `application/problem+json`, validación de campos y límite de 60 solicitudes por minuto por IP y ruta.

## Endpoints

Todas las rutas usan el prefijo `/api/v1`.

El cliente Android consulta primero `POST /auth/estudiante/aula` con `codigoAula`. Devuelve el nombre del aula y solo id, alias y avatar de perfiles activos con matrícula y consentimiento vigentes. Normaliza el código, devuelve 404 para aulas desconocidas o archivadas y limita la consulta a 20 solicitudes por minuto por IP. No entrega credenciales ni datos del responsable. El login vuelve a validar el contexto antes de comprobar el PIN.

| Método | Ruta                             | Acceso                                 | Resultado                                         |
| ------ | -------------------------------- | -------------------------------------- | ------------------------------------------------- |
| POST   | /auth/registro                   | Público                                | Cuenta pendiente                                  |
| POST   | /auth/verificar-correo           | Público, token de acción               | Activa la cuenta                                  |
| POST   | /auth/login                      | Público                                | Access token y cookie refresh                     |
| POST   | /auth/estudiante/login           | Contexto y PIN                         | Sesión infantil                                   |
| POST   | /auth/refresh                    | Cookie lectura_refresh                 | Rota la sesión                                    |
| POST   | /auth/logout                     | Bearer                                 | Revoca la sesión actual                           |
| GET    | /auth/me                         | Bearer                                 | Perfil público y experiencia por rol              |
| POST   | /auth/recuperar                  | Público                                | Solicitud de correo en outbox                     |
| POST   | /auth/restablecer                | Token de acción                        | Cambia contraseña y revoca sesiones               |
| POST   | /auth/mfa/configurar             | Adulto + contraseña                    | Secreto y URI para autenticador                   |
| POST   | /auth/mfa/verificar              | Adulto + código                        | Activa MFA y entrega códigos de recuperación      |
| POST   | /consentimientos                 | Familiar/docente autorizado            | Registra consentimiento                           |
| DELETE | /consentimientos/:id             | Otorgante                              | Revoca y suspende perfiles afectados              |
| POST   | /estudiantes                     | Familiar/docente + consentimiento      | Perfil infantil                                   |
| GET    | /estudiantes                     | Responsable/vínculo familiar           | Perfiles propios                                  |
| POST   | /estudiantes/:id/restablecer-pin | Responsable/vínculo o docente del aula | Restablece PIN y revoca sesiones infantiles       |
| POST   | /dispositivos-familiares         | Familiar                               | Token de dispositivo mostrado una vez             |
| POST   | /estudiantes/:id/exportar        | Responsable/vínculo familiar           | Solicitud pendiente, HTTP 202                     |
| DELETE | /estudiantes/:id                 | Responsable/vínculo familiar           | Solicitud pendiente y acceso suspendido, HTTP 202 |

Los endpoints protegidos requieren `Authorization: Bearer <accessToken>`. El refresh se envía exclusivamente mediante cookie; en Postman se mantiene automáticamente en su cookie jar. La app móvil deberá configurar persistencia segura y envío de esa cookie en su adaptador HTTP.

## Preparación local

Desde `BACKEND_LECTURA`, con MariaDB de XAMPP activo:

```powershell
rtk proxy npm install
rtk proxy npm run secrets:init
rtk proxy npm run db:migrate
rtk proxy npm run start:dev
```

La migración `001_iam_sessions.sql` agrega actividad, contexto y estado MFA a `iam_refresh_token`, junto con índices. El runner registra migraciones en `backend_migrations`. Ya se aplicó sobre la base local; puede volver a ejecutarse porque omite las migraciones registradas. El DDL no es transaccional: si una instalación distinta falla a mitad de una migración, revisar los objetos aplicados antes de reintentar.

`JWT_SECRET` y `MFA_ENCRYPTION_KEY` se generaron en `.env` sin mostrarlos. Conservar la clave MFA: cambiarla sin recifrar los factores impide descifrarlos. `.env` permanece excluido de Git.

## Probar el flujo adulto

Registrar con `POST /api/v1/auth/registro`:

```json
{
  "nombre": "Familiar de prueba",
  "email": "familiar@example.com",
  "password": "Una frase segura para ingresar!",
  "rol": "FAMILIAR"
}
```

Los correos se guardan como eventos privados en `admin_outbox_evento`; `iam:jobs` los entrega si SMTP e `IAM_MAIL_ENABLED` están configurados. En esta instalación falta confirmar el proveedor. Para obtener el token local en development:

```powershell
rtk proxy npm run iam:preview -- familiar@example.com
```

Enviar el token a `POST /auth/verificar-correo` con `{"token":"<token>"}`. Después llamar `POST /auth/login` con `email` y `password`. El login devuelve `accessToken` y establece la cookie de renovación.

La vista previa es un comando local, no un endpoint HTTP. No compartir el token. El procesador elimina los tokens del outbox al entregar el correo o detectar que vencieron. Los eventos pendientes requieren acceso restringido.

## Probar el perfil infantil

Con el Bearer adulto, registrar un consentimiento:

```json
{
  "tipo": "PARENTAL",
  "versionPolitica": "1.0",
  "medio": "WEB",
  "evidenciaUri": "consentimientos/evidencia-de-prueba",
  "aceptado": true
}
```

La aplicación final debe adjuntar evidencia verificable y la versión real de la política. Esta API guarda el registro declarado; no valida documentalmente la identidad del otorgante ni determina cumplimiento legal.

Crear el perfil con `POST /estudiantes`:

```json
{
  "alias": "Explorador",
  "anioNacimiento": 2018,
  "mesNacimiento": 1,
  "avatarCodigo": "EXPLORADOR",
  "pin": "5826",
  "consentimientoId": "<id del consentimiento>"
}
```

Crear el dispositivo mediante `POST /dispositivos-familiares` y conservar `dispositivoToken` de forma segura. El login infantil usa:

```json
{
  "estudianteId": "<id del perfil>",
  "pin": "5826",
  "dispositivoToken": "<token del dispositivo>"
}
```

Para aula, sustituir `dispositivoToken` por `codigoAula`; se requiere un aula y matrícula existentes. El módulo Escuela aporta una fachada de consultas públicas de solo lectura; todavía no tiene endpoints de gestión de aulas. No se crean matrículas automáticamente al registrar un perfil.

## MFA

`POST /auth/mfa/configurar` requiere la contraseña actual y devuelve `secreto` y `otpauthUri`. Agregar la URI a una app autenticadora y confirmar con `POST /auth/mfa/verificar` usando `{"codigo":"123456"}`. Al confirmar se revocan las sesiones existentes y se muestran ocho códigos de recuperación una única vez.

El siguiente login requiere `codigoMfa` o `codigoRecuperacion`. No hay todavía un flujo administrativo de restablecimiento de MFA ni aprovisionamiento inicial de editores/revisores/administradores.

## Pendientes explícitos

- Configurar el proveedor SMTP y verificar una entrega real. El procesador y sus reintentos ya están implementados.
- Mantener el procesador IAM supervisado en producción y definir retención de respaldos externos. Exportación JSON/PDF, enlaces firmados y borrado transaccional del esquema actual ya están implementados y probados en una base aislada.
- Mantener actualizada la lista local de 10 001 contraseñas comunes; no se presenta como un corpus universal de filtraciones.
- Gestión de vínculos familiares adicionales, invitaciones y tarjetas de acceso: corresponde al avance de Escuela/Familia.
- Aprovisionamiento de roles administrativos con MFA y recuperación administrativa de factores.
- Rate limiting compartido entre instancias, workers de inactividad y observabilidad operativa; el limitador actual se mantiene en memoria por proceso.

## Pruebas

```powershell
rtk proxy npm run test
rtk proxy npm run test:e2e
rtk proxy npm run check
```

Las pruebas e2e requieren MariaDB de XAMPP y `C:/xampp/mysql/bin/mysql.exe`. Crean una base temporal con nombre aleatorio, importan el esquema, aplican la migración y ejecutan HTTP en el puerto 33101. La base y el servidor temporales se eliminan al finalizar. No agregan usuarios de prueba a `bd_lectura` ni envían correos.

Las pruebas cubren registro, token de un solo uso, rotación concurrente, logout, consentimiento, privacidad de perfil, PIN persistido/bloqueado, límite familiar, accesos ajenos, recuperación, inactividad, MFA, solicitudes pendientes y revocación de consentimiento.

Referencias de implementación: [validación en NestJS](https://docs.nestjs.com/techniques/validation), [mysql2](https://sidorares.github.io/node-mysql2/docs), [Argon2](https://github.com/ranisalt/node-argon2) y [otplib](https://otplib.yeojz.dev/api/otplib/).
