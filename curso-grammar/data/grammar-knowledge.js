// ============================================================================
// BASE PEDAGÓGICA DE GRAMÁTICA Y DIAGRAMACIÓN SINTÁCTICA (REED-KELLOGG / BASDIAG)
// Incluye las 19 piezas oficiales de BASDIAG.pdf + QUICKR.pdf + Biblearc Diagramming,
// los 5 Patrones de Oración, 5 Modelos Bíblicos pre-diagramados y Motor Offline Pro.
// ============================================================================
window.GRAMMAR_KNOWLEDGE = (function () {
  // Biblioteca local de los 13 PDFs (BASDIAG, QUICKR, INTDIAG, KoineWorks + ejemplos NT)
  const LOCAL_PDF_LIBRARY = [
    {
      group: 'Manuales de Diagramación (BASDIAG / QUICKR)',
      items: [
        { file: 'QUICKR.pdf', title: 'QUICKR — Hoja de Referencia Rápida (2 págs.)', desc: 'Resumen visual de los 19 símbolos de diagramación (vocativo, terrazas, doble acusativo, pedestal, horquilla, aposición).' },
        { file: 'BASDIAG.pdf', title: 'BASDIAG — Método Básico de Diagramación (10 págs.)', desc: 'Manual completo de Eric B. Sowell (Lexel Software): 10 Marcadores Estructurales + 9 Marcadores de Función + método en 5 pasos.' },
        { file: 'INTDIAG.PDF', title: 'INTDIAG — Diagramación Intermedia', desc: 'Casos avanzados: cláusulas complejas, participios circunstanciales, infinitivos y cadenas subordinadas.' },
        { file: 'worddiag.PDF', title: 'worddiag — Diagramación Palabra por Palabra', desc: 'Guía práctica de análisis léxico y ubicación sintáctica de cada categoría gramatical.' }
      ]
    },
    {
      group: 'Ejemplos Bíblicos Diagramados (NT)',
      items: [
        { file: 'Mark8.PDF', title: 'Marcos 8 — Diagrama Completo', desc: 'Diagramación sintáctica narrativa y discurso de Jesús en Marcos 8.' },
        { file: 'Romans3.PDF', title: 'Romanos 3 — Diagrama Completo', desc: 'Diagramación de la argumentación paulina sobre la justificación por fe.' },
        { file: 'Romans5.PDF', title: 'Romanos 5 — Diagrama Completo', desc: 'Estructura sintáctica de Romanos 5 (participios, frases preposicionales y comparaciones).' },
        { file: 'James2.PDF', title: 'Santiago 2 — Diagrama Completo', desc: 'Diagramación exhortativa y condicional de fe y obras en Santiago 2.' }
      ]
    },
    {
      group: 'Prácticas Guiadas por Capítulo (ch17–ch25)',
      items: [
        { file: 'ch17.PDF', title: 'Capítulo 17 — Ejercicios de Diagramación', desc: 'Oraciones y modelos guiados del capítulo 17.' },
        { file: 'ch19.PDF', title: 'Capítulo 19 — Ejercicios de Diagramación', desc: 'Oraciones y modelos guiados del capítulo 19.' },
        { file: 'ch21.PDF', title: 'Capítulo 21 — Ejercicios de Diagramación', desc: 'Oraciones y modelos guiados del capítulo 21.' },
        { file: 'ch23.PDF', title: 'Capítulo 23 — Ejercicios de Diagramación', desc: 'Oraciones y modelos guiados del capítulo 23.' },
        { file: 'ch25.PDF', title: 'Capítulo 25 — Ejercicios de Diagramación', desc: 'Oraciones y modelos guiados del capítulo 25.' }
      ]
    }
  ];

  // Etiquetas oficiales de Parsing Sintáctico (coherentes con los 9 Colores y Paso 4.1)
  const PARSE_TAGS = [
    { code: 'S', label: 'Sujeto', color: '#dc2626' },
    { code: 'Vi', label: 'Verbo Intransitivo', color: '#16a34a' },
    { code: 'Vt', label: 'Verbo Transitivo', color: '#15803d' },
    { code: 'Vl', label: 'Verbo Copulativo', color: '#0d9488' },
    { code: 'DO', label: 'Objeto Directo', color: '#b91c1c' },
    { code: 'IO', label: 'Objeto Indirecto', color: '#ea580c' },
    { code: 'PN', label: 'Predicativo Nominal', color: '#9333ea' },
    { code: 'PA', label: 'Predicativo Adjetival', color: '#db2777' },
    { code: 'OC', label: 'Comp. del Objeto (OCN/OCA)', color: '#7c3aed' },
    { code: 'Prep', label: 'Preposición', color: '#ca8a04' },
    { code: 'OP', label: 'Obj. de Preposición', color: '#2563eb' },
    { code: 'Adj', label: 'Adjetivo / Artículo', color: '#e11d48' },
    { code: 'Adv', label: 'Adverbio', color: '#475569' },
    { code: 'Gen', label: 'Genitivo («de»)', color: '#1d4ed8' },
    { code: 'Part', label: 'Participio', color: '#059669' },
    { code: 'Inf', label: 'Infinitivo', color: '#047857' },
    { code: 'Conj', label: 'Conjunción', color: '#64748b' },
    { code: 'Rel', label: 'Pronombre Relativo', color: '#7e22ce' },
    { code: 'Voc', label: 'Vocativo', color: '#d97706' },
    { code: 'App', label: 'Aposición (=)', color: '#0284c7' }
  ];

  // Catálogo oficial de las 19 Piezas de Diagramación (BASDIAG.pdf + QUICKR.pdf + Biblearc)
  const PIECES = [
    // GRUPO 1: LÍNEAS BASE Y PATRONES DE ORACIÓN (NÚCLEO S | V)
    {
      id: 'clause-sv',
      group: 'base',
      groupEs: '1. Líneas Base (Núcleo S | V)',
      code: 'S | Vi',
      name: 'Línea Base: Sujeto | Verbo (S-Vi)',
      basdiagRef: 'BASDIAG I.A + II.A (Base Line & Predicate Marker)',
      desc: 'Núcleo de cláusula independiente con barra vertical que CRUZA la línea base separando Sujeto y Verbo Intransitivo.',
      defaultWidth: 264,
      defaultSlots: ['Sujeto', 'verbo'],
      slotLabels: ['Sujeto (S)', 'Verbo (Vi)'],
      defaultTags: ['S', 'Vi'],
      lessonId: 1
    },
    {
      id: 'clause-svo',
      group: 'base',
      groupEs: '1. Líneas Base (Núcleo S | V)',
      code: 'S | Vt | DO',
      name: 'Base Transitiva: S | Vt | DO',
      basdiagRef: 'BASDIAG II.B (Object Marker)',
      desc: 'Sujeto | Verbo Transitivo | Objeto Directo. La barra del DO se detiene SOBRE la línea base sin cruzarla.',
      defaultWidth: 384,
      defaultSlots: ['Sujeto', 'verbo', 'objeto directo'],
      slotLabels: ['Sujeto (S)', 'Verbo (Vt)', 'Objeto Directo (DO)'],
      defaultTags: ['S', 'Vt', 'DO'],
      lessonId: 2
    },
    {
      id: 'clause-svpn',
      group: 'base',
      groupEs: '1. Líneas Base (Núcleo S | V)',
      code: 'S | Vl \\ PN',
      name: 'Base Copulativa: S | Vl \\ PN/PA',
      basdiagRef: 'BASDIAG II.C (Complement Marker)',
      desc: 'Verbo copulativo (ser/estar/parecer) seguido de barra inclinada a la izquierda (\\) apuntando al sujeto para PN o PA.',
      defaultWidth: 384,
      defaultSlots: ['Sujeto', 'es', 'predicativo'],
      slotLabels: ['Sujeto (S)', 'Verbo Cop. (Vl)', 'PN / PA'],
      defaultTags: ['S', 'Vl', 'PN'],
      lessonId: 2
    },
    {
      id: 'clause-svoo',
      group: 'base',
      groupEs: '1. Líneas Base (Núcleo S | V)',
      code: 'S | Vt | DO || DO₂',
      name: 'Doble Acusativo (Persona || Cosa)',
      basdiagRef: 'BASDIAG II.D + QUICKR p.1 (Double Direct Object)',
      desc: 'Construcción de doble objeto directo separada por doble barra vertical (||) hasta la base.',
      defaultWidth: 468,
      defaultSlots: ['Sujeto', 'verbo', 'acus. persona', 'acus. cosa'],
      slotLabels: ['Sujeto', 'Verbo (Vt)', 'Objeto 1 (Persona)', 'Objeto 2 (Cosa)'],
      defaultTags: ['S', 'Vt', 'DO', 'DO'],
      lessonId: 2
    },
    {
      id: 'clause-svoc',
      group: 'base',
      groupEs: '1. Líneas Base (Núcleo S | V)',
      code: 'S | Vt | DO \\ OC',
      name: 'Objeto + Complemento (S-Vt-DO-OC)',
      basdiagRef: 'BASDIAG II.C + QUICKR p.1 (Object-Complement)',
      desc: 'Verbo transitivo con Objeto Directo (|) y Complemento del Objeto (\\) que renombra o describe al DO.',
      defaultWidth: 468,
      defaultSlots: ['Sujeto', 'verbo', 'objeto', 'complemento'],
      slotLabels: ['Sujeto', 'Verbo (Vt)', 'Objeto Directo (DO)', 'Comp. Objeto (OC)'],
      defaultTags: ['S', 'Vt', 'DO', 'OC'],
      lessonId: 2
    },

    // GRUPO 2: TERRAZAS Y MODIFICADORES COLGANTES
    {
      id: 'left-terrace',
      group: 'terrace',
      groupEs: '2. Terrazas y Modificadores',
      code: '╱___',
      name: 'Terraza Izquierda (Adj / Adv / Gen)',
      basdiagRef: 'BASDIAG I.B (Left-Slant Terrace)',
      desc: 'Modificador SIN verbo (artículo, adjetivo, adverbio o frase genitiva «de…») colgado debajo de la palabra modificada.',
      defaultWidth: 168,
      defaultSlots: ['modificador'],
      slotLabels: ['Modificador (Adj / Adv / Gen)'],
      defaultTags: ['Adj'],
      lessonId: 3
    },
    {
      id: 'prep-phrase',
      group: 'terrace',
      groupEs: '2. Terrazas y Modificadores',
      code: '╱ p | OP',
      name: 'Frase Preposicional (╱ prep | OP)',
      basdiagRef: 'BASDIAG I.B + II.B + QUICKR p.1',
      desc: 'Terraza inclinada a la izquierda con barra vertical separando la Preposición de su Objeto (OP).',
      defaultWidth: 240,
      defaultSlots: ['en', 'objeto prep.'],
      slotLabels: ['Preposición (Prep)', 'Objeto de Prep. (OP)'],
      defaultTags: ['Prep', 'OP'],
      lessonId: 4
    },
    {
      id: 'io-terrace',
      group: 'terrace',
      groupEs: '2. Terrazas y Modificadores',
      code: '─╱___ IO',
      name: 'Objeto Indirecto (Terraza extendida)',
      basdiagRef: 'BASDIAG II.E + QUICKR p.1 (Indirect Object)',
      desc: 'Terraza inclinada a la izquierda con saliente horizontal hacia la izquierda debajo del verbo para distinguir el IO.',
      defaultWidth: 192,
      defaultSlots: ['objeto indirecto'],
      slotLabels: ['Objeto Indirecto (IO)'],
      defaultTags: ['IO'],
      lessonId: 4
    },
    {
      id: 'vert-terrace',
      group: 'terrace',
      groupEs: '2. Terrazas y Modificadores',
      code: '└___ Part',
      name: 'Terraza Vertical (Participio)',
      basdiagRef: 'BASDIAG I.C + QUICKR p.1–2 (Vertical Terrace)',
      desc: 'Cláusula con verbo NO finito (participio adverbial debajo del verbo o participio adjetival debajo del sustantivo).',
      defaultWidth: 252,
      defaultSlots: ['participio', 'complemento'],
      slotLabels: ['Participio (Part)', 'Objeto / Comp. (opcional)'],
      defaultTags: ['Part', 'DO'],
      lessonId: 4
    },
    {
      id: 'inf-terrace',
      group: 'terrace',
      groupEs: '2. Terrazas y Modificadores',
      code: '└||___ Inf',
      name: 'Infinitivo Adverbial (└||___)',
      basdiagRef: 'BASDIAG II.F + QUICKR p.1 (Infinitive Marker)',
      desc: 'Terraza vertical con doble barra vertical (||) que CRUZA el estante para marcar un infinitivo adverbial.',
      defaultWidth: 252,
      defaultSlots: ['para + infinitivo', 'complemento'],
      slotLabels: ['Infinitivo (Inf)', 'Objeto / Comp. (opcional)'],
      defaultTags: ['Inf', 'DO'],
      lessonId: 4
    },
    {
      id: 'right-terrace',
      group: 'terrace',
      groupEs: '2. Terrazas y Modificadores',
      code: '╲ c. S|V',
      name: 'Cláusula Subordinada (Terraza Derecha)',
      basdiagRef: 'BASDIAG I.D + QUICKR p.2 (Right-Slant Terrace)',
      desc: 'Cláusula dependiente con verbo finito conectada por línea inclinada a la derecha donde va la conjunción subordinante.',
      defaultWidth: 336,
      defaultSlots: ['porque', 'sujeto', 'verbo'],
      slotLabels: ['Conjunción subord.', 'Sujeto (sub.)', 'Verbo / Pred. (sub.)'],
      defaultTags: ['Conj', 'S', 'Vi'],
      lessonId: 5
    },

    // GRUPO 3: ESTRUCTURAS COMPUESTAS, PEDESTALES Y CONECTORES
    {
      id: 'branch-right',
      group: 'advanced',
      groupEs: '3. Compuestas, Pedestales y Conectores',
      code: '<| Comp.',
      name: 'Ramificación Compuesta (<| Horquilla)',
      basdiagRef: 'BASDIAG I.F + QUICKR p.2 (Branching)',
      desc: 'Divide la línea en dos ramas paralelas (superior e inferior) unidas por línea vertical punteada con la conjunción coordinante.',
      defaultWidth: 264,
      defaultSlots: ['y', 'rama superior', 'rama inferior'],
      slotLabels: ['Conjunción (y / o / pero)', 'Rama Superior', 'Rama Inferior'],
      defaultTags: ['Conj', 'DO', 'DO'],
      lessonId: 5
    },
    {
      id: 'branch-left',
      group: 'advanced',
      groupEs: '3. Compuestas, Pedestales y Conectores',
      code: '|> Suj. C.',
      name: 'Sujeto Compuesto (|> Convergente)',
      basdiagRef: 'BASDIAG I.I (Converging Compound)',
      desc: 'Dos sujetos o ramas paralelas a la izquierda que convergen hacia un mismo verbo con línea vertical punteada.',
      defaultWidth: 264,
      defaultSlots: ['y', 'sujeto 1', 'sujeto 2'],
      slotLabels: ['Conjunción (y / o)', 'Rama Superior', 'Rama Inferior'],
      defaultTags: ['Conj', 'S', 'S'],
      lessonId: 5
    },
    {
      id: 'pedestal',
      group: 'advanced',
      groupEs: '3. Compuestas, Pedestales y Conectores',
      code: '⏊___',
      name: 'Pedestal / Standard Sustantival (⏊)',
      basdiagRef: 'BASDIAG I.H + QUICKR p.1–2 (Standard)',
      desc: 'Eleva una cláusula sustantival («que / ὅτι»), participio sustantival o infinitivo sustantival que ocupa el lugar de S, DO u OP.',
      defaultWidth: 288,
      defaultSlots: ['que', 'sujeto / cláusula', 'verbo / pred.'],
      slotLabels: ['Conjunción / Inf. («que» o «||»)', 'Sujeto / Participio', 'Verbo / Pred. (opcional)'],
      defaultTags: ['Conj', 'S', 'Vi'],
      lessonId: 5
    },
    {
      id: 'shelf',
      group: 'advanced',
      groupEs: '3. Compuestas, Pedestales y Conectores',
      code: '───┆ Voc.',
      name: 'Estante Independiente (Vocativo / Conj.)',
      basdiagRef: 'BASDIAG I.G + QUICKR p.1 (Shelf)',
      desc: 'Estante horizontal independiente sobre línea vertical punteada para vocativos («hermanos»), conjunciones iniciales o conectores.',
      defaultWidth: 168,
      defaultSlots: ['vocativo / conj.'],
      slotLabels: ['Texto en Estante (Vocativo / Conjunción)'],
      defaultTags: ['Voc'],
      lessonId: 6
    },
    {
      id: 'connector',
      group: 'advanced',
      groupEs: '3. Compuestas, Pedestales y Conectores',
      code: '┆ Cl. Rel.',
      name: 'Cláusula Relativa + Conector Punteado',
      basdiagRef: 'BASDIAG I.I + QUICKR p.2 (Connective Line)',
      desc: 'Línea diagonal/escalonada punteada que enlaza un pronombre relativo («que / quien / el cual») con su antecedente.',
      defaultWidth: 312,
      defaultSlots: ['que / quien', 'verbo relativo', 'complemento'],
      slotLabels: ['Pron. Relativo (Rel)', 'Verbo (rel.)', 'Objeto / Comp. (opcional)'],
      defaultTags: ['Rel', 'Vt', 'DO'],
      lessonId: 6
    },
    {
      id: 'appositive',
      group: 'advanced',
      groupEs: '3. Compuestas, Pedestales y Conectores',
      code: '= Apos.',
      name: 'Marcador de Aposición (= ___)',
      basdiagRef: 'BASDIAG II.G + QUICKR p.2 (Appositive Marker)',
      desc: 'Signo igual (=) que enlaza un sustantivo con otro que lo renombra o explica en aposición (ej. Cristo = el Señor).',
      defaultWidth: 192,
      defaultSlots: ['aposición'],
      slotLabels: ['Sustantivo en Aposición (=)'],
      defaultTags: ['App'],
      lessonId: 6
    },
    {
      id: 'omission',
      group: 'advanced',
      groupEs: '3. Compuestas, Pedestales y Conectores',
      code: '(X)',
      name: 'Omisión / Sujeto Tácito (X)',
      basdiagRef: 'BASDIAG II.H (Omission Marker)',
      desc: 'Marca un elemento elidido o sujeto implícito en la desinencia verbal española/griega: (X) o (nosotros).',
      defaultWidth: 120,
      defaultSlots: ['(X)'],
      slotLabels: ['Elemento tácito'],
      defaultTags: ['S'],
      lessonId: 1
    },
    {
      id: 'indep-brackets',
      group: 'advanced',
      groupEs: '3. Compuestas, Pedestales y Conectores',
      code: '[ S | V ]',
      name: 'Construcción Independiente ([ ___ ])',
      basdiagRef: 'BASDIAG II.I (Independent Construction)',
      desc: 'Corchetes grandes con línea punteada para construcciones independientes como el genitivo absoluto o paréntesis sintácticos.',
      defaultWidth: 276,
      defaultSlots: ['sujeto indep.', 'participio / verbo'],
      slotLabels: ['Sujeto (Gen. Abs.)', 'Participio / Predicado'],
      defaultTags: ['S', 'Part'],
      lessonId: 6
    }
  ];

  function getPiece(id) {
    return PIECES.find(p => p.id === id) || PIECES[0];
  }

  function getTag(code) {
    return PARSE_TAGS.find(t => t.code === code) || { code: code || '', label: code || '', color: '#64748b' };
  }

  // 5 Modelos Bíblicos y Didácticos Pre-Diagramados (listos en 1 clic)
  const SAMPLE_DIAGRAMS = [
    {
      id: 'jn3_16a',
      title: 'Juan 3:16a (LBLA — S-Vt-DO + Conjunción + Adverbio)',
      ref: 'Juan 3:16a (LBLA)',
      bibleMeta: { bookName: 'Juan', testament: 'NT', abbrev: 'Jn', chapter: 3, vStart: 16, vEnd: 16, version: 'LBLA' },
      rawText: 'Porque de tal manera amó Dios al mundo, que dio a su Hijo unigénito.',
      nodes: [
        { id: 'n1', type: 'shelf', x: 72, y: 48, width: 132, slots: ['Porque'], tags: ['Conj'], note: 'Conjunción causal en estante superior conectado a la línea base (QUICKR p.1).' },
        { id: 'n2', type: 'clause-svo', x: 72, y: 108, width: 420, slots: ['Dios', 'amó', 'al mundo'], tags: ['S', 'Vt', 'DO'], note: 'Núcleo S-Vt-DO: Dios (S) | amó (Vt) | al mundo (DO).' },
        { id: 'n3', type: 'left-terrace', x: 240, y: 108, width: 180, slots: ['de tal manera'], tags: ['Adv'], note: 'Modificador adverbial de intensidad/manera colgando del verbo «amó».' },
        { id: 'n4', type: 'right-terrace', x: 216, y: 168, width: 372, slots: ['que', '(Dios)', 'dio a su Hijo'], tags: ['Conj', 'S', 'Vt'], note: 'Cláusula subordinada de resultado (verbo finito «dio») sobre terraza derecha.' },
        { id: 'n5', type: 'left-terrace', x: 468, y: 228, width: 156, slots: ['unigénito'], tags: ['Adj'], note: 'Adjetivo calificativo colgando bajo «Hijo».' }
      ]
    },
    {
      id: 'ro6_23a',
      title: 'Romanos 6:23a (LBLA — S-Vl-PN Copulativa + Genitivo)',
      ref: 'Romanos 6:23a (LBLA)',
      bibleMeta: { bookName: 'Romanos', testament: 'NT', abbrev: 'Ro', chapter: 6, vStart: 23, vEnd: 23, version: 'LBLA' },
      rawText: 'Porque la paga del pecado es muerte.',
      nodes: [
        { id: 'n1', type: 'shelf', x: 72, y: 48, width: 132, slots: ['Porque'], tags: ['Conj'], note: 'Conjunción explicativa/causal conectada con línea punteada.' },
        { id: 'n2', type: 'clause-svpn', x: 72, y: 108, width: 420, slots: ['paga', 'es', 'muerte'], tags: ['S', 'Vl', 'PN'], note: 'Patrón S-Vl-PN: la barra inclinada a la izquierda (\\) señala que «muerte» renombra a «paga».' },
        { id: 'n3', type: 'left-terrace', x: 96, y: 108, width: 120, slots: ['la'], tags: ['Adj'], note: 'Artículo definido modificando al sujeto «paga».' },
        { id: 'n4', type: 'left-terrace', x: 132, y: 156, width: 168, slots: ['del pecado'], tags: ['Gen'], note: 'Frase genitiva (BASDIAG I.B: terraza izquierda sin verbo) modificando a «paga».' }
      ]
    },
    {
      id: 'ro5_1',
      title: 'Romanos 5:1 (LBLA — Participio Vertical + Preposiciones + Aposición)',
      ref: 'Romanos 5:1 (LBLA)',
      bibleMeta: { bookName: 'Romanos', testament: 'NT', abbrev: 'Ro', chapter: 5, vStart: 1, vEnd: 1, version: 'LBLA' },
      rawText: 'Por tanto, habiendo sido justificados por la fe, tenemos paz para con Dios por medio de nuestro Señor Jesucristo.',
      nodes: [
        { id: 'n1', type: 'shelf', x: 72, y: 48, width: 144, slots: ['Por tanto'], tags: ['Conj'], note: 'Conjunción inferencial (οὖν) sobre estante.' },
        { id: 'n2', type: 'clause-svo', x: 72, y: 108, width: 420, slots: ['(nosotros)', 'tenemos', 'paz'], tags: ['S', 'Vt', 'DO'], note: 'Sujeto tácito en el verbo «tenemos» marcado con paréntesis (BASDIAG II.H).' },
        { id: 'n3', type: 'vert-terrace', x: 228, y: 108, width: 288, slots: ['habiendo sido justificados', ''], tags: ['Part', ''], note: 'Participio adverbial en Terraza Vertical (BASDIAG I.C) bajo el verbo principal.' },
        { id: 'n4', type: 'prep-phrase', x: 300, y: 168, width: 228, slots: ['por', 'la fe'], tags: ['Prep', 'OP'], note: 'Frase preposicional de medio colgando del participio.' },
        { id: 'n5', type: 'prep-phrase', x: 384, y: 108, width: 228, slots: ['para con', 'Dios'], tags: ['Prep', 'OP'], note: 'Frase preposicional modificando a «paz» (o «tenemos»).' },
        { id: 'n6', type: 'prep-phrase', x: 228, y: 240, width: 276, slots: ['por medio de', 'nuestro Señor'], tags: ['Prep', 'OP'], note: 'Frase preposicional de agencia/mediación colgando de «tenemos».' },
        { id: 'n7', type: 'appositive', x: 504, y: 264, width: 180, slots: ['Jesucristo'], tags: ['App'], note: 'Aposición (=) identificando a «nuestro Señor» (BASDIAG II.G).' }
      ]
    },
    {
      id: 'fil4_13',
      title: 'Filipenses 4:13 (LBLA — Sujeto Tácito + Prep + Cláusula Relativa)',
      ref: 'Filipenses 4:13 (LBLA)',
      bibleMeta: { bookName: 'Filipenses', testament: 'NT', abbrev: 'Fil', chapter: 4, vStart: 13, vEnd: 13, version: 'LBLA' },
      rawText: 'Todo lo puedo en Cristo que me fortalece.',
      nodes: [
        { id: 'n1', type: 'clause-svo', x: 72, y: 96, width: 396, slots: ['(yo)', 'puedo', 'todo'], tags: ['S', 'Vt', 'DO'], note: 'Reordenamiento sintáctico: sujeto tácito (yo) | puedo | todo.' },
        { id: 'n2', type: 'prep-phrase', x: 216, y: 96, width: 228, slots: ['en', 'Cristo'], tags: ['Prep', 'OP'], note: 'Frase preposicional de esfera/unión colgando del verbo «puedo».' },
        { id: 'n3', type: 'connector', x: 348, y: 156, width: 300, slots: ['que', 'fortalece', 'me'], tags: ['Rel', 'Vt', 'DO'], note: 'Cláusula relativa enlazada con línea punteada a su antecedente «Cristo» (QUICKR p.2).' }
      ]
    },
    {
      id: 'stg1_2_comp',
      title: 'Modelo Compuesto (Ramificación <| Horquilla + Pedestal ⏊)',
      ref: '1 Corintios 13:13 / Modelo Compuesto',
      bibleMeta: { bookName: '1 Corintios', testament: 'NT', abbrev: '1Co', chapter: 13, vStart: 13, vEnd: 13, version: 'LBLA' },
      rawText: 'Y ahora permanecen la fe, la esperanza y el amor.',
      nodes: [
        { id: 'n1', type: 'shelf', x: 72, y: 48, width: 108, slots: ['Y'], tags: ['Conj'], note: 'Conjunción de transición en estante superior.' },
        { id: 'n2', type: 'branch-left', x: 72, y: 96, width: 252, slots: ['y', 'la fe, la esperanza', 'el amor'], tags: ['Conj', 'S', 'S'], note: 'Sujeto compuesto con horquilla convergente y línea vertical punteada (BASDIAG I.F).' },
        { id: 'n3', type: 'clause-sv', x: 324, y: 132, width: 204, slots: ['', 'permanecen'], tags: ['S', 'Vi'], note: 'Verbo intransitivo compartido por los sujetos compuestos.' },
        { id: 'n4', type: 'left-terrace', x: 420, y: 132, width: 144, slots: ['ahora'], tags: ['Adv'], note: 'Adverbio temporal colgando debajo del verbo «permanecen».' }
      ]
    }
  ];

  return {
    LOCAL_PDF_LIBRARY,
    PARSE_TAGS,
    PIECES,
    SAMPLE_DIAGRAMS,
    getPiece,
    getTag
  };
})();

// ============================================================================
// MOTOR OFFLINE DE PARSING Y AUTO-DIAGRAMACIÓN (REED-KELLOGG / BASDIAG)
// ============================================================================
window.GrammarOfflineEngine = (function () {
  const GK = window.GRAMMAR_KNOWLEDGE;

  const PREPS = new Set(['en', 'de', 'del', 'a', 'al', 'por', 'para', 'con', 'sin', 'sobre', 'entre', 'hacia', 'hasta', 'desde', 'contra', 'según', 'ante', 'bajo', 'mediante', 'durante', 'tras']);
  const CONJS_SUB = new Set(['porque', 'pues', 'aunque', 'cuando', 'mientras', 'si', 'como', 'donde', 'para que', 'a fin de que', 'puesto que', 'ya que']);
  const CONJS_COORD = new Set(['y', 'e', 'o', 'u', 'pero', 'mas', 'sino', 'ni']);
  const RELATIVES = new Set(['que', 'quien', 'quienes', 'cual', 'cuales', 'cuyo', 'cuya', 'cuyos', 'cuyas']);
  const COPULATIVE = new Set(['es', 'son', 'era', 'eran', 'fue', 'fueron', 'será', 'serán', 'soy', 'eres', 'somos', 'sois', 'sea', 'sean', 'está', 'están', 'estaba', 'estuvo', 'parece', 'parecen']);
  const ARTICLES = new Set(['el', 'la', 'los', 'las', 'un', 'una', 'unos', 'unas', 'lo', 'mi', 'mis', 'tu', 'tus', 'su', 'sus', 'nuestro', 'nuestra', 'nuestros', 'nuestras', 'vuestro', 'vuestra', 'vuestros', 'vuestras', 'este', 'esta', 'estos', 'estas', 'ese', 'esa', 'aquel', 'aquella', 'todo', 'toda', 'todos', 'todas']);
  const ADVERBS = new Set(['no', 'nunca', 'jamás', 'siempre', 'ahora', 'entonces', 'también', 'tampoco', 'aquí', 'allí', 'muy', 'más', 'menos', 'así', 'bien', 'mal', 'ya', 'aún', 'todavía', 'ciertamente', 'verdaderamente', 'pronto']);

  function cleanWord(w) {
    return String(w || '').replace(/^[«»"“”‘’(\[¿¡—-]+|[»"“”‘’)\].,;:!?—-]+$/g, '');
  }

  function stripVerseNumbers(rawText) {
    return String(rawText || '')
      .replace(/^\s*\d{1,3}\s+/gm, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function guessWordTag(word, idx) {
    const lw = cleanWord(word).toLowerCase();
    if (!lw) return 'Adj';
    if (COPULATIVE.has(lw)) return 'Vl';
    if (PREPS.has(lw)) return 'Prep';
    if (CONJS_SUB.has(lw) || CONJS_COORD.has(lw)) return 'Conj';
    if (RELATIVES.has(lw)) return 'Rel';
    if (ARTICLES.has(lw)) return 'Adj';
    if (ADVERBS.has(lw)) return 'Adv';
    if (/(ando|iendo|yendo)$/i.test(lw) || /(ado|ido)$/i.test(lw) && idx === 0) return 'Part';
    if (/(ar|er|ir)$/i.test(lw) && lw.length >= 4 && !/^(ser|poder|señor|amor|dolor|temor|honor|favor|valor|calor|color|pastor|autor|creador|salvador|redentor|pecador|mujer|placer|deber|saber)$/i.test(lw)) return 'Inf';
    if (/(ó|ió|aron|ieron|aba|aban|ía|ían|emos|amos|imos|en|an|es|as|é|í|aste|iste)$/i.test(lw) && lw.length >= 4) return 'Vt';
    return 'S';
  }

  function tokenizeSentence(rawText) {
    const text = stripVerseNumbers(rawText);
    if (!text) return [];
    const tokens = text.split(/\s+/).filter(Boolean);
    return tokens.map((raw, i) => ({
      id: 'w' + (i + 1),
      index: i,
      raw,
      clean: cleanWord(raw),
      guessTag: guessWordTag(raw, i)
    }));
  }

  // Genera automáticamente un diagrama Reed-Kellogg / BASDIAG editable 100% offline
  // Soporta múltiples versículos u oraciones apilándolos en bloques verticales limpios
  function autoDiagramOffline(rawText) {
    const rawStr = String(rawText || '').trim();
    if (!rawStr) return [];

    // Separar en oraciones/cláusulas por saltos de línea o puntuación fuerte (. ; ? !)
    const rawLines = rawStr.split(/\n+/).map(l => stripVerseNumbers(l)).filter(Boolean);
    const sentences = [];
    rawLines.forEach(line => {
      const parts = line.split(/(?<=[.;?!])\s+/).map(s => s.trim()).filter(Boolean);
      parts.forEach(p => {
        if (sentences.length && p.split(/\s+/).length <= 2) {
          sentences[sentences.length - 1] += ' ' + p;
        } else {
          sentences.push(p);
        }
      });
    });

    const allNodes = [];
    let nId = 1;
    const nextId = () => 'n' + (nId++);
    let cursorY = 108;

    sentences.forEach((sentence, sIdx) => {
      const block = diagramSingleClauseOffline(sentence, cursorY, nextId);
      block.nodes.forEach(nd => allNodes.push(nd));
      cursorY = Math.max(cursorY + 156, block.bottomY + 84);
      // Ajustar cursorY a la cuadrícula de 12px
      cursorY = Math.ceil(cursorY / 12) * 12;
    });

    return allNodes;
  }

  function diagramSingleClauseOffline(cleanText, baseY, nextId) {
    const words = cleanText.split(/\s+/).filter(Boolean);
    const nodes = [];
    let work = words.slice();
    let maxY = baseY + 36;

    // 1. Conjunción inicial en estante superior (Porque, Pero, Por tanto, Y, Pues)
    let leadConj = '';
    const w0 = cleanWord(work[0] || '').toLowerCase();
    const w01 = (w0 + ' ' + cleanWord(work[1] || '').toLowerCase()).trim();
    if (w01 === 'por tanto' || w01 === 'así que' || w01 === 'por eso' || w01 === 'sin embargo') {
      leadConj = work.splice(0, 2).join(' ').replace(/[,;:]+$/, '');
    } else if (['porque', 'pues', 'pero', 'mas', 'y', 'entonces', 'ahora'].includes(w0)) {
      leadConj = work.shift().replace(/[,;:]+$/, '');
    }
    if (leadConj) {
      nodes.push({
        id: nextId(),
        type: 'shelf',
        x: 72,
        y: Math.max(48, baseY - 60),
        width: Math.max(120, Math.min(204, leadConj.length * 10 + 48)),
        slots: [leadConj],
        tags: ['Conj'],
        note: 'Conjunción inicial sobre estante conectado a la línea base (QUICKR p.1).'
      });
    }

    // 2. Separar cláusula subordinada o relativa si aparece después de la mitad
    let subClause = null;
    let relClause = null;
    for (let i = 3; i < work.length - 1; i++) {
      const lw = cleanWord(work[i]).toLowerCase();
      const pair = (lw + ' ' + cleanWord(work[i + 1] || '').toLowerCase()).trim();
      if (pair === 'para que' || pair === 'a fin' || ['porque', 'aunque', 'cuando', 'mientras', 'si'].includes(lw)) {
        const conjLen = pair === 'para que' ? 2 : 1;
        const conjTxt = work.slice(i, i + conjLen).join(' ');
        const rest = work.slice(i + conjLen);
        work = work.slice(0, i);
        subClause = { conj: conjTxt, words: rest };
        break;
      }
      if (['que', 'quien', 'quienes', 'cual'].includes(lw) && i >= 4) {
        const relTxt = work[i];
        const rest = work.slice(i + 1);
        work = work.slice(0, i);
        relClause = { rel: relTxt, words: rest };
        break;
      }
    }

    // 3. Extraer frases preposicionales y participios iniciales de la cláusula principal
    const prepPhrases = [];
    const participles = [];
    const adverbs = [];

    if (work.length > 3) {
      const firstClean = cleanWord(work[0]).toLowerCase();
      if (/(ando|iendo|yendo|ados|idos|ado|ido)$/i.test(firstClean) && !COPULATIVE.has(firstClean)) {
        const commaIdx = work.findIndex((w, idx) => idx < 6 && /[,;]$/.test(w));
        if (commaIdx >= 0 && commaIdx < work.length - 2) {
          participles.push(work.splice(0, commaIdx + 1).join(' ').replace(/[,;]+$/, ''));
        }
      }
    }

    let verbIdx = work.findIndex(w => COPULATIVE.has(cleanWord(w).toLowerCase()));
    let isCopulative = verbIdx >= 0;
    if (verbIdx < 0) {
      verbIdx = work.findIndex((w, i) => {
        const lw = cleanWord(w).toLowerCase();
        if (PREPS.has(lw) || ARTICLES.has(lw) || ADVERBS.has(lw) || CONJS_COORD.has(lw)) return false;
        return guessWordTag(w, i) === 'Vt';
      });
    }
    if (verbIdx < 0) verbIdx = Math.min(1, Math.max(0, work.length - 1));

    const mainClean = [];
    for (let i = 0; i < work.length; i++) {
      const lw = cleanWord(work[i]).toLowerCase();
      if (i > verbIdx && (PREPS.has(lw) && lw !== 'a' && lw !== 'al') && i + 1 < work.length) {
        const prep = work[i];
        let opWords = [work[i + 1]];
        let j = i + 2;
        while (j < work.length && (ARTICLES.has(cleanWord(work[j - 1]).toLowerCase()) || (!PREPS.has(cleanWord(work[j]).toLowerCase()) && opWords.length < 3))) {
          if (CONJS_COORD.has(cleanWord(work[j]).toLowerCase())) break;
          opWords.push(work[j]);
          j++;
        }
        prepPhrases.push({ prep, op: opWords.join(' ').replace(/[.,;:]+$/, '') });
        i = j - 1;
      } else if (ADVERBS.has(lw) && Math.abs(i - verbIdx) <= 2) {
        adverbs.push(cleanWord(work[i]));
      } else {
        mainClean.push(work[i]);
      }
    }

    let vPos = mainClean.findIndex(w => cleanWord(w).toLowerCase() === cleanWord(work[verbIdx] || '').toLowerCase());
    if (vPos < 0) vPos = Math.min(1, Math.max(0, mainClean.length - 1));

    const subjWords = mainClean.slice(0, vPos).map(w => w.replace(/[.,;:]+$/, '')).filter(Boolean);
    const verbWord = (mainClean[vPos] || 'verbo').replace(/[.,;:]+$/, '');
    const objWords = mainClean.slice(vPos + 1).map(w => w.replace(/[.,;:]+$/, '')).filter(Boolean);

    let subjMain = subjWords.join(' ') || '(X)';
    let subjGen = '';
    const deIdx = subjWords.findIndex((w, i) => i > 0 && (w.toLowerCase() === 'de' || w.toLowerCase() === 'del'));
    if (deIdx > 0) {
      subjGen = subjWords.slice(deIdx).join(' ');
      subjMain = subjWords.slice(0, deIdx).join(' ');
    }

    const objText = objWords.join(' ');
    let baseType = 'clause-sv';
    let baseSlots = [subjMain, verbWord];
    let baseTags = ['S', 'Vi'];
    if (isCopulative && objText) {
      baseType = 'clause-svpn';
      baseSlots = [subjMain, verbWord, objText];
      baseTags = ['S', 'Vl', 'PN'];
    } else if (objText) {
      baseType = 'clause-svo';
      baseSlots = [subjMain, verbWord, objText];
      baseTags = ['S', 'Vt', 'DO'];
    }

    const baseWidth = Math.max(baseType === 'clause-sv' ? 288 : 420, Math.min(588, (subjMain.length + verbWord.length + Math.min(objText.length, 32)) * 9 + 144));
    nodes.push({
      id: nextId(),
      type: baseType,
      x: 72,
      y: baseY,
      width: baseWidth,
      slots: baseSlots,
      tags: baseTags,
      note: 'Núcleo principal detectado automáticamente (puedes arrastrar o editar cualquier ranura).'
    });

    let leftY = baseY;
    if (subjGen) {
      nodes.push({
        id: nextId(),
        type: 'left-terrace',
        x: 96,
        y: leftY,
        width: Math.max(156, Math.min(276, subjGen.length * 8.5 + 48)),
        slots: [subjGen],
        tags: ['Gen'],
        note: 'Modificador genitivo del sujeto (Terraza Izquierda).'
      });
      leftY += 48;
      if (leftY + 42 > maxY) maxY = leftY + 42;
    }

    let verbAttachY = baseY;
    adverbs.forEach(adv => {
      nodes.push({
        id: nextId(),
        type: 'left-terrace',
        x: 216,
        y: verbAttachY,
        width: Math.max(132, Math.min(240, adv.length * 9.5 + 48)),
        slots: [adv],
        tags: ['Adv'],
        note: 'Adverbio colgando debajo del verbo.'
      });
      verbAttachY += 48;
    });

    participles.forEach(part => {
      nodes.push({
        id: nextId(),
        type: 'vert-terrace',
        x: 204,
        y: verbAttachY,
        width: Math.max(240, Math.min(348, part.length * 8 + 48)),
        slots: [part, ''],
        tags: ['Part', ''],
        note: 'Participio sobre Terraza Vertical (BASDIAG I.C).'
      });
      verbAttachY += 60;
    });

    prepPhrases.forEach((pp, idx) => {
      nodes.push({
        id: nextId(),
        type: 'prep-phrase',
        x: 228 + (idx % 2) * 36,
        y: verbAttachY,
        width: Math.max(228, Math.min(348, (pp.prep.length + pp.op.length) * 8.5 + 84)),
        slots: [pp.prep, pp.op],
        tags: ['Prep', 'OP'],
        note: 'Frase preposicional (Prep | OP) en Terraza Izquierda.'
      });
      verbAttachY += 54;
    });

    if (subClause) {
      const sw = subClause.words.map(w => w.replace(/[.,;:]+$/, ''));
      const svIdx = Math.min(1, Math.max(0, sw.length - 1));
      const sSubj = sw.slice(0, svIdx).join(' ') || '(X)';
      const sPred = sw.slice(svIdx).join(' ') || 'verbo';
      nodes.push({
        id: nextId(),
        type: 'right-terrace',
        x: 204,
        y: verbAttachY,
        width: Math.max(336, Math.min(480, (subClause.conj.length + sSubj.length + Math.min(sPred.length, 30)) * 8.5 + 120)),
        slots: [subClause.conj, sSubj, sPred],
        tags: ['Conj', 'S', 'Vt'],
        note: 'Cláusula subordinada con verbo finito sobre Terraza Derecha (BASDIAG I.D).'
      });
      verbAttachY += 72;
    }

    if (relClause) {
      const rw = relClause.words.map(w => w.replace(/[.,;:]+$/, ''));
      const rVerb = rw[0] || 'verbo';
      const rObj = rw.slice(1).join(' ');
      nodes.push({
        id: nextId(),
        type: 'connector',
        x: 276,
        y: verbAttachY,
        width: Math.max(300, Math.min(468, (relClause.rel.length + rVerb.length + Math.min(rObj.length, 28)) * 8.5 + 108)),
        slots: [relClause.rel, rVerb, rObj],
        tags: ['Rel', 'Vt', rObj ? 'DO' : ''],
        note: 'Cláusula relativa enlazada mediante línea conectora punteada (BASDIAG I.I).'
      });
      verbAttachY += 66;
    }

    return { nodes, bottomY: Math.max(maxY, verbAttachY) };
  }

  // Revisor pedagógico offline (verifica contabilidad de palabras de BASDIAG p.2 + núcleo S|V)
  function reviewDiagramOffline(state) {
    const items = [];
    const nodes = state.nodes || [];
    const tokens = tokenizeSentence(state.rawText || '');

    if (!nodes.length) {
      items.push({
        level: 'warn',
        message: 'El lienzo está vacío. Usa «⚡ Auto-Diagramar (Offline)» o añade una «Línea Base S | V» desde la paleta.',
        lessonId: 1
      });
      return { ok: false, summary: items[0].message, items, coveragePct: 0 };
    }

    const hasBase = nodes.some(n => n.type.startsWith('clause-'));
    if (!hasBase) {
      items.push({
        level: 'warn',
        message: 'Falta una Línea Base (S | V, S | Vt | DO o S | Vl \\ PN) para establecer el núcleo de la cláusula independiente (BASDIAG I.A).',
        lessonId: 1
      });
    }

    // Contabilidad de palabras (BASDIAG p.2: "It makes you account for every word")
    const diagramBlob = nodes.map(n => (n.slots || []).join(' ')).join(' ').toLowerCase();
    const placed = [];
    const missing = [];
    tokens.forEach(t => {
      const lw = t.clean.toLowerCase();
      if (!lw) return;
      const re = new RegExp('(^|[^a-záéíóúüñ])' + lw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '($|[^a-záéíóúüñ])', 'i');
      if (re.test(diagramBlob)) placed.push(t.clean);
      else missing.push(t.clean);
    });

    const coveragePct = tokens.length ? Math.round((placed.length / tokens.length) * 100) : 100;
    if (missing.length > 0 && tokens.length > 0) {
      items.push({
        level: missing.length > 3 ? 'warn' : 'tip',
        message: `Cobertura de palabras: ${placed.length}/${tokens.length} (${coveragePct}%). Faltan por ubicar: «${missing.slice(0, 8).join(', ')}${missing.length > 8 ? '…' : ''}» (Principio BASDIAG: rendir cuenta de cada palabra).`,
        lessonId: 3
      });
    } else if (tokens.length > 0) {
      items.push({
        level: 'ok',
        message: `¡Excelente contabilidad léxica! El 100% de las palabras del pasaje (${tokens.length}/${tokens.length}) están representadas en el diagrama.`
      });
    }

    const placeholders = nodes.filter(n => (n.slots || []).some(s => /^(sujeto|verbo|objeto directo|modificador|predicativo|rama superior)$/i.test(String(s || '').trim())));
    if (placeholders.length) {
      items.push({
        level: 'tip',
        message: `Hay ${placeholders.length} pieza(s) con texto de ejemplo sin rellenar. Haz clic sobre ellas o usa el Banco de Palabras arriba para completarlas.`,
        lessonId: 2
      });
    }

    const warnNodes = {};
    const LX = window.ExegesisLinguistics;
    if (LX && typeof LX.analyzeTokensOffline === 'function') {
      nodes.forEach(n => {
        const def = window.GRAMMAR_KNOWLEDGE?.getPiece?.(n.type);
        if (!def || !Array.isArray(def.slots)) return;
        (n.slots || []).forEach((val, sIdx) => {
          const txt = String(val || '').trim();
          const slotLbl = String(def.slots[sIdx] || '');
          if (!txt || /^(sujeto|verbo|objeto directo|modificador|predicativo|rama superior|prep\.|op|conj\.)$/i.test(txt)) return;
          const toks = LX.analyzeTokensOffline(txt).filter(t => t && t.catId);
          if (!toks.length) return;
          if (/sujeto/i.test(slotLbl) && toks.every(t => t.catId === 'verbo' && t.isFiniteVerb)) {
            const msg = `Pieza «${txt}» está en casilla Sujeto, pero parece un verbo conjugado. Revísala o continúa libremente.`;
            warnNodes[n.id] = msg;
            items.push({ level: 'warn', nodeId: n.id, message: msg, lessonId: 1 });
          } else if (/verbo/i.test(slotLbl) && toks.every(t => t.catId === 'preposicion' || t.catId === 'determinante')) {
            const msg = `Pieza «${txt}» está en casilla Verbo, pero parece una preposición o artículo. Revísala o continúa libremente.`;
            warnNodes[n.id] = msg;
            items.push({ level: 'warn', nodeId: n.id, message: msg, lessonId: 1 });
          } else if (/^prep/i.test(slotLbl) && toks.every(t => t.catId === 'verbo' && t.isFiniteVerb)) {
            const msg = `Pieza «${txt}» está en casilla Preposición, pero parece un verbo. Revísala o continúa libremente.`;
            warnNodes[n.id] = msg;
            items.push({ level: 'warn', nodeId: n.id, message: msg, lessonId: 3 });
          }
        });
      });
    }

    if (hasBase && missing.length === 0 && !placeholders.length && Object.keys(warnNodes).length === 0) {
      items.push({
        level: 'ok',
        message: `Diagrama sólido con ${nodes.length} piezas sintácticas. Ya puedes exportarlo como SVG/PNG/PDF o enviarlo al Asistente IA para verificación teológica y griega.`
      });
    }

    return {
      ok: !items.some(i => i.level === 'warn'),
      summary: items[0] ? items[0].message : 'Revisión completada.',
      items,
      coveragePct,
      missingWords: missing,
      warnNodes
    };
  }

  function buildMasterSystemPrompt() {
    return [
      'Eres un profesor experto de Gramática Bíblica y Diagramación Sintáctica (Sistema Reed-Kellogg, Biblearc EQUIP Grammar y BASDIAG/KoineWorks de Eric B. Sowell).',
      'Reglas exactas del método:',
      '1. Núcleo sobre Línea Base: Sujeto | Verbo (barra que cruza la base), Objeto Directo (barra que se detiene en la base), Predicativo PN/PA o OC (barra inclinada \\ hacia la izquierda), Doble Acusativo (||).',
      '2. Terrazas: Terraza Izquierda (╱___) para modificadores SIN verbo (adjetivos, adverbios, genitivos, frases preposicionales ╱ prep | OP, objeto indirecto con saliente); Terraza Vertical (└___) para participios e infinitivos (└||___); Terraza Derecha (╲ conj. ___) para cláusulas subordinadas con verbo finito.',
      '3. Compuestos y Sustantivales: Ramificación (<| / |>) con línea punteada vertical para conjunciones coordinantes; Pedestal (⏊) para cláusulas sustantivales «que/ὅτι», participios o infinitivos sustantivales; Estante flotante con línea punteada para vocativos y conjunciones iniciales; Línea conectora punteada para pronombres relativos; Signo (=) para aposición; (X) para sujeto tácito; [ ___ ] para construcciones independientes (genitivo absoluto).',
      'Responde siempre en español claro, preciso y pedagógico.'
    ].join('\n');
  }

  return {
    tokenizeSentence,
    stripVerseNumbers,
    guessWordTag,
    autoDiagramOffline,
    reviewDiagramOffline,
    buildMasterSystemPrompt
  };
})();
