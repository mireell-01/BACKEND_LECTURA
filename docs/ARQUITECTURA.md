# Arquitectura del backend

Monolito modular con Clean Architecture. Los módulos representan los contextos del documento de requerimientos. NestJS compone la aplicación y expone HTTP; las reglas de negocio se escribirán en TypeScript independiente del framework.

## Organización

```text
src/
  main.ts                 Inicio del servidor
  app.module.ts           Composición principal
  config/                 Lectura y validación del entorno
  platform/
    health/               Estado del proceso HTTP
    database/             Futura conexión MariaDB y migraciones
    logging/              Futura integración de logs
  shared/
    domain/               Tipos de dominio compartidos y mínimos
    application/          Contratos técnicos comunes de aplicación
    infrastructure/       Adaptadores técnicos reutilizables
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
test/
  unit/
  integration/
  e2e/
```

Cada módulo tiene esta estructura:

```text
modules/<modulo>/
  <modulo>.module.ts       Composición NestJS y futura inyección de dependencias
  public-api.ts           Exports públicos explícitos entre módulos
  domain/
    entities/             Entidades y agregados
    value-objects/        Valores con reglas de validez
    repositories/         Contratos de persistencia del dominio
    services/             Reglas que involucran varias entidades
    events/               Eventos del dominio
    errors/               Errores propios del negocio
  application/
    use-cases/            Coordinación de operaciones y transacciones
    ports/                Contratos de reloj, hashing, eventos y servicios externos
    dto/                  Entradas y salidas independientes de HTTP
  infrastructure/
    persistence/
      repositories/       Implementaciones MariaDB de los contratos
      mappers/            Conversión entre filas y entidades
    adapters/             Implementaciones de puertos externos
  interface/
    http/
      controllers/        Rutas y delegación a casos de uso
      dto/                Validación del contrato HTTP
      presenters/         Conversión de resultados a respuestas HTTP
```

## Dependencias

`interface → application → domain` y `infrastructure → application/domain`.

- Domain no importa NestJS, SQL, ORM, HTTP, application ni infrastructure.
- Application utiliza domain y sus puertos; no importa NestJS ni adaptadores concretos.
- Infrastructure implementa los contratos del dominio o de application.
- Interface valida el transporte y delega; no contiene reglas de corrección ni consultas SQL.
- El archivo `<modulo>.module.ts` enlaza contratos y adaptadores mediante providers. Está fuera de las capas internas porque es la raíz de composición.
- Entre módulos se consumen únicamente exports declarados en `public-api.ts` o eventos. Los barrels públicos empiezan vacíos y no exportan el dominio interno completo.
- Shared se reserva para conceptos realmente compartidos; no centralizar allí la lógica de los módulos.

ESLint restringe imports hacia framework y capas externas en domain/application. Las restricciones entre módulos y los imports transitivos deben revisarse al implementar los primeros casos de uso; estas reglas no constituyen una comprobación exhaustiva del grafo de dependencias.

## Responsabilidad de los módulos

| Módulo         | Responsabilidad                                           | Prefijo en MariaDB |
| -------------- | --------------------------------------------------------- | ------------------ |
| iam            | Cuentas, roles, PIN, consentimiento y vínculos familiares | iam_               |
| escuela        | Instituciones, aulas, matrícula y asignaciones            | escuela_           |
| contenido      | Lecturas versionadas, actividades, ítems, claves y pistas | contenido_         |
| aventura       | Mundos, misiones y desbloqueos                            | aventura_          |
| diagnostico    | Diagnóstico inicial y reevaluaciones                      | diagnostico_       |
| lectura        | Sesiones, respuestas, evidencia y rúbricas                | lectura_           |
| progreso       | Maestría y recomendaciones                                | progreso_          |
| gamificacion   | Puntos, insignias, rachas y recompensas                   | gamificacion_      |
| asistente      | Acompañamiento socrático opcional                         | asistente_         |
| administracion | Auditoría, outbox, notificaciones y flags                 | admin_             |

## Persistencia y pruebas

La base existente es `bd_lectura` en MariaDB de XAMPP, `127.0.0.1:3306`. `platform/database` implementa el pool mysql2, UTC y cierre ordenado. IAM implementa repositorios sobre conexiones transaccionales, sin ORM. Las migraciones se aplican explícitamente con `npm run db:migrate`; los SQL originales están en `../BD_LECTURA` y no se ejecutan al iniciar el backend.

Las pruebas unitarias de IAM se ejecutan sin NestJS ni base de datos. Sus pruebas e2e validan HTTP y los repositorios sobre un esquema MariaDB aislado. Escuela exporta `SchoolIdentityQueries` en su fachada para validar contextos escolares sin que IAM consulte directamente sus tablas. El estado funcional y los pendientes están en [IAM.md](IAM.md).

## Agregar el primer caso de uso

1. Definir la operación y sus reglas en el módulo correspondiente.
2. Crear entidades y contratos de repositorio en domain.
3. Crear el caso de uso en application y declarar sus puertos.
4. Implementar los adaptadores en infrastructure.
5. Crear controlador y DTO HTTP en interface.
6. Enlazar los providers en el módulo NestJS y agregar pruebas según la operación.

Documentación de referencia: [módulos de NestJS](https://docs.nestjs.com/modules) y [configuración](https://docs.nestjs.com/techniques/configuration).
