# Módulo 6: Aventura y gamificación

Actualizado el 10/11/2026. Implementado y verificado automáticamente; falta la aceptación del APK integrado en el celular. Véase [la entrega completa](ENTREGA_20261110.md).

## Funciones disponibles

- Mapa personalizado de cinco mundos, misiones y lecturas con estado persistido. Completar un mundo requiere las misiones y el umbral de maestría configurados; el diagnóstico fija la ubicación inicial.
- La finalización de lecturas actualiza progreso, puntos y racha en la misma transacción. Los asientos de puntos y las insignias son idempotentes.
- Pasaporte con nivel, cuentos terminados, puntos, racha, insignias y mundos completados.
- Reto diario con texto completo, pregunta publicada y retroalimentación del servidor. Prioriza una habilidad débil y evita repeticiones recientes; excluye los ítems técnicos heredados y reemplaza un reto pendiente que los contenga.
- La respuesta correcta del diagnóstico inicial no suma puntos. Android distingue ese recorrido del reto diario, que muestra sus puntos y su resultado final.
- Selección de respuestas desde toda la fila, con estados accesibles y bloqueo durante el envío.

## Verificación actual

La base aislada contiene 15 misiones DEMO, tres por cada mundo y con cuentos distintos, más cinco reglas de insignia. El verificador del 10/11 confirma preguntas compatibles con las habilidades de cada mundo. La prueba de insignias confirma que no se otorgan solo por la ubicación diagnóstica, se otorgan al cumplir los criterios y no se duplican.

La integración de lectura pasó 17 verificaciones, y la escolar otras 16, incluida la reparación del reto que apuntaba a una pregunta técnica. El banco corregido conserva los textos y el progreso previo; no obliga a repetir un cuento terminado tras publicar una nueva versión. Android pasó 60 pruebas, ensamblado y lint sin errores (11 advertencias).

El reporte del usuario sobre preguntas ajenas al texto permitió identificar ítems técnicos en el diagnóstico. Se publicaron versiones corregidas con 55 preguntas vinculadas a los cuatro textos y se reasignaron las preguntas pendientes sin modificar respuestas ya enviadas. La posición correcta de las opciones se distribuye entre las alternativas. El estado anterior de 7/15 era un checkpoint histórico y ya no describe el avance informado por el usuario.

## Administración y entrega

El panel /api/v1/biblioteca/admin permite a editores con MFA crear misiones por mundo y asociar cuentos publicados. La validación exige habilidades compatibles. Los endpoints de catálogo, creación y vínculo conservan validación, autorización y vínculo idempotente.

APK local vigente: ../../ENTREGA_EXPO_20261110/LectoAventura-expo.apk. SHA-256: 680b67cd1ddbbaf2438cfa0c5df48e3ea3a49d21674f783c13002411219f8544.

La API de exposición apunta exclusivamente a la copia bd_lectura_mod3_test_20261024 del puerto 3314. El contenido de demostración y las insignias no tienen validación pedagógica externa. Para la exposición queda pendiente comprobar visualmente mapa, pasaporte y recompensa del reto diario en este APK; la revisión para uso real con estudiantes es otra aceptación.
