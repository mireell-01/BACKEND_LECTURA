# Módulo 6: Aventura y gamificación

Actualizado el 03/11/2026.

## Recorrido y reglas implementadas

- `GET /api/v1/aventura/mapa` devuelve los cinco mundos y el estado persistido del estudiante. Las misiones se completan al finalizar todas sus lecturas; el siguiente mundo requiere el umbral de maestría y al menos tres misiones completadas. La ubicación inicial queda fija una vez guardada.
- Al cerrar una lectura se actualizan misión/mundo, puntos y racha en la misma transacción que guarda la finalización.
- Respuestas correctas, aciertos tras pista y subidas de nivel CNEB generan asientos idempotentes; el tope diario no impide guardar la lectura.
- `GET /api/v1/yo/pasaporte` devuelve nivel, lecturas terminadas, puntos, racha, insignias otorgadas y mundos completados.
- Cuando una regla de insignia define `tipo: MUNDO_COMPLETADO` y el código del mundo, la sincronización la otorga solo al cumplir las misiones y maestría requeridas; la inserción es idempotente. No hay definiciones cargadas en la base de exposición, así que esta función todavía no muestra insignias al usuario.
- `GET /api/v1/yo/reto-del-dia` elige una actividad por fecha de Lima, habilidad más débil y edad registrada. `POST /api/v1/yo/reto-del-dia/respuestas` corrige en el servidor y completa el reto solo con respuesta correcta.
- Android consulta mapa, pasaporte y reto con la sesión IAM del estudiante.

## Administración de misiones

La sección «Misiones de aventura» de `/api/v1/biblioteca/admin` permite a editores con MFA crear misiones por mundo y vincular cuentos publicados. Cada cuento debe tener actividades para al menos una habilidad configurada en ese mundo. Un cuento nuevo también puede vincularse a una misión al crear su borrador.

- `GET /api/v1/biblioteca/admin/catalogo-misiones` muestra mundos, cantidad de misiones, misiones y cuentos publicados elegibles.
- `POST /api/v1/biblioteca/admin/misiones` crea una misión; admite opcionalmente una lista de cuentos publicados.
- `POST /api/v1/biblioteca/admin/misiones/:missionId/lecturas` agrega un cuento publicado a la misión sin duplicarlo.

La consulta de solo lectura del 03/11/2026 confirmó cuatro cuentos publicados en la copia de exposición; cada uno incluye actividades para las cinco habilidades. M1 usa tres de ellos en la misión técnica. M2–M5 no tienen misiones ni cuentos vinculados. Reutilizar esas cuatro lecturas para poblar quince misiones haría que la finalización de un cuento completara varias misiones a la vez, así que no sirve para demostrar una progresión diferenciada.

El catálogo base define cinco mundos y el parámetro establece tres misiones completadas para avanzar; no incluye misiones editoriales aprobadas. La copia mod3 de integración tiene una misión sintética con tres cuentos, únicamente para comprobar el recorrido técnico. La herramienta habilita administrarlas, pero el contenido todavía debe seleccionarse y asociarse antes de aceptar el recorrido.

## Pendientes de aceptación

- El catálogo SQL no incluye misión/lectura cargadas para los cinco mundos. Cada mundo necesita al menos tres misiones con cuentos y actividades publicadas que correspondan a sus habilidades.
- Hay una propuesta de 15 misiones, tres por mundo, marcada como borrador en `../../PROPUESTA_MISIONES_AVENTURA_REVISION_PEDAGOGICA.md`; cuentos y objetivos requieren revisión antes de cargarse.
- Hay una [propuesta de cinco insignias de mundo](../../PROPUESTA_INSIGNIAS_AVENTURA_REVISION_PEDAGOGICA.md), marcada como borrador para revisión. La lógica técnica de otorgamiento ya está implementada y probada, pero no hay definiciones cargadas ni insignias activas; el pasaporte muestra únicamente las insignias existentes.
- Diagnóstico ya implementa el inicio y la ubicación. Hay preguntas R2 sintéticas en la copia aislada de integración, pero el banco editorial para exposición sigue pendiente de aprobación.
- ADB no detecta el teléfono, por lo que falta la aceptación visual integrada.

## Verificación registrada

- `npm run check` y `npm test` pasan; las 55 pruebas unitarias del backend están aprobadas.
- `test-library-admin.cjs` pasó en `bd_lectura_mod3_test_20261024`: catálogo, alta con lectura compatible, vínculo idempotente, rechazo de lectura no publicada y rollback. La prueba editorial de `bd_lectura_mod2_test_20261022` también pasó; el entorno de pruebas quedó restaurado.
- El 03/11/2026 pasaron 16 validaciones HTTP integradas en `bd_lectura_mod3_test_20261024`, incluida la misión demo con sus tres lecturas completadas, el pasaporte y el progreso persistido. El fixture elimina asociaciones ajenas a esos tres cuentos y fija su orden antes de recorrerlo.
- `test:adventure:badges` pasó: no otorga por ubicación diagnóstica, otorga tras cumplir las condiciones del mundo y no duplica insignias al repetir la sincronización. La prueba usa una transacción que revierte sus fixtures.
- La integración escolar pasó otras 13 validaciones en la misma instancia aislada. MariaDB y las API se detuvieron después; no se consultó ni modificó `bd_lectura`.
- Android: `:app:assembleDebug` y `:app:lintDebug` terminaron con `BUILD SUCCESSFUL` usando el JDK 17 y el SDK instalados; lint reportó 11 advertencias y ningún error. `:data:testDebugUnitTest` pasó con 46 pruebas.
- No se consultó ni modificó `bd_lectura`.
- APK integrado actual para la exposición: `../../ENTREGA_EXPO_20261103/LectoAventura-expo.apk`; SHA-256 `ca72b095bd025812174b00cf70597b22ab0ddd0bea8f7085b2c90899427d611c`. Usa `127.0.0.1:3000` con el reenvío ADB del iniciador. Los APK de diagnóstico y de Módulo 6 de noviembre 2 son checkpoints anteriores.
