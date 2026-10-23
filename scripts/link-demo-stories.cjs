const mysql = require('mysql2/promise');
require('dotenv').config({ quiet: true });
const dbName = 'bd_lectura_mod2_test_20261022';
if ((process.env.DB_NAME || 'bd_lectura') === dbName)
  throw Error('La conexión predeterminada no debe apuntar al destino de prueba.');
async function main() {
  const c = await mysql.createConnection({
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: dbName,
    timezone: 'Z',
  });
  try {
    const [worlds] = await c.execute("SELECT id FROM aventura_mundo WHERE codigo='M1'");
    if (!worlds.length) throw Error('Falta el mundo base M1 en la copia de prueba.');
    let mission = '71000000-0000-7000-8000-000000000001';
    const [found] = await c.execute('SELECT id FROM aventura_mision WHERE id=?', [mission]);
    if (!found.length)
      await c.execute('INSERT INTO aventura_mision(id,mundo_id,titulo,orden) VALUES (?,?,?,?)', [
        mission,
        worlds[0].id,
        'Cuentos para explorar',
        1,
      ]);
    const titles = [
      'La semilla que quería conocer el bosque',
      'El faro de las luciérnagas',
      'El mapa del río brillante',
    ];
    for (const [index, title] of titles.entries()) {
      const [rows] = await c.execute(
        "SELECT lectura_id AS id FROM contenido_version_lectura WHERE titulo=? AND estado='PUBLICADO'",
        [title],
      );
      if (!rows.length) throw Error(`No se encontró el cuento de prueba: ${title}`);
      const [exists] = await c.execute(
        'SELECT lectura_id FROM aventura_mision_lectura WHERE mision_id=? AND lectura_id=?',
        [mission, rows[0].id],
      );
      if (!exists.length)
        await c.execute(
          'INSERT INTO aventura_mision_lectura(mision_id,lectura_id,orden) VALUES (?,?,?)',
          [mission, rows[0].id, index + 1],
        );
    }
    console.log(
      'Tres cuentos publicados quedaron vinculados a la misión de prueba del mundo M1 en la base aislada.',
    );
  } finally {
    await c.end();
  }
}
main().catch((e) => {
  console.error(`No se vincularon los cuentos demo: ${e.message}`);
  process.exitCode = 1;
});
