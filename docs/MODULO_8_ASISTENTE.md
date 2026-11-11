# Módulo 8: Asistente de lectura

Implementa RF-072 a RF-074 del documento de requisitos. RF-075 (borrador de retroalimentación para la docente) pertenece a la V1.1 y no se incluye.

## Qué hace

- **Guía socrática sin conexión.** Durante una lectura abierta, el estudiante toca «Ayúdame a pensar» y pregunta con sus palabras o con cuatro atajos: «No entiendo la pregunta», «¿Dónde busco?», «¿Qué significa una palabra?» y «¿Cómo empiezo?». El asistente responde con una estrategia según la modalidad, la habilidad y el rango de edad. Nunca da la respuesta. No usa servicios externos y responde al instante.
- **Moderación de entrada (RF-073).** Antes de guardar o usar el mensaje se quitan correos, enlaces, teléfonos, nombres, direcciones y colegios, y se tapan las groserías.
- **Filtro de salida (RF-073, RN-16).** Es la última barrera antes de mostrar una respuesta. Bloquea cualquier texto que revele la clave (opción correcta, orden, oraciones de evidencia, justificación correcta o explicación modelada), que confirme una opción, que pida o contenga datos personales o que tenga palabras no apropiadas.
- **Límite (RF-074).** Permite 10 intercambios por sesión de lectura. El undécimo recibe un cierre amable que no se guarda.
- **Activación (RF-072).** La familia activa el asistente para sus hijos y la docente para estudiantes de su aula activa. Gana el último cambio, y cada cambio queda en `admin_auditoria`. Además, la plataforma debe tenerlo habilitado con el flag `ASISTENTE_IA`.
- **Retención.** Las conversaciones vencen a los 30 días y se eliminan al registrar el siguiente intercambio.
- **Degradación (RNF-011).** Si el asistente falla, su panel muestra el aviso y la lectura continúa igual.

## API

| Método   | Ruta                                      | Rol                              |
| -------- | ----------------------------------------- | -------------------------------- |
| GET      | `/sesiones-lectura/{id}/asistente`        | Estudiante dueño de la lectura   |
| POST     | `/sesiones-lectura/{id}/asistente/turnos` | Estudiante dueño de la lectura   |
| GET      | `/familia/asistente`                      | Familiar                         |
| PUT      | `/familia/estudiantes/{id}/asistente`     | Familiar responsable o vinculado |
| GET, PUT | `/aulas/{id}/asistente`                   | Docente del aula                 |
| GET, PUT | `/administracion/asistente`               | Administración con MFA           |

El SRS propone SSE para los turnos. Como el motor sin conexión responde de inmediato, se usa JSON: el p95 medido fue de 25 ms, y el objetivo de RNF-007 es menos de 3 s.

## Base de datos

`009_asistente_lectura.sql` es aditiva. Crea, si no existen, `asistente_conversacion` y `asistente_turno`, agrega un índice único por sesión de lectura y crea `asistente_activacion`. No modifica datos existentes.

## Verificación

- `npm test`: 68/68. Incluye un conjunto adversarial de al menos 300 casos (25 ataques × 13 preguntas × 3 rangos de edad, más fugas simuladas) sin ninguna fuga de clave.
- `npm run test:assistant:integration`: 8 verificaciones sobre la base aislada. Cubren la activación por familia y docente, el flag de plataforma, la privacidad entre estudiantes, los 10 intercambios con cierre, el filtrado de datos personales, el rechazo en lecturas cerradas y la latencia.
- Para la exposición, `npm run demo:enable-assistant` habilita la plataforma solo en la base aislada. La familia de exposición lo activa desde «Mi cuenta» en la app.

Es contenido y comportamiento de demostración. Antes de usarlo con estudiantes reales se requiere revisión pedagógica de las estrategias.
