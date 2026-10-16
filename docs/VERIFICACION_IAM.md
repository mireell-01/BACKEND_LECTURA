# Verificación del módulo IAM

Fecha: 15 de octubre de 2026 (revisión y aceptación técnica local).

| Comprobación                           | Resultado                |
| -------------------------------------- | ------------------------ |
| Compilación NestJS y TypeScript        | Correcta                 |
| Tipos, lint y formato                  | Correctos                |
| Pruebas unitarias                      | 6 aprobadas              |
| Pruebas HTTP y persistencia en MariaDB | 22 aprobadas             |
| Total                                  | 28 aprobadas, 0 fallidas |

Las pruebas HTTP crean una base temporal independiente en MariaDB 10.4.32 y arrancan el backend en el puerto 33101. Al finalizar se elimina esa base y se detiene el proceso de prueba. La ejecución repetida durante la revisión volvió a aprobar las 22 pruebas; el primer intento falló porque MariaDB estaba apagado y se repitió después de iniciarlo. `bd_lectura` conserva sus tablas IAM, sin cuentas, perfiles ni consentimientos (conteos verificados: cero).

La migración `001_iam_sessions.sql` está aplicada en la base local. Se comprobó que volver a ejecutar el runner la omite sin modificar registros.

La última ejecución usó `TEST_DB_PORT=3307` para MariaDB, evitando el conflicto local con MySQL en 3306. Se añadió cobertura del listado mínimo de perfiles por aula, normalización, aula vacía o desconocida, perfiles suspendidos, matrícula retirada, aula archivada, consentimiento revocado y límite de consultas. El recorrido de estudiante verifica login, identidad en `/me` y logout. No quedaron bases temporales tras la ejecución.

Esta verificación cubre los flujos implementados en [CIERRE_IAM.md](CIERRE_IAM.md), incluidos la generación real de JSON/PDF, firma/caducidad de descargas, limpieza de archivos, reintentos de correo con transporte simulado y eliminación autorizada sin afectar otros perfiles. Se aplicaron las migraciones 001–004 en la base temporal. También se probó la pérdida de matrícula sobre una sesión activa y su renovación.

Android: la comprobación actual de `:application:test`, `:data:testDebugUnitTest`, `:app:assembleDebug` y `:app:lintDebug` terminó correctamente. El APK debug se firmó y se instaló por USB en el Mi Note 10 Pro, configurado para `127.0.0.1:3000`; el servidor respondió y las migraciones 001–004 ya estaban aplicadas. No se completó la inspección de pantalla ni un recorrido con cuenta real porque el teléfono entró bloqueado y en reposo durante la revisión. La muestra de exportación PDF se renderizó y revisó en dos páginas con doce registros y caracteres acentuados. No se verificó entrega SMTP real: el correo real debe configurarse y validarse con un proveedor habilitado antes de cerrar aceptación funcional completa. El aprovisionamiento administrativo y su backoffice pertenecen a su aplicación posterior.
