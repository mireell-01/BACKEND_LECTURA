# Módulo 7: Escuela y familia

Estado al 05/11/2026: backend implementado y validado. `npm run check` pasa; `npm test` pasa 58/58.

## Endpoints y servicios ampliados

- `POST /aulas/:id/matriculas/importacion`: procesa CSV UTF-8 de hasta 100 KB y 60 filas de estudiantes. Valida encabezados, fechas, alias, avatares, consentimiento institucional vigente y cupo actual del aula. Devuelve resumen, filas rechazadas y PIN de cada cuenta recién creada para que el cliente prepare las tarjetas de acceso.
- `GET /aulas/:id/estudiantes/:estudianteId/detalle`: devuelve hasta 20 sesiones, respuestas, tasa de acierto sin pistas, pistas usadas y evidencia seleccionada. Verifica que el estudiante pertenezca a un aula activa del docente.
- `GET /aulas/:id/misiones-disponibles` y la asignación existente aceptan misiones que contengan cuentos publicados.
- `GET /aventura/mapa` identifica misiones asignadas al estudiante por una asignación docente activa y no vencida.
- El panel familiar agrega el tiempo estimado de lectura de los últimos siete días y consejos prácticos de refuerzo, manteniendo el filtro de perfiles activos vinculados con consentimiento parental vigente.
- El resumen docente y familiar recupera perfiles mediante consultas agrupadas. La sincronización de respuestas pendientes todavía procesa cada evidencia de progreso dentro de la transacción.

## Validación integrada y aceptación pendiente

- `test:school:integration` pasa 16 validaciones contra la base aislada. La carga de 39 estudiantes válidos y una fila inválida genera PIN y reporta la fila 41.
- El detalle de aula con 40 estudiantes mide p95 de 29,3 ms, por debajo del objetivo de 1,5 s.
- `test:reading:integration` pasa 16 validaciones, incluidos perfiles familiares, consentimiento, recomendaciones y 60 respuestas de lectura. El p95 HTTP es 77,82 ms y la huella de la base de contenido de referencia permanece igual.
- La prueba de lectura selecciona cuatro cuentos fixture para los recorridos; el catálogo de prueba contiene 19 cuentos publicados.
- El tiempo de lectura familiar es una aproximación por duración de sesión, acotada a una hora; no es una métrica exacta de tiempo activo.
- Pendientes de aceptación manual: cuentas representativas, impresión A4 y prueba completa desde Android en el celular. El usuario pospuso la prueba del celular hasta disponer de cable.
