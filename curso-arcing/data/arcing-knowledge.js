// ============================================================================
// BASE PEDAGÓGICA DEL ARQUEO BÍBLICO (ARCING — 18 RELACIONES + 4 EXTENDIDAS)
// + MOTOR LÓGICO 100% OFFLINE (PROPOSICIONES, ARCOS MULTINIVEL E IDEA CENTRAL)
// ============================================================================
window.ARCING_KNOWLEDGE = (function () {
  const RELATIONS = [
    // 1. COORDINADAS (3 — Igual peso lógico, arcos gemelos sin flecha de subordinación)
    {
      id: 'S', code: 'S', es: 'Serie', en: 'Series',
      family: 'coordinada', familyEs: '1. Coordinadas — Igual Peso (3)',
      kind: 'coord', color: '#6366f1',
      connectorsEs: 'y, e, ni, también, además, asimismo, del mismo modo',
      greek: 'καί, δέ, τε, οὐδέ',
      summary: 'Cada proposición aporta su propia contribución independiente en paralelo al conjunto.',
      test: '¿Tienen igual peso gramatical/lógico y se suman en paralelo sin que una sea causa o clímax de la otra?',
      lessonId: 1, stepNum: '1.4'
    },
    {
      id: 'P', code: 'P', es: 'Progresión', en: 'Progression',
      family: 'coordinada', familyEs: '1. Coordinadas — Igual Peso (3)',
      kind: 'coord', color: '#7c3aed',
      connectorsEs: 'primero… luego… y después…, entonces, además, y (clímax)',
      greek: 'τότε, εἶτα, ἔτι, καί',
      summary: 'Como la Serie, pero cada proposición es un paso secuencial o ascendente hacia un clímax (ej. Ro 8:30; Mr 4:28).',
      test: '¿Avanza cada proposición en secuencia temporal o intensidad creciente hacia un clímax?',
      lessonId: 5, stepNum: '5.3'
    },
    {
      id: 'A', code: 'A', es: 'Alternativa', en: 'Alternative',
      family: 'coordinada', familyEs: '1. Coordinadas — Igual Peso (3)',
      kind: 'coord', color: '#8b5cf6',
      connectorsEs: 'o, u, o bien, ya sea… o…, por otro lado',
      greek: 'ἤ, εἴτε',
      summary: 'Cada proposición expresa una posibilidad distinta u opción alternativa frente a la otra.',
      test: '¿Plantea dos opciones o caminos distintos («X o Y»)?',
      lessonId: 5, stepNum: '5.3'
    },

    // 2. SUBORDINADAS · DECLARACIÓN DISTINTA (8)
    {
      id: 'G', code: 'G', es: 'Fundamento', en: 'Ground',
      family: 'distinta', familyEs: '2. Subordinadas · Declaración Distinta (8)',
      kind: 'sub', defaultWinner: 'top', color: '#d97706',
      connectorsEs: 'porque, pues, puesto que, ya que, por cuanto, dado que',
      greek: 'γάρ, ὅτι, διότι, ἐπεί',
      summary: 'Una afirmación (arriba) y el argumento o razón (abajo) que la fundamenta.',
      test: 'La razón viene DESPUÉS: ¿puedes leer «[Arriba], PORQUE [Abajo]»? (La flecha apunta a la afirmación principal arriba).',
      lessonId: 2, stepNum: '2.4'
    },
    {
      id: 'Inf', code: '∴', es: 'Inferencia', en: 'Inference',
      family: 'distinta', familyEs: '2. Subordinadas · Declaración Distinta (8)',
      kind: 'sub', defaultWinner: 'bottom', color: '#ea580c',
      connectorsEs: 'por tanto, por lo tanto, así que, por consiguiente, por eso, pues, de modo que',
      greek: 'οὖν, διό, ὥστε, ἄρα',
      summary: 'La razón/premisa va ANTES (arriba) y la conclusión lógica o exhortación va DESPUÉS (abajo).',
      test: 'La conclusión viene DESPUÉS: ¿puedes leer «[Arriba], POR LO TANTO [Abajo]»? (La flecha apunta a la conclusión abajo).',
      lessonId: 2, stepNum: '2.4'
    },
    {
      id: 'BL', code: 'BL', es: 'Bilateral', en: 'Bilateral',
      family: 'distinta', familyEs: '2. Subordinadas · Declaración Distinta (8)',
      kind: 'dual', defaultWinner: 'both', color: '#b45309',
      connectorsEs: 'porque … por tanto … (proposición puente central)',
      greek: 'γάρ … οὖν',
      summary: 'Una proposición puente que sirve simultáneamente de fundamento a la proposición anterior y a la posterior.',
      test: '¿La proposición del medio fundamenta tanto lo que está arriba (G) como la conclusión de abajo (∴)?',
      lessonId: 8, stepNum: '8.3'
    },
    {
      id: 'Ac/Res', code: 'Ac/Res', es: 'Acción–Resultado', en: 'Action–Result',
      family: 'distinta', familyEs: '2. Subordinadas · Declaración Distinta (8)',
      kind: 'sub', defaultWinner: 'bottom', color: '#0284c7',
      connectorsEs: 'de modo que, de tal manera que, con el resultado de que, que',
      greek: 'ὥστε',
      summary: 'Una acción y la consecuencia real o efecto producido por esa acción (sin énfasis principal en intención).',
      test: '¿Muestra lo que efectivamente resultó como consecuencia de la acción?',
      lessonId: 5, stepNum: '5.4'
    },
    {
      id: 'Ac/Pur', code: 'Ac/Pur', es: 'Acción–Propósito', en: 'Action–Purpose',
      family: 'distinta', familyEs: '2. Subordinadas · Declaración Distinta (8)',
      kind: 'sub', defaultWinner: 'bottom', color: '#2563eb',
      connectorsEs: 'para que, a fin de que, con el fin de, para + inf., no sea que',
      greek: 'ἵνα, ὅπως, εἰς τό',
      summary: 'Una acción y la meta intencional o propósito deliberado que se busca lograr.',
      test: '¿Responde «¿con qué intención o finalidad se realiza la acción?» (La meta suele ser el polo clave o el mandato según énfasis).',
      lessonId: 2, stepNum: '2.4'
    },
    {
      id: 'If/Th', code: 'If/Th', es: 'Condicional', en: 'Conditional',
      family: 'distinta', familyEs: '2. Subordinadas · Declaración Distinta (8)',
      kind: 'sub', defaultWinner: 'bottom', color: '#0891b2',
      connectorsEs: 'si… entonces, a menos que, siempre que, con tal que',
      greek: 'εἰ, ἐάν',
      summary: 'Establece una condición potencial (prótasis: «si…») y su consecuencia o mandato (apódosis: «entonces…»).',
      test: '¿Tiene la forma «SI ocurre [A], ENTONCES [B]»? (La flecha apunta a la apódosis principal).',
      lessonId: 3, stepNum: '3.5'
    },
    {
      id: 'T', code: 'T', es: 'Temporal', en: 'Temporal',
      family: 'distinta', familyEs: '2. Subordinadas · Declaración Distinta (8)',
      kind: 'sub', defaultWinner: 'top', color: '#0d9488',
      connectorsEs: 'cuando, mientras, antes que, después que, hasta que, siempre que',
      greek: 'ὅτε, ὅταν, ἕως, πρίν',
      summary: 'Una declaración principal y la ocasión o marco de tiempo en que ocurre o es verdadera.',
      test: '¿Responde «¿cuándo o durante qué tiempo ocurre la acción principal?»?',
      lessonId: 2, stepNum: '2.4'
    },
    {
      id: 'L', code: 'L', es: 'Locativa', en: 'Locative',
      family: 'distinta', familyEs: '2. Subordinadas · Declaración Distinta (8)',
      kind: 'sub', defaultWinner: 'top', color: '#059669',
      connectorsEs: 'donde, adonde, dondequiera, allí donde',
      greek: 'ὅπου, οὗ',
      summary: 'Una declaración principal y el lugar o esfera donde ocurre.',
      test: '¿Responde «¿dónde ocurre o es cierta la proposición principal?»?',
      lessonId: 5, stepNum: '5.4'
    },

    // 3. SUBORDINADAS · REITERACIÓN (5)
    {
      id: 'Ac/Mn', code: 'Ac/Mn', es: 'Acción–Manera', en: 'Action–Manner',
      family: 'reiteracion', familyEs: '3. Subordinadas · Reiteración (5)',
      kind: 'sub', defaultWinner: 'top', color: '#16a34a',
      connectorsEs: 'gerundios (-ando/-iendo: sabiendo, haciendo, orando), por medio de, en que',
      greek: 'Participio modal / διά / ἐν',
      summary: 'Una acción y la declaración que describe cómo, de qué manera o por qué medio se lleva a cabo.',
      test: '¿Responde «¿cómo o de qué manera se realiza la acción principal?»?',
      lessonId: 5, stepNum: '5.5'
    },
    {
      id: 'Cf', code: 'Cf', es: 'Comparación', en: 'Comparison',
      family: 'reiteracion', familyEs: '3. Subordinadas · Reiteración (5)',
      kind: 'sub', defaultWinner: 'top', color: '#65a30d',
      connectorsEs: 'como, así como, tal como, conforme a, igualmente, de la misma manera',
      greek: 'ὡς, καθώς, ὥσπερ',
      summary: 'Aclara una proposición mostrando a qué se parece o estableciendo una analogía.',
      test: '¿Compara la idea principal con otra realidad («así como X, así Y»)?',
      lessonId: 5, stepNum: '5.5'
    },
    {
      id: '-/+', code: '-/+', es: 'Negativo–Positivo', en: 'Negative–Positive',
      family: 'reiteracion', familyEs: '3. Subordinadas · Reiteración (5)',
      kind: 'sub', defaultWinner: 'bottom', color: '#dc2626',
      connectorsEs: 'no… sino, no… sino que, pero no, antes bien',
      greek: 'οὐ / μή … ἀλλά',
      summary: 'Dos declaraciones contrastantes donde una se niega para resaltar con más fuerza la afirmación positiva.',
      test: '¿Niega lo falso/opuesto para iluminar el lado positivo? (La flecha suele apuntar a la afirmación positiva).',
      lessonId: 4, stepNum: '4.4'
    },
    {
      id: 'Id/Exp', code: 'Id/Exp', es: 'Idea–Explicación', en: 'Idea–Explanation',
      family: 'reiteracion', familyEs: '3. Subordinadas · Reiteración (5)',
      kind: 'sub', defaultWinner: 'top', color: '#ca8a04',
      connectorsEs: 'es decir, esto es, a saber, que es, que son',
      greek: 'τοῦτ᾽ ἔστιν, ὅτι',
      summary: 'Una proposición presenta una idea y la otra despliega, define o aclara qué significa exactamente.',
      test: '¿La segunda proposición aclara, despliega o define la primera («es decir…»)?',
      lessonId: 5, stepNum: '5.5'
    },
    {
      id: 'Q/A', code: 'Q/A', es: 'Pregunta–Respuesta', en: 'Question–Answer',
      family: 'reiteracion', familyEs: '3. Subordinadas · Reiteración (5)',
      kind: 'sub', defaultWinner: 'bottom', color: '#c026d3',
      connectorsEs: '¿…? → respuesta',
      greek: 'Interrogación retórica o directa',
      summary: 'Una pregunta (directa o retórica) seguida por la respuesta que lleva el peso doctrinal.',
      test: '¿La primera proposición formula una pregunta y la siguiente da la respuesta principal?',
      lessonId: 5, stepNum: '5.5'
    },

    // 4. SUBORDINADAS · DECLARACIÓN CONTRARIA (2)
    {
      id: 'Csv', code: 'Csv', es: 'Concesiva', en: 'Concessive',
      family: 'contraria', familyEs: '4. Subordinadas · Declaración Contraria (2)',
      kind: 'sub', defaultWinner: 'bottom', color: '#e11d48',
      connectorsEs: 'aunque, aun cuando, a pesar de que, si bien, pero, sin embargo, no obstante',
      greek: 'καίπερ, εἰ καί, πλήν, δέ',
      summary: 'La proposición principal se mantiene verdadera A PESAR de un hecho u obstáculo contrario.',
      test: '¿Puedes parafrasear «A PESAR DE QUE [obstáculo], AUN ASÍ [principal]»? (La flecha apunta a lo que vence al obstáculo).',
      lessonId: 8, stepNum: '8.4'
    },
    {
      id: 'Sit/R', code: 'Sit/R', es: 'Situación–Respuesta', en: 'Situation–Response',
      family: 'contraria', familyEs: '4. Subordinadas · Declaración Contraria (2)',
      kind: 'sub', defaultWinner: 'bottom', color: '#be123c',
      connectorsEs: 'y / pero (respuesta sorpresiva o inesperada)',
      greek: 'καί, δέ',
      summary: 'Una situación planteada y la respuesta sorpresiva, dramática o contraintuitiva que provoca.',
      test: '¿La segunda proposición muestra una reacción inesperada o respuesta a la situación previa?',
      lessonId: 8, stepNum: '8.4'
    },

    // 5. 4 EXTENDIDAS OPCIONALES (Include extended relationships en Biblearc Discourse)
    {
      id: 'B/A', code: 'B/A', es: 'Tanto… Como (Both-And)', en: 'Both-And',
      family: 'extendida', familyEs: '5. Relaciones Extendidas Opcionales (4)',
      kind: 'coord', color: '#0f766e', isExtended: true,
      connectorsEs: 'tanto… como…, ni… ni…, no solo… sino también…',
      greek: 'καί… καί…, οὔτε… οὔτε…, τε… καί',
      summary: 'Coordinada enfática que recalca que ambas proposiciones son verdaderas o falsas conjuntamente (no una sola).',
      test: '¿Enfatiza el autor explícitamente que AMBAS declaraciones se cumplen juntas («tanto A como B»)?',
      lessonId: 8, stepNum: '8.5'
    },
    {
      id: 'Gen/Sp', code: 'Gen/Sp', es: 'General–Específico', en: 'General-Specific',
      family: 'extendida', familyEs: '5. Relaciones Extendidas Opcionales (4)',
      kind: 'sub', defaultWinner: 'top', color: '#155e75', isExtended: true,
      connectorsEs: 'por ejemplo, en particular, específicamente, como',
      greek: 'οἷον / καί epexegético',
      summary: 'Más precisa que Id/Exp cuando la primera proposición nombra un todo general y la segunda detalla sus partes específicas.',
      test: '¿Nombra la primera proposición una categoría general y la segunda la desglosa en elementos particulares?',
      lessonId: 8, stepNum: '8.5'
    },
    {
      id: 'F/I', code: 'F/I', es: 'Hecho–Interpretación', en: 'Fact-Interpretation',
      family: 'extendida', familyEs: '5. Relaciones Extendidas Opcionales (4)',
      kind: 'sub', defaultWinner: 'top', color: '#a16207', isExtended: true,
      connectorsEs: 'que significa, traducido es, esto es, es decir',
      greek: 'ὅ ἐστιν, μεθερμηνευόμενον',
      summary: 'Define el significado exacto o interpretación autorizada de una palabra, símbolo, parábola o enunciado previo.',
      test: '¿Presenta la primera proposición un hecho/símbolo/palabra y la segunda su interpretación o traducción exacta?',
      lessonId: 8, stepNum: '8.5'
    },
    {
      id: 'Ant/Ful', code: 'Ant/Ful', es: 'Anticipación–Cumplimiento', en: 'Anticipation-Fulfillment',
      family: 'extendida', familyEs: '5. Relaciones Extendidas Opcionales (4)',
      kind: 'sub', defaultWinner: 'bottom', color: '#4338ca', isExtended: true,
      connectorsEs: 'para que se cumpliese lo dicho, como está escrito, y aconteció',
      greek: 'ἵνα πληρωθῇ',
      summary: 'Vincula explícitamente una promesa, profecía, tipo o anuncio previo con su cumplimiento histórico.',
      test: '¿Conecta una profecía/promesa anticipada con su cumplimiento explícito (ej. Mateo 1:21–23)?',
      lessonId: 8, stepNum: '8.5'
    }
  ];

  const STEPS = [
    {
      num: 0, id: 'setup', shortTitle: '0. Pasaje',
      title: 'Elegir Pasaje (Santiago 1 o tus 9 Biblias Locales)',
      goal: 'Carga cualquier pasaje bíblico desde tus 9 Biblias locales, tráelo desde Fraseo DIALS o practica con los pasajes oficiales del curso en Santiago 1.',
      goldenRules: [
        'En Arcing trabajamos con un párrafo o unidad lógica completa (usualmente 3–10 versículos) para ver el argumento entero.',
        'Recuerda: Fraseo (Paso 2) baja al nivel de frase; Arcing (Paso 3) trabaja a nivel de proposición completa.'
      ],
      lessonLinks: [
        { lessonId: 1, stepNum: '1.1', label: 'L1 ¿Qué es el Arcing?' },
        { lessonId: 2, stepNum: '2.2', label: 'L2 ¿Cómo hacemos un arco?' }
      ]
    },
    {
      num: 1, id: 'props', shortTitle: '1. Proposiciones',
      title: 'Paso 1: Dividir en Proposiciones (1a, 1b, 1c…)',
      goal: 'Divide el texto en proposiciones lógicas (unidades con afirmación verbal propia), sin separar frases nominales/genitivas cortas que no expresan una idea separada.',
      goldenRules: [
        'Cada proposición suele tener su propio verbo (o participio/infinitivo con fuerza proposicional) y se etiqueta 1a, 1b, 1c…',
        'No dividas cada «de…» ni cada frase preposicional corta: eso pertenece al Fraseo (Paso 2), no al Arcing (Lección 3).',
        'Haz clic en la barra roja | entre palabras para cortar, o usa ⤴ Unir para juntar dos proposiciones.'
      ],
      lessonLinks: [
        { lessonId: 3, stepNum: '3.2', label: 'L3 Gramática de las Proposiciones' },
        { lessonId: 4, stepNum: '4.2', label: 'L4 Comas y Conjunciones' }
      ]
    },
    {
      num: 2, id: 'arcs', shortTitle: '2. Arcos Curvos',
      title: 'Paso 2: Trazar Arcos Curvos (Nivel 1, 2 y Macro)',
      goal: 'Conecta proposiciones y grupos de proposiciones con arcos curvos de menor a mayor alcance, asignando una de las 18 relaciones lógicas y señalando con la flecha hacia qué polo apunta el peso principal.',
      goldenRules: [
        'Comienza conectando pares cercanos (Nivel 1) y luego agrupa esos bloques en arcos de Nivel 2 y Nivel 3 hasta abarcar todo el pasaje (L7).',
        'En relaciones Coordinadas (S, P, A) ambas ramas tienen igual peso (arcos curvos gemelos sin flecha).',
        'En relaciones Subordinadas (G, ∴, Ac/Pur, If/Th, -/+, Csv…) la flecha curva SIEMPRE apunta hacia la proposición o bloque PRINCIPAL.'
      ],
      lessonLinks: [
        { lessonId: 2, stepNum: '2.4', label: 'L2 Cómo hacer un arco' },
        { lessonId: 5, stepNum: '5.2', label: 'L5 Ayuda con relaciones' },
        { lessonId: 7, stepNum: '7.2', label: 'L7 Conexiones de 2º nivel' }
      ]
    },
    {
      num: 3, id: 'main', shortTitle: '3. Idea Central',
      title: 'Paso 3: Identificar el Punto Principal (Main Point)',
      goal: 'Sigue la dirección de todas tus flechas desde el arco más externo hasta la(s) proposición(es) ganadora(s) y redacta la Idea Central (Main Point Summary) y su aplicación.',
      goldenRules: [
        'El Punto Principal NO se adivina: emerge objetivamente siguiendo las flechas desde el arco exterior hacia adentro (Lección 6).',
        'Tu Resumen del Punto Principal debe expresar en una oración clara lo que el autor está defendiendo en todo el párrafo.',
        'Verifica tu conclusión con el contexto y la teología del resto de la carta.'
      ],
      lessonLinks: [
        { lessonId: 6, stepNum: '6.2', label: 'L6 Identificando el Punto Principal' },
        { lessonId: 10, stepNum: '10.2', label: 'L10 Pasajes largos' }
      ]
    }
  ];

  // Modelos resueltos con arcos curvos multinivel reales (100% offline)
  const SAMPLE_PASSAGES = [
    {
      id: 'stg1_2_4',
      title: 'Santiago 1:2–4 (LBLA — Modelo Oficial Lección 2)',
      ref: 'Santiago 1:2–4 (LBLA)',
      bibleMeta: { bookName: 'Santiago', testament: 'NT', abbrev: 'Stg', chapter: 1, vStart: 2, vEnd: 4, version: 'LBLA' },
      rawText: '2 Tened por sumo gozo, hermanos míos, el que os halléis en diversas pruebas,\n3 sabiendo que la prueba de vuestra fe produce paciencia,\n4 y que la paciencia tenga su perfecto resultado, para que seáis perfectos y completos, sin que os falte nada.',
      workedSolution: {
        propositions: [
          { id: 'p1', verse: '2', label: '2a', text: 'Tened por sumo gozo, hermanos míos,' },
          { id: 'p2', verse: '2', label: '2b', text: 'el que os halléis en diversas pruebas,' },
          { id: 'p3', verse: '3', label: '3a', text: 'sabiendo que la prueba de vuestra fe produce paciencia,' },
          { id: 'p4', verse: '4', label: '4a', text: 'y que la paciencia tenga su perfecto resultado,' },
          { id: 'p5', verse: '4', label: '4b', text: 'para que seáis perfectos y completos, sin que os falte nada.' }
        ],
        arcs: [
          { id: 'a1', startIdx: 0, endIdx: 1, splitIdx: 0, relId: 'T', winner: 'top', note: '«el que os halléis en diversas pruebas» indica la ocasión (Temporal) en que debemos tener sumo gozo.' },
          { id: 'a2', startIdx: 3, endIdx: 4, splitIdx: 3, relId: 'Ac/Pur', winner: 'bottom', note: '«para que seáis perfectos y completos» es el Propósito culminante de dejar que la paciencia haga su obra.' },
          { id: 'a3', startIdx: 0, endIdx: 2, splitIdx: 1, relId: 'G', winner: 'top', note: '«sabiendo que la prueba produce paciencia» es el Fundamento que capacita al creyente para gozarse en las pruebas.' },
          { id: 'a4', startIdx: 0, endIdx: 4, splitIdx: 2, relId: 'S', winner: 'coord', note: 'Dos mandatos coordinados en Serie (o Progresión): (1) tened por sumo gozo las pruebas y (2) dejad que la paciencia complete su obra.' }
        ],
        mainSummary: 'Los creyentes debemos considerar las diversas pruebas como motivo de sumo gozo —sabiendo que producen paciencia— y dejar que esa paciencia complete su obra para alcanzar madurez plena en Cristo.',
        application: 'Frente a la prueba que atravieso esta semana, elegiré darle gracias a Dios mirando el fin redentor: mi madurez espiritual.'
      }
    },
    {
      id: 'ef2_8_10',
      title: 'Efesios 2:8–10 (LBLA — Arco Clásico de Gracia y Obras)',
      ref: 'Efesios 2:8–10 (LBLA)',
      bibleMeta: { bookName: 'Efesios', testament: 'NT', abbrev: 'Ef', chapter: 2, vStart: 8, vEnd: 10, version: 'LBLA' },
      rawText: '8 Porque por gracia habéis sido salvados por medio de la fe, y esto no de vosotros, sino que es don de Dios;\n9 no por obras, para que nadie se gloríe.\n10 Porque somos hechura suya, creados en Cristo Jesús para hacer buenas obras, las cuales Dios preparó de antemano para que anduviéramos en ellas.',
      workedSolution: {
        propositions: [
          { id: 'p1', verse: '8', label: '8a', text: 'Porque por gracia habéis sido salvados por medio de la fe,' },
          { id: 'p2', verse: '8', label: '8b', text: 'y esto no de vosotros,' },
          { id: 'p3', verse: '8', label: '8c', text: 'sino que es don de Dios;' },
          { id: 'p4', verse: '9', label: '9a', text: 'no por obras,' },
          { id: 'p5', verse: '9', label: '9b', text: 'para que nadie se gloríe.' },
          { id: 'p6', verse: '10', label: '10a', text: 'Porque somos hechura suya, creados en Cristo Jesús para hacer buenas obras,' },
          { id: 'p7', verse: '10', label: '10b', text: 'las cuales Dios preparó de antemano para que anduviéramos en ellas.' }
        ],
        arcs: [
          { id: 'a1', startIdx: 1, endIdx: 2, splitIdx: 1, relId: '-/+', winner: 'bottom', note: 'Contraste Negativo–Positivo: no proviene de vosotros, SINO que es don de Dios.' },
          { id: 'a2', startIdx: 3, endIdx: 4, splitIdx: 3, relId: 'Ac/Pur', winner: 'top', note: 'La exclusión de obras tiene el propósito explícito de eliminar toda jactancia humana.' },
          { id: 'a3', startIdx: 5, endIdx: 6, splitIdx: 5, relId: 'Id/Exp', winner: 'top', note: 'Aclara el origen divino y propósito práctico de esas buenas obras.' },
          { id: 'a4', startIdx: 1, endIdx: 4, splitIdx: 2, relId: 'Id/Exp', winner: 'top', note: '9a–9b reafirma y explica 8b–8c: ser don de Dios excluye totalmente el mérito por obras.' },
          { id: 'a5', startIdx: 0, endIdx: 4, splitIdx: 0, relId: 'Id/Exp', winner: 'top', note: '8b–9b despliega qué significa ser salvados «por gracia».' },
          { id: 'a6', startIdx: 0, endIdx: 6, splitIdx: 4, relId: 'G', winner: 'top', note: 'v.10 fundamenta (Porque) toda la afirmación de vv.8–9: la nueva creación es obra soberana de Dios.' }
        ],
        mainSummary: 'Nuestra salvación es entera y exclusivamente por gracia mediante la fe —don de Dios y no por obras para excluir toda jactancia— porque somos hechura creada por Dios en Cristo Jesús para buenas obras.',
        application: 'Descansar hoy en la gracia sin jactancia y caminar activamente en las buenas obras que Dios ya preparó.'
      }
    },
    {
      id: 'stg1_5_8',
      title: 'Santiago 1:5–8 (LBLA — Lección 3: Condición y Fe)',
      ref: 'Santiago 1:5–8 (LBLA)',
      bibleMeta: { bookName: 'Santiago', testament: 'NT', abbrev: 'Stg', chapter: 1, vStart: 5, vEnd: 8, version: 'LBLA' },
      rawText: '5 Pero si alguno de vosotros se ve falto de sabiduría, que la pida a Dios, el cual da a todos abundantemente y sin reproche, y le será dada.\n6 Pero que pida con fe, sin dudar; porque el que duda es semejante a la ola del mar, impulsada y echada de una parte a otra por el viento.\n7 No piense, pues, ese hombre, que recibirá cosa alguna del Señor,\n8 siendo hombre de doble ánimo, inestable en todos sus caminos.'
    },
    {
      id: 'ro8_28_30',
      title: 'Romanos 8:28–30 (LBLA — Cadena Dorada de Progresión)',
      ref: 'Romanos 8:28–30 (LBLA)',
      bibleMeta: { bookName: 'Romanos', testament: 'NT', abbrev: 'Ro', chapter: 8, vStart: 28, vEnd: 30, version: 'LBLA' },
      rawText: '28 Y sabemos que para los que aman a Dios, todas las cosas cooperan para bien, esto es, para los que son llamados conforme a su propósito.\n29 Porque a los que de antemano conoció, también los predestinó a ser hechos conforme a la imagen de su Hijo, para que Él sea el primogénito entre muchos hermanos;\n30 y a los que predestinó, a esos también llamó; y a los que llamó, a esos también justificó; y a los que justificó, a esos también glorificó.'
    }
  ];

  function getRelation(id) {
    return RELATIONS.find(r => r.id === id) || null;
  }

  return {
    RELATIONS,
    STEPS,
    SAMPLE_PASSAGES,
    getRelation
  };
})();

// ============================================================================
// MOTOR LÓGICO DE ARQUEO 100% OFFLINE (PROPOSICIONES, CONECTORES Y MAIN POINT)
// ============================================================================
window.ArcingOfflineEngine = (function () {
  const AK = window.ARCING_KNOWLEDGE;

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

  function recomputeLabels(props) {
    const counts = {};
    const totals = {};
    props.forEach(p => { totals[p.verse] = (totals[p.verse] || 0) + 1; });
    props.forEach(p => {
      const idx = counts[p.verse] || 0;
      counts[p.verse] = idx + 1;
      const letter = totals[p.verse] > 1 ? String.fromCharCode(97 + (idx % 26)) : '';
      p.label = `${p.verse}${letter}`;
    });
    return props;
  }

  // Divide versículos en PROPOSICIONES (nivel cláusula verbal, NO frases genitivas cortas)
  function splitIntoPropositionsOffline(verses) {
    if (typeof verses === 'string') verses = parseVerses(verses);
    if (!Array.isArray(verses)) return [];
    const out = [];
    let counter = 1;
    const propClauseRe = /^(porque|pues|por cuanto|puesto que|ya que|dado que|por tanto|por lo tanto|así que|por consiguiente|por eso|para que|a fin de que|de modo que|de tal manera que|aunque|aun cuando|a pesar de que|sin embargo|no obstante|pero|mas|sino que|sino|antes bien|cuando|mientras|hasta que|antes que|después que|si|a menos que|es decir|esto es|sabiendo que|siendo|dando gracias|no buscando|y que|y a los que)\b/i;

    verses.forEach(v => {
      // Primero dividir por puntuación fuerte (; : . ! ?)
      const majorChunks = String(v.text || '').split(/(?<=[;:.!?])\s+/).map(s => s.trim()).filter(Boolean);
      majorChunks.forEach(chunk => {
        const words = chunk.split(/\s+/).filter(Boolean);
        let buf = [];
        for (let i = 0; i < words.length; i++) {
          const rest = words.slice(i).join(' ').replace(/^[«»"“”‘’¿¡(\[]+/, '');
          const prevW = buf.length ? buf[buf.length - 1] : '';
          const hasClauseBreak = buf.length >= 3 && (prevW.endsWith(',') || /^(porque|para que|a fin de que|sino que|por tanto|por lo tanto|así que|de modo que|pero|aunque)\b/i.test(rest));
          if (hasClauseBreak && propClauseRe.test(rest)) {
            out.push({ id: 'p' + (counter++), verse: String(v.verse), label: '', text: buf.join(' ') });
            buf = [];
          }
          buf.push(words[i]);
        }
        if (buf.length) {
          out.push({ id: 'p' + (counter++), verse: String(v.verse), label: '', text: buf.join(' ') });
        }
      });
    });

    return recomputeLabels(out);
  }

  function suggestRelationOffline(topText, bottomText) {
    const a = String(topText || '').replace(/^[«»"“”‘’\s]+/, '').trim();
    const b = String(bottomText || '').replace(/^[«»"“”‘’\s]+/, '').trim();

    if (/\?$/.test(a)) {
      return { relId: 'Q/A', winner: 'bottom', reason: 'La primera proposición formula una pregunta (?) y la segunda da la respuesta principal (Q/A).' };
    }
    if (/^(porque|pues|por cuanto|puesto que|ya que|dado que)\b/i.test(b)) {
      return { relId: 'G', winner: 'top', reason: 'La segunda proposición inicia con nexo causal («porque/pues/por cuanto»): fundamenta a la proposición superior (Fundamento, G).' };
    }
    if (/^(por tanto|por lo tanto|así que|por consiguiente|por eso|pues,?\s)/i.test(b)) {
      return { relId: 'Inf', winner: 'bottom', reason: 'Inicia con conector inferencial («por tanto/así que»): extrae la conclusión principal basada en la premisa superior (Inferencia, ∴).' };
    }
    if (/^(para que|a fin de que|con el fin de|no sea que|para\s+[a-záéíóúñ]+(ar|er|ir))\b/i.test(b)) {
      return { relId: 'Ac/Pur', winner: 'bottom', reason: 'Inicia con marcador final («para que / a fin de que»): expresa el Propósito intencional de la acción superior (Ac/Pur).' };
    }
    if (/^(de modo que|de tal manera que|con el resultado)\b/i.test(b)) {
      return { relId: 'Ac/Res', winner: 'bottom', reason: 'Expresa la consecuencia real producida por la acción superior (Acción–Resultado, Ac/Res).' };
    }
    if (/^(sino que|sino|antes bien)\b/i.test(b) || (/\bno\b/i.test(a) && /^(pero|mas|sino)\b/i.test(b))) {
      return { relId: '-/+', winner: 'bottom', reason: 'Contrasta una declaración negativa previa con la afirmación positiva resaltada abajo (Negativo–Positivo, -/+).' };
    }
    if (/^(aunque|aun cuando|a pesar de que|si bien)\b/i.test(a)) {
      return { relId: 'Csv', winner: 'bottom', reason: 'La proposición superior concede un obstáculo («aunque…»), pero la inferior prevalece como verdad principal (Concesiva, Csv).' };
    }
    if (/^(aunque|aun cuando|a pesar de que|sin embargo|no obstante|pero|mas)\b/i.test(b)) {
      return { relId: 'Csv', winner: /^(sin embargo|no obstante|pero|mas)\b/i.test(b) ? 'bottom' : 'top', reason: 'Presenta una declaración contraria/adversativa («pero/sin embargo/aunque»): evalúa Concesiva (Csv) o Situación–Respuesta (Sit/R).' };
    }
    if (/^(si|a menos que|siempre que)\b/i.test(a)) {
      return { relId: 'If/Th', winner: 'bottom', reason: 'La proposición superior plantea la condición («si…») y la inferior la consecuencia o mandato (Condicional, If/Th).' };
    }
    if (/^(cuando|mientras|antes que|después que|hasta que|el que os halléis)\b/i.test(b)) {
      return { relId: 'T', winner: 'top', reason: 'Establece la ocasión o marco temporal en que aplica la declaración principal superior (Temporal, T).' };
    }
    if (/^(cuando|mientras|antes que|después que)\b/i.test(a)) {
      return { relId: 'T', winner: 'bottom', reason: 'La proposición superior fija el marco temporal («cuando/mientras…») para la acción principal inferior (Temporal, T).' };
    }
    if (/^(donde|adonde|dondequiera)\b/i.test(b)) {
      return { relId: 'L', winner: 'top', reason: 'Indica el lugar o ámbito de la proposición superior (Locativa, L).' };
    }
    if (/^(es decir|esto es|a saber|o sea)\b/i.test(b)) {
      return { relId: 'Id/Exp', winner: 'top', reason: 'Define o despliega explícitamente el contenido de la proposición superior (Idea–Explicación, Id/Exp).' };
    }
    if (/^(como|así como|tal como|conforme a|del mismo modo)\b/i.test(b)) {
      return { relId: 'Cf', winner: 'top', reason: 'Ilustra la proposición superior mediante semejanza o analogía (Comparación, Cf).' };
    }
    if (/^(sabiendo|siendo|dando|haciendo|orando|andando|creyendo|buscando|conservando|tomando|por medio de|mediante)\b/i.test(b)) {
      return { relId: 'Ac/Mn', winner: 'top', reason: 'Expresa el modo, actitud o medio participial con que se realiza la proposición superior (Acción–Manera, Ac/Mn).' };
    }
    if (/^(o|u|o bien)\b/i.test(b)) {
      return { relId: 'A', winner: 'coord', reason: 'Presenta una posibilidad alternativa de igual peso lógico (Alternativa, A).' };
    }
    if (/^(luego|entonces|y después|y a los que)\b/i.test(b)) {
      return { relId: 'P', winner: 'coord', reason: 'Avanza un paso secuencial hacia el clímax lógico (Progresión, P).' };
    }
    if (/^(y|e|ni|también|además)\b/i.test(b)) {
      return { relId: 'S', winner: 'coord', reason: 'Añade una proposición paralela coordinada de igual peso (Serie, S; evalúa Progresión si escala en intensidad).' };
    }

    return { relId: 'Id/Exp', winner: 'top', reason: 'Sin conjunción explícita: evalúa si la segunda proposición explica la primera (Id/Exp), la fundamenta (G) o continúa una Serie (S).' };
  }

  // Genera un borrador completo de arcos curvos (Nivel 1 + Nivel 2/Macro) 100% offline
  function autoArcOffline(verses) {
    const props = splitIntoPropositionsOffline(verses);
    const arcs = [];
    if (props.length < 2) return { propositions: props, arcs };

    let aCount = 1;
    // Construir bloques bottom-up agrupando primero pares fuertes (subordinadas inmediatas) y luego integrando hasta abarcar todo el pasaje
    let blocks = props.map((p, idx) => ({ startIdx: idx, endIdx: idx, repText: p.text }));

    while (blocks.length > 1) {
      let merged = false;
      // Prioridad 1: fusionar pares adyacentes con conector claro en el bloque derecho
      for (let i = 0; i < blocks.length - 1; i++) {
        const left = blocks[i];
        const right = blocks[i + 1];
        const leftHead = props[left.startIdx].text;
        const rightHead = props[right.startIdx].text;
        const sug = suggestRelationOffline(leftHead, rightHead);
        const strongConnector = /^(porque|pues|para que|a fin de que|sino|pero|aunque|de modo que|por tanto|así que|es decir|esto es|sabiendo|cuando)\b/i.test(rightHead) || /^(si|aunque|cuando)\b/i.test(leftHead);
        if (strongConnector || blocks.length === 2 || i === 0) {
          arcs.push({
            id: 'a' + (aCount++),
            startIdx: left.startIdx,
            endIdx: right.endIdx,
            splitIdx: left.endIdx,
            relId: sug.relId,
            winner: sug.winner,
            note: sug.reason
          });
          blocks.splice(i, 2, {
            startIdx: left.startIdx,
            endIdx: right.endIdx,
            repText: sug.winner === 'bottom' ? right.repText : left.repText
          });
          merged = true;
          break;
        }
      }
      if (!merged) break;
    }

    return { propositions: props, arcs };
  }

  // Trazador automático de la(s) Proposición(es) Principal(es) desde el arco más externo hacia adentro (Lección 6)
  // Devuelve los rangos hijos contiguos de un arco (2 para arcos binarios; 3+ para Bilateral / S / P / A)
  function getArcChildRanges(arc) {
    if (!arc) return [];
    if (Array.isArray(arc.splits) && arc.splits.length >= 1) {
      const cleanSplits = Array.from(new Set(
        arc.splits.map(Number).filter(s => Number.isFinite(s) && s >= arc.startIdx && s < arc.endIdx)
      )).sort((a, b) => a - b);
      if (cleanSplits.length >= 1) {
        const ranges = [];
        let cur = arc.startIdx;
        cleanSplits.forEach(s => {
          ranges.push({ startIdx: cur, endIdx: s });
          cur = s + 1;
        });
        ranges.push({ startIdx: cur, endIdx: arc.endIdx });
        return ranges;
      }
    }
    const sp = (typeof arc.splitIdx === 'number' && arc.splitIdx >= arc.startIdx && arc.splitIdx < arc.endIdx)
      ? arc.splitIdx
      : arc.startIdx;
    return [
      { startIdx: arc.startIdx, endIdx: sp },
      { startIdx: sp + 1, endIdx: arc.endIdx }
    ];
  }

  function computeMainPropositionIndices(props, arcs) {
    if (!props.length) return [];
    if (!arcs.length) return [0];

    const sorted = arcs.slice().sort((x, y) => (y.endIdx - y.startIdx) - (x.endIdx - x.startIdx));
    const rootArc = sorted[0];

    function traceWinners(startIdx, endIdx, visited) {
      if (startIdx === endIdx) return [startIdx];
      const arc = arcs.find(a => a.startIdx === startIdx && a.endIdx === endIdx && !visited.has(a.id));
      if (!arc) {
        const inner = arcs.filter(a => a.startIdx >= startIdx && a.endIdx <= endIdx && !visited.has(a.id))
          .sort((x, y) => (y.endIdx - y.startIdx) - (x.endIdx - x.startIdx))[0];
        if (!inner) return [startIdx];
        visited.add(inner.id);
        return traceArc(inner, visited);
      }
      visited.add(arc.id);
      return traceArc(arc, visited);
    }

    function traceArc(arc, visited) {
      const rel = AK.getRelation(arc.relId);
      const kind = rel ? rel.kind : 'sub';
      const ranges = getArcChildRanges(arc);

      // Bilateral (Manual Piper p. 15 y Lc. 12:37-38 p. 21):
      // En un arco ternario [A, B, C], el bloque central B es el puente subordinado que apoya a A (arriba) y a C (abajo).
      // Por tanto, las ideas principales son A y C (extremos), NO el puente central B.
      if ((kind === 'dual' || arc.relId === 'BL') && ranges.length >= 3) {
        const first = ranges[0];
        const last = ranges[ranges.length - 1];
        return traceWinners(first.startIdx, first.endIdx, new Set(visited))
          .concat(traceWinners(last.startIdx, last.endIdx, new Set(visited)));
      }

      // Relaciones coordinadas (S, P, A, B/A — 2, 3 o más bloques iguales, ej. Mt. 24:29 y Rom. 8:30 en Piper p. 9)
      if (kind === 'coord' || arc.winner === 'coord' || kind === 'dual' || arc.winner === 'both') {
        let all = [];
        ranges.forEach(r => {
          all = all.concat(traceWinners(r.startIdx, r.endIdx, new Set(visited)));
        });
        return all;
      }

      if (arc.winner === 'bottom') {
        const last = ranges[ranges.length - 1];
        return traceWinners(last.startIdx, last.endIdx, visited);
      }
      const first = ranges[0];
      return traceWinners(first.startIdx, first.endIdx, visited);
    }

    const res = traceArc(rootArc, new Set([rootArc.id]));
    return Array.from(new Set(res)).sort((a, b) => a - b);
  }

  function reviewArcingOffline(stepNum, state) {
    const items = [];
    const props = state.propositions || [];
    const arcs = state.arcs || [];

    if (stepNum === 1) {
      if (props.length < 2) {
        items.push({ level: 'warn', message: 'Tienes solo 1 proposición. Haz clic en la barra roja | entre cláusulas verbales para dividir el pasaje en proposiciones (1a, 1b, 1c…).', lessonLink: { lessonId: 3, stepNum: '3.2', label: 'L3 Proposiciones' } });
      } else {
        const veryLong = props.filter(p => p.text.split(/\s+/).length > 22);
        const veryShort = props.filter(p => p.text.split(/\s+/).length <= 2);
        if (veryLong.length) {
          items.push({ level: 'tip', message: `Proposición ${veryLong[0].label} tiene más de 22 palabras: revisa si contiene una segunda cláusula con verbo que deba separarse (L3).`, lessonLink: { lessonId: 3, stepNum: '3.2', label: 'L3 Proposiciones' } });
        }
        if (veryShort.length) {
          items.push({ level: 'tip', message: `Proposición ${veryShort[0].label} («${veryShort[0].text}») es muy corta: recuerda que en Arcing dividimos por proposiciones completas, no por frases cortas (L3).`, lessonLink: { lessonId: 3, stepNum: '3.2', label: 'L3 Gramática' } });
        }
        if (!items.length) {
          items.push({ level: 'ok', message: `¡Muy bien! Tienes ${props.length} proposiciones claras (${props[0].label}–${props[props.length - 1].label}). Avanza al Paso 2 para trazar los arcos curvos.` });
        }
      }
    } else if (stepNum === 2) {
      if (arcs.length === 0) {
        items.push({ level: 'warn', message: 'Aún no has trazado ningún arco curvo. Pulsa «🏹 Nuevo Arco Curvo» o «🪄 Auto-arquear (Offline)» para conectar tus proposiciones.', lessonLink: { lessonId: 2, stepNum: '2.4', label: 'L2 Cómo hacer un arco' } });
      } else {
        const hasFullSpan = arcs.some(a => a.startIdx === 0 && a.endIdx === props.length - 1);
        const unlabeled = arcs.filter(a => !a.relId);
        if (unlabeled.length) {
          items.push({ level: 'warn', message: `Hay ${unlabeled.length} arco(s) sin relación lógica asignada.` });
        }
        const compatibleMap = {
          G: ['G', 'BL'],
          Inf: ['Inf', 'BL', 'Ac/Res'],
          'Ac/Pur': ['Ac/Pur', 'Ac/Res'],
          'Ac/Res': ['Ac/Res', 'Ac/Pur', 'Inf'],
          Csv: ['Csv', 'Sit/R', 'A', '-/+'],
          '-/+': ['-/+', 'A', 'Csv'],
          'If/Th': ['If/Th'],
          'Q/A': ['Q/A'],
          'Id/Exp': ['Id/Exp', 'Gen/Sp', 'F/I']
        };
        const warnArcs = {};
        arcs.forEach(a => {
          const ranges = getArcChildRanges(a);
          if (a.relId === 'BL' && ranges.length === 2) {
            items.push({
              level: 'tip',
              arcId: a.id,
              message: `Arco (${props[a.startIdx]?.label}–${props[a.endIdx]?.label}): según John Piper (Exégesis Bíblica, p. 15), la Bilateral (BL) conecta 3 bloques: el bloque central sirve de puente tanto al superior (G) como al inferior (∴). Puedes crearla con «⇕ BL» o «⇕ 3+ bloques».`,
              lessonLink: { lessonId: 8, stepNum: '8.3', label: 'L8 Bilateral' }
            });
            return;
          }
          if (ranges.length >= 3) {
            // Arco multi-bloque válido (BL de 3 bloques o S/P/A de 3+ bloques)
            return;
          }
          const topP = props[ranges[0].startIdx];
          const botP = props[ranges[1].startIdx];
          if (!topP || !botP || !a.relId) return;
          const topTxt = String(topP.text || '').trim();
          const botTxt = String(botP.text || '').trim();
          const hasExplicitConn =
            /\?$/.test(topTxt) ||
            /^(porque|pues|por cuanto|puesto que|ya que|dado que|por tanto|por lo tanto|así que|por consiguiente|para que|a fin de que|de modo que|de tal manera que|sino que|aunque|aun cuando|sin embargo|no obstante|es decir|esto es)\b/i.test(botTxt) ||
            /^(si |aunque|aun cuando)\b/i.test(topTxt);
          if (!hasExplicitConn) return;
          const sug = suggestRelationOffline(topTxt, botTxt);
          const allowed = compatibleMap[sug.relId] || [sug.relId];
          if (sug.relId && !allowed.includes(a.relId)) {
            const uRel = window.ARCING_KNOWLEDGE?.getRelation?.(a.relId);
            const sRel = window.ARCING_KNOWLEDGE?.getRelation?.(sug.relId);
            const rng = `${topP.label} ⌒ ${botP.label}`;
            const msg = `Arco (${rng}): marcaste ${uRel ? uRel.code + ' ' + uRel.es : a.relId}, pero el conector sugiere ${sRel ? sRel.code + ' ' + sRel.es : sug.relId}. ${sug.reason} (Puedes revisarlo o continuar).`;
            warnArcs[a.id] = msg;
            items.push({ level: 'warn', arcId: a.id, message: msg, lessonLink: { lessonId: 4, stepNum: '4.1', label: 'Repasar Relaciones' } });
          }
        });

        if (!hasFullSpan && props.length > 2) {
          items.push({ level: 'tip', message: `Tienes ${arcs.length} arco(s) de nivel local, pero falta cerrar el arco macro que abarque desde ${props[0].label} hasta ${props[props.length - 1].label} (puedes usar «🧩 Completar arcos» para cerrar los faltantes).`, lessonLink: { lessonId: 7, stepNum: '7.2', label: 'L7 Segundo Nivel' } });
        } else if (!unlabeled.length && Object.keys(warnArcs).length === 0) {
          const winners = computeMainPropositionIndices(props, arcs).map(i => props[i]?.label).filter(Boolean);
          items.push({ level: 'ok', message: `¡Excelente arqueo completo! Tus arcos curvos abarcan todo el pasaje y convergen hacia la(s) proposición(es) principal(es): ${winners.join(', ')}.` });
        }
        return {
          ok: !items.some(i => i.level === 'warn'),
          summary: items[0] ? items[0].message : 'Revisión completada.',
          items,
          warnArcs
        };
      }
    } else if (stepNum === 3) {
      if (!state.mainSummary || state.mainSummary.trim().length < 15) {
        items.push({ level: 'warn', message: 'Redacta el Resumen del Punto Principal (Main Point Summary) en una oración clara basada en tus proposiciones ganadoras (Lección 6).', lessonLink: { lessonId: 6, stepNum: '6.2', label: 'L6 Punto Principal' } });
      } else {
        items.push({ level: 'ok', message: '¡Arqueo completo con Punto Principal sintetizado! Ya puedes guardarlo, exportarlo con sus arcos curvos o enviarlo al Asistente IA.' });
      }
    }

    return {
      ok: !items.some(i => i.level === 'warn'),
      summary: items[0] ? items[0].message : 'Revisión completada.',
      items,
      warnArcs: {}
    };
  }

  function buildMasterSystemPrompt() {
    return [
      'Eres el Instructor Experto del curso oficial «Arcing (Español): Aprendiendo la Lógica de la Biblia» (método de Daniel Fuller / John Piper / Biblearc EQUIP).',
      'Reglas estrictas del Arcing:',
      '1. Trabaja a nivel de PROPOSICIONES (cláusulas verbales completas: 1a, 1b, 1c…), sin alterar el orden del texto bíblico.',
      '2. Usa EXACTAMENTE las 18 Relaciones Lógicas oficiales (y 4 extendidas solo si aportan precisión):',
      '   - Coordinadas (3): S (Serie), P (Progresión), A (Alternativa) -> winner: "coord".',
      '   - Subordinadas Distintas (8): G (Fundamento), Inf (Inferencia ∴), BL (Bilateral), Ac/Res (Acción-Resultado), Ac/Pur (Acción-Propósito), If/Th (Condicional), T (Temporal), L (Locativa).',
      '   - Subordinadas Reiteración (5): Ac/Mn (Acción-Manera), Cf (Comparación), -/+ (Negativo-Positivo), Id/Exp (Idea-Explicación), Q/A (Pregunta-Respuesta).',
      '   - Subordinadas Contrarias (2): Csv (Concesiva), Sit/R (Situación-Respuesta).',
      '   - Extendidas (4): Mns, Ag, Ill, Con.',
      '3. Construye arcos jerárquicos desde pares cercanos hasta un arco macro que cubra desde el índice 0 hasta el último índice, indicando winner: "top" | "bottom" | "coord" | "both".',
      '4. Traza el Punto Principal (Main Point Summary) siguiendo las flechas hacia la proposición ganadora.'
    ].join('\n');
  }

  return {
    parseVerses,
    recomputeLabels,
    splitIntoPropositionsOffline,
    suggestRelationOffline,
    autoArcOffline,
    getArcChildRanges,
    computeMainPropositionIndices,
    reviewArcingOffline,
    buildMasterSystemPrompt
  };
})();
