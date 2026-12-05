// ============================================================================
// BASE PEDAGÓGICA DE LOS 7 LENTES (MARKUP EQUIP) + MOTOR ANALÍTICO 100% OFFLINE
// Integrado con ExegesisLinguistics (offline-linguistics.js) y ExegesisGrammarDB
// ============================================================================
window.MARKUP_KNOWLEDGE = (function () {
  const LENSES = [
    {
      id: 'attention',
      num: 1,
      shortTitle: '1. Atención',
      name: 'Lente 1: Captadores de Atención',
      en: 'Attention Getters',
      icon: '👁️',
      color: '#f59e0b',
      bgSoft: 'rgba(245, 158, 11, 0.16)',
      lessonId: 2,
      stepNum: '2.2',
      goal: 'Baja el ritmo y marca todo lo que primero salta a la vista: palabras repetidas, contrastes llamativos, listas, imágenes/metáforas, expresiones enfáticas («he aquí», «ciertamente», «todo», «siempre») y detalles inusuales.',
      goldenRules: [
        'Observa ANTES de interpretar: describe exactamente qué está en el texto sin saltar todavía a conclusiones.',
        'Las repeticiones son el subrayado natural del autor bíblico: cuenta cuántas veces vuelve a la misma raíz.',
        'Marca los contrastes («pero», «sino», «más que») y comparaciones («como», «más dulces que…»).'
      ],
      tags: [
        { id: 'att_rep', label: 'Repetición', color: '#f59e0b', icon: '🔁' },
        { id: 'att_contrast', label: 'Contraste / Símil', color: '#d97706', icon: '⚡' },
        { id: 'att_emph', label: 'Énfasis / Inusual', color: '#b45309', icon: '✨' }
      ],
      lessonLinks: [
        { lessonId: 2, stepNum: '2.2', label: 'L2.2 ¡Mira! ¡Mira! ¡Mira!' },
        { lessonId: 2, stepNum: '2.4', label: 'L2.4 Observación vs. Interpretación' },
        { lessonId: 2, stepNum: '2.6', label: 'L2.6 Captadores de Atención' }
      ]
    },
    {
      id: 'questions',
      num: 2,
      shortTitle: '2. Preguntas',
      name: 'Lente 2: Preguntas de Observación',
      en: 'Questions',
      icon: '❓',
      color: '#0ea5e9',
      bgSoft: 'rgba(14, 165, 233, 0.16)',
      lessonId: 3,
      stepNum: '3.2',
      goal: 'Convierte tus observaciones en preguntas agudas y concretas ancladas a palabras exactas del pasaje: ¿Quién? ¿Qué? ¿Cuándo? ¿Dónde? ¿Por qué? ¿Cómo? ¿Qué implica?',
      goldenRules: [
        'Las mejores preguntas nacen de haber observado bien en el Lente 1 (no de suposiciones externas).',
        'Haz preguntas definitorias («¿qué significa X aquí?»), relacionales («¿por qué conecta A con B?») y teológicas («¿qué revela esto de Dios?»).',
        'No te apresures a responder todas de inmediato: primero acumula buenas preguntas sobre el texto.'
      ],
      tags: [
        { id: 'q_def', label: '¿Qué significa?', color: '#0284c7', icon: '❓' },
        { id: 'q_why', label: '¿Por qué / Cómo?', color: '#0369a1', icon: '🔎' },
        { id: 'q_who', label: '¿Quién / Cuándo / Dónde?', color: '#0ea5e9', icon: '🧭' }
      ],
      lessonLinks: [
        { lessonId: 3, stepNum: '3.2', label: 'L3.2 El Poder de las Preguntas' },
        { lessonId: 3, stepNum: '3.5', label: 'L3.5 Tipos de Preguntas' }
      ]
    },
    {
      id: 'topics',
      num: 3,
      shortTitle: '3. Temas',
      name: 'Lente 3: Temas y Asunto Central',
      en: 'Topics (Core Issue)',
      icon: '🏷️',
      color: '#10b981',
      bgSoft: 'rgba(16, 185, 129, 0.16)',
      lessonId: 4,
      stepNum: '4.2',
      goal: 'Identifica los temas recurrentes del pasaje y discierne cuál es el Asunto Central (Core Issue) alrededor del cual giran todas las demás frases.',
      goldenRules: [
        'Agrupa palabras y sinónimos que hablan de un mismo asunto (ej. «ley, testimonio, preceptos, mandamiento, juicios» = la Palabra de Dios).',
        'Distingue entre temas secundarios y el Asunto Central que da unidad al párrafo.',
        'Redacta en una línea el tema unificador en el cuaderno del Lente 3.'
      ],
      tags: [
        { id: 'top_core', label: 'Tema Central', color: '#059669', icon: '🎯' },
        { id: 'top_sub', label: 'Subtema / Motivo', color: '#10b981', icon: '🏷️' }
      ],
      lessonLinks: [
        { lessonId: 4, stepNum: '4.2', label: 'L4.2 Discierne el Asunto Central' },
        { lessonId: 4, stepNum: '4.5', label: 'L4.5 Trazando Temas' }
      ]
    },
    {
      id: 'commands',
      num: 4,
      shortTitle: '4. Mandatos+',
      name: 'Lente 4: Mandatos+ (Mandatos, Anclas, Fines, Medios y Manera)',
      en: 'Commands+ (Commands, Anchors, Aims, Means & Manner)',
      icon: '⚓',
      color: '#dc2626',
      bgSoft: 'rgba(220, 38, 38, 0.15)',
      lessonId: 5,
      stepNum: '5.2',
      goal: 'Localiza todo Mandato (imperativo/exhortación) y rastrea sus 4 apoyos bíblicos inseparables: el Ancla (fundamento: ¿por qué?), el Fin (propósito/resultado: ¿para qué?), el Medio (¿con qué instrumento?) y la Manera (¿con qué actitud?).',
      goldenRules: [
        'Nunca separes un mandato bíblico de su Ancla (la gracia/verdad de Dios que lo motiva, L6): eso evita el moralismo.',
        'Distingue el Fin (meta/propósito «para que») del Medio (instrumento «por medio de») y la Manera (actitud «con gozo», L7).',
        'En pasajes narrativos o salmos sin imperativo explícito, busca exhortaciones implícitas, virtudes elogiadas o promesas ancla.'
      ],
      tags: [
        { id: 'cmd_imp', label: 'Mandato (Imperativo)', color: '#dc2626', icon: '📣' },
        { id: 'cmd_anchor', label: 'Ancla (Fundamento)', color: '#b45309', icon: '⚓' },
        { id: 'cmd_aim', label: 'Fin (Propósito/Meta)', color: '#7c3aed', icon: '🎯' },
        { id: 'cmd_means', label: 'Medio (Instrumento)', color: '#0d9488', icon: '🛠️' },
        { id: 'cmd_manner', label: 'Manera (Actitud)', color: '#db2777', icon: '🌿' }
      ],
      lessonLinks: [
        { lessonId: 5, stepNum: '5.2', label: 'L5 Mandatos (Imperativos)' },
        { lessonId: 6, stepNum: '6.2', label: 'L6 Anclas y Fines' },
        { lessonId: 7, stepNum: '7.2', label: 'L7 Medios y Manera' }
      ]
    },
    {
      id: 'context',
      num: 5,
      shortTitle: '5. Contexto',
      name: 'Lente 5: Contexto (Literario, Histórico y Bíblico)',
      en: 'Context',
      icon: '🗺️',
      color: '#6366f1',
      bgSoft: 'rgba(99, 102, 241, 0.16)',
      lessonId: 8,
      stepNum: '8.2',
      goal: 'Ubica tu pasaje en sus círculos concéntricos: párrafo anterior y posterior, argumento del libro, situación histórica (autor/audiencia), género literario y citas o alusiones al resto de la Escritura.',
      goldenRules: [
        '«Un texto fuera de contexto es un pretexto»: marca pronombres o conectores que apuntan al párrafo previo («por tanto», «estas cosas», «él»).',
        'Identifica el género (epístola, salmo, narrativa, profecía, evangelio) porque determina cómo leer imágenes y paralelismos.',
        'Señala cualquier cita del Antiguo Testamento o referencia histórica/geográfica.'
      ],
      tags: [
        { id: 'ctx_ref', label: 'Vínculo Contextual', color: '#4f46e5', icon: '🔗' },
        { id: 'ctx_ot', label: 'Cita / Alusión Bíblica', color: '#6366f1', icon: '📜' },
        { id: 'ctx_hist', label: 'Dato Histórico / Geog.', color: '#4338ca', icon: '🗺️' }
      ],
      lessonLinks: [
        { lessonId: 8, stepNum: '8.2', label: 'L8.2 Explora el Contexto' },
        { lessonId: 8, stepNum: '8.5', label: 'L8.5 Círculos de Contexto' }
      ]
    },
    {
      id: 'transitions',
      num: 6,
      shortTitle: '6. Transiciones',
      name: 'Lente 6: Transiciones y Estructura',
      en: 'Transitions',
      icon: '🔀',
      color: '#ea580c',
      bgSoft: 'rgba(234, 88, 12, 0.16)',
      lessonId: 9,
      stepNum: '9.2',
      goal: 'Resalta todas las palabras bisagra (conjunciones y marcadores de giro: «pero», «por tanto», «porque», «sin embargo», «entonces», «además») y divide el pasaje en sus movimientos estructurales.',
      goldenRules: [
        'Las transiciones son las articulaciones del esqueleto del texto: conectan ideas y marcan cambios de dirección.',
        'Observa giros dramáticos («Pero Dios…», «Ahora pues…», «Por consiguiente…») que dividen el pasaje en bloques.',
        'Este Lente prepara directamente el terreno para el Paso 2 (Fraseo DIALS) y el Paso 3 (Arqueo).'
      ],
      tags: [
        { id: 'tr_contrast', label: 'Giro / Contraste', color: '#ea580c', icon: '↩️' },
        { id: 'tr_infer', label: 'Conclusión / Causa', color: '#c2410c', icon: '➡️' },
        { id: 'tr_time', label: 'Secuencia / Cambio', color: '#f97316', icon: '⏱️' }
      ],
      lessonLinks: [
        { lessonId: 9, stepNum: '9.2', label: 'L9.2 Identifica la Estructura' },
        { lessonId: 9, stepNum: '9.5', label: 'L9.5 Palabras de Transición' }
      ]
    },
    {
      id: 'theology',
      num: 7,
      shortTitle: '7. Teología',
      name: 'Lente 7: Temas Teológicos y Evangelio',
      en: 'Theology',
      icon: '✝️',
      color: '#9333ea',
      bgSoft: 'rgba(147, 51, 234, 0.16)',
      lessonId: 10,
      stepNum: '10.2',
      goal: 'Traza qué revela este pasaje acerca de Dios (Padre, Hijo y Espíritu), la condición humana, el pecado, la obra redentora de Cristo, la fe, la iglesia y la esperanza eterna.',
      goldenRules: [
        'Toda Escritura apunta a la gloria de Dios en Cristo (Lc 24:27): busca atributos de Dios, acciones divinas y promesas del pacto.',
        'Ancla cada observación teológica en palabras reales del pasaje (evita imponer teología sistemática desconectada del texto).',
        'Concluye respondiendo en adoración y obediencia.'
      ],
      tags: [
        { id: 'theo_god', label: 'Dios / Cristo / Espíritu', color: '#7e22ce', icon: '👑' },
        { id: 'theo_gospel', label: 'Gracia / Salvación / Pacto', color: '#9333ea', icon: '✝️' },
        { id: 'theo_man', label: 'Pecado / Fe / Iglesia / Fin', color: '#a855f7', icon: '🕊️' }
      ],
      lessonLinks: [
        { lessonId: 10, stepNum: '10.2', label: 'L10.2 Traza los Temas Teológicos' },
        { lessonId: 10, stepNum: '10.6', label: 'L10.6 El Lente de Teología' }
      ]
    }
  ];

  const STEPS = [
    {
      num: 0,
      id: 'setup',
      shortTitle: '0. Pasaje',
      title: 'Preparación y Lectura Atenta (Lección 1: Lee Bien)',
      goal: 'Carga cualquier pasaje desde tus 9 Biblias locales o elige un modelo del curso, léelo varias veces en oración y prepárate para observarlo con los 7 Lentes.',
      goldenRules: [
        'Lee el pasaje completo al menos 2–3 veces despacio antes de empezar a marcar (Lección 1).',
        'Pide iluminación al Espíritu (Salmo 119:18): «Abre mis ojos, para que vea las maravillas de tu ley».'
      ],
      lessonLinks: [
        { lessonId: 1, stepNum: '1.2', label: 'L1.2 Lee Bien' },
        { lessonId: 1, stepNum: '1.5', label: 'L1.5 Los 7 Lentes' }
      ]
    },
    ...LENSES.map(l => ({
      num: l.num,
      id: l.id,
      shortTitle: l.shortTitle,
      title: l.name,
      goal: l.goal,
      goldenRules: l.goldenRules,
      lessonLinks: l.lessonLinks
    }))
  ];

  const SAMPLE_PASSAGES = [
    {
      id: 'sal19_lbla',
      title: 'Salmo 19:7–11 (LBLA — Pasaje clásico L2)',
      ref: 'Salmo 19:7–11 (LBLA)',
      bookMeta: { bookName: 'Salmos', testament: 'AT', abbrev: 'Sal', chapter: 19, vStart: 7, vEnd: 11, version: 'LBLA' },
      rawText: '7 La ley del Señor es perfecta, que restaura el alma; el testimonio del Señor es seguro, que hace sabio al sencillo.\n8 Los preceptos del Señor son rectos, que alegran el corazón; el mandamiento del Señor es puro, que alumbra los ojos.\n9 El temor del Señor es limpio, que permanece para siempre; los juicios del Señor son verdaderos, todos ellos justos;\n10 deseables más que el oro; sí, más que mucho oro fino, más dulces que la miel y que el destilar del panal.\n11 Además, tu siervo es amonestado por ellos; en guardarlos hay gran recompensa.'
    },
    {
      id: 'sal24_lbla',
      title: 'Salmo 24:1–6 (LBLA — Pasaje L1: Lee Bien)',
      ref: 'Salmo 24:1–6 (LBLA)',
      bookMeta: { bookName: 'Salmos', testament: 'AT', abbrev: 'Sal', chapter: 24, vStart: 1, vEnd: 6, version: 'LBLA' },
      rawText: '1 Del Señor es la tierra y todo lo que hay en ella, el mundo y los que en él habitan.\n2 Porque Él la fundó sobre los mares, y la asentó sobre los ríos.\n3 ¿Quién subirá al monte del Señor? ¿Y quién podrá estar en su lugar santo?\n4 El de manos limpias y corazón puro; el que no ha alzado su alma a la falsedad, ni jurado con engaño.\n5 Ese recibirá bendición del Señor, y justicia del Dios de su salvación.\n6 Tal es la generación de los que le buscan, de los que buscan tu rostro, oh Dios de Jacob.'
    },
    {
      id: 'ef2_lbla',
      title: 'Efesios 2:1–10 (LBLA — Transiciones, Mandatos+ y Teología)',
      ref: 'Efesios 2:1–10 (LBLA)',
      bookMeta: { bookName: 'Efesios', testament: 'NT', abbrev: 'Ef', chapter: 2, vStart: 1, vEnd: 10, version: 'LBLA' },
      rawText: '1 Y Él os dio vida a vosotros, que estabais muertos en vuestros delitos y pecados,\n2 en los cuales anduvisteis en otro tiempo según la corriente de este mundo, conforme al príncipe de la potestad del aire, el espíritu que ahora opera en los hijos de desobediencia,\n3 entre los cuales también todos nosotros en otro tiempo vivíamos en las pasiones de nuestra carne, satisfaciendo los deseos de la carne y de la mente, y éramos por naturaleza hijos de ira, lo mismo que los demás.\n4 Pero Dios, que es rico en misericordia, por causa del gran amor con que nos amó,\n5 aun cuando estábamos muertos en nuestros delitos, nos dio vida juntamente con Cristo (por gracia habéis sido salvados),\n6 y con Él nos resucitó, y con Él nos sentó en los lugares celestiales en Cristo Jesús,\n7 a fin de poder mostrar en los siglos venideros las sobreabundantes riquezas de su gracia por su bondad para con nosotros en Cristo Jesús.\n8 Porque por gracia habéis sido salvados por medio de la fe, y esto no de vosotros, sino que es don de Dios;\n9 no por obras, para que nadie se gloríe.\n10 Porque somos hechura suya, creados en Cristo Jesús para hacer buenas obras, las cuales Dios preparó de antemano para que anduviéramos en ellas.'
    },
    {
      id: 'fil2_lbla',
      title: 'Filipenses 2:1–8 (LBLA — Mandatos, Anclas, Fines y Cristo)',
      ref: 'Filipenses 2:1–8 (LBLA)',
      bookMeta: { bookName: 'Filipenses', testament: 'NT', abbrev: 'Fil', chapter: 2, vStart: 1, vEnd: 8, version: 'LBLA' },
      rawText: '1 Por tanto, si hay algún estímulo en Cristo, si hay algún consuelo de amor, si hay alguna comunión del Espíritu, si algún afecto y compasión,\n2 haced completo mi gozo, siendo del mismo sentir, conservando el mismo amor, unidos en espíritu, dedicados a un mismo propósito.\n3 Nada hagáis por egoísmo o por vanagloria, sino que con actitud humilde cada uno de vosotros considere al otro como más importante que a sí mismo,\n4 no buscando cada uno sus propios intereses, sino más bien los intereses de los demás.\n5 Haya, pues, en vosotros esta actitud que hubo también en Cristo Jesús,\n6 el cual, aunque existía en forma de Dios, no consideró el ser igual a Dios como algo a qué aferrarse,\n7 sino que se despojó a sí mismo tomando forma de siervo, haciéndose semejante a los hombres.\n8 Y hallándose en forma de hombre, se humilló a sí mismo, haciéndose obediente hasta la muerte, y muerte de cruz.'
    }
  ];

  function getLens(id) {
    return LENSES.find(l => l.id === id) || null;
  }
  function getLensByNum(n) {
    return LENSES.find(l => l.num === Number(n)) || null;
  }
  function getTagMeta(tagId) {
    for (const l of LENSES) {
      const t = l.tags.find(x => x.id === tagId);
      if (t) return Object.assign({ lensId: l.id, lensName: l.name, lensIcon: l.icon }, t);
    }
    return null;
  }

  return {
    LENSES,
    STEPS,
    SAMPLE_PASSAGES,
    getLens,
    getLensByNum,
    getTagMeta
  };
})();

// ============================================================================
// MOTOR ANALÍTICO 100% OFFLINE DE LOS 7 LENTES (MARKUP OFFLINE ENGINE)
// Aprovecha window.ExegesisLinguistics y window.ExegesisGrammarDB
// ============================================================================
window.MarkupOfflineEngine = (function () {
  const STOPWORDS = new Set([
    'el','la','los','las','un','una','unos','unas','lo','de','del','al','a','en','con','por','para','sin','sobre','entre','hasta','desde','hacia','según','segun','ante','bajo','tras',
    'y','e','o','u','ni','que','quien','quienes','cual','cuales','como','cuando','donde','pero','mas','sino','porque','pues','si','aunque','mientras','ya','no','sí','ni','tampoco',
    'es','son','era','eran','fue','fueron','ser','está','están','estaba','ha','han','había','hay','he','has','hemos','habéis','sea','sean',
    'su','sus','mi','mis','tu','tus','nuestro','nuestra','nuestros','nuestras','vuestro','vuestra','vuestros','vuestras',
    'yo','tú','él','ella','ello','nosotros','nosotras','vosotros','vosotras','ellos','ellas','me','te','se','nos','os','le','les','mí','ti','sí',
    'este','esta','estos','estas','ese','esa','esos','esas','aquel','aquella','aquellos','aquellas','esto','eso','aquello',
    'todo','toda','todos','todas','cada','uno','otro','otra','otros','otras','muy','más','menos','tan','también','tambien','aun','aún','así','asi','allí','aquí','ahora'
  ]);

  const EMPHATIC_WORDS = new Set([
    'ciertamente','verdaderamente','siempre','nunca','jamás','jamas','todo','todos','toda','todas','perfecta','perfecto','puro','pura','santo','santa','eterno','eterna','grande','gran','sobreabundantes','rico','rica','mucho','muchos','nada','nadie','ninguno','ningún','oh','ay','amén','amen','sí','he','mirad','ved','hecho'
  ]);

  const TRANSITION_SINGLES = new Map([
    ['pero', { tagId: 'tr_contrast', label: 'Contraste fuerte (gr. ἀλλά / δέ)' }],
    ['mas', { tagId: 'tr_contrast', label: 'Contraste adversativo (gr. ἀλλά / δέ)' }],
    ['sino', { tagId: 'tr_contrast', label: 'Contraste negativo–positivo (gr. ἀλλά)' }],
    ['aunque', { tagId: 'tr_contrast', label: 'Concesión (gr. καίπερ / εἰ καί)' }],
    ['porque', { tagId: 'tr_infer', label: 'Fundamento / Razón (gr. γάρ / ὅτι)' }],
    ['pues', { tagId: 'tr_infer', label: 'Fundamento o inferencia (gr. γάρ / οὖν)' }],
    ['entonces', { tagId: 'tr_time', label: 'Secuencia / Consecuencia (gr. τότε)' }],
    ['luego', { tagId: 'tr_time', label: 'Progresión / Secuencia (gr. εἶτα)' }],
    ['además', { tagId: 'tr_time', label: 'Adición / Progresión (gr. ἔτι / καί)' }],
    ['ademas', { tagId: 'tr_time', label: 'Adición / Progresión (gr. ἔτι / καί)' }],
    ['después', { tagId: 'tr_time', label: 'Transición temporal (gr. μετά)' }],
    ['mientras', { tagId: 'tr_time', label: 'Simultaneidad temporal (gr. ἕως / ἐν ᾧ)' }],
    ['cuando', { tagId: 'tr_time', label: 'Marco temporal (gr. ὅτε / ὅταν)' }]
  ]);

  const TRANSITION_MULTI = [
    { re: /^(por tanto|por lo tanto|por consiguiente|así que|por esto|por eso|de modo que|de tal manera que)\b/i, tagId: 'tr_infer', label: 'Conclusión / Inferencia (gr. οὖν / διό / ὥστε)' },
    { re: /^(sin embargo|no obstante|a pesar de|en cambio|antes bien|sino que)\b/i, tagId: 'tr_contrast', label: 'Giro adversativo / concesivo (gr. ἀλλά / ὅμως)' },
    { re: /^(por cuanto|puesto que|ya que|dado que|a causa de|por causa de)\b/i, tagId: 'tr_infer', label: 'Fundamento causal (gr. διότι / ἐπεί)' },
    { re: /^(para que|a fin de que|con el fin de)\b/i, tagId: 'tr_infer', label: 'Propósito / Meta (gr. ἵνα / ὅπως)' },
    { re: /^(ahora bien|ahora pues|en otro tiempo|en aquel día)\b/i, tagId: 'tr_time', label: 'Bisagra temporal / estructural (gr. νῦν δέ)' }
  ];

  const THEOLOGY_LEXICON = [
    { tagId: 'theo_god', field: 'Dios / Trinidad', words: new Set(['dios','señor','jehová','jehova','padre','cristo','jesús','jesus','jesucristo','hijo','espíritu','espiritu','altísimo','creador','todopoderoso','rey','pastor','roca','salvador','redentor','cordero','verbo','mesías','santo']) },
    { tagId: 'theo_gospel', field: 'Evangelio / Gracia / Pacto', words: new Set(['gracia','misericordia','amor','bondad','evangelio','salvación','salvacion','salvados','salvos','redención','perdón','justicia','justificados','justos','vida','resucitó','cruz','sangre','muerte','sacrificio','bendición','promesa','pacto','ley','testimonio','preceptos','mandamiento','juicios','palabra','verdad','luz','recompensa','don','herencia','gloria','reino','eterna','eterno','siempre']) },
    { tagId: 'theo_man', field: 'Humanidad / Pecado / Fe / Iglesia', words: new Set(['pecado','pecados','delitos','maldad','iniquidad','engaño','falsedad','ira','carne','desobediencia','egoísmo','vanagloria','muertos','fe','creer','cree','obediente','obediencia','humilló','humilde','siervo','siervos','iglesia','santos','hermanos','pueblo','corazón','corazon','alma','mente','temor','adoración','comunión','gozo','paz','esperanza','obras','buenas','mundo','tierra','cielos','celestiales','generación']) }
  ];

  const CONTEXT_CUES = new Set([
    'escrito','escritura','escrituras','profeta','profetas','moisés','abraham','david','jacob','israel','sión','sion','jerusalén','egipto','babilonia','galilea','judea','roma','hermanos','iglesia','apóstol','siervo','tiempo','siglos','día','días','generación'
  ]);

  function cleanWord(w) {
    if (window.ExegesisLinguistics && window.ExegesisLinguistics.cleanToken) {
      return window.ExegesisLinguistics.cleanToken(w);
    }
    return String(w || '').replace(/^[«»"“”‘’'¿¡(\[{•\-–—]+/, '').replace(/[,.;:!?«»"“”‘’')\]}]+$/g, '').trim();
  }

  function parseVerses(rawText) {
    if (window.PhrasingOfflineEngine && window.PhrasingOfflineEngine.parseVerses) {
      return window.PhrasingOfflineEngine.parseVerses(rawText);
    }
    const clean = String(rawText || '').trim();
    if (!clean) return [{ verse: '1', text: '' }];
    return clean.split(/\n+/).map((line, i) => {
      const m = line.trim().match(/^(\d{1,3})\s+(.+)$/);
      return m ? { verse: m[1], text: m[2].trim() } : { verse: String(i + 1), text: line.trim() };
    }).filter(v => v.text);
  }

  function scanPassageOffline(verses) {
    const vList = Array.isArray(verses) ? verses : [];
    const wordCounts = new Map(); // low -> { word, count, positions: [{vIdx, wIdx, verse}] }
    const hits = {
      attention: [],
      questions: [],
      topics: [],
      commands: [],
      context: [],
      transitions: [],
      theology: []
    };
    const suggestedQuestions = [];

    vList.forEach((v, vIdx) => {
      const rawWords = String(v.text || '').trim().split(/\s+/).filter(Boolean);
      const cleanWords = rawWords.map(cleanWord);
      const morphTokens = (window.ExegesisLinguistics && window.ExegesisLinguistics.analyzeTokensOffline)
        ? window.ExegesisLinguistics.analyzeTokensOffline(v.text)
        : null;

      rawWords.forEach((rw, wIdx) => {
        const cw = cleanWords[wIdx];
        const low = cw.toLowerCase();
        if (!low || low.length < 2) return;

        // Conteo para Lente 1 (Repeticiones) y Lente 3 (Temas)
        if (!STOPWORDS.has(low) && low.length >= 3 && !/^\d+$/.test(low)) {
          if (!wordCounts.has(low)) wordCounts.set(low, { word: cw, count: 0, positions: [] });
          const rec = wordCounts.get(low);
          rec.count++;
          rec.positions.push({ vIdx, wIdx, verse: v.verse, word: cw });
        }

        const restStr = cleanWords.slice(wIdx).join(' ');

        // Lente 1: Énfasis, signos de interrogación/exclamación y símiles
        if (/[¿?¡!]/.test(rw)) {
          hits.attention.push({ vIdx, wIdx, verse: v.verse, word: cw, tagId: 'att_emph', detail: 'Pregunta o exclamación directa del texto' });
          if (rw.includes('¿')) {
            hits.questions.push({ vIdx, wIdx, verse: v.verse, word: cw, tagId: 'q_def', detail: 'Pregunta formulada por el propio autor bíblico' });
          }
        } else if (EMPHATIC_WORDS.has(low) || /^más que\b/i.test(restStr)) {
          hits.attention.push({ vIdx, wIdx, verse: v.verse, word: cw, tagId: 'att_emph', detail: `Término enfático o absoluto («${cw}»)` });
        } else if (low === 'como' && wIdx > 0) {
          hits.attention.push({ vIdx, wIdx, verse: v.verse, word: cw, tagId: 'att_contrast', detail: 'Posible símil o comparación («como…»)' });
        }

        // Lente 4: Mandatos+ (Imperativos, Anclas, Fines, Medios, Manera)
        const mt = morphTokens && morphTokens[wIdx];
        const prevLow = wIdx > 0 ? cleanWords[wIdx - 1].toLowerCase() : '';
        if (mt && mt.isImperative) {
          hits.commands.push({ vIdx, wIdx, verse: v.verse, word: cw, tagId: 'cmd_imp', detail: `Imperativo / Mandato directo («${cw}»)` });
        } else if (prevLow === 'no' && /^(temáis|hagáis|seáis|busquéis|despreciéis|engañéis|améis|juzguéis|olvidéis|contristéis|apaguéis|dejéis|mintáis|pequéis|os)$/i.test(low)) {
          hits.commands.push({ vIdx, wIdx, verse: v.verse, word: cw, tagId: 'cmd_imp', detail: `Prohibición / Mandato negativo («no ${cw}»)` });
        } else if (/^(haya|considere|guarda|guardad|amad|haced|andad|buscad|estad|sed|venid|id|orad|velad|perseverad|gozaos|regocijaos|someteos|vestíos|despojaos|esforzaos|manteneos|permaneced|considera|escucha|oye|teme|confía)$/i.test(low)) {
          hits.commands.push({ vIdx, wIdx, verse: v.verse, word: cw, tagId: 'cmd_imp', detail: `Mandato / Exhortación («${cw}»)` });
        }

        if (/^(porque|pues|por cuanto|ya que|puesto que|por causa de|a causa de)\b/i.test(restStr)) {
          hits.commands.push({ vIdx, wIdx, verse: v.verse, word: cw, tagId: 'cmd_anchor', detail: `Ancla / Fundamento causal («${cleanWords.slice(wIdx, wIdx + 2).join(' ')}»)` });
        } else if (/^(para que|a fin de que|con el fin de|para hacer|para poder)\b/i.test(restStr)) {
          hits.commands.push({ vIdx, wIdx, verse: v.verse, word: cw, tagId: 'cmd_aim', detail: `Fin / Propósito («${cleanWords.slice(wIdx, wIdx + 3).join(' ')}»)` });
        } else if (/^(por medio de|mediante|a través de|por gracia|por la fe|en guardarlos)\b/i.test(restStr)) {
          hits.commands.push({ vIdx, wIdx, verse: v.verse, word: cw, tagId: 'cmd_means', detail: `Medio / Instrumento («${cleanWords.slice(wIdx, wIdx + 3).join(' ')}»)` });
        } else if (mt && mt.isParticiple && /^(siendo|conservando|buscando|tomando|haciéndose|hallándose|dando|andando|orando|viviendo|satisfaciendo)$/i.test(low)) {
          hits.commands.push({ vIdx, wIdx, verse: v.verse, word: cw, tagId: 'cmd_manner', detail: `Manera / Participio modal («${cw}»)` });
        } else if (low === 'con' && /^(actitud|gozo|humildad|amor|paciencia|engaño|fe|temor|mansedumbre|gratitud)$/i.test((cleanWords[wIdx + 1] || '').toLowerCase())) {
          hits.commands.push({ vIdx, wIdx, verse: v.verse, word: cw, tagId: 'cmd_manner', detail: `Manera / Actitud («con ${cleanWords[wIdx + 1]}»)` });
        }

        // Lente 5: Contexto
        if (CONTEXT_CUES.has(low) || /^(en otro tiempo|en los siglos|en aquel día|lo mismo que)\b/i.test(restStr)) {
          hits.context.push({
            vIdx, wIdx, verse: v.verse, word: cw,
            tagId: /^(escrito|escritura|escrituras|profeta|profetas|moisés|david|abraham|jacob|israel|sión|sion|jerusalén|egipto)$/i.test(low) ? 'ctx_ot' : 'ctx_hist',
            detail: `Pista contextual / histórica («${cw}»)`
          });
        }

        // Lente 6: Transiciones
        const mTr = TRANSITION_MULTI.find(t => t.re.test(restStr));
        if (mTr) {
          hits.transitions.push({ vIdx, wIdx, verse: v.verse, word: cw, tagId: mTr.tagId, detail: mTr.label });
        } else if (TRANSITION_SINGLES.has(low)) {
          const sTr = TRANSITION_SINGLES.get(low);
          hits.transitions.push({ vIdx, wIdx, verse: v.verse, word: cw, tagId: sTr.tagId, detail: sTr.label });
        }

        // Lente 7: Teología
        for (const grp of THEOLOGY_LEXICON) {
          if (grp.words.has(low)) {
            hits.theology.push({ vIdx, wIdx, verse: v.verse, word: cw, tagId: grp.tagId, detail: `${grp.field}: «${cw}»` });
            break;
          }
        }
      });
    });

    // Repeticiones (≥ 2) alimentan Lente 1 (Atención) y Lente 3 (Temas)
    const repeated = Array.from(wordCounts.values())
      .filter(r => r.count >= 2)
      .sort((a, b) => b.count - a.count);

    repeated.slice(0, 10).forEach((rep, idx) => {
      rep.positions.forEach(pos => {
        hits.attention.push({ vIdx: pos.vIdx, wIdx: pos.wIdx, verse: pos.verse, word: pos.word, tagId: 'att_rep', detail: `Palabra repetida ${rep.count} veces en el pasaje` });
        if (idx < 5) {
          hits.topics.push({ vIdx: pos.vIdx, wIdx: pos.wIdx, verse: pos.verse, word: pos.word, tagId: idx < 2 ? 'top_core' : 'top_sub', detail: `Término temático recurrente (${rep.count}×)` });
        }
      });
    });

    // Generar preguntas inductivas sugeridas (Lente 2) ancladas al pasaje real
    if (repeated.length) {
      const top = repeated.slice(0, 3).map(r => `«${r.word}» (${r.count}×)`).join(', ');
      suggestedQuestions.push({ type: 'Repetición (L1→L2)', text: `¿Por qué enfatiza el autor con tanta insistencia ${top} en este pasaje?` });
    }
    const firstCmd = hits.commands.find(h => h.tagId === 'cmd_imp');
    if (firstCmd) {
      suggestedQuestions.push({ type: 'Mandato+ (L4)', text: `En el v.${firstCmd.verse} aparece el mandato «${firstCmd.word}»: ¿cuál es el Ancla (razón de gracia) y el Fin (propósito) que lo sostienen?` });
    }
    const firstContrast = hits.transitions.find(h => h.tagId === 'tr_contrast');
    if (firstContrast) {
      suggestedQuestions.push({ type: 'Transición (L6)', text: `¿Qué giro decisivo introduce «${firstContrast.word}» en el v.${firstContrast.verse} respecto de lo que se acaba de decir?` });
    }
    const firstInfer = hits.transitions.find(h => h.tagId === 'tr_infer');
    if (firstInfer) {
      suggestedQuestions.push({ type: 'Lógica (L6)', text: `¿Qué afirmación previa fundamenta o concluye el conector «${firstInfer.word}» en el v.${firstInfer.verse}?` });
    }
    const firstGod = hits.theology.find(h => h.tagId === 'theo_god');
    if (firstGod) {
      suggestedQuestions.push({ type: 'Teología (L7)', text: `¿Qué atributo o acción de ${firstGod.word} resalta este pasaje y cómo debería transformar mi corazón?` });
    }

    return {
      repeated,
      hits,
      suggestedQuestions
    };
  }

  function reviewCurrentLens(stepNum, state) {
    const items = [];
    const verses = state.verses || [];
    const marks = state.marks || {};
    const questions = state.questions || [];
    const notes = state.lensNotes || {};
    const scan = scanPassageOffline(verses);

    const countMarksForLens = (lensId) => {
      let c = 0;
      Object.values(marks).forEach(arr => {
        if (Array.isArray(arr) && arr.some(m => m.lensId === lensId)) c++;
      });
      return c;
    };

    if (stepNum === 1) {
      const n = countMarksForLens('attention');
      if (n === 0) {
        items.push({ level: 'warn', message: 'Aún no has marcado ningún Captador de Atención. Empieza marcando palabras repetidas o contrastes (o pulsa «🪄 Pre-marcar este Lente»).', lessonLink: { lessonId: 2, stepNum: '2.6', label: 'L2.6 Atención' } });
      } else {
        items.push({ level: 'ok', message: `¡Buen ojo! Tienes ${n} marca(s) de Captadores de Atención.` });
      }
      if (scan.repeated.length) {
        items.push({ level: 'tip', message: `Repeticiones detectadas en el texto: ${scan.repeated.slice(0, 5).map(r => `«${r.word}» (${r.count}×)`).join(', ')}. Verifica si las marcaste.` });
      }
    } else if (stepNum === 2) {
      if (questions.length < 2) {
        items.push({ level: 'warn', message: `Tienes ${questions.length} pregunta(s) registrada(s). Intenta formular al menos 2–3 preguntas específicas ancladas a palabras del pasaje (¿Qué? ¿Por qué? ¿Cómo?).`, lessonLink: { lessonId: 3, stepNum: '3.2', label: 'L3.2 Preguntas' } });
      } else {
        items.push({ level: 'ok', message: `¡Excelente! Formulaste ${questions.length} preguntas de observación. Revisa que cada una nazca de un detalle concreto del texto.` });
      }
    } else if (stepNum === 3) {
      const n = countMarksForLens('topics');
      if (!notes.topics || notes.topics.trim().length < 10) {
        items.push({ level: 'warn', message: 'Falta redactar el Asunto Central (Core Issue) del pasaje en el cuaderno del Lente 3.', lessonLink: { lessonId: 4, stepNum: '4.2', label: 'L4.2 Asunto Central' } });
      } else {
        items.push({ level: 'ok', message: `Asunto Central redactado y ${n} marca(s) temáticas en el texto.` });
      }
    } else if (stepNum === 4) {
      const n = countMarksForLens('commands');
      const detectedImp = scan.hits.commands.filter(h => h.tagId === 'cmd_imp');
      if (n === 0 && detectedImp.length > 0) {
        items.push({ level: 'warn', message: `El motor detectó posibles mandatos/imperativos (${detectedImp.slice(0, 4).map(x => `«${x.word}» v.${x.verse}`).join(', ')}), pero aún no has marcado el Lente 4.`, lessonLink: { lessonId: 5, stepNum: '5.2', label: 'L5 Mandatos' } });
      } else if (n === 0) {
        items.push({ level: 'tip', message: 'No se detectaron imperativos explícitos. Revisa si el pasaje contiene exhortaciones implícitas, Anclas («porque»), Fines («para que») o Medios («por medio de»).', lessonLink: { lessonId: 6, stepNum: '6.2', label: 'L6 Anclas y Fines' } });
      } else {
        items.push({ level: 'ok', message: `¡Muy bien! Tienes ${n} marca(s) en Mandatos+. Asegúrate de conectar cada mandato con su Ancla de gracia y su Fin.` });
      }
    } else if (stepNum === 5) {
      if (!notes.context || notes.context.trim().length < 10) {
        items.push({ level: 'warn', message: 'Anota al menos el contexto inmediato (qué precede y qué sigue al pasaje) y el género literario en el cuaderno de Contexto.', lessonLink: { lessonId: 8, stepNum: '8.2', label: 'L8 Contexto' } });
      } else {
        items.push({ level: 'ok', message: 'Notas de Contexto registradas. Verifica si hay citas o alusiones al AT/NT que debas marcar.' });
      }
    } else if (stepNum === 6) {
      const n = countMarksForLens('transitions');
      if (n === 0 && scan.hits.transitions.length > 0) {
        items.push({ level: 'warn', message: `Hay ${scan.hits.transitions.length} palabras bisagra detectadas (${scan.hits.transitions.slice(0, 5).map(t => `«${t.word}» v.${t.verse}`).join(', ')}). Márcalas para ver el esqueleto estructural del pasaje.`, lessonLink: { lessonId: 9, stepNum: '9.2', label: 'L9 Transiciones' } });
      } else {
        items.push({ level: 'ok', message: `¡Estructura visible! Tienes ${n} transiciones marcadas. Ya puedes enviar este pasaje a Fraseo DIALS (Paso 2).` });
      }
    } else if (stepNum === 7) {
      const n = countMarksForLens('theology');
      if (n === 0 || !notes.theology || notes.theology.trim().length < 10) {
        items.push({ level: 'warn', message: 'Marca los términos clave sobre Dios/Cristo/Evangelio y resume en el cuaderno de Teología qué revela el pasaje sobre Dios y cómo apunta a Cristo.', lessonLink: { lessonId: 10, stepNum: '10.2', label: 'L10 Teología' } });
      } else {
        items.push({ level: 'ok', message: `¡Excelente cierre! Tienes ${n} marca(s) teológicas y tu síntesis escrita. Guarda o exporta tu Markup, o avanza a Fraseo DIALS.` });
      }
    } else {
      const totalMarks = Object.keys(marks).length;
      items.push({
        level: totalMarks >= 3 ? 'ok' : 'tip',
        message: `Resumen Integral: ${totalMarks} palabra(s) marcada(s) en los 7 Lentes y ${questions.length} pregunta(s) de observación registradas.`
      });
    }

    return {
      ok: !items.some(i => i.level === 'warn'),
      summary: items[0] ? items[0].message : 'Revisión completada.',
      items
    };
  }

  function buildMasterSystemPrompt() {
    return [
      'Eres el Instructor Experto del curso oficial «Markup: Los 7 Lentes del Estudio Bíblico» (Biblearc EQUIP en español).',
      'Tu tarea es guiar o demostrar la observación inductiva rigurosa usando EXACTAMENTE los 7 Lentes:',
      '1. Lente 1 (attention): Captadores de Atención (repeticiones, contrastes, listas, símiles, énfasis).',
      '2. Lente 2 (questions): Preguntas de Observación concretas ancladas al texto (¿Quién? ¿Qué? ¿Cuándo? ¿Dónde? ¿Por qué? ¿Cómo?).',
      '3. Lente 3 (topics): Temas recurrentes y Asunto Central (Core Issue).',
      '4. Lente 4 (commands): Mandatos+ (cmd_imp = Mandato/Imperativo, cmd_anchor = Ancla/Fundamento, cmd_aim = Fin/Propósito, cmd_means = Medio/Instrumento, cmd_manner = Manera/Actitud).',
      '5. Lente 5 (context): Contexto literario inmediato, del libro, histórico y citas/alusiones bíblicas.',
      '6. Lente 6 (transitions): Palabras bisagra y estructura del pasaje (pero, por tanto, porque, sin embargo, entonces, etc.).',
      '7. Lente 7 (theology): Temas teológicos (Dios, Cristo, Espíritu, Evangelio, Pecado, Salvación, Iglesia, Gloria).',
      'Regla fundamental: ancla cada observación a palabras exactas del texto analizado, distingue observación de interpretación y escribe en español pastoral, preciso y pedagógico.'
    ].join('\n');
  }

  return {
    cleanWord,
    parseVerses,
    scanPassageOffline,
    reviewCurrentLens,
    buildMasterSystemPrompt
  };
})();
