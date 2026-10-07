# Backend de LectoAventura

Estructura inicial con Node.js, TypeScript y NestJS, organizada como monolito modular con Clean Architecture. Incluye diez módulos del sistema, configuración de entorno, reglas básicas de imports y un endpoint de estado. Los módulos de negocio están preparados para desarrollar sus casos de uso.

## Inicio local

Requiere Node.js 22.12 o superior y npm. Desde esta carpeta:

```powershell
rtk proxy npm install
Copy-Item .env.example .env
rtk proxy npm run start:dev
```

La configuración de ejemplo utiliza `127.0.0.1:3000`. El archivo `.env` es opcional para el primer arranque: existen valores locales predeterminados. Ajustar `.env` para cambiar host, puerto o configuración de MariaDB.

Estado del proceso: `GET http://127.0.0.1:3000/api/v1/health`.

```json
{ "status": "ok", "service": "backend-lectura" }
```

El endpoint comprueba que HTTP responde. La conexión a MariaDB y los endpoints de negocio se implementarán en la siguiente etapa. Las variables de base de datos apuntan a `bd_lectura` en `127.0.0.1:3306`.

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

| Comando              | Función                                       |
| -------------------- | --------------------------------------------- |
| `npm run start:dev`  | Servidor con recompilación automática         |
| `npm run build`      | Compilar a dist                               |
| `npm run start:prod` | Ejecutar la compilación                       |
| `npm run typecheck`  | Verificar tipos sin compilar                  |
| `npm run lint`       | Revisar TypeScript y restricciones de imports |
| `npm run format`     | Aplicar formato                               |
| `npm run check`      | Verificar tipos, lint y formato               |

Para añadir funcionalidades, comenzar por los contratos y las reglas del dominio, implementar los casos de uso y después incorporar persistencia y controladores. No ejecutar los scripts de creación de la base al iniciar el servidor.
