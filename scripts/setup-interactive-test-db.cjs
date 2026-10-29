// Copia exclusivamente la base de pruebas anterior. No usa ni altera bd_lectura.
const { database, source, connect } = require('./interactive-test-config.cjs');
let phase = 'conectar a la copia anterior';
async function main() {
  const c = await connect(source);
  try {
    const [exists] = await c.execute(
      'SELECT SCHEMA_NAME FROM information_schema.SCHEMATA WHERE SCHEMA_NAME=?',
      [database],
    );
    if (!exists.length)
      await c.query(
        `CREATE DATABASE \`${database}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`,
      );
    const [tables] = await c.execute(
      'SELECT TABLE_NAME name,TABLE_TYPE kind FROM information_schema.TABLES WHERE TABLE_SCHEMA=?',
      [source],
    );
    await c.query(`USE \`${database}\``);
    const [[destination]] = await c.query('SELECT DATABASE() AS name');
    if (destination.name !== database) throw Error('Destino de copia no aislado');
    await c.query('SET FOREIGN_KEY_CHECKS=0');
    const rewrite = (sql) => sql.split('`' + source + '`').join('`' + database + '`');
    for (const t of tables.filter((t) => t.kind === 'BASE TABLE')) {
      phase = 'copiar tabla ' + t.name;
      if (exists.length) {
        const [present] = await c.execute(
          'SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA=? AND TABLE_NAME=?',
          [database, t.name],
        );
        if (!present.length)
          throw Object.assign(Error('Copia incompleta'), { code: 'TABLA_AUSENTE' });
        continue; // Una copia existente nunca se sobrescribe.
      }
      const [ddl] = await c.query(`SHOW CREATE TABLE \`${source}\`.\`${t.name}\``);
      await c.query(rewrite(ddl[0]['Create Table']));
      // Omite columnas generadas; preserva identificadores y relaciones de la copia.
      const [cols] = await c.execute(
        "SELECT COLUMN_NAME name FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=? AND TABLE_NAME=? AND EXTRA NOT LIKE '%GENERATED%' ORDER BY ORDINAL_POSITION",
        [source, t.name],
      );
      const names = cols.map((x) => '`' + x.name + '`').join(',');
      await c.query(
        `INSERT INTO \`${database}\`.\`${t.name}\` (${names}) SELECT ${names} FROM \`${source}\`.\`${t.name}\``,
      );
    }
    await c.query('SET FOREIGN_KEY_CHECKS=1');
    const [routines] = await c.execute(
      'SELECT ROUTINE_NAME name,ROUTINE_TYPE kind FROM information_schema.ROUTINES WHERE ROUTINE_SCHEMA=?',
      [source],
    );
    for (const routine of routines) {
      phase = 'copiar rutina ' + routine.name;
      const [present] = await c.execute(
        'SELECT ROUTINE_NAME FROM information_schema.ROUTINES WHERE ROUTINE_SCHEMA=? AND ROUTINE_NAME=?',
        [database, routine.name],
      );
      if (present.length) continue;
      const [ddl] = await c.query(`SHOW CREATE ${routine.kind} \`${source}\`.\`${routine.name}\``);
      await c.query(
        rewrite(ddl[0][routine.kind === 'PROCEDURE' ? 'Create Procedure' : 'Create Function']),
      );
    }
    const [triggers] = await c.execute(
      'SELECT TRIGGER_NAME name FROM information_schema.TRIGGERS WHERE TRIGGER_SCHEMA=?',
      [source],
    );
    for (const t of triggers) {
      phase = 'copiar disparador ' + t.name;
      const [present] = await c.execute(
        'SELECT TRIGGER_NAME FROM information_schema.TRIGGERS WHERE TRIGGER_SCHEMA=? AND TRIGGER_NAME=?',
        [database, t.name],
      );
      if (present.length) continue;
      const [ddl] = await c.query(`SHOW CREATE TRIGGER \`${source}\`.\`${t.name}\``);
      await c.query(rewrite(ddl[0]['SQL Original Statement']));
    }
    // Algunas vistas dependen de otras. Solo crea las que falten y respeta sus dependencias.
    let pending = tables.filter((t) => t.kind === 'VIEW');
    while (pending.length) {
      const retry = [];
      for (const t of pending) {
        phase = 'copiar vista ' + t.name;
        const [present] = await c.execute(
          'SELECT TABLE_NAME FROM information_schema.VIEWS WHERE TABLE_SCHEMA=? AND TABLE_NAME=?',
          [database, t.name],
        );
        if (present.length) continue;
        const [ddl] = await c.query(`SHOW CREATE VIEW \`${source}\`.\`${t.name}\``);
        try {
          await c.query(rewrite(ddl[0]['Create View']));
        } catch (e) {
          if (e.code === 'ER_NO_SUCH_TABLE') retry.push(t);
          else throw e;
        }
      }
      if (retry.length === pending.length)
        throw Object.assign(Error('Dependencia de vista'), { code: 'VISTAS_INCOMPLETAS' });
      pending = retry;
    }
    console.log(
      `Copia aislada preparada: ${database}; ${tables.length} tablas/vistas, ${triggers.length} disparadores, ${routines.length} rutinas. Sin migraciones nuevas.`,
    );
  } finally {
    await c.end();
  }
}
main().catch((e) => {
  console.error(
    `No se completó la copia aislada: ${phase}, código ${e.code || 'ERROR'}. No se eliminó ninguna base.`,
  );
  process.exitCode = 1;
});
