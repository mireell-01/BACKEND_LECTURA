// Mensaje formativo de cada cuento de la demostración: el valor que enseña, una moraleja de una oración
// y una pregunta que conecta la historia con la vida del niño. Se identifica por el título visible.
const valores = [
  {
    titulo: 'La semilla que quería conocer el bosque',
    valor: 'Respeto por la naturaleza',
    emoji: '🌳',
    moraleja: 'Lo que pertenece a la naturaleza se cuida y se devuelve a su lugar.',
    pregunta: '¿Cómo puedes ayudar a que crezca una planta cerca de tu casa?',
  },
  {
    titulo: 'La libreta del huerto',
    valor: 'Responsabilidad',
    emoji: '🌱',
    moraleja:
      'Ser responsable es cumplir lo que nos toca y también fijarnos en lo que los demás necesitan.',
    pregunta: '¿Qué tarea cumples tú cada semana para ayudar en casa?',
  },
  {
    titulo: 'El estanque sereno',
    valor: 'Paciencia',
    emoji: '🌿',
    moraleja: 'Saber esperar el mejor momento nos ayuda a cuidar lo que queremos.',
    pregunta: '¿Qué cosa te costó esperar y al final valió la pena?',
  },
  {
    titulo: 'El aviso de la biblioteca',
    valor: 'Orden y respeto',
    emoji: '📚',
    moraleja:
      'Cuando dejamos cada cosa en su lugar, ayudamos a que todos encuentren lo que necesitan.',
    pregunta: '¿Qué puedes ordenar hoy para ayudar a tu familia o a tu aula?',
  },
  {
    titulo: 'La huella junto al porche',
    valor: 'Cariño por los animales',
    emoji: '🐾',
    moraleja:
      'Antes de enojarnos, entendamos lo que pasó: a veces alguien solo quería jugar con nosotros.',
    pregunta: '¿Cómo cuidas a los animales que viven contigo o cerca de ti?',
  },
  {
    titulo: 'Los papeles del taller',
    valor: 'Aprender de los errores',
    emoji: '🪟',
    moraleja: 'Un descuido nos enseña a ser más cuidadosos la próxima vez.',
    pregunta: '¿Qué aprendiste de algún error que tuviste?',
  },
  {
    titulo: 'La espera bajo el techo',
    valor: 'Amistad',
    emoji: '🤝',
    moraleja: 'Un buen amigo te acompaña cuando llueve y te ayuda a arreglar lo que se rompe.',
    pregunta: '¿Cómo puedes ayudar a un amigo que tiene un problema?',
  },
  {
    titulo: 'El turno de las semillas',
    valor: 'Trabajo en equipo',
    emoji: '🌻',
    moraleja: 'Cuando nos ayudamos y celebramos juntos, todos crecemos, como las semillas al sol.',
    pregunta: '¿A quién podrías ayudar hoy para que le vaya mejor?',
  },
  {
    titulo: 'El sendero del mapa',
    valor: 'Prudencia',
    emoji: '🧭',
    moraleja: 'Respetar las señales y buscar otro camino nos mantiene seguros y nos lleva lejos.',
    pregunta: '¿Qué señales te cuidan cuando caminas por la calle?',
  },
  {
    titulo: 'El registro de las cajas',
    valor: 'Organización',
    emoji: '📦',
    moraleja: 'Organizarnos bien nos ahorra tiempo y ayuda a todo el grupo.',
    pregunta: '¿Cómo organizas tus útiles para encontrarlos rápido?',
  },
  {
    titulo: 'El cartel de la plaza',
    valor: 'Respeto por las opiniones',
    emoji: '🗣️',
    moraleja: 'Podemos pensar distinto y aun así escucharnos con respeto.',
    pregunta: '¿Cómo te sientes cuando alguien respeta tu opinión aunque piense distinto?',
  },
  {
    titulo: 'La banca del patio',
    valor: 'Cuidar lo que tenemos',
    emoji: '♻️',
    moraleja:
      'Reparar y cuidar lo que tenemos es respetar el trabajo de otros y cuidar el planeta.',
    pregunta: '¿Qué objeto tuyo podrías arreglar en lugar de cambiarlo?',
  },
  {
    titulo: 'El aviso del canal',
    valor: 'Honestidad',
    emoji: '🔍',
    moraleja: 'Antes de creer o repetir algo, busca pruebas: la verdad nos cuida a todos.',
    pregunta: '¿Qué haces cuando escuchas un rumor sobre alguien?',
  },
  {
    titulo: 'La página marcada',
    valor: 'Amor por aprender',
    emoji: '📖',
    moraleja: 'Lo que aprendemos en los libros nos ayuda a mirar el mundo con nuevos ojos.',
    pregunta: '¿Qué aprendiste leyendo que luego viste en la vida real?',
  },
  {
    titulo: 'La brújula de la biblioteca',
    valor: 'Curiosidad',
    emoji: '✨',
    moraleja:
      'Preguntar y explorar con curiosidad nos ayuda a no perdernos y a descubrir el mundo.',
    pregunta: '¿Qué te gustaría descubrir de tu barrio?',
  },
  {
    titulo: 'El puente de papel',
    valor: 'Perseverancia',
    emoji: '💪',
    moraleja: 'Aprender de los demás y volver a intentarlo nos hace más fuertes.',
    pregunta: '¿Qué haces cuando algo no te sale a la primera?',
  },
  {
    titulo: 'El faro de las luciérnagas',
    valor: 'Solidaridad',
    emoji: '💡',
    moraleja: 'Cuando ayudamos con lo que tenemos, iluminamos el camino de otros.',
    pregunta: '¿De qué forma puedes ser una luz para alguien que lo necesita?',
  },
  {
    titulo: 'El faro de las luciérnagas: la colina iluminada',
    valor: 'Pedir y dar ayuda',
    emoji: '🤲',
    moraleja: 'Pedir ayuda y trabajar juntos hace posible lo que solos no podríamos lograr.',
    pregunta: '¿A quién le pides ayuda cuando algo te resulta difícil?',
  },
  {
    titulo: 'El mapa del río brillante',
    valor: 'Cuidar la naturaleza',
    emoji: '🌎',
    moraleja: 'El verdadero tesoro es una naturaleza limpia que todos podemos proteger.',
    pregunta: '¿Qué puedes hacer tú para cuidar el agua y la naturaleza?',
  },
];

module.exports = { valores };
