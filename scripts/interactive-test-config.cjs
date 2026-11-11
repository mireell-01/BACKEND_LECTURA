const mysql = require('mysql2/promise');
const path = require('node:path');
require('dotenv').config({ quiet: true });
const database = 'bd_lectura_mod3_test_20261024';
const source = 'bd_lectura_mod2_test_20261022';
const port = 3314;
const expectedDataDir = path
  .resolve(__dirname, '..', '..', '.diagnostico', 'mariadb-fresco-expo-20261103')
  .replace(/[\\/]+$/, '')
  .toLowerCase();
const base = 'http://127.0.0.1:3018/api/v1';
function normalizeWindowsPath(value) {
  return path.win32
    .normalize(String(value).replace(/\//g, '\\').toLowerCase())
    .replace(/[\\]+$/, '');
}
async function connect(name = database) {
  if (![database, source].includes(name)) throw Error('Solo se permiten bases aisladas.');
  const connection = await mysql.createConnection({
    host: '127.0.0.1',
    port,
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: name,
    timezone: 'Z',
  });
  const [[selected]] = await connection.query(
    'SELECT DATABASE() AS name,@@port AS port,@@datadir AS dataDir',
  );
  if (
    selected.name !== name ||
    Number(selected.port) !== port ||
    normalizeWindowsPath(selected.dataDir) !== normalizeWindowsPath(expectedDataDir)
  ) {
    await connection.end();
    throw Error('Destino SQL no coincide con la base, puerto y datadir aislados.');
  }
  console.log('Destino SQL aislado verificado: ' + selected.name + ' en puerto ' + port);
  return connection;
}
async function verifyApi() {
  const response = await fetch(base + '/health/reading-test-target');
  const target = response.ok ? await response.json() : null;
  if (
    !target ||
    target.database !== database ||
    Number(target.port) !== port ||
    normalizeWindowsPath(target.dataDir) !== normalizeWindowsPath(expectedDataDir)
  )
    throw Error('La API no confirma la base aislada del módulo 3. No se permite escribir.');
  console.log('Destino API verificado: ' + database);
}
module.exports = { database, source, port, expectedDataDir, base, connect, verifyApi };
