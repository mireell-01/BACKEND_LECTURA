const mysql = require('mysql2/promise');
const { spawnSync } = require('node:child_process');
const { processExports } = require('./iam-export-worker.cjs');
const { processErasures } = require('./iam-erasure-worker.cjs');
require('dotenv').config({ quiet: true });

async function cycle() {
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
    const exports = await processExports(connection);
    const erasures =
      process.env.IAM_ERASURE_ENABLED === 'true'
        ? await processErasures(connection, {
            retainAggregates: process.env.IAM_RETAIN_AGGREGATES !== 'false',
          })
        : null;
    if (exports.completadas || exports.fallidas || erasures?.completadas || erasures?.fallidas)
      console.info(JSON.stringify({ exportaciones: exports, eliminaciones: erasures }));
  } finally {
    await connection.end();
  }
  if (process.env.IAM_MAIL_ENABLED === 'true') {
    const result = spawnSync(process.execPath, [require.resolve('./iam-mail-worker.cjs')], {
      stdio: 'inherit',
      windowsHide: true,
      timeout: 60000,
    });
    if (result.status !== 0)
      console.error('El ciclo de correo no terminó correctamente; se reintentará.');
  }
}
async function run() {
  for (;;) {
    try {
      await cycle();
    } catch {
      console.error('El ciclo IAM falló. Revisa conexión y migraciones.');
    }
    if (!process.argv.includes('--watch')) break;
    await new Promise((resolve) => setTimeout(resolve, 60000));
  }
}
if (require.main === module) void run();
module.exports = { cycle };
