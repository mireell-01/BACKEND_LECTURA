# Backend de LectoAventura

Backend con Node.js, TypeScript y NestJS, organizado como monolito modular con Clean Architecture. El primer módulo, Identidad y Acceso (`iam`), ya implementa cuentas adultas, autenticación, sesiones, consentimiento, perfiles infantiles y MFA sobre MariaDB. También están integrados Biblioteca, Lectura, Diagnóstico, Perfil/Progreso, Escuela/Familia y Aventura/Gamificación. Consulta [la entrega del 10/11/2026](docs/ENTREGA_20261110.md) para ver los recorridos, las pruebas aprobadas y la aceptación pendiente en el celular.

## Inicio local

Requiere Node.js 22.12 o superior y npm. Desde esta carpeta:

```powershell
rtk proxy npm install
rtk proxy npm run secrets:init
rtk proxy npm run db:migrate
rtk proxy npm run start:dev
```

La configuración de ejemplo utiliza `127.0.0.1:3000` y MariaDB en `127.0.0.1:3306`, base `bd_lectura`. MariaDB debe estar activo. `secrets:init` prepara `.env` y genera las claves locales necesarias sin sobrescribir secretos existentes; ajustar el archivo para cambiar conexión o puertos.

Estado del proceso: `GET http://127.0.0.1:3000/api/v1/health`.

```json
{ "status": "ok", "service": "backend-lectura" }
```

El endpoint comprueba que HTTP responde; el arranque también valida la conexión y la migración de sesiones. Los endpoints, ejemplos y pendientes de correo/exportación/eliminación están documentados en [docs/IAM.md](docs/IAM.md).

## Estructura principal

```text
src/
  main.ts
  app.module.ts
  config/
  platform/
  shared/
  modules/
    iam/
    escuela/
    contenido/
    aventura/
    diagnostico/
    lectura/
    progreso/
    gamificacion/
    asistente/
    administracion/
docs/
test/
```

Cada módulo tiene `domain`, `application`, `infrastructure` e `interface`, un módulo NestJS para componer dependencias y `public-api.ts` para definir los contratos públicos. Los directorios vacíos usan `.gitkeep` para conservarse en Git.

La distribución completa, las dependencias permitidas y las responsabilidades están en [docs/ARQUITECTURA.md](docs/ARQUITECTURA.md).

## Comandos

| Comando                         | Función                                                |
| ------------------------------- | ------------------------------------------------------ |
| `npm run start:dev`             | Servidor con recompilación automática                  |
| `npm run build`                 | Compilar a dist                                        |
| `npm run start:prod`            | Ejecutar la compilación                                |
| `npm run typecheck`             | Verificar tipos sin compilar                           |
| `npm run lint`                  | Revisar TypeScript y restricciones de imports          |
| `npm run format`                | Aplicar formato                                        |
| `npm run check`                 | Verificar tipos, lint y formato                        |
| `npm run secrets:init`          | Preparar secretos locales en .env                      |
| `npm run db:migrate`            | Aplicar migraciones pendientes sin borrar registros    |
| `npm run iam:preview -- correo` | Ver token de correo pendiente en desarrollo local      |
| `npm run test`                  | Compilar y ejecutar pruebas unitarias                  |
| `npm run test:e2e`              | Compilar y probar HTTP sobre una base MariaDB temporal |

Para añadir funcionalidades, comenzar por los contratos y las reglas del dominio, implementar los casos de uso y después incorporar persistencia y controladores. No ejecutar los scripts de creación de la base al iniciar el servidor.
