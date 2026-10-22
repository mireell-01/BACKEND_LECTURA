const mysql = require('mysql2/promise');
require('dotenv').config({ quiet: true });

async function processErasures(connection, { retainAggregates = true } = {}) {
  const [[lock]] = await connection.query(
    "SELECT GET_LOCK('lectura_iam_eliminaciones',0) AS adquirido",
  );
  if (Number(lock.adquirido) !== 1) return { completadas: 0, fallidas: 0 };
  let completadas = 0,
    fallidas = 0;
  try {
    const [requests] = await connection.query(
      "SELECT id,estudiante_id FROM iam_solicitud_datos WHERE tipo='ELIMINACION' AND estado='PENDIENTE' ORDER BY creado_en LIMIT 10",
    );
    for (const request of requests) {
      const id = request.estudiante_id;
      try {
        await connection.beginTransaction();
        const [[current]] = await connection.execute(
          'SELECT estado FROM iam_solicitud_datos WHERE id=? FOR UPDATE',
          [request.id],
        );
        if (!current || current.estado !== 'PENDIENTE') {
          await connection.rollback();
          continue;
        }
        const [[profile]] = await connection.execute(
          'SELECT estado FROM iam_perfil_estudiante WHERE id=? FOR UPDATE',
          [id],
        );
        if (!profile || profile.estado !== 'PENDIENTE_ELIMINACION')
          throw new Error('Estado no apto para eliminación');
        await connection.execute(
          "UPDATE iam_solicitud_datos SET estado='EN_PROCESO' WHERE id=? AND estado='PENDIENTE'",
          [request.id],
        );
        if (retainAggregates)
          await connection.execute(
            'INSERT INTO iam_estadistica_anonima (habilidad,perfiles,suma_valores) SELECT habilidad,1,valor FROM progreso_maestria_habilidad WHERE estudiante_id=? ON DUPLICATE KEY UPDATE perfiles=perfiles+1,suma_valores=suma_valores+VALUES(suma_valores)',
            [id],
          );
        // El registro de auditoría conserva acción y fecha, sin enlace al menor ni metadatos personales.
        await connection.execute(
          "UPDATE admin_auditoria SET actor_id=NULL,entidad_id=NULL,metadatos=NULL,request_id=NULL WHERE (actor_tipo='ESTUDIANTE' AND actor_id=?) OR entidad_id=?",
          [id, id],
        );
        await connection.execute('DELETE FROM admin_outbox_evento WHERE agregado_id=?', [id]);
        await connection.execute(
          'DELETE e FROM iam_exportacion e JOIN iam_solicitud_datos s ON s.id=e.solicitud_id WHERE s.estudiante_id=?',
          [id],
        );
        for (const table of [
          'lectura_intento_respuesta',
          'lectura_uso_pista',
          'lectura_justificacion',
          'lectura_evidencia_seleccionada',
          'lectura_valoracion_rubrica',
        ])
          await connection.execute(
            `DELETE t FROM ${table} t JOIN lectura_respuesta r ON r.id=t.respuesta_id JOIN lectura_sesion_lectura s ON s.id=r.sesion_id WHERE s.estudiante_id=?`,
            [id],
          );
        for (const table of ['lectura_respuesta', 'lectura_decision_ruta'])
          await connection.execute(
            `DELETE r FROM ${table} r JOIN lectura_sesion_lectura s ON s.id=r.sesion_id WHERE s.estudiante_id=?`,
            [id],
          );
        for (const table of ['diagnostico_respuesta', 'diagnostico_item_asignado'])
          await connection.execute(
            `DELETE r FROM ${table} r JOIN diagnostico_diagnostico d ON d.id=r.diagnostico_id WHERE d.estudiante_id=?`,
            [id],
          );
        await connection.execute(
          'DELETE t FROM asistente_turno t JOIN asistente_conversacion c ON c.id=t.conversacion_id WHERE c.estudiante_id=?',
          [id],
        );
        const tables = [
          'gamificacion_canje',
          'gamificacion_movimiento_moneda',
          'gamificacion_asiento_puntos',
          'gamificacion_insignia_otorgada',
          'progreso_historial_maestria',
          'progreso_maestria_habilidad',
          'progreso_recomendacion',
          'gamificacion_racha',
          'gamificacion_reto_diario',
          'aventura_progreso_mundo',
          'aventura_progreso_mision',
          'lectura_sesion_lectura',
          'diagnostico_diagnostico',
          'asistente_conversacion',
          'escuela_asignacion_destinatario',
          'escuela_matricula',
          'escuela_invitacion_familiar',
          'iam_vinculo_responsable',
          'iam_refresh_token',
        ];
        for (const table of tables)
          await connection.execute(`DELETE FROM ${table} WHERE estudiante_id=?`, [id]);
        await connection.execute(
          "UPDATE iam_solicitud_datos SET estado=CASE WHEN tipo='ELIMINACION' THEN 'COMPLETADA' ELSE 'RECHAZADA' END,completada_en=UTC_TIMESTAMP(6),estudiante_id=NULL,archivo_uri=NULL,enlace_vence_en=NULL WHERE estudiante_id=?",
          [id],
        );
        await connection.execute('DELETE FROM iam_perfil_estudiante WHERE id=?', [id]);
        await connection.commit();
        completadas++;
      } catch {
        await connection.rollback();
        fallidas++;
      }
    }
    return { completadas, fallidas };
  } finally {
    await connection.query("SELECT RELEASE_LOCK('lectura_iam_eliminaciones')");
  }
}
async function main() {
  if (process.env.IAM_ERASURE_ENABLED !== 'true')
    throw new Error('Configura IAM_ERASURE_ENABLED=true para procesar solicitudes de eliminación');
  const connection = await mysql.createConnection({
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT || 3306),
    database: process.env.DB_NAME || 'bd_lectura',
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    timezone: 'Z',
  });
  try {
    await connection.query("SET time_zone = '+00:00'");
    console.info(
      await processErasures(connection, {
        retainAggregates: process.env.IAM_RETAIN_AGGREGATES !== 'false',
      }),
    );
  } finally {
    await connection.end();
  }
}
if (require.main === module)
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
module.exports = { processErasures };
