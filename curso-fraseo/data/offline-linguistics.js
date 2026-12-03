// ============================================================================
// MOTOR LINGÜÍSTICO, MORFOLÓGICO Y SINTÁCTICO 100% OFFLINE (ESPAÑOL BÍBLICO + EN)
// Diseñado específicamente para Exégesis Bíblica Inductiva y Fraseo DIALS (Modo A)
// Cubre: LBLA, NBLA, RVR1960, NVI, NTV, RVC, DHH, TLA y ESV
// ============================================================================
window.ExegesisLinguistics = (function () {

  // --------------------------------------------------------------------------
  // 1. CATÁLOGOS LÉXICOS DEL ESPAÑOL BÍBLICO (NORMALIZADOS EN MINÚSCULA)
  // --------------------------------------------------------------------------
  const ARTICLES_DEF_INDEF = new Set([
    'el', 'la', 'los', 'las', 'un', 'una', 'unos', 'unas', 'lo'
  ]);

  const DETERMINERS = new Set([
    'este', 'esta', 'estos', 'estas', 'ese', 'esa', 'esos', 'esas',
    'aquel', 'aquella', 'aquellos', 'aquellas',
    'mi', 'mis', 'tu', 'tus', 'su', 'sus',
    'nuestro', 'nuestra', 'nuestros', 'nuestras',
    'vuestro', 'vuestra', 'vuestros', 'vuestras',
    'todo', 'toda', 'todos', 'todas', 'cada', 'ambos', 'ambas', 'sendos',
    'algun', 'algún', 'alguna', 'algunos', 'algunas',
    'ningun', 'ningún', 'ninguna', 'ningunos', 'ningunas',
    'mucho', 'mucha', 'muchos', 'muchas', 'poco', 'poca', 'pocos', 'pocas',
    'otro', 'otra', 'otros', 'otras', 'varios', 'varias', 'demas', 'demás',
    'tanto', 'tanta', 'tantos', 'tantas', 'tal', 'tales',
    'cierto', 'cierta', 'ciertos', 'ciertas', 'cualquier', 'cualesquiera'
  ]);

  const PRONOUNS_PERSONAL_CLITIC = new Set([
    'yo', 'tú', 'vos', 'él', 'ella', 'ello', 'nosotros', 'nosotras',
    'vosotros', 'vosotras', 'ellos', 'ellas', 'ustedes', 'usted',
    'mí', 'ti', 'sí', 'conmigo', 'contigo', 'consigo',
    'me', 'te', 'se', 'nos', 'os', 'le', 'les',
    'mío', 'mía', 'míos', 'mías', 'tuyo', 'tuya', 'tuyos', 'tuyas',
    'suyo', 'suya', 'suyos', 'suyas',
    'alguien', 'nadie', 'nada', 'algo', 'quienquiera', 'cualquiera',
    'esto', 'eso', 'aquello', 'éstos', 'ésos', 'aquéllos', 'éste', 'ése', 'aquél'
  ]);

  const PRONOUNS_REL_INTERROG = new Set([
    'quien', 'quienes', 'quién', 'quiénes', 'cual', 'cuales', 'cuál', 'cuáles',
    'cuyo', 'cuya', 'cuyos', 'cuyas', 'qué', 'cuánto', 'cuánta', 'cuántos', 'cuántas',
    'donde', 'dónde', 'adonde', 'adónde', 'cuando', 'cuándo', 'como', 'cómo'
  ]);

  const SIMPLE_PREPOSITIONS = new Set([
    'a', 'al', 'ante', 'bajo', 'cabe', 'con', 'contra', 'de', 'del', 'desde',
    'durante', 'en', 'entre', 'hacia', 'hasta', 'mediante', 'para', 'por',
    'según', 'segun', 'sin', 'so', 'sobre', 'tras', 'versus', 'vía', 'via',
    'excepto', 'salvo', 'pro'
  ]);

  const COORDINATING_CONJ = new Set([
    'y', 'e', 'ni', 'o', 'u', 'pero', 'mas', 'sino', 'empero'
  ]);

  const SUBORDINATING_SINGLE_CONJ = new Set([
    'porque', 'pues', 'aunque', 'si', 'cuando', 'mientras', 'como', 'según', 'apenas'
  ]);

  const FOCAL_ADVERBS = new Set([
    'no', 'nunca', 'jamás', 'jamas', 'tampoco', 'sí',
    'hoy', 'ayer', 'mañana', 'ahora', 'antes', 'después', 'despues', 'luego',
    'entonces', 'siempre', 'aun', 'aún', 'todavía', 'todavia', 'ya', 'pronto', 'tarde',
    'aquí', 'aqui', 'allí', 'alli', 'allá', 'alla', 'acá', 'cerca', 'lejos',
    'dentro', 'fuera', 'arriba', 'abajo', 'delante', 'detrás', 'detras', 'alrededor',
    'así', 'asi', 'bien', 'mal', 'mejor', 'peor', 'muy', 'más', 'mas', 'menos',
    'tan', 'casi', 'solo', 'sólo', 'solamente', 'únicamente', 'incluso',
    'especialmente', 'particularmente', 'ciertamente', 'verdaderamente',
    'también', 'tambien', 'además', 'ademas', 'quizá', 'quizás', 'acaso', 'gratis', 'antemano'
  ]);

  const NUMERALS_AND_SECONDARY = new Set([
    'uno', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve', 'diez',
    'once', 'doce', 'trece', 'catorce', 'quince', 'veinte', 'treinta', 'cuarenta',
    'cincuenta', 'sesenta', 'setenta', 'ochenta', 'noventa', 'cien', 'ciento', 'cientos',
    'mil', 'miles', 'millón', 'millones',
    'primero', 'primer', 'primera', 'segundo', 'segunda', 'tercero', 'tercer', 'tercera',
    'cuarto', 'quinto', 'sexto', 'séptimo', 'octavo', 'noveno', 'décimo', 'postrero',
    'oh', 'ay', 'amén', 'amen', 'aleluya', 'hosanna', 'selah', 'ea', 'ojalá'
  ]);

  const COMMON_ADJECTIVES = new Set([
    'santo', 'santa', 'santos', 'santas', 'justo', 'justa', 'justos', 'justas',
    'injusto', 'injusta', 'injustos', 'injustas', 'bueno', 'buena', 'buen', 'buenos', 'buenas',
    'malo', 'mala', 'mal', 'malos', 'malas', 'grande', 'gran', 'grandes',
    'pequeño', 'pequeña', 'pequeños', 'pequeñas', 'eterno', 'eterna', 'eternos', 'eternas',
    'fiel', 'fieles', 'infiel', 'infieles', 'verdadero', 'verdadera', 'verdaderos', 'verdaderas',
    'falso', 'falsa', 'falsos', 'falsas', 'libre', 'libres', 'esclavo', 'esclavos',
    'gratuito', 'gratuita', 'accesible', 'académico', 'académica', 'impresa', 'impresas', 'impreso',
    'mayor', 'mayores', 'menor', 'menores', 'posible', 'posibles', 'imposible', 'imposibles',
    'digno', 'digna', 'dignos', 'dignas', 'indigno', 'puro', 'pura', 'puros', 'puras',
    'limpio', 'limpia', 'limpios', 'inmundo', 'lleno', 'llena', 'llenos', 'llenas',
    'vivo', 'viva', 'vivos', 'vivas', 'muerto', 'muerta', 'muertos', 'muertas',
    'celestial', 'celestiales', 'terrenal', 'terrenales', 'espiritual', 'espirituales',
    'carnal', 'carnales', 'divino', 'divina', 'humano', 'humana', 'amado', 'amada', 'amados', 'amadas',
    'bienaventurado', 'bienaventurados', 'necio', 'necios', 'sabio', 'sabia', 'sabios',
    'prudente', 'prudentes', 'fuerte', 'fuertes', 'débil', 'débiles', 'rico', 'rica', 'ricos',
    'pobre', 'pobres', 'nuevo', 'nueva', 'nuevos', 'nuevas', 'viejo', 'vieja', 'antiguo', 'antigua',
    'propio', 'propia', 'propios', 'propias', 'mismo', 'misma', 'mismos', 'mismas',
    'único', 'única', 'unigénito', 'primogénito', 'glorioso', 'gloriosa', 'misericordioso',
    'poderoso', 'todopoderoso', 'altísimo', 'perfecto', 'perfecta', 'perfectos',
    'agradable', 'aceptable', 'semejante', 'semejantes', 'igual', 'iguales', 'distinto',
    'hermoso', 'hermosa', 'hermosos', 'triste', 'alegre', 'gozoso', 'paciente', 'firme', 'firmes'
  ]);

  // Sustantivos/adjetivos que terminan como verbos pero NO son verbos conjugados ni infinitivos
  const NON_VERB_FALSE_FRIENDS = new Set([
    'amor', 'señor', 'temor', 'dolor', 'honor', 'favor', 'calor', 'color', 'valor', 'resplandor',
    'pastor', 'dador', 'creador', 'salvador', 'pecador', 'hacedor', 'tentador', 'consolador',
    'mediador', 'redentor', 'servidor', 'deudor', 'labrador', 'pescador', 'sembrador', 'doctor',
    'mujer', 'taller', 'menester', 'placer', 'ayer', 'líder', 'carácter',
    'porvenir', 'mártir', 'elixir',
    'pecado', 'pecados', 'cuidado', 'estado', 'lado', 'grado', 'soldado', 'soldados',
    'mercado', 'ganado', 'reinado', 'tratado', 'llamado', 'amado', 'amados',
    'sentido', 'vestido', 'vestidos', 'marido', 'maridos', 'ruido', 'olvido', 'oído', 'oídos',
    'camino', 'caminos', 'vino', 'reino', 'reinos', 'vecino', 'destino', 'lino', 'trono', 'don',
    'mano', 'manos', 'hermano', 'hermanos', 'humano', 'humanos', 'vano', 'grano', 'verano',
    'espíritu', 'espiritu', 'tribu', 'ímpetu',
    'día', 'días', 'dia', 'dias', 'maría', 'sabiduría', 'algría', 'alegría', 'profecía', 'agonía', 'compañía', 'policía', 'vía',
    'fe', 'paz', 'luz', 'cruz', 'voz', 'ley', 'rey', 'greñ', 'piel', 'miel', 'hiel', 'sal', 'mal', 'bien',
    'casa', 'casas', 'cosa', 'cosas', 'causa', 'causas', 'mesa', 'promesa', 'promesas', 'esposa',
    'vida', 'vidas', 'comida', 'bebida', 'herida', 'salida', 'venida', 'medida', 'caída',
    'obra', 'obras', 'palabra', 'palabras', 'sombra', 'piedra', 'tierra', 'guerra', 'puerta', 'fuerza',
    'iglesia', 'iglesias', 'gracia', 'justicia', 'gloria', 'historia', 'memoria', 'victoria', 'misericordia',
    'paciencia', 'ciencia', 'conciencia', 'presencia', 'herencia', 'diferencia', 'abundancia', 'perseverancia',
    'editorial', 'traducción', 'traducciones', 'difusión', 'donación', 'donaciones', 'oración', 'oraciones',
    'salvación', 'redención', 'perdón', 'corazón', 'razón', 'nación', 'naciones', 'generación', 'tribulación', 'tribulaciones',
    'persecución', 'persecuciones', 'tentación', 'tentaciones', 'bendición', 'bendiciones', 'maldición', 'aflicción',
    'hombre', 'hombres', 'nombre', 'nombres', 'hambre', 'sangre', 'padre', 'padres', 'madre',
    'hijo', 'hijos', 'hija', 'hijas', 'niño', 'niños', 'siervo', 'siervos', 'pueblo', 'pueblos',
    'mundo', 'mundos', 'cielo', 'cielos', 'tiempo', 'tiempos', 'cuerpo', 'cuerpos', 'miembro', 'miembros',
    'ojo', 'ojos', 'boca', 'lengua', 'pie', 'pies', 'cabeza', 'rostro', 'alma', 'almas', 'mente',
    'agua', 'aguas', 'fuego', 'viento', 'pan', 'árbol', 'fruto', 'frutos', 'semilla', 'oveja', 'ovejas',
    'riqueza', 'riquezas', 'pobreza', 'fines', 'fin', 'lucro', 'extremo', 'extremos', 'cantidad',
    'grupo', 'abogado', 'abogados', 'derecho', 'trabajo', 'ejemplo', 'ciudad', 'ciudades', 'verdad', 'verdades', 'voluntad', 'libertad', 'maldad', 'iniquidad', 'santidad', 'vanidad', 'eternidad', 'autoridad', 'potestad', 'edad'
  ]);

  // Formas verbales finitas frecuentes e irregulares del español bíblico
  const FINITE_VERBS_LEXICON = new Set([
    // ser
    'soy', 'eres', 'es', 'somos', 'sois', 'son', 'era', 'eras', 'éramos', 'erais', 'eran',
    'fui', 'fuiste', 'fue', 'fuimos', 'fuisteis', 'fueron', 'seré', 'serás', 'será', 'seremos', 'seréis', 'serán',
    'sería', 'serían', 'sea', 'seas', 'seamos', 'seáis', 'sean', 'fuera', 'fueras', 'fuéramos', 'fueran', 'fuese', 'fuesen', 'sé', 'sed',
    // estar
    'estoy', 'estás', 'está', 'estamos', 'estáis', 'están', 'estaba', 'estaban', 'estuve', 'estuvo', 'estuvieron',
    'estaré', 'estará', 'estarán', 'esté', 'estés', 'estemos', 'estéis', 'estén', 'estuviera', 'estuviese', 'estad',
    // haber (auxiliar e impersonal)
    'he', 'has', 'ha', 'hay', 'hemos', 'habéis', 'han', 'había', 'habías', 'habíamos', 'habían',
    'hube', 'hubo', 'hubieron', 'habré', 'habrá', 'habrán', 'haya', 'hayas', 'hayamos', 'hayáis', 'hayan', 'hubiera', 'hubiese', 'habría',
    // tener
    'tengo', 'tienes', 'tiene', 'tenemos', 'tenéis', 'tienen', 'tenía', 'tenían', 'tuve', 'tuviste', 'tuvo', 'tuvimos', 'tuvieron',
    'tendré', 'tendrá', 'tendrán', 'tenga', 'tengas', 'tengamos', 'tengáis', 'tengan', 'tuviera', 'ten', 'tened',
    // hacer
    'hago', 'haces', 'hace', 'hacemos', 'hacéis', 'hacen', 'hacía', 'hacían', 'hice', 'hiciste', 'hizo', 'hicimos', 'hicieron',
    'haré', 'harás', 'hará', 'haremos', 'haréis', 'harán', 'haga', 'hagas', 'hagamos', 'hagáis', 'hagan', 'hiciera', 'haz', 'haced',
    // ir
    'voy', 'vas', 'va', 'vamos', 'vais', 'van', 'iba', 'iban', 'iré', 'irás', 'irá', 'iremos', 'irán',
    'vaya', 'vayas', 'vayamos', 'vayáis', 'vayan', 've', 'id',
    // venir
    'vengo', 'vienes', 'viene', 'venimos', 'venís', 'vienen', 'venía', 'venían', 'vine', 'viniste', 'vino', 'vinimos', 'vinieron',
    'vendré', 'vendrás', 'vendrá', 'vendremos', 'vendrán', 'venga', 'vengas', 'vengamos', 'vengan', 'viniera', 'ven', 'venid',
    // decir
    'digo', 'dices', 'dice', 'decimos', 'decís', 'dicen', 'decía', 'decían', 'dije', 'dijiste', 'dijo', 'dijimos', 'dijeron',
    'diré', 'dirás', 'dirá', 'diremos', 'dirán', 'diga', 'digas', 'digamos', 'digáis', 'digan', 'dijera', 'di', 'decid',
    // dar
    'doy', 'das', 'da', 'damos', 'dais', 'dan', 'daba', 'daban', 'di', 'diste', 'dio', 'dimos', 'dieron',
    'daré', 'darás', 'dará', 'daremos', 'darán', 'dé', 'des', 'demos', 'deis', 'den', 'diera', 'dad',
    // ver
    'veo', 'ves', 've', 'vemos', 'veis', 'ven', 'veía', 'veían', 'vi', 'viste', 'vio', 'vimos', 'vieron',
    'veré', 'verás', 'verá', 'veremos', 'verán', 'vea', 'veas', 'veamos', 'vean', 'viera', 'ved', 'mirad',
    // saber / conocer
    'sé', 'sabes', 'sabe', 'sabemos', 'sabéis', 'saben', 'sabía', 'sabían', 'supe', 'supo', 'supieron',
    'sabré', 'sabrá', 'sabrán', 'sepa', 'sepas', 'sepamos', 'sepáis', 'sepan', 'sabed',
    'conozco', 'conoces', 'conoce', 'conocemos', 'conocéis', 'conocen', 'conocía', 'conoció', 'conocieron', 'conozca', 'conozcan',
    // poder / deber / querer
    'puedo', 'puedes', 'puede', 'podemos', 'podéis', 'pueden', 'podía', 'podían', 'pude', 'pudo', 'pudieron', 'podré', 'podrá', 'podrán', 'pueda', 'puedan',
    'debo', 'debes', 'debe', 'debemos', 'debéis', 'deben', 'debía', 'debían', 'debió', 'debería',
    'quiero', 'quieres', 'quiere', 'queremos', 'queréis', 'quieren', 'quería', 'querían', 'quise', 'quisiste', 'quiso', 'quisieron', 'quiera', 'quieran', 'querré', 'querrás', 'querrá', 'querremos', 'querrán', 'querría', 'querrían',
    'habré', 'habrás', 'habrá', 'habremos', 'habrán', 'podrán', 'pondrán', 'saldrán', 'vendrán', 'tendrán', 'harán', 'dirán', 'sabrán', 'valdrá', 'valdrán', 'cabrá', 'cabrán',
    // otros verbos bíblicos y generales clave en presente/pretérito
    'amo', 'amas', 'ama', 'amamos', 'amáis', 'aman', 'amó', 'amaron', 'amad',
    'creo', 'crees', 'cree', 'creemos', 'creéis', 'creen', 'creyó', 'creyeron', 'creed',
    'vivo', 'vives', 'vive', 'vivimos', 'vivís', 'viven', 'vivió', 'vivieron', 'vivid',
    'muero', 'muere', 'mueren', 'murió', 'murieron', 'morirá', 'morirán',
    'oigo', 'oyes', 'oye', 'oímos', 'oís', 'oyen', 'oyó', 'oyeron', 'oíd', 'escuchad',
    'pongo', 'pone', 'ponen', 'puso', 'pusieron', 'pondré', 'pondrá', 'poned',
    'salgo', 'sale', 'salen', 'salió', 'salieron', 'saldrá', 'salid',
    'traigo', 'trae', 'traen', 'trajo', 'trajeron', 'traed',
    'caigo', 'cae', 'caen', 'cayó', 'cayeron',
    'sigo', 'sigues', 'sigue', 'seguimos', 'siguen', 'siguió', 'siguieron', 'seguid',
    'sirvo', 'sirves', 'sirve', 'servimos', 'servís', 'sirven', 'sirvió', 'sirvieron', 'servid',
    'pido', 'pides', 'pide', 'pedimos', 'pedís', 'piden', 'pidió', 'pidieron', 'pedid',
    'recibo', 'recibe', 'reciben', 'recibió', 'recibieron', 'recibid',
    'escribo', 'escribe', 'escribimos', 'escriben', 'escribió', 'escribí',
    'envío', 'envía', 'enviamos', 'envían', 'envió', 'enviaron', 'enviará', 'enviarán',
    'llego', 'llega', 'llegamos', 'llegan', 'llegó', 'llegaron',
    'elijo', 'elige', 'eligen', 'eligió', 'eligieron',
    'prohíbe', 'prohibió', 'prohibieron', 'orgullece', 'gloriamos', 'gloría', 'glorían',
    'parece', 'parecen', 'abunda', 'abundan', 'crece', 'crecen', 'soportáis', 'soportan',
    'habla', 'hablan', 'habló', 'hablaron', 'llama', 'llaman', 'llamó', 'llamaron',
    'lleva', 'llevan', 'llevó', 'llevaron', 'deja', 'dejan', 'dejó', 'dejaron',
    'busca', 'buscan', 'buscad', 'entra', 'entran', 'entrad', 'guarda', 'guardan', 'guardad',
    'espera', 'esperan', 'esperad', 'ora', 'oramos', 'oran', 'orad', 'considera', 'considerad',
    'predica', 'predican', 'enseña', 'enseñan', 'manda', 'mandan', 'mandó', 'permanece', 'permanecen', 'permaneced',
    'anda', 'andan', 'anduvo', 'anduvieron', 'andad', 'teme', 'temen', 'temáis', 'temed',
    'sufre', 'sufren', 'sufrió', 'reina', 'reinan', 'reinó', 'vence', 'venció', 'juzga', 'juzgará',
    'salva', 'salvó', 'justifica', 'justificó', 'predestinó', 'glorificó', 'preparó', 'medita', 'prosperará',
    'pierde', 'pierda', 'pierdan', 'engañe', 'engaña', 'produce', 'producen', 'aborrece', 'aborrecerá', 'estimará', 'menospreciará',
    'habita', 'habitan', 'mora', 'moran', 'edifica', 'edifican', 'santifica', 'limpia', 'perdona', 'redime', 'libra', 'rescata',
    'sustenta', 'protege', 'guía', 'pastorea', 'consuela', 'fortalece', 'confirma', 'establece', 'cumple', 'quebranta',
    'humilla', 'exalta', 'enaltece', 'resucitó', 'resucitará', 'gobierna', 'condena', 'testifica', 'quita', 'abre', 'cierra',
    'siembra', 'siega', 'cosecha', 'planta', 'riega', 'florece', 'seca', 'marchita', 'arde', 'consume', 'alumbra', 'ilumina',
    'resplandece', 'brilla', 'clama', 'ruega', 'suplica', 'intercede', 'bendice', 'maldice', 'alaba', 'adora', 'exhorta',
    'amonesta', 'reprende', 'corrige', 'disciplina', 'instruye', 'capacita', 'perfecciona', 'concede', 'otorga', 'promete',
    'jura', 'ordena', 'revela', 'manifiesta', 'muestra', 'esconde', 'oculta', 'entiende', 'comprende', 'discierne', 'piensa',
    'recuerda', 'olvida', 'desea', 'anhela', 'codicia', 'odia', 'goza', 'alegra', 'regocija', 'entristece', 'llora', 'gime',
    'padece', 'soporta', 'persevera', 'resiste', 'pelea', 'lucha', 'triunfa', 'tropieza', 'levanta', 'despierta', 'duerme',
    'reposa', 'descansa', 'trabaja', 'actúa', 'ministra', 'ofrece', 'sacrifica', 'derrama', 'unge', 'bautiza', 'ayuna', 'vela', 'aguarda'
  ]);

  const IRREGULAR_PARTICIPLES = new Set([
    'hecho', 'hecha', 'hechos', 'hechas', 'dicho', 'dicha', 'dichos', 'dichas',
    'escrito', 'escrita', 'escritos', 'escritas', 'visto', 'vista', 'vistos', 'vistas',
    'puesto', 'puesta', 'puestos', 'puestas', 'muerto', 'muerta', 'muertos', 'muertas',
    'abierto', 'abierta', 'abiertos', 'abiertas', 'cubierto', 'cubierta', 'cubiertos',
    'vuelto', 'vuelta', 'resuelto', 'roto', 'bendito', 'bendita', 'electo', 'salvo', 'salvos'
  ]);

  // Sustantivos verbales / de acción (activan prueba de Genitivo Subjetivo vs Objetivo vs Plenario)
  const ACTION_NOUNS_ES = new Set([
    'amor', 'fe', 'temor', 'obediencia', 'desobediencia', 'venida', 'obra', 'obras',
    'gracia', 'ira', 'juicio', 'elección', 'paciencia', 'perseverancia', 'conocimiento',
    'testimonio', 'predicación', 'difusión', 'enseñanza', 'revelación', 'consolación',
    'consuelo', 'esperanza', 'salvación', 'redención', 'perdón', 'creación', 'llamamiento',
    'servicio', 'ministerio', 'oración', 'alabanza', 'adoración', 'cuidado', 'celo',
    'voluntad', 'mandamiento', 'promesa', 'don', 'evangelio', 'palabra', 'gozo', 'paz'
  ]);

  // --------------------------------------------------------------------------
  // 2. LOCUCIONES PREPOSICIONALES Y CONJUNTIVAS DE ALTA PRECISIÓN (ORDENADAS POR LONGITUD)
  // --------------------------------------------------------------------------
  const PREP_LOCUTIONS_ES = [
    { re: /^con el propósito de\s+[a-záéíóúñ]+(ar|er|ir)/i, type: 'Infinitive', rel: 'Purpose', greek: 'εἰς τὸ / πρὸς τὸ + inf.', label: 'con el propósito de + inf.' },
    { re: /^con el fin de\s+[a-záéíóúñ]+(ar|er|ir)/i, type: 'Infinitive', rel: 'Purpose', greek: 'εἰς τὸ + inf.', label: 'con el fin de + inf.' },
    { re: /^a fin de\s+(?!que\b)[a-záéíóúñ]+(ar|er|ir)/i, type: 'Infinitive', rel: 'Purpose', greek: 'εἰς τὸ + inf.', label: 'a fin de + inf.' },
    { re: /^en lugar de\b/i, type: 'Prepositional', rel: 'Substitution', greek: 'ἀντί (+ gen.)', label: 'en lugar de (Sustitución)' },
    { re: /^en vez de\b/i, type: 'Prepositional', rel: 'Substitution', greek: 'ἀντί (+ gen.)', label: 'en vez de (Sustitución)' },
    { re: /^a cambio de\b/i, type: 'Prepositional', rel: 'Substitution', greek: 'ἀντί (+ gen.)', label: 'a cambio de (Sustitución)' },
    { re: /^por medio de\b|^por medio del\b/i, type: 'Prepositional', rel: 'Means', greek: 'διά (+ gen.)', label: 'por medio de (Medio)' },
    { re: /^a través de\b|^a través del\b/i, type: 'Prepositional', rel: 'Means', greek: 'διά (+ gen.)', label: 'a través de (Medio)' },
    { re: /^por causa de\b|^a causa de\b/i, type: 'Prepositional', rel: 'Ground', greek: 'διά (+ acus.) / ἕνεκεν', label: 'por causa de (Fundamento)' },
    { re: /^a favor de\b|^en favor de\b|^en pro de\b/i, type: 'Prepositional', rel: 'Advantage', greek: 'ὑπέρ (+ gen.)', label: 'a favor de (Ventaja)' },
    { re: /^por amor a\b|^por amor de\b/i, type: 'Prepositional', rel: 'Ground', greek: 'διὰ / ἕνεκεν', label: 'por amor a (Fundamento/Ventaja)' },
    { re: /^conforme a\b|^conforme al\b|^de acuerdo con\b/i, type: 'Prepositional', rel: 'Standard', greek: 'κατά (+ acus.)', label: 'conforme a (Estándar)' },
    { re: /^con respecto a\b|^respecto a\b|^en cuanto a\b|^acerca de\b|^acerca del\b|^tocante a\b/i, type: 'Prepositional', rel: 'Reference', greek: 'περί (+ gen.) / κατά', label: 'acerca de / respecto a (Referencia)' },
    { re: /^en compañía de\b|^junto con\b/i, type: 'Prepositional', rel: 'Accompaniment', greek: 'σύν (+ dat.) / μετά (+ gen.)', label: 'junto con (Acompañamiento)' },
    { re: /^delante de\b|^delante del\b|^en presencia de\b/i, type: 'Prepositional', rel: 'Locative', greek: 'ἐνώπιον / ἔμπροσθεν', label: 'delante de (Locativa/Esfera)' },
    { re: /^en medio de\b|^en medio del\b|^detrás de\b|^alrededor de\b|^junto a\b|^encima de\b|^debajo de\b|^dentro de\b/i, type: 'Prepositional', rel: 'Locative', greek: 'ἐν μέσῳ / ὀπίσω / παρά', label: 'locución espacial (Locativa)' },
    { re: /^fuera de\b|^lejos de\b|^aparte de\b|^además de\b/i, type: 'Prepositional', rel: 'Separation', greek: 'χωρίς / ἐκτός', label: 'fuera/aparte de (Separación/Distinción)' },
    { re: /^a pesar de\b/i, type: 'Prepositional', rel: 'Concessive', greek: 'καίπερ', label: 'a pesar de (Concesiva)' },
    { re: /^antes de\b|^después de\b|^despues de\b/i, type: 'Prepositional', rel: 'Temporal', greek: 'πρό / μετά (+ acus.)', label: 'antes/después de (Temporal)' },
    { re: /^de parte de\b|^departe de\b/i, type: 'Prepositional', rel: 'Source', greek: 'παρά (+ gen.) / ἀπό', label: 'de parte de (Fuente)' },
    { re: /^para con\b/i, type: 'Prepositional', rel: 'Destination', greek: 'πρός (+ acus.) / εἰς', label: 'para con (Destino/Referencia)' },
    { re: /^en el nombre de\b|^en nombre de\b/i, type: 'Prepositional', rel: 'Reference', greek: 'ἐν τῷ ὀνόματι', label: 'en el nombre de (Esfera/Autoridad)' }
  ];

  const CONJ_LOCUTIONS_ES = [
    { re: /^(y sin embargo|pero sin embargo|mas sin embargo|no obstante|sin embargo)\b/i, rel: 'Concessive', greek: 'ἀλλὰ / καίτοι / ὅμως', desc: 'nexo adversativo-concesivo fuerte' },
    { re: /^(para que|a fin de que|con el fin de que|con el propósito de que|no sea que)\b/i, rel: 'Purpose', greek: 'ἵνα / ὅπως / μήποτε', desc: 'conjunción final de Propósito' },
    { re: /^(de tal manera que|de modo que|de manera que|tanto,?\s+que|así que|por lo tanto|por tanto|por consiguiente|por lo cual|por eso|de ahí que|en consecuencia)\b/i, rel: 'Result', greek: 'ὥστε / οὖν / διό', desc: 'conjunción consecutiva/inferencial de Resultado' },
    { re: /^(por cuanto|puesto que|ya que|dado que|en vista de que|comoquiera que|porque|pues)\b/i, rel: 'Ground', greek: 'γάρ / ὅτι / διότι / ἐπεί', desc: 'conjunción causal de Fundamento' },
    { re: /^(aun cuando|a pesar de que|si bien|por más que|aunque)\b/i, rel: 'Concessive', greek: 'εἰ καί / καίπερ / ἐὰν καί', desc: 'conjunción de Concesión' },
    { re: /^(a menos que|con tal que|en caso de que|siempre que|si)\b/i, rel: 'Condition', greek: 'εἰ / ἐάν', desc: 'conjunción Condicional' },
    { re: /^(antes que|después que|hasta que|mientras que|en cuanto|tan pronto como|cada vez que|cuando|mientras)\b/i, rel: 'Temporal', greek: 'ὅτε / ὅταν / ἕως / πρίν', desc: 'conjunción Temporal' },
    { re: /^(como es digno|conforme a lo que|según que|según lo que)\b/i, rel: 'Standard', greek: 'καθώς / κατὰ', desc: 'conjunción de Estándar/Conformidad' },
    { re: /^(así como|tal como|del mismo modo que|de la manera que|como si)\b/i, rel: 'Comparison', greek: 'καθώς / ὥσπερ / ὡς', desc: 'conjunción Comparativa' },
    { re: /^(es decir|esto es|a saber|o sea)\b/i, rel: 'Explanation', greek: 'τοῦτ᾽ ἔστιν', desc: 'conector epexegético de Explicación' },
    { re: /^(sino que|antes bien|sino|pero|mas|empero)\b/i, rel: 'Negative', greek: 'ἀλλά / δέ', desc: 'conjunción adversativa de Contraste (Negativo/Positivo)' }
  ];

  // --------------------------------------------------------------------------
  // 3. RECONOCIMIENTO MORFOLÓGICO DE VERBOS Y PERÍFRASIS EN ESPAÑOL
  // --------------------------------------------------------------------------
  function cleanToken(w) {
    return String(w || '')
      .replace(/^[«»"“”‘’'¿¡(\[{•\-–—]+/, '')
      .replace(/[,.;:!?«»"“”‘’')\]}]+$/g, '')
      .trim();
  }

  function stripEnclitics(wordLow) {
    // Ej. "perseguirte" -> "perseguir", "obligarte" -> "obligar", "diciéndoles" -> "diciendo", "arrepentíos" -> "arrepentir"
    const m = wordLow.match(/^([a-záéíóúñ]{3,}?)(ándonos|ándoos|ándose|ándome|ándote|iéndonos|iéndoos|iéndose|iéndome|iéndote|arnos|aros|arse|arme|arte|arlo|arla|arlos|arlas|arle|arles|ernos|eros|erse|erme|erte|erlo|erla|erlos|erlas|erle|erles|irnos|iros|irse|irme|irte|irlo|irla|irlos|irlas|irle|irles)$/);
    if (m) {
      const suf = m[2];
      if (suf.startsWith('á') || suf.startsWith('ar')) return { base: m[1] + (suf.startsWith('á') ? 'ando' : 'ar'), hadEnclitic: true };
      if (suf.startsWith('ié') || suf.startsWith('er')) return { base: m[1] + (suf.startsWith('ié') ? 'iendo' : 'er'), hadEnclitic: true };
      if (suf.startsWith('ir')) return { base: m[1] + 'ir', hadEnclitic: true };
    }
    if (/^[a-záéíóúñ]{3,}(aos|eos|íos)$/.test(wordLow)) {
      return { base: wordLow, hadEnclitic: true, isImperative2Pl: true };
    }
    return { base: wordLow, hadEnclitic: false };
  }

  function classifyVerbForm(rawClean, prevCleanLow) {
    const w = rawClean.toLowerCase();
    if (!w || w.length < 2) return null;

    // Si va precedido inmediatamente de artículo/determinante ("el poder", "el ser", "su obra", "las riquezas"), NO es verbo finito
    if (prevCleanLow && (ARTICLES_DEF_INDEF.has(prevCleanLow) || DETERMINERS.has(prevCleanLow) || SIMPLE_PREPOSITIONS.has(prevCleanLow))) {
      // Excepción: preposición + infinitivo ("para recolectar", "de difundir", "a servir", "por hacer", "sin saber") SÍ es infinitivo verbal
      if (SIMPLE_PREPOSITIONS.has(prevCleanLow)) {
        const enc = stripEnclitics(w);
        if ((/^[a-záéíóúñ]{2,}(ar|er|ir)$/.test(enc.base) || /^(dar|ver|ser|ir|oír|oir|reír)$/.test(enc.base)) && !NON_VERB_FALSE_FRIENDS.has(enc.base)) {
          return { kind: 'infinitive', detail: 'Infinitivo verbal' };
        }
      }
      if (ARTICLES_DEF_INDEF.has(prevCleanLow) || DETERMINERS.has(prevCleanLow)) {
        // "el cantar", "el vivir" sustantivado o sustantivo normal
        return null;
      }
    }

    if (NON_VERB_FALSE_FRIENDS.has(w)) return null;

    const enc = stripEnclitics(w);
    if (enc.isImperative2Pl) return { kind: 'finite', isImperative: true, detail: 'Imperativo reflexivo (2ª pl.)' };

    // 1. Léxico directo de verbos conjugados
    if (FINITE_VERBS_LEXICON.has(w)) {
      const impSet = new Set(['amad', 'mirad', 'oíd', 'escuchad', 'sed', 'estad', 'tened', 'haced', 'id', 'venid', 'dad', 'ved', 'sabed', 'creed', 'vivid', 'poned', 'salid', 'traed', 'seguid', 'servid', 'pedid', 'recibid', 'buscad', 'entrad', 'guardad', 'esperad', 'orad', 'considera', 'considerad', 'permaneced', 'andad', 'temed', 'haz', 've', 'ven', 'ten']);
      return { kind: 'finite', isImperative: impSet.has(w), detail: impSet.has(w) ? 'Verbo Imperativo (Mandato)' : 'Verbo conjugado' };
    }

    // 2. Infinitivo (-ar, -er, -ir + monosílabos verbales)
    if ((/^[a-záéíóúñ]{2,}(ar|er|ir)$/.test(enc.base) || /^(dar|ver|ser|ir|oír|oir|reír)$/.test(enc.base)) && !NON_VERB_FALSE_FRIENDS.has(enc.base)) {
      return { kind: 'infinitive', detail: enc.hadEnclitic ? 'Infinitivo con pronombre enclítico' : 'Infinitivo verbal' };
    }

    // 3. Gerundio (-ando, -iendo, -yendo + raíces cortas dando/viendo/riendo)
    if ((/^[a-záéíóúñ]{2,}(ando|iendo|yendo)$/.test(enc.base) || /^(dando|viendo|riendo|siendo|estando|habiendo|yendo|pudiendo|diciendo|haciendo|viniendo|trayendo|oyendo|leyendo|creyendo|huyendo|muriendo|pidiendo|sirviendo|sintiendo|siguiendo|vistiendo|durmiendo)$/.test(enc.base)) && !/^(cuando|mando|bando)$/.test(enc.base)) {
      return { kind: 'gerund', detail: 'Gerundio / Participio activo' };
    }

    // 4. Participio pasado (-ado, -ido + irregulares + raíces cortas dado/sido)
    if (IRREGULAR_PARTICIPLES.has(w) || /^(dado|dada|dados|dadas|sido|ido|ida|idos|idas|oído|oída|oídos|oídas)$/.test(w) || (/^[a-záéíóúñ]{2,}(ado|ada|ados|adas|ido|ida|idos|idas)$/.test(w) && !COMMON_ADJECTIVES.has(w))) {
      return { kind: 'participle', detail: 'Participio pasivo/perfecto' };
    }

    // 5. Morfología sufijal de verbos finitos regulares en español
    if (w.length >= 4 && !COMMON_ADJECTIVES.has(w)) {
      if (/^[a-záéíóúñ]{2,}(aba|abas|ábamos|abais|aban|ía|ías|íamos|íais|ían)$/.test(w)) {
        return { kind: 'finite', isImperative: false, detail: 'Verbo conjugado (Imperfecto)' };
      }
      if (/^[a-záéíóúñ]{2,}(aste|iste|asteis|isteis|aron|ieron)$/.test(w) || /^[a-záéíóúñ]{2,}[óí]$/.test(w)) {
        return { kind: 'finite', isImperative: false, detail: 'Verbo conjugado (Pretérito)' };
      }
      if (/^[a-záéíóúñ]{2,}(aré|arás|ará|aremos|aréis|arán|eré|erás|erá|eremos|eréis|erán|iré|irás|irá|iremos|iréis|irán)$/.test(w)) {
        return { kind: 'finite', isImperative: false, detail: 'Verbo conjugado (Futuro)' };
      }
      if (/^[a-záéíóúñ]{2,}(aría|arías|aríamos|arían|ería|erías|eríamos|erían|iría|irías|iríamos|irían)$/.test(w)) {
        return { kind: 'finite', isImperative: false, detail: 'Verbo conjugado (Condicional)' };
      }
      if (/^[a-záéíóúñ]{2,}(ara|aras|áramos|aran|iera|ieras|iéramos|ieran|ase|ases|ásemos|asen|iese|ieses|iésemos|iesen)$/.test(w)) {
        return { kind: 'finite', isImperative: false, detail: 'Verbo conjugado (Subjuntivo)' };
      }
      if (/^[a-záéíóúñ]{2,}(amos|emos|imos|áis|éis)$/.test(w)) {
        return { kind: 'finite', isImperative: false, detail: 'Verbo conjugado (Plural)' };
      }
      // 3ª persona plural presente indicativo/subjuntivo (-an, -en), excluyendo los pocos sustantivos en -an/-en
      if (/^[a-záéíóúñ]{2,}(an|en)$/.test(w) && !/^(pan|afán|plan|capitán|jordán|satán|amén|amen|examen|origen|imagen|orden|joven|virgen|crimen|margen|germen|certamen|volumen|régimen|resumen|abdomen|alguien|quien|quién|bien|cien|sien|edén|belén|jerusalén)$/.test(w)) {
        return { kind: 'finite', isImperative: false, detail: 'Verbo conjugado (3ª pl.)' };
      }
      // Si va inmediatamente después de pronombre proclítico reflexivo/objeto ("se orgullece", "nos consuela", "te guarda", "no se pierda")
      if (prevCleanLow && /^(me|te|se|nos|os|le|les)$/.test(prevCleanLow) && /^[a-záéíóúñ]{3,}[aeo]$/.test(w)) {
        return { kind: 'finite', isImperative: false, detail: 'Verbo conjugado (tras clítico)' };
      }
      // Imperativo plural bíblico RVR1960/LBLA (-ad, -ed, -id), excluyendo sustantivos femeninos abstractos en -dad/-tad/-tud/-red/-sed/-pared/-merced/-salud/-virtud/-multitud
      if (/^[a-záéíóúñ]{2,}(ad|ed|id)$/.test(w) && !/(dad|tad|tud|red|sed|pared|merced|salud|virtud|multitud|juventud|gratitud|solicitud|plenitud|esclavitud|quietud|similitud|rectitud|beatitud|iniquidad|ciudad|verdad|voluntad|libertad|maldad|santidad|vanidad|eternidad|autoridad|potestad|edad|mitad|amistad|tempestad|enfermedad|oscuridad|claridad|necesidad|piedad|impiedad|caridad|humildad|fidelidad|integridad|prosperidad|adversidad|posteridad|heredad|david|madrid|vid)$/.test(w)) {
        return { kind: 'finite', isImperative: true, detail: 'Imperativo plural (Mandato)' };
      }
    }

    return null;
  }

  // Detecta si en el índice `i` hay una perífrasis verbal inseparable (ej. "no puede servir", "han elegido", "dejar de difundir", "va creciendo")
  function detectVerbalPeriphrasisSpan(cleanWords, idx) {
    const w1 = (cleanWords[idx] || '').toLowerCase();
    const w2 = (cleanWords[idx + 1] || '').toLowerCase();
    const w3 = (cleanWords[idx + 2] || '').toLowerCase();

    // 1. Haber + participio ("han elegido", "ha sido derramado")
    if (/^(he|has|ha|hemos|habéis|han|había|habías|habíamos|habían|hube|hubo|hubieron|habré|habrá|habrán|haya|hayamos|hayan|hubiera|hubiese|habiendo)$/.test(w1)) {
      const v2 = classifyVerbForm(w2, '');
      if (v2 && v2.kind === 'participle') {
        const v3 = classifyVerbForm(w3, '');
        if ((w2 === 'sido' || w2 === 'estado') && v3 && (v3.kind === 'participle' || v3.kind === 'gerund')) {
          return { length: 3, text: cleanWords.slice(idx, idx + 3).join(' '), isFinite: w1 !== 'habiendo', label: 'Tiempo compuesto pasivo/progresivo' };
        }
        return { length: 2, text: cleanWords.slice(idx, idx + 2).join(' '), isFinite: w1 !== 'habiendo', label: 'Tiempo compuesto (haber + participio)' };
      }
    }

    // 2. Modal directo + infinitivo ("puede servir", "debe ser", "quiere hacer", "suele decir")
    if (/^(puedo|puedes|puede|podemos|podéis|pueden|podía|podían|pude|pudo|pudieron|podrá|podrán|pueda|puedan|debo|debes|debe|debemos|debéis|deben|debía|debían|debería|quiero|quieres|quiere|queremos|queréis|quieren|quiso|quisieron|suelo|suele|suelen)$/.test(w1)) {
      const v2 = classifyVerbForm(w2, 'para');
      if (v2 && v2.kind === 'infinitive') {
        return { length: 2, text: cleanWords.slice(idx, idx + 2).join(' '), isFinite: true, label: 'Perífrasis modal inseparable' };
      }
    }

    // 3. Verbo aspectual + "a / de / que" + infinitivo ("ir a hacer", "comenzó a predicar", "obligarte a dejar", "dejar de difundir", "tiene que ser")
    if (/^(voy|vas|va|vamos|vais|van|iba|iban|iré|irá|irán|vuelvo|vuelve|vuelven|volvió|comienzo|comienza|comenzó|comenzaron|empiezo|empieza|empezó|llego|llega|llegan|llegó|acabo|acaba|acabó|dejo|deja|dejan|dejó|dejar|cesa|cesó|trato|trata|trató|tengo|tienes|tiene|tenemos|tienen|tuvo|hay|había|obligar|obligarte|obligarnos|obligarlos|enseñar|ayudar)$/.test(stripEnclitics(w1).base || w1) && /^(a|de|que)$/.test(w2)) {
      const v3 = classifyVerbForm(w3, 'para');
      if (v3 && v3.kind === 'infinitive') {
        const v1Info = classifyVerbForm(w1, '');
        return { length: 3, text: cleanWords.slice(idx, idx + 3).join(' '), isFinite: !!(v1Info && v1Info.kind === 'finite'), label: `Perífrasis verbal (${w1} ${w2} ${w3})` };
      }
    }

    // 4. Estar / ir / seguir / andar + gerundio ("va creciendo", "está sentado", "estaban orando") o Ser + participio pasivo ("sois salvos", "fue dado", "fuéramos hechos")
    if (/^(estoy|estás|está|estamos|estáis|están|estaba|estaban|estuvo|va|vamos|van|iba|iban|sigue|siguen|anda|andan|soy|eres|es|somos|sois|son|era|eran|fue|fueron|será|serán|sea|sean|fuéramos|fuesen)$/.test(w1)) {
      const v2 = classifyVerbForm(w2, '');
      if (v2 && (v2.kind === 'gerund' || v2.kind === 'participle')) {
        return { length: 2, text: cleanWords.slice(idx, idx + 2).join(' '), isFinite: true, label: v2.kind === 'gerund' ? 'Perífrasis progresiva' : 'Voz pasiva perifrástica' };
      }
    }

    return null;
  }

  // --------------------------------------------------------------------------
  // 4. ETIQUETADOR MORFOLÓGICO DE LAS 9 CATEGORÍAS CROMÁTICAS (100% OFFLINE)
  // --------------------------------------------------------------------------
  const CATEGORY_META = {
    sustantivo:   { label: 'Sustantivo', short: 'Sust.', defaultHex: '#dc3545' },
    verbo:        { label: 'Verbo', short: 'Verbo', defaultHex: '#28a745' },
    pronombre:    { label: 'Pronombre', short: 'Pron.', defaultHex: '#6f42c1' },
    determinante: { label: 'Artículo / Det.', short: 'Art/Det', defaultHex: '#fd7e14' },
    genitivo:     { label: 'Genitivo', short: 'Gen.', defaultHex: '#007bff' },
    preposicion:  { label: 'Preposición', short: 'Prep.', defaultHex: '#eab308' },
    adjetivo:     { label: 'Adjetivo', short: 'Adj.', defaultHex: '#e91e63' },
    adverbio:     { label: 'Adverbio / Conj.', short: 'Adv/Conj', defaultHex: '#6c757d' },
    secundario:   { label: 'Secundario / Num.', short: 'Sec.', defaultHex: '#b19cd9' }
  };

  function getCustomColorHex(catId) {
    if (typeof window.getExegesisColorMap === 'function') {
      const m = window.getExegesisColorMap();
      if (m && m[catId] && m[catId].hex) return m[catId].hex;
    }
    return (CATEGORY_META[catId] && CATEGORY_META[catId].defaultHex) || '#64748b';
  }

  function analyzeTokensOffline(phraseText) {
    const rawTokens = String(phraseText || '').trim().split(/\s+/).filter(Boolean);
    const cleanWords = rawTokens.map(cleanToken);
    const result = new Array(rawTokens.length);

    // Pre-marcar perífrasis verbales para que ningún auxiliar o infinitivo unido se etiquete mal
    const periphrasisMap = {};
    for (let i = 0; i < cleanWords.length; i++) {
      const peri = detectVerbalPeriphrasisSpan(cleanWords, i);
      if (peri) {
        for (let k = 0; k < peri.length; k++) {
          const wk = cleanWords[i + k].toLowerCase();
          if (k === 1 && peri.length === 3 && /^(a|de|que)$/.test(wk)) {
            periphrasisMap[i + k] = { catId: wk === 'que' ? 'adverbio' : 'preposicion', detail: `Nexo de perífrasis (${peri.text})`, inPeriphrasis: true };
          } else {
            periphrasisMap[i + k] = { catId: 'verbo', detail: peri.label, isFiniteVerb: peri.isFinite, inPeriphrasis: true, periphrasisText: peri.text };
          }
        }
        i += peri.length - 1;
      }
    }

    for (let i = 0; i < rawTokens.length; i++) {
      const raw = rawTokens[i];
      const clean = cleanWords[i];
      const low = clean.toLowerCase();
      const prevLow = i > 0 ? cleanWords[i - 1].toLowerCase() : '';
      const nextLow = i + 1 < cleanWords.length ? cleanWords[i + 1].toLowerCase() : '';

      if (!clean || clean === '…' || /^\d+$/.test(clean)) {
        result[i] = { idx: i, raw, clean, catId: null, detail: 'Marcador' };
        continue;
      }

      if (periphrasisMap[i]) {
        const pm = periphrasisMap[i];
        result[i] = {
          idx: i, raw, clean,
          catId: pm.catId,
          catLabel: CATEGORY_META[pm.catId].short,
          hex: getCustomColorHex(pm.catId),
          detail: pm.detail,
          isFiniteVerb: !!pm.isFiniteVerb,
          inPeriphrasis: true,
          periphrasisText: pm.periphrasisText || ''
        };
        continue;
      }

      let catId = 'sustantivo';
      let detail = 'Sustantivo';
      let isFiniteVerb = false;
      let isInfinitive = false;
      let isParticiple = false;
      let isImperative = false;

      // 1. Genitivo ("de / del" modificando sustantivo anterior, no parte de locución preposicional como "en lugar de")
      const isPartOfPrepLoc = (prevLow === 'lugar' || prevLow === 'vez' || prevLow === 'medio' || prevLow === 'causa' || prevLow === 'favor' || prevLow === 'acerca' || prevLow === 'pesar' || prevLow === 'delante' || prevLow === 'detrás' || prevLow === 'después' || prevLow === 'antes' || prevLow === 'lejos' || prevLow === 'fuera' || prevLow === 'dentro' || prevLow === 'parte');
      if ((low === 'de' || low === 'del') && !isPartOfPrepLoc && (i === 0 || (!FINITE_VERBS_LEXICON.has(prevLow) && prevLow !== 'dejar'))) {
        catId = 'genitivo';
        detail = low === 'del' ? 'Contracción Genitiva (de + el)' : 'Partícula Genitiva / Preposición';
      }
      // 2. Preposiciones simples
      else if (SIMPLE_PREPOSITIONS.has(low)) {
        catId = 'preposicion';
        detail = low === 'al' ? 'Contracción Preposicional (a + el)' : 'Preposición';
      }
      // 3. Conjunciones y Adverbios (-mente, negación, conectores)
      else if (COORDINATING_CONJ.has(low) || SUBORDINATING_SINGLE_CONJ.has(low) || FOCAL_ADVERBS.has(low) || (/^[a-záéíóúñ]{3,}mente$/.test(low))) {
        // Cuidado con "como" verbo (raro) vs "como" conjunción/adverbio, o "mas" sin tilde
        catId = 'adverbio';
        detail = (COORDINATING_CONJ.has(low) || SUBORDINATING_SINGLE_CONJ.has(low)) ? 'Conjunción / Conector lógico' : 'Adverbio';
      }
      // 4. Desambiguación de "que"
      else if (low === 'que') {
        if (prevLow && (ARTICLES_DEF_INDEF.has(prevLow) || (!FINITE_VERBS_LEXICON.has(prevLow) && !SUBORDINATING_SINGLE_CONJ.has(prevLow) && !SIMPLE_PREPOSITIONS.has(prevLow) && prevLow !== 'tanto' && prevLow !== 'manera' && prevLow !== 'modo' && prevLow !== 'así' && prevLow !== 'más' && prevLow !== 'mejor'))) {
          catId = 'pronombre';
          detail = 'Pronombre relativo';
        } else {
          catId = 'adverbio';
          detail = 'Conjunción subordinante / completiva';
        }
      }
      // 5. Artículos vs Pronombres clíticos de objeto directo ("lo, la, los, las")
      else if (ARTICLES_DEF_INDEF.has(low)) {
        const nextVerb = nextLow ? classifyVerbForm(nextLow, '') : null;
        if ((low === 'lo' || low === 'la' || low === 'los' || low === 'las') && nextVerb && nextVerb.kind === 'finite' && nextLow !== 'que') {
          catId = 'pronombre';
          detail = 'Pronombre clítico de objeto directo';
        } else {
          catId = 'determinante';
          detail = 'Artículo determinante';
        }
      }
      // 6. Determinantes demostrativos, posesivos y cuantificadores
      else if (DETERMINERS.has(low)) {
        // Si va al final o seguido de preposición/verbo sin sustantivo ("todos pecaron", "de vosotros"), actúa como pronombre; si precede sustantivo/adjetivo, determinante
        const nextIsNounOrAdj = nextLow && !SIMPLE_PREPOSITIONS.has(nextLow) && !COORDINATING_CONJ.has(nextLow) && !FINITE_VERBS_LEXICON.has(nextLow) && nextLow !== 'que';
        if (nextIsNounOrAdj) {
          catId = 'determinante';
          detail = 'Determinante';
        } else if (/^(todos|todas|algunos|ninguno|muchos|pocos|otros|éstos|esos|aquellos)$/.test(low)) {
          catId = 'pronombre';
          detail = 'Pronombre cuantificador/demostrativo';
        } else {
          catId = 'determinante';
          detail = 'Determinante';
        }
      }
      // 7. Pronombres personales, clíticos, relativos e interrogativos
      else if (PRONOUNS_PERSONAL_CLITIC.has(low) || PRONOUNS_REL_INTERROG.has(low)) {
        catId = 'pronombre';
        detail = PRONOUNS_REL_INTERROG.has(low) ? 'Pronombre relativo / interrogativo' : 'Pronombre personal';
      }
      // 8. Numerales y Secundarios
      else if (NUMERALS_AND_SECONDARY.has(low)) {
        catId = 'secundario';
        detail = /^(oh|ay|amén|amen|aleluya|hosanna|selah|ea)$/.test(low) ? 'Partícula enfática / Interjección' : 'Numeral';
      }
      // 9. Verbos (conjugados, infinitivos, gerundios, participios)
      else {
        const vInfo = classifyVerbForm(clean, prevLow);
        if (vInfo) {
          catId = 'verbo';
          detail = vInfo.detail;
          isFiniteVerb = vInfo.kind === 'finite';
          isInfinitive = vInfo.kind === 'infinitive';
          isParticiple = vInfo.kind === 'gerund' || vInfo.kind === 'participle';
          isImperative = !!vInfo.isImperative;
        }
        // 10. Adjetivos calificativos (léxico o sufijos adjetivales claros)
        else if (COMMON_ADJECTIVES.has(low) || (/^[a-záéíóúñ]{3,}(oso|osa|osos|osas|ivo|iva|ivos|ivas|ble|bles|ico|ica|icos|icas)$/.test(low) && !/^(público|cántico|pórtico)$/.test(low))) {
          catId = 'adjetivo';
          detail = 'Adjetivo calificativo';
        }
        // 11. Sustantivos (por defecto nombres propios con mayúscula y núcleos nominales)
        else {
          catId = 'sustantivo';
          detail = /^[A-ZÁÉÍÓÚÑ]/.test(clean) && i > 0 ? 'Sustantivo propio' : 'Sustantivo';
        }
      }

      result[i] = {
        idx: i,
        raw,
        clean,
        catId,
        catLabel: CATEGORY_META[catId].short,
        hex: getCustomColorHex(catId),
        detail,
        isFiniteVerb,
        isInfinitive,
        isParticiple,
        isImperative
      };
    }

    return result;
  }

  // --------------------------------------------------------------------------
  // 5. CLASIFICADOR SEMÁNTICO DE LOS 19 GENITIVOS CON PRUEBA PERSONALIZADA EN VIVO
  // --------------------------------------------------------------------------
  function classifyGenitiveDeep(genPhraseText, anchorLineText, explicitTargetWord) {
    const gClean = String(genPhraseText || '').replace(/^[•\-–—….\s]+/, '').trim();
    const bNoun = gClean.replace(/^(del|de la|de los|de las|de su|de sus|de nuestro|de nuestra|de vuestro|de vuestra|de|of\s+the|of)\s+/i, '').replace(/[,.;:!?»"”’')\]]+$/g, '').trim();

    // Determinar sustantivo cabeza (A) en la frase ancla
    let headNoun = explicitTargetWord || '';
    if (!headNoun && anchorLineText) {
      const aTokens = analyzeTokensOffline(anchorLineText);
      for (let i = aTokens.length - 1; i >= 0; i--) {
        if (aTokens[i].catId === 'sustantivo' || aTokens[i].catId === 'pronombre') {
          headNoun = aTokens[i].clean;
          break;
        }
      }
    }
    const hLow = (headNoun || '').toLowerCase();
    const bLow = bNoun.toLowerCase();

    // 1. Partitivo ("cada uno de vosotros", "algunos de ellos", "muchos de los judíos")
    if (/^(uno|cada|alguno|algunos|alguna|ninguno|muchos|pocos|parte|mitad|resto|remanente|primicias|mayoría|todo|todos)$/.test(hLow) ||
        /\b(cada uno|todos|algunos|vosotros|ellos|nosotros)\b/i.test(gClean) && /^(uno|parte|alguno|ninguno)/.test(hLow)) {
      return {
        genId: 'Partitive',
        reason: `«${headNoun || 'El núcleo'}» señala un individuo o porción dentro del grupo total «${bNoun}» (Genitivo Partitivo: parte del todo).`,
        liveTest: `Prueba en vivo: «${headNoun || 'Parte'} perteneciente al grupo entero de ${bNoun}».`
      };
    }

    // 2. Material ("vaso de barro", "corona de espinas", "arca de madera", "altar de piedra")
    if (/\b(oro|plata|bronce|hierro|piedra|barro|madera|polvo|lino|espinas|cuero|fuego|agua)\b/i.test(bLow) && !ACTION_NOUNS_ES.has(hLow)) {
      return {
        genId: 'Material',
        reason: `Indica la materia o sustancia de la cual está hecho «${headNoun || 'el objeto'}» (Genitivo de Material).`,
        liveTest: `Prueba en vivo: «${headNoun || 'Algo'} hecho de ${bNoun}».`
      };
    }

    // 3. Contenido ("copa de vino", "lleno de fe", "multitud de ángeles", "grupo de abogados")
    if (/^(copa|vaso|cántaro|arca|cesta|lleno|llena|llenos|multitud|nube|grupo|manada|ejército|cantidad)$/.test(hLow)) {
      return {
        genId: 'Contents',
        reason: `«${bNoun}» expresa aquello de lo que está lleno o compuesto «${headNoun}» (Genitivo de Contenido).`,
        liveTest: `Prueba en vivo: «${headNoun} lleno o compuesto de ${bNoun}».`
      };
    }

    // 3b. Productor ("fruto del Espíritu", "consolación de las Escrituras") vs Producto ("Dios de paz", "Dios de esperanza", "Padre de misericordias")
    if (/^(fruto|frutos|consolación|consuelo|gozo|paz)$/.test(hLow) && /\b(espíritu|escrituras|fe)\b/i.test(bLow)) {
      return {
        genId: 'Producer',
        reason: `«${bNoun}» es quien produce «${headNoun}» (Genitivo Productor).`,
        liveTest: `Prueba en vivo: «${headNoun} producido por ${bNoun}».`
      };
    }
    if (/^(dios|señor|padre)$/.test(hLow) && /\b(paz|esperanza|consolación|consuelo|gloria|paciencia|gracia|misericordia|misericordias)\b/i.test(bLow)) {
      return {
        genId: 'Product',
        reason: `«${headNoun}» es la fuente personal que produce y otorga «${bNoun}» (Genitivo de Producto).`,
        liveTest: `Prueba en vivo: «${headNoun} que produce/da ${bNoun}».`
      };
    }

    // 4. Epexegético / Aposición ("iglesia de los tesalonicenses", "don del Espíritu", "señal de la circuncisión", "ciudad de David")
    if (/^(iglesia|don|señal|sello|arras|nombre|fiesta|ciudad|tierra|día)$/.test(hLow) && /\b(tesalonicenses|corintios|efesios|espíritu|circuncisión|vida|promesa)\b/i.test(bLow)) {
      return {
        genId: 'Epexegetical',
        reason: `«${bNoun}» especifica o identifica exactamente en qué consiste «${headNoun}» (Genitivo Epexegético / Aposicional).`,
        liveTest: `Prueba en vivo: «${headNoun} que consiste específicamente en ${bNoun}».`
      };
    }

    // 5. Sustantivo de Acción -> Subjetivo vs Objetivo vs Plenario (¡con transformación en vivo!)
    if (ACTION_NOUNS_ES.has(hLow)) {
      const isPersonalAgent = /\b(dios|cristo|jesús|jesucristo|señor|padre|espíritu|pablo|vosotros|nosotros|todos|santos|hombres)\b/i.test(bLow);
      const clearlyObjective = /^(difusión|predicación|temor|conocimiento|esperanza|testimonio|enseñanza|perdón|lavamiento)$/.test(hLow) && !/\b(nuestro|vuestro)\b/i.test(bLow);
      if (clearlyObjective) {
        return {
          genId: 'Objective',
          reason: `«${headNoun}» implica una acción verbal que recae sobre «${bNoun}» (Genitivo Objetivo).`,
          liveTest: `Contraste en vivo: Subjetivo = «${bNoun} realiza la ${headNoun}» vs. Objetivo = «alguien realiza la ${headNoun} hacia/de ${bNoun}» → Aquí encaja Objetivo.`
        };
      }
      if (isPersonalAgent) {
        return {
          genId: 'Subjective',
          reason: `«${headNoun}» es un sustantivo de acción y «${bNoun}» es un agente personal que puede ejecutarla (Genitivo Subjetivo; evalúa también Objetivo o Plenario según el contexto).`,
          liveTest: `Prueba doble en vivo: 1) Subjetivo: «${bNoun} ejerce/produce ${headNoun}» | 2) Objetivo: «alguien dirige su ${headNoun} hacia ${bNoun}».`
        };
      }
    }

    // 6. Atribuido ("riquezas de su gloria", "grandeza de su poder", "novedad de vida") vs Atributivo ("palabra de verdad", "riquezas injustas / de maldad")
    if (/^(riqueza|riquezas|grandeza|abundancia|multitud|gloria|fuerza|anchura|longitud|profundidad|altura|novedad)$/.test(hLow)) {
      return {
        genId: 'Attributed',
        reason: `El sustantivo cabeza «${headNoun}» funciona semánticamente como cualidad intensa atribuida a «${bNoun}» (Genitivo Atribuido, común en hebraísmos paulinos).`,
        liveTest: `Prueba en vivo: «${bNoun} sumamente rico/glorioso (${headNoun} de ${bNoun})».`
      };
    }
    if (/^(verdad|justicia|santidad|luz|vida|paz|ira|maldad|iniquidad|gloria|poder)$/.test(bLow)) {
      return {
        genId: 'Attributive',
        reason: `«de ${bNoun}» califica como un adjetivo la cualidad de «${headNoun || 'su núcleo'}» (Genitivo Atributivo).`,
        liveTest: `Prueba en vivo: «${headNoun || 'sustantivo'} caracterizado por ${bNoun} (ej. verdadero / santo / glorioso)».`
      };
    }

    // 7. Subordinación / Dominio ("Rey de reyes", "Señor del sábado", "Señor de todo") vs Relación interpersonal/familiar ("hijo de David", "siervo de Cristo")
    if (/^(rey|señor|cabeza|príncipe|autoridad|dominio)$/.test(hLow) && !/\b(jesucristo|jesús|dios)\b/i.test(bLow)) {
      return {
        genId: 'Subordination',
        reason: `«${headNoun}» ejerce autoridad, dominio o señorío sobre «${bNoun}» (Genitivo de Subordinación).`,
        liveTest: `Prueba en vivo: «${headNoun} sobre ${bNoun}».`
      };
    }
    if (/^(hijo|hijos|padre|madre|hermano|hermanos|esposa|mujer|siervo|siervos|esclavo|apóstol|apóstoles|discípulo|ministro)$/.test(hLow)) {
      return {
        genId: 'Relationship',
        reason: `Indica parentesco, vínculo personal u oficio relacional de «${headNoun}» respecto a «${bNoun}» (Genitivo de Relación).`,
        liveTest: `Prueba en vivo: «${headNoun} en vínculo relacional/familiar con ${bNoun}».`
      };
    }
    if (/^(camino|puerta|entrada|senda)$/.test(hLow)) {
      return {
        genId: 'Destination',
        reason: `Indica la meta o destino hacia donde conduce «${headNoun}» (Genitivo de Destino).`,
        liveTest: `Prueba en vivo: «${headNoun} que conduce hacia ${bNoun}».`
      };
    }

    // 8. Posesivo por defecto claro
    return {
      genId: 'Possessive',
      reason: `Expresa pertenencia, vínculo propio o dependencia de «${headNoun || 'el sustantivo anterior'}» respecto a «${bNoun}» (Genitivo Posesivo; verifica las demás pruebas si hay matiz verbal o cualitativo).`,
      liveTest: `Prueba en vivo: «${headNoun || 'A'} que pertenece o corresponde a ${bNoun}».`
    };
  }

  // --------------------------------------------------------------------------
  // 6. ESCÁNER DE SUB-FRASES INTERNAS PENDIENTES DE DIVIDIR (RESPETA PERÍFRASIS)
  // --------------------------------------------------------------------------
  function scanInternalSubPhrases(lineText) {
    const rawWords = String(lineText || '').trim().split(/\s+/).filter(Boolean);
    if (rawWords.length < 4) return [];

    const tokens = analyzeTokensOffline(lineText);
    const cleanWords = tokens.map(t => t.clean);
    const cutIndices = [];

    for (let i = 2; i < rawWords.length - 1; i++) {
      // NUNCA cortar en medio de una perífrasis verbal ("puede | servir", "dejar | de | difundir")
      if (tokens[i].inPeriphrasis && tokens[i - 1] && tokens[i - 1].inPeriphrasis) continue;
      if (i >= 1 && /^(dejar|deja|dejó|cesar|cesa|tratar|trata|acabar|acaba|comenzar|comienza|comenzó|empezar|empezó|ir|va|van|volver|volvió|tener|tiene|obligar|obligarte)$/i.test(stripEnclitics(cleanWords[i - 1].toLowerCase()).base) && /^(de|a|que)$/i.test(cleanWords[i])) {
        continue;
      }

      const restStr = cleanWords.slice(i).join(' ');
      const prevRaw = rawWords[i - 1];
      const prevHasClausePunct = /[;:.!?]$/.test(prevRaw) || (prevRaw.endsWith(',') && i >= 3);
      const wLow = cleanWords[i].toLowerCase();
      const prevLow = cleanWords[i - 1].toLowerCase();

      // A. Locución conjuntiva subordinante interna ("... para que ...", "... porque ...", "... aunque ...", "... y sin embargo ...")
      const conjLoc = CONJ_LOCUTIONS_ES.find(c => c.re.test(restStr));
      if (conjLoc && (prevHasClausePunct || !/^(pero|mas|sino)$/i.test(wLow) || i >= 3)) {
        // Evitar cortar comparación corta sin verbo como "como árbol" si solo quedan 2 palabras
        cutIndices.push({ wordIndex: i, reason: `Inicia cláusula de Conjunción (${conjLoc.desc})` });
        i += 1;
        continue;
      }

      // B. Locución preposicional clara ("... en lugar de ...", "... por medio de ...", "... conforme a ...", "... para con ...")
      const prepLoc = PREP_LOCUTIONS_ES.find(p => p.re.test(restStr));
      if (prepLoc) {
        cutIndices.push({ wordIndex: i, reason: `Inicia frase ${prepLoc.type === 'Infinitive' ? 'de Infinitivo' : 'Preposicional'} («${prepLoc.label}»)` });
        i += 2;
        continue;
      }

      // C. "para + infinitivo" interno ("... para recolectar ...", "... para distribuir ...", "... para perseguirte ...")
      if ((wLow === 'para' || wLow === 'sin') && i + 1 < tokens.length && tokens[i + 1].isInfinitive) {
        cutIndices.push({ wordIndex: i, reason: `Inicia frase de Infinitivo de Propósito/Modo («${cleanWords[i]} ${cleanWords[i + 1]}…»)` });
        i += 1;
        continue;
      }

      // D. Cláusula relativa interna ("... que soportáis", "... el cual ...", "... quien ...") tras sustantivo
      if ((/^(el cual|la cual|los cuales|las cuales|quien|quienes|cuyo|cuya|cuyos|cuyas)\b/i.test(restStr)) ||
          (wLow === 'que' && tokens[i - 1] && (tokens[i - 1].catId === 'sustantivo' || prevRaw.endsWith(',')) && tokens.slice(i + 1, i + 5).some(t => t.isFiniteVerb))) {
        cutIndices.push({ wordIndex: i, reason: 'Inicia cláusula Relativa modificadora de sustantivo' });
        i += 1;
        continue;
      }

      // E. Frase Genitiva interna clara ("... del Evangelio", "... de los tesalonicenses", "... de su traducción") tras sustantivo y cuando ya hubo verbo o frase previa larga
      const prevIsLocHead = /^(lugar|vez|medio|causa|favor|acerca|pesar|delante|detrás|después|antes|lejos|fuera|dentro|parte|fines|fin|cantidad|grupo)$/i.test(prevLow);
      if ((wLow === 'del' || (wLow === 'de' && /^(la|el|los|las|su|sus|nuestro|nuestra|vuestro|vuestra|dios|cristo|jesús|señor)/i.test(cleanWords[i + 1] || ''))) &&
          !prevIsLocHead && tokens[i - 1] && tokens[i - 1].catId === 'sustantivo' && i >= 4) {
        cutIndices.push({ wordIndex: i, reason: `Inicia modificador Genitivo («${cleanWords.slice(i, Math.min(cleanWords.length, i + 3)).join(' ')}»)` });
        i += 1;
        continue;
      }

      // F. Frase preposicional circunstancial tras objeto completo ("... en las iglesias", "... por vuestra paciencia", "... por el mundo")
      if (/^(en|por|con|desde|hacia|hasta|sobre|entre|mediante|según|contra)$/.test(wLow) &&
          i >= 4 && tokens.slice(0, i).some(t => t.isFiniteVerb || t.isInfinitive || t.isParticiple) &&
          !(prevLow === 'gloriamos' || prevLow === 'creer' || prevLow === 'confiar')) {
        cutIndices.push({ wordIndex: i, reason: `Inicia frase Preposicional circunstancial («${cleanWords[i]} ${cleanWords[i + 1] || ''}…»)` });
        i += 1;
      }
    }

    if (!cutIndices.length) return [];

    // Construir vista previa de los segmentos resultantes
    const segments = [];
    let start = 0;
    cutIndices.forEach(c => {
      if (c.wordIndex > start) {
        segments.push({ text: rawWords.slice(start, c.wordIndex).join(' '), cutAt: c.wordIndex, reason: c.reason });
        start = c.wordIndex;
      }
    });
    segments.push({ text: rawWords.slice(start).join(' '), cutAt: null, reason: '' });
    return segments.length > 1 ? { cuts: cutIndices.map(c => c.wordIndex), segments } : [];
  }

  // --------------------------------------------------------------------------
  // 7. ANALIZADOR PROFUNDO DE UNA LÍNEA EN SU CONTEXTO (CORAZÓN DEL MODO A)
  // --------------------------------------------------------------------------
  function analyzeLineDeepOffline(lineObj, prevLineObj, nextLineObj) {
    const rawText = String((lineObj && lineObj.text) || '').trim();
    const stripped = rawText.replace(/^[•\-–—….\s]+/, '').trim();
    if (!stripped) {
      return {
        suggestedType: 'Unmarked',
        suggestedRel: '',
        suggestedGen: '',
        confidence: 'baja',
        headline: 'Línea vacía',
        reason: 'Ingresa texto bíblico en esta línea.',
        tokens: [],
        finiteVerbs: [],
        splitPlan: null,
        goldenRuleAlert: null,
        mismatchAlert: null,
        genitiveTest: null,
        greekHint: ''
      };
    }

    const tokens = analyzeTokensOffline(stripped);
    const cleanWords = tokens.map(t => t.clean).filter(Boolean);
    const finiteVerbs = [];
    const seenPeri = new Set();
    tokens.forEach(t => {
      if (t.inPeriphrasis && t.periphrasisText && t.isFiniteVerb && !seenPeri.has(t.periphrasisText)) {
        seenPeri.add(t.periphrasisText);
        finiteVerbs.push(t.periphrasisText);
      } else if (t.isFiniteVerb && !t.inPeriphrasis) {
        finiteVerbs.push(t.clean);
      }
    });
    const hasImperative = tokens.some(t => t.isImperative);

    // Detectar si hay adverbios focalizadores iniciales antes de una conjunción/preposición (ej. "especialmente si...", "aun en...", "no por obras")
    let leadOffset = 0;
    while (leadOffset < tokens.length - 1 && tokens[leadOffset] &&
           /^(especialmente|particularmente|incluso|aun|aún|también|tambien|tampoco|no|ciertamente|verdaderamente|solo|sólo|solamente)$/i.test(tokens[leadOffset].clean)) {
      leadOffset++;
    }
    const effectiveStartStr = cleanWords.slice(leadOffset).join(' ');
    const leadPrefixNote = leadOffset > 0 ? ` (precedida por el adverbio focalizador «${cleanWords.slice(0, leadOffset).join(' ')}»)` : '';

    let suggestedType = 'Unmarked';
    let suggestedRel = '';
    let suggestedGen = '';
    let confidence = 'alta';
    let headline = '';
    let reason = '';
    let greekHint = '';
    let genitiveTest = null;

    const firstToken = tokens[0];
    const effToken = tokens[leadOffset] || firstToken;
    const prevText = (prevLineObj && prevLineObj.text) ? prevLineObj.text.trim() : '';

    // Soporte bilingüe automático cuando se carga una tarea del curso EQUIP en inglés (ESV)
    const isEn = /\b(the|and|for|with|from|into|unto|which|who|whom|whose|ought|always|give|thanks|every|your|our|shall|have|been|will|would|not|are|was|were|because|although|therefore)\b/i.test(stripped);
    if (isEn) {
      if (/^of\b/i.test(stripped)) {
        suggestedType = 'Genitive';
        suggestedGen = /every one|all|some|each/i.test(stripped) ? 'Partitive' : 'Possessive';
        headline = `Frase Genitiva [GEN 🟦] (ESV) → Candidata a ${suggestedGen}`;
        reason = 'Inicia con «of» modificando al sustantivo núcleo anterior (L2.4 y L5.2).';
      } else if (/^(who|whom|whose|which|where|whoever)\b/i.test(stripped)) {
        suggestedType = 'Relative';
        headline = 'Frase Relativa [REL 🟩] (ESV) → Modifica sustantivo antecedente';
        reason = 'Inicia con pronombre relativo en inglés («who/which/whose»), describiendo al sustantivo referente anterior (L8.4).';
      } else if (/^(in order that|so that)\b/i.test(stripped)) {
        suggestedType = 'Conjunction'; suggestedRel = 'Purpose'; greekHint = 'ἵνα / ὥστε';
        headline = 'Frase de Conjunción [C] (ESV) → Propósito / Resultado';
        reason = 'Inicia con «in order that / so that» (evalúa Propósito intencional vs Resultado efectivo, L4.3).';
      } else if (/^(because|since)\b/i.test(stripped) || (/^for\b/i.test(stripped) && /\b(is|are|was|were|have|has|had|ought|know|knew|will|shall|did|do|does|loved|gave|came|went|made|said|may|might|can|could|should|would|must)\b/i.test(stripped))) {
        suggestedType = 'Conjunction'; suggestedRel = 'Ground'; greekHint = 'γάρ / ὅτι';
        headline = 'Frase de Conjunción [C] (ESV) → Fundamento (Ground)';
        reason = 'Inicia con conjunción causal («for / because / since») que fundamenta la afirmación ancla (L4.3 y L7.4).';
      } else if (/^(therefore|thus|consequently)\b/i.test(stripped)) {
        suggestedType = 'Conjunction'; suggestedRel = 'Result'; greekHint = 'οὖν / διό';
        headline = 'Frase de Conjunción [C] (ESV) → Resultado / Inferencia';
        reason = 'Inicia con conector inferencial («therefore»), expresando consecuencia lógica (L4.3).';
      } else if (/^(although|though|even though)\b/i.test(stripped)) {
        suggestedType = 'Conjunction'; suggestedRel = 'Concessive';
        headline = 'Frase de Conjunción [C] (ESV) → Concesiva';
        reason = 'Inicia con conjunción concesiva («although / though», L4.5).';
      } else if (/^(if|unless)\b/i.test(stripped)) {
        suggestedType = 'Conjunction'; suggestedRel = 'Condition';
        headline = 'Frase de Conjunción [C] (ESV) → Condición';
        reason = 'Inicia con conjunción condicional («if / unless», L4.3).';
      } else if (/^(when|while|until|after|before)\b/i.test(stripped)) {
        suggestedType = 'Conjunction'; suggestedRel = 'Temporal';
        headline = 'Frase de Conjunción [C] (ESV) → Temporal';
        reason = 'Inicia con marcador temporal (L4.3).';
      } else if (/^(but|yet|rather|instead)\b/i.test(stripped)) {
        suggestedType = 'Conjunction'; suggestedRel = 'Negative';
        headline = 'Frase de Conjunción [C] (ESV) → Contraste (Negative)';
        reason = 'Inicia con conjunción adversativa («but / yet / rather», L4.4).';
      } else if (/^(and|or|nor)\b/i.test(stripped)) {
        suggestedType = 'Conjunction';
        headline = 'Frase de Conjunción Coordinante [C] (ESV)';
        reason = 'Inicia con conjunción coordinante («and / or / nor»); verifica si forma Lista paralela (L2.5).';
      } else if (/^(not\s+)?to\s+(be|give|make|do|walk|live|love|serve|know|keep|glorify|fulfill|proclaim|suffer|work|pray|obey)\b/i.test(stripped)) {
        suggestedType = 'Infinitive'; suggestedRel = 'Purpose';
        headline = 'Frase de Infinitivo [INF] (ESV) → Propósito o Contenido';
        reason = 'Inicia con «to + verbo» en infinitivo inglés (L8.3).';
      } else if (/^(having\s+\w+|[a-z]+ing)\b/i.test(stripped) && !/^(king|thing|nothing|something|everything|morning|evening|offering|blessing|beginning)\b/i.test(stripped)) {
        suggestedType = 'Participle'; suggestedRel = 'Manner';
        headline = 'Frase de Participio [PA] (ESV) → Medio, Manera, Tiempo o Fundamento';
        reason = 'Inicia con participio inglés en «-ing / having…» (L8.2).';
      } else if (/^(in|by|with|through|from|unto|into|upon|on|at|before|among|concerning|according to|about|for|to|against|without)\b/i.test(stripped)) {
        suggestedType = 'Prepositional'; suggestedRel = /^according to/i.test(stripped) ? 'Standard' : (/^(by|through)/i.test(stripped) ? 'Means' : (/^from/i.test(stripped) ? 'Source' : 'Locative'));
        headline = `Frase Preposicional [PR] (ESV) → Candidata a ${suggestedRel}`;
        reason = 'Inicia con preposición seguida de objeto nominal en inglés (L9.3).';
      } else {
        suggestedType = 'Unmarked';
        headline = 'Proposición Sin Marca [U] (ESV)';
        reason = 'Cláusula en inglés sin conjunción, preposición ni relativo inicial (verifica si es proposición principal L7.3 o aposición nominal L9.4).';
      }
      return {
        suggestedType, suggestedRel, suggestedGen, confidence: 'alta', headline, reason,
        tokens: [], finiteVerbs: [], hasImperative: false, splitPlan: null,
        goldenRuleAlert: null,
        mismatchAlert: (lineObj && lineObj.type && lineObj.type !== suggestedType) ? { currentType: lineObj.type, recommendedType: suggestedType, message: `Marcaste «${lineObj.type}», pero en inglés ESV corresponde a «${suggestedType}».` } : null,
        genitiveTest: null, greekHint
      };
    }

    // CASO 1: Locuciones conjuntivas o conjunciones (incluyendo tras adverbio focalizador como "especialmente si" o "y cuando")
    let afterCoordStr = '';
    let hasLeadCoord = false;
    if (/^(y|e|ni|o|u|pero|mas)$/i.test(cleanWords[0] || '') && cleanWords.length > 2) {
      afterCoordStr = cleanWords.slice(1).join(' ');
      hasLeadCoord = true;
    }

    const conjDirect = CONJ_LOCUTIONS_ES.find(c => c.re.test(stripped)) ||
                       (leadOffset > 0 ? CONJ_LOCUTIONS_ES.find(c => c.re.test(effectiveStartStr)) : null) ||
                       (hasLeadCoord ? CONJ_LOCUTIONS_ES.find(c => c.re.test(afterCoordStr)) : null);

    // CASO 2: Locuciones preposicionales
    const prepDirect = PREP_LOCUTIONS_ES.find(p => p.re.test(stripped)) ||
                       (leadOffset > 0 ? PREP_LOCUTIONS_ES.find(p => p.re.test(effectiveStartStr)) : null);

    // Evaluación en orden de especificidad lingüística:
    if (prepDirect) {
      suggestedType = prepDirect.type;
      suggestedRel = prepDirect.rel;
      greekHint = prepDirect.greek;
      headline = `${suggestedType === 'Infinitive' ? 'Frase de Infinitivo [INF]' : 'Frase Preposicional [PR]'} → ${prepDirect.label}`;
      reason = `Inicia con la locución «${prepDirect.label}»${leadPrefixNote}, que funciona como ${suggestedType === 'Infinitive' ? 'construcción infinitiva de Propósito (L8.3)' : 'modificador preposicional subordinado (L9.3)'}.`;
    }
    // Genitivo vs Preposicional con "de / del / of"
    else if (/^(del|de|of)\b/i.test(effectiveStartStr) && leadOffset === 0) {
      const prevTokens = prevText ? analyzeTokensOffline(prevText) : [];
      const prevEndsWithMotionOrSourceVerb = /\b(salió|salieron|vino|vinieron|desciende|descendió|procede|huyó|libró|libertados|apartó|gracia.*paz|nacido|lleno)\b/i.test(prevText) &&
        !(prevTokens.length && prevTokens[prevTokens.length - 1].catId === 'sustantivo' && !/\bpaz\b/i.test(prevTokens[prevTokens.length - 1].clean));

      if (prevEndsWithMotionOrSourceVerb) {
        suggestedType = 'Prepositional';
        suggestedRel = 'Source';
        greekHint = 'ἀπό / ἐκ (+ genitivo de procedencia)';
        headline = 'Frase Preposicional [PR] → Fuente / Separación';
        reason = 'Aunque inicia con «de / del», aquí modifica a una acción o bendición indicando procedencia/origen («desde»), no posesión adnominal (Lección 2.4 y 9.3).';
      } else {
        suggestedType = 'Genitive';
        const gInfo = classifyGenitiveDeep(stripped, prevText, lineObj && lineObj.targetWord);
        suggestedGen = gInfo.genId;
        genitiveTest = gInfo.liveTest;
        greekHint = 'Caso Genitivo adnominal (-ου / -ης / -ων)';
        headline = `Frase Genitiva [GEN 🟦] → Candidata a ${gInfo.genId}`;
        reason = gInfo.reason;
      }
    }
    // Pronombres relativos explícitos o cláusulas sustantivadas ("el que...", "los que...", "lo que...")
    else if (/^(el que|la que|los que|las que|lo que|quienquiera que)\b/i.test(stripped)) {
      suggestedType = 'Substantival';
      suggestedRel = 'Content';
      greekHint = 'Artículo + Participio sustantivado (ὁ + part.) o ὅς ἄν';
      headline = 'Frase Sustantival [SUB] (Relativa libre sin antecedente)';
      reason = `Inicia con «${cleanWords.slice(0, 2).join(' ')}» sin sustantivo antecedente previo: toda la cláusula equivale a un sustantivo («la persona/aquello que…», L9.5).`;
    }
    else if (/^(el cual|la cual|los cuales|las cuales|lo cual|quien|quienes|cuyo|cuya|cuyos|cuyas|donde)\b/i.test(stripped)) {
      suggestedType = 'Relative';
      greekHint = 'Pronombre relativo ὅς, ἥ, ὅ';
      headline = 'Frase Relativa [REL 🟩] → Modifica sustantivo antecedente';
      reason = `Inicia con el relativo «${cleanWords[0]}»${cleanWords[1] && /cual/i.test(cleanWords[1]) ? ' ' + cleanWords[1] : ''}, describiendo o delimitando a un sustantivo referente anterior (flecha verde sin etiqueta de relación, L2.3 y L8.4).`;
    }
    // Desambiguación experta de "que / that" inicial
    else if (/^(que|that)\b/i.test(stripped)) {
      if (/\b(dijo|dice|decimos|sabemos|sabiendo|escrito|oramos|pedimos|rogamos|mandamos|enseñó|recordáis|testimonio|pensar|creer|ver|oír|necesario|bueno)\s*[,:]?\s*$/i.test(prevText)) {
        suggestedType = 'Substantival';
        suggestedRel = 'Content';
        greekHint = 'ὅτι / ἵνα completivo';
        headline = 'Cláusula Sustantival [SUB] → Contenido (Objeto Directo / Sujeto)';
        reason = '«que» sigue a un verbo de habla, conocimiento, percepción o petición: introduce el Contenido sustantival de lo dicho, sabido o pedido (L4.4 y L9.5).';
      } else if (/\b(tal manera|tanto|tan|así|tal)\b/i.test(prevText)) {
        suggestedType = 'Conjunction';
        suggestedRel = 'Result';
        greekHint = 'ὥστε';
        headline = 'Frase de Conjunción [C] → Resultado (correlativa)';
        reason = '«que» cierra una construcción intensiva previa («tanto… que / de tal manera… que»), expresando el Resultado efectivo (L4.3 y L7.4).';
      } else {
        suggestedType = 'Relative';
        greekHint = 'ὅς, ἥ, ὅ';
        headline = 'Frase Relativa [REL 🟩] → Modifica sustantivo antecedente';
        reason = '«que» aparece tras un grupo nominal actuando como pronombre relativo que califica al sustantivo antecedente (flecha verde sin etiqueta, L2.3).';
      }
    }
    // Conjunción subordinante o coordinante detectada
    else if (conjDirect) {
      suggestedType = 'Conjunction';
      suggestedRel = conjDirect.rel;
      greekHint = conjDirect.greek;
      const matchedConn = (stripped.match(conjDirect.re) || effectiveStartStr.match(conjDirect.re) || afterCoordStr.match(conjDirect.re) || ['conjunción'])[0];
      headline = `Frase de Conjunción [C] → ${conjDirect.rel} («${matchedConn}»)`;
      reason = `Presenta ${conjDirect.desc} («${matchedConn}»)${leadPrefixNote}${hasLeadCoord ? ` combinada tras «${cleanWords[0]}»` : ''}${finiteVerbs.length ? `, articulando el verbo «${finiteVerbs.join(', ')}»` : ''} (L1.5 y L7.4).`;
    }
    else if (COORDINATING_CONJ.has((cleanWords[0] || '').toLowerCase())) {
      suggestedType = 'Conjunction';
      suggestedRel = '';
      greekHint = 'καί / δέ / ἤ / οὐδέ';
      headline = `Frase de Conjunción Coordinante [C] («${cleanWords[0]}»)`;
      reason = `Inicia con la conjunción coordinante «${cleanWords[0]}»${finiteVerbs.length ? ` con verbo «${finiteVerbs.join(', ')}»` : ''}. Si continúa una serie paralela al mismo nivel, márcala como Lista (☰) en el Pase 2 (L2.5).`;
    }
    // Preposición + Infinitivo al inicio ("para recolectar...", "a predicar...", "sin saber...", "por hacer...")
    else if (SIMPLE_PREPOSITIONS.has((effToken.clean || '').toLowerCase()) && tokens[leadOffset + 1] && tokens[leadOffset + 1].isInfinitive) {
      suggestedType = 'Infinitive';
      const pLow = effToken.clean.toLowerCase();
      suggestedRel = pLow === 'para' || pLow === 'a' ? 'Purpose' : (pLow === 'sin' ? 'Manner' : (pLow === 'por' ? 'Ground' : 'Temporal'));
      greekHint = 'εἰς τὸ / πρὸς τὸ + infinitivo';
      headline = `Frase de Infinitivo [INF] → ${suggestedRel} («${effToken.clean} ${tokens[leadOffset + 1].clean}»)`;
      reason = `Inicia con preposición + verbo en infinitivo («${effToken.clean} ${tokens[leadOffset + 1].clean}»)${leadPrefixNote}, formando una cláusula verbal no finita de ${suggestedRel === 'Purpose' ? 'Propósito/Meta' : 'circunstancia verbal'} (L8.3).`;
    }
    // Infinitivo puro al inicio ("dar gracias", "servir a Dios")
    else if (effToken.isInfinitive && !effToken.inPeriphrasis) {
      suggestedType = 'Infinitive';
      suggestedRel = 'Content';
      greekHint = 'Infinitivo griego (-ειν / -αι / -σθαι)';
      headline = `Frase de Infinitivo [INF] → Contenido o Propósito («${effToken.clean}»)`;
      reason = `Inicia directamente con el infinitivo verbal «${effToken.clean}»${leadPrefixNote}, que suele completar el Contenido de un verbo modal/de deseo previo («debemos dar gracias») o expresar Propósito (L8.3).`;
    }
    // Gerundio o Participio al inicio ("habiendo sido justificados", "dando gracias", "creados en Cristo")
    else if (effToken.isParticiple && !effToken.isFiniteVerb) {
      suggestedType = 'Participle';
      suggestedRel = /^(habiendo|visto|oído|hecho|cumplido)/i.test(effToken.clean) ? 'Temporal' : 'Manner';
      greekHint = 'Participio adverbial/circunstancial griego';
      headline = `Frase de Participio [PA] → Medio, Manera, Fundamento o Temporal («${effToken.clean}»)`;
      reason = `Inicia con la forma verboide participial/gerundio «${effToken.clean}»${leadPrefixNote}. Según la Lección 8.2, pregunta cómo sirve al verbo principal: ¿Manera/Medio (cómo), Tiempo (cuándo) o Fundamento (por qué)?`;
    }
    // Preposición + Grupo Nominal ("en Dios", "por gracia", "con gozo", "a la iglesia")
    else if (SIMPLE_PREPOSITIONS.has((effToken.clean || '').toLowerCase())) {
      suggestedType = 'Prepositional';
      const pLow = effToken.clean.toLowerCase();
      const relByPrep = {
        en: 'Locative', con: 'Manner', sin: 'Manner', por: 'Ground', para: 'Advantage',
        a: 'Destination', al: 'Destination', hacia: 'Destination', hasta: 'Destination',
        desde: 'Source', según: 'Standard', segun: 'Standard', mediante: 'Means',
        sobre: 'Locative', entre: 'Locative', bajo: 'Locative', ante: 'Locative', contra: 'Reference'
      };
      suggestedRel = relByPrep[pLow] || 'Reference';
      if (pLow === 'en' && /\b(cristo|señor|jesús|dios|espíritu|él)\b/i.test(stripped)) suggestedRel = 'Context';
      if (pLow === 'por' && /\b(fe|espíritu|palabra|sangre|mano)\b/i.test(stripped)) suggestedRel = 'Means';
      const greekPrepMap = { en: 'ἐν (+ dat.)', con: 'σύν (+ dat.) / μετά (+ gen.)', por: 'διά / ὑπό', para: 'εἰς / ὑπέρ', a: 'εἰς / πρός / dativo', al: 'εἰς / πρός / dativo', desde: 'ἀπό / ἐκ', según: 'κατά (+ acus.)', contra: 'κατά (+ gen.)', sobre: 'ἐπί' };
      greekHint = greekPrepMap[pLow] || 'Preposición griega + caso oblicuo';
      headline = `Frase Preposicional [PR] → Candidata a ${suggestedRel} («${effToken.clean}…»)`;
      reason = `Inicia con la preposición «${effToken.clean}»${leadPrefixNote} seguida de término nominal («${cleanWords.slice(leadOffset, Math.min(cleanWords.length, leadOffset + 4)).join(' ')}»), modificando al verbo o sustantivo ancla (L9.3).`;
    }
    // Cita directa entre comillas al inicio tras verbo dicendi
    else if (/^[«"“‘']/.test(stripped) && finiteVerbs.length > 0 && /\b(dijo|dice|diciendo|escrito|clamó|respondió)\b/i.test(prevText)) {
      suggestedType = 'Substantival';
      suggestedRel = 'Content';
      headline = 'Frase Sustantival [SUB] → Discurso Directo (Contenido)';
      reason = 'Introduce una cita o discurso directo que funciona como Objeto Directo (Contenido) del verbo de habla anterior (L9.5).';
    }
    // Proposición con verbo finito conjugado sin conector inicial -> ¡SIEMPRE ES UNMARKED (NUNCA APOSICIONAL)!
    else if (finiteVerbs.length > 0) {
      suggestedType = 'Unmarked';
      suggestedRel = '';
      headline = hasImperative
        ? `Proposición Sin Marca [U] con Imperativo («${finiteVerbs.join(', ')}»)`
        : `Proposición Verbal Sin Marca [U] (Núcleo: «${finiteVerbs.join(', ')}»)`;
      reason = `Posee núcleo verbal conjugado finito («${finiteVerbs.join(', ')}») y no lleva conjunción, preposición ni relativo inicial. Por tener predicación verbal propia, es una proposición Sin Marca [U] (suele ir en margen izquierdo nivel 0 como idea principal, L7.3; se descarta Aposicional).`;
    }
    // Grupo nominal puro SIN verbo finito, sin preposición y sin conjunción -> Aposicional vs Encabezado/Vocativo
    else {
      const prevHasNoun = prevText && analyzeTokensOffline(prevText).some(t => t.catId === 'sustantivo' || t.catId === 'pronombre');
      if (prevHasNoun && !/[.!?:]$/.test(prevText)) {
        suggestedType = 'Appositional';
        suggestedRel = 'Explanation';
        headline = 'Frase Aposicional [AP] → Explicación (Grupo nominal sin verbo)';
        reason = `Carece de verbo conjugado, preposición o conjunción, y sigue a un grupo nominal previo al que renombra, titula o especifica (ej. «Dios, nuestro Padre», L9.4 → Explicación).`;
      } else {
        suggestedType = 'Unmarked';
        confidence = 'media';
        headline = 'Grupo Nominal Sin Marca [U] (Saludo, Vocativo o Sujeto)';
        reason = 'Grupo nominal sin verbo conjugado ni partícula subordinante (típico en remitentes epistolares como «Pablo, Silvano y Timoteo» o exclamaciones; verifica que no sea un sujeto separado accidentalmente de su verbo en la línea inferior).';
      }
    }

    // VERIFICACIÓN 1: ¿El usuario seleccionó un Tipo distinto que contradice la evidencia gramatical?
    let mismatchAlert = null;
    if (lineObj && lineObj.type && lineObj.type !== suggestedType) {
      const acceptableAlt =
        (lineObj.type === 'Conjunction' && suggestedType === 'Substantival' && /^que\b/i.test(stripped)) ||
        (lineObj.type === 'Substantival' && suggestedType === 'Conjunction' && /^que\b/i.test(stripped)) ||
        (lineObj.type === 'Prepositional' && suggestedType === 'Genitive') ||
        (lineObj.type === 'Genitive' && suggestedType === 'Prepositional' && /^(de|del)\b/i.test(stripped));

      if (!acceptableAlt) {
        mismatchAlert = {
          currentType: lineObj.type,
          recommendedType: suggestedType,
          message: `Marcaste «${lineObj.type}», pero el análisis morfosintáctico detecta «${suggestedType}»: ${headline}.`
        };
      }
    }

    // VERIFICACIÓN 2: Regla de Oro L1.6 — ¿Sujeto sin verbo cortado de su verbo en la línea siguiente?
    let goldenRuleAlert = null;
    if (finiteVerbs.length === 0 && nextLineObj && nextLineObj.text && suggestedType !== 'Prepositional' && suggestedType !== 'Genitive') {
      const nextTrim = nextLineObj.text.trim();
      const nextTokens = analyzeTokensOffline(nextTrim);
      if (nextTokens.length > 0 && nextTokens[0].isFiniteVerb) {
        goldenRuleAlert = {
          nextLineId: nextLineObj.id,
          verbFound: nextTokens[0].clean,
          message: `⚠️ Regla de Oro (L1.6): Esta línea parece contener el Sujeto («${stripped.slice(0, 38)}${stripped.length > 38 ? '…' : ''}») sin verbo, mientras la línea siguiente empieza directamente con el verbo conjugado «${nextTokens[0].clean}». Mantén Sujeto y Verbo juntos en la misma línea (si hay una frase intermedia, extráela con 📤 Extraer dejando «…»).`
        };
      }
    }

    // VERIFICACIÓN 3: Escaneo de sub-frases internas que aún faltan por dividir
    let splitPlan = scanInternalSubPhrases(stripped);

    // VERIFICACIÓN 3b: Frase Preposicional antepuesta al verbo principal ("En el principio | era el Verbo", "Por la fe | Abel ofreció…")
    let frontedAlert = null;
    if (suggestedType === 'Prepositional' && finiteVerbs.length > 0 && !prepDirect) {
      let k = leadOffset + 1;
      while (k < tokens.length && (tokens[k].catId === 'determinante' || tokens[k].catId === 'adjetivo' || tokens[k].catId === 'secundario')) k++;
      if (k < tokens.length && (tokens[k].catId === 'sustantivo' || tokens[k].catId === 'pronombre')) {
        k++;
        // Absorber genitivo corto inmediato ("por la fe de Cristo")
        if (k < tokens.length && tokens[k].catId === 'genitivo') {
          k++;
          while (k < tokens.length && (tokens[k].catId === 'determinante' || tokens[k].catId === 'adjetivo')) k++;
          if (k < tokens.length && tokens[k].catId === 'sustantivo') k++;
        }
        const restHasVerb = tokens.slice(k).some(t => t.isFiniteVerb);
        const beforeHasRel = tokens.slice(0, k).some(t => /^(que|quien|quienes|cual|cuales)$/i.test(t.clean));
        if (restHasVerb && !beforeHasRel && k < tokens.length) {
          const rawWords = stripped.split(/\s+/).filter(Boolean);
          frontedAlert = {
            cutAt: k,
            message: `La frase preposicional «${rawWords.slice(0, k).join(' ')}» está antepuesta al núcleo verbal «${finiteVerbs.join(', ')}». En el fraseo, la proposición principal («${rawWords.slice(k).join(' ').slice(0, 40)}…») va en su propia línea (nivel 0) y la frase preposicional se sangra como modificadora (con flecha hacia abajo ↓, L3.2).`
          };
          if (!splitPlan) {
            splitPlan = {
              cuts: [k],
              segments: [
                { text: rawWords.slice(0, k).join(' '), cutAt: k, reason: 'Frase Preposicional antepuesta' },
                { text: rawWords.slice(k).join(' '), cutAt: null, reason: '' }
              ]
            };
          }
          headline += ' · ⚠️ contiene la proposición principal';
        }
      }
    }

    return {
      suggestedType,
      suggestedRel,
      suggestedGen,
      confidence,
      headline,
      reason,
      tokens,
      finiteVerbs,
      hasImperative,
      splitPlan: splitPlan && splitPlan.segments ? splitPlan : null,
      frontedAlert,
      goldenRuleAlert,
      mismatchAlert,
      genitiveTest,
      greekHint
    };
  }

  // Borrador automático de alta precisión para un pasaje completo (usado por "⚡ Pre-división Offline")
  function buildSmartOfflineDraft(verses, makeLineFn) {
    const outLines = [];
    let counter = 1;

    verses.forEach(v => {
      // 1. Primero dividir por signos mayores de cláusula (; : . ! ?) respetando listas cortas
      const rawClauses = String(v.text || '').split(/(?<=[;:.!?])\s+/).map(s => s.trim()).filter(Boolean);
      rawClauses.forEach(cl => {
        const plan = scanInternalSubPhrases(cl);
        if (plan && plan.segments && plan.segments.length > 1) {
          plan.segments.forEach(seg => {
            outLines.push(makeLineFn('l' + (counter++), v.verse, seg.text));
          });
        } else {
          outLines.push(makeLineFn('l' + (counter++), v.verse, cl));
        }
      });
    });

    // 2. Clasificar, sangrar, conectar flechas y etiquetar cada línea con el motor profundo
    let lastMainIdx = 0;
    for (let i = 0; i < outLines.length; i++) {
      const ln = outLines[i];
      const prev = i > 0 ? outLines[i - 1] : null;
      const next = i + 1 < outLines.length ? outLines[i + 1] : null;
      const diag = analyzeLineDeepOffline(ln, prev, next);

      ln.type = diag.suggestedType;
      ln.note = diag.headline + ' — ' + diag.reason;

      if (i === 0 || (diag.suggestedType === 'Unmarked' && diag.finiteVerbs.length > 0)) {
        ln.indent = 0;
        ln.anchorId = null;
        lastMainIdx = i;
      } else if (diag.suggestedType === 'Genitive' || diag.suggestedType === 'Relative' || diag.suggestedType === 'Appositional') {
        ln.indent = Math.min(6, (prev ? (prev.indent || 0) : 0) + 1);
        ln.anchorId = prev ? prev.id : null;
        if (diag.suggestedType === 'Genitive') {
          ln.genRel = diag.suggestedGen || 'Possessive';
          // Detectar sustantivo cabeza en la línea previa
          if (prev) {
            const pToks = analyzeTokensOffline(prev.text);
            for (let k = pToks.length - 1; k >= 0; k--) {
              if (pToks[k].catId === 'sustantivo') { ln.targetWord = pToks[k].clean; break; }
            }
          }
        } else if (diag.suggestedType === 'Relative' && prev) {
          const pToks = analyzeTokensOffline(prev.text);
          for (let k = pToks.length - 1; k >= 0; k--) {
            if (pToks[k].catId === 'sustantivo') { ln.targetWord = pToks[k].clean; break; }
          }
        } else if (diag.suggestedType === 'Appositional') {
          ln.rel = 'Explanation';
        }
      } else if (diag.suggestedType === 'Conjunction' && /^(y|e|o|ni)\b/i.test(ln.text) && !diag.suggestedRel && prev && (prev.indent || 0) > 0) {
        ln.indent = prev.indent;
        ln.isList = true;
        ln.anchorId = null;
        ln.rel = prev.rel || '';
      } else {
        const anchorIdx = (diag.suggestedType === 'Infinitive' || diag.suggestedType === 'Prepositional' || diag.suggestedType === 'Substantival') && prev && prev.type !== 'Genitive'
          ? i - 1
          : lastMainIdx;
        const anchorLn = outLines[anchorIdx] || outLines[0];
        ln.indent = anchorLn ? Math.min(6, (anchorLn.indent || 0) + 1) : 1;
        ln.anchorId = anchorLn && anchorLn.id !== ln.id ? anchorLn.id : null;
        ln.rel = diag.suggestedRel || '';
      }
    }

    return outLines;
  }

  return {
    CATEGORY_META,
    cleanToken,
    classifyVerbForm,
    detectVerbalPeriphrasisSpan,
    analyzeTokensOffline,
    classifyGenitiveDeep,
    scanInternalSubPhrases,
    analyzeLineDeepOffline,
    buildSmartOfflineDraft
  };
})();
