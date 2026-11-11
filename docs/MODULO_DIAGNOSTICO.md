# Diagnóstico inicial

## Recorrido del estudiante

- `POST /api/v1/diagnosticos` crea o recupera el diagnóstico inicial del estudiante autenticado.
- R1 requiere dos preguntas por habilidad (10 en total); R2 y R3 requieren tres por habilidad (15). Se asignan solo ítems activos, publicados para el mismo rango y vinculados a una habilidad.
- `GET /api/v1/diagnosticos/:id/siguiente-item` devuelve pregunta y opciones, sin la clave correcta.
- `POST /api/v1/diagnosticos/:id/respuestas` corrige en el servidor, limita una respuesta por ítem, devuelve correcto/incorrecto y la explicación modelada después de responder, y admite reintento idempotente con el mismo mensaje.
- `POST /api/v1/diagnosticos/:id/pausar` conserva la posición; volver a consultar continúa el reto.
- `POST /api/v1/diagnosticos/:id/finalizar` guarda la maestría inicial, nivel por habilidad y ubicación del mapa.
- Para perfiles nuevos, el mapa y la primera lectura requieren el diagnóstico finalizado. Se conserva el recorrido histórico de estudiantes con avance previo.

## Revisión del banco

La herramienta editorial se abre en `/api/v1/biblioteca/admin`, sección «Banco del diagnóstico». Sus llamadas requieren una cuenta adulta `REVISOR` o `ADMIN_PLATAFORMA` con MFA verificado. El autor de una lectura no puede aprobar sus propias preguntas. Solo se ofrecen ítems de selección de contenido publicado; la activación comprueba que exista una clave de una sola respuesta y al menos dos opciones.

- `GET /api/v1/diagnosticos/admin/banco/estado` devuelve cobertura activa por rango y habilidad.
- `GET /api/v1/diagnosticos/admin/banco/candidatos?rango=R1|R2|R3` lista preguntas publicadas elegibles sin exponer la clave.
- `POST /api/v1/diagnosticos/admin/banco/items/:itemId/activar` incorpora o reactiva una pregunta.
- `POST /api/v1/diagnosticos/admin/banco/items/:itemId/desactivar` la retira para nuevos retos; no borra respuestas ni asignaciones históricas.

La copia aislada de exposición `bd_lectura_mod3_test_20261024` contiene 10 preguntas R1, 16 R2 y 15 R3 activas, con cobertura de las cinco habilidades. Son contenido sintético para demostrar el flujo técnico; su activación en esa copia no equivale a aprobación pedagógica. El borrador R2 independiente de 15 preguntas sigue sin aprobación y no está cargado. La pantalla editorial permite revisar y activar preguntas publicadas; no crea ni valida el contenido pedagógico por sí sola. Si falta la cobertura mínima en un rango, iniciar un diagnóstico nuevo devuelve 503 en vez de crear un reto parcial.

## Verificación y cierre

- `npm run check` y `npm run build` pasan con el motor y la administración del banco; `npm test` registró 55 pruebas unitarias aprobadas.
- El 03/11/2026 la integración HTTP confirmó diagnóstico R2 con 15 preguntas balanceadas, clave oculta hasta responder, corrección inmediata y cinco resultados por habilidad. La misma integración completó recorridos R1 y R3 y pasó 16 validaciones totales.
- El cierre técnico del recorrido está verificado con cuentas sintéticas en la base aislada. La aceptación pedagógica del borrador editorial y la aceptación visual en teléfono siguen pendientes; ADB no muestra dispositivos conectados.
- Las pruebas usaron únicamente la instancia aislada del puerto 3314. La base activa `bd_lectura` no se consultó ni modificó.
