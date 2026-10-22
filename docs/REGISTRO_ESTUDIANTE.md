# Cuenta independiente de estudiante

El cliente Android presenta directamente el login por usuario y contraseña. El registro solicita únicamente `usuario`, `password` y `edad`; no solicita nombre, apellido, correo, PIN ni vinculación familiar.

- Usuario: 3 a 30 letras ASCII, números o guion bajo; se normaliza a minúsculas y es único.
- Contraseña: 8 a 128 caracteres al registrarse; hash Argon2 mediante IdentitySecurity.
- Edad: entero de 1 a 120 años; se almacena como edad declarada al registrarse, sin inventar una fecha de nacimiento.
- Cinco contraseñas incorrectas bloquean temporalmente la cuenta durante 15 minutos. También se limitan solicitudes por IP.

Endpoints bajo `/api/v1/auth`: `POST estudiante/registro` (201), `POST estudiante/acceso` (200). Se reutilizan `GET me`, `POST refresh` y `POST logout`. La sesión nueva usa contexto ESTUDIANTE; no depende de una cuenta adulta. El cliente conserva los tokens solo en memoria.

Aplicar `node scripts/migrate.cjs` antes de iniciar el backend actualizado. Las migraciones 005 y 006 conservan perfiles anteriores y sus reglas; las nuevas cuentas guardan usuario, hash y edad en iam_perfil_estudiante. El frontend móvil no ofrece acceso adulto.

Validación: ejecutar `npm run build` y luego `node --test test/e2e/student-credentials.test.cjs`. La prueba inicia su propio servidor en el puerto 33103 y crea una base temporal `bd_lectura_iam_test_*`, eliminada al terminar. Usa MariaDB local en 3306 (configurable con `TEST_DB_PORT`) y no requiere el servidor de uso diario ni utiliza su base de datos. Comprueba validación, duplicados, hash, autenticación, permisos de estudiante, renovación, invalidación al salir, cinco fallos concurrentes y recuperación tras vencer el bloqueo. Cada ejecución tiene sus propios límites de solicitudes.

La sesión independiente caduca tras 30 minutos de inactividad; se comprueba el límite exacto en `test/unit/session-expiry.test.cjs`. Android conserva las credenciales de sesión solo en memoria: cerrar el proceso de la app requiere iniciar sesión de nuevo. No existe recuperación de contraseña para la cuenta independiente sin correo; la recuperación adulta por correo permanece fuera del flujo actual del celular.
