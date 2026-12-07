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
        { id: 'att_rep', label: 'Repetición', color: '#f59e0b', strokeStyle: 'double', icon: '🔁' },
        { id: 'att_contrast', label: 'Contraste', color: '#f43f5e', strokeStyle: 'dashed', icon: '↔' },
        { id: 'att_simile', label: 'Símil / Metáfora', color: '#06b6d4', strokeStyle: 'wavy', icon: '≈' },
        { id: 'att_emph', label: 'Énfasis / Inusual', color: '#a855f7', strokeStyle: 'box', icon: '✨' }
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
        { id: 'q_def', label: '¿Qué significa?', color: '#0284c7', strokeStyle: 'solid', icon: '❓' },
        { id: 'q_why', label: '¿Por qué / Cómo?', color: '#d97706', strokeStyle: 'dashed', icon: '🔎' },
        { id: 'q_who', label: '¿Quién / Cuándo / Dónde?', color: '#0d9488', strokeStyle: 'box', icon: '🧭' }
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
        { id: 'top_core', label: 'Tema Central', color: '#059669', strokeStyle: 'box', icon: '🎯' },
        { id: 'top_sub', label: 'Subtema / Motivo', color: '#0284c7', strokeStyle: 'dashed', icon: '🏷️' }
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
        { id: 'cmd_imp', label: 'Mandato (Imperativo)', color: '#dc2626', strokeStyle: 'box', icon: '📣' },
        { id: 'cmd_anchor', label: 'Ancla (Fundamento)', color: '#d97706', strokeStyle: 'double', icon: '⚓' },
        { id: 'cmd_aim', label: 'Fin (Propósito/Meta)', color: '#7c3aed', strokeStyle: 'solid', icon: '🎯' },
        { id: 'cmd_means', label: 'Medio (Instrumento)', color: '#0d9488', strokeStyle: 'dashed', icon: '🛠️' },
        { id: 'cmd_manner', label: 'Manera (Actitud)', color: '#db2777', strokeStyle: 'wavy', icon: '🌿' }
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
      goal: 'Ubica tu pasaje en su contexto circundante (Lección 8): resume el capítulo anterior y el siguiente, y marca qué detalles conectan hacia atrás (←), hacia adelante (→), hacia ambos lados (↔), citas del A.T. (Ⓣ) o datos contextuales.',
      goldenRules: [
        '«Mira hacia ambos lados» (Martín Lutero): resume brevemente qué precede y qué sigue al pasaje antes de interpretar.',
        'Marca si una frase conecta con lo que viene antes (⬅), con lo que viene después (➡) o con ambos capítulos/secciones (↔).',
        'Señala citas o alusiones al Antiguo Testamento (Ⓣ) y datos históricos, culturales o geográficos.'
      ],
      tags: [
        { id: 'ctx_before', label: 'Conecta con lo que viene antes', color: '#4f46e5', strokeStyle: 'arrow-left', icon: '⬅' },
        { id: 'ctx_after', label: 'Conecta con lo que viene después', color: '#059669', strokeStyle: 'arrow-right', icon: '➡' },
        { id: 'ctx_both', label: 'Conecta con ambos', color: '#9333ea', strokeStyle: 'arrow-both', icon: '↔' },
        { id: 'ctx_ot', label: 'Cita A.T.', color: '#b45309', strokeStyle: 'pill', icon: 'Ⓣ' },
        { id: 'ctx_hist', label: 'Contexto / Histórico-Geog.', color: '#06b6d4', strokeStyle: 'dashed', icon: '🗺️' }
      ],
      lessonLinks: [
        { lessonId: 8, stepNum: '8.2', label: 'L8.2 Presta Atención al Contexto' },
        { lessonId: 8, stepNum: '8.4', label: 'L8.4 Mira hacia Ambos Lados' },
        { lessonId: 8, stepNum: '8.5', label: 'L8.5 Lente Contexto' }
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
      goal: 'Identifica la estructura del pasaje (Lección 9) marcando cambios de sujeto, cambios de acción/hablante, cambios de idea/tema, cambios de tiempo, cambios de lugar y giros retóricos o conjunciones bisagra.',
      goldenRules: [
        'Las transiciones establecen la estructura, y la estructura entrega el mensaje principal del autor.',
        'Rastrea cambios de Sujeto (▢), Acción/Hablante (Ⓣ), Idea/Tema (➡), Tiempo (⏱️), Lugar (📍) y Giros Retóricos (🔀).',
        'Limita tus marcas a la palabra o frase clave que introduce el cambio o giro.'
      ],
      tags: [
        { id: 'tr_subject', label: 'Cambio de Sujeto', color: '#ca8a04', strokeStyle: 'box', icon: '▢' },
        { id: 'tr_action', label: 'Cambio de Acción / Hablante', color: '#16a34a', strokeStyle: 'pill', icon: 'Ⓣ' },
        { id: 'tr_idea', label: 'Cambio de Idea / Tema', color: '#7c3aed', strokeStyle: 'arrow-right', icon: '➡' },
        { id: 'tr_time', label: 'Cambio de Tiempo', color: '#ef4444', strokeStyle: 'dashed', icon: '⏱️' },
        { id: 'tr_place', label: 'Cambio de Lugar', color: '#2563eb', strokeStyle: 'bar', icon: '📍' },
        { id: 'tr_shift', label: 'Giro Retórico / Conector', color: '#ea580c', strokeStyle: 'double', icon: '🔀' }
      ],
      lessonLinks: [
        { lessonId: 9, stepNum: '9.2', label: 'L9.2 Sigue las Transiciones' },
        { lessonId: 9, stepNum: '9.4', label: 'L9.4 Identifica los Cambios' },
        { lessonId: 9, stepNum: '9.5', label: 'L9.5 Lente Transiciones' }
      ]
    },
    {
      id: 'theology',
      num: 7,
      shortTitle: '7. Teología',
      name: 'Lente 7: Temas Teológicos (Las 8 Categorías Doctrinales)',
      en: 'Theology',
      icon: '✝️',
      color: '#9333ea',
      bgSoft: 'rgba(147, 51, 234, 0.16)',
      lessonId: 10,
      stepNum: '10.2',
      goal: 'Lee teológicamente el pasaje (Lección 10) trazando cómo contribuye a las grandes áreas doctrinales: Teología de Dios, Cristología, Pneumatología, Antropología, Soteriología, Eclesiología, Bibliología y Escatología.',
      goldenRules: [
        'Pregunta: 1) ¿Qué temas teológicos afloran aquí? 2) ¿Cómo los desarrolla el pasaje? 3) ¿Aporta luz única? 4) ¿Cómo sirve al mensaje central del autor?',
        'Ancla cada doctrina en palabras reales del pasaje (evita imponer sistemas desconectados del texto).',
        'Toda sana teología conduce al asombro, la adoración y la obediencia.'
      ],
      tags: [
        { id: 'theo_god', label: 'Teología de Dios', color: '#ca8a04', strokeStyle: 'box', icon: '👑' },
        { id: 'theo_christ', label: 'Cristología', color: '#ef4444', strokeStyle: 'double', icon: '✝️' },
        { id: 'theo_spirit', label: 'Pneumatología', color: '#ec4899', strokeStyle: 'wavy', icon: '🕊️' },
        { id: 'theo_man', label: 'Antropología', color: '#a855f7', strokeStyle: 'dashed', icon: '🧍' },
        { id: 'theo_gospel', label: 'Soteriología', color: '#16a34a', strokeStyle: 'solid', icon: '🩸' },
        { id: 'theo_church', label: 'Eclesiología', color: '#f97316', strokeStyle: 'pill', icon: '🏛️' },
        { id: 'theo_word', label: 'Bibliología', color: '#3b82f6', strokeStyle: 'bar', icon: '📖' },
        { id: 'theo_eschat', label: 'Escatología', color: '#06b6d4', strokeStyle: 'arrow-right', icon: '🌅' }
      ],
      lessonLinks: [
        { lessonId: 10, stepNum: '10.2', label: 'L10.2 Alza tus Ojos' },
        { lessonId: 10, stepNum: '10.4', label: 'L10.4 Lee Teológicamente' },
        { lessonId: 10, stepNum: '10.5', label: 'L10.5 Lente Teología' }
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

  // Catálogo bíblico de familias temáticas para clasificación automática y manual en Lente 3 (Temas)
  const BIBLICAL_TOPICS_CATALOG = [
    { id: 'sin', name: 'Pecado, Culpa y Caída', icon: '🌑', words: ['pecado','pecados','pecador','pecadores','delito','delitos','transgresión','transgresiones','iniquidad','maldad','engaño','falsedad','desobediencia','rebelión','caída','carne','pasiones','egoísmo','vanagloria','idolatría','tentación','corrupción','culpa','inmundicia'] },
    { id: 'redemption', name: 'Redención, Perdón y Salvación', icon: '🩸', words: ['redención','redimir','redimidos','redentor','perdón','perdonar','perdonados','salvación','salvar','salvados','salvos','salvador','libró','librar','liberación','rescate','rescatar','propiciación','expiación','reconciliación','reconciliar','justificación','justificados','sangre','cruz','sacrificio'] },
    { id: 'kingdom', name: 'Reino, Señorío y Dominio', icon: '👑', words: ['reino','rey','reyes','reinar','dominio','dominios','potestad','potestades','autoridad','trono','señorío','príncipe','principados','gobernar','soberano','soberanía','trasladó','sujeción','cetro'] },
    { id: 'light_dark', name: 'Luz y Tinieblas', icon: '🌓', words: ['luz','tinieblas','oscuridad','alumbrar','alumbra','resplandor','resplandecer','lámpara','sombra','ceguera','ojos','día','noche'] },
    { id: 'christ', name: 'Cristo: Persona y Filiación', icon: '✝️', words: ['cristo','jesús','jesucristo','hijo','primogénito','unigénito','mesías','cordero','verbo','mediador','pastor','cabeza','resucitó','resurrección','encarnación','imagen'] },
    { id: 'god_father', name: 'Dios Padre: Carácter y Creación', icon: '🏛️', words: ['dios','padre','jehová','señor','creador','creación','creó','creadas','fundó','asentó','todopoderoso','altísimo','santidad','fidelidad','tierra','mundo','mares','ríos','cielos'] },
    { id: 'spirit', name: 'Espíritu Santo y Vida Nueva', icon: '🕊️', words: ['espíritu','espiritual','espirituales','consolador','unción','poder','regeneración','nacer','sellados','arras','fruto','dones','llenura'] },
    { id: 'grace_love', name: 'Gracia, Misericordia y Amor', icon: '💛', words: ['gracia','misericordia','amor','amó','amado','bondad','compasión','benignidad','paciencia','don','regalo','riquezas','favor','afecto','consuelo'] },
    { id: 'word_law', name: 'Palabra y Ley de Dios', icon: '📜', words: ['ley','palabra','escritura','escrituras','testimonio','preceptos','mandamiento','mandamientos','estatutos','verdad','evangelio','promesa','promesas','voz','profecía','doctrina','enseñanza'] },
    { id: 'faith_obed', name: 'Fe, Confianza y Obediencia', icon: '🛡️', words: ['fe','creer','cree','creyentes','confianza','confiar','fiel','obediente','obediencia','obedecer','guardar','guardarlos','andar','anduviéramos','anduvisteis','seguir','perseverar','buscar','buscan'] },
    { id: 'worship', name: 'Adoración, Oración y Temor de Dios', icon: '🙌', words: ['adoración','adorar','alabanza','alabar','oración','orar','súplica','gratitud','gracias','temor','reverencia','monte','santuario','templo','altar','cantar','cántico','bendición','bendecir','rostro'] },
    { id: 'holiness', name: 'Santidad, Pureza y Restauración', icon: '✨', words: ['santo','santa','santos','santificación','limpio','limpias','puro','pura','perfecto','perfecta','recto','rectos','íntegro','restaurar','restaura','renovar','buenas','obras'] },
    { id: 'humility_church', name: 'Humildad, Servicio e Iglesia', icon: '🤝', words: ['humilde','humildad','humilló','despojó','siervo','siervos','servir','servicio','comunión','unidos','unidad','sentir','hermanos','iglesia','cuerpo','considerar','considere'] },
    { id: 'judgment_justice', name: 'Juicio, Ira y Justicia Divina', icon: '⚖️', words: ['juicio','juicios','juzgar','ira','condenación','castigo','venganza','justicia','justo','justos','amonestado','advertencia','retribución','perdición'] },
    { id: 'life_death', name: 'Vida y Muerte', icon: '🌿', words: ['vida','vivir','vivíamos','vivificar','mortal','muerte','muertos','morir','sepulcro','perecer'] },
    { id: 'covenant_people', name: 'Pacto, Pueblo y Herencia', icon: '⛺', words: ['pacto','alianza','herencia','coherederos','adopción','hijos','pueblo','nación','linaje','generación','israel','jacob','abraham','david','ciudadanía','escogidos','elegidos','llamados'] },
    { id: 'suffering_comfort', name: 'Sufrimiento, Prueba y Fortaleza', icon: '⛰️', words: ['sufrimiento','sufrir','padecer','aflicción','tribulación','prueba','pruebas','angustia','lágrimas','debilidad','persecución','fortaleza','refugio','roca'] },
    { id: 'wisdom_heart', name: 'Sabiduría, Corazón y Mente', icon: '💡', words: ['sabio','sabiduría','sencillo','entendimiento','conocimiento','conocer','prudencia','discernimiento','necio','necedad','corazón','alma','mente','pensamientos','consejo'] },
    { id: 'mission', name: 'Misión, Testimonio y Discipulado', icon: '🌍', words: ['enviar','enviado','apóstol','predicar','anunciar','proclamar','testigo','testigos','naciones','gentiles','discípulos'] },
    { id: 'glory_hope', name: 'Gloria, Recompensa y Eternidad', icon: '🌅', words: ['gloria','glorificar','gloríe','esperanza','recompensa','corona','siglos','venideros','celestiales','cielo','permanecer','permanece','siempre','eterno','eterna'] }
  ];

  function normPlain(str) {
    return String(str || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9ñ\s]/g, '').trim();
  }

  function inferBiblicalTopic(phraseOrWord) {
    const raw = String(phraseOrWord || '').trim();
    if (!raw) return { id: 'custom', name: 'Tema Observado', icon: '🏷️' };
    const tokens = normPlain(raw).split(/\s+/).filter(w => w.length >= 2);
    for (const cat of BIBLICAL_TOPICS_CATALOG) {
      for (const kw of cat.words) {
        const nkw = normPlain(kw);
        if (tokens.some(t => t === nkw || (t.length >= 5 && nkw.length >= 5 && (t.startsWith(nkw.slice(0, -1)) || nkw.startsWith(t.slice(0, -1)))))) {
          return { id: cat.id, name: cat.name, icon: cat.icon };
        }
      }
    }
    const cleanCap = raw.replace(/^[,.;:!?«»"“”‘’'¿¡(\[{]+|[,.;:!?«»"“”‘’')\]}]+$/g, '').trim();
    const fallbackName = cleanCap ? (cleanCap.charAt(0).toUpperCase() + cleanCap.slice(1)) : 'Tema Observado';
    return { id: 'custom', name: fallbackName, icon: '🏷️' };
  }

  function getLens(id) {
    return LENSES.find(l => l.id === id) || null;
  }
  function getLensByNum(n) {
    return LENSES.find(l => l.num === Number(n)) || null;
  }
  const LEGACY_TAG_ALIASES = {
    ctx_ref: 'ctx_before',
    tr_contrast: 'tr_shift',
    tr_infer: 'tr_idea'
  };

  function getTagMeta(tagId) {
    const resolvedId = LEGACY_TAG_ALIASES[tagId] || tagId;
    for (const l of LENSES) {
      const t = l.tags.find(x => x.id === resolvedId);
      if (t) return Object.assign({ lensId: l.id, lensName: l.name, lensIcon: l.icon }, t);
    }
    return null;
  }

  return {
    LENSES,
    STEPS,
    SAMPLE_PASSAGES,
    BIBLICAL_TOPICS_CATALOG,
    inferBiblicalTopic,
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
    'es','son','era','eran','fue','fueron','ser','está','están','estaba','ha','han','había','hay','he','has','hemos','habéis','sea','sean','tenemos','tiene','tienen',
    'su','sus','mi','mis','tu','tus','nuestro','nuestra','nuestros','nuestras','vuestro','vuestra','vuestros','vuestras',
    'yo','tú','él','ella','ello','nosotros','nosotras','vosotros','vosotras','ellos','ellas','me','te','se','nos','os','le','les','mí','ti','sí',
    'este','esta','estos','estas','ese','esa','esos','esas','aquel','aquella','aquellos','aquellas','esto','eso','aquello',
    'todo','toda','todos','todas','cada','uno','otro','otra','otros','otras','muy','más','menos','tan','también','tambien','aun','aún','así','asi','allí','aquí','ahora'
  ]);

  const EMPHATIC_WORDS = new Set([
    'ciertamente','verdaderamente','siempre','nunca','jamás','jamas','todo','todos','toda','todas','perfecta','perfecto','puro','pura','santo','santa','eterno','eterna',
    'grande','gran','sobreabundantes','rico','rica','mucho','muchos','nada','nadie','ninguno','ningún','oh','ay','amén','amen','mirad','ved','amado','amada','primogénito','unigénito','supremo','admirable'
  ]);

  // Pares antitéticos frecuentes en la Escritura para detectar Contrastes reales incluso en pasajes de 1–2 versículos (ej. Col 1:13–14)
  const ANTITHESIS_PAIRS = [
    ['libró', 'trasladó'],
    ['tinieblas', 'reino'],
    ['tinieblas', 'luz'],
    ['dominio', 'reino'],
    ['muertos', 'vida'],
    ['muerte', 'vida'],
    ['delitos', 'gracia'],
    ['pecados', 'perdón'],
    ['pecado', 'justicia'],
    ['ira', 'misericordia'],
    ['ira', 'amor'],
    ['carne', 'espíritu'],
    ['obras', 'gracia'],
    ['obras', 'fe'],
    ['egoísmo', 'humilde'],
    ['vanagloria', 'humilde'],
    ['desobediencia', 'obediente'],
    ['dios', 'siervo'],
    ['falsedad', 'puro'],
    ['engaño', 'limpias'],
    ['mentira', 'verdad'],
    ['mal', 'bien'],
    ['tierra', 'cielos'],
    ['perdición', 'salvación'],
    ['condenación', 'justificación'],
    ['esclavos', 'hijos'],
    ['enemigos', 'reconciliados']
  ];

  const TRANSITION_SINGLES = new Map([
    ['pero', { tagId: 'tr_shift', label: 'Giro adversativo fuerte (gr. ἀλλά / δέ)' }],
    ['mas', { tagId: 'tr_shift', label: 'Giro adversativo (gr. ἀλλά / δέ)' }],
    ['sino', { tagId: 'tr_shift', label: 'Giro negativo–positivo (gr. ἀλλά)' }],
    ['aunque', { tagId: 'tr_shift', label: 'Giro concesivo (gr. καίπερ / εἰ καί)' }],
    ['porque', { tagId: 'tr_shift', label: 'Conector causal / fundamento (gr. γάρ / ὅτι)' }],
    ['pues', { tagId: 'tr_shift', label: 'Conector de fundamento / inferencia (gr. γάρ / οὖν)' }],
    ['además', { tagId: 'tr_idea', label: 'Cambio / avance de idea (gr. ἔτι / δέ)' }],
    ['ademas', { tagId: 'tr_idea', label: 'Cambio / avance de idea (gr. ἔτι / δέ)' }],
    ['entonces', { tagId: 'tr_time', label: 'Cambio de tiempo / secuencia (gr. τότε)' }],
    ['luego', { tagId: 'tr_time', label: 'Cambio de tiempo / progresión (gr. εἶτα)' }],
    ['después', { tagId: 'tr_time', label: 'Cambio de tiempo (gr. μετά)' }],
    ['mientras', { tagId: 'tr_time', label: 'Marco temporal simultáneo (gr. ἕως / ἐν ᾧ)' }],
    ['cuando', { tagId: 'tr_time', label: 'Cambio / marco de tiempo (gr. ὅτε / ὅταν)' }],
    ['ahora', { tagId: 'tr_time', label: 'Cambio al tiempo presente (gr. νῦν)' }],
    ['allí', { tagId: 'tr_place', label: 'Referencia / cambio de lugar (gr. ἐκεῖ)' }],
    ['aquí', { tagId: 'tr_place', label: 'Referencia / cambio de lugar (gr. ὧδε)' }]
  ]);

  const TRANSITION_MULTI = [
    { re: /^(en cuanto a|acerca de|respecto a|por lo demás|por otra parte)\b/i, tagId: 'tr_idea', label: 'Cambio de Idea / Tema (gr. περὶ δέ / λοιπόν)' },
    { re: /^(por tanto|por lo tanto|por consiguiente|por lo cual|así que|por esto|por eso|de modo que|de tal manera que)\b/i, tagId: 'tr_idea', label: 'Cambio / Conclusión de Idea (gr. οὖν / διό / ὥστε)' },
    { re: /^(sin embargo|no obstante|a pesar de|en cambio|antes bien|sino que|de ninguna manera|de ningún modo|he aquí)\b/i, tagId: 'tr_shift', label: 'Giro Retórico / Exclamativo (gr. ἀλλά / ἰδού / μὴ γένοιτο)' },
    { re: /^(por cuanto|puesto que|ya que|dado que|a causa de|por causa de|para que|a fin de que|con el fin de)\b/i, tagId: 'tr_shift', label: 'Conector lógico causal / final (gr. διότι / ἵνα)' },
    { re: /^(en quien|en el cual|por quien|el cual|la cual|los cuales)\b/i, tagId: 'tr_subject', label: 'Cambio de foco / Sujeto relativo (gr. ἐν ᾧ / ὅς)' },
    { re: /^(ahora bien|ahora pues|en otro tiempo|en aquel tiempo|en aquel día|en estos últimos días|hace mucho tiempo|en los siglos venideros|para siempre)\b/i, tagId: 'tr_time', label: 'Cambio de Tiempo / Época (gr. νῦν δέ / ποτέ / ἐν ἐκείνῃ τῇ ἡμέρᾳ)' },
    { re: /^(al reino|del dominio|al monte|en su lugar santo|en los lugares celestiales|a la región|sobre los mares|sobre los ríos|en la tierra|en el cielo)\b/i, tagId: 'tr_place', label: 'Cambio de Lugar / Esfera espacial' },
    { re: /^(nos libró|nos trasladó|nos dio vida|nos resucitó|nos sentó|se despojó|se humilló|dijo|respondió|refirió|preguntó|clamó|habló)\b/i, tagId: 'tr_action', label: 'Cambio de Acción / Hablante' }
  ];

  // Las 8 categorías doctrinales exactas del Lente 7: Teología (Biblearc EQUIP L10)
  const THEOLOGY_LEXICON = [
    { tagId: 'theo_christ', field: 'Cristología', words: new Set(['cristo','jesús','jesus','jesucristo','hijo','primogénito','unigénito','cordero','verbo','mesías','mediador','pastor','salvador','redentor','resucitó','cruz','sangre','encarnación','siervo']) },
    { tagId: 'theo_spirit', field: 'Pneumatología', words: new Set(['espíritu','espiritu','consolador','unción','arras','sellados','espiritual','espirituales']) },
    { tagId: 'theo_god', field: 'Teología de Dios', words: new Set(['dios','señor','jehová','jehova','padre','altísimo','creador','todopoderoso','rey','roca','santo','soberano','fundó','asentó','misericordia','amor','bondad','fiel','fidelidad']) },
    { tagId: 'theo_word', field: 'Bibliología', words: new Set(['ley','testimonio','preceptos','mandamiento','mandamientos','juicios','palabra','escritura','escrituras','verdad','promesa','promesas','evangelio','inspirada','profetas','estatutos']) },
    { tagId: 'theo_gospel', field: 'Soteriología', words: new Set(['gracia','salvación','salvacion','salvados','salvos','redención','perdón','libró','justicia','justificados','justos','vida','sacrificio','reconciliación','reconciliaos','pacto','don','fe','creer','arrepentimiento','santificación','limpio','puro','restaura']) },
    { tagId: 'theo_church', field: 'Eclesiología', words: new Set(['iglesia','santos','hermanos','pueblo','comunión','unidos','cuerpo','apóstol','discípulos','generación','asamblea','ministerio','pastores','ancianos','bautismo']) },
    { tagId: 'theo_eschat', field: 'Escatología', words: new Set(['reino','trasladó','gloria','herencia','recompensa','eterna','eterno','siempre','siglos','venideros','celestiales','cielo','cielos','resurrección','juicio','venida','corona']) },
    { tagId: 'theo_man', field: 'Antropología', words: new Set(['pecado','pecados','delitos','dominio','tinieblas','maldad','iniquidad','engaño','falsedad','ira','carne','desobediencia','egoísmo','vanagloria','muertos','muerte','hombre','hombres','corazón','corazon','alma','mente','obras','mundo','tierra','sencillo','manos']) }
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

  function normToken(w) {
    return String(w || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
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
    const MK = window.MARKUP_KNOWLEDGE;
    const wordCounts = new Map(); // low -> { word, count, positions: [{vIdx, wIdx, verse, word}] }
    const normIndex = new Map();  // norm -> [{vIdx, wIdx, verse, word, low}]
    const topicHitsRaw = [];      // [{vIdx, wIdx, verse, word, cat}]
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
    const contrastPairsFound = [];

    vList.forEach((v, vIdx) => {
      const rawWords = String(v.text || '').trim().split(/\s+/).filter(Boolean);
      const cleanWords = rawWords.map(cleanWord);
      const morphTokens = (window.ExegesisLinguistics && window.ExegesisLinguistics.analyzeTokensOffline)
        ? window.ExegesisLinguistics.analyzeTokensOffline(v.text)
        : null;

      rawWords.forEach((rw, wIdx) => {
        const cw = cleanWords[wIdx];
        const low = cw.toLowerCase();
        const nrm = normToken(cw);
        if (!low || low.length < 2) return;

        if (!normIndex.has(nrm)) normIndex.set(nrm, []);
        normIndex.get(nrm).push({ vIdx, wIdx, verse: v.verse, word: cw, low });

        // Conteo para Lente 1 (Repeticiones) y Lente 3 (Temas)
        if (!STOPWORDS.has(low) && low.length >= 3 && !/^\d+$/.test(low)) {
          if (!wordCounts.has(low)) wordCounts.set(low, { word: cw, count: 0, positions: [] });
          const rec = wordCounts.get(low);
          rec.count++;
          rec.positions.push({ vIdx, wIdx, verse: v.verse, word: cw });

          // Clasificación temática léxica (Lente 3) incluso si la palabra aparece 1 sola vez
          if (MK && typeof MK.inferBiblicalTopic === 'function') {
            const cat = MK.inferBiblicalTopic(cw);
            if (cat && cat.id !== 'custom') {
              topicHitsRaw.push({ vIdx, wIdx, verse: v.verse, word: cw, cat });
            }
          }
        }

        const restStr = cleanWords.slice(wIdx).join(' ');
        const pushMulti = (arr, matchRes, tagId, detail) => {
          const cnt = matchRes && matchRes[0] ? matchRes[0].trim().split(/\s+/).length : 1;
          for (let k = 0; k < cnt && (wIdx + k) < cleanWords.length; k++) {
            arr.push({
              vIdx,
              wIdx: wIdx + k,
              verse: v.verse,
              word: k === 0 ? matchRes[0].trim() : cleanWords[wIdx + k],
              isCont: k > 0,
              tagId,
              detail
            });
          }
        };

        // Lente 1: Énfasis, signos de interrogación/exclamación y símiles explícitos
        const mSim = restStr.match(/^(más que|más dulces que|más importante que|lo mismo que|igual a)\b/i);
        if (/[¿?¡!]/.test(rw)) {
          hits.attention.push({ vIdx, wIdx, verse: v.verse, word: cw, tagId: 'att_emph', detail: 'Pregunta o exclamación directa del texto' });
          if (rw.includes('¿')) {
            hits.questions.push({ vIdx, wIdx, verse: v.verse, word: cw, tagId: 'q_def', detail: 'Pregunta formulada por el propio autor bíblico' });
          }
        } else if (/^(como|semejante|semejantes)\b/i.test(low) && wIdx > 0) {
          hits.attention.push({ vIdx, wIdx, verse: v.verse, word: cw, tagId: 'att_simile', detail: `Comparación / Símil («${cleanWords.slice(wIdx, wIdx + 3).join(' ')}»)` });
        } else if (mSim) {
          pushMulti(hits.attention, mSim, 'att_simile', `Comparación intensiva («${mSim[0]}»)`);
        } else if (EMPHATIC_WORDS.has(low)) {
          hits.attention.push({ vIdx, wIdx, verse: v.verse, word: cw, tagId: 'att_emph', detail: `Término enfático o intensificador («${cw}»)` });
        }

        // Lente 4: Mandatos+ (Imperativos, Anclas, Fines, Medios, Manera)
        const mt = morphTokens && morphTokens[wIdx];
        const prevLow = wIdx > 0 ? cleanWords[wIdx - 1].toLowerCase() : '';
        if (mt && mt.isImperative) {
          hits.commands.push({ vIdx, wIdx, verse: v.verse, word: cw, tagId: 'cmd_imp', detail: `Imperativo / Mandato directo («${cw}»)` });
        } else if (prevLow === 'no' && /^(temáis|hagáis|seáis|busquéis|despreciéis|engañéis|améis|juzguéis|olvidéis|contristéis|apaguéis|dejéis|mintáis|pequéis|os)$/i.test(low)) {
          hits.commands.push({ vIdx, wIdx, verse: v.verse, word: cw, tagId: 'cmd_imp', detail: `Prohibición / Mandato negativo («no ${cw}»)` });
        } else if (/^(haya|considere|guarda|guardad|amad|haced|andad|buscad|estad|sed|venid|id|orad|velad|perseverad|gozaos|regocijaos|someteos|vestíos|despojaos|esforzaos|manteneos|permaneced|considera|escucha|oye|teme|confía|dad|agradeced)$/i.test(low)) {
          hits.commands.push({ vIdx, wIdx, verse: v.verse, word: cw, tagId: 'cmd_imp', detail: `Mandato / Exhortación («${cw}»)` });
        }

        const mAnc = restStr.match(/^(por cuanto|ya que|puesto que|por causa de|a causa de|porque|pues)\b/i);
        const mAim = restStr.match(/^(para que|a fin de que|a fin de|con el fin de|para hacer|para poder)\b/i);
        const mMns = restStr.match(/^(por medio de|a través de|por gracia|por la fe|por su sangre|en guardarlos|en quien|por ellos|mediante)\b/i);
        if (mAnc) {
          pushMulti(hits.commands, mAnc, 'cmd_anchor', `Ancla / Fundamento causal («${mAnc[0]}»)`);
        } else if (mAim) {
          pushMulti(hits.commands, mAim, 'cmd_aim', `Fin / Propósito («${mAim[0]}»)`);
        } else if (mMns) {
          pushMulti(hits.commands, mMns, 'cmd_means', `Medio / Esfera («${mMns[0]}»)`);
        } else if (mt && mt.isParticiple && /^(siendo|conservando|buscando|tomando|haciéndose|hallándose|dando|andando|orando|viviendo|satisfaciendo)$/i.test(low)) {
          hits.commands.push({ vIdx, wIdx, verse: v.verse, word: cw, tagId: 'cmd_manner', detail: `Manera / Participio modal («${cw}»)` });
        } else if (low === 'con' && /^(actitud|gozo|humildad|amor|paciencia|engaño|fe|temor|mansedumbre|gratitud)$/i.test((cleanWords[wIdx + 1] || '').toLowerCase())) {
          pushMulti(hits.commands, [`con ${cleanWords[wIdx + 1]}`], 'cmd_manner', `Manera / Actitud («con ${cleanWords[wIdx + 1]}»)`);
        }

        // Lente 5: Contexto (⬅ antes, ➡ después, ↔ ambos, Ⓣ Cita A.T., 🗺️ Histórico-Geog.)
        const mCtxLead = (vIdx === 0 && wIdx <= 2) ? restStr.match(/^(por tanto|por lo cual|así que|en quien|el cual|porque|además|entonces|pero)\b/i) : null;
        const mCtxAfter = restStr.match(/^(en los siglos venideros|para que en|lo que ha de venir|estas cosas os escribo)\b/i);
        const mCtxBoth = restStr.match(/^(en quien|el cual|en cristo jesús|en cristo)\b/i);
        const mCtxAna = restStr.match(/^(la cual|los cuales|entre los cuales|en los cuales|estas cosas|por esto)\b/i);
        const mCtxTime = restStr.match(/^(en otro tiempo|en aquel día|lo mismo que)\b/i);
        if (mCtxLead) {
          pushMulti(hits.context, mCtxLead, 'ctx_before', `⬅ Conecta con lo que viene antes («${mCtxLead[0]}»)`);
        } else if (vIdx === 0 && wIdx <= 2 && cw === 'Él') {
          hits.context.push({ vIdx, wIdx, verse: v.verse, word: cw, tagId: 'ctx_before', detail: '⬅ Conecta con el sujeto del versículo anterior («Él»)' });
        } else if (mCtxAfter) {
          pushMulti(hits.context, mCtxAfter, 'ctx_after', `➡ Conecta hacia lo que viene después («${mCtxAfter[0]}»)`);
        } else if (mCtxBoth) {
          pushMulti(hits.context, mCtxBoth, 'ctx_both', `↔ Conecta el antecedente previo con el desarrollo siguiente («${mCtxBoth[0]}»)`);
        } else if (mCtxAna) {
          pushMulti(hits.context, mCtxAna, 'ctx_before', `⬅ Vínculo anafórico con lo anterior («${mCtxAna[0]}»)`);
        } else if (mCtxTime) {
          pushMulti(hits.context, mCtxTime, 'ctx_hist', `🗺️ Marco histórico / temporal («${mCtxTime[0]}»)`);
        } else if (CONTEXT_CUES.has(low)) {
          const isOt = /^(escrito|escritura|escrituras|profeta|profetas|moisés|david|abraham|jacob|israel|sión|sion|ley|pacto)$/i.test(low);
          hits.context.push({
            vIdx, wIdx, verse: v.verse, word: cw,
            tagId: isOt ? 'ctx_ot' : 'ctx_hist',
            detail: isOt ? `Ⓣ Cita / Alusión A.T. («${cw}»)` : `🗺️ Dato contextual / histórico («${cw}»)`
          });
        }

        // Lente 6: Transiciones (Sujeto, Acción/Hablante, Idea/Tema, Tiempo, Lugar, Giro Retórico)
        const mTrObj = TRANSITION_MULTI.find(t => t.re.test(restStr));
        if (mTrObj) {
          const mRes = restStr.match(mTrObj.re);
          pushMulti(hits.transitions, mRes, mTrObj.tagId, mTrObj.label);
        } else if (TRANSITION_SINGLES.has(low)) {
          const sTr = TRANSITION_SINGLES.get(low);
          hits.transitions.push({ vIdx, wIdx, verse: v.verse, word: cw, tagId: sTr.tagId, detail: sTr.label });
        } else if (cw === 'Él' && wIdx <= 2) {
          hits.transitions.push({ vIdx, wIdx, verse: v.verse, word: cw, tagId: 'tr_subject', detail: 'Cambio / foco de Sujeto («Él»)' });
        }

        // Lente 7: Teología (8 categorías: Dios, Cristología, Pneumatología, Antropología, Soteriología, Eclesiología, Bibliología, Escatología)
        let matchedTheo = false;
        if (cw === 'Hijo' || (cw === 'amado' && prevLow === 'hijo')) {
          hits.theology.push({ vIdx, wIdx, verse: v.verse, word: cw, tagId: 'theo_christ', detail: `Cristología: «${cw}»` });
          matchedTheo = true;
        } else if (cw === 'Espíritu') {
          hits.theology.push({ vIdx, wIdx, verse: v.verse, word: cw, tagId: 'theo_spirit', detail: `Pneumatología: «${cw}»` });
          matchedTheo = true;
        } else if (cw === 'Él' || cw === 'Padre') {
          hits.theology.push({ vIdx, wIdx, verse: v.verse, word: cw, tagId: 'theo_god', detail: `Teología de Dios: «${cw}»` });
          matchedTheo = true;
        }
        if (!matchedTheo) {
          for (const grp of THEOLOGY_LEXICON) {
            if (grp.words.has(low)) {
              hits.theology.push({ vIdx, wIdx, verse: v.verse, word: cw, tagId: grp.tagId, detail: `${grp.field}: «${cw}»` });
              break;
            }
          }
        }
      });
    });

    // Detectar Pares de Contraste Antitéticos en Lente 1 (ej. libró ↔ trasladó, tinieblas ↔ reino)
    ANTITHESIS_PAIRS.forEach(([a, b]) => {
      const na = normToken(a);
      const nb = normToken(b);
      const hitsA = normIndex.get(na);
      const hitsB = normIndex.get(nb);
      if (hitsA && hitsA.length && hitsB && hitsB.length) {
        const pA = hitsA[0];
        const pB = hitsB[0];
        contrastPairsFound.push({ a: pA, b: pB });
        hits.attention.push({
          vIdx: pA.vIdx, wIdx: pA.wIdx, verse: pA.verse, word: pA.word,
          tagId: 'att_contrast', pairWith: pB.word,
          detail: `Contraste antitético con «${pB.word}» (v.${pB.verse})`
        });
        hits.attention.push({
          vIdx: pB.vIdx, wIdx: pB.wIdx, verse: pB.verse, word: pB.word,
          tagId: 'att_contrast', pairWith: pA.word,
          detail: `Contraste antitético con «${pA.word}» (v.${pA.verse})`
        });
      }
    });

    // Repeticiones (≥ 2) alimentan Lente 1 (Atención) y Lente 3 (Temas)
    const repeated = Array.from(wordCounts.values())
      .filter(r => r.count >= 2)
      .sort((a, b) => b.count - a.count);

    repeated.slice(0, 10).forEach((rep, idx) => {
      rep.positions.forEach(pos => {
        hits.attention.unshift({ vIdx: pos.vIdx, wIdx: pos.wIdx, verse: pos.verse, word: pos.word, tagId: 'att_rep', detail: `Palabra repetida ${rep.count} veces en el pasaje` });
        if (idx < 5) {
          const tCat = (MK && MK.inferBiblicalTopic) ? MK.inferBiblicalTopic(pos.word) : { name: 'Tema Recurrente' };
          hits.topics.push({ vIdx: pos.vIdx, wIdx: pos.wIdx, verse: pos.verse, word: pos.word, tagId: idx < 2 ? 'top_core' : 'top_sub', topicName: tCat.name, detail: `${tCat.name} (${rep.count}×)` });
        }
      });
    });

    // Enriquecer Lente 3 (Temas) con familias temáticas bíblicas aun cuando no haya palabras repetidas ≥ 2 (ej. Col 1:13–14)
    const catCounts = new Map();
    topicHitsRaw.forEach(th => {
      catCounts.set(th.cat.id, (catCounts.get(th.cat.id) || 0) + 1);
    });
    const rankedCats = Array.from(catCounts.entries()).sort((a, b) => b[1] - a[1]).map(e => e[0]);
    const coreCatSet = new Set(rankedCats.slice(0, 2));
    topicHitsRaw.forEach(th => {
      const already = hits.topics.some(x => x.vIdx === th.vIdx && x.wIdx === th.wIdx);
      if (!already) {
        hits.topics.push({
          vIdx: th.vIdx,
          wIdx: th.wIdx,
          verse: th.verse,
          word: th.word,
          tagId: coreCatSet.has(th.cat.id) ? 'top_core' : 'top_sub',
          topicName: th.cat.name,
          detail: `${th.cat.icon} ${th.cat.name}`
        });
      }
    });

    // Enriquecer Lente 2 (Preguntas): anclar palabras clave en el lienzo + generar preguntas sugeridas contextualizadas
    if (hits.questions.length === 0) {
      const keyTheo = hits.topics[0] || hits.theology[0];
      if (keyTheo) {
        hits.questions.push({ vIdx: keyTheo.vIdx, wIdx: keyTheo.wIdx, verse: keyTheo.verse, word: keyTheo.word, tagId: 'q_def', detail: `Término clave para definir («${keyTheo.word}»)` });
      }
      const keyPivot = hits.transitions[0] || hits.commands[0];
      if (keyPivot && (!keyTheo || keyPivot.vIdx !== keyTheo.vIdx || keyPivot.wIdx !== keyTheo.wIdx)) {
        hits.questions.push({ vIdx: keyPivot.vIdx, wIdx: keyPivot.wIdx, verse: keyPivot.verse, word: keyPivot.word, tagId: 'q_why', detail: `Conector/acción para preguntar ¿Por qué / Cómo? («${keyPivot.word}»)` });
      }
      const keyActor = hits.theology.find(h => h.tagId === 'theo_god');
      if (keyActor && !hits.questions.some(q => q.vIdx === keyActor.vIdx && q.wIdx === keyActor.wIdx)) {
        hits.questions.push({ vIdx: keyActor.vIdx, wIdx: keyActor.wIdx, verse: keyActor.verse, word: keyActor.word, tagId: 'q_who', detail: `Referente personal / teológico («${keyActor.word}»)` });
      }
    }

    if (repeated.length) {
      const top = repeated.slice(0, 3).map(r => `«${r.word}» (${r.count}×)`).join(', ');
      suggestedQuestions.push({ verse: repeated[0].positions[0]?.verse || '1', word: repeated[0].word, type: '¿Por qué / Cómo?', text: `¿Por qué enfatiza el autor con tanta insistencia ${top} en este pasaje?` });
    }
    if (contrastPairsFound.length) {
      const cp = contrastPairsFound[0];
      suggestedQuestions.push({ verse: cp.a.verse, word: `${cp.a.word} ↔ ${cp.b.word}`, type: '¿Por qué / Cómo?', text: `¿Qué contraste existe entre «${cp.a.word}» (v.${cp.a.verse}) y «${cp.b.word}» (v.${cp.b.verse}), y cómo ocurre ese cambio?` });
    }
    if (topicHitsRaw.length) {
      const t0 = topicHitsRaw[0];
      suggestedQuestions.push({ verse: t0.verse, word: t0.word, type: '¿Qué significa?', text: `¿Qué significa exactamente «${t0.word}» en el v.${t0.verse} dentro del argumento del autor?` });
    }
    const firstCmd = hits.commands.find(h => h.tagId === 'cmd_imp');
    if (firstCmd) {
      suggestedQuestions.push({ verse: firstCmd.verse, word: firstCmd.word, type: '¿Por qué / Cómo?', text: `En el v.${firstCmd.verse} aparece el mandato «${firstCmd.word}»: ¿cuál es el Ancla (razón de gracia) y el Fin (propósito) que lo sostienen?` });
    }
    const firstShift = hits.transitions.find(h => h.tagId === 'tr_shift' && !h.isCont);
    if (firstShift) {
      suggestedQuestions.push({ verse: firstShift.verse, word: firstShift.word, type: '¿Por qué / Cómo?', text: `¿Qué giro o relación lógica introduce «${firstShift.word}» en el v.${firstShift.verse} respecto de lo anterior?` });
    }
    const firstIdea = hits.transitions.find(h => (h.tagId === 'tr_idea' || h.tagId === 'tr_time' || h.tagId === 'tr_place') && !h.isCont);
    if (firstIdea) {
      suggestedQuestions.push({ verse: firstIdea.verse, word: firstIdea.word, type: '¿Por qué / Cómo?', text: `¿Qué cambio estructural señala «${firstIdea.word}» en el v.${firstIdea.verse} dentro del flujo del pasaje?` });
    }
    const firstGod = hits.theology.find(h => h.tagId === 'theo_god' || h.tagId === 'theo_christ');
    if (firstGod) {
      suggestedQuestions.push({ verse: firstGod.verse, word: firstGod.word, type: '¿Quién / Cuándo / Dónde?', text: `¿Qué obra o atributo de «${firstGod.word}» (v.${firstGod.verse}) revela este pasaje y qué respuesta despierta?` });
    }

    return {
      repeated,
      contrastPairsFound,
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
    const findings = Array.isArray(state.findings) ? state.findings : [];
    const coreIssue = String(state.coreIssue || '').trim();
    const scan = scanPassageOffline(verses);

    const countMarksForLens = (lensId) => {
      let c = 0;
      Object.values(marks).forEach(arr => {
        if (Array.isArray(arr) && arr.some(m => m.lensId === lensId)) c++;
      });
      return c;
    };
    const countFindingsForLens = (lensId) => findings.filter(f => f.lensId === lensId).length;

    if (stepNum === 1) {
      const n = countMarksForLens('attention');
      const f = countFindingsForLens('attention');
      if (n === 0 && f === 0) {
        items.push({ level: 'warn', message: 'Aún no has marcado ni registrado Captadores de Atención. Marca palabras o frases arriba o pulsa «🪄 Pre-marcar este Lente».', lessonLink: { lessonId: 2, stepNum: '2.6', label: 'L2.6 Atención' } });
      } else {
        items.push({ level: 'ok', message: `¡Buen ojo! Tienes ${n} palabra(s) marcada(s) y ${f} hallazgo(s) registrado(s) en Atención (repeticiones, contrastes, símiles o énfasis).` });
      }
      if (scan.repeated.length) {
        items.push({ level: 'tip', message: `Repeticiones detectadas en el texto: ${scan.repeated.slice(0, 5).map(r => `«${r.word}» (${r.count}×)`).join(', ')}. Verifica si las marcaste.` });
      }
      if (scan.contrastPairsFound && scan.contrastPairsFound.length) {
        items.push({ level: 'tip', message: `Contrastes léxicos detectados: ${scan.contrastPairsFound.slice(0, 3).map(cp => `«${cp.a.word}» ↔ «${cp.b.word}»`).join(', ')}.` });
      }
    } else if (stepNum === 2) {
      if (questions.length < 2) {
        items.push({ level: 'warn', message: `Tienes ${questions.length} pregunta(s) registrada(s). Formula al menos 2–3 preguntas específicas ancladas a palabras del pasaje (¿Qué significa? ¿Por qué / Cómo? ¿Quién?).`, lessonLink: { lessonId: 3, stepNum: '3.2', label: 'L3.2 Preguntas' } });
      } else {
        items.push({ level: 'ok', message: `¡Excelente! Formulaste ${questions.length} preguntas de observación ancladas al texto.` });
      }
    } else if (stepNum === 3) {
      const n = countMarksForLens('topics');
      const f = countFindingsForLens('topics');
      const hasCore = coreIssue.length >= 8 || (notes.topics && notes.topics.trim().length >= 10);
      if (n === 0 && f === 0) {
        items.push({ level: 'warn', message: 'Aún no has marcado ni añadido temas del pasaje. Haz clic en palabras clave (ej. «pecados», «redención», «reino») o añade un tema abajo.', lessonLink: { lessonId: 4, stepNum: '4.5', label: 'L4.5 Trazando Temas' } });
      } else if (!hasCore) {
        items.push({ level: 'warn', message: `Ya registraste ${f || n} tema(s); ahora redacta en UNA oración el Asunto Central (Core Issue) que unifica todo el texto.`, lessonLink: { lessonId: 4, stepNum: '4.2', label: 'L4.2 Asunto Central' } });
      } else {
        items.push({ level: 'ok', message: `¡Muy bien! Tienes ${f} tema(s) clasificado(s) y el Asunto Central redactado.` });
      }
    } else if (stepNum === 4) {
      const n = countMarksForLens('commands');
      const f = countFindingsForLens('commands');
      const detectedImp = scan.hits.commands.filter(h => h.tagId === 'cmd_imp');
      if (n === 0 && f === 0 && detectedImp.length > 0) {
        items.push({ level: 'warn', message: `El motor detectó posibles mandatos/imperativos (${detectedImp.slice(0, 4).map(x => `«${x.word}» v.${x.verse}`).join(', ')}), pero aún no has marcado el Lente 4.`, lessonLink: { lessonId: 5, stepNum: '5.2', label: 'L5 Mandatos' } });
      } else if (n === 0 && f === 0) {
        items.push({ level: 'tip', message: 'No hay imperativos explícitos marcados. Revisa si hay Anclas («porque»), Fines («para que»), Medios («en quien / por medio de») o anótalos abajo.', lessonLink: { lessonId: 6, stepNum: '6.2', label: 'L6 Anclas y Fines' } });
      } else {
        items.push({ level: 'ok', message: `¡Muy bien! Tienes ${f || n} elemento(s) registrados en Mandatos+ (Mandato, Ancla, Fin, Medio o Manera).` });
      }
    } else if (stepNum === 5) {
      const f = countFindingsForLens('context');
      const hasAdj = !!(String(state.contextBefore || '').trim().length >= 8 || String(state.contextAfter || '').trim().length >= 8);
      if (f === 0 && !hasAdj && (!notes.context || notes.context.trim().length < 10)) {
        items.push({ level: 'warn', message: 'Resume brevemente el contexto anterior y posterior en los recuadros de Contexto y marca cómo se conecta el pasaje (⬅ antes, ➡ después, ↔ ambos, Ⓣ Cita A.T.).', lessonLink: { lessonId: 8, stepNum: '8.5', label: 'L8 Contexto' } });
      } else {
        items.push({ level: 'ok', message: `Contexto registrado (${f} conexión(es)${hasAdj ? ' + resúmenes adyacentes' : ''}).` });
      }
    } else if (stepNum === 6) {
      const n = countMarksForLens('transitions');
      const f = countFindingsForLens('transitions');
      if (n === 0 && f === 0 && scan.hits.transitions.length > 0) {
        items.push({ level: 'warn', message: `Hay ${scan.hits.transitions.filter(h => !h.isCont).length} marcadores de transición detectados. Márcalos o pulsa «🪄 Pre-marcar este Lente».`, lessonLink: { lessonId: 9, stepNum: '9.2', label: 'L9 Transiciones' } });
      } else {
        items.push({ level: 'ok', message: `¡Estructura visible! Tienes ${f || n} transición(es) registradas (sujeto, acción, idea, tiempo, lugar o giros).` });
      }
    } else if (stepNum === 7) {
      const n = countMarksForLens('theology');
      const f = countFindingsForLens('theology');
      if (n === 0 && f === 0 && (!notes.theology || notes.theology.trim().length < 10)) {
        items.push({ level: 'warn', message: 'Marca los temas doctrinales (Teología de Dios, Cristología, Pneumatología, Antropología, Soteriología, Eclesiología, Bibliología, Escatología) y anota cómo apuntan a Cristo.', lessonLink: { lessonId: 10, stepNum: '10.2', label: 'L10 Teología' } });
      } else {
        items.push({ level: 'ok', message: `¡Excelente cierre! Tienes ${f || n} hallazgo(s) teológico(s) registrados.` });
      }
    } else {
      const totalMarks = Object.keys(marks).length;
      items.push({
        level: (totalMarks >= 3 || findings.length >= 2) ? 'ok' : 'tip',
        message: `Resumen Integral: ${totalMarks} palabra(s) marcada(s), ${findings.length} hallazgo(s) clasificado(s) y ${questions.length} pregunta(s) de observación.`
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
      '1. Lente 1 (attention): Captadores de Atención (repeticiones, contrastes, símiles/metáforas, énfasis/inusual).',
      '2. Lente 2 (questions): Preguntas de Observación concretas ancladas al texto (¿Qué significa? ¿Por qué / Cómo? ¿Quién / Cuándo / Dónde?).',
      '3. Lente 3 (topics): Temas recurrentes y Asunto Central (Core Issue).',
      '4. Lente 4 (commands): Mandatos+ (cmd_imp = Mandato/Imperativo, cmd_anchor = Ancla/Fundamento, cmd_aim = Fin/Propósito, cmd_means = Medio/Instrumento, cmd_manner = Manera/Actitud).',
      '5. Lente 5 (context): Contexto circundante (Resumen anterior y posterior; conexiones hacia lo que viene antes ⬅, lo que viene después ➡, ambos ↔, Cita A.T. Ⓣ y Contexto histórico/geográfico).',
      '6. Lente 6 (transitions): Marcadores de transición y estructura (Cambio de Sujeto, Cambio de Acción/Hablante, Cambio de Idea/Tema, Cambio de Tiempo, Cambio de Lugar y Giros Retóricos/Conectores).',
      '7. Lente 7 (theology): Las 8 áreas teológicas (Teología de Dios, Cristología, Pneumatología, Antropología, Soteriología, Eclesiología, Bibliología y Escatología).',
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
