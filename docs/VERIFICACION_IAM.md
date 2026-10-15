# Verificación del módulo IAM

Fecha: 15 de octubre de 2026.

| Comprobación                           | Resultado                |
| -------------------------------------- | ------------------------ |
| Compilación NestJS y TypeScript        | Correcta                 |
| Tipos, lint y formato                  | Correctos                |
| Pruebas unitarias                      | 6 aprobadas              |
| Pruebas HTTP y persistencia en MariaDB | 22 aprobadas             |
| Total                                  | 28 aprobadas, 0 fallidas |

Las pruebas HTTP crean una base temporal independiente en MariaDB 10.4.32 y arrancan el backend en el puerto 33101. Al finalizar se elimina esa base y se detiene el proceso de prueba. Se verificó que no quedaran bases de prueba ni cuentas ficticias en `bd_lectura`.

La migración `001_iam_sessions.sql` está aplicada en la base local. Se comprobó que volver a ejecutar el runner la omite sin modificar registros.

La última ejecución usó `TEST_DB_PORT=3307` para MariaDB, evitando el conflicto local con MySQL en 3306. Se añadió cobertura del listado mínimo de perfiles por aula, normalización, aula vacía o desconocida, perfiles suspendidos, matrícula retirada, aula archivada, consentimiento revocado y límite de consultas. El recorrido de estudiante verifica login, identidad en `/me` y logout. No quedaron bases temporales tras la ejecución.

Esta verificación cubre los flujos implementados en [CIERRE_IAM.md](CIERRE_IAM.md), incluidos la generación real de JSON/PDF, firma/caducidad de descargas, limpieza de archivos, reintentos de correo con transporte simulado y eliminación autorizada sin afectar otros perfiles. Se aplicaron las migraciones 001–004 en la base temporal. También se probó la pérdida de matrícula sobre una sesión activa y su renovación.

Android: 27 pruebas aprobadas, APK debug compilado y lint de app/presentación sin errores. La muestra de exportación PDF se renderizó y revisó en dos páginas con doce registros y caracteres acentuados. No se ha verificado entrega SMTP real ni el nuevo recorrido en un celular conectado. El aprovisionamiento administrativo y su backoffice pertenecen a su aplicación posterior.
