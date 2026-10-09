# Verificación del módulo IAM

Fecha: 7 de octubre de 2026.

| Comprobación                           | Resultado                |
| -------------------------------------- | ------------------------ |
| Compilación NestJS y TypeScript        | Correcta                 |
| Tipos, lint y formato                  | Correctos                |
| Pruebas unitarias                      | 4 aprobadas              |
| Pruebas HTTP y persistencia en MariaDB | 15 aprobadas             |
| Total                                  | 19 aprobadas, 0 fallidas |

Las pruebas HTTP crean una base temporal independiente en MariaDB 10.4.32 y arrancan el backend en el puerto 33101. Al finalizar se elimina esa base y se detiene el proceso de prueba. Se verificó que no quedaran bases de prueba ni cuentas ficticias en `bd_lectura`.

La migración `001_iam_sessions.sql` está aplicada en la base local. Se comprobó que volver a ejecutar el runner la omite sin modificar registros.

Esta verificación cubre los flujos implementados en [IAM.md](IAM.md). No valida envío real de correo, procesamiento de exportaciones/eliminaciones ni aprovisionamiento administrativo de MFA, que siguen pendientes.
