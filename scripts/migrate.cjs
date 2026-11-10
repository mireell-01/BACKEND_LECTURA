const fs = require('node:fs');
const path = require('node:path');
const mysql = require('mysql2/promise');
const { isIsolatedDatabaseName } = require('./isolated-database-name.cjs');
const requestedDatabase = process.env.DB_NAME;
require('dotenv').config({ quiet: true });

async function main() {
  if (!isIsolatedDatabaseName(requestedDatabase))
    throw new Error(
      'Defina DB_NAME explícitamente con una base aislada de pruebas. La base activa no está permitida.',
    );
  const connection = await mysql.createConnection({
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: requestedDatabase,
    timezone: 'Z',
  });
  try {
    const [[selected]] = await connection.query('SELECT DATABASE() AS name');
    if (selected.name !== requestedDatabase) throw new Error('Destino SQL inesperado.');
    console.log('Destino de migraciones verificado: ' + selected.name);
    await connection.query("SET time_zone='+00:00'");
    await connection.query(
      'CREATE TABLE IF NOT EXISTS backend_migrations (nombre VARCHAR(180) PRIMARY KEY, aplicada_en DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6)) ENGINE=InnoDB',
    );
    const directory = path.join(__dirname, '../src/platform/database/migrations');
    for (const filename of fs
      .readdirSync(directory)
      .filter((name) => name.endsWith('.sql'))
      .sort()) {
      const [existing] = await connection.execute(
        'SELECT nombre FROM backend_migrations WHERE nombre=?',
        [filename],
      );
      if (existing.length) {
        console.log(`Ya aplicada: ${filename}`);
        continue;
      }
      const sql = fs
        .readFileSync(path.join(directory, filename), 'utf8')
        .replace(/^--.*$/gm, '')
        .replace(/^USE\s+bd_lectura\s*;/im, '');
      let delimiter = ';';
      let pending = '';
      for (const line of sql.split(/\r?\n/)) {
        const change = line.trim().match(/^DELIMITER\s+(\S+)$/i);
        if (change) {
          if (pending.trim()) throw new Error('Delimitador dentro de una sentencia');
          delimiter = change[1];
        } else {
          pending += line + '\n';
          if (pending.trimEnd().endsWith(delimiter)) {
            const statement = pending.trimEnd().slice(0, -delimiter.length).trim();
            if (statement) await connection.query(statement);
            pending = '';
          }
        }
      }
      if (pending.trim()) throw new Error('Sentencia SQL sin terminar');
      await connection.execute('INSERT INTO backend_migrations (nombre) VALUES (?)', [filename]);
      console.log(`Aplicada: ${filename}`);
    }
  } finally {
    await connection.end();
  }
}
main().catch(() => {
  console.error(
    'No se pudo aplicar la migración. Verifique la conexión y el esquema; el DDL no es transaccional.',
  );
  process.exitCode = 1;
});
