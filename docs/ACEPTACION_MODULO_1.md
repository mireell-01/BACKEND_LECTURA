# Aceptación del módulo 1 — Identidad, consentimiento y acceso

Actualización: 21 de octubre de 2026.

## Estado actual: cuenta independiente de estudiante

El alcance vigente del celular es registro con usuario, contraseña y edad, e ingreso con usuario y contraseña, según el cambio solicitado después de la revisión del 19 de octubre. No solicita correo, nombre, apellido, PIN ni vínculo familiar. La matriz original que sigue se conserva como historial; no describe las pantallas actuales de Android.

- Backend: 13 pruebas unitarias y 26 integradas aprobadas. La prueba del nuevo acceso usa un servidor y una base temporal propios. Se verificaron también bloqueo por cinco fallos concurrentes, acceso después del bloqueo y rechazo de funciones adultas.
- Android: 30 pruebas aprobadas (9 de application y 21 de data); compilación y lint aprobados.
- APK para USB: `../LectoAventura_Modulo_1.apk` desde la carpeta del backend (ubicada en la raíz LECTURA). SHA-256: `f308eeebedafb069e4c1307c4e9925d23144d7defdd9abbb2b5e659bd6cea768`.
- Servidor local iniciado en 3000 y MariaDB en 3306. El script raíz `INICIAR_LECTURA.ps1 -Instalar` ahora apunta a la APK actual y a ese puerto de base de datos.
- Pendiente: recorrido final de registro, ingreso, segundo plano/regreso y cierre en el teléfono. ADB no detectó dispositivos durante esta revisión; no se afirma instalación ni aceptación manual nueva.
- Gmail y recuperación adulta por correo continúan pospuestos. La cuenta independiente no ofrece recuperación de contraseña; no se considera implementada por las pruebas del flujo adulto.

Estado de cierre: validación automatizada aprobada para el alcance actual; aceptación en dispositivo pendiente. No se declara completado todo el alcance original RF-001 a RF-013 ni se inicia el módulo 2.

## Historial hasta el 19 de octubre de 2026

Cambio de alcance solicitado: se habilita temporalmente el [registro directo local](REGISTRO_DIRECTO_LOCAL.md), sin verificación de Gmail para cuentas nuevas. Esto permite probar registro e ingreso sin SMTP; no equivale a aprobar las pruebas de recepción y recuperación por correo.

Validación posterior al cambio: 12 pruebas unitarias y 25 de integración del backend aprobadas; 28 pruebas Android sin errores (incluye resultados vigentes del módulo application y nueva ejecución de data). Compilación Android y lint aprobados; typecheck, ESLint y formato del backend aprobados. La base temporal `bd_lectura_iam_test_3fedffd00cf0` se eliminó al finalizar las pruebas. Backend reiniciado con registro directo habilitado y enlace USB restablecido. APK instalado correctamente en Mi Note 10 Pro (`dcdba4ec`), SHA256 `18dabb7dfa29d51bddaa723f837b88716b0a5388a86be02578faf26f43ff4ff7`. El registro manual desde la interfaz del celular sigue pendiente de aceptación del usuario. Los resultados y hashes anteriores de este documento se conservan como historial.

Estado: batería automatizada aprobada; aceptación funcional pendiente. No autorizado el paso al módulo 2 hasta completar la aceptación de este módulo, según la instrucción del usuario.

## Cobertura de requisitos

Las pruebas HTTP se encuentran en `test/e2e/iam.test.cjs` y crean una base temporal aislada. Las pruebas unitarias están en `test/unit`. Los tests Android están en los módulos `application` y `data`.

| Requisito               | Comprobaciones automatizadas                                                                            | Aceptación pendiente                                                                       |
| ----------------------- | ------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| RF-001 Registro adulto  | Validación, roles no privilegiados, duplicados, hash Argon2id, cuenta pendiente                         | Registro desde el teléfono                                                                 |
| RF-002 Verificar correo | Un solo uso, reenvío uniforme, invalidación del anterior, rechazo de enlaces vencidos                   | Recepción en Gmail y verificación real                                                     |
| RF-003 Autenticación    | Credenciales, identidad, duración declarada, rotación concurrente y rechazo de refresh reutilizado      | Acceso desde el teléfono                                                                   |
| RF-004 Recuperación     | Respuesta uniforme, vencimiento, un solo uso, revocación de sesiones y cambio de contraseña             | Recibir correo y recuperar desde el teléfono                                               |
| RF-005 Consentimiento   | Autorización, consulta propia, revocación y suspensión del acceso                                       | Recorrido del responsable con autorización real                                            |
| RF-006 Perfil mínimo    | Rechazo de datos extra, PIN débil, límite de seis perfiles y aislamiento entre responsables             | Creación desde Android                                                                     |
| RF-007 Acceso infantil  | Aula/matrícula, dispositivo familiar, alias/avatar mínimos, PIN y acceso del estudiante                 | Recorrido en teléfono y persistencia del vínculo cifrado                                   |
| RF-008 Bloqueo del PIN  | Cinco fallos, bloqueo persistido y restablecimiento autorizado                                          | Interacción desde el teléfono                                                              |
| RF-009 Roles            | Experiencia familiar, estudiante sin acceso adulto y rechazo de acceso ajeno                            | Navegación por roles; las pantallas de negocio son de módulos posteriores                  |
| RF-010 Sesiones         | Cierre, inactividad, rechazo de acceso y renovación, límites exactos con reloj fijo                     | Segundo plano, regreso y cierre en dispositivo                                             |
| RF-011 MFA              | Activación, códigos de recuperación de un solo uso, revocación y exigencia para cada rol administrativo | Configuración con autenticador desde Android                                               |
| RF-012 Exportación      | JSON/PDF reales, autorización, firma por formato, vencimiento y limpieza                                | Descarga desde el teléfono                                                                 |
| RF-013 Eliminación      | Suspensión, borrado transaccional y aislamiento respecto a otros perfiles                               | Revisar la experiencia de solicitud con el responsable; no borrar datos reales para probar |

## Ajustes de esta revisión

- Se añadió cobertura integrada para enlaces de verificación y recuperación vencidos.
- Se añadió cobertura de MFA para `EDITOR`, `REVISOR` y `ADMIN_PLATAFORMA`, incluida una sesión previa a la asignación del rol.
- La prueba de inactividad adulta ahora comprueba también el endpoint de renovación usando la cookie de esa sesión.
- `APP_LECTURA/scripts/preparar-compilacion.ps1 -SoloPruebas` ahora incluye aplicación y datos, y fuerza su ejecución. Antes solo probaba aplicación.
- Se detectó un fallo de la prueba de eliminación alrededor de medianoche: `timezone: 'Z'` configura la conversión del cliente mysql2, pero no la zona horaria SQL. Se fijó explícitamente UTC en la conexión de pruebas y en los procesadores de tareas, exportación, eliminación y correo. El backend principal ya configuraba UTC. No se cambió la zona horaria global de MariaDB ni de Windows.
- Las tres ilustraciones del cuento de muestra están integradas y empaquetadas en la APK. No constituyen implementación del siguiente módulo.

## Verificación actual

Backend: 11 pruebas unitarias y 24 integradas aprobadas, cero fallos y cero omitidas. La ejecución integrada posterior a la corrección de zona horaria terminó correctamente, incluida la eliminación transaccional que fallaba. Las 24 pruebas utilizaron una base temporal que el proceso eliminó al finalizar. La compilación TypeScript ya había pasado; esta corrección afecta scripts y preparación de pruebas, no el código TypeScript compilado.

La revisión final de tipos, ESLint y formato terminó correctamente. Se confirmó que no quedaron bases temporales de las pruebas y que el servidor local responde `status=ok`. El procesador IAM fue reiniciado para cargar la corrección de UTC.

Android: compilación y lint correctos. Las tareas de prueba se ejecutaron de nuevo, sin reutilizar su resultado anterior: 27 pruebas, cero fallos, cero errores y cero omitidas.

APK ilustrada: `LectoAventura_IAM.apk`, firma v2 verificada. SHA-256: `14d01c9f6cb156180667c534eb6d57356c5fb30621f6459900a2592706d4b40b`.

La APK ya se instaló antes en el Mi Note 10 Pro y mostró «Conexión disponible». Después se incorporaron las ilustraciones. Esa versión ilustrada todavía requiere inspección en el teléfono: actualmente ADB no detecta dispositivos.

Gmail: host y STARTTLS preparados; sin usuario, contraseña de aplicación ni remitente configurados. El proveedor bloqueó la verificación de identidad del usuario. No se ha demostrado recepción de correos reales. Ver [pasos de Gmail y celular](PRUEBAS_GMAIL_CELULAR.md).

## GitHub y continuación

La carpeta LECTURA contiene dos repositorios separados: `APP_LECTURA` y `BACKEND_LECTURA`. No se hicieron commits ni push. `.env` está excluido de Git. Una búsqueda limitada de patrones de claves privadas/tokens en los archivos de texto versionables no encontró coincidencias; no equivale a una auditoría de seguridad.

Los scripts de arranque y configuración de Gmail de la carpeta raíz están fuera de ambos repositorios. Al preparar la entrega deben incluirse de manera explícita o establecer una estructura de repositorio para la raíz; no asumir que se subirán al publicar uno de los repositorios existentes.

No declarar 100 % ni iniciar módulo 2 con estas dependencias pendientes. Al resolver Gmail y conectar un cable estable, completar los recorridos, actualizar este documento y continuar con el módulo 2 y sus pruebas. Avisar al usuario antes de que publique el avance en GitHub.
