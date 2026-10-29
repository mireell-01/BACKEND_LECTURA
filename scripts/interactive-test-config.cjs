const mysql = require('mysql2/promise');
require('dotenv').config({ quiet: true });
const database = 'bd_lectura_mod3_test_20261024';
const source = 'bd_lectura_mod2_test_20261022';
const base = 'http://127.0.0.1:3018/api/v1';
async function connect(name = database) {
  if (![database, source].includes(name)) throw Error('Solo se permiten bases aisladas.');
  const connection = await mysql.createConnection({
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: name,
    timezone: 'Z',
  });
  const [[selected]] = await connection.query('SELECT DATABASE() AS name');
  if (selected.name !== name) {
    await connection.end();
    throw Error('Destino SQL distinto al solicitado.');
  }
  console.log('Destino SQL verificado: ' + selected.name);
  return connection;
}
async function verifyApi() {
  const response = await fetch(base + '/health/reading-test-target');
  if (!response.ok || (await response.json()).database !== database)
    throw Error('La API no confirma la base aislada del módulo 3. No se permite escribir.');
  console.log('Destino API verificado: ' + database);
}
module.exports = { database, source, base, connect, verifyApi };
