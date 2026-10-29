// Solo SELECT, SHOW y CHECKSUM: huella verificable de las bases que no se deben cambiar.
const mysql = require('mysql2/promise');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
require('dotenv').config({ quiet: true });
async function fingerprint(database) {
  const c = await mysql.createConnection({
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database,
  });
  try {
    const [[selected]] = await c.query('SELECT DATABASE() name');
    if (selected.name !== database) throw Error('Destino inesperado');
    const [tables] = await c.query(
      'SELECT TABLE_NAME name,TABLE_TYPE kind FROM information_schema.TABLES WHERE TABLE_SCHEMA=? ORDER BY TABLE_NAME',
      [database],
    );
    const parts = [];
    for (const t of tables) {
      if (!/^[a-z0-9_]+$/.test(t.name)) throw Error('Identificador inesperado');
      if (t.kind === 'BASE TABLE')
        parts.push((await c.query('CHECKSUM TABLE `' + t.name + '`'))[0]);
      parts.push((await c.query('SHOW CREATE TABLE `' + t.name + '`'))[0]);
    }
    return createHash('sha256').update(JSON.stringify(parts)).digest('hex');
  } finally {
    await c.end();
  }
}
(async () => {
  const [mode, path] = process.argv.slice(2);
  if (!['--record', '--check'].includes(mode) || !path)
    throw Error('Uso: --record/--check archivo.json');
  const hashes = {};
  for (const db of ['bd_lectura', 'bd_lectura_mod2_test_20261022'])
    hashes[db] = await fingerprint(db);
  if (mode === '--record') fs.writeFileSync(path, JSON.stringify(hashes, null, 2), { flag: 'wx' });
  else if (JSON.stringify(JSON.parse(fs.readFileSync(path, 'utf8'))) !== JSON.stringify(hashes))
    throw Error('La huella de conservación cambió; revisar antes de continuar.');
  console.log(
    mode === '--record'
      ? 'Huellas de solo lectura registradas.'
      : 'PASS base activa y base del módulo 2 conservan exactamente sus huellas.',
  );
})().catch((e) => {
  console.error(e.code || e.message);
  process.exitCode = 1;
});
