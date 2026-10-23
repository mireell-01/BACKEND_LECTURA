const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { randomUUID, randomBytes, createHash } = require('node:crypto');
const jwt = require('jsonwebtoken');
const mysql = require('mysql2/promise');
require('dotenv').config({ quiet: true });

const dbName = 'bd_lectura_mod2_test_20261022';
const base = (process.env.LIBRARY_API_BASE_URL || 'http://127.0.0.1:3017/api/v1').replace(
  /\/$/,
  '',
);
if ((process.env.DB_NAME || 'bd_lectura') === dbName)
  throw new Error('DB_NAME de la aplicación no puede apuntar a la base aislada.');

async function main() {
  assert.ok(process.env.JWT_SECRET && process.env.JWT_SECRET.length >= 64);
  assert.equal(
    new URL(base).port,
    '3017',
    'Solo se permite publicar en el backend aislado del puerto 3017.',
  );
  const c = await mysql.createConnection({
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: dbName,
    timezone: 'Z',
  });
  try {
    const author = randomUUID(),
      reviewer = randomUUID();
    const authorSid = randomUUID(),
      reviewerSid = randomUUID();
    for (const [id, name, role, sid] of [
      [author, 'Editor de ilustración demo', 'EDITOR', authorSid],
      [reviewer, 'Revisor de ilustración demo', 'REVISOR', reviewerSid],
    ]) {
      await c.execute(
        "INSERT INTO iam_cuenta_adulta(id,nombre,email,password_hash,estado,email_verificado_en) VALUES (?,?,?,'!illustration-test-only','ACTIVA',UTC_TIMESTAMP(6))",
        [id, name, `${id}@example.invalid`],
      );
      await c.execute('INSERT INTO iam_cuenta_rol(cuenta_id,rol_codigo) VALUES (?,?)', [id, role]);
      await c.execute(
        "INSERT INTO iam_refresh_token(id,cuenta_id,estudiante_id,dispositivo_id,token_hash,vence_en,revocado_en,reemplazado_por_id,ultima_actividad_en,contexto,mfa_verificada,codigo_aula) VALUES (?, ?,NULL,NULL,?,DATE_ADD(UTC_TIMESTAMP(6),INTERVAL 15 MINUTE),NULL,NULL,UTC_TIMESTAMP(6),'ADULTO',TRUE,NULL)",
        [sid, id, createHash('sha256').update(randomBytes(32)).digest('hex')],
      );
    }
    const token = (id, sid) =>
      jwt.sign({ sub: id, sid, tipo: 'ADULTO' }, process.env.JWT_SECRET, {
        algorithm: 'HS256',
        expiresIn: '15m',
        issuer: 'lectoaventura',
        audience: 'lectoaventura-app',
      });
    const editorToken = token(author, authorSid),
      reviewerToken = token(reviewer, reviewerSid);
    const post = (route, auth, body) =>
      fetch(base + route, {
        method: 'POST',
        headers: { Authorization: `Bearer ${auth}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
    const missionsRes = await fetch(base + '/biblioteca/admin/misiones', {
      headers: { Authorization: `Bearer ${editorToken}` },
    });
    assert.equal(missionsRes.status, 200);
    const mission = (await missionsRes.json()).misiones[0];
    const cover = fs
      .readFileSync(path.resolve(__dirname, '../assets/library-demo/2.webp'))
      .toString('base64');
    const illustrationPath = path.resolve(
      __dirname,
      '../assets/library-demo/faro-ilustracion.webp',
    );
    const illustration = fs.readFileSync(illustrationPath);
    assert.ok(illustration.length > 0 && illustration.length <= 200_000);
    const draftRes = await post('/biblioteca/admin/borradores', editorToken, {
      titulo: 'El faro de las luciérnagas: la colina iluminada',
      autor: 'Equipo LectoAventura',
      rangoEdad: 'R2',
      dificultad: 2,
      tematica: 'Amistad',
      tipoTexto: 'CUENTO',
      habilidad: 'LIT',
      licencia: 'Cuento e ilustración originales de prueba; pendientes de aprobación editorial',
      parrafos: [
        'En una noche sin luna, Mateo y Sara vieron que el faro de la playa estaba apagado. Los barcos no encontrarían el puerto.',
        'Los dos subieron la colina. Sara recordó que su abuelo guardaba una linterna y Mateo llamó para pedir ayuda.',
        'Las luciérnagas iluminaron el camino. Cuando la linterna encendió el faro, los barcos llegaron seguros y los niños soltaron a las pequeñas luces.',
      ],
      ...(mission ? { misionId: mission.id } : {}),
      imagen: {
        base64: `data:image/webp;base64,${cover}`,
        textoAlternativo: 'Mateo y Sara ven luciérnagas junto al faro.',
      },
    });
    assert.equal(draftRes.status, 201, await draftRes.clone().text());
    const draft = await draftRes.json();
    const illustrationRes = await post(
      `/biblioteca/admin/${draft.versionId}/ilustraciones`,
      editorToken,
      {
        base64: `data:image/webp;base64,${illustration.toString('base64')}`,
        textoAlternativo:
          'Mateo y Sara observan el faro encendido y las luciérnagas desde la colina al atardecer.',
      },
    );
    assert.equal(illustrationRes.status, 201, await illustrationRes.clone().text());
    const review = await post(`/biblioteca/admin/${draft.versionId}/revision`, editorToken, {});
    assert.equal(review.status, 201, await review.clone().text());
    const publication = await post(
      `/biblioteca/admin/${draft.versionId}/publicar`,
      reviewerToken,
      {},
    );
    assert.equal(publication.status, 201, await publication.clone().text());
    const details = await (await fetch(`${base}/biblioteca/${draft.versionId}`)).json();
    assert.equal(details.imagenes.length, 2);
    assert.deepEqual(details.imagenes.map((x) => x.uso).sort(), ['ILUSTRACION', 'PORTADA']);
    console.log(
      'PASS cuento de prueba publicado con portada e ilustración interior original en la base aislada.',
    );
  } finally {
    await c.end();
  }
}

main().catch((error) => {
  console.error(`No se pudo preparar el cuento ilustrado de prueba: ${error.message}`);
  process.exitCode = 1;
});
