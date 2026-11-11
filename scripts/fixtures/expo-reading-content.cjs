// Contenido original de demostración. No equivale a validación pedagógica externa.
// Cada respuesta cerrada se acompaña de su fundamento y de las oraciones del cuento.
// v2: mismo texto y preguntas con ilustraciones del mismo estilo que los cuentos de los mundos.
const revision = 'expo-contexto-20261110-v2';
const skills = ['LIT', 'INF', 'VOC', 'CRI', 'ARG'];
const question = (skill, prompt, answer, distractors, evidence, explanation) => ({
  skill,
  question: prompt,
  options: [answer, ...distractors],
  correct: [0],
  evidence,
  explanation,
  diagnostic: true,
  moment: 'DESPUES',
});
const stories = [
  {
    title: 'La semilla que quería conocer el bosque',
    range: 'R1',
    lines: [
      [
        1,
        'Luna encontró una semilla junto al camino. La guardó en su bolsillo para llevarla a casa.',
      ],
      [
        2,
        'Una ardilla asomó la cabeza. —La semilla pertenece al bosque —dijo—. ¿Me ayudas a plantarla?',
      ],
      [
        3,
        'Luna hizo un pequeño hoyo y la cubrió con tierra. Cada tarde la regó. Pronto apareció una hoja verde.',
      ],
      [4, '—Ahora el bosque tiene una nueva amiga —dijo Luna. La ardilla movió la cola, feliz.'],
    ],
    intro: [
      'Según el título, ¿quién quería conocer el bosque?',
      'Una semilla',
      'Una campana',
      'Una bufanda',
    ],
    questions: [
      question(
        'LIT',
        '¿Dónde encontró Luna la semilla?',
        'Junto al camino',
        ['Dentro de su casa', 'En el río'],
        [1],
        'El primer párrafo dice que Luna encontró la semilla junto al camino.',
      ),
      question(
        'LIT',
        '¿Qué apareció después de que Luna regara la semilla?',
        'Una hoja verde',
        ['Una piedra azul', 'Una campana'],
        [3],
        'Luna plantó y regó la semilla; después apareció una hoja verde.',
      ),
      question(
        'INF',
        '¿Por qué la ardilla pide que planten la semilla?',
        'Para que pueda crecer en el bosque',
        ['Para que Luna la guarde siempre', 'Para que se convierta en piedra'],
        [2, 3],
        'La ardilla dice que la semilla pertenece al bosque. Al plantarla y regarla, puede crecer allí.',
      ),
      question(
        'INF',
        '¿Cómo sabemos que la ardilla quedó contenta al final?',
        'Mueve la cola, feliz',
        ['Se esconde y no vuelve', 'Se lleva la semilla lejos'],
        [4],
        'El movimiento de la cola y la palabra «feliz» muestran que la ardilla está contenta.',
      ),
      question(
        'VOC',
        'La ardilla «asomó la cabeza». ¿Qué hizo?',
        'Dejó ver su cabeza',
        ['Se durmió', 'Cerró los ojos'],
        [2],
        '«Asomó» significa que dejó ver una parte de su cuerpo; aquí, la cabeza.',
      ),
      question(
        'VOC',
        '¿Qué significa que Luna «la regó»?',
        'Le echó agua a la semilla plantada',
        ['La pintó de verde', 'La guardó en el bolsillo'],
        [3],
        'Regar es echar agua a una planta o a la tierra donde se plantó una semilla.',
      ),
      question(
        'CRI',
        '¿Qué acción de Luna ayuda a la semilla a crecer?',
        'Plantarla y regarla',
        ['Dejarla siempre en el bolsillo', 'Cambiarle el nombre'],
        [1, 3],
        'La hoja aparece después de plantar y regar. Esa acción atiende lo que necesita la semilla.',
      ),
      question(
        'CRI',
        'Alguien dice: «Luna olvidó la semilla después de plantarla». ¿Qué muestra el cuento?',
        'La cuidó: la regaba cada tarde',
        ['La perdió junto al camino', 'Nunca la volvió a ver'],
        [3],
        'La frase «Cada tarde la regó» contradice la idea de que Luna la olvidó.',
      ),
      question(
        'ARG',
        '¿Qué razón demuestra que Luna cuidó la semilla?',
        'La regaba cada tarde',
        ['La semilla era pequeña', 'El camino estaba cerca'],
        [3],
        'Regarla cada tarde es una acción de cuidado. El tamaño o la ubicación no prueban ese cuidado.',
      ),
      question(
        'ARG',
        '¿Por qué Luna llama «nueva amiga» a la planta?',
        'Porque ahora crece y forma parte del bosque',
        ['Porque la planta le contó un secreto', 'Porque se llevó el bosque a casa'],
        [3, 4],
        'La hoja verde muestra que la semilla crece. Luna la considera una nueva habitante del bosque; no dice que hablara.',
      ),
    ],
    sequence: [
      'Luna encuentra una semilla.',
      'Luna la planta y la riega.',
      'Aparece una hoja verde.',
    ],
    sequenceEvidence: [1, 3],
    evidenceQuestion: 'Marca la parte que demuestra que Luna cuida la semilla.',
    evidence: [3],
    defense: [
      '¿Qué decisión de Luna ayuda a la semilla?',
      'Plantarla y cuidarla',
      'Dejarla en el bolsillo para siempre',
      'Porque la riega cada tarde y después aparece una hoja.',
      'Porque es la primera opción.',
    ],
    reflection: '¿Qué piensas de la decisión de Luna? Explica cómo cuidarías una planta.',
  },
  {
    title: 'El faro de las luciérnagas',
    range: 'R2',
    lines: [
      [
        1,
        'En una noche sin luna, Mateo y Sara vieron que el faro de la playa estaba apagado. Los barcos no encontrarían el puerto.',
      ],
      [
        2,
        'Los dos subieron la colina. La puerta estaba cerrada, pero una ventana pequeña seguía abierta. Dentro, una lámpara esperaba sin aceite.',
      ],
      [
        3,
        'Sara recordó que su abuelo guardaba una linterna. Mateo llamó a la casa mientras ella reunía luciérnagas en un frasco con agujeros.',
      ],
      [
        4,
        'La linterna volvió a encenderse. Las luciérnagas iluminaron el camino y los barcos llegaron seguros. Después, los niños las soltaron.',
      ],
    ],
    intro: [
      'Según el título, ¿qué construcción aparece en el cuento?',
      'Un faro',
      'Un castillo',
      'Una estación',
    ],
    questions: [
      question(
        'LIT',
        '¿Qué problema tenía el faro al comienzo?',
        'Estaba apagado',
        ['No tenía puerta', 'Estaba bajo el agua'],
        [1],
        'El primer párrafo dice que el faro de la playa estaba apagado.',
      ),
      question(
        'LIT',
        '¿Quién recordaba dónde había una linterna?',
        'Sara',
        ['Mateo', 'Un marinero'],
        [3],
        'Sara recordó que su abuelo guardaba una linterna.',
      ),
      question(
        'LIT',
        '¿Qué hicieron con las luciérnagas al final?',
        'Las soltaron',
        ['Las dejaron en el frasco', 'Las llevaron en un barco'],
        [4],
        'La última oración cuenta que los niños soltaron a las luciérnagas.',
      ),
      question(
        'INF',
        '¿Por qué era importante encontrar una luz?',
        'Los barcos necesitaban orientación para llegar al puerto',
        ['Los niños querían decorar la colina', 'El abuelo quería leer en la playa'],
        [1, 4],
        'Al principio, sin el faro, los barcos no encontrarían el puerto. Al final, con luz, llegaron seguros.',
      ),
      question(
        'INF',
        '¿Qué permite deducir que la lámpara no tenía aceite?',
        'No estaba lista para alumbrar como de costumbre',
        ['La puerta no tenía cerradura', 'Los barcos ya habían llegado'],
        [1, 2],
        'El faro estaba apagado y la lámpara no tenía aceite. Son pistas relacionadas con la falta de luz.',
      ),
      question(
        'INF',
        '¿Qué muestra que Mateo y Sara repartieron las tareas?',
        'Él llamó a casa mientras ella reunía luciérnagas',
        ['Los dos esperaron sin hacer nada', 'Cada uno se fue a un puerto distinto'],
        [3],
        'La palabra «mientras» relaciona dos acciones que hacen al mismo tiempo para ayudar.',
      ),
      question(
        'VOC',
        'En el cuento, ¿qué es una «colina»?',
        'Una elevación del terreno',
        ['Una habitación del faro', 'Una clase de barco'],
        [2],
        'Los niños «subieron la colina»: subieron por una elevación del terreno.',
      ),
      question(
        'VOC',
        '¿Qué quiere decir que las luciérnagas «iluminaron» el camino?',
        'Le dieron luz',
        ['Lo cerraron', 'Lo cubrieron con tierra'],
        [4],
        'Iluminar significa dar luz. Las luciérnagas ayudaron a alumbrar el camino.',
      ),
      question(
        'VOC',
        '¿Qué significa «puerto» en esta historia?',
        'Un lugar de llegada y salida de barcos',
        ['Una ventana del faro', 'Una lámpara con aceite'],
        [1, 4],
        'Los barcos necesitaban encontrar el puerto: el lugar al que podían llegar.',
      ),
      question(
        'CRI',
        '¿Qué valoración de la llamada de Mateo está mejor apoyada por el cuento?',
        'Fue útil buscar ayuda cuando faltaba luz',
        [
          'Fue inútil porque el faro ya estaba encendido',
          'Fue dañina porque hizo desaparecer el puerto',
        ],
        [1, 3, 4],
        'Había un problema de iluminación. Sara recordó la linterna y Mateo llamó para conseguir ayuda.',
      ),
      question(
        'CRI',
        'Alguien afirma: «Los niños dejaron encerradas a las luciérnagas». ¿Es fiel al final?',
        'No; el cuento dice que después las soltaron',
        ['Sí; quedaron en el frasco para siempre', 'Sí; los barcos se llevaron el frasco'],
        [4],
        'La última oración contradice esa afirmación: los niños soltaron a las luciérnagas.',
      ),
      question(
        'CRI',
        '¿Qué título alternativo resume mejor el problema y la solución?',
        'Una luz para llegar al puerto',
        ['La puerta que desapareció', 'Los barcos que nunca llegaron'],
        [1, 3, 4],
        'El problema era la falta de luz y la solución permitió a los barcos llegar seguros.',
      ),
      question(
        'ARG',
        '¿Qué hecho apoya la idea de que los niños colaboraron?',
        'Mateo llamó y Sara reunió luciérnagas',
        ['La noche no tenía luna', 'La puerta estaba cerrada'],
        [3],
        'Esas dos acciones muestran aportes de ambos niños a la solución. Los otros datos describen el lugar.',
      ),
      question(
        'ARG',
        '¿Qué dato prueba que la ayuda dio resultado?',
        'Los barcos llegaron seguros',
        ['La ventana era pequeña', 'Había una colina'],
        [4],
        'La llegada segura de los barcos demuestra que se resolvió el problema inicial.',
      ),
      question(
        'ARG',
        '¿Qué razón apoya que Sara recordara la linterna de su abuelo?',
        'Una fuente de luz podía ayudar con el faro apagado',
        ['Una linterna podía abrir el mar', 'El abuelo tenía que cambiar el nombre del puerto'],
        [1, 3],
        'El faro no alumbraba. Recordar una fuente de luz responde directamente a ese problema.',
      ),
    ],
    sequence: [
      'Los niños ven el faro apagado.',
      'Sara recuerda la linterna y Mateo llama.',
      'Los barcos llegan seguros.',
    ],
    sequenceEvidence: [1, 3, 4],
    evidenceQuestion: 'Marca la parte que demuestra que los barcos recibieron ayuda.',
    evidence: [4],
    defense: [
      '¿Qué acción responde al problema del faro apagado?',
      'Colaborar y buscar una luz',
      'Esperar sin pedir ayuda',
      'Porque los barcos necesitan luz para encontrar el puerto.',
      'Porque la colina tiene un nombre bonito.',
    ],
    reflection:
      '¿Qué piensas de la colaboración de Mateo y Sara? Explica tu opinión con una acción del cuento.',
  },
  {
    title: 'El faro de las luciérnagas: la colina iluminada',
    range: 'R2',
    lines: [
      [1, 'En una noche sin luna, Mateo y Sara vieron que el faro de la playa estaba apagado.'],
      [1, 'Los barcos no encontrarían el puerto.'],
      [2, 'Los dos subieron la colina.'],
      [2, 'Sara recordó que su abuelo guardaba una linterna y Mateo llamó para pedir ayuda.'],
      [3, 'Las luciérnagas iluminaron el camino.'],
      [
        3,
        'Cuando la linterna encendió el faro, los barcos llegaron seguros y los niños soltaron a las pequeñas luces.',
      ],
    ],
    intro: [
      'Según el título, ¿qué lugar quedó iluminado?',
      'La colina',
      'Un desierto',
      'Una estación',
    ],
    questions: [
      question(
        'LIT',
        '¿Quiénes vieron que el faro estaba apagado?',
        'Mateo y Sara',
        ['Alma y Nico', 'Luna y una ardilla'],
        [1],
        'La primera oración nombra a Mateo y Sara.',
      ),
      question(
        'LIT',
        '¿Quién guardaba una linterna?',
        'El abuelo de Sara',
        ['El capitán de un barco', 'Una vecina de Mateo'],
        [4],
        'Sara recordó que su abuelo guardaba una linterna.',
      ),
      question(
        'LIT',
        '¿Qué iluminaron las luciérnagas?',
        'El camino',
        ['El interior de una casa', 'El fondo del mar'],
        [5],
        'El texto dice exactamente que las luciérnagas iluminaron el camino.',
      ),
      question(
        'INF',
        '¿Por qué Mateo llamó para pedir ayuda?',
        'Necesitaban resolver la falta de luz del faro',
        ['Querían apagar todos los barcos', 'Habían perdido una semilla'],
        [1, 2, 4],
        'El faro estaba apagado y los barcos no encontrarían el puerto. La llamada busca ayuda ante ese problema.',
      ),
      question(
        'INF',
        '¿Qué se puede deducir sobre la luz del faro?',
        'Ayuda a que los barcos lleguen al puerto',
        ['Sirve para cerrar el camino', 'Hace que desaparezca la colina'],
        [2, 6],
        'Sin luz los barcos no encontrarían el puerto; cuando el faro se enciende, llegan seguros.',
      ),
      question(
        'INF',
        '¿A quiénes se refiere «las pequeñas luces» del final?',
        'A las luciérnagas',
        ['A los barcos', 'A los niños'],
        [5, 6],
        'La oración anterior presenta a las luciérnagas, que dan luz. Los niños las sueltan al final.',
      ),
      question(
        'VOC',
        '¿Qué significa «pedir ayuda» en la acción de Mateo?',
        'Solicitar que alguien colabore',
        ['Ordenar que todos se vayan', 'Dejar de intentar resolver algo'],
        [4],
        'Pedir ayuda es solicitar la colaboración de otra persona para afrontar una dificultad.',
      ),
      question(
        'VOC',
        '¿Qué significa «seguros» en «los barcos llegaron seguros»?',
        'Que llegaron sin daño',
        ['Que llegaron sin pasajeros', 'Que llegaron sin ninguna luz'],
        [6],
        'Aquí «seguros» describe una llegada sin daño; no habla de pasajeros ni de seguros de compra.',
      ),
      question(
        'VOC',
        '¿Qué es una «colina» en la frase «subieron la colina»?',
        'Una elevación del terreno',
        ['Un tipo de lámpara', 'Una parte del barco'],
        [3],
        'Una colina es una elevación del terreno, por eso los personajes la suben.',
      ),
      question(
        'CRI',
        '¿Qué resumen respeta lo que ocurre en este cuento?',
        'Los niños buscan ayuda y una luz permite la llegada de los barcos',
        ['Los niños se llevan el faro a casa', 'Los barcos nunca encuentran el puerto'],
        [1, 4, 6],
        'El resumen debe conservar el problema, la búsqueda de ayuda y la llegada segura del final.',
      ),
      question(
        'CRI',
        '¿Qué afirmación no se puede asegurar con este texto?',
        'Que los niños entraron por una ventana',
        ['Que Mateo pidió ayuda', 'Que las luciérnagas iluminaron el camino'],
        [3, 4, 5],
        'Esta versión no menciona una ventana. Sí cuenta la llamada de Mateo y la luz de las luciérnagas.',
      ),
      question(
        'CRI',
        '¿Qué decisión de los niños ayuda a resolver el problema?',
        'Buscar ayuda para conseguir luz',
        ['Ignorar el faro apagado', 'Impedir que los barcos lleguen'],
        [4, 6],
        'La búsqueda de ayuda aporta una luz y el desenlace muestra que los barcos llegaron seguros.',
      ),
      question(
        'ARG',
        '¿Qué hecho sirve para defender que la luz era necesaria?',
        'Al encenderse el faro, los barcos llegaron seguros',
        ['Los protagonistas se llamaban Mateo y Sara', 'La historia tiene tres párrafos'],
        [2, 6],
        'La relación entre encender el faro y la llegada segura apoya la importancia de la luz.',
      ),
      question(
        'ARG',
        '¿Qué dato apoya que los dos niños aportaron a la solución?',
        'Sara recordó la linterna y Mateo llamó',
        ['Los barcos estaban en el mar', 'La noche no tenía luna'],
        [4],
        'La misma oración describe una aportación de Sara y otra de Mateo.',
      ),
      question(
        'ARG',
        '¿Qué razón permite decir que las luciérnagas también ayudaron?',
        'Iluminaron el camino',
        ['Encerraron a los barcos', 'Abrieron una ventana'],
        [5],
        'El texto atribuye a las luciérnagas la iluminación del camino; no dice que abrieran ventanas.',
      ),
    ],
    sequence: [
      'Mateo y Sara ven el faro apagado.',
      'Sara recuerda la linterna y Mateo pide ayuda.',
      'Los barcos llegan seguros y sueltan las luciérnagas.',
    ],
    sequenceEvidence: [1, 4, 6],
    evidenceQuestion: 'Marca la oración que demuestra que los barcos llegaron sin daño.',
    evidence: [6],
    defense: [
      '¿Qué acción ayuda a los barcos en esta historia?',
      'Pedir ayuda para conseguir luz',
      'Dejar el faro apagado',
      'Porque la luz del faro permite orientarse hacia el puerto.',
      'Porque los barcos pueden caminar por la colina.',
    ],
    reflection:
      '¿Por qué crees que colaborar fue útil? Explica tu opinión usando una acción de Mateo o Sara.',
  },
  {
    title: 'El mapa del río brillante',
    range: 'R3',
    lines: [
      [
        1,
        'Alma encontró un mapa dibujado en una hoja de plátano. Marcaba una curva del río donde, según su abuela, el agua brillaba al amanecer.',
      ],
      [
        2,
        'Con su cuaderno, Alma anotó el nivel del agua y las aves que veía. Su amigo Nico observó que una orilla tenía bolsas y botellas atrapadas entre las raíces.',
      ],
      [
        3,
        'No tocaron los residuos. Avisaron a la comunidad y juntos organizaron una jornada de limpieza con guantes y sacos. También colocaron letreros para cuidar el río.',
      ],
      [
        4,
        'Al amanecer, el agua reflejó el cielo rosado. Alma dibujó el nuevo mapa: el tesoro no era oro, sino un río limpio que todos podían proteger.',
      ],
    ],
    intro: [
      'Según el título, ¿qué lugar será importante en el cuento?',
      'Un río',
      'Una estación',
      'Un castillo',
    ],
    questions: [
      question(
        'LIT',
        '¿Dónde estaba dibujado el primer mapa?',
        'En una hoja de plátano',
        ['En una pared', 'En una botella'],
        [1],
        'El primer párrafo dice que Alma encontró el mapa dibujado en una hoja de plátano.',
      ),
      question(
        'LIT',
        '¿Qué anotó Alma en su cuaderno?',
        'El nivel del agua y las aves que veía',
        ['El precio de las botellas', 'Los nombres de todos los vecinos'],
        [2],
        'El segundo párrafo precisa qué observaciones registró Alma: el nivel del agua y las aves.',
      ),
      question(
        'LIT',
        '¿Qué observó Nico entre las raíces?',
        'Bolsas y botellas atrapadas',
        ['Monedas de oro', 'Guantes nuevos'],
        [2],
        'Nico observó bolsas y botellas atrapadas entre las raíces de una orilla.',
      ),
      question(
        'INF',
        '¿Por qué avisaron a la comunidad antes de limpiar?',
        'Para afrontar el problema con ayuda y protección',
        ['Para que nadie viera el río', 'Porque querían vender el mapa'],
        [3],
        'No tocaron los residuos y luego organizaron una limpieza con guantes y sacos. Esas acciones muestran cuidado y colaboración.',
      ),
      question(
        'INF',
        '¿Para qué servirían los letreros después de la limpieza?',
        'Para recordar a las personas que cuidaran el río',
        ['Para esconder el nivel del agua', 'Para convertir las botellas en oro'],
        [3],
        'El cuento dice que colocaron letreros para cuidar el río. Se puede deducir que recuerdan cómo protegerlo.',
      ),
      question(
        'INF',
        '¿Qué cambia en la idea de «tesoro» al final?',
        'Alma reconoce el valor del río limpio para todos',
        ['Alma encuentra monedas entre las raíces', 'Nico decide quedarse con todo el río'],
        [4],
        'El final dice que el tesoro no era oro, sino un río limpio que todos podían proteger.',
      ),
      question(
        'VOC',
        '¿Qué significa «orilla» cuando Nico observa las bolsas?',
        'El borde del río',
        ['La parte más alta del cielo', 'El centro de una casa'],
        [2],
        'La orilla es el borde del río. Allí estaban las raíces con bolsas y botellas atrapadas.',
      ),
      question(
        'VOC',
        '¿A qué se refiere «residuos» en este cuento?',
        'A las bolsas y botellas desechadas',
        ['A las aves que anotó Alma', 'A los reflejos del cielo'],
        [2, 3],
        '«Residuos» retoma las bolsas y botellas que habían observado en la orilla.',
      ),
      question(
        'VOC',
        '¿Qué expresa «el agua reflejó el cielo rosado»?',
        'Que en el agua se veía la imagen del cielo',
        ['Que el agua pintó el cielo', 'Que el cielo cayó al río'],
        [4],
        'Reflejar es mostrar una imagen sobre una superficie. El agua mostraba los colores del cielo.',
      ),
      question(
        'CRI',
        '¿Qué decisión fue más prudente ante los residuos?',
        'Pedir ayuda y organizar la limpieza con protección',
        ['Recogerlos a solas sin observarlos', 'Ocultarlos debajo de las raíces'],
        [3],
        'La acción del cuento combina ayuda de la comunidad, guantes y sacos. Es la opción que contempla protección.',
      ),
      question(
        'CRI',
        'Alguien dice: «El río se limpió solo cuando amaneció». ¿Qué contradice esa idea?',
        'La comunidad había organizado una jornada de limpieza',
        ['El mapa estaba en una hoja de plátano', 'El cielo era rosado'],
        [3, 4],
        'El tercer párrafo cuenta una acción de limpieza realizada por la comunidad; el amanecer no es su causa.',
      ),
      question(
        'CRI',
        '¿Qué mensaje resume mejor la historia?',
        'Cuidar un lugar compartido es valioso y requiere colaboración',
        [
          'Un mapa solo sirve si lleva a monedas',
          'Basta con observar la basura para que desaparezca',
        ],
        [2, 3, 4],
        'La comunidad actúa para limpiar y el final valora el río como un tesoro que todos pueden proteger.',
      ),
      question(
        'ARG',
        '¿Qué evidencia respalda que hubo colaboración?',
        'La comunidad organizó la limpieza junto con los niños',
        ['El agua tenía un reflejo rosado', 'El mapa estaba dibujado en una hoja'],
        [3],
        'La expresión «juntos organizaron» muestra una acción compartida. Los otros detalles no prueban colaboración.',
      ),
      question(
        'ARG',
        '¿Qué razón apoya considerar el río limpio un tesoro?',
        'Es un lugar valioso que toda la comunidad puede proteger',
        [
          'Contiene oro escondido entre las raíces',
          'Pertenece únicamente a quien encontró el mapa',
        ],
        [4],
        'El final contrapone el oro a un río limpio que todos pueden proteger. Su valor es compartido.',
      ),
      question(
        'ARG',
        '¿Qué dato apoya que Alma observaba el entorno con atención?',
        'Anotó el nivel del agua y las aves en su cuaderno',
        ['Encontró un mapa ya dibujado', 'Oyó que el agua brillaba al amanecer'],
        [2],
        'Registrar el nivel del agua y las aves es una acción concreta de observación de Alma.',
      ),
    ],
    sequence: [
      'Alma encuentra un mapa.',
      'La comunidad organiza una limpieza.',
      'Alma dibuja un mapa que valora el río limpio.',
    ],
    sequenceEvidence: [1, 3, 4],
    evidenceQuestion: 'Marca la parte que demuestra que la comunidad actuó para proteger el río.',
    evidence: [3],
    defense: [
      '¿Qué decisión ayuda a cuidar el río sin exponerse a los residuos?',
      'Pedir ayuda y organizarse con protección',
      'Recoger todo a solas sin guantes',
      'Porque el cuento muestra una limpieza compartida con guantes y sacos.',
      'Porque el mapa tiene muchos colores.',
    ],
    reflection:
      '¿Qué opinas de llamar «tesoro» al río limpio? Defiende tu opinión con un detalle del cuento.',
  },
];

function activities(story) {
  const selections = story.questions.map((item, index) => {
    const offset = index % item.options.length;
    return {
      ...item,
      options: [...item.options.slice(offset), ...item.options.slice(0, offset)],
      correct: item.correct.map((i) => (i - offset + item.options.length) % item.options.length),
    };
  });
  // Mantiene una actividad antes de leer y otra durante la lectura, sin anticipar texto futuro.
  selections[0] = {
    ...selections[0],
    moment: 'DURANTE',
    anchor: Math.max(...selections[0].evidence),
  };
  return [
    {
      moment: 'ANTES',
      skill: 'LIT',
      question: story.intro[0],
      options: story.intro.slice(1),
      correct: [0],
      explanation: `El título «${story.title}» da esa información.`,
      evidence: [],
    },
    ...selections,
    {
      moment: 'DESPUES',
      skill: 'LIT',
      modality: 'ORDENAMIENTO',
      question: 'Ordena lo que pasó al inicio, en el desarrollo y al final.',
      options: [story.sequence[2], story.sequence[0], story.sequence[1]],
      order: [1, 2, 0],
      evidence: story.sequenceEvidence,
      explanation: story.sequence.join(' '),
    },
    {
      moment: 'DESPUES',
      skill: 'INF',
      modality: 'EVIDENCIA',
      question: story.evidenceQuestion,
      evidence: story.evidence,
      explanation: story.evidence.map((n) => story.lines[n - 1][1]).join(' '),
    },
    {
      moment: 'DESPUES',
      skill: 'ARG',
      type: 'DEFIENDE_RESPUESTA',
      question: story.defense[0],
      options: story.defense.slice(1, 3),
      correct: [0],
      justification: story.defense.slice(3),
      evidence: story.evidence,
      explanation: story.defense[3],
    },
    {
      moment: 'DESPUES',
      skill: 'CRI',
      modality: 'ESCRITURA',
      question: story.reflection,
      evidence: story.sequenceEvidence,
      explanation:
        'Tu opinión queda guardada para revisión. Explica tus razones y relaciónalas con acciones o detalles del cuento.',
    },
  ];
}

function validateContent() {
  const assert = require('node:assert/strict');
  for (const story of stories) {
    const expected = story.range === 'R1' ? 2 : 3;
    for (const skill of skills)
      assert.equal(
        story.questions.filter((q) => q.skill === skill).length,
        expected,
        `${story.title}: ${skill}`,
      );
    const prompts = new Set();
    for (const item of activities(story)) {
      assert.ok(!prompts.has(item.question), 'Pregunta repetida: ' + item.question);
      prompts.add(item.question);
      assert.doesNotMatch(
        JSON.stringify(item),
        /ítem de integración|ítem técnico|opción técnica|no usar con estudiantes/i,
      );
      assert.ok(item.explanation.length >= 30);
      if (item.diagnostic) assert.ok(item.evidence.length > 0);
      for (const n of item.evidence)
        assert.ok(story.lines[n - 1]?.[1], 'Evidencia fuera de este cuento');
      if (item.options) {
        assert.equal(new Set(item.options).size, item.options.length);
        for (const n of item.correct || item.order || []) assert.ok(item.options[n]);
      }
      if (item.moment === 'DURANTE') assert.ok(item.evidence.every((n) => n <= item.anchor));
    }
  }
  return {
    stories: stories.length,
    diagnosticQuestions: stories.reduce((n, story) => n + story.questions.length, 0),
  };
}

module.exports = { revision, skills, stories, activities, validateContent };
