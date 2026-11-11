const assert = require('node:assert/strict');
const path = require('node:path');
const { randomBytes, createHash } = require('node:crypto');
const jwt = require('jsonwebtoken');
const mysql = require('mysql2/promise');
require('dotenv').config({ quiet: true });

const database = 'bd_lectura_mod3_test_20261024';
const port = 3314;
const expectedDataDir = path.win32
  .normalize(
    path
      .resolve(__dirname, '..', '..', '.diagnostico', 'mariadb-fresco-expo-20261103')
      .replace(/\//g, '\\')
      .toLowerCase(),
  )
  .replace(/[\\]+$/, '');
const apiBase = 'http://127.0.0.1:3000/api/v1';
const authorId = '73000000-0000-4000-8000-000000000001';
const reviewerId = '73000000-0000-4000-8000-000000000002';
const authorSessionId = '73000000-0000-4000-8000-000000000003';
const reviewerSessionId = '73000000-0000-4000-8000-000000000004';
const titlePrefix = '[DEMO TÉCNICO MISIONES]';
const license =
  'Contenido sintético para demostración técnica; sin validación pedagógica. No usar con estudiantes reales.';

const stories = [
  {
    world: 'M1',
    mission: 'DEMO · La libreta del huerto',
    title: `${titlePrefix} La libreta del huerto`,
    skill: 'LIT',
    theme: 'Huerto escolar',
    paragraphs: [
      'Al abrir el huerto escolar, Inés encontró una libreta junto a la regadera. En la primera página, su abuelo había escrito: «Riega los tomates los martes y los viernes».',
      'El martes, Inés echó agua a las plantas y anotó la fecha. Después guardó la libreta en el cajón azul para que no se mojara.',
    ],
    question: '¿Qué anotó Inés después de regar las plantas?',
    options: ['La fecha', 'El nombre de su abuelo', 'El color de las regaderas'],
    correct: 0,
    explanation: 'El texto dice que Inés anotó la fecha después de regar.',
    hints: [
      'Vuelve al segundo párrafo.',
      'Busca qué hizo Inés después de echar agua.',
      'La respuesta es algo que puede escribirse en el calendario.',
    ],
  },
  {
    world: 'M1',
    mission: 'DEMO · El estanque sereno',
    title: `${titlePrefix} El estanque sereno`,
    skill: 'VOC',
    theme: 'Palabras en contexto',
    paragraphs: [
      'Antes de abrir el vivero, Tomás miró el estanque. El agua estaba serena: su superficie casi no se movía y reflejaba las nubes.',
      'Tomás dejó una barca de juguete sobre el agua. Al mediodía, la encontró cerca del borde, sin que se hubiera volcado.',
    ],
    question: '¿Qué significa «serena» en este cuento?',
    options: ['Tranquila y casi quieta', 'Oscura y muy profunda', 'Caliente y con burbujas'],
    correct: 0,
    explanation:
      'La oración explica que el agua casi no se movía, así que «serena» significa tranquila.',
    hints: [
      'Observa la frase que explica cómo estaba la superficie.',
      'Piensa en el movimiento del agua.',
      'Busca una palabra opuesta a agitada.',
    ],
  },
  {
    world: 'M1',
    mission: 'DEMO · El aviso de la biblioteca',
    title: `${titlePrefix} El aviso de la biblioteca`,
    skill: 'LIT',
    theme: 'Indicaciones escritas',
    paragraphs: [
      'En la biblioteca, Lina leyó un aviso: «Los libros de ciencia van en el estante verde». Tenía tres libros en su carrito y quería ordenarlos antes de la hora de salida.',
      'Lina llevó los libros hasta el estante señalado y colocó los tres juntos. Luego anotó el título de cada uno en la hoja de préstamos.',
    ],
    question: '¿En qué estante colocó Lina los libros de ciencia?',
    options: ['En el estante verde', 'En la mesa de lectura', 'En la caja de devoluciones'],
    correct: 0,
    explanation:
      'El aviso del primer párrafo indica dónde van los libros de ciencia y Lina los colocó en ese estante.',
    hints: [
      'Vuelve al primer párrafo.',
      'Busca la instrucción dirigida a los libros de ciencia.',
      'El aviso señala un color y un lugar donde ordenar.',
    ],
  },
  {
    world: 'M2',
    mission: 'DEMO · La huella junto al porche',
    title: `${titlePrefix} La huella junto al porche`,
    skill: 'INF',
    theme: 'Pistas del entorno',
    paragraphs: [
      'Después de la lluvia, unas huellas mojadas iban desde el charco hasta el porche. Junto a la puerta, Nala sacudía sus patas húmedas.',
      'La familia encontró gotas en la toalla que colgaba del gancho. Nala se acomodó en su manta mientras el sol secaba el camino.',
    ],
    question: '¿Qué es lo más probable que hizo Nala antes de llegar al porche?',
    options: ['Cruzó el charco', 'Se escondió dentro de un armario', 'Se bañó en el estanque'],
    correct: 0,
    explanation:
      'Las huellas salen del charco y Nala tiene las patas mojadas; juntas, esas pistas indican que lo cruzó.',
    hints: [
      'Relaciona las huellas con el estado de las patas.',
      'Mira dónde empiezan las huellas.',
      'Elige la acción que explica ambas pistas.',
    ],
  },
  {
    world: 'M2',
    mission: 'DEMO · Los papeles del taller',
    title: `${titlePrefix} Los papeles del taller`,
    skill: 'INF',
    theme: 'Causa y efecto',
    paragraphs: [
      'Cuando Bruno volvió al taller, la ventana seguía abierta. La cortina se movía hacia adentro y varias hojas estaban en el suelo.',
      'Bruno cerró la ventana y puso las hojas bajo un libro. Entonces la cortina dejó de moverse.',
    ],
    question: '¿Qué hizo que las hojas terminaran en el suelo?',
    options: [
      'El viento entró por la ventana',
      'Bruno las usó para dibujar',
      'El libro las empujó desde el estante',
    ],
    correct: 0,
    explanation:
      'La ventana abierta y la cortina moviéndose muestran que entraba viento, que pudo mover las hojas.',
    hints: [
      'Fíjate en la cortina y en la ventana.',
      'Piensa qué puede mover papeles livianos.',
      'Relaciona la corriente de aire con las hojas.',
    ],
  },
  {
    world: 'M2',
    mission: 'DEMO · La espera bajo el techo',
    title: `${titlePrefix} La espera bajo el techo`,
    skill: 'INF',
    theme: 'Inferencias cotidianas',
    paragraphs: [
      'Al comenzar la lluvia, Eva y Leo guardaron el paraguas en la mochila. Corrieron hasta el techo del quiosco, que sobresalía sobre la vereda.',
      'Esperaron allí hasta que el agua paró. Cuando salieron, sus chaquetas estaban secas y el cielo empezaba a aclararse.',
    ],
    question: '¿Por qué sus chaquetas seguían secas?',
    options: [
      'Esperaron bajo el techo hasta que paró la lluvia',
      'La lluvia solo cayó dentro de la mochila',
      'El sol secó las chaquetas mientras corrían',
    ],
    correct: 0,
    explanation: 'El techo los cubrió y esperaron a que dejara de llover antes de salir.',
    hints: [
      'Revisa dónde esperaron los dos.',
      'Busca cuánto tiempo permanecieron allí.',
      'Combina el lugar cubierto con el momento en que salieron.',
    ],
  },
  {
    world: 'M3',
    mission: 'DEMO · El turno de las semillas',
    title: `${titlePrefix} El turno de las semillas`,
    skill: 'LIT',
    theme: 'Registro de datos',
    paragraphs: [
      'En el vivero, un cartel indicaba que el equipo azul sembraría girasoles el lunes. El equipo rojo sembraría habas el miércoles.',
      'El jueves, ambos equipos revisaron sus macetas. En la libreta, Rosa escribió que las habas ya tenían dos hojas pequeñas.',
    ],
    question: '¿Qué equipo sembró habas?',
    options: ['El equipo rojo', 'El equipo azul', 'Los dos equipos'],
    correct: 0,
    explanation: 'El primer párrafo señala que el equipo rojo sembraría habas el miércoles.',
    hints: [
      'Busca el nombre del equipo junto a «habas».',
      'Compara las dos tareas del primer párrafo.',
      'Cada equipo tiene una semilla distinta asignada.',
    ],
  },
  {
    world: 'M3',
    mission: 'DEMO · El sendero del mapa',
    title: `${titlePrefix} El sendero del mapa`,
    skill: 'INF',
    theme: 'Mapas y pistas',
    paragraphs: [
      'El mapa del parque mostraba que el sendero del norte llegaba al lago. Al inicio, un letrero avisaba que ese sendero estaba cerrado porque reparaban el puente.',
      'Mara miró el mapa otra vez y eligió el camino del oeste. Desde allí se oía el agua y un letrero pequeño decía «Mirador del lago».',
    ],
    question: '¿Por qué Mara tomó el camino del oeste?',
    options: [
      'El sendero del norte estaba cerrado y el camino del oeste llevaba al mirador',
      'Quería alejarse del parque',
      'El mapa no mostraba ningún camino al lago',
    ],
    correct: 0,
    explanation:
      'Mara usó el aviso del cierre y la señal del mirador para escoger otra ruta hacia el lago.',
    hints: [
      'Revisa el aviso y el letrero pequeño.',
      'Compara la ruta cerrada con la alternativa.',
      'Busca qué camino aún permite acercarse al lago.',
    ],
  },
  {
    world: 'M3',
    mission: 'DEMO · El registro de las cajas',
    title: `${titlePrefix} El registro de las cajas`,
    skill: 'LIT',
    theme: 'Información explícita',
    paragraphs: [
      'El lunes, Omar pegó una etiqueta verde en la caja de libros de animales y una etiqueta amarilla en la caja de cuentos de viajes.',
      'El martes, su compañera llevó la caja amarilla al aula. Omar dejó la caja verde en la biblioteca para ordenarla después.',
    ],
    question: '¿Qué caja quedó en la biblioteca?',
    options: ['La caja de libros de animales', 'La caja de cuentos de viajes', 'Las dos cajas'],
    correct: 0,
    explanation:
      'La etiqueta verde corresponde a los libros de animales y el segundo párrafo dice que esa caja quedó en la biblioteca.',
    hints: [
      'Sigue el color de la etiqueta verde.',
      'Busca dónde dejó Omar esa caja.',
      'Compara el destino de cada caja.',
    ],
  },
  {
    world: 'M4',
    mission: 'DEMO · El cartel de la plaza',
    title: `${titlePrefix} El cartel de la plaza`,
    skill: 'CRI',
    theme: 'Hechos y opiniones',
    paragraphs: [
      'El cartel del barrio decía: «La feria empieza a las cuatro de la tarde». Debajo, una vecina escribió: «Será la feria más divertida del año».',
      'Las familias llegaron a la plaza a las cuatro. Los puestos abrieron poco después y ofrecieron frutas y juegos.',
    ],
    question: '¿Cuál afirmación se puede comprobar directamente con el cartel?',
    options: [
      'La feria empieza a las cuatro',
      'La feria será la más divertida',
      'A todas las familias les gustan los juegos',
    ],
    correct: 0,
    explanation:
      'La hora de inicio aparece como un dato concreto; decir que será la más divertida es una opinión.',
    hints: [
      'Distingue un dato concreto de una valoración.',
      'Busca algo que pueda confirmarse mirando la hora.',
      'La otra frase expresa lo que alguien piensa.',
    ],
  },
  {
    world: 'M4',
    mission: 'DEMO · La banca del patio',
    title: `${titlePrefix} La banca del patio`,
    skill: 'ARG',
    theme: 'Razones y propuestas',
    paragraphs: [
      'La banca del patio tenía la pintura gastada, pero sus tablas estaban firmes y no se movían. El grupo conversó si debía repararla o comprar otra.',
      'Lucía propuso lijar la pintura vieja y aplicar una capa nueva. Dijo que así cuidarían los materiales que todavía servían.',
    ],
    question: '¿Qué razón del cuento apoya mejor la propuesta de Lucía?',
    options: [
      'Las tablas siguen firmes y pueden volver a usarse',
      'La banca está cerca del patio',
      'La pintura tiene un color claro',
    ],
    correct: 0,
    explanation:
      'La propuesta de reparar se sostiene con la evidencia de que la estructura sigue firme.',
    hints: [
      'Busca una evidencia sobre el estado de la banca.',
      'Piensa qué parte se puede reparar y cuál ya sirve.',
      'Elige la razón que conecta con cuidar materiales.',
    ],
  },
  {
    world: 'M4',
    mission: 'DEMO · El aviso del canal',
    title: `${titlePrefix} El aviso del canal`,
    skill: 'CRI',
    theme: 'Evaluación de fuentes',
    paragraphs: [
      'Algunas personas comentaron que el canal se desbordaría esa tarde. A las ocho, el equipo municipal midió el nivel del agua y lo encontró por debajo de la marca de alerta.',
      'En la pizarra del barrio, el equipo publicó la medida y su hora. También indicó que volvería a revisar el nivel al mediodía.',
    ],
    question: '¿Qué información es la evidencia más directa sobre el nivel del canal?',
    options: [
      'La medida tomada por el equipo municipal a las ocho',
      'El comentario de algunas personas',
      'La hora en que abre la pizarra del barrio',
    ],
    correct: 0,
    explanation: 'Una medición con hora registrada es evidencia directa del nivel observado.',
    hints: [
      'Distingue un comentario de una observación registrada.',
      'Busca quién revisó el agua y cuándo.',
      'Elige el dato que describe una medición.',
    ],
  },
  {
    world: 'M5',
    mission: 'DEMO · La página marcada',
    title: `${titlePrefix} La página marcada`,
    skill: 'LIT',
    theme: 'Lectura atenta',
    paragraphs: [
      'En la biblioteca, Elena encontró un libro sobre aves. Puso una cinta azul en la página que describía cómo construye su nido el hornero.',
      'Al final de la tarde, devolvió el libro en el carrito de ciencias y guardó la cinta en el bolsillo para usarla después.',
    ],
    question: '¿Qué tema describía la página marcada con la cinta azul?',
    options: [
      'Cómo construye su nido el hornero',
      'Cómo vuelan los barcos',
      'Cómo crecen las flores del jardín',
    ],
    correct: 0,
    explanation: 'El primer párrafo identifica el tema de la página donde Elena puso la cinta.',
    hints: [
      'Vuelve al momento en que Elena encontró la página.',
      'Busca el tema que aparece junto al hornero.',
      'La respuesta explica qué construye esa ave.',
    ],
  },
  {
    world: 'M5',
    mission: 'DEMO · La brújula de la biblioteca',
    title: `${titlePrefix} La brújula de la biblioteca`,
    skill: 'INF',
    theme: 'Integrar pistas',
    paragraphs: [
      'El cartel de la biblioteca indicaba que la sala de mapas estaba al final del pasillo azul. Al llegar, Nico vio una puerta cerrada y escuchó voces en la sala contigua.',
      'Una flecha en la pared decía «Sala de mapas →». Nico siguió esa flecha y encontró una mesa con mapas abiertos.',
    ],
    question: '¿Qué indican juntas la flecha y la mesa con mapas?',
    options: [
      'Nico encontró la sala donde podía consultar mapas',
      'La biblioteca cerró para siempre',
      'La sala de mapas estaba en el patio',
    ],
    correct: 0,
    explanation:
      'La flecha orientó a Nico y la mesa con mapas confirmó que llegó al lugar indicado.',
    hints: [
      'Considera qué función cumple una flecha en un pasillo.',
      'Observa qué encontró Nico al seguirla.',
      'Une la dirección con el contenido de la mesa.',
    ],
  },
  {
    world: 'M5',
    mission: 'DEMO · El puente de papel',
    title: `${titlePrefix} El puente de papel`,
    skill: 'ARG',
    theme: 'Conclusiones sustentadas',
    paragraphs: [
      'En el reto del aula, dos equipos hicieron puentes de papel. El puente de Ana sostuvo seis bloques; el de Luis sostuvo tres antes de doblarse.',
      'Ana explicó que había doblado el papel en forma de acordeón. El grupo decidió probar el mismo diseño con hojas de distintos tamaños.',
    ],
    question: '¿Qué conclusión está mejor apoyada por los resultados?',
    options: [
      'El diseño de Ana sostuvo más bloques en esta prueba',
      'Todos los puentes de papel sostendrán seis bloques',
      'El tamaño de la hoja nunca cambia el resultado',
    ],
    correct: 0,
    explanation:
      'La prueba muestra que el puente de Ana sostuvo más bloques; no alcanza para afirmar que siempre ocurrirá igual.',
    hints: [
      'Compara los resultados que sí se midieron.',
      'Evita convertir una prueba pequeña en una regla para todos los casos.',
      'Elige una conclusión limitada a lo que ocurrió en el aula.',
    ],
  },
];

const badges = [
  [
    'DEMO_MUNDO_EXPLORADOR',
    'DEMO · Explorador',
    'Insignia técnica de demostración para el mundo Explorador.',
    'M1',
  ],
  [
    'DEMO_MUNDO_DETECTIVE',
    'DEMO · Detective',
    'Insignia técnica de demostración para el mundo Detective.',
    'M2',
  ],
  [
    'DEMO_MUNDO_INVESTIGADOR',
    'DEMO · Investigador',
    'Insignia técnica de demostración para el mundo Investigador.',
    'M3',
  ],
  [
    'DEMO_MUNDO_CRITICO',
    'DEMO · Crítico',
    'Insignia técnica de demostración para el mundo Crítico.',
    'M4',
  ],
  [
    'DEMO_MUNDO_MAESTRO',
    'DEMO · Maestro de la Lectura',
    'Insignia técnica de demostración para el mundo Maestro de la Lectura.',
    'M5',
  ],
];

function normalizeWindowsPath(value) {
  return path.win32
    .normalize(String(value).replace(/\//g, '\\').toLowerCase())
    .replace(/[\\]+$/, '');
}

function normalizeText(value) {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('es')
    .replace(/[^a-z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function validateDefinitions() {
  const expectedCounts = { M1: 3, M2: 3, M3: 3, M4: 3, M5: 3 };
  const focusSkills = {
    M1: ['LIT', 'VOC'],
    M2: ['INF'],
    M3: ['LIT', 'INF'],
    M4: ['CRI', 'ARG'],
    M5: ['LIT', 'INF', 'VOC', 'CRI', 'ARG'],
  };
  const counts = Object.fromEntries(Object.keys(expectedCounts).map((code) => [code, 0]));
  assert.equal(stories.length, 15);
  assert.equal(new Set(stories.map((story) => story.title)).size, stories.length);
  assert.equal(new Set(stories.map((story) => story.mission)).size, stories.length);
  for (const story of stories) {
    assert.ok(counts[story.world] !== undefined, `Mundo inválido en ${story.title}.`);
    counts[story.world] += 1;
    assert.ok(focusSkills[story.world].includes(story.skill), `Habilidad ajena en ${story.title}.`);
    assert.ok(story.title.startsWith(titlePrefix));
    assert.equal(story.paragraphs.length, 2);
    assert.ok(story.paragraphs.every((paragraph) => paragraph.trim().length > 0));
    assert.equal(story.options.length, 3);
    assert.ok(Number.isInteger(story.correct) && story.correct >= 0 && story.correct < 3);
    assert.equal(story.hints.length, 3);
    const answer = normalizeText(story.options[story.correct]);
    assert.ok(story.hints.every((hint) => !normalizeText(hint).includes(answer)));
  }
  assert.deepEqual(counts, expectedCounts);
}

async function main() {
  validateDefinitions();
  assert.ok(process.env.JWT_SECRET && process.env.JWT_SECRET.length >= 64);
  const c = await mysql.createConnection({
    host: '127.0.0.1',
    port,
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database,
    connectTimeout: 5000,
    timezone: 'Z',
  });
  let tokens;
  try {
    const [[target]] = await c.query(
      'SELECT DATABASE() AS databaseName,@@port AS port,@@datadir AS dataDir',
    );
    assert.equal(target.databaseName, database);
    assert.equal(Number(target.port), port);
    assert.equal(
      normalizeWindowsPath(target.dataDir),
      expectedDataDir,
      'Solo se permite escribir en el datadir aislado de exposición.',
    );

    const health = await fetch(`${apiBase}/health/reading-test-target`);
    assert.equal(health.status, 200, 'La API de exposición debe confirmar su destino de prueba.');
    const apiTarget = await health.json();
    assert.equal(apiTarget.database, database);
    assert.equal(Number(apiTarget.port), port);
    assert.equal(normalizeWindowsPath(apiTarget.dataDir), expectedDataDir);

    const [worlds] = await c.query(
      'SELECT id,codigo FROM aventura_mundo WHERE codigo IN (?,?,?,?,?)',
      ['M1', 'M2', 'M3', 'M4', 'M5'],
    );
    assert.equal(worlds.length, 5, 'Deben existir exactamente los cinco mundos oficiales.');
    const worldByCode = new Map(worlds.map((world) => [String(world.codigo), String(world.id)]));

    for (const [id, name, email, role] of [
      [authorId, 'Editor sintético demo Aventura', `${authorId}@example.invalid`, 'EDITOR'],
      [reviewerId, 'Revisor sintético demo Aventura', `${reviewerId}@example.invalid`, 'REVISOR'],
    ]) {
      const [[account]] = await c.execute('SELECT email FROM iam_cuenta_adulta WHERE id=?', [id]);
      if (!account) {
        await c.execute(
          "INSERT INTO iam_cuenta_adulta(id,nombre,email,password_hash,estado,email_verificado_en) VALUES (?,?,?,'!demo-only-no-login','ACTIVA',UTC_TIMESTAMP(6))",
          [id, name, email],
        );
      } else assert.equal(account.email, email, 'El ID editorial sintético ya está ocupado.');
      await c.execute('INSERT IGNORE INTO iam_cuenta_rol(cuenta_id,rol_codigo) VALUES (?,?)', [
        id,
        role,
      ]);
    }

    for (const [id, accountId] of [
      [authorSessionId, authorId],
      [reviewerSessionId, reviewerId],
    ]) {
      await c.execute(
        `INSERT INTO iam_refresh_token
         (id,cuenta_id,token_hash,vence_en,ultima_actividad_en,contexto,mfa_verificada)
         VALUES (?,?,?,DATE_ADD(UTC_TIMESTAMP(6),INTERVAL 2 HOUR),UTC_TIMESTAMP(6),'ADULTO',TRUE)
         ON DUPLICATE KEY UPDATE token_hash=VALUES(token_hash),vence_en=VALUES(vence_en),
          revocado_en=NULL,ultima_actividad_en=VALUES(ultima_actividad_en),mfa_verificada=TRUE`,
        [id, accountId, createHash('sha256').update(randomBytes(32)).digest('hex')],
      );
    }
    const tokenFor = (sub, sid) =>
      jwt.sign({ sub, sid, tipo: 'ADULTO' }, process.env.JWT_SECRET, {
        algorithm: 'HS256',
        expiresIn: '2h',
        issuer: 'lectoaventura',
        audience: 'lectoaventura-app',
      });
    tokens = {
      author: tokenFor(authorId, authorSessionId),
      reviewer: tokenFor(reviewerId, reviewerSessionId),
    };

    async function api(method, route, body, token, expected = 200) {
      const response = await fetch(`${apiBase}${route}`, {
        method,
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...(body ? { 'Content-Type': 'application/json' } : {}),
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
      const text = await response.text();
      assert.equal(
        response.status,
        expected,
        `${method} ${route}: HTTP ${response.status} ${text}`,
      );
      return text ? JSON.parse(text) : {};
    }

    const seededReadings = [];
    for (const story of stories) {
      const [[existing]] = await c.execute(
        `SELECT l.id AS readingId,v.id AS versionId,v.estado,v.autor_id AS authorId
         FROM contenido_version_lectura v JOIN contenido_lectura l ON l.id=v.lectura_id
         WHERE v.titulo=? ORDER BY v.numero DESC LIMIT 1`,
        [story.title],
      );
      let readingId = existing?.readingId;
      let versionId = existing?.versionId;
      let state = existing?.estado;
      if (existing)
        assert.equal(String(existing.authorId), authorId, 'El borrador demo tiene otro autor.');

      if (!existing) {
        const draft = await api(
          'POST',
          '/biblioteca/admin/borradores',
          {
            titulo: story.title,
            autor: 'LectoAventura · contenido sintético de demostración',
            rangoEdad: 'R2',
            dificultad: 2,
            tematica: story.theme,
            tipoTexto: 'CUENTO',
            habilidad: story.skill,
            licencia: license,
            parrafos: story.paragraphs,
          },
          tokens.author,
          201,
        );
        readingId = draft.id;
        versionId = draft.versionId;
        state = draft.estado;
      }

      const [[activityCount]] = await c.execute(
        `SELECT COUNT(*) AS total FROM contenido_item WHERE version_id=? AND habilidad=? AND modalidad='SELECCION'`,
        [versionId, story.skill],
      );
      if (Number(activityCount.total) === 0 && state === 'BORRADOR') {
        await api(
          'POST',
          `/biblioteca/admin/${versionId}/actividades`,
          {
            momento: 'DESPUES',
            modalidad: 'SELECCION',
            habilidad: story.skill,
            enunciado: story.question,
            instrucciones: 'Elige la opción que mejor responde según el cuento.',
            explicacion: story.explanation,
            parrafoPista: 1,
            opciones: story.options,
            correctas: [story.correct],
            pistas: story.hints,
          },
          tokens.author,
          201,
        );
      } else
        // Las versiones completas (demo:seed-cuentos-completos) agregan más preguntas del mundo.
        assert.ok(
          Number(activityCount.total) >= 1,
          'La lectura demo debe tener una pregunta objetivo.',
        );

      if (state === 'BORRADOR') {
        await api('POST', `/biblioteca/admin/${versionId}/revision`, {}, tokens.author, 201);
        state = 'EN_REVISION';
      }
      if (state === 'EN_REVISION') {
        await api('POST', `/biblioteca/admin/${versionId}/publicar`, {}, tokens.reviewer, 201);
        state = 'PUBLICADO';
      }
      assert.equal(
        state,
        'PUBLICADO',
        'El cuento de demostración debe quedar publicado en la base aislada.',
      );

      const [[mission]] = await c.execute(
        'SELECT id,mundo_id AS worldId FROM aventura_mision WHERE titulo=?',
        [story.mission],
      );
      let missionId = mission?.id;
      if (mission) {
        assert.equal(String(mission.worldId), worldByCode.get(story.world));
        const [[link]] = await c.execute(
          'SELECT COUNT(*) AS total,MAX(lectura_id) AS readingId FROM aventura_mision_lectura WHERE mision_id=?',
          [missionId],
        );
        assert.equal(Number(link.total), 1, 'La misión demo debe tener solo un cuento.');
        assert.equal(
          String(link.readingId),
          String(readingId),
          'La misión demo debe tener su cuento propio.',
        );
      } else {
        const created = await api(
          'POST',
          '/biblioteca/admin/misiones',
          { titulo: story.mission, mundoId: worldByCode.get(story.world), lecturaIds: [readingId] },
          tokens.author,
          201,
        );
        missionId = created.id;
      }
      seededReadings.push({
        world: story.world,
        readingId: String(readingId),
        missionId: String(missionId),
      });
    }

    for (const [code, name, description, world] of badges) {
      const expectedRule = { tipo: 'MUNDO_COMPLETADO', mundo: world };
      const [[existing]] = await c.execute(
        'SELECT regla FROM gamificacion_insignia WHERE codigo=?',
        [code],
      );
      if (existing) {
        const rule =
          typeof existing.regla === 'string' ? JSON.parse(existing.regla) : existing.regla;
        assert.deepEqual(rule, expectedRule, `La regla de ${code} no coincide.`);
      } else {
        const { randomUUID } = require('node:crypto');
        await c.execute(
          'INSERT INTO gamificacion_insignia(id,codigo,nombre,descripcion,regla) VALUES (?,?,?,?,?)',
          [randomUUID(), code, name, description, JSON.stringify(expectedRule)],
        );
      }
    }

    assert.equal(new Set(seededReadings.map((entry) => entry.readingId)).size, stories.length);
    assert.equal(new Set(seededReadings.map((entry) => entry.missionId)).size, stories.length);
    const [counts] = await c.query(
      `SELECT m.codigo,COUNT(DISTINCT CASE WHEN mi.titulo LIKE 'DEMO · %' THEN mi.id END) AS missions
       FROM aventura_mundo m LEFT JOIN aventura_mision mi ON mi.mundo_id=m.id
       WHERE m.codigo IN ('M1','M2','M3','M4','M5') GROUP BY m.codigo ORDER BY m.codigo`,
    );
    for (const world of counts)
      assert.equal(Number(world.missions), 3, `${world.codigo} requiere tres misiones demo.`);
    const [[badgeCount]] = await c.query(
      "SELECT COUNT(*) AS total FROM gamificacion_insignia WHERE codigo LIKE 'DEMO_MUNDO_%'",
    );
    assert.equal(Number(badgeCount.total), 5);
    console.log(
      'PASS: quince cuentos y misiones sintéticos únicos; tres misiones DEMO por mundo; cinco insignias técnicas demo.',
    );
    console.log(
      'Los cuentos y las insignias están marcados como DEMO y no tienen validación pedagógica.',
    );
  } finally {
    if (tokens) {
      await c.execute(
        'UPDATE iam_refresh_token SET revocado_en=UTC_TIMESTAMP(6) WHERE id IN (?,?)',
        [authorSessionId, reviewerSessionId],
      );
    }
    await c.end();
  }
}

if (process.argv.includes('--content-only')) {
  try {
    validateDefinitions();
    console.log(
      'PASS: 15 historias únicas; distribución 3/3/3/3/3; habilidades compatibles; pistas sin respuesta literal.',
    );
  } catch (error) {
    console.error(`FAIL validación del contenido demo: ${error.message}`);
    process.exitCode = 1;
  }
} else {
  main().catch((error) => {
    console.error(`FAIL demo de aventura: ${error.message}`);
    process.exitCode = 1;
  });
}
