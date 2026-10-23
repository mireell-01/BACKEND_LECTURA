const fs = require('node:fs');
const path = require('node:path');
const mysql = require('mysql2/promise');
require('dotenv').config({ quiet: true });

const dbName = 'bd_lectura_mod2_test_20261022';
if (
  (process.env.DB_NAME || 'bd_lectura') === dbName ||
  !/^bd_lectura_mod2_test_\d{8}$/.test(dbName)
)
  throw new Error('Destino de prueba no seguro.');
const root = path.resolve(__dirname, '../../BD_LECTURA_PUBLICACION_LIMPIA');
async function runScript(connection, file) {
  let sql = fs
    .readFileSync(path.join(root, file), 'utf8')
    .replace(
      /CREATE DATABASE IF NOT EXISTS bd_lectura\b/gi,
      `CREATE DATABASE IF NOT EXISTS ${dbName}`,
    )
    .replace(/^USE\s+bd_lectura\s*;/im, `USE ${dbName};`);
  let delimiter = ';',
    pending = '';
  for (const line of sql.split(/\r?\n/)) {
    const change = line.trim().match(/^DELIMITER\s+(\S+)$/i);
    if (change) {
      if (pending.trim()) throw new Error('Delimitador inesperado');
      delimiter = change[1];
      continue;
    }
    pending += line + '\n';
    if (pending.trimEnd().endsWith(delimiter)) {
      const statement = pending.trimEnd().slice(0, -delimiter.length).trim();
      if (statement) await connection.query(statement);
      pending = '';
    }
  }
  if (pending.trim()) throw new Error(`SQL incompleto: ${file}`);
}
async function main() {
  const c = await mysql.createConnection({
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    multipleStatements: true,
    timezone: 'Z',
  });
  try {
    const [found] = await c.execute(
      'SELECT SCHEMA_NAME FROM information_schema.SCHEMATA WHERE SCHEMA_NAME=?',
      [dbName],
    );
    if (found.length) throw new Error('La base aislada ya existe; no se modificó.');
    await c.query(`CREATE DATABASE ${dbName} CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
    for (const f of [
      '01_crear_base_y_tablas.sql',
      '02_catalogos.sql',
      '03_reglas_y_vistas.sql',
      '04_integridad.sql',
    ])
      await runScript(c, f);
    let migration = fs
      .readFileSync(
        path.resolve(__dirname, '../src/platform/database/migrations/008_biblioteca_catalogo.sql'),
        'utf8',
      )
      .replace(/^--.*$/gm, '');
    for (const statement of migration
      .split(';')
      .map((s) => s.trim())
      .filter(Boolean))
      await c.query(`USE ${dbName}; ${statement}`);
    await c.query(`USE ${dbName}`);
    await c.query(
      'CREATE TABLE backend_migrations (nombre VARCHAR(180) PRIMARY KEY, aplicada_en DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6)) ENGINE=InnoDB',
    );
    await c.execute('INSERT INTO backend_migrations(nombre) VALUES (?)', [
      '008_biblioteca_catalogo.sql',
    ]);
    const [rows] = await c.execute(
      'SELECT table_type,COUNT(*) total FROM information_schema.tables WHERE table_schema=? GROUP BY table_type',
      [dbName],
    );
    console.log(`Base aislada creada: ${dbName}`);
    console.log(rows);
  } finally {
    await c.end();
  }
}
main().catch((e) => {
  console.error(`No se pudo preparar la base de prueba: ${e.message}`);
  process.exitCode = 1;
});
