# Módulo 2: Biblioteca de Lecturas

La API pública de lectura usa `GET /api/v1/biblioteca` con filtros opcionales `edad` (6–12), `dificultad` (1–5), `tema`, `tipo` y `habilidad`. Cada cuento listado está publicado; su texto segmentado e imágenes accesibles se consultan en `GET /api/v1/biblioteca/:versionId`. Los recursos gráficos se sirven únicamente para versiones publicadas.

Las franjas actuales son R1 (6–7), R2 (8–9) y R3 (10–12). Son bandas pedagógicas del catálogo y no almacenan ni revelan la fecha de nacimiento del estudiante. Las respuestas y claves de futuras actividades no se incluyen en estos endpoints.

El cargador local está en `GET /api/v1/biblioteca/admin`. Requiere sesión de adulto con MFA y rol EDITOR para guardar borradores y enviarlos a revisión; la publicación requiere REVISOR con MFA diferente del autor. Puede vincular una historia a una misión existente con `aventura_mision_lectura`; si no se elige misión, queda disponible solo en Biblioteca. Las imágenes se convierten en el navegador a WebP y el backend valida tipo, texto alternativo y límite de 200 KB. Los archivos cargados se guardan en `storage/library/`, carpeta ignorada por Git.

La migración `008_biblioteca_catalogo.sql` solo añade `autor_credito`, `contenido_recurso.uso` e índice de catálogo. El archivo se preparó en los repositorios de scripts y backend. En esta implementación se ejecutó solo en `bd_lectura_mod2_test_20261022`; no aplicar a la base activa sin una autorización posterior y respaldo.

Las ilustraciones de `assets/library-demo` y los tres cuentos son recursos originales generados para pruebas. La licencia de muestra en la base aislada indica que requieren aprobación editorial; hay que sustituirla por la licencia real antes de usarlos en producción.

Para entrar a la APK de prueba desde el celular, `npm run test:library:phone-demo` crea una sola cuenta infantil ficticia de 8 años, con un adulto ficticio y consentimiento de prueba, en la base aislada. El comando muestra una contraseña aleatoria una vez; no la guarda en el repositorio ni cambia la base activa.

Para comprobar el backend integrado, inicia NestJS con una base aislada y define `LIBRARY_API_BASE_URL` si no usas `http://127.0.0.1:3017/api/v1`; ejecuta `npm run test:library:integration` y `npm run test:library:admin`. La segunda prueba crea cuentas ficticias, tokens temporales MFA y una versión de prueba en la base aislada; archiva esa versión al finalizar.

## Verificación registrada

- El 03/11/2026 pasaron 12 validaciones de la API pública de biblioteca y la suite editorial en una base mod2 aislada. La administración de misiones también pasó en mod3: catálogo de cinco mundos, vinculación compatible e idempotente, rechazo de cuentos no publicados y rollback.
- La prueba editorial de mod2 omite el escenario de misiones porque esa copia no tiene cuentos con actividades. El destino mod3 sí incluye los cuentos sintéticos necesarios.
- Las pruebas se ejecutaron contra MariaDB aislada en el puerto 3314. API y base quedaron detenidas; no se accedió a `bd_lectura`.
