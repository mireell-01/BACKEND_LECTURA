# Módulo 6: Aventura y gamificación

Actualizado el 05/11/2026.

## Recorrido y reglas implementadas

- `GET /api/v1/aventura/mapa` devuelve los cinco mundos y el estado persistido del estudiante. Las misiones se completan al finalizar todas sus lecturas; el siguiente mundo requiere el umbral de maestría y al menos tres misiones completadas. La ubicación inicial queda fija una vez guardada.
- Al cerrar una lectura se actualizan misión/mundo, puntos y racha en la misma transacción que guarda la finalización.
- Respuestas correctas, aciertos tras pista y subidas de nivel CNEB generan asientos idempotentes; el tope diario no impide guardar la lectura.
- `GET /api/v1/yo/pasaporte` devuelve nivel, lecturas terminadas, puntos, racha, insignias otorgadas y mundos completados.
- Cuando una regla de insignia define `tipo: MUNDO_COMPLETADO` y el código del mundo, la sincronización la otorga solo al cumplir las misiones y maestría requeridas; la inserción es idempotente. La base aislada ahora tiene cinco reglas técnicas etiquetadas como DEMO; no son insignias pedagógicamente aprobadas para uso real.
- `GET /api/v1/yo/reto-del-dia` elige una actividad por fecha de Lima, habilidad más débil y edad registrada. `POST /api/v1/yo/reto-del-dia/respuestas` corrige en el servidor y completa el reto solo con respuesta correcta.
- Android consulta mapa, pasaporte y reto con la sesión IAM del estudiante.

## Administración de misiones

La sección «Misiones de aventura» de `/api/v1/biblioteca/admin` permite a editores con MFA crear misiones por mundo y vincular cuentos publicados. Cada cuento debe tener actividades para al menos una habilidad configurada en ese mundo. Un cuento nuevo también puede vincularse a una misión al crear su borrador.

- `GET /api/v1/biblioteca/admin/catalogo-misiones` muestra mundos, cantidad de misiones, misiones y cuentos publicados elegibles.
- `POST /api/v1/biblioteca/admin/misiones` crea una misión; admite opcionalmente una lista de cuentos publicados.
- `POST /api/v1/biblioteca/admin/misiones/:missionId/lecturas` agrega un cuento publicado a la misión sin duplicarlo.

El 05/11/2026 la base de exposición quedó con 15 cuentos y misiones sintéticos distintos, tres por cada mundo M1–M5; cada misión tiene su propio cuento, al menos una pregunta y habilidades compatibles con su mundo. La verificación confirma cinco reglas de insignia DEMO. El contenido lleva una licencia que indica que es sintético, no validado pedagógicamente y no apto para estudiantes reales.

El catálogo base define cinco mundos y el parámetro establece tres misiones completadas para avanzar; el contenido sintético cargado sirve para demostrar esa progresión, pero no reemplaza las propuestas editoriales pendientes de revisión docente. El fixture base de integración conserva una misión técnica independiente con tres cuentos.

## Pendientes de aceptación

- Para la exposición hay exactamente tres misiones DEMO por mundo en la base aislada. Para uso con estudiantes reales, siguen pendientes la selección y aprobación pedagógica de cuentos, preguntas, misiones y reglas de insignia.
- Hay una propuesta de 15 misiones, tres por mundo, marcada como borrador en `../../PROPUESTA_MISIONES_AVENTURA_REVISION_PEDAGOGICA.md`; cuentos y objetivos requieren revisión antes de cargarse.
- Hay una [propuesta de cinco insignias de mundo](../../PROPUESTA_INSIGNIAS_AVENTURA_REVISION_PEDAGOGICA.md), marcada como borrador para revisión. La lógica técnica de otorgamiento está implementada y probada; las cinco reglas de demo están cargadas únicamente en la base aislada y no autorizan uso real.
- Diagnóstico ya implementa el inicio y la ubicación. Hay preguntas R2 sintéticas en la copia aislada de integración, pero el banco editorial para exposición sigue pendiente de aprobación.
- ADB no detecta el teléfono, por lo que falta la aceptación visual integrada.

## Verificación registrada

- `npm run check` y `npm test` pasan; las 55 pruebas unitarias del backend están aprobadas.
- `test-library-admin.cjs` pasó en `bd_lectura_mod3_test_20261024`: catálogo, alta con lectura compatible, vínculo idempotente, rechazo de lectura no publicada y rollback. La prueba editorial de `bd_lectura_mod2_test_20261022` también pasó; el entorno de pruebas quedó restaurado.
- El 03/11/2026 pasaron 16 validaciones HTTP integradas en `bd_lectura_mod3_test_20261024`, incluida la misión base con sus tres lecturas completadas, el pasaporte y el progreso persistido. El fixture elimina asociaciones ajenas a esos tres cuentos y fija su orden antes de recorrerlo.
- `test:adventure:badges` pasó: no otorga por ubicación diagnóstica, otorga tras cumplir las condiciones del mundo y no duplica insignias al repetir la sincronización. La prueba usa una transacción que revierte sus fixtures.
- La integración escolar pasó otras 13 validaciones en la misma instancia aislada. MariaDB y las API se habían detenido después de esas pruebas; el 04/11 se volvieron a iniciar con el lanzador aislado y continúan disponibles para la aceptación manual.
- El 04/11 pasaron `demo:validate-expo-adventure` (14 historias, balance 2/3/3/3/3 y pistas sin respuesta literal), `demo:seed-expo-adventure` y `demo:verify-expo-adventure`. El sembrador valida base, puerto, datadir y API antes de escribir; la verificación confirma 14 misiones/cuentos y cinco reglas de insignia técnicas DEMO.
- El 05/11 se agregó la tercera misión sintética de M1. `demo:validate-expo-adventure` pasó con 15 historias y balance 3/3/3/3/3; `demo:seed-expo-adventure` confirmó 15 cuentos/misiones, y `demo:verify-expo-adventure` verificó exactamente tres misiones DEMO por mundo, cuentos únicos y compatibilidad de todas las preguntas.
- El 04/11 se repitieron las validaciones con la API aislada encendida: `demo:verify-expo-accounts` confirmó estudiante, familia, progreso vinculado y docente, además del HTTP 409 esperado con `detail` mientras el diagnóstico inicial siga pendiente; `demo:verify-expo-adventure` confirmó el catálogo; `demo:verify-expo-admin` confirmó MFA y permisos; `test:adventure:badges` confirmó otorgamiento e idempotencia con fixtures revertidos.
- El 05/11 `npm run check` pasó con el verificador actualizado. La aceptación visual del APK integrado en el teléfono continúa pendiente y el usuario decidió hacerla después.
- Android: `:app:assembleDebug` y `:app:lintDebug` terminaron con `BUILD SUCCESSFUL` usando el JDK 17 y el SDK instalados; lint reportó 11 advertencias y ningún error. `:data:testDebugUnitTest` pasó con 46 pruebas.
- No se consultó ni modificó `bd_lectura`.
- APK integrado actual para la exposición: `../../ENTREGA_EXPO_20261103/LectoAventura-expo.apk`; SHA-256 `a5545a907fc0ccbaa72b18c2e33d524fc344fc69f6bbd9dc437942c35651cff9`. Usa `127.0.0.1:3000` con el reenvío ADB del iniciador. Los APK de diagnóstico y de Módulo 6 de noviembre 2 son checkpoints anteriores.
- No se consultó ni modificó `bd_lectura`. La aceptación visual en un celular sigue pendiente porque `adb devices -l` no enumera el dispositivo.
