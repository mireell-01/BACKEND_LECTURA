// Publica las portadas ilustradas (assets/portadas) en la base aislada: reemplaza el archivo de la portada de
// cada cuento conservando su dirección, así no se modifica el contenido publicado. Guarda un respaldo de las anteriores.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { connect } = require('./interactive-test-config.cjs');

const PREFIJO = '[DEMO TÉCNICO MISIONES] ';
const carpeta = path.resolve(__dirname, '..', 'assets', 'portadas');
const almacen = path.resolve(process.cwd(), 'storage', 'library');
const respaldo = path.join(almacen, '_respaldo-portadas');

const slug = (t) =>
  t
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

async function main() {
  const c = await connect(); // Valida base, puerto y datadir aislados; nunca bd_lectura.
  try {
    const [rows] = await c.query(
      `SELECT v.titulo,r.uri FROM contenido_version_lectura v JOIN contenido_recurso r ON r.version_id=v.id
       WHERE v.estado='PUBLICADO' AND r.tipo='IMAGEN' AND r.uso='PORTADA'`,
    );
    fs.mkdirSync(respaldo, { recursive: true });
    let aplicadas = 0;
    for (const row of rows) {
      const nombre = slug(String(row.titulo).replace(PREFIJO, '')) + '.webp';
      const nueva = path.join(carpeta, nombre);
      if (!fs.existsSync(nueva)) continue;
      const archivo = String(row.uri).split('/').pop();
      assert.match(archivo, /^[0-9a-f-]{36}\.webp$/i);
      const destino = path.join(almacen, archivo);
      if (fs.existsSync(destino) && !fs.existsSync(path.join(respaldo, archivo)))
        fs.copyFileSync(destino, path.join(respaldo, archivo));
      if (!process.argv.includes('--verify')) fs.copyFileSync(nueva, destino);
      assert.deepEqual(
        fs.readFileSync(destino),
        fs.readFileSync(nueva),
        'Portada sin aplicar: ' + row.titulo,
      );
      aplicadas++;
    }
    assert.ok(aplicadas >= 19, `Solo ${aplicadas} portadas coinciden con los cuentos publicados.`);
    console.log(`PASS: ${aplicadas} portadas ilustradas según su cuento.`);
  } finally {
    await c.end();
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
