const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const mysql = require('mysql2/promise');
require('dotenv').config({ quiet: true });
const dbName = 'bd_lectura_mod2_test_20261022';
if ((process.env.DB_NAME || 'bd_lectura') === dbName)
  throw new Error('No se permite sembrar usando el DB_NAME de la aplicación.');
const author = '70000000-0000-7000-8000-000000000001',
  reviewer = '70000000-0000-7000-8000-000000000002';
const stories = [
  {
    title: 'La semilla que quería conocer el bosque',
    author: 'Equipo LectoAventura',
    range: 'R1',
    difficulty: 1,
    theme: 'Naturaleza',
    text: [
      'Luna encontró una semilla junto al camino. La guardó en su bolsillo para llevarla a casa.',
      'Una ardilla asomó la cabeza. —La semilla pertenece al bosque —dijo—. ¿Me ayudas a plantarla?',
      'Luna hizo un pequeño hoyo y la cubrió con tierra. Cada tarde la regó. Pronto apareció una hoja verde.',
      '—Ahora el bosque tiene una nueva amiga —dijo Luna. La ardilla movió la cola, feliz.',
    ],
    alt: 'Una niña y una ardilla cuidan una semilla en un bosque colorido.',
    image: '1.webp',
  },
  {
    title: 'El faro de las luciérnagas',
    author: 'Equipo LectoAventura',
    range: 'R2',
    difficulty: 2,
    theme: 'Amistad',
    text: [
      'En una noche sin luna, Mateo y Sara vieron que el faro de la playa estaba apagado. Los barcos no encontrarían el puerto.',
      'Los dos subieron la colina. La puerta estaba cerrada, pero una ventana pequeña seguía abierta. Dentro, una lámpara esperaba sin aceite.',
      'Sara recordó que su abuelo guardaba una linterna. Mateo llamó a la casa mientras ella reunía luciérnagas en un frasco con agujeros.',
      'La linterna volvió a encenderse. Las luciérnagas iluminaron el camino y los barcos llegaron seguros. Después, los niños las soltaron.',
    ],
    alt: 'Dos niños observan luciérnagas que iluminan un faro junto al mar.',
    image: '2.webp',
  },
  {
    title: 'El mapa del río brillante',
    author: 'Equipo LectoAventura',
    range: 'R3',
    difficulty: 3,
    theme: 'Cuidado del ambiente',
    text: [
      'Alma encontró un mapa dibujado en una hoja de plátano. Marcaba una curva del río donde, según su abuela, el agua brillaba al amanecer.',
      'Con su cuaderno, Alma anotó el nivel del agua y las aves que veía. Su amigo Nico observó que una orilla tenía bolsas y botellas atrapadas entre las raíces.',
      'No tocaron los residuos. Avisaron a la comunidad y juntos organizaron una jornada de limpieza con guantes y sacos. También colocaron letreros para cuidar el río.',
      'Al amanecer, el agua reflejó el cielo rosado. Alma dibujó el nuevo mapa: el tesoro no era oro, sino un río limpio que todos podían proteger.',
    ],
    alt: 'Una niña explora un río amazónico con un mapa y observa un delfín rosado.',
    image: '3.webp',
  },
];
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
    const [check] = await c.execute(
      "SELECT COUNT(*) n FROM information_schema.tables WHERE table_schema=? AND table_name='contenido_version_lectura'",
      [dbName],
    );
    if (check[0].n !== 1) throw Error('El esquema de prueba no está listo');
    await c.execute(
      "INSERT INTO iam_cuenta_adulta(id,nombre,email,password_hash,estado,email_verificado_en) VALUES (?,?,'autor-demo@example.invalid','!demo-no-login','ACTIVA',UTC_TIMESTAMP(6)),(?,?, 'revisor-demo@example.invalid','!demo-no-login','ACTIVA',UTC_TIMESTAMP(6))",
      [author, 'Autor de prueba', reviewer, 'Revisor de prueba'],
    );
    await c.execute(
      "INSERT INTO iam_cuenta_rol(cuenta_id,rol_codigo) VALUES (?,'EDITOR'),(?,'REVISOR')",
      [author, reviewer],
    );
    const storage = path.resolve(__dirname, '../storage/library');
    fs.mkdirSync(storage, { recursive: true });
    for (const [i, s] of stories.entries()) {
      const reading = randomUUID(),
        version = randomUUID();
      await c.beginTransaction();
      try {
        await c.execute('INSERT INTO contenido_lectura(id,autor_id) VALUES (?,?)', [
          reading,
          author,
        ]);
        await c.execute(
          "INSERT INTO contenido_version_lectura(id,lectura_id,numero,autor_id,titulo,autor_credito,rango_edad,dificultad,tematica,tipo_texto,licencia,estado) VALUES (?,?,1,?,?,?,?,?,?,?,'Contenido original de prueba; pendiente de aprobación editorial','BORRADOR')",
          [version, reading, author, s.title, s.author, s.range, s.difficulty, s.theme, 'CUENTO'],
        );
        await c.execute(
          "INSERT INTO contenido_version_habilidad(version_id,habilidad) VALUES (?,'LIT')",
          [version],
        );
        for (const [p, paragraph] of s.text.entries())
          await c.execute(
            'INSERT INTO contenido_oracion(id,version_id,orden,parrafo,texto) VALUES (?,?,?,?,?)',
            [randomUUID(), version, p + 1, p + 1, paragraph],
          );
        await c.execute(
          "INSERT INTO contenido_actividad(id,version_id,momento,tipo,orden,instrucciones) VALUES (?,?,'DESPUES','PREDICCION',1,'¿Qué parte de la historia te gustó más?')",
          [randomUUID(), version],
        );
        const image = fs.readFileSync(path.resolve(__dirname, '../assets/library-demo', s.image));
        const file = `${randomUUID()}.webp`;
        fs.copyFileSync(
          path.resolve(__dirname, '../assets/library-demo', s.image),
          path.join(storage, file),
        );
        await c.execute(
          "INSERT INTO contenido_recurso(id,version_id,tipo,uso,uri,texto_alternativo,bytes,mime) VALUES (?,?,'IMAGEN','PORTADA',?,?,?,'image/webp')",
          [randomUUID(), version, `/biblioteca/imagenes/${file}`, s.alt, image.length],
        );
        await c.execute("UPDATE contenido_version_lectura SET estado='EN_REVISION' WHERE id=?", [
          version,
        ]);
        await c.execute(
          "UPDATE contenido_version_lectura SET estado='PUBLICADO',revisor_id=? WHERE id=?",
          [reviewer, version],
        );
        await c.commit();
      } catch (e) {
        await c.rollback();
        throw e;
      }
    }
    console.log(`Cuentos originales de prueba publicados: ${stories.length}`);
    const [rows] = await c.execute(
      "SELECT COUNT(*) total FROM contenido_version_lectura WHERE estado='PUBLICADO'",
    );
    console.log(`Versiones publicadas en base aislada: ${rows[0].total}`);
  } finally {
    await c.end();
  }
}
main().catch((e) => {
  console.error(`No se pudo preparar contenido de prueba: ${e.message}`);
  process.exitCode = 1;
});
