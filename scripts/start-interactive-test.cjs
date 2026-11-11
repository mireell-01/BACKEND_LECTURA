process.env.DB_HOST = '127.0.0.1';
process.env.DB_PORT = '3314';
process.env.DB_NAME = 'bd_lectura_mod3_test_20261024';
const { database, connect } = require('./interactive-test-config.cjs');
process.env.DB_NAME = database;
process.env.HOST = '127.0.0.1';
process.env.PORT = '3018';
process.env.NODE_ENV = 'test';
// Inicia únicamente NestJS compilado: no invoca migraciones ni semillas.
connect()
  .then(async (c) => {
    await c.end();
    require('../dist/main.js');
  })
  .catch((e) => {
    console.error(e.code || e.message);
    process.exitCode = 1;
  });
