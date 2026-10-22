const mysql = require('mysql2/promise');
const PDFDocument = require('pdfkit');
require('dotenv').config({ quiet: true });

const directTables = [
  'escuela_matricula',
  'escuela_asignacion_destinatario',
  'aventura_progreso_mundo',
  'aventura_progreso_mision',
  'diagnostico_diagnostico',
  'lectura_sesion_lectura',
  'progreso_maestria_habilidad',
  'progreso_historial_maestria',
  'progreso_recomendacion',
  'gamificacion_asiento_puntos',
  'gamificacion_insignia_otorgada',
  'gamificacion_racha',
  'gamificacion_reto_diario',
  'gamificacion_movimiento_moneda',
  'gamificacion_canje',
  'asistente_conversacion',
];
function sanitize(row) {
  return Object.fromEntries(
    Object.entries(row).filter(
      ([key]) =>
        ![
          'docente_id',
          'responsable_principal_id',
          'consentimiento_id',
          'idempotency_key',
          'inicial_finalizado',
        ].includes(key) && !/password|token|pin_hash|secreto/i.test(key),
    ),
  );
}
async function collectData(connection, id) {
  const [[profile]] = await connection.execute(
    'SELECT id,alias,anio_nacimiento,mes_nacimiento,avatar_codigo,estado,creado_en FROM iam_perfil_estudiante WHERE id=?',
    [id],
  );
  if (!profile) throw new Error('Perfil no disponible');
  const data = { generadoEn: new Date().toISOString(), perfil: profile, registros: {} };
  for (const table of directTables) {
    const [rows] = await connection.execute(`SELECT * FROM ${table} WHERE estudiante_id=?`, [id]);
    data.registros[table] = rows.map(sanitize);
  }
  const queries = {
    lectura_respuesta:
      'SELECT r.* FROM lectura_respuesta r JOIN lectura_sesion_lectura s ON s.id=r.sesion_id WHERE s.estudiante_id=?',
    lectura_decision_ruta:
      'SELECT r.* FROM lectura_decision_ruta r JOIN lectura_sesion_lectura s ON s.id=r.sesion_id WHERE s.estudiante_id=?',
    diagnostico_respuesta:
      'SELECT r.* FROM diagnostico_respuesta r JOIN diagnostico_diagnostico d ON d.id=r.diagnostico_id WHERE d.estudiante_id=?',
    asistente_turno:
      'SELECT t.* FROM asistente_turno t JOIN asistente_conversacion c ON c.id=t.conversacion_id WHERE c.estudiante_id=?',
  };
  for (const table of [
    'lectura_intento_respuesta',
    'lectura_uso_pista',
    'lectura_justificacion',
    'lectura_evidencia_seleccionada',
    'lectura_valoracion_rubrica',
  ])
    queries[table] =
      `SELECT t.* FROM ${table} t JOIN lectura_respuesta r ON r.id=t.respuesta_id JOIN lectura_sesion_lectura s ON s.id=r.sesion_id WHERE s.estudiante_id=?`;
  for (const [table, sql] of Object.entries(queries)) {
    const [rows] = await connection.execute(sql, [id]);
    data.registros[table] = rows.map(sanitize);
  }
  return data;
}

function createPdf(data) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      margin: 48,
      info: { Title: 'LectoAventura - Datos del estudiante' },
    });
    const chunks = [];
    doc.on('data', (chunk) => chunks.push(chunk));
    doc.on('error', reject);
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.fillColor('#6843ad').fontSize(22).text('LectoAventura');
    doc.fillColor('#302051').fontSize(16).text('Copia de tus datos personales y de progreso');
    doc.moveDown().fontSize(10).text(`Generada: ${data.generadoEn}`);
    doc.text('El archivo JSON adjunto a esta solicitud conserva los datos originales completos.');
    doc.moveDown().fontSize(14).text('Perfil');
    // Escapar caracteres no representables en Helvetica preserva su código Unicode en el PDF.
    const printable = (value) =>
      JSON.stringify(value, null, 2).replace(
        /[^\x20-\x7E\n\r\t\u00A0-\u00FF]/g,
        (char) => '\\u' + char.charCodeAt(0).toString(16).padStart(4, '0'),
      );
    doc.fontSize(10).text(printable(data.perfil));
    for (const [name, rows] of Object.entries(data.registros)) {
      doc.moveDown().fillColor('#6843ad').fontSize(12).text(name.replaceAll('_', ' '));
      doc
        .fillColor('#302051')
        .fontSize(9)
        .text(rows.length ? printable(rows) : 'Sin registros.');
    }
    doc.end();
  });
}

async function processExports(connection) {
  const [[lock]] = await connection.query(
    "SELECT GET_LOCK('lectura_iam_exportaciones',0) AS adquirido",
  );
  if (Number(lock.adquirido) !== 1) return { completadas: 0, fallidas: 0 };
  let completadas = 0,
    fallidas = 0;
  try {
    await connection.query('DELETE FROM iam_exportacion WHERE vence_en<=UTC_TIMESTAMP(6)');
    const [requests] = await connection.query(
      "SELECT id,estudiante_id FROM iam_solicitud_datos WHERE tipo='EXPORTACION' AND estado='PENDIENTE' ORDER BY creado_en LIMIT 10",
    );
    for (const request of requests) {
      try {
        await connection.beginTransaction();
        const [[current]] = await connection.execute(
          'SELECT estado FROM iam_solicitud_datos WHERE id=? FOR UPDATE',
          [request.id],
        );
        if (current.estado !== 'PENDIENTE') {
          await connection.rollback();
          continue;
        }
        const data = await collectData(connection, request.estudiante_id);
        const json = Buffer.from(JSON.stringify(data, null, 2));
        const pdf = await createPdf(data);
        if (json.length > 10000000 || pdf.length > 10000000)
          throw new Error('Exportación demasiado grande');
        await connection.execute(
          'INSERT INTO iam_exportacion (solicitud_id,json_datos,pdf_datos,vence_en) VALUES (?,?,?,DATE_ADD(UTC_TIMESTAMP(6), INTERVAL 72 HOUR))',
          [request.id, json, pdf],
        );
        await connection.execute(
          "UPDATE iam_solicitud_datos SET estado='COMPLETADA',completada_en=UTC_TIMESTAMP(6),enlace_vence_en=DATE_ADD(UTC_TIMESTAMP(6),INTERVAL 72 HOUR) WHERE id=?",
          [request.id],
        );
        await connection.commit();
        completadas++;
      } catch {
        await connection.rollback();
        fallidas++;
      }
    }
    return { completadas, fallidas };
  } finally {
    await connection.query("SELECT RELEASE_LOCK('lectura_iam_exportaciones')");
  }
}
async function main() {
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
    console.info(await processExports(connection));
  } finally {
    await connection.end();
  }
}
if (require.main === module)
  main().catch(() => {
    console.error('No se pudo procesar la exportación. Revisa conexión y migraciones.');
    process.exitCode = 1;
  });
module.exports = { collectData, createPdf, processExports, sanitize };
