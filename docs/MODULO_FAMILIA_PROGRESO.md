# Panel familiar: avance lector

## Alcance implementado

- `GET /api/v1/yo/familia/perfiles-progreso` devuelve cinco habilidades y cuentos concluidos para los perfiles vinculados.
- La consulta exige sesión adulta con rol `FAMILIAR`, perfil activo, relación familiar y consentimiento parental vigente.
- La API actualiza primero la evidencia de progreso pendiente y no devuelve recomendaciones, PIN ni datos de acceso.
- El progreso se lee desde el mismo historial por estudiante utilizado por el panel lector y docente.

## Verificación y pendiente

- `npm run check` pasó el 03/11/2026 y `npm test` pasó 55 pruebas el 03/11. Android también pasó 9 pruebas de `application` y 46 de `data` con el JDK 17 del proyecto; las 8 pruebas de `HttpGestionIamTest` incluyen la consulta de progreso familiar.
- El 03/11/2026, una integración HTTP completa pasó 16 validaciones en la base mod3 recreada para pruebas y servida desde MariaDB aislada en el puerto 3314. Confirmó acceso, perfiles vinculados, cinco habilidades, privacidad, revocación de consentimiento, diagnóstico, lectura, aventura y progreso.
- El 03/11 también se crearon cuentas sintéticas de estudiante y familiar en esa misma copia. demo:verify-expo-accounts confirmó ambos inicios de sesión y que el panel familiar muestra el perfil ficticio vinculado; las sesiones de prueba se revocan al final.
- La suite restaura los perfiles ficticios después de revocar y restablecer su consentimiento. La MariaDB y las API aisladas quedaron detenidas; `bd_lectura` no se usó.
- Falta revisar visualmente el panel en un celular conectado. `adb devices` no había detectado el dispositivo en la sesión anterior.
- El diagnóstico inicial continúa pendiente para uso pedagógico: la copia mod3 de integración contiene preguntas sintéticas R2 para pruebas técnicas, pero aún no hay un banco aprobado para exposición.
