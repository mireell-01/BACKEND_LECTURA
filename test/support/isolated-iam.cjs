const { before, after } = require('node:test');
const assert = require('node:assert/strict');
const { randomBytes } = require('node:crypto');
const { spawn, spawnSync } = require('node:child_process');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const mysql = require('mysql2/promise');

// Cada suite usa su propio servidor, claves y esquema desechable.
module.exports = function isolatedIam(port) {
  const root = path.resolve(__dirname, '../..');
  const databaseName = `bd_lectura_iam_test_${randomBytes(6).toString('hex')}`;
  const databasePort = Number(process.env.TEST_DB_PORT || 3306);
  let connection, server;
  before(async () => {
    connection = await mysql.createConnection({
      host: '127.0.0.1',
      port: databasePort,
      user: 'root',
      timezone: 'Z',
    });
    await connection.query("SET time_zone = '+00:00'");
    const schema = [
      '01_crear_base_y_tablas.sql',
      '02_catalogos.sql',
      '03_reglas_y_vistas.sql',
      '04_integridad.sql',
    ]
      .map((name) => readFileSync(path.join(root, '../BD_LECTURA', name), 'utf8'))
      .join('\n')
      .replaceAll('bd_lectura', databaseName);
    const imported = spawnSync(
      'C:/xampp/mysql/bin/mysql.exe',
      [
        '--no-defaults',
        '--host=127.0.0.1',
        `--port=${databasePort}`,
        '--user=root',
        '--default-character-set=utf8mb4',
      ],
      { input: schema, encoding: 'utf8', windowsHide: true },
    );
    assert.equal(imported.status, 0, 'No se pudo preparar el esquema aislado');
    await connection.query(`USE ${databaseName}`);
    const env = {
      ...process.env,
      NODE_ENV: 'test',
      PORT: String(port),
      HOST: '127.0.0.1',
      DB_NAME: databaseName,
      DB_HOST: '127.0.0.1',
      DB_PORT: String(databasePort),
      DB_USER: 'root',
      DB_PASSWORD: '',
      JWT_SECRET: randomBytes(32).toString('hex'),
      MFA_ENCRYPTION_KEY: randomBytes(32).toString('hex'),
    };
    const migration = spawnSync(process.execPath, ['scripts/migrate.cjs'], {
      cwd: root,
      env,
      encoding: 'utf8',
      windowsHide: true,
    });
    assert.equal(migration.status, 0, 'No se pudo migrar el esquema aislado');
    server = spawn(process.execPath, ['dist/main.js'], {
      cwd: root,
      env,
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
    });
    let startupLog = '';
    for (const stream of [server.stdout, server.stderr]) {
      stream.on('data', (chunk) => {
        startupLog = (startupLog + chunk).slice(-8000);
      });
    }
    const deadline = Date.now() + 120000;
    while (Date.now() < deadline) {
      if (server.exitCode !== null) throw new Error(`Fallo al iniciar pruebas: ${startupLog}`);
      try {
        if ((await fetch(`http://127.0.0.1:${port}/api/v1/health`)).ok) return;
      } catch {}
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
    throw new Error(`El backend de pruebas no respondió: ${startupLog}`);
  });
  after(async () => {
    if (server && server.exitCode === null) {
      const closed = new Promise((resolve) => server.once('exit', resolve));
      server.kill();
      await closed;
    }
    if (connection) {
      assert.match(databaseName, /^bd_lectura_iam_test_[a-f0-9]{12}$/);
      try {
        await connection.query(`DROP DATABASE IF EXISTS ${databaseName}`);
      } finally {
        await connection.end();
      }
    }
  });
  return {
    get connection() {
      return connection;
    },
    baseUrl: `http://127.0.0.1:${port}/api/v1`,
  };
};
