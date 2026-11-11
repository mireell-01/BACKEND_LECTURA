# Módulo 5: Escuela y docente

Estado al 03/11/2026: API y app del docente implementadas y verificadas en una base aislada. El alta institucional ya tiene un flujo administrativo con MFA; falta recorrerlo en la exposición con cuentas disponibles y aceptar la interfaz en un celular.

## Recorrido docente

- El adulto entra desde «Acceso docente»; las rutas verifican el rol `DOCENTE`.
- El panel lista instituciones, consentimientos vigentes y aulas del docente.
- El docente crea aulas, matricula perfiles infantiles con PIN y fecha de nacimiento, y consulta habilidades, progreso y respuestas abiertas.
- Puede asignar lecturas publicadas a estudiantes seleccionados, con vencimiento a siete días.
- Al terminar una lectura asignada, el destinatario pasa a `COMPLETADA`.
- El docente valora respuestas abiertas con tres niveles; el puntaje actualiza el progreso lector.
- Las escrituras son transaccionales, limitadas al docente propietario del aula e idempotentes; las operaciones escolares se auditan.

## Alta institucional

La página `/api/v1/administracion/escuela` permite a `ADMIN_PLATAFORMA` con MFA crear una institución y vincular cuentas docentes activas, verificadas y con rol `DOCENTE`. El panel inicia sesión con correo, contraseña y código MFA; mantiene el token solo en memoria, limpia la caché de la página y ofrece cerrar sesión. Cada cambio administrativo se guarda en `admin_auditoria`. La vinculación no concede consentimiento institucional: el docente debe otorgarlo desde su propia sesión antes de abrir un aula.

- `GET /api/v1/administracion/escuela/instituciones`
- `GET /api/v1/administracion/escuela/docentes-disponibles`
- `POST /api/v1/administracion/escuela/instituciones`
- `POST /api/v1/administracion/escuela/instituciones/:institutionId/docentes/:teacherId`

Para preparar la exposición, `npm run demo:seed-expo-admin` crea cuentas sintéticas solo en la base aislada del puerto 3314. Configura y verifica MFA por los endpoints reales antes de asignar `ADMIN_PLATAFORMA`, y deja un docente ficticio disponible para vincular. Las claves quedan localmente en `.diagnostico/credenciales-admin-expo-20261103.local.json`; `npm run demo:admin-code` obtiene el código temporal para iniciar sesión. La preparación comprueba esquema, puerto y datadir y no puede apuntar a `bd_lectura`.

## Verificación registrada

- `npm run test:school:integration` completó 13 validaciones HTTP en `bd_lectura_mod3_test_20261024` el 03/11/2026, con MariaDB aislada en el puerto 3314. Incluye el alta institucional, vinculación idempotente de un docente verificado, exigencia de MFA y auditoría; también cubre diagnóstico previo, aula, matrícula, asignaciones, progreso, cierre de lectura y rúbrica docente.
- La integración usa cuentas y tokens de prueba creados en la base aislada. Verifica las políticas y los contratos HTTP, pero no reemplaza el recorrido de inicio de sesión con las cuentas reales de exposición.
- El 03/11 se creó en mod3 una cuenta ficticia DOCENTE vinculada a una institución de exposición. demo:verify-expo-accounts comprobó su inicio de sesión y contexto institucional; el consentimiento no está preotorgado, para que se acepte desde la app antes de crear el aula.
- `demo:seed-expo-admin` preparó en mod3 la cuenta `ADMIN_PLATAFORMA` y un docente disponible; el MFA quedó habilitado por `/auth/mfa/configurar` y `/auth/mfa/verificar` antes de añadir el rol. `demo:verify-expo-admin` pasó el inicio con TOTP, la lectura de instituciones/docentes y la página del panel. La interfaz muestra correo, contraseña y MFA sin pedir pegar un token. Las claves permanecen en el archivo local de `.diagnostico`.
- Tras esos cambios, `npm run check` pasó y `npm test` pasó 55/55 pruebas el 03/11. `demo:verify-expo-accounts` volvió a pasar estudiante, familiar, perfil vinculado y docente después de añadir el administrador.
- Las pruebas unitarias escolares y de progreso, `npm run check`, `npm run build` y `:app:assembleDebug` están registrados como aprobados. No se añadieron columnas ni se ejecutaron migraciones; la base activa no se modificó.
- La ejecución de pruebas usó solo la base aislada. ADB no detectó el teléfono. Quedan pendientes la aceptación visual de Familia y Escuela en el celular y el recorrido manual del panel administrativo y docente con las cuentas de exposición.
