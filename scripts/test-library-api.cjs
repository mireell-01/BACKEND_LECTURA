const assert = require('node:assert/strict');
const base = (process.env.LIBRARY_API_BASE_URL || 'http://127.0.0.1:3017/api/v1').replace(
  /\/$/,
  '',
);
async function get(path) {
  return fetch(base + path, { headers: { Accept: 'application/json' } });
}
async function main() {
  const health = await (await get('/health')).json();
  assert.equal(health.status, 'ok');
  console.log('PASS salud API y conexión MariaDB');
  const all = await (await get('/biblioteca')).json();
  assert.equal(all.cuentos.length, 4);
  assert.ok(
    all.cuentos.some((x) => x.titulo === 'El faro de las luciérnagas: la colina iluminada'),
  );
  console.log('PASS catálogo muestra los cuatro cuentos publicados');
  for (const [age, range] of [
    [6, 'R1'],
    [8, 'R2'],
    [10, 'R3'],
  ]) {
    const r = await (await get(`/biblioteca?edad=${age}`)).json();
    assert.equal(r.cuentos.length, range === 'R2' ? 2 : 1);
    assert.equal(r.cuentos[0].rangoEdad, range);
  }
  console.log('PASS filtro de las tres franjas de edad');
  const illustrated = all.cuentos.find(
    (x) => x.titulo === 'El faro de las luciérnagas: la colina iluminada',
  );
  const illustratedDetail = await (await get(`/biblioteca/${illustrated.versionId}`)).json();
  assert.deepEqual(illustratedDetail.imagenes.map((x) => x.uso).sort(), ['ILUSTRACION', 'PORTADA']);
  for (const item of illustratedDetail.imagenes) {
    const image = await fetch(base + item.url);
    assert.equal(image.status, 200);
    assert.equal(image.headers.get('content-type'), 'image/webp');
  }
  console.log('PASS cuento de prueba entrega portada e ilustración interior');
  const filter = await (
    await get('/biblioteca?edad=10&dificultad=3&tema=ambiente&tipo=CUENTO&habilidad=LIT')
  ).json();
  assert.equal(filter.cuentos.length, 1);
  console.log('PASS filtros combinados de edad, dificultad, tema, tipo y habilidad');
  const d = await (await get(`/biblioteca/${filter.cuentos[0].versionId}`)).json();
  assert.equal(d.parrafos.length, 4);
  assert.equal(d.imagenes.length, 1);
  assert.equal(
    Object.keys(d).some((k) => /clave|respuesta/i.test(k)),
    false,
  );
  console.log('PASS detalle con texto e imagen; claves de actividad no expuestas');
  const image = await fetch(base + d.imagenes[0].url);
  assert.equal(image.status, 200);
  assert.match(image.headers.get('content-type'), /image\/webp/);
  assert.ok(Number(image.headers.get('content-length')) <= 200000);
  console.log('PASS imagen publicada WebP accesible y menor a 200 KB');
  const invalid = await get('/biblioteca?edad=13');
  assert.equal(invalid.status, 400);
  console.log('PASS rechazo de edades fuera del rango');
  const badCursor = await get('/biblioteca?cursor=no-es-uuid');
  assert.equal(badCursor.status, 400);
  assert.ok(all.siguienteCursor === null || typeof all.siguienteCursor === 'string');
  console.log('PASS cursor de paginación validado');
  const old = await (await get('/contenido/aventura')).json();
  assert.equal(old.mundos.length, 5);
  assert.ok(old.mundos[0].misiones[0].lecturas.length >= 3);
  console.log('PASS compatibilidad /contenido/aventura y cinco mundos');
  const page = await fetch(base + '/biblioteca/admin');
  assert.equal(page.status, 200);
  assert.match(await page.text(), /herramienta editorial/);
  console.log('PASS herramienta administrativa disponible');
  const unauthorized = await fetch(base + '/biblioteca/admin/borradores', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{}',
  });
  assert.equal(unauthorized.status, 401);
  console.log('PASS operaciones administrativas rechazan solicitudes sin sesión');
}
main().catch((e) => {
  console.error(`FAIL integración Biblioteca: ${e.message}`);
  process.exitCode = 1;
});
