# Módulo 4: perfil lector y progreso

01/11/2026. Implementación de RF-052–055 sobre las respuestas existentes; validación funcional automatizada aprobada. APK instalada en Mi Note 10 Pro sin borrar datos. El usuario confirmó el 01/11 que las cinco habilidades y sus cuentos terminados aparecen correctamente.

## Contratos

- `GET /api/v1/yo/perfil-lector`: requiere token de estudiante. Devuelve exactamente cinco habilidades, resumen de cuentos finalizados, actividades valoradas, respuestas pendientes y recomendaciones.
- `GET /api/v1/yo/recomendaciones`: misma autorización; devuelve de una a tres lecturas cuando existe contenido publicado compatible con la edad. Si no lo hay, devuelve una lista vacía explícita, nunca una lectura inventada.

No recibe identificadores de otro estudiante ni expone claves de respuesta. El docente y el familiar usarán sus propias consultas autorizadas al integrar sus módulos.

## Reglas y persistencia

- RN-07: EMA con alfa 0,3 y ponderación `0,8 + 0,1 × dificultad`, acotada a 0–100 y redondeada a dos decimales. El historial sin diagnóstico parte de cero.
- Un ítem cerrado aporta una sola evidencia: al acertar o al cuarto error. Los tres errores intermedios no se cuentan como tres ítems distintos. Una respuesta abierta no aporta maestría hasta su valoración docente.
- RN-08: menos de cinco ítems muestra «Aún descubriendo». Desde cinco se aplican C <40, B <65, A <85 y AD ≥85. Se marca refuerzo únicamente con valor <40 y al menos cinco ítems.
- La transacción que guarda la respuesta guarda también el avance y su historial. `evento_origen` usa el identificador de respuesta, con unicidad en la base. El bloqueo por estudiante serializa envíos desde distintos dispositivos.
- Al consultar el perfil o responder, se incorporan las respuestas históricas elegibles aún no contabilizadas, en orden cronológico, sin modificar esas respuestas. Las consultas del perfil materializan este estado derivado y las recomendaciones; son idempotentes para la misma evidencia.
- RN-20: asignación docente vigente en primer lugar, lectura para la habilidad más débil y lectura de la misión en curso, sin repetir versiones. Solo contenido publicado para el rango de edad. La correspondencia inicial entre nivel y dificultad es C→1, B→2, A→3, AD→4; se elige la dificultad disponible más cercana. Esta correspondencia queda explícita para revisión pedagógica posterior.
- Se reutilizan `progreso_maestria_habilidad`, `progreso_historial_maestria` y `progreso_recomendacion`; no se añadieron migraciones.

## Android

«Mi perfil» presenta las cinco barras, niveles, refuerzo, estadísticas y recomendaciones que abren el cuento. El estado se renueva al entrar y al volver de una lectura; también permite actualización manual. Comparte la sesión y renovación de IAM. La interfaz descarta resultados de solicitudes anteriores al cambiar de cuenta y comprueba el propietario antes de mostrar el estado.

## Evidencia

- Backend: 43 pruebas unitarias aprobadas, incluyendo cuatro nuevas de reglas y límites de maestría.
- TypeScript, ESLint y Prettier aprobados; tras optimizar el acceso SQL se recompiló y se verificó el formato del archivo modificado.
- Android: 55 pruebas, cero errores, fallos u omisiones. Ensamblado y lint aprobados; `BUILD SUCCESSFUL in 10m 21s`, 146 tareas (58 ejecutadas y 88 actualizadas).
- `scripts/test-interactive-api.cjs`: 13 grupos integrados aprobados en `bd_lectura_mod3_test_20261024`, incluyendo recorrido completo de cuatro cuentos, doble envío concurrente, cuentas separadas, cálculo independiente de EMA, respuestas abiertas, reversión transaccional e incorporación histórica exactamente una vez.
- Rendimiento final observado: 35 envíos nuevos, p95 local 66,23 ms. Un ensayo previo obtuvo 356,98 ms y falló el límite de 300 ms; se redujeron consultas al registrar la maestría y se repitió el recorrido. Es evidencia de este escenario local, no una garantía sobre redes móviles.
- La huella de las tablas y contenido de `bd_lectura` coincidió antes y después; la copia aislada del módulo 2 también se conservó.
- No se enviaron correos ni se cambiaron cuentas existentes. Los perfiles creados por integración son ficticios y pertenecen exclusivamente a la base de pruebas.

Pendiente de integración con los siguientes módulos: valoración docente real, diagnóstico inicial, estados de misión y asignaciones gestionados desde sus pantallas. Las consultas de progreso ya admiten esos registros cuando existan. No se declaran terminados esos otros módulos.
