// Base Pedagógica Completa (Lecciones 1–10) y Motor Gramatical Heurístico 100% Offline
window.PHRASING_KNOWLEDGE = (function () {
  const PASSES = [
    {
      num: 0,
      id: 'setup',
      shortTitle: '0. Pasaje',
      title: 'Preparación del Pasaje y Modo de Estudio',
      goal: 'Ingresa uno o varios versículos bíblicos y elige cómo deseas trabajarlos: versículo a versículo o el pasaje completo, 100% Offline o con Tutor IA.',
      goldenRules: [
        'No sigas ciegamente los números de versículo: una oración puede cruzar de un versículo al siguiente (Lección 7.8).',
        'Usa preferiblemente una traducción formal/literal para que las frases reflejen de cerca la gramática original (Lección 1.2 y 3.4).'
      ],
      checklist: [
        'Pegar o elegir un pasaje bíblico (uno o varios versículos).',
        'Elegir modalidad: Guiado Offline, Co-piloto con Estudiante + IA, o Demostración Automática con IA.',
        'Elegir ritmo: Versículo a versículo o Pasaje completo.'
      ],
      lessonLinks: [
        { lessonId: 1, stepNum: '1.2', label: 'L1.2 La Gran Idea del Fraseo' },
        { lessonId: 1, stepNum: '1.8', label: 'L1.8 Cómo elegir la extensión' },
        { lessonId: 3, stepNum: '3.4', label: 'L3.4 ¿Qué versión bíblica usar?' },
        { lessonId: 7, stepNum: '7.8', label: 'L7.8 La Biblia no tiene versículos' }
      ]
    },
    {
      num: 1,
      id: 'divide',
      shortTitle: '1. Dividir',
      title: 'Primer Pase: Dividir y Clasificar (Divide)',
      goal: 'Divide el texto en unidades gramaticales (frases) sin alterar el orden de las palabras, extrae frases incrustadas y clasifica cada frase en uno de los 9 tipos.',
      goldenRules: [
        'Regla de Oro (L1.6): Mantén SIEMPRE juntos en la misma línea al Sujeto con su Verbo, y al Verbo con su Objeto Directo.',
        'Si otra frase aparece en medio de Sujeto–Verbo o Verbo–Objeto Directo, extráela debajo dejando puntos suspensivos (…) en la frase madre.',
        'Nunca reordenes las palabras del texto bíblico (a diferencia del diagramado tradicional).'
      ],
      checklist: [
        'Hacer clic entre dos palabras para dividir en una nueva línea donde inicia una frase.',
        'Usar «Extraer incrustada» si una frase interrumpe sujeto–verbo o verbo–objeto.',
        'Seleccionar cuál de los 9 Tipos de Frases corresponde a cada línea.'
      ],
      lessonLinks: [
        { lessonId: 1, stepNum: '1.5', label: 'L1.5 Los 9 Tipos de Frases' },
        { lessonId: 1, stepNum: '1.6', label: 'L1.6 Regla de Oro y Extracción' },
        { lessonId: 7, stepNum: '7.2', label: 'L7.2 Frases Verbales' },
        { lessonId: 9, stepNum: '9.2', label: 'L9.2 Frases No Verbales' }
      ]
    },
    {
      num: 2,
      id: 'indent',
      shortTitle: '2. Sangrar',
      title: 'Segundo Pase: Sangrar y Alinear (Indent)',
      goal: 'Coloca las frases principales en el margen izquierdo (nivel 0), alinea verticalmente las frases coordinadas/listas y sangra las frases subordinadas debajo de su frase ancla.',
      goldenRules: [
        'Toda frase principal (proposición independiente que puede sostenerse sola) va pegada al margen izquierdo (nivel 0).',
        'Toda frase subordinada se sangra a la derecha respecto de la frase ancla a la que modifica.',
        'Las frases Relativas (L2.3) y Genitivas (L2.4) SIEMPRE son subordinadas (nunca van en nivel 0): sángralas debajo del sustantivo al que modifican.',
        'En una Lista de elementos paralelos (L2.5), alinea verticalmente sus miembros al mismo nivel de sangría.'
      ],
      checklist: [
        'Dejar las proposiciones principales en el margen izquierdo (nivel 0).',
        'Sangrar (▶) cada frase subordinada debajo de su frase ancla.',
        'Alinear al mismo nivel las frases coordinadas y marcar miembros de lista (☰).'
      ],
      lessonLinks: [
        { lessonId: 2, stepNum: '2.2', label: 'L2.2 Principal, Ancla y Subordinada' },
        { lessonId: 2, stepNum: '2.3', label: 'L2.3 Sangrado de Relativas' },
        { lessonId: 2, stepNum: '2.4', label: 'L2.4 Sangrado de Genitivas' },
        { lessonId: 2, stepNum: '2.5', label: 'L2.5 Todo sobre Listas' }
      ]
    },
    {
      num: 3,
      id: 'arrows',
      shortTitle: '3. Flechas',
      title: 'Tercer Pase: Conectar con Flechas (Arrows)',
      goal: 'Traza flechas desde cada frase subordinada hacia su frase ancla (o hacia el sustantivo específico en frases Genitivas y Relativas).',
      goldenRules: [
        'Las frases principales (nivel 0) NO disparan flechas de subordinación.',
        'Regla de Listas (L2.5 / L3.2): En una lista subordinada, conecta con flecha al ancla SOLO el primer miembro (encabezado de la lista); NO traces flechas externas desde el 2.º o 3.er miembro.',
        'Dos frases únicas (L3.2): Las frases Genitivas y Relativas apuntan con flecha azul específicamente al sustantivo (núcleo o referente) que modifican.'
      ],
      checklist: [
        'Conectar cada frase subordinada con su frase ancla (arriba ↑ o abajo ↓).',
        'En Genitivas y Relativas, indicar el sustantivo núcleo/referente en la frase ancla.',
        'Verificar que los miembros 2.º+ de una lista estén marcados como lista (☰) sin flecha externa duplicada.'
      ],
      lessonLinks: [
        { lessonId: 3, stepNum: '3.2', label: 'L3.2 Conectando Frases con Flechas' },
        { lessonId: 2, stepNum: '2.5', label: 'L2.5 Regla de flechas en Listas' },
        { lessonId: 8, stepNum: '8.4', label: 'L8.4 Bloques Relativos' }
      ]
    },
    {
      num: 4,
      id: 'label',
      shortTitle: '4. Etiquetar',
      title: 'Cuarto Pase: Etiquetar Relaciones (Label — Partes 1 y 2)',
      goal: 'Etiqueta la relación lógica/gramatical de cada frase subordinada (Fase 4A: 27 Relaciones) y precisa el matiz de cada frase genitiva (Fase 4B: 19 Genitivos).',
      goldenRules: [
        'Fase 4A (Lección 4): Usa las 27 relaciones (Declaración Distinta, Reiteración, Declaración Contraria) para frases subordinadas verbales, preposicionales, aposicionales y sustantivales.',
        'Cada tipo de frase admite un grupo específico de relaciones probables (Lecciones 7, 8 y 9).',
        'Las frases Relativas simples ya cumplen su función modificando a su referente (no requieren una de las 27 etiquetas, salvo un Bloque Relativo, L8.4).',
        'Fase 4B (Lección 5): Toda frase Genitiva («de…» / «of…») se etiqueta con una de las 19 Relaciones de Genitivo.'
      ],
      checklist: [
        'En 4A: Asignar una de las 27 relaciones a cada frase subordinada (no genitiva ni relativa simple).',
        'En 4B: Asignar una de las 19 relaciones genitivas a cada frase Genitiva usando las pruebas diagnósticas.'
      ],
      lessonLinks: [
        { lessonId: 4, stepNum: '4.3', label: 'L4.3 Declaración Distinta (11)' },
        { lessonId: 4, stepNum: '4.4', label: 'L4.4 Reiteración (15)' },
        { lessonId: 4, stepNum: '4.5', label: 'L4.5 Declaración Contraria (1)' },
        { lessonId: 5, stepNum: '5.2', label: 'L5.2 Las 19 Relaciones de Genitivo' }
      ]
    },
    {
      num: 5,
      id: 'savor',
      shortTitle: '5. Saborear',
      title: 'Quinto Pase: Saborear y Bosquejar (Savor)',
      goal: 'Resume el flujo estructural de los puntos principales y aplica el pasaje a tu propia vida en Cabeza, Corazón y Manos.',
      goldenRules: [
        'Tus puntos principales pegados al margen izquierdo forman la columna vertebral del bosquejo del pasaje.',
        '«No desperdicies tu fraseo» (L10.7): el análisis gramatical existe para ver a Cristo con mayor claridad, amarlo con el corazón y obedecerlo con las manos.',
        'Escribe aplicaciones en primera persona para TU vida hoy antes de pensar en enseñar a otros (Esdras 7:10, L6.6).'
      ],
      checklist: [
        'Añadir encabezados de bosquejo a las secciones principales y redactar la Idea Central.',
        'Responder Cabeza (¿qué pensar/creer?), Corazón (¿qué sentir/adorar?) y Manos (¿qué obedecer/practicar?).',
        'Guardar en Mis Estudios o exportar/imprimir tu fraseo terminado.'
      ],
      lessonLinks: [
        { lessonId: 6, stepNum: '6.2', label: 'L6.2 Cabeza, Corazón y Manos' },
        { lessonId: 6, stepNum: '6.6', label: 'L6.6 Buscar, Obedecer y Enseñar' },
        { lessonId: 10, stepNum: '10.2', label: 'L10.2 Pensar y depender del Espíritu' },
        { lessonId: 10, stepNum: '10.7', label: 'L10.7 No desperdicies tu Fraseo' }
      ]
    }
  ];

  const PHRASE_TYPES = [
    {
      id: 'Unmarked',
      es: 'Sin marca (No marcada)',
      short: 'Sin marca',
      en: 'Unmarked',
      group: 'Verbal',
      color: '#334155',
      shortDesc: 'Cláusula con verbo conjugado que NO comienza con conjunción, pronombre relativo ni marcador subordinante.',
      spotEs: 'Sujeto + verbo principal sin palabra introductoria («Pablo escribe…», «Gracia y paz a vosotros», «Damos gracias a Dios»).',
      spotEn: 'Main clause without introductory conjunction/relative («We ought always…», «Grace to you»).',
      example: '«Damos siempre gracias a Dios» (2 Ts 1:3)',
      allowedRels: ['Ground', 'Result', 'Negative', 'Explanation', 'Content', 'Example', 'Answer'],
      lessonLink: { lessonId: 7, stepNum: '7.3', label: 'L7.3 Frases No Marcadas' }
    },
    {
      id: 'Conjunction',
      es: 'Conjunción',
      short: 'Conjunción',
      en: 'Conjunction',
      group: 'Verbal / Coordinada',
      color: '#1d4ed8',
      shortDesc: 'Frase o cláusula introducida por una conjunción coordinante o subordinante.',
      spotEs: 'Inicia con: porque, pues, ya que, para que, a fin de que, aunque, si, cuando, como, pero, mas, sino, por tanto, así que, y, o, ni.',
      spotEn: 'Starts with: for, because, since, so that, in order that, although, if, when, as, but, yet, therefore, and, or.',
      example: '«porque vuestra fe va creciendo» (2 Ts 1:3)',
      allowedRels: ['Ground', 'Result', 'Purpose', 'Condition', 'Temporal', 'Locative', 'Concessive', 'Comparison', 'Negative', 'Explanation', 'Content'],
      lessonLink: { lessonId: 7, stepNum: '7.4', label: 'L7.4 Frases de Conjunción' }
    },
    {
      id: 'Participle',
      es: 'Participio / Gerundio',
      short: 'Participio',
      en: 'Participle',
      group: 'Verbal',
      color: '#7c3aed',
      shortDesc: 'Frase encabezada por un verboide participio o gerundio adverbial que modifica a una acción verbal.',
      spotEs: 'En español suele traducirse con gerundio (-ando, -iendo, «habiendo oído…», «dando gracias…») o participio (-ado, -ido).',
      spotEn: 'Verbal ending in -ing or -ed used adverbially («giving thanks», «having heard», «being justified»).',
      example: '«dando gracias siempre por todo» (Ef 5:20)',
      allowedRels: ['Ground', 'Result', 'Manner', 'Means', 'Temporal', 'Concessive', 'Condition'],
      lessonLink: { lessonId: 8, stepNum: '8.2', label: 'L8.2 Frases de Participio' }
    },
    {
      id: 'Infinitive',
      es: 'Infinitivo',
      short: 'Infinitivo',
      en: 'Infinitive',
      group: 'Verbal',
      color: '#db2777',
      shortDesc: 'Frase verbal encabezada por un verbo en infinitivo (-ar, -er, -ir / «to + verbo»).',
      spotEs: 'Verbo terminado en -ar, -er, -ir (a menudo precedido por «a» o «para» con fuerza verbal: «para dar…», «dar gracias»).',
      spotEn: 'Starts with «to + verb» («to give thanks», «to make war», «not to be quickly shaken»).',
      example: '«dar gracias» / «to give thanks» (2 Ts 1:3)',
      allowedRels: ['Purpose', 'Content', 'Result', 'Temporal'],
      lessonLink: { lessonId: 8, stepNum: '8.3', label: 'L8.3 Frases de Infinitivo' }
    },
    {
      id: 'Relative',
      es: 'Relativa',
      short: 'Relativa',
      en: 'Relative',
      group: 'Verbal',
      color: '#16a34a',
      shortDesc: 'Cláusula introducida por un pronombre o adverbio relativo que describe a un sustantivo antecedente (referente).',
      spotEs: 'Inicia con «que» (cuando equivale a «el cual/la cual» tras un sustantivo), «quien/quienes», «el cual/los cuales», «cuyo», «donde».',
      spotEn: 'Starts with who, whom, whose, which, whoever, where, or «that» modifying a preceding noun.',
      example: '«las tribulaciones que soportáis» (2 Ts 1:4)',
      allowedRels: ['Relative-Modifier', 'Ground', 'Purpose', 'Result', 'Condition', 'Concessive'],
      lessonLink: { lessonId: 8, stepNum: '8.4', label: 'L8.4 Frases Relativas' }
    },
    {
      id: 'Prepositional',
      es: 'Preposicional',
      short: 'Preposicional',
      en: 'Prepositional',
      group: 'No verbal',
      color: '#0d9488',
      shortDesc: 'Frase que comienza con una preposición seguida de su objeto (sustantivo o pronombre), excepto «de/of» genitivo.',
      spotEs: 'Inicia con: en, a, hacia, para, por, con, sin, sobre, entre, desde, hasta, contra, ante, bajo, según, acerca de.',
      spotEn: 'Starts with: in, to, for, by, with, from, through, on, into, at, concerning, according to, about.',
      example: '«en todas vuestras persecuciones» (2 Ts 1:4)',
      allowedRels: ['Ground', 'Purpose', 'Advantage', 'Disadvantage', 'Temporal', 'Locative', 'Source', 'Destination', 'Separation', 'Manner', 'Means', 'Agency', 'Comparison', 'Standard', 'Substitution', 'Context', 'Distinction', 'Accompaniment', 'Reference'],
      lessonLink: { lessonId: 9, stepNum: '9.3', label: 'L9.3 Frases Preposicionales' }
    },
    {
      id: 'Appositional',
      es: 'Aposicional',
      short: 'Aposicional',
      en: 'Appositional',
      group: 'No verbal',
      color: '#ea580c',
      shortDesc: 'Sustantivo o grupo nominal adyacente a otro sustantivo que renombra o especifica a la misma persona o cosa.',
      spotEs: 'Renombra inmediatamente al sustantivo anterior («en Dios, nuestro Padre», «Pablo, siervo de Jesucristo»).',
      spotEn: 'Renames an adjacent noun («in God our Father», «before the Lord your God»).',
      example: '«nuestro Padre» (renombrando a «Dios», 2 Ts 1:1)',
      allowedRels: ['Explanation'],
      lessonLink: { lessonId: 9, stepNum: '9.4', label: 'L9.4 Frases Aposicionales' }
    },
    {
      id: 'Substantival',
      es: 'Sustantival',
      short: 'Sustantival',
      en: 'Substantival',
      group: 'Verbal como Sustantivo',
      color: '#ca8a04',
      shortDesc: 'Cláusula o cita directa con verbo que funciona completa como un sustantivo (sujeto u objeto directo de un verbo de habla/pensamiento).',
      spotEs: 'Cita directa tras «dijo: …» o cláusula con «que / qué» actuando como objeto directo («sabemos que…», «os enseñaré qué hacer»).',
      spotEn: 'Direct speech after «said, "..."» or «that / what» clause acting as subject or direct object.',
      example: '«os enseñaré a ambos qué hacer» (Éx 4:15)',
      allowedRels: ['Content'],
      lessonLink: { lessonId: 9, stepNum: '9.5', label: 'L9.5 Frases Sustantivales' }
    },
    {
      id: 'Genitive',
      es: 'Genitiva («de / del»)',
      short: 'Genitiva',
      en: 'Genitive',
      group: 'No verbal (Genitivo)',
      color: '#2563eb',
      shortDesc: 'Frase que comienza con «de / del» («of» o posesivo) y modifica a un sustantivo núcleo anterior. Usa las 19 etiquetas de Genitivo.',
      spotEs: 'Inicia con «de / del» modificando a un sustantivo («la iglesia de los tesalonicenses», «las iglesias de Dios»). Ojo: si «de» significa «desde/separación» tras un verbo («salió de…»), es Preposicional.',
      spotEn: 'Starts with «of» modifying a head noun («of the Thessalonians», «of God», «of every one»).',
      example: '«de los tesalonicenses» (modifica a «iglesia», 2 Ts 1:1)',
      allowedRels: [],
      lessonLink: { lessonId: 5, stepNum: '5.2', label: 'L5.2 Frases y Relaciones Genitivas' }
    }
  ];

  const RELATIONSHIPS_27 = [
    // Familia 1: Apoyo por Declaración Distinta (11)
    { id: 'Ground', es: 'Fundamento / Razón', en: 'Ground', family: 'distinta', familyEs: '1. Apoyo por Declaración Distinta', parent: null,
      summary: 'Da la razón, causa o base lógica por la cual la frase ancla es cierta o debe cumplirse.',
      keywordsEs: 'porque, pues, ya que, puesto que, por cuanto, por', keywordsEn: 'for, because, since, on account of',
      testQuestion: '¿Responde «¿por qué razón es cierto o se ordena el ancla?» (Causa → Ancla)?',
      lessonLink: { lessonId: 4, stepNum: '4.3', label: 'L4.3 Fundamento (Ground)' } },
    { id: 'Result', es: 'Resultado', en: 'Result', family: 'distinta', familyEs: '1. Apoyo por Declaración Distinta', parent: null,
      summary: 'Expresa la consecuencia o efecto efectivo producido por la frase ancla (sin énfasis en intención).',
      keywordsEs: 'de tal manera que, así que, por tanto, por eso, de modo que', keywordsEn: 'so that, therefore, consequently, as a result',
      testQuestion: '¿Muestra la consecuencia real de la frase ancla («Ancla, y como consecuencia ocurrió esto»)?',
      lessonLink: { lessonId: 4, stepNum: '4.3', label: 'L4.3 Resultado (Result)' } },
    { id: 'Purpose', es: 'Propósito', en: 'Purpose', family: 'distinta', familyEs: '1. Apoyo por Declaración Distinta', parent: null,
      summary: 'Expresa el objetivo o intención deliberada con que se realiza la acción de la frase ancla.',
      keywordsEs: 'para que, a fin de que, para + infinitivo', keywordsEn: 'in order that, so that, to + verb',
      testQuestion: '¿Responde «¿con qué intención o finalidad se hizo el ancla?» (diferencia clave con Resultado: intencionalidad)?',
      lessonLink: { lessonId: 4, stepNum: '4.3', label: 'L4.3 Propósito (Purpose)' } },
    { id: 'Advantage', es: 'Propósito: Ventaja / Beneficio', en: 'Advantage', family: 'distinta', familyEs: '1. Apoyo por Declaración Distinta', parent: 'Purpose',
      summary: 'Indica la persona o grupo en cuyo beneficio o favor ocurre la frase ancla.',
      keywordsEs: 'para, por, en favor de, para bien de', keywordsEn: 'for, for the sake of, on behalf of',
      testQuestion: '¿Indica quién recibe el provecho o beneficio de la acción del ancla?',
      lessonLink: { lessonId: 4, stepNum: '4.3', label: 'L4.3 Ventaja (Advantage)' } },
    { id: 'Disadvantage', es: 'Propósito: Desventaja / Detrimento', en: 'Disadvantage', family: 'distinta', familyEs: '1. Apoyo por Declaración Distinta', parent: 'Purpose',
      summary: 'Indica quién sufre perjuicio, juicio o detrimento en relación con la frase ancla.',
      keywordsEs: 'contra, para perdición de, en perjuicio de, para los que…', keywordsEn: 'against, to the detriment of, for (negatively)',
      testQuestion: '¿Indica para quién resulta en daño o perjuicio lo dicho en el ancla?',
      lessonLink: { lessonId: 4, stepNum: '4.3', label: 'L4.3 Desventaja (Disadvantage)' } },
    { id: 'Condition', es: 'Condición', en: 'Condition', family: 'distinta', familyEs: '1. Apoyo por Declaración Distinta', parent: null,
      summary: 'Establece el requisito («prótasis») que debe cumplirse para que ocurra la frase ancla («apódosis»).',
      keywordsEs: 'si, a menos que, con tal que', keywordsEn: 'if, unless, provided that',
      testQuestion: '¿Plantea un «Si ocurre X, entonces ocurre el ancla»?',
      lessonLink: { lessonId: 4, stepNum: '4.3', label: 'L4.3 Condición (Condition)' } },
    { id: 'Temporal', es: 'Temporal', en: 'Temporal', family: 'distinta', familyEs: '1. Apoyo por Declaración Distinta', parent: null,
      summary: 'Indica cuándo, durante cuánto tiempo o en qué secuencia temporal sucede la frase ancla.',
      keywordsEs: 'cuando, mientras, antes que, después de, hasta que, en aquel día, siempre', keywordsEn: 'when, while, before, after, until, at that time',
      testQuestion: '¿Responde «¿cuándo o durante qué tiempo ocurre el ancla?»?',
      lessonLink: { lessonId: 4, stepNum: '4.3', label: 'L4.3 Temporal' } },
    { id: 'Locative', es: 'Locativa (Ubicación)', en: 'Locative', family: 'distinta', familyEs: '1. Apoyo por Declaración Distinta', parent: null,
      summary: 'Indica el lugar físico o espacial donde ocurre o es verdad la frase ancla.',
      keywordsEs: 'en, sobre, junto a, delante de, entre', keywordsEn: 'in, on, at, above, before, among',
      testQuestion: '¿Responde «¿en qué lugar ocurre el ancla?» (sin movimiento de origen/destino)?',
      lessonLink: { lessonId: 4, stepNum: '4.3', label: 'L4.3 Locativa' } },
    { id: 'Source', es: 'Locativa: Fuente / Origen', en: 'Source', family: 'distinta', familyEs: '1. Apoyo por Declaración Distinta', parent: 'Locative',
      summary: 'Indica el punto de origen o procedencia del cual emana o deriva la frase ancla.',
      keywordsEs: 'de, desde, procedente de', keywordsEn: 'from, out of',
      testQuestion: '¿Indica de dónde proviene o se origina lo expresado en el ancla (ej. «paz de Dios»)?',
      lessonLink: { lessonId: 4, stepNum: '4.3', label: 'L4.3 Fuente (Source)' } },
    { id: 'Destination', es: 'Locativa: Destino', en: 'Destination', family: 'distinta', familyEs: '1. Apoyo por Declaración Distinta', parent: 'Locative',
      summary: 'Indica el punto final, receptor o meta hacia donde se dirige la acción de la frase ancla.',
      keywordsEs: 'a, hacia, hasta, para', keywordsEn: 'to, toward, into, unto',
      testQuestion: '¿Indica hacia quién o hacia dónde llega la acción o dirección del ancla?',
      lessonLink: { lessonId: 4, stepNum: '4.3', label: 'L4.3 Destino (Destination)' } },
    { id: 'Separation', es: 'Locativa: Separación', en: 'Separation', family: 'distinta', familyEs: '1. Apoyo por Declaración Distinta', parent: 'Locative',
      summary: 'Indica aquello de lo cual el sujeto o acción del ancla se aleja, limpia o libra.',
      keywordsEs: 'de, lejos de, fuera de', keywordsEn: 'from, away from, out from',
      testQuestion: '¿Expresa distanciamiento, liberación o separación respecto de algo?',
      lessonLink: { lessonId: 4, stepNum: '4.3', label: 'L4.3 Separación (Separation)' } },

    // Familia 2: Apoyo por Reiteración (15)
    { id: 'Manner', es: 'Manera / Modo', en: 'Manner', family: 'reiteracion', familyEs: '2. Apoyo por Reiteración', parent: null,
      summary: 'Describe el modo o actitud con que se realiza la acción de la frase ancla (sin ser instrumento ni agente).',
      keywordsEs: 'con, en, de esta manera, así', keywordsEn: 'with, in, in this way, humbly',
      testQuestion: '¿Responde «¿de qué manera o con qué actitud se realizó el ancla?» (ej. «con gozo»)?',
      lessonLink: { lessonId: 4, stepNum: '4.4', label: 'L4.4 Manera (Manner)' } },
    { id: 'Means', es: 'Manera: Medio (Instrumento)', en: 'Means', family: 'reiteracion', familyEs: '2. Apoyo por Reiteración', parent: 'Manner',
      summary: 'Indica el instrumento o medio IMPERSONAL mediante el cual se ejecuta la acción del ancla.',
      keywordsEs: 'por medio de, mediante, con, por, en', keywordsEn: 'by, by means of, through, with',
      testQuestion: '¿Es un instrumento o medio NO personal usado para lograr la acción (ej. «por la fe», «con una palabra»)?',
      lessonLink: { lessonId: 4, stepNum: '4.4', label: 'L4.4 Medio (Means)' } },
    { id: 'Agency', es: 'Manera: Agencia (Agente personal)', en: 'Agency', family: 'reiteracion', familyEs: '2. Apoyo por Reiteración', parent: 'Manner',
      summary: 'Indica la PERSONA o agente personal que ejecuta la acción de la frase ancla.',
      keywordsEs: 'por, por medio de, de parte de', keywordsEn: 'by, through (a person)',
      testQuestion: '¿Es un agente PERSONAL (Dios, Cristo, el Espíritu, un profeta, Satanás) quien ejecuta la acción?',
      lessonLink: { lessonId: 4, stepNum: '4.4', label: 'L4.4 Agencia (Agency)' } },
    { id: 'Comparison', es: 'Comparación', en: 'Comparison', family: 'reiteracion', familyEs: '2. Apoyo por Reiteración', parent: null,
      summary: 'Aclara la frase ancla mostrando a qué se parece o estableciendo una semejanza.',
      keywordsEs: 'como, así como, de la misma manera que, más que', keywordsEn: 'as, just as, like, so also, more than',
      testQuestion: '¿Ilustra la acción comparándola con otra cosa («así como X, también Y»)?',
      lessonLink: { lessonId: 4, stepNum: '4.4', label: 'L4.4 Comparación (Comparison)' } },
    { id: 'Standard', es: 'Comparación: Estándar / Norma', en: 'Standard', family: 'reiteracion', familyEs: '2. Apoyo por Reiteración', parent: 'Comparison',
      summary: 'Indica la norma, medida o criterio de referencia con el cual concuerda la frase ancla.',
      keywordsEs: 'conforme a, según, como es digno', keywordsEn: 'according to, in accordance with, as is right',
      testQuestion: '¿Expresa la norma o estándar con que concuerda el ancla («conforme a su palabra»)?',
      lessonLink: { lessonId: 4, stepNum: '4.4', label: 'L4.4 Estándar (Standard)' } },
    { id: 'Negative', es: 'Negativa (Contraste Negativo-Positivo)', en: 'Negative', family: 'reiteracion', familyEs: '2. Apoyo por Reiteración', parent: null,
      summary: 'Refuerza la frase ancla por contraste o negando lo opuesto (nota: la afirmación positiva suele ser el ancla).',
      keywordsEs: 'no…, pero, mas, sino, antes bien, mientras que', keywordsEn: 'not…, but, rather, instead, whereas',
      testQuestion: '¿Contrasta o niega el opuesto para resaltar el lado positivo del ancla?',
      lessonLink: { lessonId: 4, stepNum: '4.4', label: 'L4.4 Negativa (Negative)' } },
    { id: 'Substitution', es: 'Negativa: Sustitución', en: 'Substitution', family: 'reiteracion', familyEs: '2. Apoyo por Reiteración', parent: 'Negative',
      summary: 'Indica en lugar de quién o a cambio de qué ocurre la acción de la frase ancla.',
      keywordsEs: 'en lugar de, por (sustitutivo), a cambio de', keywordsEn: 'in place of, instead of, for (substitutionary)',
      testQuestion: '¿Algo o alguien toma el lugar de otro («Cristo murió en lugar de nosotros»)?',
      lessonLink: { lessonId: 4, stepNum: '4.4', label: 'L4.4 Sustitución (Substitution)' } },
    { id: 'Explanation', es: 'Explicación', en: 'Explanation', family: 'reiteracion', familyEs: '2. Apoyo por Reiteración', parent: null,
      summary: 'Aclara, define o despliega el significado de la frase o sustantivo ancla (típica en aposiciones).',
      keywordsEs: 'es decir, a saber, esto es, incluso', keywordsEn: 'namely, that is, even',
      testQuestion: '¿Aclara o renombra qué significa exactamente el ancla?',
      lessonLink: { lessonId: 4, stepNum: '4.4', label: 'L4.4 Explicación (Explanation)' } },
    { id: 'Content', es: 'Explicación: Contenido', en: 'Content', family: 'reiteracion', familyEs: '2. Apoyo por Reiteración', parent: 'Explanation',
      summary: 'Actúa como el contenido directo (sujeto u objeto) de un verbo de decir, pensar, pedir, mandar, saber u orar.',
      keywordsEs: 'que…, qué…, cita directa («…»), infinitivo tras verbo modal', keywordsEn: 'that…, direct speech, infinitive object («ought to give thanks»)',
      testQuestion: '¿Responde «¿QUÉ dijo / pidió / mandó / sabe / debe hacer el verbo del ancla?»?',
      lessonLink: { lessonId: 4, stepNum: '4.4', label: 'L4.4 Contenido (Content)' } },
    { id: 'Context', es: 'Explicación: Contexto / Esfera', en: 'Context', family: 'reiteracion', familyEs: '2. Apoyo por Reiteración', parent: 'Explanation',
      summary: 'Indica la esfera espiritual, conceptual o relacional (no física) en la que es verdad el ancla.',
      keywordsEs: 'en (Cristo / el Señor / fe / amor)', keywordsEn: 'in (Christ / the Lord / spirit / mind)',
      testQuestion: '¿Indica la esfera o ámbito conceptual/espiritual («en Dios nuestro Padre», «en vuestra mente»)?',
      lessonLink: { lessonId: 4, stepNum: '4.4', label: 'L4.4 Contexto / Esfera (Context)' } },
    { id: 'Distinction', es: 'Explicación: Distinción', en: 'Distinction', family: 'reiteracion', familyEs: '2. Apoyo por Reiteración', parent: 'Explanation',
      summary: 'Aclara la frase ancla distinguiéndola o exceptuándola de otra cosa.',
      keywordsEs: 'aparte de, además de, fuera de, excepto', keywordsEn: 'besides, apart from, other than, except',
      testQuestion: '¿Delimita el ancla distinguiéndola de otros elementos («aparte de esto»)?',
      lessonLink: { lessonId: 4, stepNum: '4.4', label: 'L4.4 Distinción (Distinction)' } },
    { id: 'Example', es: 'Explicación: Ejemplo', en: 'Example', family: 'reiteracion', familyEs: '2. Apoyo por Reiteración', parent: 'Explanation',
      summary: 'Ofrece un caso particular o ilustración concreta de la afirmación general del ancla.',
      keywordsEs: 'por ejemplo, especialmente, tales como', keywordsEn: 'for example, especially, such as',
      testQuestion: '¿Presenta un caso específico que ejemplifica la verdad general del ancla?',
      lessonLink: { lessonId: 4, stepNum: '4.4', label: 'L4.4 Ejemplo (Example)' } },
    { id: 'Accompaniment', es: 'Explicación: Acompañamiento', en: 'Accompaniment', family: 'reiteracion', familyEs: '2. Apoyo por Reiteración', parent: 'Explanation',
      summary: 'Indica quién o qué acompaña o está incluido junto con el participante de la frase ancla.',
      keywordsEs: 'con, junto con, en compañía de', keywordsEn: 'with, along with, together with',
      testQuestion: '¿Responde «¿en compañía de quién o junto con qué ocurre el ancla?»?',
      lessonLink: { lessonId: 4, stepNum: '4.4', label: 'L4.4 Acompañamiento (Accompaniment)' } },
    { id: 'Reference', es: 'Explicación: Referencia', en: 'Reference', family: 'reiteracion', familyEs: '2. Apoyo por Reiteración', parent: 'Explanation',
      summary: 'Indica el tema o asunto con respecto al cual se afirma la frase ancla.',
      keywordsEs: 'en cuanto a, acerca de, respecto a, tocante a, por', keywordsEn: 'concerning, about, with respect to, regarding',
      testQuestion: '¿Introduce el tema o asunto («con respecto a X…»)?',
      lessonLink: { lessonId: 4, stepNum: '4.4', label: 'L4.4 Referencia (Reference)' } },
    { id: 'Answer', es: 'Respuesta', en: 'Answer', family: 'reiteracion', familyEs: '2. Apoyo por Reiteración', parent: null,
      summary: 'Proporciona la contestación directa a una pregunta formulada en la frase ancla.',
      keywordsEs: '(respuesta a una pregunta previa)', keywordsEn: '(direct reply to a question)',
      testQuestion: '¿La frase ancla hace una pregunta y esta frase le da respuesta?',
      lessonLink: { lessonId: 4, stepNum: '4.4', label: 'L4.4 Respuesta (Answer)' } },

    // Familia 3: Apoyo por Declaración Contraria (1)
    { id: 'Concessive', es: 'Concesiva', en: 'Concessive', family: 'contraria', familyEs: '3. Apoyo por Declaración Contraria', parent: null,
      summary: 'Reconoce un hecho real u obstáculo aparentemente contrario, a pesar del cual la frase ancla sigue siendo verdad.',
      keywordsEs: 'aunque, aun cuando, a pesar de que, si bien', keywordsEn: 'although, though, even though, despite, yet',
      testQuestion: '¿Puedes parafrasear «A pesar de que [esta frase], aun así [frase ancla]»?',
      lessonLink: { lessonId: 4, stepNum: '4.5', label: 'L4.5 Concesiva (Concessive)' } }
  ];

  const GENITIVES_19 = [
    // ── MÁS COMUNES EN BIBLEARC (8) ──
    { id: 'Attributed', group: 'common', cleanEs: 'Atribuido', es: 'Atribuido (Attributed)', en: 'Attributed',
      summary: 'El sustantivo en la frase ancla especifica un atributo o cualidad del genitivo (inverso del atributivo).',
      diagnosticTest: 'Convierte el sustantivo núcleo en adjetivo del genitivo: «las riquezas de su gloria» → «su rica gloria».',
      biblearcEx: { pre: 'La autenticidad ', hi: 'de vuestra fe', post: '…', ref: '1 Pe 1:7' },
      example: '«La autenticidad de vuestra fe…» (1 Pe 1:7) / «novedad de vida» (Ro 6:4)',
      lessonLink: { lessonId: 5, stepNum: '5.2', label: 'L5.2 Genitivo Atribuido' } },
    { id: 'Attributive', group: 'common', cleanEs: 'Atributivo', es: 'Atributivo (Attributive)', en: 'Attributive',
      summary: 'El genitivo especifica un atributo o cualidad del sustantivo en la frase ancla (funciona como adjetivo sobre el núcleo).',
      diagnosticTest: 'Convierte el genitivo en un adjetivo que califique al núcleo: «el cuerpo del pecado» → «el cuerpo pecaminoso».',
      biblearcEx: { pre: 'Para que el cuerpo ', hi: 'del pecado', post: '…', ref: 'Ro 6:6' },
      example: '«Para que el cuerpo del pecado…» (Ro 6:6) / «ángeles de su poder» (2 Ts 1:7)',
      lessonLink: { lessonId: 5, stepNum: '5.2', label: 'L5.2 Genitivo Atributivo' } },
    { id: 'Epexegetical', group: 'common', cleanEs: 'Epexegético', es: 'Epexegético (Epexegetical)', en: 'Epexegetical',
      summary: 'El sustantivo en la frase ancla se refiere a la misma realidad o cosa que el genitivo (aposición en genitivo).',
      diagnosticTest: 'Inserta «es decir / que consiste en»: «la señal de la circuncisión» → «la señal que consiste en la circuncisión».',
      biblearcEx: { pre: 'Recibió la señal ', hi: 'de la circuncisión', post: '.', ref: 'Ro 4:11' },
      example: '«Recibió la señal de la circuncisión» (Ro 4:11) / «el don del Espíritu Santo»',
      lessonLink: { lessonId: 5, stepNum: '5.2', label: 'L5.2 Genitivo Epexegético' } },
    { id: 'Objective', group: 'common', cleanEs: 'Objetivo', es: 'Objetivo (Objective)', en: 'Objective',
      summary: 'El genitivo funciona como el objeto directo de la idea verbal implícita en el sustantivo de la frase ancla.',
      diagnosticTest: 'Convierte el núcleo en verbo y pon el genitivo como objeto: «ejemplo de buenas obras» → «ejemplificar buenas obras».',
      biblearcEx: { pre: 'Presentándote en todo como ejemplo ', hi: 'de buenas obras', post: '…', ref: 'Tit 2:7' },
      example: '«Ejemplo de buenas obras…» (Tit 2:7) / «el temor del Señor» → «temer al Señor»',
      lessonLink: { lessonId: 5, stepNum: '5.2', label: 'L5.2 Genitivo Objetivo' } },
    { id: 'Possessive', group: 'common', cleanEs: 'Posesivo', es: 'Posesivo (Possessive)', en: 'Possessive',
      summary: 'El sustantivo en la frase ancla es una posesión o pertenencia del genitivo.',
      diagnosticTest: 'Inserta «que pertenece a»: «la casa de María» → «la casa que pertenece a María».',
      biblearcEx: { pre: 'Fue a la casa ', hi: 'de María', post: '…', ref: 'Hch 12:12' },
      example: '«Fue a la casa de María» (Hch 12:12) / «las iglesias de Dios»',
      lessonLink: { lessonId: 5, stepNum: '5.2', label: 'L5.2 Genitivo Posesivo' } },
    { id: 'Relationship', group: 'common', cleanEs: 'Relación', es: 'Relación (Relationship)', en: 'Relationship',
      summary: 'El sustantivo en la frase ancla describe el vínculo y el genitivo indica la persona con quien está relacionado.',
      diagnosticTest: 'Expresa parentesco o relación interpersonal («marido de…», «hijo de…», «madre de…», «siervo de…»).',
      biblearcEx: { pre: 'José, el marido ', hi: 'de María', post: '…', ref: 'Mt 1:16' },
      example: '«José, el marido de María…» (Mt 1:16) / «Santiago hijo de Zebedeo»',
      lessonLink: { lessonId: 5, stepNum: '5.2', label: 'L5.2 Genitivo de Relación' } },
    { id: 'Source', group: 'common', cleanEs: 'Fuente', es: 'Fuente / Origen (Source)', en: 'Source',
      summary: 'El genitivo especifica el origen o procedencia del sustantivo en la frase ancla.',
      diagnosticTest: 'Inserta «procedente de / originario de»: «Jesús de Nazaret» → «Jesús procedente de Nazaret».',
      biblearcEx: { pre: 'Dios ungió a Jesús ', hi: 'de Nazaret', post: '…', ref: 'Hch 10:38' },
      example: '«Dios ungió a Jesús de Nazaret…» (Hch 10:38) / «justicia que proviene de la fe»',
      lessonLink: { lessonId: 5, stepNum: '5.2', label: 'L5.2 Genitivo de Fuente' } },
    { id: 'Subjective', group: 'common', cleanEs: 'Subjetivo', es: 'Subjetivo (Subjective)', en: 'Subjective',
      summary: 'El genitivo funciona como el sujeto que realiza la idea verbal implícita en el sustantivo de la frase ancla.',
      diagnosticTest: 'Convierte el núcleo en verbo y pon el genitivo como sujeto: «la manifestación de la gloria» → «la gloria se manifiesta».',
      biblearcEx: { pre: 'La manifestación ', hi: 'de la gloria', post: '…', ref: 'Tit 2:13' },
      example: '«La manifestación de la gloria…» (Tit 2:13) / «la venida de nuestro Señor»',
      lessonLink: { lessonId: 5, stepNum: '5.2', label: 'L5.2 Genitivo Subjetivo' } },

    // ── MENOS COMUNES EN BIBLEARC (11) ──
    { id: 'Contents', group: 'less', cleanEs: 'Contenido', es: 'Contenido (Contents)', en: 'Contents',
      summary: 'El genitivo especifica el contenido del sustantivo en la frase ancla.',
      diagnosticTest: 'Inserta «lleno de / que contiene»: «un vaso de agua fría» → «un vaso que contiene agua fría».',
      biblearcEx: { pre: 'Siquiera un vaso ', hi: 'de agua fría', post: '…', ref: 'Mt 10:42' },
      example: '«Siquiera un vaso de agua fría…» (Mt 10:42) / «copa de ira»',
      lessonLink: { lessonId: 5, stepNum: '5.2', label: 'L5.2 Genitivo de Contenido' } },
    { id: 'Descriptive', group: 'less', cleanEs: 'Descriptivo', es: 'Descriptivo (Descriptive)', en: 'Descriptive',
      summary: 'El sustantivo en la frase ancla es caracterizado de manera general por el genitivo.',
      diagnosticTest: 'Inserta «caracterizado por» (úsalo cuando una categoría más específica como Atributivo no aplique).',
      biblearcEx: { pre: 'Predicando el bautismo ', hi: 'de arrepentimiento', post: '…', ref: 'Mr 1:4' },
      example: '«Predicando el bautismo de arrepentimiento…» (Mr 1:4)',
      lessonLink: { lessonId: 5, stepNum: '5.2', label: 'L5.2 Genitivo Descriptivo' } },
    { id: 'Destination', group: 'less', cleanEs: 'Destino', es: 'Destino (Destination)', en: 'Destination',
      summary: 'El genitivo especifica el punto final o destino al cual llega el sustantivo de la frase ancla.',
      diagnosticTest: 'Inserta «destinado a / que conduce hacia»: «hijos de ira» → «hijos destinados a la ira».',
      biblearcEx: { pre: 'Éramos por naturaleza hijos ', hi: 'de ira', post: '…', ref: 'Ef 2:3' },
      example: '«Éramos por naturaleza hijos de ira…» (Ef 2:3) / «camino de salvación»',
      lessonLink: { lessonId: 5, stepNum: '5.2', label: 'L5.2 Genitivo de Destino' } },
    { id: 'Material', group: 'less', cleanEs: 'Material', es: 'Material (Material)', en: 'Material',
      summary: 'El genitivo especifica el material o sustancia del cual está hecho el sustantivo en la frase ancla.',
      diagnosticTest: 'Inserta «hecho de»: «un remiendo de paño nuevo» → «un remiendo hecho de paño nuevo».',
      biblearcEx: { pre: 'Un remiendo ', hi: 'de paño nuevo', post: '…', ref: 'Mt 9:16' },
      example: '«Un remiendo de paño nuevo…» (Mt 9:16) / «corona de espinas»',
      lessonLink: { lessonId: 5, stepNum: '5.2', label: 'L5.2 Genitivo de Material' } },
    { id: 'Partitive', group: 'less', cleanEs: 'Partitivo', es: 'Partitivo (Partitive)', en: 'Partitive',
      summary: 'El sustantivo en la frase ancla es una parte del todo descrito en el genitivo.',
      diagnosticTest: 'Inserta «que es parte de / de entre»: «el pasaje de la Escritura» → «el pasaje que es parte de la Escritura».',
      biblearcEx: { pre: 'El pasaje ', hi: 'de la Escritura', post: ' que leía…', ref: 'Hch 8:32' },
      example: '«El pasaje de la Escritura…» (Hch 8:32) / «cada uno de vosotros» (2 Ts 1:3)',
      lessonLink: { lessonId: 5, stepNum: '5.2', label: 'L5.2 Genitivo Partitivo' } },
    { id: 'Plenary', group: 'less', cleanEs: 'Plenario', es: 'Plenario (Plenary)', en: 'Plenary',
      summary: 'El genitivo funciona simultáneamente como sujeto y como objeto de la idea verbal implícita en el sustantivo de la frase ancla.',
      diagnosticTest: 'Ambos sentidos (sujeto y objeto) son intencionados y verdaderos a la vez en el contexto.',
      biblearcEx: { pre: 'El amor ', hi: 'de Cristo', post: ' nos apremia…', ref: '2 Co 5:14' },
      example: '«El amor de Cristo nos apremia…» (2 Co 5:14) / «la revelación de Jesucristo» (Ap 1:1)',
      lessonLink: { lessonId: 5, stepNum: '5.2', label: 'L5.2 Genitivo Plenario' } },
    { id: 'Producer', group: 'less', cleanEs: 'Productor', es: 'Productor (Producer)', en: 'Producer',
      summary: 'El sustantivo en la frase ancla es producido por el genitivo.',
      diagnosticTest: 'Inserta «producido por»: «la unidad del Espíritu» → «la unidad producida por el Espíritu».',
      biblearcEx: { pre: 'La unidad ', hi: 'del Espíritu', post: '…', ref: 'Ef 4:3' },
      example: '«La unidad del Espíritu…» (Ef 4:3) / «el fruto del Espíritu»',
      lessonLink: { lessonId: 5, stepNum: '5.2', label: 'L5.2 Genitivo Productor' } },
    { id: 'Product', group: 'less', cleanEs: 'Producto', es: 'Producto (Product)', en: 'Product',
      summary: 'El sustantivo en la frase ancla produce al genitivo.',
      diagnosticTest: 'Inserta «que produce»: «el Dios de paz» → «el Dios que produce paz».',
      biblearcEx: { pre: 'El Dios ', hi: 'de paz', post: ' sea con todos vosotros…', ref: 'Ro 15:33' },
      example: '«El Dios de paz…» (Ro 15:33) / «el Dios de esperanza» (Ro 15:13)',
      lessonLink: { lessonId: 5, stepNum: '5.2', label: 'L5.2 Genitivo de Producto' } },
    { id: 'Reference', group: 'less', cleanEs: 'Referencia', es: 'Referencia (Reference)', en: 'Reference',
      summary: 'El genitivo indica aquello con respecto a lo cual está en conexión la frase ancla.',
      diagnosticTest: 'Inserta «con respecto a / acerca de»: «cosas gloriosas se dicen de ti» → «acerca de ti».',
      biblearcEx: { pre: 'Cosas gloriosas se han dicho ', hi: 'de ti', post: '…', ref: 'Sal 87:3 / Ef 2:3' },
      example: '«Cosas gloriosas se han dicho de ti…» / «enfermo del cuerpo»',
      lessonLink: { lessonId: 5, stepNum: '5.2', label: 'L5.2 Genitivo de Referencia' } },
    { id: 'Separation', group: 'less', cleanEs: 'Separación', es: 'Separación (Separation)', en: 'Separation',
      summary: 'El genitivo es aquello de lo cual se separa o queda libre un verbo o sustantivo en la frase ancla.',
      diagnosticTest: 'Inserta «separado de / libre de»: «sana de su aflicción» → «libre/separada de su aflicción».',
      biblearcEx: { pre: 'Quedó sana ', hi: 'de su aflicción', post: '.', ref: 'Mr 5:29' },
      example: '«Quedó sana de su aflicción» (Mr 5:29) / «libertad de la corrupción»',
      lessonLink: { lessonId: 5, stepNum: '5.2', label: 'L5.2 Genitivo de Separación' } },
    { id: 'Subordination', group: 'less', cleanEs: 'Subordinación', es: 'Subordinación (Subordination)', en: 'Subordination',
      summary: 'El sustantivo de la frase ancla tiene dominio, gobierno o autoridad sobre el genitivo.',
      diagnosticTest: 'Inserta «sobre»: «rey de Sodoma» → «rey que gobierna sobre Sodoma».',
      biblearcEx: { pre: 'Hicieron guerra contra Bera, rey ', hi: 'de Sodoma', post: '…', ref: 'Gn 14:2' },
      example: '«Bera, rey de Sodoma…» (Gn 14:2) / «Rey de reyes y Señor de señores»',
      lessonLink: { lessonId: 5, stepNum: '5.2', label: 'L5.2 Genitivo de Subordinación' } }
  ];

  // Pasajes modelo con soluciones de referencia incluidas para demostración 100% offline
  const SAMPLE_PASSAGES = [
    {
      id: 'jn316_es',
      title: 'Juan 3:16 (RVR1960 — Ejemplo clásico L1.6)',
      ref: 'Juan 3:16',
      lang: 'es',
      rawText: '16 Porque de tal manera amó Dios al mundo, que ha dado a su Hijo unigénito, para que todo aquel que en él cree, no se pierda, mas tenga vida eterna.',
      workedSolution: {
        lines: [
          { id: 's1', verse: '16', text: 'Porque de tal manera amó Dios al mundo,', type: 'Conjunction', indent: 0, isExtracted: false, isList: false, anchorId: null, targetWord: '', rel: '', genRel: '', outline: 'I. El amor incomparable de Dios al dar a su Hijo', note: 'Frase principal del versículo (aunque inicia con «Porque» conectándose al contexto previo, en el alcance de Jn 3:16 funge como ancla principal en margen izquierdo).' },
          { id: 's2', verse: '16', text: 'que ha dado a su Hijo unigénito,', type: 'Conjunction', indent: 1, isExtracted: false, isList: false, anchorId: 's1', targetWord: '', rel: 'Result', genRel: '', outline: '', note: 'Correlativa con «de tal manera… que»: expresa la consecuencia real y asombrosa del amor de Dios (Resultado).' },
          { id: 's3', verse: '16', text: 'para que todo aquel … no se pierda,', type: 'Conjunction', indent: 2, isExtracted: false, isList: false, anchorId: 's2', targetWord: '', rel: 'Purpose', genRel: '', outline: '', note: '«para que» expresa la intención salvadora por la cual Dios dio a su Hijo (Propósito). Nota que mantenemos juntos el sujeto «todo aquel» y su verbo «no se pierda» (Regla de Oro L1.6).' },
          { id: 's4', verse: '16', text: 'que … cree,', type: 'Relative', indent: 3, isExtracted: true, isList: false, anchorId: 's3', targetWord: 'aquel', rel: '', genRel: '', outline: '', note: 'Frase Relativa extraída de en medio del sujeto y el verbo: modifica al pronombre referente «aquel» con flecha azul.' },
          { id: 's5', verse: '16', text: 'en él', type: 'Prepositional', indent: 4, isExtracted: true, isList: false, anchorId: 's4', targetWord: '', rel: 'Context', genRel: '', outline: '', note: 'Frase Preposicional extraída que indica el objeto/esfera de la fe («cree en él»).' },
          { id: 's6', verse: '16', text: 'mas tenga vida eterna.', type: 'Conjunction', indent: 2, isExtracted: false, isList: false, anchorId: 's2', targetWord: '', rel: 'Purpose', genRel: '', outline: '', note: 'Segundo propósito contrastante paralelo a «no se pierda» (o par Negativo-Positivo donde la vida eterna culmina el propósito del don del Hijo).' }
        ],
        savor: {
          mainIdea: 'Dios amó al mundo de tal modo que entregó a su Hijo unigénito con el propósito de que todo creyente sea librado de la perdición y reciba vida eterna.',
          head: 'La salvación nace íntegramente de la iniciativa amorosa de Dios Padre y se recibe únicamente por medio de la fe en su Hijo unigénito.',
          heart: 'Asombro y gratitud profunda al ver la magnitud («de tal manera») del costo que el Padre asumió para librarme de perecer.',
          hands: 'Descansar hoy con confianza en Cristo y compartir con claridad este evangelio con alguien que aún no conoce la vida eterna.'
        }
      }
    },
    {
      id: '2ti27_es',
      title: '2 Timoteo 2:7 (LBLA — Lema de L10.2)',
      ref: '2 Timoteo 2:7',
      lang: 'es',
      rawText: '7 Considera lo que digo, pues el Señor te dará entendimiento en todo.',
      workedSolution: {
        lines: [
          { id: 't1', verse: '7', text: 'Considera', type: 'Unmarked', indent: 0, isExtracted: false, isList: false, anchorId: null, targetWord: '', rel: '', genRel: '', outline: 'Mandato apostólico a reflexionar diligentemente', note: 'Imperativo principal sin marca en el margen izquierdo.' },
          { id: 't2', verse: '7', text: 'lo que digo,', type: 'Substantival', indent: 1, isExtracted: false, isList: false, anchorId: 't1', targetWord: '', rel: 'Content', genRel: '', outline: '', note: 'Cláusula sustantival que funciona como objeto directo de «Considera» (¿qué debes considerar? Contenido).' },
          { id: 't3', verse: '7', text: 'pues el Señor te dará entendimiento', type: 'Conjunction', indent: 1, isExtracted: false, isList: false, anchorId: 't1', targetWord: '', rel: 'Ground', genRel: '', outline: '', note: '«pues» introduce el Fundamento (Ground) que motiva nuestro esfuerzo mental: ¡Dios mismo concede el entendimiento!' },
          { id: 't4', verse: '7', text: 'en todo.', type: 'Prepositional', indent: 2, isExtracted: false, isList: false, anchorId: 't3', targetWord: '', rel: 'Reference', genRel: '', outline: '', note: 'Frase preposicional que indica el alcance/referencia del entendimiento que da el Señor.' }
        ],
        savor: {
          mainIdea: 'Debemos esforzar nuestra mente en meditar la Palabra apostólica precisamente porque el Señor promete darnos entendimiento.',
          head: 'Pensar rigurosamente en la gramática bíblica y depender sobrenaturalmente del Señor no compiten: la gracia iluminadora de Dios es el fundamento de nuestro estudio.',
          heart: 'Humildad dependiente y ánimo renovado cuando un pasaje parece difícil.',
          hands: 'Pausar en oración antes y durante cada sesión de fraseo pidiendo luz al Espíritu Santo.'
        }
      }
    },
    {
      id: '2ts1_es',
      title: '2 Tesalonicenses 1:1–4 (RVR1960 — Tarea 1 en Español)',
      ref: '2 Tesalonicenses 1:1–4',
      lang: 'es',
      rawText: '1 Pablo, Silvano y Timoteo, a la iglesia de los tesalonicenses en Dios nuestro Padre y en el Señor Jesucristo:\n2 Gracia y paz a vosotros, de Dios nuestro Padre y del Señor Jesucristo.\n3 Debemos siempre dar gracias a Dios por vosotros, hermanos, como es digno, por cuanto vuestra fe va creciendo, y el amor de todos y cada uno de vosotros abunda para con los demás;\n4 tanto, que nosotros mismos nos gloriamos de vosotros en las iglesias de Dios, por vuestra paciencia y fe en todas vuestras persecuciones y tribulaciones que soportáis.',
      workedSolution: {
        lines: [
          { id: 'p1', verse: '1', text: 'Pablo, Silvano y Timoteo,', type: 'Unmarked', indent: 0, isExtracted: false, isList: false, anchorId: null, targetWord: '', rel: '', genRel: '', outline: 'I. Saludo apostólico (1:1–2)', note: 'Remitentes de la epístola en el margen izquierdo.' },
          { id: 'p2', verse: '1', text: 'a la iglesia', type: 'Prepositional', indent: 1, isExtracted: false, isList: false, anchorId: 'p1', targetWord: '', rel: 'Destination', genRel: '', outline: '', note: 'Destinatarios de la carta (Destino).' },
          { id: 'p3', verse: '1', text: 'de los tesalonicenses', type: 'Genitive', indent: 2, isExtracted: false, isList: false, anchorId: 'p2', targetWord: 'iglesia', rel: '', genRel: 'Epexegetical', outline: '', note: 'Genitivo Epexegético: la iglesia que consiste en los tesalonicenses (flecha azul a «iglesia»).' },
          { id: 'p4', verse: '1', text: 'en Dios', type: 'Prepositional', indent: 2, isExtracted: false, isList: false, anchorId: 'p2', targetWord: '', rel: 'Context', genRel: '', outline: '', note: 'Esfera espiritual en la que existe la iglesia (Contexto).' },
          { id: 'p5', verse: '1', text: 'nuestro Padre', type: 'Appositional', indent: 3, isExtracted: false, isList: false, anchorId: 'p4', targetWord: '', rel: 'Explanation', genRel: '', outline: '', note: 'Frase aposicional que renombra a «Dios» (Explicación).' },
          { id: 'p6', verse: '1', text: 'y en el Señor Jesucristo:', type: 'Conjunction', indent: 2, isExtracted: false, isList: true, anchorId: null, targetWord: '', rel: 'Context', genRel: '', outline: '', note: ' Segundo miembro coordinado en lista con «en Dios».' },
          { id: 'p7', verse: '2', text: 'Gracia y paz', type: 'Unmarked', indent: 0, isExtracted: false, isList: false, anchorId: null, targetWord: '', rel: '', genRel: '', outline: '', note: 'Bendición principal del saludo.' },
          { id: 'p8', verse: '2', text: 'a vosotros,', type: 'Prepositional', indent: 1, isExtracted: false, isList: false, anchorId: 'p7', targetWord: '', rel: 'Destination', genRel: '', outline: '', note: 'Receptores de la gracia y la paz.' },
          { id: 'p9', verse: '2', text: 'de Dios', type: 'Prepositional', indent: 1, isExtracted: false, isList: false, anchorId: 'p7', targetWord: '', rel: 'Source', genRel: '', outline: '', note: 'Aquí «de» traduce «apó» (desde): Fuente divina de la gracia y la paz.' },
          { id: 'p10', verse: '2', text: 'nuestro Padre', type: 'Appositional', indent: 2, isExtracted: false, isList: false, anchorId: 'p9', targetWord: '', rel: 'Explanation', genRel: '', outline: '', note: 'Aposición a «Dios».' },
          { id: 'p11', verse: '2', text: 'y del Señor Jesucristo.', type: 'Conjunction', indent: 1, isExtracted: false, isList: true, anchorId: null, targetWord: '', rel: 'Source', genRel: '', outline: '', note: 'Miembro coordinado en lista con «de Dios»: el Padre y el Señor Jesucristo comparten ser la única fuente de gracia y paz.' },
          { id: 'p12', verse: '3', text: 'Debemos siempre', type: 'Unmarked', indent: 0, isExtracted: false, isList: false, anchorId: null, targetWord: '', rel: '', genRel: '', outline: 'II. Acción de gracias por su firmeza en la tribulación (1:3–4)', note: 'Proposición principal de la sección.' },
          { id: 'p13', verse: '3', text: 'dar gracias', type: 'Infinitive', indent: 1, isExtracted: false, isList: false, anchorId: 'p12', targetWord: '', rel: 'Content', genRel: '', outline: '', note: 'Infinitivo que expresa el Contenido de la obligación «Debemos».' },
          { id: 'p14', verse: '3', text: 'a Dios', type: 'Prepositional', indent: 2, isExtracted: false, isList: false, anchorId: 'p13', targetWord: '', rel: 'Destination', genRel: '', outline: '', note: 'A quién se dirigen las gracias.' },
          { id: 'p15', verse: '3', text: 'por vosotros, hermanos,', type: 'Prepositional', indent: 2, isExtracted: false, isList: false, anchorId: 'p13', targetWord: '', rel: 'Reference', genRel: '', outline: '', note: 'Con respecto a quiénes dan gracias.' },
          { id: 'p16', verse: '3', text: 'como es digno,', type: 'Conjunction', indent: 1, isExtracted: false, isList: false, anchorId: 'p12', targetWord: '', rel: 'Standard', genRel: '', outline: '', note: 'Concuerda con lo justo y apropiado (Estándar).' },
          { id: 'p17', verse: '3', text: 'por cuanto vuestra fe va creciendo,', type: 'Conjunction', indent: 1, isExtracted: false, isList: false, anchorId: 'p12', targetWord: '', rel: 'Ground', genRel: '', outline: '', note: 'Primer fundamento (Ground) de por qué Pablo debe dar gracias a Dios.' },
          { id: 'p18', verse: '3', text: 'y el amor … abunda', type: 'Conjunction', indent: 1, isExtracted: false, isList: true, anchorId: null, targetWord: '', rel: 'Ground', genRel: '', outline: '', note: 'Segundo miembro de lista coordinado con el crecimiento de la fe (sujeto y verbo juntos).' },
          { id: 'p19', verse: '3', text: 'de todos y cada uno', type: 'Genitive', indent: 2, isExtracted: true, isList: false, anchorId: 'p18', targetWord: 'amor', rel: '', genRel: 'Subjective', outline: '', note: 'Extraída: Genitivo Subjetivo (cada uno ama).' },
          { id: 'p20', verse: '3', text: 'de vosotros', type: 'Genitive', indent: 3, isExtracted: true, isList: false, anchorId: 'p19', targetWord: 'uno', rel: '', genRel: 'Partitive', outline: '', note: 'Genitivo Partitivo (cada individuo del grupo de vosotros).' },
          { id: 'p21', verse: '3', text: 'para con los demás;', type: 'Prepositional', indent: 2, isExtracted: false, isList: false, anchorId: 'p18', targetWord: '', rel: 'Destination', genRel: '', outline: '', note: 'Dirección práctica del amor fraternal.' },
          { id: 'p22', verse: '4', text: 'tanto, que nosotros mismos nos gloriamos', type: 'Conjunction', indent: 1, isExtracted: false, isList: false, anchorId: 'p12', targetWord: '', rel: 'Result', genRel: '', outline: '', note: 'Resultado visible del crecimiento espiritual de los tesalonicenses.' },
          { id: 'p23', verse: '4', text: 'de vosotros', type: 'Prepositional', indent: 2, isExtracted: false, isList: false, anchorId: 'p22', targetWord: '', rel: 'Reference', genRel: '', outline: '', note: 'Referencia del gloriarse apostólico.' },
          { id: 'p24', verse: '4', text: 'en las iglesias', type: 'Prepositional', indent: 2, isExtracted: false, isList: false, anchorId: 'p22', targetWord: '', rel: 'Locative', genRel: '', outline: '', note: 'Ámbito/lugar donde Pablo habla de su ejemplo.' },
          { id: 'p25', verse: '4', text: 'de Dios,', type: 'Genitive', indent: 3, isExtracted: false, isList: false, anchorId: 'p24', targetWord: 'iglesias', rel: '', genRel: 'Possessive', outline: '', note: 'Genitivo Posesivo: iglesias que pertenecen a Dios.' },
          { id: 'p26', verse: '4', text: 'por vuestra paciencia y fe', type: 'Prepositional', indent: 2, isExtracted: false, isList: false, anchorId: 'p22', targetWord: '', rel: 'Ground', genRel: '', outline: '', note: 'Motivo/razón específica por la que se glorían.' },
          { id: 'p27', verse: '4', text: 'en todas vuestras persecuciones y tribulaciones', type: 'Prepositional', indent: 3, isExtracted: false, isList: false, anchorId: 'p26', targetWord: '', rel: 'Context', genRel: '', outline: '', note: 'Circunstancia/contexto adverso en que brillan su paciencia y fe.' },
          { id: 'p28', verse: '4', text: 'que soportáis.', type: 'Relative', indent: 4, isExtracted: false, isList: false, anchorId: 'p27', targetWord: 'tribulaciones', rel: '', genRel: '', outline: '', note: 'Frase Relativa que modifica a persecuciones y tribulaciones (flecha azul).' }
        ],
        savor: {
          mainIdea: 'Pablo da gracias continuamente a Dios y se gloría en la fe creciente, el amor mutuo y la perseverancia de los tesalonicenses en medio de la persecución.',
          head: 'Cuando una iglesia crece en fe y amor bajo aflicción, el mérito último pertenece a Dios (a Él se dan las gracias).',
          heart: 'Gratitud por los hermanos fieles y consuelo al saber que el sufrimiento no apaga la obra de la gracia.',
          hands: 'Expresar hoy gratitud específica a Dios y aliento concreto a un hermano que persevera en pruebas.'
        }
      }
    },
    {
      id: 'ef2810_es',
      title: 'Efesios 2:8–10 (RVR1960 — Gracia, Fe y Buenas Obras)',
      ref: 'Efesios 2:8–10',
      lang: 'es',
      rawText: '8 Porque por gracia sois salvos por medio de la fe; y esto no de vosotros, pues es don de Dios;\n9 no por obras, para que nadie se gloríe.\n10 Porque somos hechura suya, creados en Cristo Jesús para buenas obras, las cuales Dios preparó de antemano para que anduviésemos en ellas.'
    },
    {
      id: 'ro828_es',
      title: 'Romanos 8:28–30 (RVR1960 — Propósito Eterno de Dios)',
      ref: 'Romanos 8:28–30',
      lang: 'es',
      rawText: '28 Y sabemos que a los que aman a Dios, todas las cosas les ayudan a bien, esto es, a los que conforme a su propósito son llamados.\n29 Porque a los que antes conoció, también los predestinó para que fuesen hechos conformes a la imagen de su Hijo, para que él sea el primogénito entre muchos hermanos.\n30 Y a los que predestinó, a éstos también llamó; y a los que llamó, a éstos también justificó; y a los que justificó, a éstos también glorificó.'
    },
    {
      id: 'sal1_es',
      title: 'Salmo 1:1–3 (RVR1960 — Poesía Hebrea, L1.9)',
      ref: 'Salmo 1:1–3',
      lang: 'es',
      rawText: '1 Bienaventurado el varón que no anduvo en consejo de malos, ni estuvo en camino de pecadores, ni en silla de escarnecedores se ha sentado;\n2 sino que en la ley de Jehová está su delicia, y en su ley medita de día y de noche.\n3 Será como árbol plantado junto a corrientes de aguas, que da su fruto en su tiempo, y su hoja no cae; y todo lo que hace, prosperará.'
    }
  ];

  const COORDINATE_3 = [
    {
      id: 'Series',
      es: 'Serie (S)',
      en: 'Series',
      shortCode: 'S',
      family: 'coordinada',
      familyEs: '4. Coordinadas — Puente a Arqueo (Paso 3)',
      parent: null,
      isCoordinate: true,
      summary: 'Proposiciones coordinadas de igual peso donde cada una aporta una contribución paralela al todo (relación de Arqueo/Discurso, Paso 3).',
      keywordsEs: 'y, e, ni, también, además, del mismo modo',
      keywordsEn: 'and, nor, also, likewise',
      testQuestion: '¿Las frases tienen el mismo peso gramatical y se suman en paralelo sin orden ascendente obligatorio?',
      lessonLink: { lessonId: 2, stepNum: '2.5', label: 'L2.5 Listas y Coordinación' }
    },
    {
      id: 'Progression',
      es: 'Progresión (P)',
      en: 'Progression',
      shortCode: 'P',
      family: 'coordinada',
      familyEs: '4. Coordinadas — Puente a Arqueo (Paso 3)',
      parent: null,
      isCoordinate: true,
      summary: 'Serie coordinada donde cada proposición avanza un paso más hacia un clímax lógico, temporal o retórico (ej. Sal 1:1; Ro 8:30).',
      keywordsEs: 'primero… luego… y después…, y, entonces, además',
      keywordsEn: 'first… then… and…, even more',
      testQuestion: '¿Cada miembro escala en intensidad, secuencia o clímax respecto del anterior?',
      lessonLink: { lessonId: 2, stepNum: '2.5', label: 'L2.5 Listas y Progresión' }
    },
    {
      id: 'Alternative',
      es: 'Alternativa (A)',
      en: 'Alternative',
      shortCode: 'A',
      family: 'coordinada',
      familyEs: '4. Coordinadas — Puente a Arqueo (Paso 3)',
      parent: null,
      isCoordinate: true,
      summary: 'Proposiciones coordinadas que presentan opciones distintas o posibilidades alternativas (relación de Arqueo/Discurso, Paso 3).',
      keywordsEs: 'o, u, o bien, ya sea… o…, mientras tanto',
      keywordsEn: 'or, either… or…, otherwise',
      testQuestion: '¿Presenta una posibilidad u opción distinta frente a la cláusula coordinada anterior?',
      lessonLink: { lessonId: 2, stepNum: '2.5', label: 'L2.5 Listas y Alternativa' }
    }
  ];

  function getPhraseType(id) {
    return PHRASE_TYPES.find(t => t.id === id) || null;
  }
  function getCoordinate(id) {
    return COORDINATE_3.find(c => c.id === id) || null;
  }
  function getRelationship(id) {
    return RELATIONSHIPS_27.find(r => r.id === id) || COORDINATE_3.find(c => c.id === id) || null;
  }
  function getGenitive(id) {
    return GENITIVES_19.find(g => g.id === id) || null;
  }

  // Extrae dinámicamente las 10 tareas oficiales de 2 Tesalonicenses desde window.COURSE_LESSONS
  function getCourseAssignments() {
    const out = [];
    if (!window.COURSE_LESSONS) return out;
    for (let i = 1; i <= 10; i++) {
      const l = window.COURSE_LESSONS[i];
      if (!l) continue;
      const step = l.steps.find(s => /^tarea:/i.test(s.title || ''));
      const inst = l.steps.find(s => /trabajo del instructor/i.test(s.title || ''));
      if (!step) continue;
      const bq = (step.blocks || []).find(b => b.type === 'blockquote');
      let raw = bq ? bq.text : '';
      raw = raw.replace(/^2\s+Tesalonicenses[^\n]*\n+/i, '').trim();
      const solCallout = inst ? (inst.blocks || []).find(b => b.type === 'callout' && b.style === 'emphasized') : null;
      out.push({
        lessonId: i,
        id: 'course_l' + i,
        title: `Tarea L${i}: ${l.passage || step.title} (ESV oficial)`,
        ref: l.passage || `Lección ${i}`,
        lang: 'en',
        rawText: raw,
        instructorText: solCallout ? solCallout.text : ''
      });
    }
    return out;
  }

  return {
    PASSES,
    PHRASE_TYPES,
    RELATIONSHIPS_27,
    COORDINATE_3,
    GENITIVES_19,
    SAMPLE_PASSAGES,
    getPhraseType,
    getRelationship,
    getCoordinate,
    getGenitive,
    getCourseAssignments
  };
})();

// ============================================================================
// MOTOR GRAMATICAL HEURÍSTICO 100% OFFLINE (ESPAÑOL + INGLÉS) Y PROMPT MAESTRO IA
// ============================================================================
window.PhrasingOfflineEngine = (function () {
  const K = window.PHRASING_KNOWLEDGE;

  const MULTI_CONJ_ES = [
    { re: /^(porque|por cuanto|ya que|puesto que|dado que)\b/i, type: 'Conjunction', rel: 'Ground' },
    { re: /^(para que|a fin de que|con el fin de que)\b/i, type: 'Conjunction', rel: 'Purpose' },
    { re: /^(de tal manera que|de modo que|de manera que|así que|por tanto|por lo tanto|por eso|por consiguiente|tanto,?\s+que)\b/i, type: 'Conjunction', rel: 'Result' },
    { re: /^(aunque|aun cuando|a pesar de que|si bien|no obstante|sin embargo)\b/i, type: 'Conjunction', rel: 'Concessive' },
    { re: /^(sino que|mas|pero|sino|antes bien)\b/i, type: 'Conjunction', rel: 'Negative' },
    { re: /^(como es digno|conforme a lo que|según que)\b/i, type: 'Conjunction', rel: 'Standard' },
    { re: /^(así como|tal como|como)\b/i, type: 'Conjunction', rel: 'Comparison' },
    { re: /^(cuando|mientras que|mientras|antes que|después que|hasta que|en cuanto)\b/i, type: 'Conjunction', rel: 'Temporal' },
    { re: /^(si|a menos que|con tal que)\b/i, type: 'Conjunction', rel: 'Condition' },
    { re: /^(es decir|esto es|a saber)\b/i, type: 'Conjunction', rel: 'Explanation' },
    { re: /^(pues)\b/i, type: 'Conjunction', rel: 'Ground' },
    { re: /^(y|e|o|u|ni)\b/i, type: 'Conjunction', rel: '' }
  ];

  const MULTI_CONJ_EN = [
    { re: /^(because|for|since|inasmuch as)\b/i, type: 'Conjunction', rel: 'Ground' },
    { re: /^(in order that|so that)\b/i, type: 'Conjunction', rel: 'Purpose' },
    { re: /^(therefore|consequently|as a result|so)\b/i, type: 'Conjunction', rel: 'Result' },
    { re: /^(although|even though|though|nevertheless|yet|however)\b/i, type: 'Conjunction', rel: 'Concessive' },
    { re: /^(but|rather|instead|whereas)\b/i, type: 'Conjunction', rel: 'Negative' },
    { re: /^(as is right|just as|as)\b/i, type: 'Conjunction', rel: 'Comparison' },
    { re: /^(when|whenever|while|until|before|after)\b/i, type: 'Conjunction', rel: 'Temporal' },
    { re: /^(if|unless|provided that)\b/i, type: 'Conjunction', rel: 'Condition' },
    { re: /^(namely|that is)\b/i, type: 'Conjunction', rel: 'Explanation' },
    { re: /^(and|or|nor|either|neither)\b/i, type: 'Conjunction', rel: '' }
  ];

  const REL_ES = /^(el cual|la cual|los cuales|las cuales|lo cual|quien|quienes|cuyo|cuya|cuyos|cuyas|donde|las? que|los que|el que)\b/i;
  const REL_EN = /^(who|whom|whose|which|whoever|whomever|where)\b/i;

  const PREP_ES = [
    { re: /^(conforme a|según)\b/i, rel: 'Standard' },
    { re: /^(acerca de|en cuanto a|respecto a|con respecto a|tocante a)\b/i, rel: 'Reference' },
    { re: /^(en lugar de|a cambio de)\b/i, rel: 'Substitution' },
    { re: /^(por medio de|mediante)\b/i, rel: 'Means' },
    { re: /^(junto con|en compañía de)\b/i, rel: 'Accompaniment' },
    { re: /^(aparte de|además de|excepto)\b/i, rel: 'Distinction' },
    { re: /^(para con|hacia|hasta)\b/i, rel: 'Destination' },
    { re: /^(desde)\b/i, rel: 'Source' },
    { re: /^(para)\s+[a-záéíóúñ]+(ar|er|ir)(se|nos|lo|la|los|las|les|me|te|os)?\b/i, forceType: 'Infinitive', rel: 'Purpose' },
    { re: /^(a)\s+[a-záéíóúñ]+(ar|er|ir)(se|nos|lo|la|los|las|les|me|te|os)?\b/i, forceType: 'Infinitive', rel: 'Purpose' },
    { re: /^(para)\b/i, rel: 'Advantage' },
    { re: /^(por)\b/i, rel: 'Ground' },
    { re: /^(en)\b/i, rel: 'Locative' },
    { re: /^(con)\b/i, rel: 'Manner' },
    { re: /^(sin)\b/i, rel: 'Manner' },
    { re: /^(sobre|entre|delante de|ante|bajo|junto a|contra)\b/i, rel: 'Locative' },
    { re: /^(a|al)\b/i, rel: 'Destination' }
  ];

  const PREP_EN = [
    { re: /^(according to|in accordance with)\b/i, rel: 'Standard' },
    { re: /^(concerning|with respect to|with regard to|about)\b/i, rel: 'Reference' },
    { re: /^(in place of|instead of)\b/i, rel: 'Substitution' },
    { re: /^(by means of|through)\b/i, rel: 'Means' },
    { re: /^(along with|together with)\b/i, rel: 'Accompaniment' },
    { re: /^(besides|apart from|except)\b/i, rel: 'Distinction' },
    { re: /^(to)\s+(be|give|love|make|do|have|keep|obey|work|eat|live|walk|stand|save|glorify|comfort|establish|pray|know|hear|see|suffer)\b/i, forceType: 'Infinitive', rel: 'Content' },
    { re: /^(not to|to)\s+[a-z]{2,12}\b/i, checkInfEn: true, rel: 'Purpose' },
    { re: /^(from)\b/i, rel: 'Source' },
    { re: /^(to|unto|toward|into)\b/i, rel: 'Destination' },
    { re: /^(for)\b/i, rel: 'Advantage' },
    { re: /^(in|on|at|among|before|under|above|against)\b/i, rel: 'Locative' },
    { re: /^(by)\b/i, rel: 'Means' },
    { re: /^(with|without)\b/i, rel: 'Manner' }
  ];

  const EN_NOUN_AFTER_TO = /^(to)\s+(the|a|an|him|her|them|us|you|me|god|christ|jesus|paul|his|our|your|their|all|every)\b/i;

  function parseVerses(rawText) {
    const clean = String(rawText || '').replace(/\r\n/g, '\n').trim();
    if (!clean) return [];

    // Reemplazar superíndices numéricos ¹²³ por números normales con espacio
    const supMap = { '⁰':'0','¹':'1','²':'2','³':'3','⁴':'4','⁵':'5','⁶':'6','⁷':'7','⁸':'8','⁹':'9' };
    const norm = clean.replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]+/g, m => ' ' + m.split('').map(c => supMap[c] || c).join('') + ' ');

    // Detectar marcadores de versículo al inicio o tras salto/espacio: ej. "1 Pablo...", "[2] Gracia...", "1:3 Debemos..."
    const regex = /(?:^|\n|\s)(?:\[(\d{1,3})\]|(\d{1,3}:\d{1,3})|(\d{1,3})(?=[\s.)]+[^\d]))[\s.)]*/g;
    const matches = [];
    let m;
    while ((m = regex.exec(norm)) !== null) {
      const vNum = m[1] || m[2] || m[3];
      const tokenStart = m.index + (norm[m.index] === '\n' || norm[m.index] === ' ' ? 1 : 0);
      matches.push({ verse: vNum, start: tokenStart, textStart: regex.lastIndex });
    }

    if (matches.length === 0) {
      return [{ verse: '1', text: norm.replace(/\s+/g, ' ').trim() }];
    }

    const verses = [];
    if (matches[0].start > 2) {
      const pre = norm.slice(0, matches[0].start).replace(/\s+/g, ' ').trim();
      if (pre) verses.push({ verse: '1', text: pre });
    }
    for (let i = 0; i < matches.length; i++) {
      const end = i + 1 < matches.length ? matches[i + 1].start : norm.length;
      const vText = norm.slice(matches[i].textStart, end).replace(/\s+/g, ' ').trim();
      if (vText) verses.push({ verse: matches[i].verse, text: vText });
    }
    return verses.length ? verses : [{ verse: '1', text: norm.replace(/\s+/g, ' ').trim() }];
  }

  function enrichHintWithInterlinear(baseHint, rawLine, lineObj, ctxOpts) {
    if (!window.EBILinguisticsHybrid || typeof window.EBILinguisticsHybrid.getDialsClauseInsight !== 'function') {
      return baseHint;
    }
    try {
      const opts = ctxOpts || (lineObj && lineObj._ctxOpts) || null;
      const ins = window.EBILinguisticsHybrid.getDialsClauseInsight(rawLine, opts);
      if (!ins) return baseHint;

      const out = Object.assign({}, baseHint || {});
      out.interlinearInsight = ins;
      out.interlinearBible = ins.bibleShort;

      // Combinar verbos finitos del original para diagnóstico más exacto
      if (ins.finiteVerbs && ins.finiteVerbs.length) {
        const origV = ins.finiteVerbs.map(v => `${v.word} (${v.code})`);
        out.finiteVerbs = origV;
      }

      // Cuando la interlineal da evidencia morfológica clara (Participio, Infinitivo, Relativo vs Conjunción, Genitivo vs Preposición),
      // priorizarla sobre la heurística en español
      if (ins.suggestedType) {
        const curType = out.suggestedType || '';
        const shouldOverride =
          (ins.suggestedType === 'Participle' && (curType === 'Unmarked' || curType === 'Appositional' || !curType)) ||
          (ins.suggestedType === 'Infinitive' && (curType === 'Unmarked' || curType === 'Prepositional' || !curType)) ||
          (ins.suggestedType === 'Relative' && (curType === 'Conjunction' || curType === 'Substantival' || curType === 'Unmarked' || !curType)) ||
          (ins.suggestedType === 'Prepositional' && curType === 'Genitive') ||
          (ins.suggestedType === 'Genitive' && curType === 'Prepositional') ||
          (ins.suggestedType === 'Conjunction' && curType === 'Relative');

        if (shouldOverride || !curType) {
          out.suggestedType = ins.suggestedType;
          if (ins.suggestedRel && !out.suggestedRel) out.suggestedRel = ins.suggestedRel;
          if (ins.suggestedGen && !out.suggestedGen) out.suggestedGen = ins.suggestedGen;
          out.reason = `🏛️ [${ins.bibleShort}] ${ins.reason}${out.reason ? ' ' + out.reason : ''}`;
        }
      }

      // Actualizar alerta de discrepancia si el usuario eligió un tipo distinto al confirmado por la interlineal
      if (lineObj && lineObj.type && out.suggestedType && lineObj.type !== out.suggestedType) {
        const curPt = K.getPhraseType(lineObj.type);
        const sugPt = K.getPhraseType(out.suggestedType);
        const allowOverlap = (lineObj.type === 'Conjunction' && out.suggestedType === 'Substantival') ||
                             (lineObj.type === 'Substantival' && out.suggestedType === 'Conjunction');
        if (!allowOverlap && ins.suggestedType === out.suggestedType) {
          out.mismatchAlert = {
            message: `Marcaste ${curPt ? curPt.es : lineObj.type}, pero la morfología original (${ins.bibleShort}) apunta a ${sugPt ? sugPt.es : out.suggestedType}.`
          };
        }
      }

      return out;
    } catch (e) {
      return baseHint;
    }
  }

  function detectPhraseHint(rawLine, prevLine, nextLine, lineObj, ctxOpts) {
    let result = null;
    // Motor morfosintáctico profundo (offline-linguistics.js) cuando está disponible
    if (window.ExegesisLinguistics && typeof window.ExegesisLinguistics.analyzeLineDeepOffline === 'function') {
      try {
        const base = Object.assign({}, lineObj || {}, { text: String(rawLine || '') });
        const d = window.ExegesisLinguistics.analyzeLineDeepOffline(base, prevLine || null, nextLine || null);
        if (d && d.headline) {
          result = Object.assign({}, d, { reason: `${d.headline}. ${d.reason}`, deep: true });
        }
      } catch (e) { /* fallback heurístico */ }
    }
    if (!result) result = detectPhraseHintBasic(rawLine, prevLine);
    return enrichHintWithInterlinear(result, rawLine, lineObj, ctxOpts);
  }

  function detectPhraseHintBasic(rawLine, prevLine) {
    const t = String(rawLine || '').replace(/^[•\-–—….\s]+/, '').trim();
    if (!t) return { suggestedType: 'Unmarked', suggestedRel: '', reason: 'Línea vacía.' };

    // 1. Genitivo claro ("de / del / of")
    if (/^(of)\b/i.test(t)) {
      return {
        suggestedType: 'Genitive',
        suggestedRel: '',
        suggestedGen: /every|all|one|some|many/i.test(t) ? 'Partitive' : 'Possessive',
        reason: 'Inicia con «of», modificando al sustantivo anterior (Lección 2.4 y 5.2).'
      };
    }
    if (/^(de la|de los|de las|del|de su|de sus|de nuestro|de nuestra|de vuestro|de vuestra|de todo|de todos|de cada)\b/i.test(t) ||
        (/^de\s+[A-ZÁÉÍÓÚÑa-záéíóúñ]/i.test(t) && (!prevLine || !/\b(salió|vino|gracia.*paz|libr[óo]|apart[óo]|huy[óo])\b/i.test(prevLine.text || '')))) {
      return {
        suggestedType: 'Genitive',
        suggestedRel: '',
        suggestedGen: /cada|todos|algunos|uno/i.test(t) ? 'Partitive' : 'Possessive',
        reason: 'Inicia con «de / del» modificando a un sustantivo núcleo (Lección 2.4 y 5.2). Nota: si modifica a un verbo indicando procedencia («vino de…»), usa Preposicional (Fuente).'
      };
    }

    // 2. Relativas explícitas
    if (REL_ES.test(t) || REL_EN.test(t)) {
      return {
        suggestedType: 'Relative',
        suggestedRel: '',
        reason: 'Inicia con pronombre/adverbio relativo que modifica a un sustantivo referente (Lecciones 2.3 y 8.4).'
      };
    }

    // Caso especial de «que / that»
    if (/^(que|that)\b/i.test(t)) {
      const prevTxt = (prevLine && prevLine.text) ? prevLine.text : '';
      if (/\b(dijo|dice|decimos|sabemos|sabiendo|escrito|oramos|pedimos|rogamos|mandamos|enseñ[óo]|recordáis|testimonio|said|know|pray|ask|command|remember|heard)\s*[,:]?\s*$/i.test(prevTxt)) {
        return {
          suggestedType: 'Substantival',
          suggestedRel: 'Content',
          reason: '«que / that» tras verbo de habla, pensamiento o petición introduce una cláusula Sustantival o de Conjunción con relación de Contenido (L4.4 y L9.5).'
        };
      }
      if (/\b(tal manera|tanto|así|so)\b/i.test(prevTxt)) {
        return {
          suggestedType: 'Conjunction',
          suggestedRel: 'Result',
          reason: '«que / that» correlativo con «de tal manera / tanto» introduce una frase de Conjunción con relación de Resultado (L4.3).'
        };
      }
      return {
        suggestedType: 'Relative',
        suggestedRel: '',
        reason: '«que / that» tras un sustantivo suele iniciar una frase Relativa; si introduce causa/propósito/resultado o el objeto de un verbo, elige Conjunción o Sustantival.'
      };
    }

    // 3. Conjunciones ES y EN
    for (const c of MULTI_CONJ_ES) {
      if (c.re.test(t)) {
        return {
          suggestedType: c.type,
          suggestedRel: c.rel,
          reason: `Inicia con conjunción en español → frase de Conjunción${c.rel ? ' (suele expresar ' + c.rel + ')' : ' (verifica si coordina una lista o subordina)'} (L1.5 y L7.4).`
        };
      }
    }
    for (const c of MULTI_CONJ_EN) {
      if (c.re.test(t)) {
        // Cuidado con "for" en inglés: conjunción vs preposición
        if (/^for\s+(you|us|them|him|her|me|your|our|their|his|all|the|a|an)\b/i.test(t) && !/^for\s+\w+\s+(is|are|was|were|will|have|has|ought|came|loved|gave|knows)\b/i.test(t)) {
          return {
            suggestedType: 'Prepositional',
            suggestedRel: 'Advantage',
            reason: '«for» seguido de grupo nominal sin verbo conjugado funciona como frase Preposicional (Ventaja, Propósito o Fundamento, L9.3).'
          };
        }
        return {
          suggestedType: c.type,
          suggestedRel: c.rel,
          reason: `Inicia con conjunción en inglés → Conjunction${c.rel ? ' (candidata a ' + c.rel + ')' : ''} (L7.4).`
        };
      }
    }

    // 4. Infinitivo puro al inicio
    const firstWord = t.split(/\s+/)[0].replace(/[,.;:!?»"')\]]+$/g, '').toLowerCase();
    if (/^[a-záéíóúñ]{3,}(ar|er|ir)(se|nos|me|te|lo|la|los|las|les)?$/i.test(firstWord) && !/^(señor|amor|temor|dolor|honor|favor|poder|mujer|primer|tercer|mejor|mayor|menor|paciencia|iglesia)$/i.test(firstWord)) {
      return {
        suggestedType: 'Infinitive',
        suggestedRel: 'Content',
        reason: 'Inicia con un verbo en infinitivo (-ar/-er/-ir) → Infinitivo, usualmente Propósito o Contenido (L8.3).'
      };
    }

    // 5. Participio / Gerundio al inicio
    if (/^[a-záéíóúñ]{2,}(ando|iendo|yendo)(se|nos|lo|la|los|las|les)?$/i.test(firstWord) ||
        /^(habiendo|estando|siendo|dando|sabiendo|creyendo|orando|esperando|amando|andando|viviendo)\b/i.test(t) ||
        (/^[a-z]{3,}ing\b/i.test(firstWord) && !/^(king|thing|nothing|everything|something|morning|beginning|coming|offering|suffering|teaching)$/i.test(firstWord))) {
      return {
        suggestedType: 'Participle',
        suggestedRel: 'Manner',
        reason: 'Inicia con gerundio/participio verbal → Participio (suele expresar Manera, Medio, Fundamento o Resultado, L8.2).'
      };
    }

    // 6. Preposiciones ES y EN
    for (const p of PREP_ES) {
      if (p.re.test(t)) {
        const tp = p.forceType || 'Prepositional';
        return {
          suggestedType: tp,
          suggestedRel: p.rel,
          reason: tp === 'Infinitive'
            ? 'Preposición + infinitivo verbal → Frase de Infinitivo con matiz de Propósito (L8.3).'
            : `Inicia con preposición → Frase Preposicional (candidata frecuente: ${p.rel}, L9.3).`
        };
      }
    }
    for (const p of PREP_EN) {
      if (p.re.test(t)) {
        if (p.checkInfEn) {
          if (!EN_NOUN_AFTER_TO.test(t)) {
            return {
              suggestedType: 'Infinitive',
              suggestedRel: p.rel,
              reason: '«to + verbo» en inglés → Frase de Infinitivo (Propósito o Contenido, L8.3).'
            };
          }
          continue;
        }
        const tp = p.forceType || 'Prepositional';
        return {
          suggestedType: tp,
          suggestedRel: p.rel,
          reason: `Inicia con preposición en inglés → ${tp} (candidata frecuente: ${p.rel}, L9.3).`
        };
      }
    }

    // 7. Aposicional común ("nuestro Padre", "el Señor", "siervo de...")
    if (/^(nuestro padre|vuestro padre|el padre|siervo|apóstol|hermano|el hijo|our father|the father|a servant|an apostle)\b/i.test(t)) {
      return {
        suggestedType: 'Appositional',
        suggestedRel: 'Explanation',
        reason: 'Grupo nominal sin preposición que renombra al sustantivo anterior → Aposicional (Explicación, L9.4).'
      };
    }

    // 8. Cita directa -> Sustantival
    if (/^[«"“‘']/.test(rawLine.trim())) {
      return {
        suggestedType: 'Substantival',
        suggestedRel: 'Content',
        reason: 'Cita directa tras verbo de habla → Frase Sustantival con relación de Contenido (L9.5).'
      };
    }

    return {
      suggestedType: 'Unmarked',
      suggestedRel: '',
      reason: 'No presenta conjunción, preposición ni relativo inicial → candidata a Frase Sin Marca (Unmarked, L7.3) si tiene verbo conjugado; si es solo un grupo nominal que renombra al sustantivo anterior, evalúa Aposicional (L9.4).'
    };
  }

  // Genera un borrador heurístico offline dividiendo cláusulas y frases principales
  function autoDraftOffline(verses) {
    if (window.ExegesisLinguistics && typeof window.ExegesisLinguistics.buildSmartOfflineDraft === 'function') {
      try {
        const smart = window.ExegesisLinguistics.buildSmartOfflineDraft(verses, makeLine);
        if (smart && smart.length) return smart;
      } catch (e) { /* fallback heurístico */ }
    }
    return autoDraftOfflineBasic(verses);
  }

  function autoDraftOfflineBasic(verses) {
    const lines = [];
    let counter = 1;
    const splitMarkers = /^(porque|pues|para que|a fin de que|de modo que|así que|por tanto|aunque|cuando|mientras|como|pero|mas|sino|en|con|sin|por|para|hacia|desde|sobre|entre|según|del|for|because|since|so that|in order that|therefore|although|though|when|while|but|yet|in|from|with|by|through|concerning|according|who|which|whose)\b/i;

    verses.forEach(v => {
      const tokens = v.text.split(/\s+/).filter(Boolean);
      let buf = [];
      for (let i = 0; i < tokens.length; i++) {
        const w = tokens[i];
        const rest = tokens.slice(i).join(' ');
        const prevWord = buf.length ? buf[buf.length - 1] : '';
        const prevHasPunct = /[,.;:!?]$/.test(prevWord);

        const isGenStart = /^(de|del|of)$/i.test(w) && buf.length >= 2 && !/^(acerca|antes|después|delante|lejos|fuera|pesar|medio|lugar|favor|cambio|parte|compañía)$/i.test(prevWord.replace(/[,.;:]/g, ''));
        const isMarkerStart = splitMarkers.test(rest) && buf.length >= 3;

        if (buf.length >= 2 && (prevHasPunct || isGenStart || isMarkerStart)) {
          // Evitar cortar listas cortas de nombres como "Pablo, Silvano y Timoteo,"
          const shortNameList = prevWord.endsWith(',') && buf.length <= 2 && /^(y|and|[A-ZÁÉÍÓÚÑ])/.test(w);
          if (!shortNameList) {
            lines.push(makeLine('l' + (counter++), v.verse, buf.join(' ')));
            buf = [];
          }
        }
        buf.push(w);
      }
      if (buf.length) {
        lines.push(makeLine('l' + (counter++), v.verse, buf.join(' ')));
      }
    });

    // Asignar tipos, sangrías y flechas heurísticas iniciales
    let lastMainIdx = 0;
    for (let i = 0; i < lines.length; i++) {
      const prev = i > 0 ? lines[i - 1] : null;
      const h = detectPhraseHint(lines[i].text, prev);
      lines[i].type = h.suggestedType;
      if (i === 0 || (h.suggestedType === 'Unmarked' && (!prev || /[.!?:;]$/.test(prev.text)))) {
        lines[i].indent = 0;
        lastMainIdx = i;
      } else if (h.suggestedType === 'Genitive' || h.suggestedType === 'Relative' || h.suggestedType === 'Appositional') {
        lines[i].indent = Math.min(6, (prev ? prev.indent : 0) + 1);
        lines[i].anchorId = prev ? prev.id : null;
        if (h.suggestedType === 'Appositional') lines[i].rel = 'Explanation';
        if (h.suggestedType === 'Genitive') lines[i].genRel = h.suggestedGen || 'Possessive';
      } else if (h.suggestedType === 'Conjunction' && /^(y|e|o|ni|and|or|nor)\b/i.test(lines[i].text) && prev && prev.indent > 0) {
        lines[i].indent = prev.indent;
        lines[i].isList = true;
        lines[i].rel = prev.rel || '';
      } else {
        lines[i].indent = 1;
        lines[i].anchorId = lines[lastMainIdx] ? lines[lastMainIdx].id : null;
        lines[i].rel = h.suggestedRel || '';
      }
      lines[i].note = h.reason;
    }
    return lines;
  }

  function makeLine(id, verse, text) {
    return {
      id,
      verse: String(verse || '1'),
      text: text.trim(),
      type: '',
      indent: 0,
      isExtracted: false,
      isList: false,
      anchorId: null,
      targetWord: '',
      rel: '',
      genRel: '',
      outline: '',
      note: ''
    };
  }

  // Revisor socrático 100% offline por pase
  function reviewCurrentPass(passNum, subStage4, allLines, savor, activeVerse, bibleMeta) {
    const items = [];
    const lines = activeVerse && activeVerse !== 'all'
      ? allLines.filter(l => l.verse === activeVerse)
      : allLines;

    if (!lines.length) {
      return { ok: false, summary: 'No hay líneas activas para revisar en esta vista.', items: [] };
    }

    if (passNum === 1) {
      let untyped = 0;
      const LX = window.ExegesisLinguistics;
      lines.forEach((ln, idx) => {
        const gi = allLines.indexOf(ln);
        const globalIdx = gi + 1;
        const wc = ln.text.split(/\s+/).filter(Boolean).length;
        const prevLn = gi > 0 ? allLines[gi - 1] : null;
        const nextLn = gi + 1 < allLines.length ? allLines[gi + 1] : null;
        const lineCtx = bibleMeta && bibleMeta.bookName ? { bookName: bibleMeta.bookName, chapter: bibleMeta.chapter || 1, verse: ln.verse } : null;
        const rawDeep = LX ? (function () { try { return LX.analyzeLineDeepOffline(ln, prevLn, nextLn); } catch (e) { return null; } })() : null;
        const deep = rawDeep ? enrichHintWithInterlinear(rawDeep, ln.text, ln, lineCtx) : null;

        if (deep && deep.goldenRuleAlert) {
          items.push({
            level: 'warn',
            lineId: ln.id,
            message: `Línea #${globalIdx} (v.${ln.verse}): ${deep.goldenRuleAlert.message}`,
            lessonLink: { lessonId: 1, stepNum: '1.6', label: 'L1.6 Regla de Oro' }
          });
        }
        if (deep && deep.frontedAlert) {
          items.push({
            level: 'tip',
            lineId: ln.id,
            message: `Línea #${globalIdx} (v.${ln.verse}): ${deep.frontedAlert.message}`,
            lessonLink: { lessonId: 3, stepNum: '3.2', label: 'L3.2 Flechas hacia abajo' }
          });
        } else if (deep && deep.splitPlan && deep.splitPlan.segments && deep.splitPlan.segments.length > 1) {
          items.push({
            level: 'warn',
            lineId: ln.id,
            message: `Línea #${globalIdx} (v.${ln.verse}): Aún contiene ${deep.splitPlan.segments.length} frases gramaticales sin dividir → ${deep.splitPlan.segments.map(s => '«' + s.text + '»').join(' | ')}. Usa «✂️ Dividir en frases sugeridas» en el panel de Diagnóstico.`,
            lessonLink: { lessonId: 1, stepNum: '1.5', label: 'Repasar L1.5' }
          });
        } else if (!deep && wc > 13) {
          items.push({
            level: 'warn',
            lineId: ln.id,
            message: `Línea #${globalIdx} (v.${ln.verse}): Tiene ${wc} palabras. Revisa si contiene preposiciones («en, por, para…»), genitivos («de…») o conjunciones que deban dividirse en frases propias.`,
            lessonLink: { lessonId: 1, stepNum: '1.5', label: 'Repasar L1.5' }
          });
        }
        if (!ln.type) {
          untyped++;
        } else {
          const hint = deep ? deep : detectPhraseHintBasic(ln.text, prevLn);
          const isMismatch = deep ? !!deep.mismatchAlert : (hint.suggestedType && hint.suggestedType !== ln.type && !(ln.type === 'Conjunction' && hint.suggestedType === 'Substantival'));
          if (isMismatch) {
            items.push({
              level: 'tip',
              lineId: ln.id,
              message: deep
                ? `Línea #${globalIdx} («${ln.text.slice(0, 38)}…»): ${deep.mismatchAlert.message} ${deep.reason}`
                : `Línea #${globalIdx} («${ln.text.slice(0, 38)}…»): Marcaste ${ln.type}, pero observa su inicio: ${hint.reason}`,
              lessonLink: { lessonId: 1, stepNum: '1.5', label: 'Ver 9 Tipos (L1.5)' }
            });
          }
        }
      });
      if (untyped > 0) {
        items.unshift({
          level: 'warn',
          lineId: null,
          message: `Falta asignar el Tipo de Frase en ${untyped} línea(s). Clasifica todas las frases antes de avanzar al Segundo Pase.`,
          lessonLink: { lessonId: 1, stepNum: '1.5', label: 'L1.5 Tipos de Frases' }
        });
      } else if (!items.some(i => i.level === 'warn')) {
        items.unshift({
          level: 'ok',
          lineId: null,
          message: '¡Excelente! Todas las frases activas están divididas y clasificadas con uno de los 9 tipos. Verifica la Regla de Oro (sujeto y verbo juntos) antes de pasar a Sangrar.'
        });
      }
    } else if (passNum === 2) {
      const hasMain = allLines.some(l => (l.indent || 0) === 0);
      if (!hasMain) {
        items.push({
          level: 'warn',
          lineId: null,
          message: 'Ninguna frase está en el margen izquierdo (nivel 0). Al menos una proposición principal debe quedar en el nivel 0.',
          lessonLink: { lessonId: 2, stepNum: '2.2', label: 'L2.2 Frases Principales' }
        });
      }
      lines.forEach(ln => {
        const globalIdx = allLines.indexOf(ln) + 1;
        const inlCtx2 = bibleMeta && bibleMeta.bookName ? { bookName: bibleMeta.bookName, chapter: bibleMeta.chapter || 1, verse: ln.verse } : null;
        const inlIns2 = (window.EBILinguisticsHybrid && typeof window.EBILinguisticsHybrid.getDialsClauseInsight === 'function')
          ? window.EBILinguisticsHybrid.getDialsClauseInsight(ln.text, inlCtx2) : null;
        if (inlIns2 && (inlIns2.hasParticipleOnly || inlIns2.hasInfinitiveOnly) && (ln.indent || 0) === 0 && globalIdx > 1) {
          const kindLbl = inlIns2.hasParticipleOnly ? `Participio (${inlIns2.participles[0].code})` : `Infinitivo (${inlIns2.infinitives[0].code})`;
          items.push({
            level: 'tip',
            lineId: ln.id,
            message: `Línea #${globalIdx} («${ln.text.slice(0, 36)}»): En la interlineal (${inlIns2.bibleShort}) solo contiene ${kindLbl} sin verbo finito principal; evalúa sangrarla (nivel ≥ 1) debajo de su cláusula ancla.`,
            lessonLink: { lessonId: 8, stepNum: inlIns2.hasParticipleOnly ? '8.2' : '8.3', label: 'Ver L8 (Participios/Infinitivos)' }
          });
        }
        if ((ln.type === 'Genitive' || ln.type === 'Relative' || ln.type === 'Appositional') && (ln.indent || 0) === 0) {
          items.push({
            level: 'warn',
            lineId: ln.id,
            message: `Línea #${globalIdx} («${ln.text.slice(0, 36)}»): Es una frase ${ln.type}, por lo que SIEMPRE es subordinada y debe sangrarse (nivel ≥ 1) debajo de la palabra que modifica.`,
            lessonLink: { lessonId: 2, stepNum: ln.type === 'Genitive' ? '2.4' : '2.3', label: 'Ver regla en L2' }
          });
        }
        if (globalIdx > 1) {
          const prev = allLines[globalIdx - 2];
          if ((ln.indent || 0) - (prev.indent || 0) > 1 && !ln.isExtracted) {
            items.push({
              level: 'tip',
              lineId: ln.id,
              message: `Línea #${globalIdx}: Salta más de un nivel de sangría respecto de la frase anterior (${prev.indent || 0} → ${ln.indent}). Verifica que esté un nivel a la derecha de su frase ancla.`,
              lessonLink: { lessonId: 2, stepNum: '2.2', label: 'L2.2 Sangrado' }
            });
          }
        }
      });
      if (!items.some(i => i.level === 'warn')) {
        items.unshift({
          level: 'ok',
          lineId: null,
          message: '¡Muy buen trabajo de sangrado! Las proposiciones principales resaltan a la izquierda y las frases modificadoras están subordinadas.'
        });
      }
    } else if (passNum === 3) {
      lines.forEach(ln => {
        const globalIdx = allLines.indexOf(ln) + 1;
        if ((ln.indent || 0) === 0 && ln.anchorId && !ln.arrowGroupId) {
          items.push({
            level: 'tip',
            lineId: ln.id,
            message: `Línea #${globalIdx}: Está en nivel 0 pero conectada con flecha a otra frase. Si subordina o apoya al ancla (ej. bloque Negativo–Positivo o Fundamento–Conclusión), evalúa sangrarla un nivel en el Pase 2 o agruparla con sus paralelas.`,
            lessonLink: { lessonId: 3, stepNum: '3.2', label: 'L3.2 Flechas' }
          });
        }
        if ((ln.indent || 0) > 0 && !ln.isList && !ln.anchorId) {
          items.push({
            level: 'warn',
            lineId: ln.id,
            message: `Línea #${globalIdx} («${ln.text.slice(0, 34)}»): Está sangrada pero aún no tiene flecha hacia su frase ancla (o márcala como miembro 2.º+ de Lista ☰ si continúa una lista).`,
            lessonLink: { lessonId: 3, stepNum: '3.2', label: 'L3.2 Conectar flechas' }
          });
        }
        if (ln.isList && ln.anchorId && !ln.arrowGroupId) {
          items.push({
            level: 'tip',
            lineId: ln.id,
            message: `Línea #${globalIdx}: Está marcada como continuación de Lista (☰) y además tiene flecha individual. Si forma un bloque con varias ramas hacia el mismo ancla, usa «🔗 Agrupar en 1 flecha» para trazar un tronco compartido.`,
            lessonLink: { lessonId: 2, stepNum: '2.5', label: 'L2.5 Regla de Listas' }
          });
        }
        if ((ln.type === 'Genitive' || ln.type === 'Relative') && ln.anchorId && !ln.targetWord) {
          items.push({
            level: 'tip',
            lineId: ln.id,
            message: `Línea #${globalIdx} (${ln.type}): Flecha conectada. Si quieres máxima precisión (L3.2), haz clic en «Sustantivo» y selecciona el núcleo exacto al que modifica.`,
            lessonLink: { lessonId: 3, stepNum: '3.2', label: 'L3.2 Dos frases únicas' }
          });
        }
      });
      if (!items.some(i => i.level === 'warn')) {
        items.unshift({
          level: 'ok',
          lineId: null,
          message: '¡Flechas completas! Todas las frases subordinadas y bloques agrupados están conectados a sus frases ancla.'
        });
      }
    } else if (passNum === 4) {
      const checkRels = subStage4 !== 'genitives';
      const checkGens = subStage4 !== 'rels';

      if (checkRels) {
        lines.forEach(ln => {
          const globalIdx = allLines.indexOf(ln) + 1;
          const needsSubRel = ((ln.indent || 0) > 0 || !!ln.anchorId) && ln.type !== 'Genitive' && ln.type !== 'Relative' && !ln.isList;
          if (!needsSubRel) return;
          if (!ln.rel) {
            items.push({
              level: 'warn',
              lineId: ln.id,
              message: `Línea #${globalIdx} («${ln.text.slice(0, 36)}»): Falta etiquetar su relación subordinada con la frase ancla.`,
              lessonLink: { lessonId: 4, stepNum: '4.2', label: 'L4.2 Las 27 Relaciones' }
            });
          } else {
            const coordObj = K.getCoordinate ? K.getCoordinate(ln.rel) : null;
            if (!coordObj) {
              const pt = K.getPhraseType(ln.type);
              if (pt && pt.allowedRels.length && !pt.allowedRels.includes(ln.rel)) {
                items.push({
                  level: 'tip',
                  lineId: ln.id,
                  message: `Línea #${globalIdx}: Elegiste «${ln.rel}» para una frase de tipo ${pt.es}. Según ${pt.lessonLink.label}, las relaciones habituales para este tipo son: ${pt.allowedRels.join(', ')}. Verifica si el contexto realmente exige esta excepción.`,
                  lessonLink: pt.lessonLink
                });
              }
            }
          }
        });
      }

      if (checkGens) {
        const gens = lines.filter(l => l.type === 'Genitive');
        gens.forEach(ln => {
          const globalIdx = allLines.indexOf(ln) + 1;
          let liveTip = '';
          if (window.ExegesisLinguistics) {
            try {
              const anchor = ln.anchorId ? allLines.find(a => a.id === ln.anchorId) : allLines[globalIdx - 2];
              const g = window.ExegesisLinguistics.classifyGenitiveDeep(ln.text, anchor ? anchor.text : '', ln.targetWord);
              if (g) liveTip = ` 🧪 Sugerencia offline: ${g.genId} — ${g.liveTest}`;
            } catch (e) {}
          }
          if (!ln.genRel) {
            items.push({
              level: 'warn',
              lineId: ln.id,
              message: `Línea #${globalIdx} («${ln.text}»): Falta elegir cuál de las 19 relaciones de Genitivo describe su vínculo con ${ln.targetWord ? '«' + ln.targetWord + '»' : 'su sustantivo núcleo'}.${liveTip}`,
              lessonLink: { lessonId: 5, stepNum: '5.2', label: 'L5.2 19 Genitivos' }
            });
          } else {
            const gObj = K.getGenitive(ln.genRel);
            if (gObj) {
              items.push({
                level: 'ok',
                lineId: ln.id,
                message: `Línea #${globalIdx} → Genitivo ${gObj.es}: Verifica con su prueba: ${gObj.diagnosticTest}`
              });
            }
          }
        });
      }

      if (!items.some(i => i.level === 'warn')) {
        items.unshift({
          level: 'ok',
          lineId: null,
          message: '¡Cuarto Pase completo! Todas las relaciones subordinadas (27) y los genitivos (19) están etiquetados. Ya puedes pasar a Saborear (Pase 5).'
        });
      }
    } else if (passNum === 5) {
      if (!savor || (!savor.head && !savor.heart && !savor.hands)) {
        items.push({
          level: 'warn',
          lineId: null,
          message: 'Aún no has escrito tus reflexiones en Cabeza, Corazón y Manos. Recuerda la Lección 6.2 y 10.7: ¡no te detengas en la gramática sin saborear la gloria de Dios y aplicar su Palabra!',
          lessonLink: { lessonId: 6, stepNum: '6.2', label: 'L6.2 Cabeza, Corazón y Manos' }
        });
      } else {
        const missing = [];
        if (!savor.head) missing.push('Cabeza');
        if (!savor.heart) missing.push('Corazón');
        if (!savor.hands) missing.push('Manos');
        if (missing.length) {
          items.push({
            level: 'tip',
            lineId: null,
            message: `Vas muy bien; completa también: ${missing.join(', ')} para redondear tu aplicación integral.`
          });
        } else {
          items.push({
            level: 'ok',
            lineId: null,
            message: '¡Estudio completo en los Cinco Pases DIALS! Guarda tu estudio o expórtalo para meditarlo y compartirlo.'
          });
        }
      }
    }

    return {
      ok: !items.some(i => i.level === 'warn'),
      summary: items[0] ? items[0].message : 'Revisión completada.',
      items
    };
  }

  // Prompt maestro fiel al 100% al curso de Phrasing de Biblearc
  function buildMasterSystemPrompt() {
    return [
      'Eres el Instructor Experto y Tutor Pedagógico del curso «Phrasing: Trazando los Argumentos de las Escrituras» (método DIALS de Biblearc EQUIP en español).',
      'REGLAS ESTRICTAS E INQUEBRANTABLES DEL MÉTODO:',
      '1. NUNCA alteres ni reordenes las palabras del texto bíblico.',
      '2. PASE 1 (DIVIDIR): Divide en frases gramaticales. REGLA DE ORO (Lección 1.6): Mantén SIEMPRE juntos en la misma línea al Sujeto con su Verbo, y al Verbo con su Objeto Directo. Si otra frase (relativa, genitiva, preposicional) está incrustada en medio de Sujeto–Verbo o Verbo–Objeto Directo, deja "…" en la frase madre y coloca debajo la frase extraída con "isExtracted": true.',
      '3. LOS ÚNICOS 9 TIPOS DE FRASES VÁLIDOS ("type"): "Unmarked", "Conjunction", "Participle", "Infinitive", "Relative", "Prepositional", "Appositional", "Substantival", "Genitive".',
      '   - Nota sobre "de / of": Es "Genitive" cuando modifica a un sustantivo núcleo («la iglesia de Dios»); es "Prepositional" si modifica a un verbo indicando procedencia/separación («paz de Dios», «salió de allí»).',
      '4. PASE 2 (SANGRAR): Las proposiciones principales independientes van en "indent": 0. Toda frase subordinada lleva indent >= 1 (un nivel más que su frase ancla). Las frases "Genitive", "Relative" y "Appositional" SIEMPRE tienen indent >= 1. Elementos paralelos coordinados llevan igual sangría; del 2.º miembro en adelante de una lista subordinada marca "isList": true.',
      '5. PASE 3 (FLECHAS): Toda frase subordinada (indent > 0 y isList === false) lleva "anchorId" apuntando al "id" exacto de su frase ancla (normalmente arriba, o abajo si precede a su verbo principal). Si "type" es "Genitive" o "Relative", indica en "targetWord" el sustantivo exacto de la frase ancla al que modifica. Los miembros con "isList": true llevan "anchorId": null (Regla de Listas L2.5/L3.2). Las frases principales (indent === 0) llevan "anchorId": null.',
      '6. PASE 4A (27 RELACIONES SUBORDINADAS EXACTAS en "rel" para frases con indent > 0 que NO sean Genitive ni Relative simple):',
      '   - Familia Declaración Distinta (11): "Ground", "Result", "Purpose", "Advantage", "Disadvantage", "Condition", "Temporal", "Locative", "Source", "Destination", "Separation".',
      '   - Familia Reiteración (15): "Manner", "Means", "Agency", "Comparison", "Standard", "Negative", "Substitution", "Explanation", "Content", "Context", "Distinction", "Example", "Accompaniment", "Reference", "Answer".',
      '   - Familia Declaración Contraria (1): "Concessive".',
      '   - Respeta las compatibilidades de L7–L9 (ej. Appositional -> "Explanation"; Substantival -> "Content"; Infinitive -> "Purpose" o "Content"; Participle -> "Ground", "Result", "Manner", "Means", etc.).',
      '7. PASE 4B (19 RELACIONES DE GENITIVO EXACTAS en "genRel" SOLO cuando "type" === "Genitive"):',
      '   "Possessive", "Relationship", "Partitive", "Epexegetical", "Subjective", "Objective", "Plenary", "Attributive", "Attributed", "Producer", "Product", "Material", "Contents", "Subordination", "Source", "Destination", "Separation", "Reference", "Descriptive".',
      '8. PASE 5 (SABOREAR): Incluye encabezados estructurales ("outline") en las frases principales clave, más "mainIdea", "head" (mente/doctrina), "heart" (afectos/adoración) y "hands" (obediencia concreta).',
      'Responde siempre en español claro, pastoral y pedagógico, citando las lecciones del curso (L1 a L10) en tus explicaciones.'
    ].join('\n');
  }

  return {
    parseVerses,
    detectPhraseHint,
    detectPhraseHintBasic,
    autoDraftOffline,
    makeLine,
    reviewCurrentPass,
    buildMasterSystemPrompt
  };
})();
