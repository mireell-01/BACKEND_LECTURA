# Módulo 3: resultados y aceptación en celular

Fecha: 26/10/2026. Se trabajó sobre los avances existentes de los tres repositorios. El módulo queda preparado para aceptación en Mi Note 10 Pro; la prueba manual NO se declara completada.

Referencias: [alcance vigente](ALCANCE_VIGENTE_LECTOAVENTURA.md), [archivos modificados](ARCHIVOS_MODIFICADOS.md), [ruta SQL única](https://github.com/mireell-01/BD_LECTURA_PUBLICACION_LIMPIA/blob/main/INSTALACION_SQL_VIGENTE.md). El original `REQUERIMIENTOS .docx` se conserva sin cambios.

## Cambios y conservación

- Los nuevos borradores se segmentan en oraciones españolas, conservando párrafos, signos, abreviaturas comunes y orden. Las versiones publicadas y sus IDs no se resegmentan.
- Autoría y respuesta validan que anclajes y evidencias pertenezcan al cuento y al fragmento visible. El apoyo contextual se guarda en el JSON privado existente: no se agregaron tablas ni migraciones.
- P1 orienta al párrafo; P2 y P3 muestran y resaltan el párrafo visible, sin marcar la oración correcta. La explicación modelada aparece al cuarto error. Para actividades antiguas posteriores a la lectura sin párrafo de apoyo, se conserva un respaldo compatible con el texto ya visible.
- Autoría rechaza pistas que contienen literalmente la opción correcta o la justificación correcta R1. Se revisaron las pistas de los cuatro cuentos publicados en la base aislada: remiten al título, acciones y texto sin nombrar las opciones correctas. El filtro literal no reemplaza la revisión pedagógica de futuras pistas ni detecta todas las revelaciones por paráfrasis.
- Lectura comparte la renovación segura de identidad, espera renovaciones concurrentes y reenvía una respuesta tras 401 con la misma clave idempotente. Puede recuperar una sesión persistida al crear de nuevo los repositorios.
- Se conserva el ordenamiento textual, el acceso por usuario y contraseña, avatar opcional, Biblioteca, cargador y cinco mundos. No se desarrollaron módulos posteriores.
- `migrate.cjs`, `instalar.py`, `verificar.py` y las pruebas de lectura requieren destinos aislados explícitos o fijados de forma segura, con comprobación del nombre real. Los procedimientos dejan de usar la base activa como destino implícito.

Permanece pendiente de decisión el registro infantil sin consentimiento o vinculación de un adulto responsable. No se cambió ese flujo.

## Entorno y resultados ejecutados

MariaDB 10.4.32 de XAMPP. API de pruebas: `http://127.0.0.1:3018/api/v1`. Base funcional: `bd_lectura_mod3_test_20261024`. Antes de las escrituras se comprobó `SELECT DATABASE()` y que la API anunciara ese mismo destino en modo de prueba.

| Comprobación                                         | Resultado                                                                                                                                                                           |
| ---------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| NestJS: compilación, typecheck y lint                | Aprobados                                                                                                                                                                           |
| Backend: `node --test test/unit/*.test.cjs`          | 39/39 aprobadas                                                                                                                                                                     |
| `test-interactive-api.cjs`                           | 9 grupos aprobados: cuatro cuentos, ocho actividades por cuento, R1/R2/R3, autorización, orden, pistas, idempotencia y reflexión                                                    |
| RF-040: respuestas nuevas                            | 35 peticiones nuevas medidas; p95 = 236,96 ms, menor de 300 ms en este escenario local. Excluye reintentos idempotentes. No es una medición de red móvil ni de carga de producción. |
| `test-interactive-authoring.cjs`                     | 5 grupos aprobados: segmentación real, anclaje dentro del párrafo, evidencia visible, pistas/contexto recuperables, permisos y publicación inmutable                                |
| `test-reading-session.cjs`                           | Aprobado: acceso, token vencido, renovación con rotación, recuperación de la misma lectura y revocación al salir                                                                    |
| Biblioteca: `test-library-api.cjs` sobre API aislada | 13 comprobaciones aprobadas: catálogo, filtros, imágenes, privacidad, permisos y cinco mundos                                                                                       |
| Android, JDK 17.0.20.1, Gradle 8.13                  | APK debug generada; firma verificada con apksigner                                                                                                                                  |
| Android `:data:testDebugUnitTest`                    | 42/42 aprobadas: 10 lectura, 27 IAM, 3 Biblioteca y 2 límites de lectura HTTP                                                                                                       |
| Android `:application:test`                          | 9/9 aprobadas de identidad                                                                                                                                                          |
| Android `:domain:test`                               | Sin casos de prueba en este módulo; no se contabiliza como prueba aprobada                                                                                                          |
| Android lint app/presentation                        | Sin errores; ejecución final BUILD SUCCESSFUL (4 min 51 s). App: 8 advertencias de target/dependencias/recursos; presentation: ninguna.                                             |
| Instalación SQL nueva                                | Base `bd_lectura_test_instalacion_mod3_20261026`: etapas 01–04 y migraciones 001–008 aplicadas correctamente; segunda ejecución omite las ocho ya registradas                       |
| Guardas de destino                                   | Rechazaron `bd_lectura` antes de conectar/escribir. `verificar.py` también rechaza la ausencia de `--database`.                                                                     |
| Conservación de bases                                | Las huellas de esquema y contenido de `bd_lectura` y `bd_lectura_mod2_test_20261022` coinciden antes y después                                                                      |
| Git nativo                                           | Sin errores de RTK; `diff --check` sin errores de espacios. Advertencias de conversión LF/CRLF sin normalización masiva.                                                            |
| Mi Note 10 Pro                                       | PENDIENTE de ejecución y confirmación del usuario                                                                                                                                   |

La suite general e2e histórica y el verificador SQL histórico de gamificación/consentimiento no se ejecutaron: no forman parte de la certificación actual. La compatibilidad de módulos 1 y 2 se apoya en los casos indicados, no equivale a una aceptación manual completa de toda la aplicación.

Las ocho advertencias de lint están en configuración y recursos existentes no editados en esta entrega: OldTargetApi, GradleDependency, tres NewerVersionAvailable, ObsoleteSdkInt y dos UnusedResources. No se actualizaron dependencias ni se borraron recursos como parte del cierre de lectura. Los reportes locales están en `APP_LECTURA/app/build/reports/lint-results-debug.html` y `APP_LECTURA/presentation/build/reports/lint-results-debug.html`.

Los primeros intentos Android detectaron restricciones de escritura en cachés del usuario y una invocación PowerShell mal interpretada. La ejecución final usa caché dentro del espacio de trabajo y compilador Kotlin en proceso. La recuperación persistida se verificó después de recompilar la corrección, con las diez pruebas de lectura aprobadas.

## Trazabilidad RF-038 a RF-047

| RF               | Estado implementado y evidencia                                                                                                            | Aceptación manual pendiente                                                     |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------- |
| 038 Predicción   | Portada/título antes del texto; predicción guardada. Flujo integrado y repositorio Android.                                                | Confirmar orden visual y teclado.                                               |
| 039 Anclajes     | Oraciones estables, corte de texto en anclaje, prohibición de saltar actividades. Caso nuevo con dos oraciones en un párrafo.              | Leer hasta la pregunta y comprobar que no se muestra texto posterior.           |
| 040 Selección    | Simple/múltiple, claves privadas, corrección del servidor y p95 local aprobado.                                                            | Selección precisa, respuesta y retroalimentación visibles.                      |
| 041 Escritura    | Máximo 500 caracteres, filtro básico, persistencia pendiente de revisión. No se inventa valoración docente.                                | Teclado, límite, envío y mensaje de revisión pendiente.                         |
| 042 Ordenamiento | Secuencias textuales existentes; validación del orden. Se conserva arrastre y alternativa por botones.                                     | Probar ambas interacciones táctiles. No exige imágenes.                         |
| 043 Evidencia    | Selección por ID de oración visible; al menos una válida y como máximo una ajena. Rechazo de oración futura comprobado.                    | Tocar oraciones contiguas y verificar selección exacta.                         |
| 044 Defensa      | Justificación requerida: opciones para R1, escritura para R2/R3; pruebas integradas de ambos caminos.                                      | Probar un cuento por rango disponible.                                          |
| 045 Pistas       | P1/P2/P3, apoyo contextual recortado al anclaje, recuperación de la pista, explicación al cuarto error.                                    | Legibilidad, resaltado y comprensión de las orientaciones.                      |
| 046 Progreso     | Avance confirmado persistente, concurrencia e idempotencia probadas; renovación real en API y recuperación de almacén simulado en Android. | Cerrar proceso, reabrir, interrumpir conexión y reintentar sin duplicar avance. |
| 047 Reflexión    | Predicción recuperada, reflexión obligatoria y cierre/resumen persistentes.                                                                | Comparar predicción, finalizar y reabrir el resumen.                            |

Se conserva el último envío confirmado. No se promete guardar borradores no enviados ni lectura offline completa. La prueba de almacén simulado verifica el contrato de recuperación; la persistencia real con Keystore y cierre del proceso se confirma en el dispositivo.

## APK

`LectoAventura-modulo3-debug.apk` (entrega binaria conservada localmente), 25.001.748 bytes. Paquete `com.lectoaventura.app`, versión `0.1.0`, Android mínimo 8/API 26, target 36. Configurada para el backend aislado mediante USB; no utiliza una URL de producción.

SHA-256:

```text
5816F1EE9AB16FBBEB555EAE0E41962C32979F53C8BA2D86DF7235A6F4385A0A
```

Se reutilizó el certificado debug local existente. `adb install -r` conserva datos cuando la firma de la instalación previa coincide. Si aparece un conflicto de firma, detenerse y conservar la instalación; no desinstalar ni borrar datos.

## Pasos para Mi Note 10 Pro

1. Iniciar MariaDB en XAMPP. No ejecutar instalación SQL, migraciones ni seed para esta prueba: la base aislada ya está preparada.
2. Si la API de pruebas no está activa, desde `BACKEND_LECTURA` ejecutar `node scripts/start-interactive-test.cjs`. Debe indicar `Destino SQL verificado: bd_lectura_mod3_test_20261024`. Mantenerla abierta. Si el puerto 3018 está ocupado, comprobar el servicio; no terminar procesos ajenos.
3. Desde esa misma carpeta, verificar la API antes de iniciar sesión:

```powershell
$env:RTK_DISABLED='1'
node -e "require('./scripts/interactive-test-config.cjs').verifyApi().catch(e=>{console.error(e.message);process.exitCode=1})"
```

4. Conectar el teléfono por USB, habilitar depuración USB y autorizar este computador. Desde `C:\ruta\LECTURA`:

```powershell
$adb = "$env:LOCALAPPDATA\Android\Sdk\platform-tools\adb.exe"
& $adb devices
& $adb reverse tcp:3018 tcp:3018
& $adb install -r .\ENTREGA_MODULO3_20261026\LectoAventura-modulo3-debug.apk
```

Si hay más de un dispositivo, usar `-s SERIAL` en los comandos. El teléfono debe figurar como `device`. Mantener cable, backend y MariaDB durante la prueba. Reconectar `adb reverse` tras una desconexión USB.

5. Entrar con una cuenta de estudiante de la base aislada. No reutilizar credenciales reales para los ensayos. Un token de otra base puede exigir iniciar sesión nuevamente; no borrar los datos de la aplicación.
6. Comprobar Biblioteca y los cinco mundos. Abrir un cuento, escribir predicción y completar actividades. En una pregunta cerrada responder mal sucesivamente: P1 orienta; P2/P3 muestran párrafo; el cuarto error ofrece explicación. Comprobar que no se marca automáticamente la opción o evidencia correcta.
7. Probar selección simple/múltiple, evidencia, orden textual con arrastre y botones, escritura y defensa. Salir después de un envío confirmado y reabrir el mismo cuento. Luego cerrar la aplicación desde recientes y volver a abrirla. Debe recuperar avance e identidad.
8. Interrumpir temporalmente el backend de pruebas o el reenvío USB antes de un envío, reactivarlo y usar Reintentar. La respuesta debe guardarse una sola vez. No borrar ni restaurar bases. Para probar expiración real, dejar vencer el access token conservando una sesión renovable y volver a enviar; el repositorio debe renovarlo.
9. Finalizar con reflexión, comparar la predicción y reabrir el resumen. Confirmar que Inicio, Mundos y Biblioteca siguen disponibles. No esperar gamificación avanzada, perfil lector calculado o valoración docente en esta entrega.
10. Comunicar cuento, rango, paso, resultado y cualquier captura del problema. Hasta esa confirmación, la aceptación manual y el cierre definitivo permanecen pendientes.

Para verificar anclajes precisos nuevos, el cargador permite crear un borrador de prueba con dos oraciones en el mismo párrafo y publicar siguiendo el flujo editorial existente. Las versiones antiguas conservan su segmentación original; no se deben editar para hacerlas pasar por contenido nuevo. La prueba automatizada de autoría ya comprobó este caso y archivó únicamente el cuento nuevo creado por esa prueba, conservando sus datos.

## Resguardo y límites

Antes de editar se creó `RESGUARDO_MODULO3_20261026_124459.zip` con los archivos versionados y no ignorados existentes, incluidos los avances locales sin commit. No es un volcado de datos ni incluye secretos ignorados. Todos sus archivos iniciales siguen presentes; los cambios de esta entrega se enumeran por comparación en el manifiesto.

No hubo commits, push, restauraciones ni eliminación de avances. La base activa solo recibió consultas de lectura para comprobar conservación. Se mantuvieron MariaDB, el acceso aprobado, los cinco mundos y las versiones históricas. El cierre definitivo depende de la aceptación manual, no de implementar revisión docente, perfil lector, gamificación, voz o historias ramificadas.

> Copia documental para GitHub del 29/10/2026. Se adaptaron enlaces y referencias locales; los identificadores del dispositivo y de la cuenta de prueba se omitieron. Los resultados y pendientes describen la fecha original de cada informe. APK, credenciales, datos y archivos de almacenamiento se conservan fuera de Git.
