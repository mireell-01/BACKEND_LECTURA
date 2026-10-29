# Módulo 3: Lectura interactiva

Referencia vigente: [ALCANCE_VIGENTE_LECTOAVENTURA](https://github.com/mireell-01/BACKEND_LECTURA/blob/main/docs/estado-proyecto/ALCANCE_VIGENTE_LECTOAVENTURA.md). Ruta SQL: [instalación única](https://github.com/mireell-01/BD_LECTURA_PUBLICACION_LIMPIA/blob/main/INSTALACION_SQL_VIGENTE.md).

Actualización del cierre: el cargador segmenta solo NUEVOS borradores con Intl.Segmenter español, mantiene párrafos y no reescribe IDs publicados. El editor define un párrafo de apoyo para preguntas posteriores; en DURANTE se puede reutilizar el anclaje. Se almacena en el JSON privado existente, sin migración. P1 orienta al párrafo; P2/P3 envían solo el fragmento ya visible para resaltarlo completo. No se marca la oración correcta. Los contenidos anteriores sin referencia explícita usan el anclaje o el texto visible como apoyo; no se modifican sus versiones.

La validación editorial rechaza pistas que copian literalmente opciones correctas o la mejor justificación. La revisión pedagógica humana sigue siendo necesaria para detectar revelaciones indirectas y asegurar que P3 reformule la pregunta. Las opciones de ordenamiento siguen siendo textuales.

Las pruebas verifican SELECT DATABASE() y el destino real de la API mediante un endpoint disponible solo en modo test con una base del módulo 3. `test-reading-session.cjs` verifica acceso aprobado, refresh y cierre; `reading-preservation.cjs` registra/compara huellas mediante consultas de solo lectura. No ejecutar semillas sobre una copia ya preparada. La semilla histórica conserva registros, pero archiva las versiones anteriores dentro de la copia al crear versiones interactivas.

## Alcance

La versión actual permite que un estudiante lea un cuento publicado, guarde una predicción, responda actividades intercaladas y posteriores, reciba pistas y retroalimentación, y termine con una reflexión. Las lecturas existentes del módulo 2 y el contrato `/contenido/aventura` se conservan.

Se reutilizan las tablas de contenido y seguimiento ya existentes; esta implementación no agrega migraciones ni modifica `bd_lectura`. Las respuestas correctas permanecen en `contenido_clave_item`, que nunca se incluye en las respuestas públicas. Las opiniones escritas se guardan como `PENDIENTE_REVISION`, sin calificación automática.

## API de lectura

Requiere una sesión autenticada de estudiante y pertenece al estudiante dueño de la sesión:

| Método | Ruta                                                | Uso                                                                 |
| ------ | --------------------------------------------------- | ------------------------------------------------------------------- |
| POST   | `/api/v1/sesiones-lectura`                          | Abrir o reanudar una lectura usando `versionId` y clave idempotente |
| GET    | `/api/v1/sesiones-lectura/:id`                      | Recuperar progreso confirmado                                       |
| PUT    | `/api/v1/sesiones-lectura/:id/prediccion`           | Guardar predicción de hasta 500 caracteres                          |
| POST   | `/api/v1/sesiones-lectura/:id/respuestas`           | Guardar una respuesta confirmada                                    |
| POST   | `/api/v1/sesiones-lectura/:id/items/:itemId/pistas` | Solicitar la siguiente pista                                        |
| POST   | `/api/v1/sesiones-lectura/:id/finalizar`            | Guardar reflexión y terminar                                        |

Las selecciones, el orden, las evidencias, los límites de texto, los intentos, las pistas y la secuencia de actividades se validan en el servidor. Las claves idempotentes evitan duplicados por reintentos de red. Los textos abiertos no se califican automáticamente. El filtro de palabras es una barrera básica, no moderación semántica exhaustiva.

## Edición de actividades

`GET` y `POST /api/v1/biblioteca/admin/:versionId/actividades` se limitan a la persona adulta autora de un borrador, con rol `EDITOR` y MFA verificada. Las actividades se validan y guardan en una transacción. Una vez que el borrador pasa a revisión, esta ruta no puede cambiarlo. Un rol revisor publica la versión mediante el flujo administrativo existente.

El formulario de administración deja crear preguntas de selección, escritura, orden y evidencia; incluye claves privadas, tres pistas y explicación modelada. El cargador existente sigue gestionando cuento, portada e ilustraciones. Se recomienda revisión humana de contenido, vocabulario, licencias y calidad de las pistas antes de publicar.

## Pruebas aisladas

La configuración fija la base `bd_lectura_mod3_test_20261024` y el servicio de prueba en `127.0.0.1:3018`. Los scripts solo permiten las dos bases aisladas declaradas en `scripts/interactive-test-config.cjs`. La copia de partida es `bd_lectura_mod2_test_20261022`.

En una consola desde `BACKEND_LECTURA`:

```powershell
npm run reading:setup-test
npm run reading:seed-test
npm run build
npm run reading:start-test
```

En otra consola, luego de iniciar el servidor:

```powershell
npm run test:reading:integration
npm run test:reading:authoring
npm test
```

Estos comandos de pruebas no ejecutan migraciones. No cambies la configuración para apuntar a `bd_lectura`.

## Requisitos que quedan para otra etapa

La rúbrica docente y su panel de seguimiento requieren completar el flujo de profesores y reportes existente; por ahora se conserva la respuesta abierta como pendiente de revisión. Las funciones de audio, lectura en voz alta y ramificación pertenecen a versiones posteriores de los requerimientos.
