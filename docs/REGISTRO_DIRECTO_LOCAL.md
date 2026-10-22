# Registro directo para pruebas locales

Por solicitud del usuario, se permite crear cuentas e iniciar sesión sin verificar Gmail durante las pruebas locales.

En `.env`, configurar `IAM_REQUIRE_EMAIL_VERIFICATION=false` y reiniciar el backend. El valor predeterminado es `true`; en `NODE_ENV=production` no se admite desactivarlo.

- Las cuentas nuevas FAMILIAR y DOCENTE se crean como ACTIVA, con contraseña cifrada mediante hash Argon2id.
- No se genera token de verificación ni se encola correo de registro.
- `email_verificado_en` permanece nulo: activar una cuenta de prueba no acredita que su correo haya sido verificado.
- Android indica que ya se puede iniciar sesión. Volver al acceso e introducir el mismo correo y contraseña.
- Se mantienen validaciones, rechazo de duplicados, roles permitidos y protecciones de sesión.
- Las cuentas anteriores pendientes no se modifican automáticamente.
- La recuperación de contraseña sigue dependiendo del correo. Este cambio no habilita SMTP ni completa su aceptación.

Para volver al registro con verificación, cambiar el valor a `true` y reiniciar. Esto se aplica a registros nuevos; las cuentas activas creadas durante pruebas permanecen activas.

Pruebas añadidas: configuración por defecto y rechazo de valores inválidos/producción, registro directo HTTP para ambos roles con login y consulta de identidad, ausencia de tokens/correos y fecha de verificación, duplicados, contraseña incorrecta y rol privilegiado. Android comprueba el mensaje de registro activo.
