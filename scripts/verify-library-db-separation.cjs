const mysql = require('mysql2/promise');
require('dotenv').config({ quiet: true });
const testDb = 'bd_lectura_mod2_test_20261022';
async function inspect(database) {
  const c = await mysql.createConnection({
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database,
    timezone: 'Z',
  });
  try {
    const [tables] = await c.execute(
      'SELECT table_type,COUNT(*) total FROM information_schema.tables WHERE table_schema=? GROUP BY table_type',
      [database],
    );
    const [columns] = await c.execute(
      "SELECT table_name,column_name FROM information_schema.columns WHERE table_schema=? AND ((table_name='contenido_version_lectura' AND column_name='autor_credito') OR (table_name='contenido_recurso' AND column_name='uso'))",
      [database],
    );
    const [migrations] = await c
      .execute(
        "SELECT nombre FROM backend_migrations WHERE nombre REGEXP '^(00[1-8])_' ORDER BY nombre",
      )
      .catch(() => [[]]);
    const [counts] = await c.execute(
      "SELECT (SELECT COUNT(*) FROM aventura_mundo) worlds,(SELECT COUNT(*) FROM contenido_lectura) readings,(SELECT COUNT(*) FROM contenido_version_lectura WHERE estado='PUBLICADO') published",
    );
    return {
      tables: tables.reduce((o, r) => ((o[r.table_type] = r.total), o), {}),
      addedColumns: columns.length,
      migrations: migrations.map((r) => r.nombre),
      ...counts[0],
    };
  } finally {
    await c.end();
  }
}
async function main() {
  const active = process.env.DB_NAME || 'bd_lectura';
  if (active === testDb)
    throw Error('DB_NAME apunta a la base aislada; no se validó la separación.');
  const a = await inspect(active),
    t = await inspect(testDb);
  if (a.addedColumns !== 0) throw Error('La base activa contiene columnas de la migración 008.');
  if (t.addedColumns !== 2 || t.published !== 4)
    throw Error('La base aislada no contiene los cambios y cuentos de prueba esperados.');
  console.log(
    `Activa ${active}: tablas=${a.tables['BASE TABLE'] || 0}, vistas=${a.tables.VIEW || 0}, mundos=${a.worlds}, lecturas=${a.readings}, publicados=${a.published}, 008=${a.addedColumns ? 'presente' : 'no aplicada'}`,
  );
  console.log(
    `Aislada ${testDb}: tablas=${t.tables['BASE TABLE'] || 0}, vistas=${t.tables.VIEW || 0}, mundos=${t.worlds}, lecturas=${t.readings}, publicados=${t.published}, migraciones=${t.migrations.join(',')}`,
  );
}
main().catch((e) => {
  console.error(`Verificación de separación fallida: ${e.message}`);
  process.exitCode = 1;
});
