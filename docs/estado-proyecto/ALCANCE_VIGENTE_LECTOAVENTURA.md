# Alcance vigente de LectoAventura

> Estado de entrega actualizado: [informe del 10/11/2026](../ENTREGA_20261110.md). Los cortes de estado fechados más abajo son históricos; las decisiones de alcance se conservan. Los siete módulos están implementados y verificados automáticamente, con aceptación del APK actual en el celular pendiente.

Fecha: 26 de octubre de 2026. Decisiones confirmadas por el responsable del proyecto. Este documento es la referencia vigente para el desarrollo modular; `REQUERIMIENTOS .docx` se conserva intacto como referencia histórica y funcional. Una propuesta o una prueba pendiente no se considera una decisión aprobada ni una funcionalidad terminada.

## Decisiones aprobadas y diferencias con el original

| Tema            | Diseño original                               | Alcance vigente                                                                                                                                         |
| --------------- | --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Cliente         | PWA Next.js; aplicaciones nativas posteriores | Android nativo, Kotlin y Jetpack Compose. Adaptar los criterios web a Android.                                                                          |
| Backend         | NestJS modular                                | Conservar NestJS y los módulos y contratos existentes.                                                                                                  |
| Persistencia    | PostgreSQL                                    | MariaDB mediante XAMPP; SQL y controlador mysql2 compatibles con MariaDB.                                                                               |
| Acceso infantil | Contexto de aula/dispositivo, avatar y PIN    | Usuario y contraseña. Conservar el flujo aprobado y los mecanismos anteriores sin imponerlos como requisito nuevo.                                      |
| Avatar          | Selección como parte del acceso               | Opcional para el usuario; se admite el avatar interno por defecto.                                                                                      |
| Sesión          | Tokens y renovación orientados a web          | Sesión persistente segura: renovación cifrada con Android Keystore, vigencia, revocación e inactividad. Persistencia no significa una sesión ilimitada. |
| Mundos          | Cinco mundos y progresión                     | Conservar IDs, nombres, orden y vínculos de Explorador, Detective, Investigador, Crítico y Maestro de la Lectura.                                       |
| Biblioteca      | Catálogo, multimedia y autoría                | Conservar Biblioteca conectada, filtros, cuentos, imágenes, cargador administrativo y revisión/publicación.                                             |
| Desarrollo      | MVP con varios contextos relacionados         | Entregas modulares sobre el código existente, conservando avances locales.                                                                              |
| Pruebas         | Web y PostgreSQL                              | Android con JDK 17 y NestJS sobre MariaDB aislada; verificar el nombre del destino antes de escribir.                                                   |

## Decisión pendiente sobre cuentas infantiles

Está PENDIENTE DE DECISIÓN la posibilidad de crear cuentas infantiles sin consentimiento o vinculación de un adulto responsable. El registro directo existente permite valores nulos en esas relaciones; esta situación no se considera aprobada implícitamente por la aprobación de usuario y contraseña. El original exigía consentimiento y responsable. No modificar el flujo de acceso, sus condiciones ni datos existentes sin autorización específica. Registrar la decisión futura y su alcance por separado del módulo 3.

## Estado de los módulos

| Módulo o área                 | Estado real y pendiente                                                                                                                                                                                                      |
| ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1 Identidad y acceso          | Acceso simplificado, renovación, almacenamiento cifrado y cierre implementados. Regresión automatizada aprobada el 26/10/2026; persistencia real en el celular pendiente. La decisión de consentimiento permanece pendiente. |
| 2 Biblioteca                  | Catálogo, filtros, imágenes, cargador, revisión y publicación implementados. Regresión de 13 comprobaciones API y 3 pruebas Android aprobada; cuentos y versiones conservados.                                               |
| 3 Lectura interactiva         | Correcciones implementadas y pruebas automatizadas aprobadas. APK preparada; RF-038 a RF-047 trazados en el informe de resultados. Aceptación manual en Mi Note 10 Pro y cierre definitivo pendientes del usuario.           |
| Aventura                      | Cinco mundos y contenido conectado existentes; no confundirlos con el motor completo de desbloqueos.                                                                                                                         |
| Diagnóstico                   | Estructuras preparadas; desarrollo completo fuera del cierre del módulo 3.                                                                                                                                                   |
| Perfil lector y progreso      | Estructuras SQL y módulos preparados; maestría, recomendaciones y panel pendientes para su etapa.                                                                                                                            |
| Gamificación                  | Estructuras preparadas; puntos, insignias, retos y rachas fuera del cierre actual.                                                                                                                                           |
| Escuela y seguimiento         | Soporte parcial de identidad y relaciones; seguimiento docente y valoración con rúbrica pendientes.                                                                                                                          |
| Familia                       | Mecanismos existentes de identidad y vinculación; acompañamiento completo en una etapa posterior.                                                                                                                            |
| Administración                | Cargador editorial existente; administración general no se declara terminada.                                                                                                                                                |
| Asistente, voz y ramificación | Fuera del módulo 3 actual.                                                                                                                                                                                                   |

## Alcance del módulo 3

| RF     | Obligación y criterio de cierre                                                                                                                    |
| ------ | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| RF-038 | Predicción a partir de título y portada antes de mostrar el texto; guardado confirmado.                                                            |
| RF-039 | Preguntas ancladas a oraciones estables; impedir avanzar más allá del anclaje hasta resolver la actividad o completar los intentos.                |
| RF-040 | Selección única/múltiple y corrección privada en servidor; medir p95 menor de 300 ms en el escenario documentado.                                  |
| RF-041 | Escritura hasta 500 caracteres, filtro básico y persistencia como pendiente de revisión.                                                           |
| RF-042 | Ordenamiento de secuencias textuales con arrastre y alternativa por botones. El original dice imágenes O secuencias; no se exige agregar imágenes. |
| RF-043 | Seleccionar oraciones precisas: al menos una evidencia válida y como máximo una ajena.                                                             |
| RF-044 | Justificación obligatoria vinculada a la respuesta: selección R1, escritura R2/R3.                                                                 |
| RF-045 | P1, P2, P3 y explicación tras el cuarto error. Orientación contextual, resaltado de párrafo y revisión editorial para evitar revelar respuestas.   |
| RF-046 | Reanudar el último ítem confirmado; envíos idempotentes; verificar renovación de sesión, cierre del proceso y pérdidas de respuesta HTTP.          |
| RF-047 | Mostrar predicción, solicitar reflexión y conservar cierre y resumen.                                                                              |

El guardado del avance se confirma al enviar cada respuesta. No se promete sincronización offline completa ni persistencia de todos los borradores sin enviar. Mantener los reintentos de red sin duplicar respuestas y comunicar cuándo una respuesta aún no está confirmada.

Las correcciones aprobadas son segmentar NUEVOS cuentos en oraciones conservando párrafos, verificar anclajes/evidencias, implementar resaltado contextual y revisar pistas. No resegmentar versiones publicadas ni cambiar sus identificadores. El diseño infantil aprobado se conserva; los ajustes son locales al flujo de lectura.

## Separación de responsabilidades

- Obligatorio ahora: RF-038–047, autorización por estudiante, claves privadas, respuestas, intentos, pistas, evidencias, justificaciones y puntaje por ítem.
- Implementado con pruebas automatizadas aprobadas y aceptación manual pendiente: pantalla Android, repositorio HTTP, sesión compartida con identidad, API, autoría de actividades, reanudación y compatibilidad con Biblioteca.
- Módulos posteriores: RF-051 revisión docente; RF-052–055 perfil lector/maestría; gamificación y seguimiento. No exigirlos para cerrar lectura ni inventar valores en sus pantallas.
- Versiones futuras: RF-048 historias ramificadas (V1.0), RF-050 lectura en voz alta (V1.0), RF-049 respuesta por voz (V1.1).

Las UAT originales que mezclan lectura con puntos, maestría o insignias se separan por módulo. Guardar el puntaje del ítem no implica haber implementado el cálculo de maestría o recompensas.

## Conservación y operación

No modificar la base activa `bd_lectura`. Las pruebas usan bases aisladas con nombre explícito y comprobación `SELECT DATABASE()` antes de escribir. No usar valores por defecto que apunten a la base activa. No eliminar cuentos, usuarios, respuestas ni avances; no restaurar directorios ni descartar cambios locales. Commits y push requieren una instrucción aparte.

Reutilizar `contenido_*`, `lectura_*`, la identidad y los endpoints existentes. Los SQL por etapas y `bd_lectura_completa.sql` son alternativas de instalación, no acumulativas. Documentar una sola ruta con las migraciones existentes y sus prerrequisitos; no duplicar tablas ni aplicar la misma migración desde dos repositorios.

## Evidencia y aceptación

La matriz de cierre debe diferenciar código existente, pruebas escritas, ejecución aprobada y aceptación manual. Registrar fecha, entorno, base, comandos, resultados, limitaciones y APK. Las pruebas automatizadas o la instalación no sustituyen la confirmación manual del responsable en Mi Note 10 Pro.

La auditoría previa encontró seis pruebas Android de lectura aprobadas en un reporte del 24/10/2026. La evidencia vigente del 26/10/2026 está en [Resultados y prueba en celular](RESULTADOS_Y_PRUEBA_CELULAR.md): 39 pruebas unitarias backend, pruebas API integradas en MariaDB aislada, 51 pruebas Android (10 de lectura), compilación y lint aprobados. Se verificó una instalación SQL nueva aislada y la conservación de la base activa. La APK está preparada; la prueba manual permanece PENDIENTE hasta confirmación del usuario.

Los documentos anteriores que afirman que la sesión vive únicamente en memoria o que presuponen PWA/PostgreSQL describen etapas históricas; no sustituyen este alcance. Las funcionalidades originales no desarrolladas no se borran del proyecto: quedan asignadas a sus etapas correspondientes.

> Copia documental para GitHub del 29/10/2026. Se adaptaron enlaces y referencias locales; los identificadores del dispositivo y de la cuenta de prueba se omitieron. Los resultados y pendientes describen la fecha original de cada informe. APK, credenciales, datos y archivos de almacenamiento se conservan fuera de Git.
