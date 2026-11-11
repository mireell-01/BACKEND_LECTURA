const { connect, database } = require('./interactive-test-config.cjs');

// Módulo 8: habilita el asistente en la plataforma de exposición. La activación por estudiante
// sigue siendo decisión de la familia o la docente desde la app. Con --desactivar lo apaga.
async function main() {
  const enabled = !process.argv.includes('--desactivar');
  const c = await connect();
  try {
    const [[selected]] = await c.query('SELECT DATABASE() AS name');
    if (selected.name !== database) throw Error('Destino SQL inesperado.');
    const [[table]] = await c.query(
      "SELECT COUNT(*) AS total FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='asistente_activacion'",
    );
    if (Number(table.total) !== 1)
      throw Error('Falta la migración 009_asistente_lectura.sql en la base aislada.');
    await c.query("UPDATE admin_feature_flag SET habilitado=? WHERE codigo='ASISTENTE_IA'", [
      enabled,
    ]);
    await c.query(
      "INSERT INTO admin_auditoria(actor_id,actor_tipo,accion,entidad,entidad_id) VALUES (NULL,'SISTEMA',?,'admin_feature_flag','ASISTENTE_IA')",
      [enabled ? 'FLAG_HABILITADO' : 'FLAG_DESHABILITADO'],
    );
    console.log(
      `Asistente ${enabled ? 'habilitado' : 'deshabilitado'} en ${database}. La familia o la docente lo activan por estudiante desde la app.`,
    );
  } finally {
    await c.end();
  }
}
main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
