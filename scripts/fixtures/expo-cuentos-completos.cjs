// Versiones completas de los 15 cuentos DEMO de la aventura (tres por mundo).
// Contenido original de demostración: no equivale a validación pedagógica externa.
// v2: mismas historias y actividades con ilustraciones de cuento mejoradas.
// v3: edad y dificultad crecen con cada mundo, para que los filtros de la biblioteca tengan cuentos.
const revision = 'expo-cuentos-completos-20261110-v3';
const worldLevel = {
  M1: { range: 'R1', difficulty: 1 },
  M2: { range: 'R1', difficulty: 2 },
  M3: { range: 'R2', difficulty: 3 },
  M4: { range: 'R3', difficulty: 4 },
  M5: { range: 'R3', difficulty: 5 },
};
const worldSkills = {
  M1: ['LIT', 'VOC'],
  M2: ['INF'],
  M3: ['LIT', 'INF'],
  M4: ['CRI', 'ARG'],
  M5: ['LIT', 'INF', 'VOC', 'CRI', 'ARG'],
};
const q = (skill, question, answer, distractors, evidence, explanation) => ({
  skill,
  question,
  options: [answer, ...distractors],
  correct: [0],
  evidence,
  explanation,
});
const lines = (...paragraphs) =>
  paragraphs.flatMap((sentences, index) => sentences.map((text) => [index + 1, text]));

const stories = [
  {
    world: 'M1',
    title: '[DEMO TÉCNICO MISIONES] La libreta del huerto',
    scene: 'huerto',
    alt: 'Una libreta abierta junto a una regadera y plantas de tomate en el huerto.',
    lines: lines(
      [
        'Al abrir el huerto escolar, Inés encontró una libreta junto a la regadera.',
        'En la primera página, su abuelo había escrito: «Riega los tomates los martes y los viernes».',
      ],
      [
        'El martes, Inés echó agua a las plantas y anotó la fecha.',
        'Después guardó la libreta en el cajón azul para que no se mojara.',
      ],
      [
        'El jueves, las hojas de los tomates amanecieron caídas y un poco secas.',
        'Inés abrió la libreta y descubrió una nota en la última página: «Si hace mucho calor, riega también por la tarde».',
        'Ese día el sol quemaba, así que llenó la regadera otra vez.',
      ],
      [
        'El viernes, las hojas estaban firmes y verdes.',
        'Inés escribió en la libreta: «Hoy aprendí a mirar las plantas, no solo el calendario».',
        'Luego dibujó un tomate rojo junto a la fecha.',
      ],
    ),
    intro: [
      'Según el título, ¿qué objeto será importante en el cuento?',
      'Una libreta',
      'Un balón',
      'Una bicicleta',
    ],
    questions: [
      q(
        'LIT',
        '¿Qué días había que regar los tomates, según el abuelo?',
        'Los martes y los viernes',
        ['Los lunes y los jueves', 'Todos los días'],
        [2],
        'En la primera página, el abuelo escribió que los tomates se riegan los martes y los viernes.',
      ),
      q(
        'LIT',
        '¿Dónde guardó Inés la libreta para que no se mojara?',
        'En el cajón azul',
        ['Debajo de la regadera', 'En su mochila'],
        [4],
        'El segundo párrafo dice que Inés guardó la libreta en el cajón azul para que no se mojara.',
      ),
      q(
        'VOC',
        'Las hojas «amanecieron caídas». ¿Qué quiere decir?',
        'Que en la mañana estaban dobladas hacia abajo',
        ['Que se cayeron del árbol en la noche', 'Que brillaban mucho'],
        [5],
        '«Amanecieron» indica cómo estaban al comenzar el día; «caídas» quiere decir dobladas hacia abajo.',
      ),
      q(
        'LIT',
        '¿Qué hizo Inés el jueves al ver las hojas secas?',
        'Leyó la nota y volvió a regar',
        ['Cortó las hojas secas', 'Esperó hasta el viernes'],
        [6, 7],
        'Inés leyó la nota de la última página y, como hacía calor, llenó otra vez la regadera.',
      ),
    ],
    sequence: [
      'Inés encontró la libreta del abuelo.',
      'Las hojas de los tomates se veían secas.',
      'Inés regó otra vez y las hojas quedaron firmes.',
    ],
    sequenceEvidence: [1, 5, 8],
  },
  {
    world: 'M1',
    title: '[DEMO TÉCNICO MISIONES] El estanque sereno',
    scene: 'estanque',
    alt: 'Una barca de juguete flota en un estanque tranquilo que refleja las nubes.',
    lines: lines(
      [
        'Antes de abrir el vivero, Tomás miró el estanque.',
        'El agua estaba serena: su superficie casi no se movía y reflejaba las nubes.',
      ],
      [
        'Tomás dejó una barca de juguete sobre el agua.',
        'Al mediodía, la encontró cerca del borde, sin que se hubiera volcado.',
      ],
      [
        'Por la tarde, el viento empezó a soplar con fuerza.',
        'El agua se agitó y formó pequeñas olas que golpeaban las piedras.',
        'La barca se balanceaba de un lado a otro, como si bailara.',
      ],
      [
        'Tomás la sacó con cuidado y la secó con su pañuelo.',
        '—Mañana, cuando el estanque vuelva a estar sereno, navegarás otra vez —le dijo.',
        'Luego cerró el vivero y regó las últimas plantas.',
      ],
    ),
    intro: [
      'Según el título, ¿qué lugar aparece en el cuento?',
      'Un estanque',
      'Un desierto',
      'Una montaña nevada',
    ],
    questions: [
      q(
        'VOC',
        '¿Qué significa «serena» en este cuento?',
        'Tranquila y casi quieta',
        ['Oscura y muy profunda', 'Caliente y con burbujas'],
        [2],
        'El texto explica que el agua serena casi no se movía y reflejaba las nubes, es decir, estaba tranquila.',
      ),
      q(
        'LIT',
        '¿Dónde encontró Tomás la barca al mediodía?',
        'Cerca del borde del estanque',
        ['En el fondo del agua', 'Dentro del vivero'],
        [4],
        'El segundo párrafo dice que al mediodía la encontró cerca del borde, sin volcarse.',
      ),
      q(
        'VOC',
        'El agua «se agitó». ¿Qué le pasó al agua?',
        'Se movió mucho',
        ['Se volvió verde', 'Se quedó congelada'],
        [6],
        'Con el viento, el agua se agitó y formó olas: se movió mucho.',
      ),
      q(
        'LIT',
        '¿Qué hizo Tomás con la barca cuando llegó el viento?',
        'La sacó y la secó con su pañuelo',
        ['La dejó navegando sola', 'La regaló a otro niño'],
        [8],
        'El último párrafo cuenta que Tomás sacó la barca con cuidado y la secó con su pañuelo.',
      ),
    ],
    sequence: [
      'Tomás puso la barca en el agua tranquila.',
      'El viento formó pequeñas olas.',
      'Tomás sacó la barca y la secó.',
    ],
    sequenceEvidence: [3, 6, 8],
  },
  {
    world: 'M1',
    title: '[DEMO TÉCNICO MISIONES] El aviso de la biblioteca',
    scene: 'biblioteca',
    alt: 'Estantes de colores con libros ordenados y un aviso en la pared de la biblioteca.',
    lines: lines(
      [
        'En la biblioteca, Lina leyó un aviso: «Los libros de ciencia van en el estante verde».',
        'Tenía tres libros en su carrito y quería ordenarlos antes de la hora de salida.',
      ],
      [
        'Lina llevó los libros hasta el estante señalado y colocó los tres juntos.',
        'Luego anotó el título de cada uno en la hoja de préstamos.',
      ],
      [
        'Entonces vio un cuarto libro olvidado sobre una mesa: era un atlas de los océanos.',
        'No sabía si era de ciencia o de geografía, así que leyó la etiqueta del lomo.',
        'La etiqueta decía «Geografía» y tenía un círculo naranja.',
      ],
      [
        'Lina buscó el estante con la marca naranja y guardó allí el atlas.',
        'La bibliotecaria sonrió: —Leer las señales ayuda a que todos encuentren lo que buscan.',
        'Lina salió a tiempo y con el carrito vacío.',
      ],
    ),
    intro: [
      'Según el título, ¿qué leerá alguien en este cuento?',
      'Un aviso',
      'Una carta de un pirata',
      'Un menú de restaurante',
    ],
    questions: [
      q(
        'LIT',
        '¿En qué estante van los libros de ciencia?',
        'En el estante verde',
        ['En el estante azul', 'En el estante naranja'],
        [1],
        'El aviso que leyó Lina decía que los libros de ciencia van en el estante verde.',
      ),
      q(
        'LIT',
        '¿Qué libro encontró Lina sobre una mesa?',
        'Un atlas de los océanos',
        ['Un cuento de dragones', 'Un diccionario'],
        [5],
        'El tercer párrafo dice que Lina vio un atlas de los océanos olvidado sobre una mesa.',
      ),
      q(
        'VOC',
        'El «lomo» de un libro es...',
        'La parte del costado donde va el título',
        ['La última página', 'El dibujo de la portada'],
        [6, 7],
        'Lina leyó la etiqueta del lomo: es el costado del libro que se ve cuando está en el estante.',
      ),
      q(
        'LIT',
        '¿Cómo supo Lina dónde guardar el atlas?',
        'Leyó la etiqueta y buscó la marca naranja',
        ['Le preguntó a un compañero', 'Lo dejó en el estante verde'],
        [7, 8],
        'La etiqueta tenía un círculo naranja, y Lina buscó el estante con esa misma marca.',
      ),
    ],
    sequence: [
      'Lina ordenó los libros de ciencia.',
      'Encontró un atlas olvidado.',
      'Guardó el atlas en el estante naranja.',
    ],
    sequenceEvidence: [3, 5, 8],
  },
  {
    world: 'M2',
    title: '[DEMO TÉCNICO MISIONES] La huella junto al porche',
    scene: 'huellas',
    alt: 'Huellas de patitas mojadas van desde un charco hasta el porche de una casa.',
    lines: lines(
      [
        'Después de la lluvia, unas huellas mojadas iban desde el charco hasta el porche.',
        'Junto a la puerta, Nala sacudía sus patas húmedas.',
      ],
      [
        'La familia encontró gotas en la toalla que colgaba del gancho.',
        'Nala se acomodó en su manta mientras el sol secaba el camino.',
      ],
      [
        'Más tarde, Pablo buscó su pelota roja y no la encontró en el patio.',
        'Vio un rastro de barro que llegaba hasta la manta de Nala.',
        'Nala movía la cola y miraba a Pablo con ojos brillantes.',
      ],
      [
        'Pablo levantó una esquina de la manta y allí estaba la pelota, llena de barro.',
        '—Ya sé quién quería jugar —dijo riendo.',
        'Lavaron la pelota juntos y salieron a jugar al jardín.',
      ],
    ),
    intro: [
      'Según el título, ¿qué pista podría aparecer en el cuento?',
      'Una huella',
      'Una corona',
      'Un cohete',
    ],
    questions: [
      q(
        'INF',
        '¿Qué es lo más probable que hizo Nala antes de llegar al porche?',
        'Cruzó el charco',
        ['Durmió dentro de la casa', 'Se bañó en la tina'],
        [1, 2],
        'Las huellas mojadas iban del charco al porche, y Nala tenía las patas húmedas: había cruzado el charco.',
      ),
      q(
        'INF',
        '¿Por qué había gotas en la toalla?',
        'La familia secó a Nala con ella',
        ['Llovió dentro de la casa', 'La toalla estaba recién lavada'],
        [2, 3],
        'Nala llegó mojada y después aparecieron gotas en la toalla: la usaron para secarla.',
      ),
      q(
        'INF',
        '¿Quién se llevó la pelota roja?',
        'Nala',
        ['El viento', 'Un vecino'],
        [6, 8],
        'El rastro de barro llegaba hasta la manta de Nala, y la pelota estaba escondida debajo.',
      ),
      q(
        'INF',
        '¿Cómo se sentía Nala cuando Pablo llegó?',
        'Contenta y con ganas de jugar',
        ['Asustada y triste', 'Muy cansada'],
        [7, 9],
        'Nala movía la cola con ojos brillantes y Pablo dijo que alguien quería jugar.',
      ),
    ],
    sequence: [
      'Nala cruzó el charco y llegó al porche.',
      'La pelota roja desapareció del patio.',
      'Pablo encontró la pelota bajo la manta.',
    ],
    sequenceEvidence: [1, 5, 8],
  },
  {
    world: 'M2',
    title: '[DEMO TÉCNICO MISIONES] Los papeles del taller',
    scene: 'taller',
    alt: 'Una ventana abierta con la cortina movida por el viento y hojas volando en un taller.',
    lines: lines(
      [
        'Cuando Bruno volvió al taller, la ventana seguía abierta.',
        'La cortina se movía hacia adentro y varias hojas estaban en el suelo.',
      ],
      [
        'Bruno cerró la ventana y puso las hojas bajo un libro.',
        'Entonces la cortina dejó de moverse.',
      ],
      [
        'Al ordenar las hojas, notó que faltaba el plano de su carrito de madera.',
        'Miró por la ventana y vio un papel enredado en las ramas del árbol.',
        'El papel tenía dibujadas cuatro ruedas y una flecha.',
      ],
      [
        'Bruno buscó una escoba larga y bajó el papel con cuidado.',
        'Desde ese día, antes de salir, revisa siempre la ventana.',
        'Además, coloca una piedra pintada sobre sus papeles para que no vuelen.',
      ],
    ),
    intro: [
      'Según el título, ¿dónde ocurrirá el cuento?',
      'En un taller',
      'En una piscina',
      'En la luna',
    ],
    questions: [
      q(
        'INF',
        '¿Qué hizo que las hojas terminaran en el suelo?',
        'El viento entró por la ventana',
        ['Bruno las tiró al jugar', 'Un gato las empujó'],
        [1, 2],
        'La ventana estaba abierta y la cortina se movía hacia adentro: el viento entraba y tiró las hojas.',
      ),
      q(
        'INF',
        '¿Por qué la cortina dejó de moverse?',
        'Porque Bruno cerró la ventana',
        ['Porque Bruno la amarró', 'Porque se rompió'],
        [3, 4],
        'Después de que Bruno cerró la ventana, el viento ya no entraba y la cortina se quedó quieta.',
      ),
      q(
        'INF',
        '¿Qué era el papel enredado en el árbol?',
        'El plano del carrito de madera',
        ['Una cometa', 'Una carta de un amigo'],
        [5, 6, 7],
        'Faltaba el plano del carrito, y el papel del árbol tenía dibujadas cuatro ruedas.',
      ),
      q(
        'INF',
        '¿Qué aprendió Bruno de lo que pasó?',
        'A cerrar la ventana y sujetar sus papeles',
        ['A trepar árboles', 'A dibujar ruedas'],
        [9, 10],
        'Ahora revisa la ventana antes de salir y pone una piedra sobre sus papeles para que no vuelen.',
      ),
    ],
    sequence: [
      'El viento tiró las hojas al suelo.',
      'Bruno vio el plano en el árbol.',
      'Bruno bajó el papel con una escoba.',
    ],
    sequenceEvidence: [2, 6, 8],
  },
  {
    world: 'M2',
    title: '[DEMO TÉCNICO MISIONES] La espera bajo el techo',
    scene: 'quiosco',
    alt: 'Un quiosco con techo bajo la lluvia y un arco iris que aparece detrás de los edificios.',
    lines: lines(
      [
        'Al comenzar la lluvia, Eva intentó abrir su paraguas, pero tenía una varilla rota.',
        'Entonces Eva y Leo corrieron hasta el techo del quiosco, que sobresalía sobre la vereda.',
      ],
      [
        'Esperaron allí mientras las gotas golpeaban el techo como tambores.',
        'El señor del quiosco les ofreció dos galletas de anís.',
      ],
      [
        'Cuando el agua paró, salieron con cuidado.',
        'Sus chaquetas estaban secas y el cielo empezaba a aclararse.',
        'En la esquina, un arco iris aparecía detrás de los edificios.',
      ],
      [
        'Leo le dijo a Eva: —Mañana arreglamos tu paraguas con cinta.',
        'Eva sonrió y guardó el paraguas roto en la mochila.',
        'Caminaron a casa contando los colores del arco iris.',
      ],
    ),
    intro: [
      'Según el título, ¿qué harán los personajes?',
      'Esperar en un lugar protegido',
      'Correr una carrera',
      'Nadar en el mar',
    ],
    questions: [
      q(
        'INF',
        '¿Por qué Eva y Leo corrieron al quiosco?',
        'Porque llovía y el paraguas no servía',
        ['Porque querían comprar juguetes', 'Porque hacía mucho sol'],
        [1, 2],
        'El paraguas tenía una varilla rota y empezaba a llover, así que buscaron un techo.',
      ),
      q(
        'INF',
        '¿Por qué sus chaquetas seguían secas?',
        'Esperaron bajo el techo hasta que paró la lluvia',
        ['Las chaquetas eran nuevas', 'No llovió en la vereda'],
        [3, 5, 6],
        'Se quedaron bajo el techo mientras llovía y salieron cuando el agua paró.',
      ),
      q(
        'INF',
        '¿Cómo era el señor del quiosco?',
        'Amable',
        ['Enojón', 'Distraído'],
        [4],
        'El señor les ofreció galletas a los niños que se protegían de la lluvia: fue amable.',
      ),
      q(
        'INF',
        '¿Qué quiere hacer Leo para ayudar a Eva?',
        'Reparar el paraguas al día siguiente',
        ['Comprarle una chaqueta', 'Prestarle su bicicleta'],
        [8],
        'Leo propone arreglar el paraguas con cinta al día siguiente.',
      ),
    ],
    sequence: [
      'Eva descubrió que su paraguas estaba roto.',
      'Esperaron bajo el techo del quiosco.',
      'Salieron y vieron un arco iris.',
    ],
    sequenceEvidence: [1, 3, 7],
  },
  {
    world: 'M3',
    title: '[DEMO TÉCNICO MISIONES] El turno de las semillas',
    scene: 'macetas',
    alt: 'Macetas con brotes verdes junto a una ventana soleada del vivero.',
    lines: lines(
      [
        'En el vivero, un cartel indicaba que el equipo azul sembraría girasoles el lunes.',
        'El equipo rojo sembraría habas el miércoles.',
      ],
      [
        'El jueves, ambos equipos revisaron sus macetas.',
        'En la libreta, Rosa escribió que las habas ya tenían dos hojas pequeñas.',
      ],
      [
        'Las macetas de girasoles, en cambio, seguían sin brotes.',
        'Rosa notó que estaban junto a la pared, donde casi no llegaba el sol.',
        'El equipo azul movió sus macetas cerca de la ventana.',
      ],
      [
        'Una semana después, de cada maceta salía un tallo verde que miraba hacia la luz.',
        'Rosa anotó la fecha y dibujó los brotes en la libreta.',
        'Ambos equipos celebraron con un aplauso.',
      ],
    ),
    intro: [
      'Según el título, ¿qué se va a sembrar en el cuento?',
      'Semillas',
      'Piedras',
      'Botones',
    ],
    questions: [
      q(
        'LIT',
        '¿Qué equipo sembró habas?',
        'El equipo rojo',
        ['El equipo azul', 'El equipo verde'],
        [2],
        'El cartel decía que el equipo rojo sembraría habas el miércoles.',
      ),
      q(
        'LIT',
        '¿Qué escribió Rosa sobre las habas el jueves?',
        'Que ya tenían dos hojas pequeñas',
        ['Que estaban secas', 'Que eran de color rojo'],
        [4],
        'En la libreta, Rosa escribió que las habas ya tenían dos hojas pequeñas.',
      ),
      q(
        'INF',
        '¿Por qué los girasoles no tenían brotes?',
        'Les faltaba luz del sol',
        ['Les sobraba agua', 'Nadie los había sembrado'],
        [5, 6],
        'Las macetas estaban junto a la pared, donde casi no llegaba el sol.',
      ),
      q(
        'INF',
        '¿Qué muestra que mover las macetas fue buena idea?',
        'Salieron tallos verdes que miraban hacia la luz',
        ['Las macetas se rompieron', 'El cartel cambió de color'],
        [7, 8],
        'Después de moverlas cerca de la ventana, de cada maceta salió un tallo verde.',
      ),
    ],
    sequence: [
      'El equipo azul sembró girasoles.',
      'Rosa notó que los girasoles no tenían brotes.',
      'Los tallos crecieron cerca de la ventana.',
    ],
    sequenceEvidence: [1, 5, 8],
  },
  {
    world: 'M3',
    title: '[DEMO TÉCNICO MISIONES] El sendero del mapa',
    scene: 'sendero',
    alt: 'Un sendero entre árboles sube hasta un mirador con vista a un lago azul.',
    lines: lines(
      [
        'El mapa del parque mostraba que el sendero del norte llegaba al lago.',
        'Al inicio, un letrero avisaba que ese sendero estaba cerrado porque reparaban el puente.',
      ],
      [
        'Mara miró el mapa otra vez y eligió el camino del oeste.',
        'Desde allí se oía el agua y un letrero pequeño decía «Mirador del lago».',
      ],
      [
        'El camino subía entre árboles y piedras cubiertas de musgo.',
        'A mitad de la subida, Mara encontró un banco y descansó.',
        'Bebió agua y revisó el mapa para confirmar que iba bien.',
      ],
      [
        'Al llegar al mirador, vio el lago azul y, al fondo, a los obreros arreglando el puente.',
        'Mara sacó su cuaderno y dibujó el paisaje.',
        'De regreso, marcó en el mapa el camino del oeste con una estrella.',
      ],
    ),
    intro: [
      'Según el título, ¿qué objeto ayudará al personaje?',
      'Un mapa',
      'Una linterna mágica',
      'Una cometa',
    ],
    questions: [
      q(
        'INF',
        '¿Por qué Mara tomó el camino del oeste?',
        'El sendero del norte estaba cerrado y el del oeste llevaba al mirador',
        ['El camino del oeste era más corto', 'Su amiga la esperaba en el oeste'],
        [2, 3, 4],
        'El letrero decía que el sendero del norte estaba cerrado, y el del oeste llevaba al «Mirador del lago».',
      ),
      q(
        'LIT',
        '¿Qué había en el camino de subida?',
        'Árboles y piedras con musgo',
        ['Puestos de comida', 'Un río sin puente'],
        [5],
        'El tercer párrafo dice que el camino subía entre árboles y piedras cubiertas de musgo.',
      ),
      q(
        'LIT',
        '¿Qué vio Mara desde el mirador?',
        'El lago y a los obreros arreglando el puente',
        ['Una feria con juegos', 'Un tren pasando'],
        [8],
        'Desde el mirador vio el lago azul y, al fondo, a los obreros reparando el puente.',
      ),
      q(
        'INF',
        '¿Por qué Mara marcó el camino con una estrella?',
        'Para recordar que fue un buen camino',
        ['Porque se había perdido', 'Para borrarlo del mapa'],
        [8, 10],
        'El camino la llevó al mirador; la estrella le recuerda que es una buena ruta.',
      ),
    ],
    sequence: [
      'Mara leyó que el sendero del norte estaba cerrado.',
      'Descansó en un banco a mitad de la subida.',
      'Dibujó el lago desde el mirador.',
    ],
    sequenceEvidence: [2, 6, 9],
  },
  {
    world: 'M3',
    title: '[DEMO TÉCNICO MISIONES] El registro de las cajas',
    scene: 'cajas',
    alt: 'Dos cajas de libros con etiquetas verde y amarilla en la biblioteca.',
    lines: lines(
      [
        'El lunes, Omar pegó una etiqueta verde en la caja de libros de animales.',
        'También pegó una etiqueta amarilla en la caja de cuentos de viajes.',
      ],
      [
        'El martes, su compañera Sofía llevó la caja amarilla al aula.',
        'Omar dejó la caja verde en la biblioteca para ordenarla después.',
      ],
      [
        'El miércoles, la profesora pidió un libro sobre ballenas.',
        'Omar recordó las etiquetas y fue directo a la biblioteca.',
        'Abrió la caja verde y encontró el libro en pocos segundos.',
      ],
      [
        'La clase leyó que las ballenas cantan para comunicarse.',
        'Sofía propuso poner etiquetas a todas las cajas del aula.',
        'Desde entonces, nadie pierde tiempo buscando libros.',
      ],
    ),
    intro: ['Según el título, ¿qué objetos aparecerán en el cuento?', 'Cajas', 'Barcos', 'Pelotas'],
    questions: [
      q(
        'LIT',
        '¿Qué caja quedó en la biblioteca?',
        'La caja de libros de animales',
        ['La caja de cuentos de viajes', 'La caja de juguetes'],
        [1, 4],
        'La caja verde era la de animales, y Omar la dejó en la biblioteca.',
      ),
      q(
        'LIT',
        '¿Qué libro pidió la profesora?',
        'Un libro sobre ballenas',
        ['Un libro de cocina', 'Un cuento de viajes'],
        [5],
        'El tercer párrafo dice que la profesora pidió un libro sobre ballenas.',
      ),
      q(
        'INF',
        '¿Por qué Omar encontró el libro tan rápido?',
        'Porque sabía qué etiqueta tenía cada caja',
        ['Porque el libro estaba sobre la mesa', 'Porque Sofía se lo dio'],
        [6, 7],
        'Omar recordó las etiquetas: las ballenas son animales, así que buscó en la caja verde.',
      ),
      q(
        'INF',
        '¿Qué aprendió la clase con las etiquetas?',
        'Que ordenar ayuda a encontrar las cosas',
        ['Que las cajas verdes son mejores', 'Que no hay que leer libros'],
        [9, 10],
        'Sofía propuso etiquetar todas las cajas y desde entonces nadie pierde tiempo buscando.',
      ),
    ],
    sequence: [
      'Omar pegó etiquetas a las cajas.',
      'La profesora pidió un libro sobre ballenas.',
      'Sofía propuso etiquetar todas las cajas.',
    ],
    sequenceEvidence: [1, 5, 9],
  },
  {
    world: 'M4',
    title: '[DEMO TÉCNICO MISIONES] El cartel de la plaza',
    scene: 'feria',
    alt: 'Puestos de colores de una feria en la plaza, con banderines y un cartel de anuncio.',
    lines: lines(
      [
        'El cartel del barrio decía: «La feria empieza a las cuatro de la tarde».',
        'Debajo, una vecina escribió: «Será la feria más divertida del año».',
      ],
      [
        'Las familias llegaron a la plaza a las cuatro.',
        'Los puestos abrieron poco después y ofrecieron frutas y juegos.',
      ],
      [
        'Joaquín probó el juego de lanzar aros y ganó una pelota.',
        'Su hermana Ana dijo que la mejor parte era la música.',
        'Joaquín pensaba que lo mejor eran los juegos.',
      ],
      [
        'Su abuela les explicó que los dos daban opiniones distintas y que ambas valían.',
        'Lo que nadie podía discutir era que la feria terminó a las ocho.',
        'Al día siguiente, Joaquín escribió en el cartel: «Me gustaron los aros».',
      ],
    ),
    intro: [
      'Según el título, ¿dónde estará el cartel?',
      'En la plaza',
      'En el fondo del mar',
      'En una nave espacial',
    ],
    questions: [
      q(
        'CRI',
        '¿Cuál afirmación se puede comprobar directamente con el cartel?',
        'La feria empieza a las cuatro',
        ['Será la feria más divertida', 'Todas las familias estarán felices'],
        [1, 2],
        'La hora se puede comprobar; «la más divertida» es lo que piensa una vecina.',
      ),
      q(
        'CRI',
        '«La mejor parte era la música». ¿Qué es esta frase?',
        'Una opinión de Ana',
        ['Un dato del cartel', 'Una regla de la feria'],
        [6],
        'Ana dice lo que a ella le gustó más: es su opinión.',
      ),
      q(
        'CRI',
        '¿Qué dato no se puede discutir, según el cuento?',
        'Que la feria terminó a las ocho',
        ['Que la música era lo mejor', 'Que los aros eran aburridos'],
        [9],
        'El cuento dice que nadie podía discutir la hora en que terminó la feria: es un hecho.',
      ),
      q(
        'ARG',
        '¿Por qué la abuela dice que las dos opiniones valían?',
        'Porque cada uno disfrutó algo distinto de la feria',
        ['Porque Ana y Joaquín dijeron lo mismo', 'Porque el cartel lo ordenaba'],
        [6, 7, 8],
        'Ana prefirió la música y Joaquín los juegos: cada opinión cuenta lo que vivió cada uno.',
      ),
    ],
    sequence: [
      'Las familias llegaron a la plaza a las cuatro.',
      'Ana y Joaquín dieron sus opiniones.',
      'Joaquín escribió en el cartel lo que le gustó.',
    ],
    sequenceEvidence: [3, 6, 10],
  },
  {
    world: 'M4',
    title: '[DEMO TÉCNICO MISIONES] La banca del patio',
    scene: 'banca',
    alt: 'Una banca de madera recién pintada de celeste en el patio del colegio.',
    lines: lines(
      [
        'La banca del patio tenía la pintura gastada, pero sus tablas estaban firmes y no se movían.',
        'El grupo conversó si debía repararla o comprar otra.',
      ],
      [
        'Lucía propuso lijar la pintura vieja y aplicar una capa nueva.',
        'Dijo que así cuidarían los materiales que todavía servían.',
      ],
      [
        'Martín prefería comprar una banca de plástico de colores.',
        'Pero la directora recordó que el presupuesto del aula era pequeño.',
        'Además, la banca de madera había sido construida por los abuelos del barrio.',
      ],
      [
        'El grupo votó y eligió la idea de Lucía.',
        'Durante el fin de semana, lijaron y pintaron la banca de color celeste.',
        'El lunes, todos se sentaron en ella para leer un cuento.',
      ],
    ),
    intro: [
      'Según el título, ¿qué objeto será importante?',
      'Una banca',
      'Un avión',
      'Un sombrero',
    ],
    questions: [
      q(
        'ARG',
        '¿Qué razón del cuento apoya mejor la propuesta de Lucía?',
        'Las tablas siguen firmes y pueden volver a usarse',
        ['La pintura gastada se ve bonita', 'Las bancas nuevas son incómodas'],
        [1, 3, 4],
        'Lucía quiere cuidar lo que todavía sirve, y las tablas estaban firmes.',
      ),
      q(
        'ARG',
        '¿Qué dato hace difícil la idea de Martín?',
        'El presupuesto del aula era pequeño',
        ['A nadie le gustan los colores', 'El patio era muy grande'],
        [5, 6],
        'Comprar una banca nueva cuesta dinero, y la directora recordó que había poco presupuesto.',
      ),
      q(
        'CRI',
        '¿Por qué la banca de madera era especial para el barrio?',
        'La construyeron los abuelos del barrio',
        ['Era la más alta del patio', 'La compraron ayer'],
        [7],
        'El cuento dice que la banca había sido construida por los abuelos del barrio.',
      ),
      q(
        'CRI',
        '¿Fue buena la decisión del grupo? ¿Qué lo muestra?',
        'Sí, porque arreglaron la banca y todos la usaron',
        ['No, porque la banca se rompió', 'No, porque nadie la usó'],
        [9, 10],
        'Después de pintarla, el lunes todos se sentaron en ella para leer: la decisión funcionó.',
      ),
    ],
    sequence: [
      'El grupo vio la pintura gastada de la banca.',
      'Votaron por la idea de Lucía.',
      'Pintaron la banca de celeste.',
    ],
    sequenceEvidence: [1, 8, 9],
  },
  {
    world: 'M4',
    title: '[DEMO TÉCNICO MISIONES] El aviso del canal',
    scene: 'canal',
    alt: 'Un canal de agua tranquila con una regla de medición y una pizarra informativa.',
    lines: lines(
      [
        'Algunas personas comentaron que el canal se desbordaría esa tarde.',
        'A las ocho, el equipo municipal midió el nivel del agua y lo encontró por debajo de la marca de alerta.',
      ],
      [
        'En la pizarra del barrio, el equipo publicó la medida y su hora.',
        'También indicó que volvería a revisar el nivel al mediodía.',
      ],
      [
        'Camila escuchó el rumor y se preocupó por su huerto junto al canal.',
        'Su papá le mostró la pizarra y le explicó que una medida vale más que un comentario.',
        'Al mediodía, la nueva medida seguía por debajo de la alerta.',
      ],
      [
        'Camila decidió no mover sus plantas.',
        'Por la tarde no hubo desborde y el canal corrió tranquilo.',
        'Camila contó a sus amigos que, antes de creer algo, conviene buscar pruebas.',
      ],
    ),
    intro: [
      'Según el título, ¿qué tipo de mensaje aparecerá?',
      'Un aviso',
      'Una canción',
      'Una receta',
    ],
    questions: [
      q(
        'CRI',
        '¿Qué información es la prueba más directa sobre el nivel del canal?',
        'La medida tomada por el equipo municipal a las ocho',
        ['Lo que comentaron algunas personas', 'El color del cielo'],
        [1, 2],
        'La medida se tomó en el canal y se puede comprobar; los comentarios no traen pruebas.',
      ),
      q(
        'CRI',
        '¿Por qué una medida vale más que un comentario?',
        'Porque la medida se comprueba y el comentario no',
        ['Porque los comentarios son más largos', 'Porque la pizarra es grande'],
        [6],
        'El papá explica que una medida es una prueba; un comentario puede ser solo un rumor.',
      ),
      q(
        'ARG',
        '¿Qué razón tuvo Camila para no mover sus plantas?',
        'La medida del mediodía seguía por debajo de la alerta',
        ['Sus amigos se lo pidieron', 'Las plantas eran muy pesadas'],
        [7, 8],
        'La nueva medida mostraba que no había peligro, así que Camila no movió sus plantas.',
      ),
      q(
        'CRI',
        '¿Qué enseñanza deja el cuento?',
        'Antes de creer algo, conviene buscar pruebas',
        ['Los rumores siempre son ciertos', 'No hay que tener huertos'],
        [10],
        'Al final, Camila cuenta lo que aprendió: buscar pruebas antes de creer un rumor.',
      ),
    ],
    sequence: [
      'Algunas personas dijeron que el canal se desbordaría.',
      'Camila vio la medida en la pizarra.',
      'El canal corrió tranquilo por la tarde.',
    ],
    sequenceEvidence: [1, 6, 9],
  },
  {
    world: 'M5',
    title: '[DEMO TÉCNICO MISIONES] La página marcada',
    scene: 'nido',
    alt: 'Un libro de aves con una cinta azul y un nido de barro de hornero sobre un poste.',
    lines: lines(
      [
        'En la biblioteca, Elena encontró un libro sobre aves.',
        'Puso una cinta azul en la página que describía cómo construye su nido el hornero.',
      ],
      [
        'Al final de la tarde, devolvió el libro en el carrito de ciencias.',
        'Guardó la cinta en el bolsillo para usarla después.',
      ],
      [
        'Camino a casa, vio un nido de barro redondo en lo alto de un poste.',
        'Tenía una entrada curva, como una pequeña puerta de horno.',
        'Elena recordó lo que había leído y supo que era el nido de un hornero.',
      ],
      [
        'Al día siguiente, volvió a la biblioteca y pidió otra vez el libro.',
        'Usó la cinta azul para marcar una nueva página sobre los colibríes.',
        'Ahora quiere descubrir cuántos nidos puede encontrar en su barrio.',
      ],
    ),
    intro: [
      'Según el título, ¿qué tendrá algo especial?',
      'Una página',
      'Una bicicleta',
      'Una ventana',
    ],
    questions: [
      q(
        'LIT',
        '¿Qué tema describía la página marcada con la cinta azul?',
        'Cómo construye su nido el hornero',
        ['Cómo vuelan los aviones', 'Qué comen los peces'],
        [2],
        'Elena marcó la página que describía cómo construye su nido el hornero.',
      ),
      q(
        'VOC',
        'El nido tenía una entrada «curva». ¿Cómo era?',
        'Doblada, no recta',
        ['Muy grande y cuadrada', 'Cerrada con llave'],
        [6],
        'Algo curvo tiene forma doblada, como la puerta redondeada de un horno.',
      ),
      q(
        'INF',
        '¿Cómo supo Elena que era un nido de hornero?',
        'Recordó lo que había leído en el libro',
        ['Se lo dijo un vecino', 'Vio un cartel en el poste'],
        [2, 7],
        'Elena había leído sobre el nido del hornero y lo reconoció al verlo.',
      ),
      q(
        'CRI',
        '¿Qué muestra que a Elena le gusta aprender?',
        'Volvió por el libro y quiere buscar más nidos',
        ['Perdió la cinta azul', 'Nunca más fue a la biblioteca'],
        [8, 10],
        'Elena regresó por el libro, marcó otra página y quiere descubrir más nidos en su barrio.',
      ),
    ],
    sequence: [
      'Elena marcó la página del hornero.',
      'Vio un nido de barro en un poste.',
      'Marcó una nueva página sobre colibríes.',
    ],
    sequenceEvidence: [2, 5, 9],
  },
  {
    world: 'M5',
    title: '[DEMO TÉCNICO MISIONES] La brújula de la biblioteca',
    scene: 'mapas',
    alt: 'Una mesa con mapas abiertos y una brújula antigua en la sala de mapas.',
    lines: lines(
      [
        'El cartel de la biblioteca indicaba que la sala de mapas estaba al final del pasillo azul.',
        'Al llegar, Nico vio una puerta cerrada y escuchó voces en la sala contigua.',
      ],
      [
        'Una flecha en la pared decía «Sala de mapas →».',
        'Nico siguió esa flecha y encontró una mesa con mapas abiertos.',
      ],
      [
        'Sobre la mesa había una brújula antigua con la aguja temblorosa.',
        'La bibliotecaria le explicó que la aguja siempre señala el norte.',
        'Nico giró la brújula y la aguja volvió a apuntar al mismo lado.',
      ],
      [
        'Con la brújula, Nico ubicó en el mapa el colegio y su casa.',
        'Descubrió que su casa quedaba al norte del colegio.',
        'Antes de irse, dibujó un mapa del barrio con una rosa de los vientos.',
      ],
    ),
    intro: [
      'Según el título, ¿qué objeto aparecerá?',
      'Una brújula',
      'Una guitarra',
      'Una cuchara',
    ],
    questions: [
      q(
        'INF',
        '¿Qué indican juntas la flecha y la mesa con mapas?',
        'Nico encontró la sala donde podía consultar mapas',
        ['La biblioteca estaba cerrada', 'Nico se había perdido'],
        [3, 4],
        'La flecha señalaba la sala de mapas y allí había mapas abiertos: Nico llegó al lugar correcto.',
      ),
      q(
        'LIT',
        '¿Hacia dónde señala siempre la aguja de la brújula?',
        'Hacia el norte',
        ['Hacia la puerta', 'Hacia el sur'],
        [6],
        'La bibliotecaria explicó que la aguja siempre señala el norte.',
      ),
      q(
        'VOC',
        'La aguja estaba «temblorosa». ¿Qué significa?',
        'Que se movía un poco',
        ['Que estaba rota', 'Que era de chocolate'],
        [5, 7],
        'Algo tembloroso se mueve un poco, como la aguja antes de quedarse fija.',
      ),
      q(
        'ARG',
        '¿Qué prueba que Nico aprendió a usar la brújula?',
        'Ubicó su casa al norte del colegio en el mapa',
        ['Guardó la brújula en su mochila', 'Cerró la puerta de la sala'],
        [8, 9],
        'Usó la brújula para orientarse en el mapa y descubrir dónde quedaba su casa.',
      ),
    ],
    sequence: [
      'Nico siguió la flecha hasta la sala de mapas.',
      'La bibliotecaria le explicó cómo funciona la brújula.',
      'Nico dibujó un mapa de su barrio.',
    ],
    sequenceEvidence: [3, 6, 10],
  },
  {
    world: 'M5',
    title: '[DEMO TÉCNICO MISIONES] El puente de papel',
    scene: 'puente',
    alt: 'Un puente de papel doblado en acordeón sostiene bloques de colores sobre dos libros.',
    lines: lines(
      [
        'En el reto del aula, dos equipos hicieron puentes de papel.',
        'El puente de Ana sostuvo seis bloques; el de Luis sostuvo tres antes de doblarse.',
      ],
      [
        'Ana explicó que había doblado el papel en forma de acordeón.',
        'El grupo decidió probar el mismo diseño con hojas de distintos tamaños.',
      ],
      [
        'Luis dobló su papel como acordeón y volvió a probar.',
        'Esta vez su puente sostuvo siete bloques.',
        'Todos aplaudieron y Ana chocó la mano con Luis.',
      ],
      [
        'La profesora preguntó por qué los dobleces hacían el puente más fuerte.',
        'Luis respondió que los pliegues reparten el peso, como las varillas de un paraguas.',
        'Al final, escribieron en la pizarra: «Probar, mirar y mejorar».',
      ],
    ),
    intro: [
      'Según el título, ¿de qué material será el puente?',
      'De papel',
      'De piedra',
      'De hielo',
    ],
    questions: [
      q(
        'LIT',
        '¿Cuántos bloques sostuvo al inicio el puente de Ana?',
        'Seis bloques',
        ['Tres bloques', 'Diez bloques'],
        [2],
        'El primer párrafo dice que el puente de Ana sostuvo seis bloques.',
      ),
      q(
        'ARG',
        '¿Qué conclusión está mejor apoyada por los resultados?',
        'El diseño en acordeón hizo los puentes más fuertes',
        ['El papel de Luis estaba fallado', 'Los bloques eran muy livianos'],
        [3, 5, 6],
        'Con el diseño en acordeón, el puente de Luis pasó de tres a siete bloques.',
      ),
      q(
        'INF',
        '¿Cómo se sintió el grupo cuando el puente de Luis sostuvo siete bloques?',
        'Contento y orgulloso',
        ['Aburrido', 'Enojado'],
        [7],
        'Todos aplaudieron y Ana chocó la mano con Luis: estaban contentos.',
      ),
      q(
        'CRI',
        '¿Qué significa la frase «Probar, mirar y mejorar»?',
        'Que se aprende intentando y corrigiendo',
        ['Que nunca hay que equivocarse', 'Que solo gana el más rápido'],
        [10],
        'El grupo probó, vio qué funcionaba y mejoró su puente: así se aprende.',
      ),
    ],
    sequence: [
      'El puente de Luis se dobló con tres bloques.',
      'Luis usó el diseño en acordeón.',
      'El puente de Luis sostuvo siete bloques.',
    ],
    sequenceEvidence: [2, 5, 6],
  },
];

/** Antes, durante y después de leer, con habilidades del propio mundo y alternativas rotadas. */
function activities(story) {
  const skillsOfWorld = worldSkills[story.world];
  const rotated = story.questions.map((item, index) => {
    const offset = (index + 1) % item.options.length;
    return {
      ...item,
      moment: 'DESPUES',
      options: [...item.options.slice(offset), ...item.options.slice(0, offset)],
      correct: item.correct.map((i) => (i - offset + item.options.length) % item.options.length),
    };
  });
  rotated[0] = { ...rotated[0], moment: 'DURANTE', anchor: Math.max(...rotated[0].evidence) };
  return [
    {
      moment: 'ANTES',
      skill: skillsOfWorld[0],
      question: story.intro[0],
      options: story.intro.slice(1),
      correct: [0],
      explanation: `El título «${story.title.replace('[DEMO TÉCNICO MISIONES] ', '')}» da esa pista.`,
      evidence: [],
    },
    ...rotated,
    {
      moment: 'DESPUES',
      skill: skillsOfWorld[0],
      modality: 'ORDENAMIENTO',
      question: 'Ordena lo que pasó al inicio, en el medio y al final.',
      options: [story.sequence[2], story.sequence[0], story.sequence[1]],
      order: [1, 2, 0],
      evidence: story.sequenceEvidence,
      explanation: story.sequence.join(' '),
    },
  ];
}

function validateStories() {
  const assert = require('node:assert/strict');
  assert.equal(stories.length, 15);
  assert.equal(new Set(stories.map((s) => s.title)).size, 15);
  for (const story of stories) {
    const allowed = worldSkills[story.world];
    assert.ok(allowed, story.title);
    assert.ok(story.lines.length >= 9, `${story.title}: texto corto`);
    assert.equal(new Set(story.lines.map(([p]) => p)).size, 4, `${story.title}: cuatro párrafos`);
    const prompts = new Set();
    for (const a of activities(story)) {
      assert.ok(allowed.includes(a.skill), `${story.title}: habilidad ${a.skill} fuera del mundo`);
      assert.ok(!prompts.has(a.question), `Pregunta repetida: ${a.question}`);
      prompts.add(a.question);
      assert.ok(a.explanation.length >= 30, `Explicación corta: ${a.question}`);
      assert.equal(new Set(a.options).size, a.options.length, `Opciones repetidas: ${a.question}`);
      for (const n of a.correct || a.order || []) assert.ok(a.options[n]);
      for (const n of a.evidence)
        assert.ok(story.lines[n - 1], `Evidencia fuera del cuento: ${a.question}`);
      if (a.moment === 'DURANTE') assert.ok(a.evidence.every((n) => n <= a.anchor));
    }
  }
  return {
    stories: stories.length,
    activities: stories.reduce((n, s) => n + activities(s).length, 0),
  };
}

module.exports = { revision, worldSkills, worldLevel, stories, activities, validateStories };
