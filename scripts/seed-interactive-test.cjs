const { randomUUID: uuid } = require('node:crypto');
const { connect, database } = require('./interactive-test-config.cjs');

function activities(title, count) {
  const seed = title.includes('semilla'),
    river = title.includes('río');
  const focus = seed ? 'Una semilla' : river ? 'Un río' : 'Un faro';
  const sequence = seed
    ? ['Luna encuentra una semilla.', 'Luna la planta y la riega.', 'Aparece una hoja verde.']
    : river
      ? [
          'Alma encuentra un mapa.',
          'La comunidad organiza una limpieza.',
          'El río refleja el cielo rosado.',
        ]
      : [
          'Los niños ven el faro apagado.',
          'Los niños buscan ayuda y una linterna.',
          'Los barcos llegan seguros.',
        ];
  const endEvidence = seed ? 3 : river ? 3 : count;
  return [
    {
      moment: 'ANTES',
      skill: 'VOC',
      question: 'Mira el título. ¿Qué elemento será importante?',
      options: [focus, 'Un tren espacial', 'Un castillo de hielo'],
      correct: [0],
      explanation:
        'El título presenta ' +
        focus.toLowerCase() +
        ', que nos da una primera pista sobre el cuento.',
    },
    {
      moment: 'DURANTE',
      anchor: 1,
      skill: 'LIT',
      question: seed
        ? '¿Qué encontró Luna junto al camino?'
        : river
          ? '¿Dónde estaba dibujado el mapa?'
          : '¿Qué problema tenía el faro?',
      options: seed
        ? ['Una campana', 'Una semilla', 'Una bufanda']
        : river
          ? ['En una hoja de plátano', 'En una pared', 'En una botella']
          : ['Estaba apagado', 'Estaba bajo el agua', 'No tenía puerta'],
      correct: [seed ? 1 : 0],
      explanation: seed
        ? 'El primer párrafo dice que Luna encontró una semilla junto al camino.'
        : river
          ? 'Al inicio se cuenta que Alma encontró un mapa dibujado en una hoja de plátano.'
          : 'El primer párrafo dice que el faro estaba apagado y los barcos no encontrarían el puerto.',
    },
    {
      moment: 'DURANTE',
      anchor: river ? 3 : 2,
      skill: 'INF',
      question: seed
        ? '¿Por qué la ardilla quiere que planten la semilla?'
        : river
          ? '¿Por qué los niños avisaron a la comunidad en vez de recoger residuos solos?'
          : '¿Por qué los niños buscaron ayuda?',
      options: seed
        ? [
            'Para que pueda crecer en su lugar',
            'Para esconderla para siempre',
            'Para convertirla en una piedra',
          ]
        : river
          ? [
              'Para actuar con ayuda y protección',
              'Para ensuciar más el río',
              'Porque el mapa no tenía colores',
            ]
          : [
              'Porque necesitaban una solución para orientar a los barcos',
              'Porque querían alejar a los barcos',
              'Para apagar todas las luces',
            ],
      correct: [0],
      explanation: seed
        ? 'La ardilla dice que la semilla pertenece al bosque. Podemos deducir que plantarla le permitirá crecer allí.'
        : river
          ? 'El relato dice que no tocaron los residuos y organizaron la limpieza con guantes y sacos. Pedir ayuda permite cuidarse.'
          : 'El faro no funcionaba y los barcos necesitaban encontrar el puerto. Buscar ayuda les permitió encontrar una solución.',
    },
    {
      moment: 'DESPUES',
      skill: 'LIT',
      multiple: true,
      question: seed
        ? 'Elige los dos personajes que participan en la historia.'
        : river
          ? 'Elige las dos acciones que ayudaron a cuidar el río.'
          : 'Elige los dos niños que colaboran en la historia.',
      options: seed
        ? ['Luna', 'La ardilla', 'Un dragón']
        : river
          ? ['Organizar una limpieza', 'Colocar letreros para cuidar el río', 'Arrojar más bolsas']
          : ['Mateo', 'Sara', 'Un pirata'],
      correct: [0, 1],
      explanation: seed
        ? 'Luna y la ardilla colaboran para plantar la semilla.'
        : river
          ? 'La comunidad organiza una limpieza y coloca letreros para cuidar el río.'
          : 'Mateo y Sara colaboran para ayudar a los barcos.',
    },
    {
      moment: 'DESPUES',
      skill: 'LIT',
      modality: 'ORDENAMIENTO',
      question: 'Ordena lo que pasó al inicio, en el desarrollo y al final.',
      options: [sequence[2], sequence[0], sequence[1]],
      order: [1, 2, 0],
      explanation: sequence.join(' '),
    },
    {
      moment: 'DESPUES',
      skill: 'INF',
      modality: 'EVIDENCIA',
      question: seed
        ? 'Encuentra la parte que demuestra que Luna cuidó la semilla.'
        : river
          ? 'Encuentra la parte que demuestra que la comunidad protegió el río.'
          : 'Encuentra la parte que demuestra que los barcos recibieron ayuda.',
      evidence: endEvidence,
      explanation: seed
        ? 'La parte donde Luna planta y riega la semilla muestra cómo la cuida.'
        : river
          ? 'La jornada de limpieza con guantes, sacos y letreros es evidencia del cuidado del río.'
          : 'La parte final dice que los barcos llegaron seguros después de encender la luz.',
    },
    {
      moment: 'DESPUES',
      skill: 'ARG',
      type: 'DEFIENDE_RESPUESTA',
      question: seed
        ? '¿Qué acción ayuda a una semilla a crecer?'
        : river
          ? '¿Qué acción ayuda a mantener seguro y limpio el río?'
          : '¿Qué acción ayuda a resolver el problema de los barcos?',
      options: seed
        ? ['Plantarla y cuidarla', 'Guardarla sin agua para siempre']
        : river
          ? ['Pedir ayuda y cuidar el lugar entre todos', 'Recoger objetos peligrosos sin ayuda']
          : ['Colaborar y buscar una luz', 'Ignorar el faro apagado'],
      correct: [0],
      justification: [
        'Porque esa acción responde al problema que aparece en la historia.',
        'Porque es la primera opción de la lista.',
      ],
      explanation:
        'La decisión se apoya en el problema y en lo que hicieron los personajes. Explicar esa relación ayuda a defender una respuesta.',
    },
    {
      moment: 'DESPUES',
      skill: 'CRI',
      modality: 'ESCRITURA',
      question: seed
        ? '¿Qué piensas de la decisión de Luna? ¿Qué harías tú para cuidar una planta?'
        : river
          ? '¿Qué piensas de la decisión de pedir ayuda? Explica una idea para cuidar un lugar cercano.'
          : '¿Qué piensas de la colaboración de los niños? ¿Qué harías tú y por qué?',
      explanation:
        'Una opinión se comprende mejor cuando explicas tus razones y las relacionas con el cuento.',
    },
  ];
}

async function main() {
  const c = await connect();
  try {
    const [[selected]] = await c.query('SELECT DATABASE() name');
    if (selected.name !== database) throw Error('Destino no aislado');
    const [versions] = await c.query(
      "SELECT * FROM contenido_version_lectura WHERE estado='PUBLICADO' ORDER BY titulo",
    );
    const requiredPerSkill = { R1: 2, R2: 3, R3: 3 };
    const skills = ['LIT', 'INF', 'VOC', 'CRI', 'ARG'];
    const available = new Map();
    for (const old of versions) {
      const counts = available.get(old.rango_edad) || Object.fromEntries(skills.map((x) => [x, 0]));
      for (const activity of activities(old.titulo, 4)) {
        const modality = activity.modality || 'SELECCION';
        const type = activity.type || modality;
        if (modality === 'SELECCION' && type !== 'DEFIENDE_RESPUESTA' && activity.correct?.length)
          counts[activity.skill]++;
      }
      available.set(old.rango_edad, counts);
    }
    const supplements = new Map();
    const supplementedRanges = new Set();
    for (const old of versions) {
      if (supplementedRanges.has(old.rango_edad)) continue;
      supplementedRanges.add(old.rango_edad);
      const counts = available.get(old.rango_edad);
      const questions = [];
      for (const skill of skills) {
        const deficit = Math.max(0, requiredPerSkill[old.rango_edad] - counts[skill]);
        for (let i = 1; i <= deficit; i++) questions.push({ skill, number: i });
      }
      supplements.set(old.id, questions);
    }
    let created = 0;
    for (const old of versions) {
      const [[hasItems]] = await c.query(
        'SELECT COUNT(*) n FROM contenido_item WHERE version_id=?',
        [old.id],
      );
      if (hasItems.n > 0) continue;
      const [sentences] = await c.query(
        'SELECT * FROM contenido_oracion WHERE version_id=? ORDER BY orden',
        [old.id],
      );
      if (!sentences.length || !old.revisor_id) throw Error('Cuento de prueba incompleto');
      await c.beginTransaction();
      try {
        const version = uuid();
        const [[number]] = await c.query(
          'SELECT MAX(numero)+1 n FROM contenido_version_lectura WHERE lectura_id=?',
          [old.lectura_id],
        );
        await c.query(
          "INSERT INTO contenido_version_lectura(id,lectura_id,numero,autor_id,titulo,autor_credito,rango_edad,dificultad,tematica,tipo_texto,licencia,estado) VALUES (?,?,?,?,?,?,?,?,?,?,?,'BORRADOR')",
          [
            version,
            old.lectura_id,
            number.n,
            old.autor_id,
            old.titulo,
            old.autor_credito,
            old.rango_edad,
            old.dificultad,
            old.tematica,
            old.tipo_texto,
            old.licencia,
          ],
        );
        for (const skill of ['LIT', 'INF', 'VOC', 'CRI', 'ARG'])
          await c.query(
            'INSERT INTO contenido_version_habilidad(version_id,habilidad) VALUES (?,?)',
            [version, skill],
          );
        const sentenceIds = [];
        for (const s of sentences) {
          const id = uuid();
          sentenceIds.push(id);
          await c.query(
            'INSERT INTO contenido_oracion(id,version_id,orden,parrafo,texto) VALUES (?,?,?,?,?)',
            [id, version, s.orden, s.parrafo, s.texto],
          );
        }
        const [images] = await c.query('SELECT * FROM contenido_recurso WHERE version_id=?', [
          old.id,
        ]);
        for (const image of images)
          await c.query(
            'INSERT INTO contenido_recurso(id,version_id,tipo,uso,uri,texto_alternativo,bytes,mime) VALUES (?,?,?,?,?,?,?,?)',
            [
              uuid(),
              version,
              image.tipo,
              image.uso,
              image.uri,
              image.texto_alternativo,
              image.bytes,
              image.mime,
            ],
          );
        const diagnosticItems = [];
        for (const [index, a] of activities(old.titulo, sentences.length).entries()) {
          const activity = uuid(),
            item = uuid(),
            modality = a.modality || 'SELECCION',
            type = a.type || modality;
          await c.query(
            'INSERT INTO contenido_actividad(id,version_id,momento,tipo,orden,oracion_anclaje_id,instrucciones) VALUES (?,?,?,?,?,?,?)',
            [
              activity,
              version,
              a.moment,
              type,
              index + 1,
              a.anchor ? sentenceIds[a.anchor - 1] : null,
              a.multiple
                ? 'Elige todas las opciones que correspondan.'
                : modality === 'EVIDENCIA'
                  ? 'Toca las oraciones que apoyan tu respuesta.'
                  : 'Piensa con calma. Puedes volver al texto.',
            ],
          );
          await c.query(
            'INSERT INTO contenido_item(id,actividad_id,version_id,habilidad,modalidad,dificultad,enunciado,explicacion_modelada,orden) VALUES (?,?,?,?,?,?,?,?,1)',
            [item, activity, version, a.skill, modality, old.dificultad, a.question, a.explanation],
          );
          const ids = [];
          for (const [i, option] of (a.options || []).entries()) {
            const id = uuid();
            ids.push(id);
            await c.query(
              'INSERT INTO contenido_opcion_item(id,item_id,orden,texto) VALUES (?,?,?,?)',
              [id, item, i + 1, option],
            );
          }
          const key = { multiple: a.multiple || false };
          if (a.correct) key.correctas = a.correct.map((i) => ids[i]);
          if (a.order) key.orden = a.order.map((i) => ids[i]);
          if (a.justification) {
            key.justificaciones = a.justification.map((texto) => ({ id: uuid(), texto }));
            key.justificacionCorrecta = key.justificaciones[0].id;
          }
          if (ids.length)
            await c.query('INSERT INTO contenido_clave_item(item_id,clave) VALUES (?,?)', [
              item,
              JSON.stringify(key),
            ]);
          if (a.evidence)
            await c.query(
              'INSERT INTO contenido_clave_evidencia(item_id,oracion_id,version_id) VALUES (?,?,?)',
              [item, sentenceIds[a.evidence - 1], version],
            );
          const hints =
            a.moment === 'ANTES'
              ? [
                  'Observa las palabras del título.',
                  'Busca la palabra que nombra algo central en el título.',
                  'Compara cada opción con el título, sin adivinar por su posición.',
                ]
              : [
                  'Vuelve a leer la parte del cuento relacionada con la pregunta.',
                  'Busca qué hicieron los personajes y qué ocurrió después.',
                  'Compara tu idea con las palabras del texto y descarta lo que el relato no cuenta.',
                ];
          for (const [i, hint] of hints.entries())
            await c.query('INSERT INTO contenido_pista(id,item_id,nivel,texto) VALUES (?,?,?,?)', [
              uuid(),
              item,
              i + 1,
              hint,
            ]);
          if (modality === 'SELECCION' && type !== 'DEFIENDE_RESPUESTA' && a.correct?.length)
            diagnosticItems.push({ itemId: item, skill: a.skill, range: old.rango_edad });
        }
        for (const [index, question] of (supplements.get(old.id) || []).entries()) {
          const activity = uuid();
          const item = uuid();
          const correctOption = uuid();
          const distractorOption = uuid();
          await c.query(
            "INSERT INTO contenido_actividad(id,version_id,momento,tipo,orden,instrucciones) VALUES (?,?,'DESPUES','SELECCION',?,'Pregunta técnica sintética, exclusiva del banco de pruebas.')",
            [activity, version, 1000 + index],
          );
          await c.query(
            "INSERT INTO contenido_item(id,actividad_id,version_id,habilidad,modalidad,dificultad,enunciado,explicacion_modelada,orden) VALUES (?,?,?,?,'SELECCION',1,?,?,1)",
            [
              item,
              activity,
              version,
              question.skill,
              `Ítem de integración ${question.skill}-${question.number}; no usar con estudiantes.`,
              'Explicación técnica sintética para comprobar la corrección del diagnóstico; no es material pedagógico.',
            ],
          );
          await c.query(
            'INSERT INTO contenido_opcion_item(id,item_id,orden,texto) VALUES (?,?,1,?),(?,?,2,?)',
            [
              correctOption,
              item,
              'Opción técnica marcada correcta',
              distractorOption,
              item,
              'Opción técnica marcada incorrecta',
            ],
          );
          await c.query('INSERT INTO contenido_clave_item(item_id,clave) VALUES (?,?)', [
            item,
            JSON.stringify({ correctas: [correctOption] }),
          ]);
          await c.query('INSERT INTO contenido_pista(id,item_id,nivel,texto) VALUES (?,?,1,?)', [
            uuid(),
            item,
            'Pista técnica exclusiva de integración; no es material pedagógico.',
          ]);
          diagnosticItems.push({ itemId: item, skill: question.skill, range: old.rango_edad });
        }
        await c.query("UPDATE contenido_version_lectura SET estado='ARCHIVADO' WHERE id=?", [
          old.id,
        ]);
        await c.query("UPDATE contenido_version_lectura SET estado='EN_REVISION' WHERE id=?", [
          version,
        ]);
        await c.query(
          "UPDATE contenido_version_lectura SET estado='PUBLICADO',revisor_id=? WHERE id=?",
          [old.revisor_id, version],
        );
        for (const item of diagnosticItems)
          await c.query(
            'INSERT INTO diagnostico_banco_item(id,item_contenido_id,rango_edad,habilidad,activo) VALUES (?,?,?,?,TRUE)',
            [uuid(), item.itemId, item.range, item.skill],
          );
        await c.commit();
        created++;
      } catch (e) {
        await c.rollback();
        throw e;
      }
    }
    console.log(
      `Preparadas ${created} versiones interactivas en ${database}. Versiones anteriores conservadas; banco de diagnóstico sintético balanceado solo para pruebas.`,
    );
  } finally {
    await c.end();
  }
}
main().catch((e) => {
  console.error('No se completó la semilla aislada: ' + (e.code || e.message));
  process.exitCode = 1;
});
